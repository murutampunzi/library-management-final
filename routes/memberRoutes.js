const express = require('express');
const memberController = require('../controllers/memberController');
const { authenticate } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');
const { validateRequest } = require('../middleware/validateMiddleware');
const { createMemberValidator, updateMemberValidator } = require('../validators/memberValidator');
const { uploadMemberPhoto } = require('../config/upload');

const router = express.Router();
router.use(authenticate);

router.get('/', requirePermission('members.view', 'members.manage'), memberController.listMembers);
router.post('/', requirePermission('members.manage'), uploadMemberPhoto.single('avatar'), createMemberValidator, validateRequest, memberController.createMember);
router.get('/:id', memberController.getMember);
router.get('/:id/card', memberController.getMemberCard);
router.put('/:id', requirePermission('members.manage'), uploadMemberPhoto.single('avatar'), updateMemberValidator, validateRequest, memberController.updateMember);
router.patch('/:id/status', requirePermission('members.suspend', 'members.manage'), memberController.changeStatus);
router.post('/:id/renew', requirePermission('members.renew', 'members.manage'), memberController.renewMembership);

module.exports = router;
