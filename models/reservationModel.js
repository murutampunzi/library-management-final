const db = require('../config/db');

async function findAll({ search = '', status = '', member_id = '', page = 1, limit = 15 } = {}) {
  const where = ['1=1'];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(r.reservation_code LIKE ? OR bk.title LIKE ? OR m.membership_number LIKE ? OR up.full_name LIKE ?)');
    params.push(like, like, like, like);
  }
  if (status) {
    where.push('r.status = ?');
    params.push(status);
  }
  if (member_id) {
    where.push('r.member_id = ?');
    params.push(Number(member_id));
  }

  const whereSql = where.join(' AND ');
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(*) AS total
     FROM reservations r
     JOIN books bk ON bk.id = r.book_id
     JOIN members m ON m.id = r.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     WHERE ${whereSql}`,
    params
  );

  const rows = await db.query(
    `SELECT r.*, bk.title AS book_title, bk.isbn, bk.available_copies,
            bc.copy_number, m.membership_number, up.full_name AS member_name,
            rq.queue_position
     FROM reservations r
     JOIN books bk ON bk.id = r.book_id
     LEFT JOIN book_copies bc ON bc.id = r.book_copy_id
     JOIN members m ON m.id = r.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     LEFT JOIN reservation_queue rq ON rq.reservation_id = r.id
     WHERE ${whereSql}
     ORDER BY r.reservation_date DESC
     LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

module.exports = { findAll };
