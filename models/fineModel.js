const db = require('../config/db');
const { generateCode } = require('../utils/codeGenerator');

async function findAllFines({ search = '', status = '', member_id = '', page = 1, limit = 15 } = {}) {
  const where = ['1=1'];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(f.fine_code LIKE ? OR f.reason LIKE ? OR m.membership_number LIKE ? OR up.full_name LIKE ?)');
    params.push(like, like, like, like);
  }
  if (status === 'unpaid_only') {
    where.push("f.status IN ('unpaid', 'partial', 'adjusted') AND f.balance > 0");
  } else if (status) {
    where.push('f.status = ?');
    params.push(status);
  }
  if (member_id) {
    where.push('f.member_id = ?');
    params.push(Number(member_id));
  }

  const whereSql = where.join(' AND ');
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(*) AS total
     FROM fines f
     JOIN members m ON m.id = f.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     WHERE ${whereSql}`,
    params
  );

  const rows = await db.query(
    `SELECT f.*, m.membership_number, up.full_name AS member_name,
            b.transaction_code, aup.full_name AS assessed_by_name
     FROM fines f
     JOIN members m ON m.id = f.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     LEFT JOIN borrowings b ON b.id = f.borrowing_id
     LEFT JOIN user_profiles aup ON aup.user_id = f.assessed_by_user_id
     WHERE ${whereSql}
     ORDER BY f.created_at DESC
     LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

async function createManualFine({ member_id, borrowing_id = null, fine_type = 'manual', amount, reason, assessed_by_user_id }) {
  const [[{ nextSeq }]] = await db.pool.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM fines');
  const fineCode = generateCode('FIN', nextSeq);
  const amt = Number(amount);

  const [res] = await db.pool.execute(
    `INSERT INTO fines (
      fine_code, member_id, borrowing_id, fine_type, amount,
      paid_amount, adjusted_amount, balance, status, reason, assessed_by_user_id
    ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, 'unpaid', ?, ?)`,
    [fineCode, member_id, borrowing_id || null, fine_type, amt, amt, reason, assessed_by_user_id]
  );

  return { id: res.insertId, fine_code: fineCode };
}

async function findAllPayments({ search = '', payment_method = '', member_id = '', page = 1, limit = 15 } = {}) {
  const where = ['1=1'];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(p.payment_code LIKE ? OR p.receipt_number LIKE ? OR p.payment_reference LIKE ? OR f.fine_code LIKE ? OR up.full_name LIKE ? OR m.membership_number LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  if (payment_method) {
    where.push('p.payment_method = ?');
    params.push(payment_method);
  }
  if (member_id) {
    where.push('p.member_id = ?');
    params.push(Number(member_id));
  }

  const whereSql = where.join(' AND ');
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(*) AS total
     FROM payments p
     JOIN fines f ON f.id = p.fine_id
     JOIN members m ON m.id = p.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     WHERE ${whereSql}`,
    params
  );

  const rows = await db.query(
    `SELECT p.*, f.fine_code, f.fine_type, f.reason AS fine_reason,
            m.membership_number, up.full_name AS member_name,
            sup.full_name AS received_by_name
     FROM payments p
     JOIN fines f ON f.id = p.fine_id
     JOIN members m ON m.id = p.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     JOIN users su ON su.id = p.received_by_user_id
     LEFT JOIN user_profiles sup ON sup.user_id = su.id
     WHERE ${whereSql}
     ORDER BY p.payment_date DESC
     LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

module.exports = {
  findAllFines,
  createManualFine,
  findAllPayments,
};
