const AppError = require('../utils/appError');

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have the required role to perform this action.', 403));
    }
    next();
  };
}

function requirePermission(...requiredPermissions) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (req.user.role === 'super_admin') {
      return next();
    }
    const userPerms = new Set(req.user.permissions || []);
    const hasAny = requiredPermissions.some((perm) => userPerms.has(perm));
    if (!hasAny) {
      return next(new AppError('Insufficient permissions for this operation.', 403));
    }
    next();
  };
}

module.exports = {
  requireRole,
  requirePermission,
};
