const crypto = require('crypto');

function generateCode(prefix, num = null) {
  const year = new Date().getFullYear();
  if (num !== null && num !== undefined) {
    return `${prefix}-${year}-${String(num).padStart(4, '0')}`;
  }
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${rand}`;
}

function generateBarcode(bookId, sequence) {
  const paddedBook = String(bookId).padStart(5, '0');
  const paddedSeq = String(sequence).padStart(3, '0');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ALMS${paddedBook}${paddedSeq}${suffix}`;
}

function generateIsbn13() {
  // Generate valid ISBN-13 with 978 prefix and check digit
  const digits = [9, 7, 8];
  for (let i = 0; i < 9; i++) {
    digits.push(Math.floor(Math.random() * 10));
  }
  const sum = digits.reduce((acc, d, idx) => acc + d * (idx % 2 === 0 ? 1 : 3), 0);
  const check = (10 - (sum % 10)) % 10;
  digits.push(check);
  return digits.join('');
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

module.exports = {
  generateCode,
  generateBarcode,
  generateIsbn13,
  slugify,
};
