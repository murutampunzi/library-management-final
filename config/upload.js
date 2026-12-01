const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const env = require('./env');
const AppError = require('../utils/appError');

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function createImageStorage(subfolder) {
  const targetDir = path.join(__dirname, '..', 'uploads', subfolder);
  ensureDir(targetDir);

  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      ensureDir(targetDir);
      cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_IMAGE_EXTS.has(ext) ? ext : '.png';
      cb(null, `${subfolder}-${crypto.randomUUID()}${safeExt}`);
    },
  });
}

function imageFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(file.mimetype) || !ALLOWED_IMAGE_EXTS.has(ext)) {
    return cb(new AppError('Only JPG, PNG, GIF, and WebP image files are allowed.', 400));
  }
  cb(null, true);
}

const maxBytes = env.security.uploadMaxSizeMb * 1024 * 1024;

const uploadBookCover = multer({
  storage: createImageStorage('books'),
  fileFilter: imageFileFilter,
  limits: { fileSize: maxBytes },
});

const uploadMemberPhoto = multer({
  storage: createImageStorage('members'),
  fileFilter: imageFileFilter,
  limits: { fileSize: maxBytes },
});

const uploadLibraryLogo = multer({
  storage: createImageStorage('library'),
  fileFilter: imageFileFilter,
  limits: { fileSize: maxBytes },
});

const uploadSpreadsheet = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!['.csv', '.xlsx'].includes(ext)) {
      return cb(new AppError('Only .csv and .xlsx files are supported for bulk import.', 400));
    }
    cb(null, true);
  },
  limits: { fileSize: 10 * 1024 * 1024 },
});

module.exports = {
  uploadBookCover,
  uploadMemberPhoto,
  uploadLibraryLogo,
  uploadSpreadsheet,
};
