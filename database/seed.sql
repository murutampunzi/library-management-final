-- Advanced Library Management System (ALMS)
-- Standalone Seed Data Script (Idempotent / Clean Initial Seed)
-- Default passwords:
--   admin@alms.local     -> Admin@123
--   librarian@alms.local -> Librarian@123
--   member@alms.local    -> Member@123

USE alms_db;

INSERT IGNORE INTO roles (id, name, display_name, description, is_system) VALUES
(1, 'super_admin', 'Super Admin', 'Full unrestricted system administration access', 1),
(2, 'librarian', 'Librarian', 'Daily library circulation, catalog, and member operations', 1),
(3, 'member', 'Library Member', 'Self-service catalog browsing, borrowing history, and reservations', 1);

INSERT IGNORE INTO library_settings (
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
  '["cash","bank_payment","mobile_money","other"]', 0, 0
);

INSERT IGNORE INTO users (id, username, email, password_hash, role_id, status) VALUES
(1, 'admin', 'admin@alms.local', '$2b$10$V2nrXx6OoyQwKsMFvIiTLexmMsJ.48geERSNHFfTHW0VdTTpjHnbW', 1, 'active'),
(2, 'librarian', 'librarian@alms.local', '$2b$10$SI0sLGWglHGPnTCFjERqYuudx/NyUbxwlMPoKikO1UwdL/nlM/BGa', 2, 'active'),
(3, 'alice.johnson', 'member@alms.local', '$2b$10$8e.M7LX3qhYnvGfymsovqeAS0rxKiBFKEOIGsKL9WVzd7QPT3axLS', 3, 'active');

INSERT IGNORE INTO user_profiles (user_id, full_name, gender, phone, address) VALUES
(1, 'Dr. Eleanor Vance', 'female', '+1-555-0100', 'Suite 101, Library Administration Wing'),
(2, 'Marcus Thorne', 'male', '+1-555-0101', '24 Oakridge Lane'),
(3, 'Alice Johnson', 'female', '+1-555-0201', '45 University Dormitory A');

INSERT IGNORE INTO librarians (user_id, staff_code, department, designation, hire_date, shift_schedule, employment_status) VALUES
(2, 'LIB-2026-0001', 'Circulation & Reference', 'Senior Librarian', '2024-03-15', 'Mon-Fri 08:00-16:00', 'active');

INSERT IGNORE INTO members (user_id, membership_number, membership_type, registration_date, expiration_date, account_status) VALUES
(3, 'MEM-2026-0001', 'student', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 365 DAY), 'active');

INSERT IGNORE INTO categories (id, name, slug, description) VALUES
(1, 'Computer Science', 'computer-science', 'Algorithms, software systems, and computation'),
(2, 'Information Technology', 'information-technology', 'Networks, infrastructure, and cybersecurity'),
(3, 'Mathematics', 'mathematics', 'Pure and applied mathematics'),
(4, 'Physics', 'physics', 'Classical mechanics, quantum physics, and astrophysics'),
(5, 'Chemistry', 'chemistry', 'Organic, inorganic, and physical chemistry'),
(6, 'Literature', 'literature', 'World classics, fiction, and literary criticism'),
(7, 'History', 'history', 'World history, civilizations, and archival studies'),
(8, 'Business', 'business', 'Management, economics, and finance'),
(9, 'Education', 'education', 'Pedagogy and curriculum design'),
(10, 'Engineering', 'engineering', 'Electrical, civil, and mechanical engineering'),
(11, 'Medicine', 'medicine', 'Clinical medicine and public health'),
(12, 'Languages', 'languages', 'Linguistics and modern languages');

-- Note: For full permissions, sample books, copies, borrowings, fines, and announcements,
-- run `npm run db:init` (database/initDb.js).
