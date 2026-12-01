const db = require('../config/db');

async function getAdminDashboard() {
  const [[stats]] = await db.pool.execute(`
    SELECT
      (SELECT COUNT(*) FROM books) AS total_books,
      (SELECT COALESCE(SUM(total_copies), 0) FROM books) AS total_copies,
      (SELECT COALESCE(SUM(available_copies), 0) FROM books) AS available_books,
      (SELECT COALESCE(SUM(borrowed_copies), 0) FROM books) AS borrowed_books,
      (SELECT COUNT(*) FROM members) AS total_members,
      (SELECT COUNT(*) FROM librarians) AS total_librarians,
      (SELECT COUNT(*) FROM borrowing_items WHERE status = 'overdue') AS overdue_books,
      (SELECT COUNT(*) FROM reservations WHERE status IN ('pending', 'waiting', 'ready')) AS reserved_books,
      (SELECT COALESCE(SUM(balance), 0) FROM fines WHERE balance > 0) AS outstanding_fines,
      (SELECT COALESCE(SUM(amount), 0) FROM payments) AS total_fines_collected
  `);

  const [recentMembers, recentBooks, recentBorrowings, recentReturns, borrowingsByMonth, booksByCategory] =
    await Promise.all([
      db.query(
        `SELECT m.id, m.membership_number, m.membership_type, m.account_status, m.registration_date, up.full_name, u.email
         FROM members m JOIN users u ON u.id = m.user_id LEFT JOIN user_profiles up ON up.user_id = u.id
         ORDER BY m.created_at DESC LIMIT 5`
      ),
      db.query(
        `SELECT b.id, b.book_code, b.title, b.total_copies, b.available_copies, b.registration_date, a.name AS author_name, c.name AS category_name
         FROM books b LEFT JOIN authors a ON a.id = b.author_id LEFT JOIN categories c ON c.id = b.category_id
         ORDER BY b.created_at DESC LIMIT 5`
      ),
      db.query(
        `SELECT b.id, b.transaction_code, b.issue_date, b.due_date, b.status, up.full_name AS member_name,
                GROUP_CONCAT(bk.title SEPARATOR ', ') AS titles
         FROM borrowings b
         JOIN members m ON m.id = b.member_id LEFT JOIN user_profiles up ON up.user_id = m.user_id
         LEFT JOIN borrowing_items bi ON bi.borrowing_id = b.id LEFT JOIN books bk ON bk.id = bi.book_id
         GROUP BY b.id ORDER BY b.issue_date DESC LIMIT 6`
      ),
      db.query(
        `SELECT r.id, r.return_code, r.return_date, r.overdue_days, r.fine_amount, up.full_name AS member_name, bk.title
         FROM returns r
         JOIN members m ON m.id = r.member_id LEFT JOIN user_profiles up ON up.user_id = m.user_id
         JOIN book_copies bc ON bc.id = r.book_copy_id JOIN books bk ON bk.id = bc.book_id
         ORDER BY r.return_date DESC LIMIT 6`
      ),
      db.query(
        `SELECT DATE_FORMAT(issue_date, '%Y-%m') AS month, COUNT(*) AS count
         FROM borrowings
         WHERE issue_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
         GROUP BY DATE_FORMAT(issue_date, '%Y-%m')
         ORDER BY month ASC`
      ),
      db.query(
        `SELECT c.name AS category, COUNT(b.id) AS count
         FROM categories c
         LEFT JOIN books b ON b.category_id = c.id
         WHERE c.parent_id IS NULL
         GROUP BY c.id, c.name
         HAVING count > 0
         ORDER BY count DESC LIMIT 8`
      ),
    ]);

  return {
    stats,
    recentMembers,
    recentBooks,
    recentBorrowings,
    recentReturns,
    charts: { borrowingsByMonth, booksByCategory },
  };
}

async function getLibrarianDashboard() {
  const [[stats]] = await db.pool.execute(`
    SELECT
      (SELECT COUNT(*) FROM borrowings WHERE DATE(issue_date) = CURDATE()) AS issued_today,
      (SELECT COUNT(*) FROM returns WHERE DATE(return_date) = CURDATE()) AS returned_today,
      (SELECT COUNT(*) FROM borrowing_items WHERE status = 'overdue') AS overdue_books,
      (SELECT COUNT(*) FROM reservations WHERE status IN ('pending', 'waiting', 'ready')) AS pending_reservations,
      (SELECT COUNT(*) FROM book_copies WHERE status IN ('damaged', 'missing', 'lost')) AS books_needing_attention
  `);

  const [overdueList, pendingReservations, recentMembers, booksAttention, todaysActivities] =
    await Promise.all([
      db.query(
        `SELECT bi.id, b.transaction_code, bk.title, bc.copy_number, up.full_name AS member_name,
                m.membership_number, bi.due_date, DATEDIFF(NOW(), bi.due_date) AS overdue_days
         FROM borrowing_items bi
         JOIN borrowings b ON b.id = bi.borrowing_id
         JOIN members m ON m.id = b.member_id LEFT JOIN user_profiles up ON up.user_id = m.user_id
         JOIN books bk ON bk.id = bi.book_id JOIN book_copies bc ON bc.id = bi.book_copy_id
         WHERE bi.status = 'overdue'
         ORDER BY bi.due_date ASC LIMIT 10`
      ),
      db.query(
        `SELECT r.id, r.reservation_code, r.status, r.reservation_date, bk.title, bk.available_copies, up.full_name AS member_name
         FROM reservations r
         JOIN books bk ON bk.id = r.book_id
         JOIN members m ON m.id = r.member_id LEFT JOIN user_profiles up ON up.user_id = m.user_id
         WHERE r.status IN ('pending', 'waiting', 'ready')
         ORDER BY r.reservation_date ASC LIMIT 8`
      ),
      db.query(
        `SELECT m.id, m.membership_number, m.membership_type, m.registration_date, up.full_name
         FROM members m JOIN users u ON u.id = m.user_id LEFT JOIN user_profiles up ON up.user_id = u.id
         ORDER BY m.created_at DESC LIMIT 5`
      ),
      db.query(
        `SELECT bc.id, bc.copy_number, bc.barcode, bc.status, bc.book_condition, bk.title
         FROM book_copies bc JOIN books bk ON bk.id = bc.book_id
         WHERE bc.status IN ('damaged', 'missing', 'lost') OR bc.book_condition IN ('poor', 'damaged')
         ORDER BY bc.updated_at DESC LIMIT 8`
      ),
      db.query(
        `SELECT action_type, description, username_snapshot, created_at
         FROM audit_logs
         WHERE DATE(created_at) = CURDATE()
         ORDER BY created_at DESC LIMIT 12`
      ),
    ]);

  return {
    stats,
    overdueList,
    pendingReservations,
    recentMembers,
    booksAttention,
    todaysActivities,
  };
}

async function getMemberDashboard(memberId, userId) {
  if (!memberId) {
    return {
      stats: { active_borrows: 0, overdue_books: 0, outstanding_fines: 0, active_reservations: 0 },
      currentBorrowed: [],
      borrowingHistory: [],
      activeReservations: [],
      recommendedBooks: [],
      notifications: [],
    };
  }

  const [[stats]] = await db.pool.execute(
    `SELECT
      (SELECT COUNT(*) FROM borrowing_items bi JOIN borrowings b ON b.id = bi.borrowing_id
       WHERE b.member_id = ? AND bi.status IN ('borrowed', 'overdue')) AS active_borrows,
      (SELECT COUNT(*) FROM borrowing_items bi JOIN borrowings b ON b.id = bi.borrowing_id
       WHERE b.member_id = ? AND bi.status = 'overdue') AS overdue_books,
      (SELECT COALESCE(SUM(balance), 0) FROM fines WHERE member_id = ? AND balance > 0) AS outstanding_fines,
      (SELECT COUNT(*) FROM reservations WHERE member_id = ? AND status IN ('pending', 'waiting', 'ready')) AS active_reservations`,
    [memberId, memberId, memberId, memberId]
  );

  const [currentBorrowed, borrowingHistory, activeReservations, notifications, recommendedBooks] =
    await Promise.all([
      db.query(
        `SELECT b.transaction_code, b.issue_date, bi.due_date, bi.status, bk.id AS book_id, bk.title, a.name AS author_name, bc.copy_number
         FROM borrowing_items bi
         JOIN borrowings b ON b.id = bi.borrowing_id
         JOIN books bk ON bk.id = bi.book_id LEFT JOIN authors a ON a.id = bk.author_id
         JOIN book_copies bc ON bc.id = bi.book_copy_id
         WHERE b.member_id = ? AND bi.status IN ('borrowed', 'overdue')
         ORDER BY bi.due_date ASC`,
        [memberId]
      ),
      db.query(
        `SELECT b.transaction_code, b.issue_date, bi.due_date, bi.returned_at, bi.status, bk.id AS book_id, bk.title
         FROM borrowing_items bi
         JOIN borrowings b ON b.id = bi.borrowing_id
         JOIN books bk ON bk.id = bi.book_id
         WHERE b.member_id = ?
         ORDER BY b.issue_date DESC LIMIT 10`,
        [memberId]
      ),
      db.query(
        `SELECT r.*, bk.title, rq.queue_position
         FROM reservations r
         JOIN books bk ON bk.id = r.book_id
         LEFT JOIN reservation_queue rq ON rq.reservation_id = r.id
         WHERE r.member_id = ? AND r.status IN ('pending', 'waiting', 'ready')
         ORDER BY r.reservation_date DESC`,
        [memberId]
      ),
      db.query(
        `SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 8`,
        [userId]
      ),
      // Recommend books from member's borrowed categories or most popular available books
      db.query(
        `SELECT bk.id, bk.title, bk.isbn, bk.available_copies, bk.cover_image, a.name AS author_name, c.name AS category_name,
                (SELECT COUNT(*) FROM borrowing_items bi2 WHERE bi2.book_id = bk.id) AS borrow_popularity
         FROM books bk
         LEFT JOIN authors a ON a.id = bk.author_id
         LEFT JOIN categories c ON c.id = bk.category_id
         WHERE bk.available_copies > 0
           AND bk.id NOT IN (
             SELECT bi3.book_id FROM borrowing_items bi3
             JOIN borrowings b3 ON b3.id = bi3.borrowing_id
             WHERE b3.member_id = ? AND bi3.status IN ('borrowed', 'overdue')
           )
         ORDER BY
           (bk.category_id IN (
             SELECT DISTINCT bk4.category_id FROM borrowing_items bi4
             JOIN borrowings b4 ON b4.id = bi4.borrowing_id
             JOIN books bk4 ON bk4.id = bi4.book_id
             WHERE b4.member_id = ?
           )) DESC,
           borrow_popularity DESC,
           bk.created_at DESC
         LIMIT 6`,
        [memberId, memberId]
      ),
    ]);

  return {
    stats,
    currentBorrowed,
    borrowingHistory,
    activeReservations,
    recommendedBooks,
    notifications,
  };
}

async function getBookReport({ type = 'all', category_id = '', startDate = '', endDate = '' } = {}) {
  const where = ['1=1'];
  const params = [];

  if (category_id) {
    where.push('b.category_id = ?');
    params.push(Number(category_id));
  }
  if (startDate) {
    where.push('b.registration_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('b.registration_date <= ?');
    params.push(endDate);
  }
  if (type === 'available') where.push('b.available_copies > 0');
  if (type === 'borrowed') where.push('b.borrowed_copies > 0');
  if (type === 'damaged') where.push('b.damaged_copies > 0');
  if (type === 'lost') where.push('b.lost_copies > 0');

  let orderSql = 'b.title ASC';
  if (type === 'most_borrowed') orderSql = 'borrow_count DESC, b.title ASC';
  if (type === 'least_borrowed') orderSql = 'borrow_count ASC, b.title ASC';

  const rows = await db.query(
    `SELECT b.book_code, b.isbn, b.title, a.name AS author, c.name AS category,
            p.name AS publisher, b.publication_year, b.total_copies,
            b.available_copies, b.borrowed_copies, b.damaged_copies, b.lost_copies,
            (SELECT COUNT(*) FROM borrowing_items bi WHERE bi.book_id = b.id) AS borrow_count
     FROM books b
     LEFT JOIN authors a ON a.id = b.author_id
     LEFT JOIN categories c ON c.id = b.category_id
     LEFT JOIN publishers p ON p.id = b.publisher_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${orderSql}`,
    params
  );

  return rows;
}

async function getMemberReport({ type = 'all', startDate = '', endDate = '' } = {}) {
  const where = ['1=1'];
  const params = [];
  if (type === 'active') where.push("m.account_status = 'active'");
  if (type === 'suspended') where.push("m.account_status = 'suspended'");
  if (type === 'expired') where.push("(m.account_status = 'expired' OR m.expiration_date < CURDATE())");
  if (startDate) {
    where.push('m.registration_date >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('m.registration_date <= ?');
    params.push(endDate);
  }

  const orderSql = type === 'most_active' ? 'total_borrows DESC' : 'm.registration_date DESC';
  return db.query(
    `SELECT m.membership_number, up.full_name, u.email, up.phone,
            m.membership_type, m.account_status, m.registration_date, m.expiration_date,
            (SELECT COUNT(*) FROM borrowings b WHERE b.member_id = m.id) AS total_borrows,
            (SELECT COALESCE(SUM(f.balance), 0) FROM fines f WHERE f.member_id = m.id AND f.balance > 0) AS outstanding_fines
     FROM members m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN user_profiles up ON up.user_id = u.id
     WHERE ${where.join(' AND ')}
     ORDER BY ${orderSql}`,
    params
  );
}

async function getBorrowingReport({ type = 'all', startDate = '', endDate = '' } = {}) {
  const where = ['1=1'];
  const params = [];

  if (type === 'daily') where.push('DATE(b.issue_date) = CURDATE()');
  if (type === 'weekly') where.push('b.issue_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)');
  if (type === 'monthly') where.push('MONTH(b.issue_date) = MONTH(CURDATE()) AND YEAR(b.issue_date) = YEAR(CURDATE())');
  if (type === 'annual') where.push('YEAR(b.issue_date) = YEAR(CURDATE())');
  if (type === 'overdue') where.push("bi.status = 'overdue'");
  if (type === 'returned') where.push("bi.status = 'returned'");
  if (type === 'unreturned') where.push("bi.status IN ('borrowed', 'overdue')");

  if (startDate) {
    where.push('DATE(b.issue_date) >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('DATE(b.issue_date) <= ?');
    params.push(endDate);
  }

  return db.query(
    `SELECT b.transaction_code, m.membership_number, up.full_name AS member_name,
            bk.title AS book_title, bc.copy_number, b.issue_date, bi.due_date,
            bi.returned_at, bi.status AS item_status
     FROM borrowing_items bi
     JOIN borrowings b ON b.id = bi.borrowing_id
     JOIN members m ON m.id = b.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     JOIN books bk ON bk.id = bi.book_id
     JOIN book_copies bc ON bc.id = bi.book_copy_id
     WHERE ${where.join(' AND ')}
     ORDER BY b.issue_date DESC`,
    params
  );
}

async function getFinanceReport({ type = 'all', startDate = '', endDate = '' } = {}) {
  if (type === 'payments' || type === 'daily_payments' || type === 'monthly_payments') {
    const where = ['1=1'];
    const params = [];
    if (type === 'daily_payments') where.push('DATE(p.payment_date) = CURDATE()');
    if (type === 'monthly_payments') where.push('MONTH(p.payment_date) = MONTH(CURDATE()) AND YEAR(p.payment_date) = YEAR(CURDATE())');
    if (startDate) {
      where.push('DATE(p.payment_date) >= ?');
      params.push(startDate);
    }
    if (endDate) {
      where.push('DATE(p.payment_date) <= ?');
      params.push(endDate);
    }

    const rows = await db.query(
      `SELECT p.payment_code, p.receipt_number, f.fine_code, m.membership_number,
              up.full_name AS member_name, p.amount, p.payment_method,
              p.payment_reference, p.payment_date, sup.full_name AS received_by
       FROM payments p
       JOIN fines f ON f.id = p.fine_id
       JOIN members m ON m.id = p.member_id
       LEFT JOIN user_profiles up ON up.user_id = m.user_id
       JOIN users su ON su.id = p.received_by_user_id
       LEFT JOIN user_profiles sup ON sup.user_id = su.id
       WHERE ${where.join(' AND ')}
       ORDER BY p.payment_date DESC`,
      params
    );
    const totalCollected = rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    return { rows, summary: { total_collected: totalCollected.toFixed(2) } };
  }

  const where = ['1=1'];
  const params = [];
  if (type === 'outstanding') where.push('f.balance > 0');
  if (type === 'collected') where.push('f.paid_amount > 0');
  if (startDate) {
    where.push('DATE(f.created_at) >= ?');
    params.push(startDate);
  }
  if (endDate) {
    where.push('DATE(f.created_at) <= ?');
    params.push(endDate);
  }

  const rows = await db.query(
    `SELECT f.fine_code, m.membership_number, up.full_name AS member_name,
            f.fine_type, f.amount, f.paid_amount, f.adjusted_amount, f.balance,
            f.status, f.reason, f.created_at
     FROM fines f
     JOIN members m ON m.id = f.member_id
     LEFT JOIN user_profiles up ON up.user_id = m.user_id
     WHERE ${where.join(' AND ')}
     ORDER BY f.created_at DESC`,
    params
  );

  const summary = {
    total_fines_generated: rows.reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(2),
    total_fines_collected: rows.reduce((s, r) => s + Number(r.paid_amount || 0), 0).toFixed(2),
    total_outstanding: rows.reduce((s, r) => s + Number(r.balance || 0), 0).toFixed(2),
  };

  return { rows, summary };
}

module.exports = {
  getAdminDashboard,
  getLibrarianDashboard,
  getMemberDashboard,
  getBookReport,
  getMemberReport,
  getBorrowingReport,
  getFinanceReport,
};
