const express = require('express');
const bookController = require('../controllers/bookController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const { createBookValidator, updateBookValidator } = require('../validators/bookValidator');
const { uploadBookCover, uploadSpreadsheet } = require('../config/upload');

const router = express.Router();
router.use(authenticate);

router.get('/', requirePermission('books.view', 'books.manage'), bookController.listBooks);
router.get('/suggestions', requirePermission('books.view', 'books.manage'), bookController.suggestBooks);
router.get('/generate-isbn', requirePermission('books.manage'), bookController.generateIsbn);
router.get('/export', requirePermission('books.import_export', 'reports.export'), bookController.exportBooks);
router.post('/import', requirePermission('books.import_export', 'books.manage'), uploadSpreadsheet.single('file'), bookController.importBooks);
router.get('/:id', requirePermission('books.view', 'books.manage'), bookController.getBook);
router.post('/', requirePermission('books.manage'), uploadBookCover.single('cover_image'), createBookValidator, validateRequest, bookController.createBook);
router.put('/:id', requirePermission('books.manage'), uploadBookCover.single('cover_image'), updateBookValidator, validateRequest, bookController.updateBook);
router.post('/:id/copies', requirePermission('books.manage', 'inventory.manage'), bookController.addBookCopy);
router.delete('/:id', requirePermission('books.delete'), bookController.deleteBook);

module.exports = router;
