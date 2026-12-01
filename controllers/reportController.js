const reportModel = require('../models/reportModel');
const reportService = require('../services/reportService');
const { success } = require('../utils/apiResponse');

const REPORT_COLUMNS = {
  books: [
    { key: 'book_code', label: 'Book ID', width: 16 },
    { key: 'isbn', label: 'ISBN', width: 18 },
    { key: 'title', label: 'Title', width: 32 },
    { key: 'author', label: 'Author', width: 22 },
    { key: 'category', label: 'Category', width: 20 },
    { key: 'total_copies', label: 'Total', width: 10 },
    { key: 'available_copies', label: 'Available', width: 10 },
    { key: 'borrow_count', label: 'Borrows', width: 10 },
  ],
  members: [
    { key: 'membership_number', label: 'Member No', width: 18 },
    { key: 'full_name', label: 'Full Name', width: 26 },
    { key: 'email', label: 'Email', width: 26 },
    { key: 'membership_type', label: 'Type', width: 14 },
    { key: 'account_status', label: 'Status', width: 14 },
    { key: 'expiration_date', label: 'Expires', width: 16 },
    { key: 'total_borrows', label: 'Borrows', width: 10 },
    { key: 'outstanding_fines', label: 'Fines', width: 12 },
  ],
  borrowings: [
    { key: 'transaction_code', label: 'Transaction', width: 18 },
    { key: 'membership_number', label: 'Member No', width: 16 },
    { key: 'member_name', label: 'Member Name', width: 24 },
    { key: 'book_title', label: 'Book Title', width: 30 },
    { key: 'copy_number', label: 'Copy', width: 14 },
    { key: 'issue_date', label: 'Issued', width: 20 },
    { key: 'due_date', label: 'Due Date', width: 20 },
    { key: 'item_status', label: 'Status', width: 14 },
  ],
  finances_fines: [
    { key: 'fine_code', label: 'Fine ID', width: 16 },
    { key: 'membership_number', label: 'Member No', width: 16 },
    { key: 'member_name', label: 'Member', width: 24 },
    { key: 'fine_type', label: 'Type', width: 12 },
    { key: 'amount', label: 'Amount', width: 12 },
    { key: 'paid_amount', label: 'Paid', width: 12 },
    { key: 'balance', label: 'Balance', width: 12 },
    { key: 'status', label: 'Status', width: 12 },
  ],
  finances_payments: [
    { key: 'receipt_number', label: 'Receipt No', width: 18 },
    { key: 'fine_code', label: 'Fine ID', width: 16 },
    { key: 'membership_number', label: 'Member No', width: 16 },
    { key: 'member_name', label: 'Member', width: 24 },
    { key: 'amount', label: 'Amount', width: 12 },
    { key: 'payment_method', label: 'Method', width: 16 },
    { key: 'payment_reference', label: 'Reference', width: 18 },
    { key: 'payment_date', label: 'Date', width: 20 },
  ],
};

async function sendFormatted(res, format, title, cols, rows, summary = {}) {
  const fmt = String(format || 'json').toLowerCase();
  if (fmt === 'csv') {
    const csv = reportService.toCsv(cols, rows);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${title.toLowerCase().replace(/\s+/g, '-')}.csv"`);
    return res.send(csv);
  }
  if (fmt === 'xlsx') {
    const buf = await reportService.toExcelBuffer(title, cols, rows);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${title.toLowerCase().replace(/\s+/g, '-')}.xlsx"`);
    return res.send(buf);
  }
  if (fmt === 'pdf') {
    const buf = await reportService.toPdfBuffer(title, cols, rows, summary);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${title.toLowerCase().replace(/\s+/g, '-')}.pdf"`);
    return res.send(buf);
  }
  return success(res, { rows, summary });
}

async function booksReport(req, res, next) {
  try {
    const rows = await reportModel.getBookReport(req.query);
    return sendFormatted(res, req.query.format, 'Books Report', REPORT_COLUMNS.books, rows);
  } catch (err) {
    next(err);
  }
}

async function membersReport(req, res, next) {
  try {
    const rows = await reportModel.getMemberReport(req.query);
    return sendFormatted(res, req.query.format, 'Members Report', REPORT_COLUMNS.members, rows);
  } catch (err) {
    next(err);
  }
}

async function borrowingsReport(req, res, next) {
  try {
    const rows = await reportModel.getBorrowingReport(req.query);
    return sendFormatted(res, req.query.format, 'Borrowings Report', REPORT_COLUMNS.borrowings, rows);
  } catch (err) {
    next(err);
  }
}

async function financesReport(req, res, next) {
  try {
    const { rows, summary } = await reportModel.getFinanceReport(req.query);
    const isPayments = ['payments', 'daily_payments', 'monthly_payments'].includes(req.query.type);
    const cols = isPayments ? REPORT_COLUMNS.finances_payments : REPORT_COLUMNS.finances_fines;
    return sendFormatted(res, req.query.format, 'Financial Report', cols, rows, summary);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  booksReport,
  membersReport,
  borrowingsReport,
  financesReport,
};
