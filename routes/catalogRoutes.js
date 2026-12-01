const express = require('express');
const catalogController = require('../controllers/catalogController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const { createCategoryValidator } = require('../validators/bookValidator');

const router = express.Router();
router.use(authenticate);

// Categories
router.get('/categories', catalogController.listCategories);
router.post('/categories', requirePermission('categories.manage'), createCategoryValidator, validateRequest, catalogController.createCategory);
router.put('/categories/:id', requirePermission('categories.manage'), createCategoryValidator, validateRequest, catalogController.updateCategory);
router.delete('/categories/:id', requirePermission('categories.manage'), catalogController.deleteCategory);

// Authors
router.get('/authors', catalogController.listAuthors);
router.post('/authors', requirePermission('authors.manage'), catalogController.createAuthor);
router.put('/authors/:id', requirePermission('authors.manage'), catalogController.updateAuthor);
router.delete('/authors/:id', requirePermission('authors.manage'), catalogController.deleteAuthor);

// Publishers
router.get('/publishers', catalogController.listPublishers);
router.post('/publishers', requirePermission('publishers.manage'), catalogController.createPublisher);
router.put('/publishers/:id', requirePermission('publishers.manage'), catalogController.updatePublisher);
router.delete('/publishers/:id', requirePermission('publishers.manage'), catalogController.deletePublisher);

module.exports = router;
