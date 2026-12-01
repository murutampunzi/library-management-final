const bookModel = require('../models/bookModel');
const AppError = require('../utils/appError');
const { success, created, paginated } = require('../utils/apiResponse');
const { logAudit } = require('../services/auditService');
const { importBooksFromFile } = require('../services/importExportService');
const reportService = require('../services/reportService');
const { generateIsbn13 } = require('../utils/codeGenerator');

async function listBooks(req, res, next) {
  try {
    const result = await bookModel.findAll(req.query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function suggestBooks(req, res, next) {
  try {
    const rows = await bookModel.findSuggestions(req.query.q || '');
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function getBook(req, res, next) {
  try {
    const book = await bookModel.findById(req.params.id);
    if (!book) return next(new AppError('Book not found.', 404));
    return success(res, book);
  } catch (err) {
    next(err);
  }
}

async function createBook(req, res, next) {
  try {
    const payload = { ...req.body };
    if (req.file) {
      payload.cover_image = `/api/files/books/${req.file.filename}`;
    }
    const bookId = await bookModel.create(payload);
    const book = await bookModel.findById(bookId);

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'BOOK_CREATE',
      entityType: 'book',
      entityId: bookId,
      description: `Registered book "${book.title}" (${book.book_code}) with ${book.total_copies} copies`,
      newValues: { book_code: book.book_code, title: book.title, isbn: book.isbn },
      req,
    });

    return created(res, book, 'Book registered successfully.');
  } catch (err) {
    next(err);
  }
}

async function updateBook(req, res, next) {
  try {
    const existing = await bookModel.findById(req.params.id);
    if (!existing) return next(new AppError('Book not found.', 404));

    const payload = { ...req.body };
    if (req.file) {
      payload.cover_image = `/api/files/books/${req.file.filename}`;
    }

    await bookModel.update(req.params.id, payload);
    const updated = await bookModel.findById(req.params.id);

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'BOOK_UPDATE',
      entityType: 'book',
      entityId: Number(req.params.id),
      description: `Updated book "${updated.title}" (${updated.book_code})`,
      oldValues: { title: existing.title, isbn: existing.isbn },
      newValues: { title: updated.title, isbn: updated.isbn },
      req,
    });

    return success(res, updated, 'Book updated successfully.');
  } catch (err) {
    next(err);
  }
}

async function deleteBook(req, res, next) {
  try {
    const existing = await bookModel.findById(req.params.id);
    if (!existing) return next(new AppError('Book not found.', 404));

    const result = await bookModel.remove(req.params.id);
    if (result.blocked) {
      return next(new AppError(result.reason, 409));
    }

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'BOOK_DELETE',
      entityType: 'book',
      entityId: Number(req.params.id),
      description: `Deleted book "${existing.title}" (${existing.book_code})`,
      oldValues: { book_code: existing.book_code, title: existing.title },
      req,
    });

    return success(res, null, 'Book deleted successfully.');
  } catch (err) {
    next(err);
  }
}

async function addBookCopy(req, res, next) {
  try {
    const copy = await bookModel.addCopy(req.params.id, req.body);
    if (!copy) return next(new AppError('Book not found.', 404));

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'BOOK_COPY_ADD',
      entityType: 'book_copy',
      entityId: copy.id,
      description: `Added copy ${copy.copy_number} (${copy.barcode}) to book #${req.params.id}`,
      req,
    });

    return created(res, copy, 'Book copy added.');
  } catch (err) {
    next(err);
  }
}

async function generateIsbn(_req, res) {
  return success(res, { isbn: generateIsbn13() });
}

async function importBooks(req, res, next) {
  try {
    if (!req.file) return next(new AppError('Please upload a CSV or Excel file.', 400));
    const result = await importBooksFromFile(req.file, req.user, req);
    return success(res, result, `Imported ${result.imported} book(s).`);
  } catch (err) {
    next(err);
  }
}

async function exportBooks(req, res, next) {
  try {
    const format = String(req.query.format || 'csv').toLowerCase();
    const { rows } = await bookModel.findAll({ ...req.query, page: 1, limit: 10000 });
    const cols = [
      { key: 'book_code', label: 'Book ID', width: 18 },
      { key: 'isbn', label: 'ISBN', width: 18 },
      { key: 'title', label: 'Title', width: 36 },
      { key: 'author_name', label: 'Author', width: 24 },
      { key: 'publisher_name', label: 'Publisher', width: 22 },
      { key: 'category_name', label: 'Category', width: 20 },
      { key: 'publication_year', label: 'Year', width: 10 },
      { key: 'total_copies', label: 'Total', width: 10 },
      { key: 'available_copies', label: 'Available', width: 10 },
      { key: 'borrowed_copies', label: 'Borrowed', width: 10 },
      { key: 'rack_number', label: 'Rack', width: 12 },
    ];

    if (format === 'xlsx') {
      const buf = await reportService.toExcelBuffer('Books Catalog', cols, rows);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="books-catalog.xlsx"');
      return res.send(buf);
    }
    if (format === 'pdf') {
      const buf = await reportService.toPdfBuffer('Library Books Catalog', cols, rows);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="books-catalog.pdf"');
      return res.send(buf);
    }
    const csv = reportService.toCsv(cols, rows);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="books-catalog.csv"');
    return res.send(csv);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listBooks,
  suggestBooks,
  getBook,
  createBook,
  updateBook,
  deleteBook,
  addBookCopy,
  generateIsbn,
  importBooks,
  exportBooks,
};
