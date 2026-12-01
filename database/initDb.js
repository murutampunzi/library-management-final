const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const env = require('../config/env');

const PERMISSIONS = [
  ['dashboard.admin', 'dashboard', 'Access Administrator Dashboard'],
  ['dashboard.librarian', 'dashboard', 'Access Librarian Dashboard'],
  ['dashboard.member', 'dashboard', 'Access Member Dashboard'],
  ['books.view', 'books', 'Browse and view books'],
  ['books.manage', 'books', 'Create and update books and copies'],
  ['books.delete', 'books', 'Delete books (with safeguard checks)'],
  ['books.import_export', 'books', 'Import and export book catalogs'],
  ['categories.manage', 'catalog', 'Manage book categories and subcategories'],
  ['authors.manage', 'catalog', 'Manage book authors'],
  ['publishers.manage', 'catalog', 'Manage book publishers'],
  ['members.view', 'members', 'View library members'],
  ['members.manage', 'members', 'Register and edit members'],
  ['members.suspend', 'members', 'Activate, deactivate, or suspend members'],
  ['members.renew', 'members', 'Renew member subscriptions'],
  ['borrowings.view', 'circulation', 'View borrowing transactions'],
  ['borrowings.issue', 'circulation', 'Issue books to members'],
  ['returns.view', 'circulation', 'View book return records'],
  ['returns.process', 'circulation', 'Process book returns'],
  ['reservations.view', 'reservations', 'View book reservations'],
  ['reservations.create', 'reservations', 'Create and cancel own reservations'],
  ['reservations.manage', 'reservations', 'Manage all reservations and queues'],
  ['fines.view', 'finances', 'View fines'],
  ['fines.manage', 'finances', 'Assess and manage fines'],
  ['fines.adjust', 'finances', 'Apply fine adjustments and waivers'],
  ['payments.view', 'finances', 'View payments'],
  ['payments.record', 'finances', 'Record fine payments'],
  ['inventory.manage', 'inventory', 'Manage shelves, copies, and stock status'],
  ['inventory.audit', 'inventory', 'Conduct physical inventory audits'],
  ['reports.view', 'reports', 'View system reports and analytics'],
  ['reports.export', 'reports', 'Export reports to PDF, Excel, and CSV'],
  ['notifications.manage', 'notifications', 'Send and manage notifications'],
  ['announcements.manage', 'announcements', 'Create and manage announcements'],
  ['staff.manage', 'admin', 'Create and manage librarian and admin staff accounts'],
  ['roles.manage', 'admin', 'Manage roles and permission assignments'],
  ['audit.view', 'admin', 'View system audit logs'],
  ['settings.manage', 'admin', 'Update library system settings'],
  ['backups.manage', 'admin', 'Create and manage database backups'],
  ['profile.manage', 'account', 'Manage own user profile and notification preferences'],
];

const ROLE_PERMISSION_MAP = {
  super_admin: PERMISSIONS.map((p) => p[0]),
  librarian: [
    'dashboard.librarian',
    'books.view',
    'books.manage',
    'books.delete',
    'books.import_export',
    'categories.manage',
    'authors.manage',
    'publishers.manage',
    'members.view',
    'members.manage',
    'members.suspend',
    'members.renew',
    'borrowings.view',
    'borrowings.issue',
    'returns.view',
    'returns.process',
    'reservations.view',
    'reservations.create',
    'reservations.manage',
    'fines.view',
    'fines.manage',
    'fines.adjust',
    'payments.view',
    'payments.record',
    'inventory.manage',
    'inventory.audit',
    'reports.view',
    'reports.export',
    'notifications.manage',
    'announcements.manage',
    'profile.manage',
  ],
  member: [
    'dashboard.member',
    'books.view',
    'borrowings.view',
    'reservations.view',
    'reservations.create',
    'fines.view',
    'payments.view',
    'profile.manage',
  ],
};

async function initDatabase({ forceSeed = false } = {}) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    await conn.query(schemaSql);
    await conn.query(`USE \`${env.db.database}\``);

    const [[{ count: roleCount }]] = await conn.query('SELECT COUNT(*) AS count FROM roles');
    if (roleCount > 0 && !forceSeed) {
      console.log('Database already initialized and seeded. Skipping seed step.');
      return;
    }

    await conn.beginTransaction();

    // 1. Seed Roles
    const roleDefs = [
      ['super_admin', 'Super Admin', 'Full unrestricted system administration access', 1],
      ['librarian', 'Librarian', 'Daily library circulation, catalog, and member operations', 1],
      ['member', 'Library Member', 'Self-service catalog browsing, borrowing history, and reservations', 1],
    ];
    for (const r of roleDefs) {
      await conn.execute(
        `INSERT INTO roles (name, display_name, description, is_system)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), description = VALUES(description)`,
        r
      );
    }

    // 2. Seed Permissions
    for (const p of PERMISSIONS) {
      await conn.execute(
        `INSERT INTO permissions (code, module, description)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE module = VALUES(module), description = VALUES(description)`,
        p
      );
    }

    const [rolesRows] = await conn.query('SELECT id, name FROM roles');
    const [permRows] = await conn.query('SELECT id, code FROM permissions');
    const roleIdByName = Object.fromEntries(rolesRows.map((r) => [r.name, r.id]));
    const permIdByCode = Object.fromEntries(permRows.map((p) => [p.code, p.id]));

    for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSION_MAP)) {
      const roleId = roleIdByName[roleName];
      for (const code of permCodes) {
        const permId = permIdByCode[code];
        if (roleId && permId) {
          await conn.execute(
            'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
            [roleId, permId]
          );
        }
      }
    }

    // 3. Seed Library Settings
    await conn.execute(
      `INSERT INTO library_settings (
        id, library_name, library_address, contact_phone, contact_email,
        borrowing_duration_days, max_borrowing_limit, daily_fine_rate,
        damaged_fine_percentage, lost_book_penalty_fee, reservation_duration_days,
        membership_duration_days, opening_hours, currency_code, currency_symbol,
        timezone, email_notifications_enabled, due_reminder_days_before,
        payment_methods_json, maintenance_mode, auto_backup_enabled
      ) VALUES (
        1, 'Central Advanced Library', '100 Knowledge Avenue, Academic District',
        '+1 (555) 234-5678', 'library@alms.local', 14, 5, 1.00, 50.00, 10.00, 3, 365,
        'Mon-Fri 08:00-20:00, Sat 09:00-17:00', 'USD', '$', 'UTC', 1, 2,
        ?, 0, 0
      ) ON DUPLICATE KEY UPDATE library_name = VALUES(library_name)`,
      [JSON.stringify(['cash', 'bank_payment', 'mobile_money', 'other'])]
    );

    // 4. Seed Default Users (only if users table is empty)
    const [[{ count: userCount }]] = await conn.query('SELECT COUNT(*) AS count FROM users');
    if (userCount === 0) {
      const adminHash = await bcrypt.hash('Admin@123', 10);
      const librarianHash = await bcrypt.hash('Librarian@123', 10);
      const memberHash = await bcrypt.hash('Member@123', 10);

      // Admin user
      const [adminRes] = await conn.execute(
        `INSERT INTO users (username, email, password_hash, role_id, status) VALUES (?, ?, ?, ?, 'active')`,
        ['admin', 'admin@alms.local', adminHash, roleIdByName.super_admin]
      );
      const adminId = adminRes.insertId;
      await conn.execute(
        `INSERT INTO user_profiles (user_id, full_name, gender, phone, address) VALUES (?, ?, ?, ?, ?)`,
        [adminId, 'Dr. Eleanor Vance', 'female', '+1-555-0100', 'Suite 101, Library Administration Wing']
      );
      await conn.execute(
        `INSERT INTO notification_preferences (user_id) VALUES (?)`,
        [adminId]
      );

      // Librarian user
      const [libRes] = await conn.execute(
        `INSERT INTO users (username, email, password_hash, role_id, status) VALUES (?, ?, ?, ?, 'active')`,
        ['librarian', 'librarian@alms.local', librarianHash, roleIdByName.librarian]
      );
      const libUserId = libRes.insertId;
      await conn.execute(
        `INSERT INTO user_profiles (user_id, full_name, gender, phone, address) VALUES (?, ?, ?, ?, ?)`,
        [libUserId, 'Marcus Thorne', 'male', '+1-555-0101', '24 Oakridge Lane']
      );
      await conn.execute(
        `INSERT INTO librarians (user_id, staff_code, department, designation, hire_date, shift_schedule, employment_status)
         VALUES (?, 'LIB-2026-0001', 'Circulation & Reference', 'Senior Librarian', '2024-03-15', 'Mon-Fri 08:00-16:00', 'active')`,
        [libUserId]
      );
      await conn.execute(`INSERT INTO notification_preferences (user_id) VALUES (?)`, [libUserId]);

      // Sample Members
      const sampleMembers = [
        {
          username: 'alice.johnson',
          email: 'member@alms.local',
          full_name: 'Alice Johnson',
          gender: 'female',
          phone: '+1-555-0201',
          address: '45 University Dormitory A',
          dob: '2003-05-14',
          memNo: 'MEM-2026-0001',
          type: 'student',
          status: 'active',
          regOffset: -90,
          expOffset: 275,
        },
        {
          username: 'brian.smith',
          email: 'brian@alms.local',
          full_name: 'Prof. Brian Smith',
          gender: 'male',
          phone: '+1-555-0202',
          address: '12 Faculty Row',
          dob: '1980-11-22',
          memNo: 'MEM-2026-0002',
          type: 'faculty',
          status: 'active',
          regOffset: -180,
          expOffset: 185,
        },
        {
          username: 'clara.davis',
          email: 'clara@alms.local',
          full_name: 'Clara Davis',
          gender: 'female',
          phone: '+1-555-0203',
          address: '89 Maple Street',
          dob: '1999-08-03',
          memNo: 'MEM-2026-0003',
          type: 'standard',
          status: 'active',
          regOffset: -30,
          expOffset: 335,
        },
        {
          username: 'david.kim',
          email: 'david@alms.local',
          full_name: 'David Kim',
          gender: 'male',
          phone: '+1-555-0204',
          address: '710 Research Park Blvd',
          dob: '1995-02-19',
          memNo: 'MEM-2026-0004',
          type: 'researcher',
          status: 'suspended',
          regOffset: -200,
          expOffset: 165,
        },
      ];

      const memberIds = [];
      const memberUserIds = [];
      for (const m of sampleMembers) {
        const [uRes] = await conn.execute(
          `INSERT INTO users (username, email, password_hash, role_id, status) VALUES (?, ?, ?, ?, ?)`,
          [m.username, m.email, memberHash, roleIdByName.member, m.status === 'suspended' ? 'suspended' : 'active']
        );
        const uid = uRes.insertId;
        memberUserIds.push(uid);
        await conn.execute(
          `INSERT INTO user_profiles (user_id, full_name, gender, phone, address, date_of_birth)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [uid, m.full_name, m.gender, m.phone, m.address, m.dob]
        );
        await conn.execute(`INSERT INTO notification_preferences (user_id) VALUES (?)`, [uid]);

        const [mRes] = await conn.execute(
          `INSERT INTO members (
            user_id, membership_number, membership_type, registration_date,
            expiration_date, account_status, qr_code_data
          ) VALUES (?, ?, ?, DATE_ADD(CURDATE(), INTERVAL ? DAY), DATE_ADD(CURDATE(), INTERVAL ? DAY), ?, ?)`,
          [uid, m.memNo, m.type, m.regOffset, m.expOffset, m.status, JSON.stringify({ membership_number: m.memNo, name: m.full_name })]
        );
        memberIds.push(mRes.insertId);
      }

      // 5. Seed Categories & Subcategories
      const mainCategories = [
        ['Computer Science', 'computer-science', 'Algorithms, software systems, and computation'],
        ['Information Technology', 'information-technology', 'Networks, infrastructure, and cybersecurity'],
        ['Mathematics', 'mathematics', 'Pure and applied mathematics'],
        ['Physics', 'physics', 'Classical mechanics, quantum physics, and astrophysics'],
        ['Chemistry', 'chemistry', 'Organic, inorganic, and physical chemistry'],
        ['Literature', 'literature', 'World classics, fiction, and literary criticism'],
        ['History', 'history', 'World history, civilizations, and archival studies'],
        ['Business', 'business', 'Management, economics, and finance'],
        ['Education', 'education', 'Pedagogy, curriculum design, and educational psychology'],
        ['Engineering', 'engineering', 'Electrical, civil, and mechanical engineering'],
        ['Medicine', 'medicine', 'Clinical medicine, anatomy, and public health'],
        ['Languages', 'languages', 'Linguistics and modern language studies'],
      ];
      const catIds = {};
      for (const [name, slug, desc] of mainCategories) {
        const [cRes] = await conn.execute(
          `INSERT INTO categories (name, slug, description) VALUES (?, ?, ?)`,
          [name, slug, desc]
        );
        catIds[slug] = cRes.insertId;
      }

      const subCategories = [
        ['Software Engineering', 'software-engineering', catIds['computer-science'], 'Architecture, testing, and software design'],
        ['Artificial Intelligence', 'artificial-intelligence', catIds['computer-science'], 'Machine learning and intelligent systems'],
        ['Cybersecurity', 'cybersecurity', catIds['information-technology'], 'Security engineering and cryptography'],
        ['Calculus & Analysis', 'calculus-analysis', catIds['mathematics'], 'Differential, integral, and real analysis'],
        ['Modern Fiction', 'modern-fiction', catIds['literature'], 'Contemporary novels and short stories'],
      ];
      for (const [name, slug, parentId, desc] of subCategories) {
        const [scRes] = await conn.execute(
          `INSERT INTO categories (name, slug, parent_id, description) VALUES (?, ?, ?, ?)`,
          [name, slug, parentId, desc]
        );
        catIds[slug] = scRes.insertId;
      }

      // 6. Seed Authors
      const authorDefs = [
        ['Robert C. Martin', 'American software engineer and author known for Clean Code.', 'American', 1952],
        ['Thomas H. Cormen', 'Professor of Computer Science and co-author of CLRS.', 'American', 1956],
        ['Stuart Russell', 'Computer scientist known for contributions to AI.', 'British', 1962],
        ['Gilbert Strang', 'Mathematician and MIT professor specializing in linear algebra.', 'American', 1934],
        ['Richard P. Feynman', 'Nobel Prize-winning theoretical physicist.', 'American', 1918],
        ['George Orwell', 'English novelist and essayist.', 'British', 1903],
        ['Yuval Noah Harari', 'Historian and professor at the Hebrew University of Jerusalem.', 'Israeli', 1976],
        ['Clayton M. Christensen', 'Harvard Business School professor and innovation theorist.', 'American', 1952],
        ['Andrew S. Tanenbaum', 'Computer scientist known for MINIX and networking textbooks.', 'American', 1944],
        ['Siddhartha Mukherjee', 'Physician, oncologist, and Pulitzer Prize-winning author.', 'Indian-American', 1970],
      ];
      const authorIds = [];
      for (const a of authorDefs) {
        const [aRes] = await conn.execute(
          `INSERT INTO authors (name, biography, nationality, birth_year) VALUES (?, ?, ?, ?)`,
          a
        );
        authorIds.push(aRes.insertId);
      }

      // 7. Seed Publishers
      const publisherDefs = [
        ['MIT Press', 'Cambridge, MA', '+1-617-253-5646', 'info@mitpress.mit.edu', 'https://mitpress.mit.edu'],
        ['Pearson Education', 'London, UK', '+44-20-7010-2000', 'support@pearson.com', 'https://www.pearson.com'],
        ['O\'Reilly Media', 'Sebastopol, CA', '+1-707-827-7000', 'orders@oreilly.com', 'https://www.oreilly.com'],
        ['Penguin Classics', 'London, UK', '+44-20-7139-3000', 'readers@penguin.co.uk', 'https://www.penguin.co.uk'],
        ['HarperCollins', 'New York, NY', '+1-212-207-7000', 'contact@harpercollins.com', 'https://www.harpercollins.com'],
      ];
      const pubIds = [];
      for (const p of publisherDefs) {
        const [pRes] = await conn.execute(
          `INSERT INTO publishers (name, address, phone, email, website) VALUES (?, ?, ?, ?, ?)`,
          p
        );
        pubIds.push(pRes.insertId);
      }

      // 8. Seed Shelves
      const shelfDefs = [
        ['SH-CS-01', 'Floor 1 - East Wing', 'R-A1', '1st Floor', 120, 'Computer Science & Software Engineering'],
        ['SH-IT-01', 'Floor 1 - East Wing', 'R-A2', '1st Floor', 100, 'IT & Networking'],
        ['SH-SC-01', 'Floor 2 - North Wing', 'R-B1', '2nd Floor', 150, 'Mathematics, Physics & Chemistry'],
        ['SH-HU-01', 'Floor 2 - West Wing', 'R-C1', '2nd Floor', 180, 'Literature & History'],
        ['SH-BS-01', 'Floor 3 - South Wing', 'R-D1', '3rd Floor', 110, 'Business, Medicine & Education'],
      ];
      const shelfIds = [];
      for (const s of shelfDefs) {
        const [sRes] = await conn.execute(
          `INSERT INTO shelves (shelf_code, location_name, rack_number, floor, capacity, description) VALUES (?, ?, ?, ?, ?, ?)`,
          s
        );
        shelfIds.push(sRes.insertId);
      }

      // 9. Seed Books + Copies
      const bookDefs = [
        {
          code: 'BK-2026-0001',
          isbn: '9780132350884',
          title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
          authorIdx: 0,
          pubIdx: 1,
          year: 2008,
          edition: '1st Edition',
          cat: 'computer-science',
          sub: 'software-engineering',
          shelfIdx: 0,
          rack: 'R-A1',
          copies: 4,
          cost: 48.00,
          desc: 'Essential principles, patterns, and practices for writing clean, maintainable code.',
        },
        {
          code: 'BK-2026-0002',
          isbn: '9780262046305',
          title: 'Introduction to Algorithms',
          authorIdx: 1,
          pubIdx: 0,
          year: 2022,
          edition: '4th Edition',
          cat: 'computer-science',
          sub: 'software-engineering',
          shelfIdx: 0,
          rack: 'R-A1',
          copies: 3,
          cost: 95.00,
          desc: 'Comprehensive reference covering data structures, graph algorithms, and complexity.',
        },
        {
          code: 'BK-2026-0003',
          isbn: '9780134610993',
          title: 'Artificial Intelligence: A Modern Approach',
          authorIdx: 2,
          pubIdx: 1,
          year: 2020,
          edition: '4th Edition',
          cat: 'computer-science',
          sub: 'artificial-intelligence',
          shelfIdx: 0,
          rack: 'R-A1',
          copies: 3,
          cost: 110.00,
          desc: 'Authoritative text on search, knowledge representation, planning, and machine learning.',
        },
        {
          code: 'BK-2026-0004',
          isbn: '9780980232776',
          title: 'Introduction to Linear Algebra',
          authorIdx: 3,
          pubIdx: 0,
          year: 2016,
          edition: '5th Edition',
          cat: 'mathematics',
          sub: 'calculus-analysis',
          shelfIdx: 2,
          rack: 'R-B1',
          copies: 4,
          cost: 75.00,
          desc: 'Clear exposition of vector spaces, eigenvalues, and singular value decomposition.',
        },
        {
          code: 'BK-2026-0005',
          isbn: '9780465023820',
          title: 'The Feynman Lectures on Physics',
          authorIdx: 4,
          pubIdx: 0,
          year: 2011,
          edition: 'Millennium Edition',
          cat: 'physics',
          sub: null,
          shelfIdx: 2,
          rack: 'R-B1',
          copies: 3,
          cost: 85.00,
          desc: 'Classic lectures spanning mechanics, electromagnetism, and quantum behavior.',
        },
        {
          code: 'BK-2026-0006',
          isbn: '9780451524935',
          title: 'Nineteen Eighty-Four (1984)',
          authorIdx: 5,
          pubIdx: 3,
          year: 1949,
          edition: 'Centennial Edition',
          cat: 'literature',
          sub: 'modern-fiction',
          shelfIdx: 3,
          rack: 'R-C1',
          copies: 5,
          cost: 18.00,
          desc: 'Dystopian classic exploring surveillance, truth, and totalitarianism.',
        },
        {
          code: 'BK-2026-0007',
          isbn: '9780062316097',
          title: 'Sapiens: A Brief History of Humankind',
          authorIdx: 6,
          pubIdx: 4,
          year: 2015,
          edition: '1st Edition',
          cat: 'history',
          sub: null,
          shelfIdx: 3,
          rack: 'R-C1',
          copies: 4,
          cost: 28.00,
          desc: 'Sweeping narrative of human evolution, culture, and global civilization.',
        },
        {
          code: 'BK-2026-0008',
          isbn: '9781633691780',
          title: 'The Innovator\'s Dilemma',
          authorIdx: 7,
          pubIdx: 4,
          year: 2016,
          edition: 'Updated Edition',
          cat: 'business',
          sub: null,
          shelfIdx: 4,
          rack: 'R-D1',
          copies: 3,
          cost: 32.00,
          desc: 'Foundational analysis of disruptive technology and market leadership.',
        },
        {
          code: 'BK-2026-0009',
          isbn: '9780132126953',
          title: 'Computer Networks',
          authorIdx: 8,
          pubIdx: 1,
          year: 2011,
          edition: '5th Edition',
          cat: 'information-technology',
          sub: 'cybersecurity',
          shelfIdx: 1,
          rack: 'R-A2',
          copies: 3,
          cost: 88.00,
          desc: 'Layered exploration of physical, link, network, transport, and application protocols.',
        },
        {
          code: 'BK-2026-0010',
          isbn: '9781439170915',
          title: 'The Emperor of All Maladies: A Biography of Cancer',
          authorIdx: 9,
          pubIdx: 4,
          year: 2010,
          edition: '1st Edition',
          cat: 'medicine',
          sub: null,
          shelfIdx: 4,
          rack: 'R-D1',
          copies: 2,
          cost: 30.00,
          desc: 'Pulitzer Prize-winning medical history and scientific narrative.',
        },
      ];

      const bookIds = [];
      const copyIdsByBook = {};
      let copySeq = 1;

      for (const b of bookDefs) {
        const shelfId = shelfIds[b.shelfIdx];
        const shelfLoc = shelfDefs[b.shelfIdx][1];
        const [bRes] = await conn.execute(
          `INSERT INTO books (
            book_code, isbn, title, author_id, publisher_id, publication_year, edition,
            language, category_id, subcategory_id, description, shelf_id, shelf_location,
            rack_number, total_copies, available_copies, borrowed_copies,
            book_condition, replacement_cost, registration_date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'English', ?, ?, ?, ?, ?, ?, ?, ?, 0, 'good', ?, CURDATE())`,
          [
            b.code,
            b.isbn,
            b.title,
            authorIds[b.authorIdx],
            pubIds[b.pubIdx],
            b.year,
            b.edition,
            catIds[b.cat],
            b.sub ? catIds[b.sub] : null,
            b.desc,
            shelfId,
            shelfLoc,
            b.rack,
            b.copies,
            b.copies,
            b.cost,
          ]
        );
        const bookId = bRes.insertId;
        bookIds.push(bookId);
        copyIdsByBook[bookId] = [];

        await conn.execute('INSERT IGNORE INTO book_categories (book_id, category_id) VALUES (?, ?)', [
          bookId,
          catIds[b.cat],
        ]);
        if (b.sub) {
          await conn.execute('INSERT IGNORE INTO book_categories (book_id, category_id) VALUES (?, ?)', [
            bookId,
            catIds[b.sub],
          ]);
        }

        for (let c = 1; c <= b.copies; c++) {
          const copyNo = `CPY-${String(copySeq).padStart(5, '0')}`;
          const barcode = `ALMS${String(bookId).padStart(5, '0')}${String(c).padStart(3, '0')}`;
          const [cRes] = await conn.execute(
            `INSERT INTO book_copies (
              book_id, copy_number, barcode, shelf_id, rack_number, status, book_condition, acquisition_date
            ) VALUES (?, ?, ?, ?, ?, 'available', 'good', CURDATE())`,
            [bookId, copyNo, barcode, shelfId, b.rack]
          );
          copyIdsByBook[bookId].push(cRes.insertId);
          copySeq++;
        }
      }

      // 10. Seed Realistic Borrowings, Overdue, Return, Fine, Payment, Reservation
      // Active borrowing for Alice (memberIds[0]) - Book 0 Copy 0
      const [brw1] = await conn.execute(
        `INSERT INTO borrowings (transaction_code, member_id, issued_by_user_id, issue_date, due_date, status, notes)
         VALUES ('BRW-2026-0001', ?, ?, DATE_SUB(NOW(), INTERVAL 3 DAY), DATE_ADD(NOW(), INTERVAL 11 DAY), 'active', 'Regular semester loan')`,
        [memberIds[0], libUserId]
      );
      await conn.execute(
        `INSERT INTO borrowing_items (borrowing_id, book_id, book_copy_id, due_date, status, condition_on_issue)
         VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL 11 DAY), 'borrowed', 'good')`,
        [brw1.insertId, bookIds[0], copyIdsByBook[bookIds[0]][0]]
      );
      await conn.execute(`UPDATE book_copies SET status = 'borrowed' WHERE id = ?`, [copyIdsByBook[bookIds[0]][0]]);
      await conn.execute(`UPDATE books SET available_copies = available_copies - 1, borrowed_copies = borrowed_copies + 1 WHERE id = ?`, [bookIds[0]]);

      // Overdue borrowing for Brian (memberIds[1]) - Book 1 Copy 0 (4 days overdue)
      const [brw2] = await conn.execute(
        `INSERT INTO borrowings (transaction_code, member_id, issued_by_user_id, issue_date, due_date, status, notes)
         VALUES ('BRW-2026-0002', ?, ?, DATE_SUB(NOW(), INTERVAL 18 DAY), DATE_SUB(NOW(), INTERVAL 4 DAY), 'overdue', 'Faculty research loan')`,
        [memberIds[1], libUserId]
      );
      await conn.execute(
        `INSERT INTO borrowing_items (borrowing_id, book_id, book_copy_id, due_date, status, condition_on_issue)
         VALUES (?, ?, ?, DATE_SUB(NOW(), INTERVAL 4 DAY), 'overdue', 'good')`,
        [brw2.insertId, bookIds[1], copyIdsByBook[bookIds[1]][0]]
      );
      await conn.execute(`UPDATE book_copies SET status = 'borrowed' WHERE id = ?`, [copyIdsByBook[bookIds[1]][0]]);
      await conn.execute(`UPDATE books SET available_copies = available_copies - 1, borrowed_copies = borrowed_copies + 1 WHERE id = ?`, [bookIds[1]]);

      // Returned borrowing with fine & partial payment for Clara (memberIds[2]) - Book 5 Copy 0
      const [brw3] = await conn.execute(
        `INSERT INTO borrowings (transaction_code, member_id, issued_by_user_id, issue_date, due_date, status)
         VALUES ('BRW-2026-0003', ?, ?, DATE_SUB(NOW(), INTERVAL 22 DAY), DATE_SUB(NOW(), INTERVAL 8 DAY), 'returned')`,
        [memberIds[2], libUserId]
      );
      const [bi3] = await conn.execute(
        `INSERT INTO borrowing_items (borrowing_id, book_id, book_copy_id, due_date, returned_at, status, condition_on_issue, condition_on_return)
         VALUES (?, ?, ?, DATE_SUB(NOW(), INTERVAL 8 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY), 'returned', 'good', 'good')`,
        [brw3.insertId, bookIds[5], copyIdsByBook[bookIds[5]][0]]
      );
      const [ret3] = await conn.execute(
        `INSERT INTO returns (return_code, borrowing_id, borrowing_item_id, book_copy_id, member_id, processed_by_user_id, return_date, overdue_days, fine_amount, book_condition, notes)
         VALUES ('RET-2026-0001', ?, ?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 5 DAY), 3, 3.00, 'good', 'Returned 3 days late')`,
        [brw3.insertId, bi3.insertId, copyIdsByBook[bookIds[5]][0], memberIds[2], libUserId]
      );
      const [fin1] = await conn.execute(
        `INSERT INTO fines (fine_code, member_id, borrowing_id, return_id, fine_type, amount, paid_amount, adjusted_amount, balance, status, reason, assessed_by_user_id)
         VALUES ('FIN-2026-0001', ?, ?, ?, 'overdue', 3.00, 3.00, 0.00, 0.00, 'paid', 'Overdue return (3 days)', ?)`,
        [memberIds[2], brw3.insertId, ret3.insertId, libUserId]
      );
      await conn.execute(
        `INSERT INTO payments (payment_code, receipt_number, fine_id, member_id, amount, payment_method, payment_reference, received_by_user_id, payment_date, notes)
         VALUES ('PAY-2026-0001', 'RCPT-2026-0001', ?, ?, 3.00, 'cash', 'CASH-DESK-01', ?, DATE_SUB(NOW(), INTERVAL 5 DAY), 'Paid in full at circulation desk')`,
        [fin1.insertId, memberIds[2], libUserId]
      );

      // Unpaid fine for Alice (damaged cover fee or late return example)
      await conn.execute(
        `INSERT INTO fines (fine_code, member_id, fine_type, amount, paid_amount, adjusted_amount, balance, status, reason, assessed_by_user_id)
         VALUES ('FIN-2026-0002', ?, 'overdue', 5.00, 0.00, 0.00, 5.00, 'unpaid', 'Prior semester late return fee', ?)`,
        [memberIds[0], libUserId]
      );

      // Active reservation for Alice on Book 2
      const [res1] = await conn.execute(
        `INSERT INTO reservations (reservation_code, member_id, book_id, reservation_date, expiration_date, status, notes)
         VALUES ('RES-2026-0001', ?, ?, NOW(), DATE_ADD(NOW(), INTERVAL 3 DAY), 'ready', 'Reserved for AI course project')`,
        [memberIds[0], bookIds[2]]
      );
      await conn.execute(
        `INSERT INTO reservation_queue (reservation_id, book_id, member_id, queue_position, status)
         VALUES (?, ?, ?, 1, 'notified')`,
        [res1.insertId, bookIds[2], memberIds[0]]
      );

      // Announcements
      await conn.execute(
        `INSERT INTO announcements (title, content, priority, target_audience, is_active, published_by_user_id)
         VALUES
         ('Welcome to the New Semester at Central Advanced Library', 'Extended study hours are now in effect Monday through Friday until 20:00. Remember to bring your digital or printed QR membership card.', 'important', 'all', 1, ?),
         ('Annual Inventory Audit Notice', 'A routine physical inventory audit will be conducted in the Science Wing next week. No circulation interruptions are expected.', 'normal', 'staff', 1, ?)`,
        [adminId, adminId]
      );

      // Notifications for Alice
      await conn.execute(
        `INSERT INTO notifications (user_id, type, title, message, related_entity, related_id)
         VALUES
         (?, 'borrowing', 'Book Issued Successfully', 'You borrowed "Clean Code: A Handbook of Agile Software Craftsmanship" (BRW-2026-0001).', 'borrowing', ?),
         (?, 'reservation', 'Reserved Book Ready for Pickup', 'Your reservation RES-2026-0001 for "Artificial Intelligence: A Modern Approach" is ready for pickup.', 'reservation', ?),
         (?, 'fine', 'Outstanding Fine Notice', 'You have an unpaid fine (FIN-2026-0002) of $5.00.', 'fine', 2)`,
        [memberUserIds[0], brw1.insertId, memberUserIds[0], res1.insertId, memberUserIds[0]]
      );

      // Initial Audit Log
      await conn.execute(
        `INSERT INTO audit_logs (user_id, username_snapshot, action_type, entity_type, description)
         VALUES (?, 'admin', 'SYSTEM_INIT', 'system', 'Initialized Advanced Library Management System database and default records')`,
        [adminId]
      );
    }

    await conn.commit();
    console.log('Database initialized and seeded successfully.');
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  initDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Database initialization failed:', err);
      process.exit(1);
    });
}

module.exports = { initDatabase };
