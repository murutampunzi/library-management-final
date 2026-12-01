const reportModel = require('../models/reportModel');
const db = require('../config/db');
const { success } = require('../utils/apiResponse');

async function getAdminDashboard(_req, res, next) {
  try {
    const data = await reportModel.getAdminDashboard();
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getLibrarianDashboard(_req, res, next) {
  try {
    const data = await reportModel.getLibrarianDashboard();
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function getMemberDashboard(req, res, next) {
  try {
    const data = await reportModel.getMemberDashboard(req.user.member_id, req.user.id);
    return success(res, data);
  } catch (err) {
    next(err);
  }
}

async function globalSearch(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return success(res, { books: [], members: [], borrowings: [] });
    const like = `%${q}%`;

    const books = await db.query(
      `SELECT b.id, b.book_code, b.isbn, b.title, b.available_copies, a.name AS author_name
       FROM books b LEFT JOIN authors a ON a.id = b.author_id
       WHERE b.title LIKE ? OR b.isbn LIKE ? OR b.book_code LIKE ? OR a.name LIKE ?
       LIMIT 8`,
      [like, like, like, like]
    );

    let members = [];
    let borrowings = [];
    if (req.user.role !== 'member') {
      members = await db.query(
        `SELECT m.id, m.membership_number, m.account_status, up.full_name, u.email
         FROM members m JOIN users u ON u.id = m.user_id LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE m.membership_number LIKE ? OR up.full_name LIKE ? OR u.email LIKE ?
         LIMIT 6`,
        [like, like, like]
      );
      borrowings = await db.query(
        `SELECT b.id, b.transaction_code, b.status, b.due_date, up.full_name AS member_name
         FROM borrowings b JOIN members m ON m.id = b.member_id LEFT JOIN user_profiles up ON up.user_id = m.user_id
         WHERE b.transaction_code LIKE ? OR up.full_name LIKE ?
         LIMIT 6`,
        [like, like]
      );
    }

    return success(res, { books, members, borrowings });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAdminDashboard,
  getLibrarianDashboard,
  getMemberDashboard,
  globalSearch,
};
