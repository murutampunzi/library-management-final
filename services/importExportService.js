const path = require('path');
const { parse } = require('csv-parse/sync');
const ExcelJS = require('exceljs');
const db = require('../config/db');
const AppError = require('../utils/appError');
const { generateCode, generateBarcode, generateIsbn13, slugify } = require('../utils/codeGenerator');
const { logAudit } = require('./auditService');

async function parseBooksSpreadsheet(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext === '.csv') {
    const records = parse(file.buffer.toString('utf8'), {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
    return records;
  }

  if (ext === '.xlsx') {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file.buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new AppError('Excel file contains no worksheets.', 400);

    const headers = [];
    const records = [];
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell((cell, colNumber) => {
          headers[colNumber] = String(cell.value || '').trim();
        });
      } else {
        const obj = {};
        let hasData = false;
        headers.forEach((h, idx) => {
          if (h) {
            const val = row.getCell(idx).value;
            const text = val && typeof val === 'object' && val.text ? val.text : val;
            obj[h] = text !== null && text !== undefined ? String(text).trim() : '';
            if (obj[h]) hasData = true;
          }
        });
        if (hasData) records.push(obj);
      }
    });
    return records;
  }

  throw new AppError('Unsupported file format.', 400);
}

async function importBooksFromFile(file, actingUser, req) {
  const rawRows = await parseBooksSpreadsheet(file);
  if (!rawRows.length) {
    throw new AppError('No valid rows found in the uploaded file.', 400);
  }

  const results = { imported: 0, skipped: 0, errors: [] };

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i];
    // Normalize header keys case-insensitively
    const norm = {};
    for (const [k, v] of Object.entries(raw)) {
      norm[String(k).toLowerCase().replace(/\s+/g, '_')] = v;
    }

    const title = norm.title || norm.book_title;
    const authorName = norm.author || norm.author_name || 'Unknown Author';
    const categoryName = norm.category || norm.category_name || 'General';
    const publisherName = norm.publisher || norm.publisher_name || null;
    const isbn = (norm.isbn || '').trim() || generateIsbn13();
    const copiesCount = Math.max(1, parseInt(norm.total_copies || norm.copies || '1', 10) || 1);
    const pubYear = parseInt(norm.publication_year || norm.year || '', 10) || null;
    const edition = norm.edition || '1st Edition';
    const language = norm.language || 'English';
    const rackNumber = norm.rack_number || norm.rack || 'R-A1';
    const shelfLocation = norm.shelf_location || 'Main Floor';
    const replacementCost = parseFloat(norm.replacement_cost || '25') || 25;

    if (!title) {
      results.skipped++;
      results.errors.push(`Row ${i + 2}: Missing book title`);
      continue;
    }

    try {
      await db.withTransaction(async (conn) => {
        // Resolve or create author
        let [aRows] = await conn.execute('SELECT id FROM authors WHERE name = ? LIMIT 1', [authorName]);
        let authorId = aRows[0]?.id;
        if (!authorId) {
          const [aRes] = await conn.execute('INSERT INTO authors (name) VALUES (?)', [authorName]);
          authorId = aRes.insertId;
        }

        // Resolve or create publisher
        let publisherId = null;
        if (publisherName) {
          const [pRows] = await conn.execute('SELECT id FROM publishers WHERE name = ? LIMIT 1', [publisherName]);
          publisherId = pRows[0]?.id;
          if (!publisherId) {
            const [pRes] = await conn.execute('INSERT INTO publishers (name) VALUES (?)', [publisherName]);
            publisherId = pRes.insertId;
          }
        }

        // Resolve or create category
        const catSlug = slugify(categoryName) || 'general';
        let [cRows] = await conn.execute('SELECT id FROM categories WHERE slug = ? OR name = ? LIMIT 1', [
          catSlug,
          categoryName,
        ]);
        let categoryId = cRows[0]?.id;
        if (!categoryId) {
          const [cRes] = await conn.execute(
            'INSERT INTO categories (name, slug) VALUES (?, ?)',
            [categoryName, catSlug]
          );
          categoryId = cRes.insertId;
        }

        const [[{ nextSeq }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS nextSeq FROM books');
        const bookCode = generateCode('BK', nextSeq);

        const [bRes] = await conn.execute(
          `INSERT INTO books (
            book_code, isbn, title, author_id, publisher_id, publication_year, edition,
            language, category_id, description, shelf_location, rack_number,
            total_copies, available_copies, book_condition, replacement_cost, registration_date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'good', ?, CURDATE())`,
          [
            bookCode,
            isbn,
            title,
            authorId,
            publisherId,
            pubYear,
            edition,
            language,
            categoryId,
            norm.description || null,
            shelfLocation,
            rackNumber,
            copiesCount,
            copiesCount,
            replacementCost,
          ]
        );
        const bookId = bRes.insertId;
        await conn.execute('INSERT IGNORE INTO book_categories (book_id, category_id) VALUES (?, ?)', [
          bookId,
          categoryId,
        ]);

        const [[{ copyStart }]] = await conn.execute('SELECT COALESCE(MAX(id), 0) + 1 AS copyStart FROM book_copies');
        for (let c = 0; c < copiesCount; c++) {
          const copyNo = `CPY-${String(copyStart + c).padStart(5, '0')}`;
          const barcode = generateBarcode(bookId, c + 1);
          await conn.execute(
            `INSERT INTO book_copies (book_id, copy_number, barcode, rack_number, status, book_condition, acquisition_date)
             VALUES (?, ?, ?, ?, 'available', 'good', CURDATE())`,
            [bookId, copyNo, barcode, rackNumber]
          );
        }
      });
      results.imported++;
    } catch (err) {
      results.skipped++;
      results.errors.push(`Row ${i + 2} ("${title}"): ${err.message}`);
    }
  }

  await logAudit({
    userId: actingUser.id,
    username: actingUser.username,
    actionType: 'BOOK_BULK_IMPORT',
    entityType: 'book',
    description: `Bulk imported ${results.imported} book(s) (${results.skipped} skipped)`,
    req,
  });

  return results;
}

module.exports = {
  importBooksFromFile,
};
