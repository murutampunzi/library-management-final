const db = require('../config/db');
const { slugify } = require('../utils/codeGenerator');

async function findAll(search = '') {
  const where = search ? 'WHERE c.name LIKE ? OR c.description LIKE ?' : '';
  const params = search ? [`%${search}%`, `%${search}%`] : [];
  return db.query(
    `SELECT c.*, p.name AS parent_name,
            (SELECT COUNT(*) FROM books b WHERE b.category_id = c.id OR b.subcategory_id = c.id) AS book_count
     FROM categories c
     LEFT JOIN categories p ON p.id = c.parent_id
     ${where}
     ORDER BY COALESCE(c.parent_id, c.id), c.parent_id IS NOT NULL, c.name ASC`,
    params
  );
}

async function create({ name, parent_id = null, description = null }) {
  const baseSlug = slugify(name) || 'category';
  const slug = parent_id ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
  const [res] = await db.pool.execute(
    'INSERT INTO categories (name, slug, parent_id, description) VALUES (?, ?, ?, ?)',
    [name, slug, parent_id || null, description || null]
  );
  return res.insertId;
}

async function update(id, { name, parent_id = null, description = null }) {
  await db.query(
    'UPDATE categories SET name = ?, parent_id = ?, description = ? WHERE id = ?',
    [name, parent_id || null, description || null, id]
  );
}

async function remove(id) {
  const [[{ count }]] = await db.pool.execute(
    'SELECT COUNT(*) AS count FROM books WHERE category_id = ? OR subcategory_id = ?',
    [id, id]
  );
  if (count > 0) {
    return { blocked: true, reason: 'Category is assigned to existing books.' };
  }
  await db.query('DELETE FROM categories WHERE id = ?', [id]);
  return { blocked: false };
}

module.exports = { findAll, create, update, remove };
