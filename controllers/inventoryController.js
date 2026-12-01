const inventoryModel = require('../models/inventoryModel');
const AppError = require('../utils/appError');
const { success, created, paginated } = require('../utils/apiResponse');
const { logAudit } = require('../services/auditService');

async function listCopies(req, res, next) {
  try {
    const result = await inventoryModel.findCopies(req.query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function updateCopy(req, res, next) {
  try {
    const ok = await inventoryModel.updateCopy(req.params.id, req.body);
    if (!ok) return next(new AppError('Book copy not found.', 404));

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'INVENTORY_ADJUST',
      entityType: 'book_copy',
      entityId: Number(req.params.id),
      description: `Updated copy #${req.params.id} status/location`,
      newValues: req.body,
      req,
    });
    return success(res, null, 'Copy updated successfully.');
  } catch (err) {
    next(err);
  }
}

async function listShelves(_req, res, next) {
  try {
    const rows = await inventoryModel.listShelves();
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function createShelf(req, res, next) {
  try {
    const id = await inventoryModel.createShelf(req.body);
    return created(res, { id }, 'Shelf created.');
  } catch (err) {
    next(err);
  }
}

async function listAudits(_req, res, next) {
  try {
    const rows = await inventoryModel.listAudits();
    return success(res, rows);
  } catch (err) {
    next(err);
  }
}

async function createAudit(req, res, next) {
  try {
    const result = await inventoryModel.createAudit({
      title: req.body.title || `Inventory Audit ${new Date().toISOString().slice(0, 10)}`,
      notes: req.body.notes,
      conducted_by_user_id: req.user.id,
    });
    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'INVENTORY_AUDIT',
      entityType: 'inventory_audit',
      entityId: result.id,
      description: `Started inventory audit ${result.audit_code}`,
      req,
    });
    return created(res, result, 'Inventory audit started.');
  } catch (err) {
    next(err);
  }
}

async function getAuditDetail(req, res, next) {
  try {
    const audit = await inventoryModel.getAuditDetail(req.params.id);
    if (!audit) return next(new AppError('Inventory audit not found.', 404));
    return success(res, audit);
  } catch (err) {
    next(err);
  }
}

async function updateAuditItem(req, res, next) {
  try {
    const ok = await inventoryModel.updateAuditItem(req.params.auditId, req.params.itemId, req.body);
    if (!ok) return next(new AppError('Audit item not found.', 404));
    return success(res, null, 'Audit item updated.');
  } catch (err) {
    next(err);
  }
}

async function completeAudit(req, res, next) {
  try {
    await inventoryModel.completeAudit(req.params.id);
    return success(res, null, 'Inventory audit completed.');
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listCopies,
  updateCopy,
  listShelves,
  createShelf,
  listAudits,
  createAudit,
  getAuditDetail,
  updateAuditItem,
  completeAudit,
};
