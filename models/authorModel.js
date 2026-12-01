const db = require('../config/db');

async function findAll(search = '') {
  const where = search ? 'WHERE a.name LIKE ? OR a.nationality LIKE ?' : '';
  const params = search ? [`%${search}%`, `%${search}%`] : [];
  return db.query(
    `SELECT a.*, (SELECT COUNT(*) FROM books b WHERE b.author_id = a.id) AS book_count
     FROM authors a
     ${where}
     ORDER BY a.name ASC`,
    params
  );
}

async function create({ name, biography = null, nationality = null, birth_year = null }) {
  const [res] = await db.pool.execute(
    'INSERT INTO authors (name, biography, nationality, birth_year) VALUES (?, ?, ?, ?)',
    [name, biography || null, nationality || null, birth_year || null]
  );
  return res.insertId;
}

async function update(id, { name, biography = null, nationality = null, birth_year = null }) {
  await db.query(
    'UPDATE authors SET name = ?, biography = ?, nationality = ?, birth_year = ? WHERE id = ?',
    [name, biography || null, nationality || null, birth_year || null, id]
  );
}

async function remove(id) {
  const [[{ count }]] = await db.pool.execute('SELECT COUNT(*) AS count FROM books WHERE author_id = ?', [id]);
  if (count > 0) return { blocked: true, reason: 'Author has registered books in the catalog.' };
  await db.query('DELETE FROM authors WHERE id = ?', [id]);
  return { blocked: false };
}

module.exports = { findAll, create, update, remove };
