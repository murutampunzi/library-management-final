const express = require('express');
const inventoryController = require('../controllers/inventoryController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');

const router = express.Router();
router.use(authenticate);

router.get('/copies', requirePermission('inventory.manage', 'books.manage'), inventoryController.listCopies);
router.patch('/copies/:id', requirePermission('inventory.manage', 'books.manage'), inventoryController.updateCopy);

router.get('/shelves', inventoryController.listShelves);
router.post('/shelves', requirePermission('inventory.manage'), inventoryController.createShelf);

router.get('/audits', requirePermission('inventory.audit', 'inventory.manage'), inventoryController.listAudits);
router.post('/audits', requirePermission('inventory.audit', 'inventory.manage'), inventoryController.createAudit);
router.get('/audits/:id', requirePermission('inventory.audit', 'inventory.manage'), inventoryController.getAuditDetail);
router.patch('/audits/:auditId/items/:itemId', requirePermission('inventory.audit', 'inventory.manage'), inventoryController.updateAuditItem);
router.post('/audits/:id/complete', requirePermission('inventory.audit', 'inventory.manage'), inventoryController.completeAudit);

module.exports = router;
