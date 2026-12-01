const db = require('../config/db');

async function findAllBorrowings({ search = '', status = '', member_id = '', page = 1, limit = 15 } = {}) {
  const where = ['1=1'];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(b.transaction_code LIKE ? OR m.membership_number LIKE ? OR up.full_name LIKE ? OR bk.title LIKE ? OR bc.barcode LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (status) {
    where.push('b.status = ?');
    params.push(status);
  }
  if (member_id) {
    where.push('b.member_id = ?');
    params.push(Number(member_id));
  }

  const whereSql = where.join(' AND ');
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(DISTINCT b.id) AS total
     FROM borrowings b
     JOIN members m ON m.id = b.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     LEFT JOIN borrowing_items bi ON bi.borrowing_id = b.id
     LEFT JOIN books bk ON bk.id = bi.book_id
     LEFT JOIN book_copies bc ON bc.id = bi.book_copy_id
     WHERE ${whereSql}`,
    params
  );

  const rows = await db.query(
    `SELECT b.*, m.membership_number, up.full_name AS member_name,
            iu.username AS issued_by_username, iup.full_name AS issued_by_name,
            GROUP_CONCAT(DISTINCT bk.title SEPARATOR ', ') AS book_titles,
            COUNT(bi.id) AS item_count,
            SUM(CASE WHEN bi.status IN ('borrowed', 'overdue') THEN 1 ELSE 0 END) AS unreturned_count
     FROM borrowings b
     JOIN members m ON m.id = b.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     JOIN users iu ON iu.id = b.issued_by_user_id
     LEFT JOIN user_profiles iup ON iup.user_id = iu.id
     LEFT JOIN borrowing_items bi ON bi.borrowing_id = b.id
     LEFT JOIN books bk ON bk.id = bi.book_id
     LEFT JOIN book_copies bc ON bc.id = bi.book_copy_id
     WHERE ${whereSql}
     GROUP BY b.id
     ORDER BY b.issue_date DESC
     LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

async function findBorrowingById(id) {
  const rows = await db.query(
    `SELECT b.*, m.membership_number, m.membership_type, u.email AS member_email,
            up.full_name AS member_name, up.phone AS member_phone,
            iup.full_name AS issued_by_name, iu.username AS issued_by_username
     FROM borrowings b
     JOIN members m ON m.id = b.member_id
     JOIN users u ON u.id = m.user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     JOIN users iu ON iu.id = b.issued_by_user_id
     LEFT JOIN user_profiles iup ON iup.user_id = iu.id
     WHERE b.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) return null;

  const items = await db.query(
    `SELECT bi.*, bk.title, bk.isbn, bk.book_code, bc.copy_number, bc.barcode, bc.rack_number
     FROM borrowing_items bi
     JOIN books bk ON bk.id = bi.book_id
     JOIN book_copies bc ON bc.id = bi.book_copy_id
     WHERE bi.borrowing_id = ?`,
    [id]
  );

  return { ...rows[0], items };
}

async function findActiveItems({ search = '', member_id = '' } = {}) {
  const where = ["bi.status IN ('borrowed', 'overdue')"];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(b.transaction_code LIKE ? OR bc.barcode LIKE ? OR bc.copy_number LIKE ? OR bk.title LIKE ? OR m.membership_number LIKE ? OR up.full_name LIKE ?)');
    params.push(like, like, like, like, like, like);
  }
  if (member_id) {
    where.push('b.member_id = ?');
    params.push(Number(member_id));
  }

  return db.query(
    `SELECT bi.id AS borrowing_item_id, bi.borrowing_id, bi.book_id, bi.book_copy_id,
            bi.due_date, bi.status AS item_status, bi.condition_on_issue,
            b.transaction_code, b.issue_date, b.member_id,
            m.membership_number, up.full_name AS member_name,
            bk.title, bk.isbn, bk.replacement_cost,
            bc.copy_number, bc.barcode,
            GREATEST(0, DATEDIFF(NOW(), bi.due_date)) AS overdue_days
     FROM borrowing_items bi
     JOIN borrowings b ON b.id = bi.borrowing_id
     JOIN members m ON m.id = b.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     JOIN books bk ON bk.id = bi.book_id
     JOIN book_copies bc ON bc.id = bi.book_copy_id
     WHERE ${where.join(' AND ')}
     ORDER BY bi.due_date ASC`,
    params
  );
}

async function findReturns({ search = '', member_id = '', page = 1, limit = 15 } = {}) {
  const where = ['1=1'];
  const params = [];
  if (search) {
    const like = `%${search}%`;
    where.push('(r.return_code LIKE ? OR b.transaction_code LIKE ? OR bk.title LIKE ? OR bc.barcode LIKE ? OR up.full_name LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (member_id) {
    where.push('r.member_id = ?');
    params.push(Number(member_id));
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(*) AS total
     FROM returns r
     JOIN borrowings b ON b.id = r.borrowing_id
     JOIN book_copies bc ON bc.id = r.book_copy_id
     JOIN books bk ON bk.id = bc.book_id
     JOIN members m ON m.id = r.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     WHERE ${where.join(' AND ')}`,
    params
  );

  const rows = await db.query(
    `SELECT r.*, b.transaction_code, bk.title AS book_title, bc.copy_number, bc.barcode,
            m.membership_number, up.full_name AS member_name,
            sup.full_name AS processed_by_name
     FROM returns r
     JOIN borrowings b ON b.id = r.borrowing_id
     JOIN book_copies bc ON bc.id = r.book_copy_id
     JOIN books bk ON bk.id = bc.book_id
     JOIN members m ON m.id = r.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     JOIN users su ON su.id = r.processed_by_user_id
     LEFT JOIN user_profiles sup ON sup.user_id = su.id
     WHERE ${where.join(' AND ')}
     ORDER BY r.return_date DESC
     LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

module.exports = {
  findAllBorrowings,
  findBorrowingById,
  findActiveItems,
  findReturns,
};
