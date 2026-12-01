const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { generateCode, generateBarcode, generateIsbn13, slugify } = require('../utils/codeGenerator');
const { toCsv } = require('../services/reportService');

describe('Code Generator & Utility Functions', () => {
  it('generates formatted sequential codes', () => {
    const code = generateCode('BK', 42);
    assert.match(code, /^BK-\d{4}-0042$/);
  });

  it('generates valid ISBN-13 check digits', () => {
    const isbn = generateIsbn13();
    assert.equal(isbn.length, 13);
    assert.ok(isbn.startsWith('978'));
    const digits = isbn.split('').map(Number);
    const sum = digits.slice(0, 12).reduce((acc, d, idx) => acc + d * (idx % 2 === 0 ? 1 : 3), 0);
    const expectedCheck = (10 - (sum % 10)) % 10;
    assert.equal(digits[12], expectedCheck);
  });

  it('generates unique copy barcodes', () => {
    const b1 = generateBarcode(1, 1);
    const b2 = generateBarcode(1, 2);
    assert.ok(b1.startsWith('ALMS00001001'));
    assert.notEqual(b1, b2);
  });

  it('slugifies category names cleanly', () => {
    assert.equal(slugify('Computer Science & AI'), 'computer-science-ai');
  });

  it('escapes CSV fields properly', () => {
    const csv = toCsv(
      [
        { key: 'title', label: 'Title' },
        { key: 'author', label: 'Author' },
      ],
      [{ title: 'Clean Code, 2nd Ed', author: 'Robert "Bob" Martin' }]
    );
    assert.ok(csv.includes('"Clean Code, 2nd Ed"'));
    assert.ok(csv.includes('"Robert ""Bob"" Martin"'));
  });
});
