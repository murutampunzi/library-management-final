const db = require('../config/db');
const { generateCode, generateBarcode, generateIsbn13 } = require('../utils/codeGenerator');

const ALLOWED_SORT_COLS = {
  title: 'b.title',
  author: 'a.name',
  year: 'b.publication_year',
  available: 'b.available_copies',
  created_at: 'b.created_at',
  registration_date: 'b.registration_date',
};

async function findAll(filters = {}) {
  const {
    search = '',
    category_id,
    author_id,
    publisher_id,
    publication_year,
    availability,
    book_condition,
    sort_by = 'created_at',
    sort_dir = 'DESC',
    page = 1,
    limit = 12,
  } = filters;

  const where = ['1=1'];
  const params = [];

  if (search) {
    const like = `%${search}%`;
    where.push('(b.title LIKE ? OR b.isbn LIKE ? OR b.book_code LIKE ? OR a.name LIKE ? OR p.name LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (category_id) {
    where.push('(b.category_id = ? OR b.subcategory_id = ?)');
    params.push(Number(category_id), Number(category_id));
  }
  if (author_id) {
    where.push('b.author_id = ?');
    params.push(Number(author_id));
  }
  if (publisher_id) {
    where.push('b.publisher_id = ?');
    params.push(Number(publisher_id));
  }
  if (publication_year) {
    where.push('b.publication_year = ?');
    params.push(Number(publication_year));
  }
  if (availability === 'available') {
    where.push('b.available_copies > 0');
  } else if (availability === 'unavailable') {
    where.push('b.available_copies = 0');
  }
  if (book_condition) {
    where.push('b.book_condition = ?');
    params.push(book_condition);
  }

  const whereSql = where.join(' AND ');
  const sortCol = ALLOWED_SORT_COLS[sort_by] || 'b.created_at';
  const dir = String(sort_dir).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));
  const offset = (pageNum - 1) * limitNum;

  const [[{ total }]] = await db.pool.execute(
    `SELECT COUNT(*) AS total
     FROM books b
     LEFT JOIN authors a ON a.id = b.author_id
     LEFT JOIN publishers p ON p.id = b.publisher_id
     WHERE ${whereSql}`,
    params
  );

  const rows = await db.query(
    `SELECT b.*, a.name AS author_name, p.name AS publisher_name,
            c.name AS category_name, sc.name AS subcategory_name,
            s.shelf_code
     FROM books b
     LEFT JOIN authors a ON a.id = b.author_id
     LEFT JOIN publishers p ON p.id = b.publisher_id
     LEFT JOIN categories c ON c.id = b.category_id
     LEFT JOIN categories sc ON sc.id = b.subcategory_id
     LEFT JOIN shelves s ON s.id = b.shelf_id
     WHERE ${whereSql}
     ORDER BY ${sortCol} ${dir}
     LIMIT ${limitNum} OFFSET ${offset}`,
    params
  );

  return { rows, total, page: pageNum, limit: limitNum };
}

async function findSuggestions(queryText) {
  if (!queryText || !queryText.trim()) return [];
  const like = `%${queryText.trim()}%`;
  return db.query(
    `SELECT b.id, b.book_code, b.isbn, b.title, a.name AS author_name, b.available_copies
     FROM books b
     LEFT JOIN authors a ON a.id = b.author_id
     WHERE b.title LIKE ? OR b.isbn LIKE ? OR a.name LIKE ? OR b.book_code LIKE ?
     ORDER BY b.available_copies DESC, b.title ASC
     LIMIT 8`,
    [like, like, like, like]
  );
}

async function findById(id) {
  const rows = await db.query(
    `SELECT b.*, a.name AS author_name, a.biography AS author_biography,
            p.name AS publisher_name, c.name AS category_name,
            sc.name AS subcategory_name, s.shelf_code, s.location_name AS shelf_name
     FROM books b
     LEFT JOIN authors a ON a.id = b.author_id
     LEFT JOIN publishers p ON p.id = b.publisher_id
     LEFT JOIN categories c ON c.id = b.category_id
     LEFT JOIN categories sc ON sc.id = b.subcategory_id
     LEFT JOIN shelves s ON s.id = b.shelf_id
     WHERE b.id = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) return null;

  const copies = await db.query(
    `SELECT bc.*, s.shelf_code
     FROM book_copies bc
     LEFT JOIN shelves s ON s.id = bc.shelf_id
     WHERE bc.book_id = ?
     ORDER BY bc.id ASC`,
    [id]
  );

  return { ...rows[0], copies };
}

async function create(data) {
  return db.withTransaction(async (conn) => {
    const [[{ nextSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM books');
    const bookCode = data.book_code || generateCode('BK', nextSeq);
    const isbn = data.isbn || generateIsbn13();
    const totalCopies = Math.max(1, parseInt(data.total_copies, 10) || 1);

    const [res] = await conn.execute(
      `INSERT INTO books (
        book_code, isbn, title, author_id, publisher_id, publication_year, edition,
        language, category_id, subcategory_id, description, cover_image,
        shelf_id, shelf_location, rack_number, total_copies, available_copies,
        book_condition, replacement_cost, registration_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE())`,
      [
        bookCode,
        isbn,
        data.title,
        data.author_id,
        data.publisher_id || null,
        data.publication_year || null,
        data.edition || null,
        data.language || 'English',
        data.category_id,
        data.subcategory_id || null,
        data.description || null,
        data.cover_image || null,
        data.shelf_id || null,
        data.shelf_location || null,
        data.rack_number || null,
        totalCopies,
        totalCopies,
        data.book_condition || 'good',
        data.replacement_cost ?? 25.0,
      ]
    );
    const bookId = res.insertId;

    await conn.execute('INSERT IGNORE INTO book_categories (book_id, category_id) VALUES (?, ?)', [
      bookId,
      data.category_id,
    ]);
    if (data.subcategory_id) {
      await conn.execute('INSERT IGNORE INTO book_categories (book_id, category_id) VALUES (?, ?)', [
        bookId,
        data.subcategory_id,
      ]);
    }

    const [[{ copyStart }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS copyStart FROM book_copies');
    for (let i = 0; i < totalCopies; i++) {
      const copyNo = `CPY-${String(copyStart + i).padStart(5, '0')}`;
      const barcode = generateBarcode(bookId, i + 1);
      await conn.execute(
        `INSERT INTO book_copies (
          book_id, copy_number, barcode, shelf_id, rack_number, status, book_condition, acquisition_date
        ) VALUES (?, ?, ?, ?, ?, 'available', ?, CURDATE())`,
        [bookId, copyNo, barcode, data.shelf_id || null, data.rack_number || null, data.book_condition || 'good']
      );
    }

    return bookId;
  });
}

async function update(id, data) {
  const fields = [];
  const params = [];
  const updatable = [
    'isbn',
    'title',
    'author_id',
    'publisher_id',
    'publication_year',
    'edition',
    'language',
    'category_id',
    'subcategory_id',
    'description',
    'cover_image',
    'shelf_id',
    'shelf_location',
    'rack_number',
    'book_condition',
    'replacement_cost',
  ];

  for (const key of updatable) {
    if (data[key] !== undefined) {
      fields.push(`${key} = ?`);
      params.push(data[key] === '' ? null : data[key]);
    }
  }

  if (!fields.length) return;
  params.push(id);
  await db.query(`UPDATE books SET ${fields.join(', ')} WHERE id = ?`, params);
}

async function addCopy(bookId, data = {}) {
  return db.withTransaction(async (conn) => {
    const [bookRows] = await conn.execute('SELECT shelf_id, rack_number, book_condition FROM books WHERE id = ?', [
      bookId,
    ]);
    if (!bookRows.length) return null;
    const book = bookRows[0];

    const [[{ copySeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS copySeq FROM book_copies');
    const [[{ bookCopyCount }]] = await conn.execute(
      'SELECT COUNT(*) AS bookCopyCount FROM book_copies WHERE book_id = ?',
      [bookId]
    );
    const copyNo = data.copy_number || `CPY-${String(copySeq).padStart(5, '0')}`;
    const barcode = data.barcode || generateBarcode(bookId, bookCopyCount + 1);

    const [res] = await conn.execute(
      `INSERT INTO book_copies (
        book_id, copy_number, barcode, shelf_id, rack_number, status, book_condition, acquisition_date, notes
      ) VALUES (?, ?, ?, ?, ?, 'available', ?, CURDATE(), ?)`,
      [
        bookId,
        copyNo,
        barcode,
        data.shelf_id || book.shelf_id || null,
        data.rack_number || book.rack_number || null,
        data.book_condition || book.book_condition || 'good',
        data.notes || null,
      ]
    );

    await conn.execute(
      `UPDATE books SET
         total_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ?),
         available_copies = (SELECT COUNT(*) FROM book_copies WHERE book_id = ? AND status = 'available')
       WHERE id = ?`,
      [bookId, bookId, bookId]
    );

    return { id: res.insertId, copy_number: copyNo, barcode };
  });
}

async function remove(id) {
  const [[{ historyCount }]] = await db.pool.execute(
    'SELECT COUNT(*) AS historyCount FROM borrowing_items WHERE book_id = ?',
    [id]
  );
  if (historyCount > 0) {
    return { blocked: true, reason: 'Cannot delete book with existing borrowing history. Withdraw copies instead.' };
  }

  const [[{ resCount }]] = await db.pool.execute(
    `SELECT COUNT(*) AS resCount FROM reservations WHERE book_id = ? AND status IN ('pending', 'waiting', 'ready')`,
    [id]
  );
  if (resCount > 0) {
    return { blocked: true, reason: 'Cannot delete book with active reservations.' };
  }

  await db.query('DELETE FROM books WHERE id = ?', [id]);
  return { blocked: false };
}

module.exports = {
  findAll,
  findSuggestions,
  findById,
  create,
  update,
  addCopy,
  remove,
};
