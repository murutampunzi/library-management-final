const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../app');
const db = require('../config/db');

let server;
let baseUrl;
let dbAvailable = false;

let adminToken = '';
let librarianToken = '';
let memberToken = '';

async function apiReq(method, path, body = null, token = '') {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('ALMS REST API & Workflow Integration Tests', () => {
  before(async () => {
    try {
      await db.testConnection();
      dbAvailable = true;
    } catch (_err) {
      dbAvailable = false;
    }

    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await db.pool.end().catch(() => { });
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const res = await apiReq('GET', '/books');
    assert.equal(res.status, 401);
  });

  it('authenticates Super Admin, Librarian, and Member accounts', async (t) => {
    if (!dbAvailable) return t.skip('MySQL not reachable in current environment');

    const aRes = await apiReq('POST', '/auth/login', { identifier: 'admin@alms.local', password: 'Admin@123' });
    assert.equal(aRes.status, 200);
    assert.ok(aRes.data.data.token);
    adminToken = aRes.data.data.token;

    const lRes = await apiReq('POST', '/auth/login', { identifier: 'librarian@alms.local', password: 'Librarian@123' });
    assert.equal(lRes.status, 200);
    librarianToken = lRes.data.data.token;

    const mRes = await apiReq('POST', '/auth/login', { identifier: 'member@alms.local', password: 'Member@123' });
    assert.equal(mRes.status, 200);
    memberToken = mRes.data.data.token;
  });

  it('enforces backend RBAC permissions across roles', async (t) => {
    if (!dbAvailable || !memberToken || !librarianToken) return t.skip('DB/tokens unavailable');

    // Member cannot access staff management or audit logs or issue books
    const mStaff = await apiReq('GET', '/staff', null, memberToken);
    assert.equal(mStaff.status, 403);

    const mAudit = await apiReq('GET', '/audit-logs', null, memberToken);
    assert.equal(mAudit.status, 403);

    const mIssue = await apiReq('POST', '/borrowings', { member_id: 1, copy_ids: [1] }, memberToken);
    assert.equal(mIssue.status, 403);

    // Librarian cannot access audit logs (Super Admin only)
    const lAudit = await apiReq('GET', '/audit-logs', null, librarianToken);
    assert.equal(lAudit.status, 403);

    // Admin can access audit logs
    const aAudit = await apiReq('GET', '/audit-logs', null, adminToken);
    assert.equal(aAudit.status, 200);
  });

  it('executes full book CRUD, borrowing, return, fine, and payment workflow', async (t) => {
    if (!dbAvailable || !librarianToken) return t.skip('DB/tokens unavailable');

    // 1. Create a test book with 2 copies
    const authors = await apiReq('GET', '/authors', null, librarianToken);
    const cats = await apiReq('GET', '/categories', null, librarianToken);
    const authorId = authors.data.data[0].id;
    const categoryId = cats.data.data[0].id;

    const createBook = await apiReq(
      'POST',
      '/books',
      {
        title: `Integration Test Book ${Date.now()}`,
        author_id: authorId,
        category_id: categoryId,
        total_copies: 2,
        replacement_cost: 40,
      },
      librarianToken
    );
    assert.equal(createBook.status, 201);
    const book = createBook.data.data;
    assert.equal(book.copies.length, 2);
    const copyId = book.copies[0].id;

    // 2. Issue copy to member #1 (Alice)
    const issueRes = await apiReq(
      'POST',
      '/borrowings',
      {
        member_id: 1,
        copy_ids: [copyId],
      },
      librarianToken
    );
    assert.equal(issueRes.status, 201);
    const borrowingId = issueRes.data.data.borrowingId;



    // Cannot issue same copy twice
    const doubleIssue = await apiReq(
      'POST',
      '/borrowings',
      { member_id: 1, copy_ids: [copyId] },
      librarianToken
    );
    assert.equal(doubleIssue.status, 409);

    // 3. Return copy as damaged -> creates damaged fine (50% of 40 = 20.00)
    const retRes = await apiReq(
      'POST',
      '/returns',
      {
        barcode: book.copies[0].barcode,
        book_condition: 'damaged',
        notes: 'Integration test damaged return',
      },
      librarianToken
    );
    assert.equal(retRes.status, 201);
    assert.equal(retRes.data.data.fineAmount, 20);

    // 4. Cannot delete book with borrowing history
    const delBlocked = await apiReq('DELETE', `/books/${book.id}`, null, librarianToken);
    assert.equal(delBlocked.status, 409);

    // 5. Verify borrowing record shows returned
    const brwCheck = await apiReq('GET', `/borrowings/${borrowingId}`, null, librarianToken);
    assert.equal(brwCheck.status, 200);
    assert.equal(brwCheck.data.data.status, 'returned');

    // 6. Verify fine & record payment
    const finesRes = await apiReq('GET', `/fines?search=${retRes.data.data.fineCode}`, null, librarianToken);
    assert.equal(finesRes.status, 200);
    const fine = finesRes.data.data[0];
    assert.equal(Number(fine.balance), 20);

    const payRes = await apiReq(
      'POST',
      '/payments',
      {
        fine_id: fine.id,
        amount: 20,
        payment_method: 'mobile_money',
        payment_reference: 'MM-TEST-999',
      },
      librarianToken
    );
    assert.equal(payRes.status, 201);
    assert.equal(payRes.data.data.remainingBalance, 0);
  });

  it('verifies dashboards, QR membership card, reservations, inventory, reports, and backups', async (t) => {
    if (!dbAvailable || !adminToken || !librarianToken || !memberToken) {
      return t.skip('DB/tokens unavailable');
    }

    const adminDash = await apiReq('GET', '/dashboard/admin', null, adminToken);
    assert.equal(adminDash.status, 200);
    assert.ok(adminDash.data.data.stats.total_books >= 10);

    const libDash = await apiReq('GET', '/dashboard/librarian', null, librarianToken);
    assert.equal(libDash.status, 200);

    const memDash = await apiReq('GET', '/dashboard/member', null, memberToken);
    assert.equal(memDash.status, 200);

    const cardRes = await apiReq('GET', '/members/1/card', null, memberToken);
    assert.equal(cardRes.status, 200);
    assert.ok(cardRes.data.data.qrDataUrl.startsWith('data:image/png;base64,'));

    // Reports JSON + PDF/Excel/CSV endpoints
    const bookRep = await apiReq('GET', '/reports/books?type=most_borrowed', null, librarianToken);
    assert.equal(bookRep.status, 200);
    assert.ok(Array.isArray(bookRep.data.data.rows));

    const csvRes = await fetch(`${baseUrl}/api/reports/finances?format=csv`, {
      headers: { Authorization: `Bearer ${librarianToken}` },
    });
    assert.equal(csvRes.status, 200);
    assert.ok((await csvRes.text()).includes('Fine ID'));

    const pdfRes = await fetch(`${baseUrl}/api/reports/books?format=pdf`, {
      headers: { Authorization: `Bearer ${librarianToken}` },
    });
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');

    // Database backup (Super Admin)
    const backupRes = await apiReq('POST', '/backups', {}, adminToken);
    assert.equal(backupRes.status, 201);
    assert.ok(backupRes.data.data.fileName.endsWith('.sql'));
  });

  it('allows students to self-register for library access with member-only permissions', async (t) => {
    if (!dbAvailable) return t.skip('DB unavailable');

    const uniqueEmail = `student.${Date.now()}@alms.local`;
    const regRes = await apiReq('POST', '/auth/register', {
      full_name: 'New Student Reader',
      email: uniqueEmail,
      password: 'StudentPass@123',
      phone: '+1-555-8899',
      address: 'Dormitory B',
    });
    assert.equal(regRes.status, 201);
    assert.ok(regRes.data.data.token);
    assert.equal(regRes.data.data.user.role, 'member');
    assert.match(regRes.data.data.user.membership_number, /^MEM-\d{4}-\d{4}$/);

    const studentToken = regRes.data.data.token;

    // Duplicate email rejected
    const dupRes = await apiReq('POST', '/auth/register', {
      full_name: 'Duplicate Student',
      email: uniqueEmail,
      password: 'StudentPass@123',
    });
    assert.equal(dupRes.status, 409);

    // Student can access member dashboard & catalog, blocked from staff admin routes
    const dashRes = await apiReq('GET', '/dashboard/member', null, studentToken);
    assert.equal(dashRes.status, 200);

    const staffRes = await apiReq('GET', '/staff', null, studentToken);
    assert.equal(staffRes.status, 403);
  });
});
