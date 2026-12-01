const db = require('../config/db');
const { generateCode } = require('../utils/codeGenerator');
const { recalculateBookCounts } = require('../services/borrowingService');

async function findCopies({ search = '', status = '', book_id = '', page = 1, limit = 20 } = {}) {
  const where = ['1=1'];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(bc.copy_number LIKE ? OR bc.barcode LIKE ? OR bk.title LIKE ? OR bk.isbn LIKE ? OR bc.rack_number LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (status) {
    where.push('bc.status = ?');
    params.push(status);
  }
  if (book_id) {
    where.push('bc.book_id = ?');
    params.push(Number(book_id));
  }

  const whereSql = where.join(' AND ');
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(*) AS total
     FROM book_copies bc
     JOIN books bk ON bk.id = bc.book_id
     WHERE ${whereSql}`,
    params
  );

  const rows = await db.query(
    `SELECT bc.*, bk.title AS book_title, bk.isbn, bk.book_code,
            s.shelf_code, s.location_name
     FROM book_copies bc
     JOIN books bk ON bk.id = bc.book_id
     LEFT JOIN shelves s ON s.id = bc.shelf_id
     WHERE ${whereSql}
     ORDER BY bc.id DESC
     LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

async function updateCopy(copyId, data) {
  return db.withTransaction(async (conn) => {
    const [rows] = await conn.execute('SELECT * FROM book_copies WHERE id = ? FOR UPDATE', [copyId]);
    if (!rows.length) return null;
    const copy = rows[0];

    const fields = [];
    const params = [];
    for (const k of ['status', 'book_condition', 'shelf_id', 'rack_number', 'notes']) {
      if (data[k] !== undefined) {
        fields.push(`${k} = ?`);
        params.push(data[k] === '' ? null : data[k]);
      }
    }
    if (fields.length) {
      params.push(copyId);
      await conn.execute(`UPDATE book_copies SET ${fields.join(', ')} WHERE id = ?`, params);
      await recalculateBookCounts(conn, copy.book_id);
    }
    return true;
  });
}

async function listShelves() {
  return db.query(
    `SELECT s.*, (SELECT COUNT(*) FROM book_copies bc WHERE bc.shelf_id = s.id) AS copy_count
     FROM shelves s
     ORDER BY s.shelf_code ASC`
  );
}

async function createShelf(data) {
  const [res] = await db.pool.execute(
    `INSERT INTO shelves (shelf_code, location_name, rack_number, floor, capacity, description)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [data.shelf_code, data.location_name, data.rack_number, data.floor || null, data.capacity || 100, data.description || null]
  );
  return res.insertId;
}

async function listAudits() {
  return db.query(
    `SELECT ia.*, up.full_name AS conducted_by_name
     FROM inventory_audits ia
     JOIN users u ON u.id = ia.conducted_by_user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     ORDER BY ia.audit_date DESC`
  );
}

async function createAudit({ title, notes, conducted_by_user_id }) {
  return db.withTransaction(async (conn) => {
    const [[{ nextSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM inventory_audits');
    const auditCode = generateCode('AUD', nextSeq);

    const [[{ totalCopies }]] = await conn.execute('SELECT COUNT(*) AS totalCopies FROM book_copies');
    const [res] = await conn.execute(
      `INSERT INTO inventory_audits (audit_code, title, conducted_by_user_id, audit_date, status, total_expected, notes)
       VALUES (?, ?, ?, NOW(), 'in_progress', ?, ?)`,
      [auditCode, title, conducted_by_user_id, totalCopies, notes || null]
    );
    const auditId = res.insertId;

    // Pre-populate audit items from current book_copies
    await conn.execute(
      `INSERT INTO inventory_audit_items (audit_id, book_copy_id, book_id, expected_status, observed_status, observed_condition)
       SELECT ?, id, book_id, status,
              CASE
                WHEN status = 'missing' THEN 'missing'
                WHEN status = 'damaged' THEN 'damaged'
                WHEN status = 'lost' THEN 'lost'
                WHEN status = 'withdrawn' THEN 'withdrawn'
                ELSE 'found'
              END,
              book_condition
       FROM book_copies`,
      [auditId]
    );

    return { id: auditId, audit_code: auditCode };
  });
}

async function getAuditDetail(auditId) {
  const rows = await db.query(
    `SELECT ia.*, up.full_name AS conducted_by_name
     FROM inventory_audits ia
     JOIN users u ON u.id = ia.conducted_by_user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE ia.id = ? LIMIT 1`,
    [auditId]
  );
  if (!rows.length) return null;

  const items = await db.query(
    `SELECT iai.*, bc.copy_number, bc.barcode, bc.rack_number, bk.title AS book_title
     FROM inventory_audit_items iai
     JOIN book_copies bc ON bc.id = iai.book_copy_id
     JOIN books bk ON bk.id = iai.book_id
     WHERE iai.audit_id = ?
     ORDER BY bc.copy_number ASC`,
    [auditId]
  );

  return { ...rows[0], items };
}

async function updateAuditItem(auditId, itemId, { observed_status, observed_condition, apply_adjustment, notes }) {
  return db.withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      'SELECT * FROM inventory_audit_items WHERE id = ? AND audit_id = ? LIMIT 1',
      [itemId, auditId]
    );
    if (!rows.length) return null;
    const item = rows[0];

    await conn.execute(
      `UPDATE inventory_audit_items
       SET observed_status = ?, observed_condition = ?, adjustment_applied = ?, notes = ?, checked_at = NOW()
       WHERE id = ?`,
      [observed_status, observed_condition || item.observed_condition, apply_adjustment ? 1 : 0, notes || null, itemId]
    );

    if (apply_adjustment) {
      const targetCopyStatus =
        observed_status === 'found'
          ? item.expected_status === 'borrowed'
            ? 'borrowed'
            : 'available'
          : observed_status;
      await conn.execute(
        'UPDATE book_copies SET status = ?, book_condition = ? WHERE id = ?',
        [targetCopyStatus, observed_condition || item.observed_condition, item.book_copy_id]
      );
      await recalculateBookCounts(conn, item.book_id);
    }

    // Recalculate audit totals
    await conn.execute(
      `UPDATE inventory_audits SET
         total_found = (SELECT COUNT(*) FROM inventory_audit_items WHERE audit_id = ? AND observed_status = 'found'),
         total_missing = (SELECT COUNT(*) FROM inventory_audit_items WHERE audit_id = ? AND observed_status IN ('missing', 'lost')),
         total_damaged = (SELECT COUNT(*) FROM inventory_audit_items WHERE audit_id = ? AND observed_status = 'damaged')
       WHERE id = ?`,
      [auditId, auditId, auditId, auditId]
    );

    return true;
  });
}

async function completeAudit(auditId) {
  await db.query(
    `UPDATE inventory_audits SET status = 'completed', completed_at = NOW() WHERE id = ?`,
    [auditId]
  );
}

module.exports = {
  findCopies,
  updateCopy,
  listShelves,
  createShelf,
  listAudits,
  createAudit,
  getAuditDetail,
  updateAuditItem,
  completeAudit,
};
