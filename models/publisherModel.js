const db = require('../config/db');

async function findAll(search = '') {
  const where = search ? 'WHERE p.name LIKE ? OR p.email LIKE ?' : '';
  const params = search ? [`%${search}%`, `%${search}%`] : [];
  return db.query(
    `SELECT p.*, (SELECT COUNT(*) FROM books b WHERE b.publisher_id = p.id) AS book_count
     FROM publishers p
     ${where}
     ORDER BY p.name ASC`,
    params
  );
}

async function create({ name, address = null, phone = null, email = null, website = null }) {
  const [res] = await db.pool.execute(
    'INSERT INTO publishers (name, address, phone, email, website) VALUES (?, ?, ?, ?, ?)',
    [name, address || null, phone || null, email || null, website || null]
  );
  return res.insertId;
}

async function update(id, { name, address = null, phone = null, email = null, website = null }) {
  await db.query(
    'UPDATE publishers SET name = ?, address = ?, phone = ?, email = ?, website = ? WHERE id = ?',
    [name, address || null, phone || null, email || null, website || null, id]
  );
}

async function remove(id) {
  const [[{ count }]] = await db.pool.execute('SELECT COUNT(*) AS count FROM books WHERE publisher_id = ?', [id]);
  if (count > 0) return { blocked: true, reason: 'Publisher is linked to existing books.' };
  await db.query('DELETE FROM publishers WHERE id = ?', [id]);
  return { blocked: false };
}

module.exports = { findAll, create, update, remove };
