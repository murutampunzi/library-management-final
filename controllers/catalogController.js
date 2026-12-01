const categoryModel = require('../models/categoryModel');
const authorModel = require('../models/authorModel');
const publisherModel = require('../models/publisherModel');
const AppError = require('../utils/appError');
const { success, created } = require('../utils/apiResponse');

// Categories
async function listCategories(req, res, next) {
  try {
    const rows = await categoryModel.findAll(req.query.search || '');
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function createCategory(req, res, next) {
  try {
    const id = await categoryModel.create(req.body);
    return created(res, { id }, 'Category created.');
  } catch (err) {
    next(err);
  }
}

async function updateCategory(req, res, next) {
  try {
    await categoryModel.update(req.params.id, req.body);
    return success(res, null, 'Category updated.');
  } catch (err) {
    next(err);
  }
}

async function deleteCategory(req, res, next) {
  try {
    const result = await categoryModel.remove(req.params.id);
    if (result.blocked) return next(new AppError(result.reason, 409));
    return success(res, null, 'Category deleted.');
  } catch (err) {
    next(err);
  }
}

// Authors
async function listAuthors(req, res, next) {
  try {
    const rows = await authorModel.findAll(req.query.search || '');
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function createAuthor(req, res, next) {
  try {
    const id = await authorModel.create(req.body);
    return created(res, { id }, 'Author created.');
  } catch (err) {
    next(err);
  }
}

async function updateAuthor(req, res, next) {
  try {
    await authorModel.update(req.params.id, req.body);
    return success(res, null, 'Author updated.');
  } catch (err) {
    next(err);
  }
}

async function deleteAuthor(req, res, next) {
  try {
    const result = await authorModel.remove(req.params.id);
    if (result.blocked) return next(new AppError(result.reason, 409));
    return success(res, null, 'Author deleted.');
  } catch (err) {
    next(err);
  }
}

// Publishers
async function listPublishers(req, res, next) {
  try {
    const rows = await publisherModel.findAll(req.query.search || '');
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function createPublisher(req, res, next) {
  try {
    const id = await publisherModel.create(req.body);
    return created(res, { id }, 'Publisher created.');
  } catch (err) {
    next(err);
  }
}

async function updatePublisher(req, res, next) {
  try {
    await publisherModel.update(req.params.id, req.body);
    return success(res, null, 'Publisher updated.');
  } catch (err) {
    next(err);
  }
}

async function deletePublisher(req, res, next) {
  try {
    const result = await publisherModel.remove(req.params.id);
    if (result.blocked) return next(new AppError(result.reason, 409));
    return success(res, null, 'Publisher deleted.');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listAuthors,
  createAuthor,
  updateAuthor,
  deleteAuthor,
  listPublishers,
  createPublisher,
  updatePublisher,
  deletePublisher,
};
