const { body } = require('express-validator');

const createBookValidator = [
  body('title').trim().notEmpty().withMessage('Book title is required.').isLength({ max: 255 }),
  body('author_id').notEmpty().withMessage('Author is required.').isInt({ min: 1 }),
  body('category_id').notEmpty().withMessage('Category is required.').isInt({ min: 1 }),
  body('isbn').optional({ checkFalsy: true }).trim().isLength({ min: 10, max: 30 }).withMessage('ISBN must be 10-30 characters.'),
  body('publication_year').optional({ checkFalsy: true }).isInt({ min: 1000, max: 2100 }).withMessage('Invalid publication year.'),
  body('total_copies').optional().isInt({ min: 1, max: 500 }).withMessage('Total copies must be between 1 and 500.'),
  body('replacement_cost').optional().isFloat({ min: 0 }).withMessage('Replacement cost must be non-negative.'),
];

const updateBookValidator = [
  body('title').optional().trim().notEmpty().withMessage('Book title cannot be empty.'),
  body('author_id').optional().isInt({ min: 1 }),
  body('category_id').optional().isInt({ min: 1 }),
  body('publication_year').optional({ checkFalsy: true }).isInt({ min: 1000, max: 2100 }),
  body('replacement_cost').optional().isFloat({ min: 0 }),
];

const createCategoryValidator = [
  body('name').trim().notEmpty().withMessage('Category name is required.').isLength({ max: 120 }),
  body('parent_id').optional({ nullable: true, checkFalsy: true }).isInt({ min: 1 }),
];

module.exports = {
  createBookValidator,
  updateBookValidator,
  createCategoryValidator,
};
