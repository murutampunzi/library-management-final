const QRCode = require('qrcode');
const memberModel = require('../models/memberModel');
const db = require('../config/db');
const AppError = require('../utils/appError');
const { success, created, paginated } = require('../utils/apiResponse');
const { logAudit } = require('../services/auditService');
const { createNotification } = require('../services/notificationService');

async function listMembers(req, res, next) {
  try {
    const result = await memberModel.findAll(req.query);
    return paginated(res, result.rows, result.total, result.page, result.limit);
  } catch (err) {
    next(err);
  }
}

async function getMember(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (req.user.role === 'member' && req.user.member_id !== targetId) {
      return next(new AppError('Access denied.', 403));
    }
    const member = await memberModel.findById(targetId);
    if (!member) return next(new AppError('Member not found.', 404));
    return success(res, member);
  } catch (err) {
    next(err);
  }
}

async function createMember(req, res, next) {
  try {
    const payload = { ...req.body };
    if (req.file) {
      payload.avatar_path = `/api/files/members/${req.file.filename}`;
    }
    const createdInfo = await memberModel.create(payload);
    const member = await memberModel.findById(createdInfo.memberId);

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'MEMBER_CREATE',
      entityType: 'member',
      entityId: createdInfo.memberId,
      description: `Registered member ${member.full_name} (${createdInfo.membershipNumber})`,
      req,
    });

    return created(res, member, 'Member registered successfully.');
  } catch (err) {
    next(err);
  }
}

async function updateMember(req, res, next) {
  try {
    const existing = await memberModel.findById(req.params.id);
    if (!existing) return next(new AppError('Member not found.', 404));

    const payload = { ...req.body };
    if (req.file) {
      payload.avatar_path = `/api/files/members/${req.file.filename}`;
    }

    await memberModel.update(req.params.id, payload);
    const updated = await memberModel.findById(req.params.id);

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'MEMBER_UPDATE',
      entityType: 'member',
      entityId: Number(req.params.id),
      description: `Updated member ${updated.full_name} (${updated.membership_number})`,
      req,
    });

    return success(res, updated, 'Member updated successfully.');
  } catch (err) {
    next(err);
  }
}

async function changeStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!['active', 'inactive', 'suspended'].includes(status)) {
      return next(new AppError('Invalid status value.', 400));
    }
    const existing = await memberModel.findById(req.params.id);
    if (!existing) return next(new AppError('Member not found.', 404));

    await memberModel.update(req.params.id, { account_status: status });

    await createNotification({
      userId: existing.user_id,
      type: 'membership',
      title: `Membership Status: ${status.toUpperCase()}`,
      message: `Your library membership (${existing.membership_number}) status was updated to ${status}.`,
      relatedEntity: 'member',
      relatedId: existing.id,
    });

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'ACCOUNT_CHANGE',
      entityType: 'member',
      entityId: existing.id,
      description: `Changed membership ${existing.membership_number} status from ${existing.account_status} to ${status}`,
      req,
    });

    return success(res, { account_status: status }, `Member status set to ${status}.`);
  } catch (err) {
    next(err);
  }
}

async function renewMembership(req, res, next) {
  try {
    const existing = await memberModel.findById(req.params.id);
    if (!existing) return next(new AppError('Member not found.', 404));

    const settings = await db.query('SELECT membership_duration_days FROM library_settings WHERE id = 1 LIMIT 1');
    const days = parseInt(req.body.days, 10) || settings[0]?.membership_duration_days || 365;

    const baseDate =
      new Date(existing.expiration_date) > new Date() ? new Date(existing.expiration_date) : new Date();
    const newExp = new Date(baseDate.getTime() + days * 86400000).toISOString().slice(0, 10);

    await memberModel.update(req.params.id, {
      expiration_date: newExp,
      account_status: 'active',
    });

    await createNotification({
      userId: existing.user_id,
      type: 'membership',
      title: 'Membership Renewed',
      message: `Your library membership (${existing.membership_number}) has been renewed until ${newExp}.`,
      relatedEntity: 'member',
      relatedId: existing.id,
      sendEmail: true,
    });

    await logAudit({
      userId: req.user.id,
      username: req.user.username,
      actionType: 'MEMBER_RENEW',
      entityType: 'member',
      entityId: existing.id,
      description: `Renewed membership ${existing.membership_number} until ${newExp}`,
      req,
    });

    return success(res, { expiration_date: newExp }, 'Membership renewed successfully.');
  } catch (err) {
    next(err);
  }
}

async function getMemberCard(req, res, next) {
  try {
    const targetId = Number(req.params.id);
    if (req.user.role === 'member' && req.user.member_id !== targetId) {
      return next(new AppError('Access denied.', 403));
    }
    const member = await memberModel.findById(targetId);
    if (!member) return next(new AppError('Member not found.', 404));

    const qrContent = JSON.stringify({
      id: member.id,
      membership_number: member.membership_number,
      name: member.full_name,
      type: member.membership_type,
      expires: member.expiration_date,
    });
    const qrDataUrl = await QRCode.toDataURL(qrContent, { width: 180, margin: 1 });

    const settings = await db.query(
      'SELECT library_name, library_address, contact_phone, library_logo FROM library_settings WHERE id = 1 LIMIT 1'
    );

    return success(res, {
      member: {
        id: member.id,
        membership_number: member.membership_number,
        full_name: member.full_name,
        email: member.email,
        phone: member.phone,
        membership_type: member.membership_type,
        registration_date: member.registration_date,
        expiration_date: member.expiration_date,
        account_status: member.account_status,
        avatar_path: member.avatar_path,
      },
      qrDataUrl,
      library: settings[0] || {},
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMembers,
  getMember,
  createMember,
  updateMember,
  changeStatus,
  renewMembership,
  getMemberCard,
};
