-- Advanced Library Management System (ALMS)
-- Complete Normalized MySQL Database Schema

CREATE DATABASE IF NOT EXISTS alms_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE alms_db;

SET FOREIGN_KEY_CHECKS = 0;

-- 1. Roles
CREATE TABLE IF NOT EXISTS roles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  display_name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Permissions
CREATE TABLE IF NOT EXISTS permissions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(100) NOT NULL UNIQUE,
  module VARCHAR(60) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Role Permissions
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INT UNSIGNED NOT NULL,
  permission_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Users
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT UNSIGNED NOT NULL,
  status ENUM('active', 'inactive', 'suspended', 'locked') NOT NULL DEFAULT 'active',
  failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_login_at DATETIME NULL,
  last_activity_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role_id),
  INDEX idx_users_status (status),
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB;

-- 5. User Profiles
CREATE TABLE IF NOT EXISTS user_profiles (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  gender ENUM('male', 'female', 'other', 'prefer_not_to_say') NULL,
  phone VARCHAR(40) NULL,
  address VARCHAR(255) NULL,
  date_of_birth DATE NULL,
  avatar_path VARCHAR(255) NULL,
  bio TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_profiles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. Librarians
CREATE TABLE IF NOT EXISTS librarians (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  staff_code VARCHAR(40) NOT NULL UNIQUE,
  department VARCHAR(100) NOT NULL DEFAULT 'General Circulation',
  designation VARCHAR(100) NOT NULL DEFAULT 'Librarian',
  hire_date DATE NOT NULL,
  shift_schedule VARCHAR(100) NULL,
  employment_status ENUM('active', 'on_leave', 'inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_librarians_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 7. Members
CREATE TABLE IF NOT EXISTS members (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  membership_number VARCHAR(50) NOT NULL UNIQUE,
  membership_type ENUM('student', 'faculty', 'standard', 'premium', 'researcher') NOT NULL DEFAULT 'standard',
  registration_date DATE NOT NULL,
  expiration_date DATE NOT NULL,
  account_status ENUM('active', 'inactive', 'suspended', 'expired') NOT NULL DEFAULT 'active',
  max_borrow_limit INT UNSIGNED NULL,
  qr_code_data VARCHAR(255) NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_members_status (account_status),
  INDEX idx_members_expiration (expiration_date),
  CONSTRAINT fk_members_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Categories (supports parent-child subcategories)
CREATE TABLE IF NOT EXISTS categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(140) NOT NULL UNIQUE,
  parent_id INT UNSIGNED NULL,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_category_parent_name (parent_id, name),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 9. Authors
CREATE TABLE IF NOT EXISTS authors (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  biography TEXT NULL,
  nationality VARCHAR(80) NULL,
  birth_year SMALLINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_authors_name (name)
) ENGINE=InnoDB;

-- 10. Publishers
CREATE TABLE IF NOT EXISTS publishers (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL UNIQUE,
  address VARCHAR(255) NULL,
  phone VARCHAR(40) NULL,
  email VARCHAR(150) NULL,
  website VARCHAR(200) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 11. Shelves
CREATE TABLE IF NOT EXISTS shelves (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  shelf_code VARCHAR(40) NOT NULL UNIQUE,
  location_name VARCHAR(120) NOT NULL,
  rack_number VARCHAR(40) NOT NULL,
  floor VARCHAR(40) NULL,
  capacity INT UNSIGNED NOT NULL DEFAULT 100,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 12. Books
CREATE TABLE IF NOT EXISTS books (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  book_code VARCHAR(50) NOT NULL UNIQUE,
  isbn VARCHAR(30) NOT NULL UNIQUE,
  title VARCHAR(255) NOT NULL,
  author_id INT UNSIGNED NOT NULL,
  publisher_id INT UNSIGNED NULL,
  publication_year SMALLINT UNSIGNED NULL,
  edition VARCHAR(60) NULL,
  language VARCHAR(60) NOT NULL DEFAULT 'English',
  category_id INT UNSIGNED NOT NULL,
  subcategory_id INT UNSIGNED NULL,
  description TEXT NULL,
  cover_image VARCHAR(255) NULL,
  shelf_id INT UNSIGNED NULL,
  shelf_location VARCHAR(120) NULL,
  rack_number VARCHAR(40) NULL,
  total_copies INT UNSIGNED NOT NULL DEFAULT 0,
  available_copies INT UNSIGNED NOT NULL DEFAULT 0,
  borrowed_copies INT UNSIGNED NOT NULL DEFAULT 0,
  damaged_copies INT UNSIGNED NOT NULL DEFAULT 0,
  lost_copies INT UNSIGNED NOT NULL DEFAULT 0,
  missing_copies INT UNSIGNED NOT NULL DEFAULT 0,
  withdrawn_copies INT UNSIGNED NOT NULL DEFAULT 0,
  book_condition ENUM('new', 'good', 'fair', 'poor', 'damaged') NOT NULL DEFAULT 'good',
  replacement_cost DECIMAL(10, 2) NOT NULL DEFAULT 25.00,
  registration_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_books_title (title),
  INDEX idx_books_author (author_id),
  INDEX idx_books_category (category_id),
  INDEX idx_books_pub_year (publication_year),
  CONSTRAINT fk_books_author FOREIGN KEY (author_id) REFERENCES authors(id),
  CONSTRAINT fk_books_publisher FOREIGN KEY (publisher_id) REFERENCES publishers(id) ON DELETE SET NULL,
  CONSTRAINT fk_books_category FOREIGN KEY (category_id) REFERENCES categories(id),
  CONSTRAINT fk_books_subcategory FOREIGN KEY (subcategory_id) REFERENCES categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_books_shelf FOREIGN KEY (shelf_id) REFERENCES shelves(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 13. Book Categories (many-to-many classification)
CREATE TABLE IF NOT EXISTS book_categories (
  book_id INT UNSIGNED NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (book_id, category_id),
  CONSTRAINT fk_bc_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
  CONSTRAINT fk_bc_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 14. Book Copies
CREATE TABLE IF NOT EXISTS book_copies (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  book_id INT UNSIGNED NOT NULL,
  copy_number VARCHAR(60) NOT NULL UNIQUE,
  barcode VARCHAR(80) NOT NULL UNIQUE,
  shelf_id INT UNSIGNED NULL,
  rack_number VARCHAR(40) NULL,
  status ENUM('available', 'borrowed', 'reserved', 'damaged', 'lost', 'missing', 'withdrawn') NOT NULL DEFAULT 'available',
  book_condition ENUM('new', 'good', 'fair', 'poor', 'damaged') NOT NULL DEFAULT 'good',
  acquisition_date DATE NOT NULL,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_copies_book_status (book_id, status),
  CONSTRAINT fk_copies_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
  CONSTRAINT fk_copies_shelf FOREIGN KEY (shelf_id) REFERENCES shelves(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 15. Borrowings
CREATE TABLE IF NOT EXISTS borrowings (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  transaction_code VARCHAR(50) NOT NULL UNIQUE,
  member_id INT UNSIGNED NOT NULL,
  issued_by_user_id INT UNSIGNED NOT NULL,
  issue_date DATETIME NOT NULL,
  due_date DATETIME NOT NULL,
  status ENUM('active', 'partial_return', 'returned', 'overdue') NOT NULL DEFAULT 'active',
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_borrowings_member (member_id),
  INDEX idx_borrowings_status (status),
  INDEX idx_borrowings_due (due_date),
  CONSTRAINT fk_borrowings_member FOREIGN KEY (member_id) REFERENCES members(id),
  CONSTRAINT fk_borrowings_issuer FOREIGN KEY (issued_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- 16. Borrowing Items
CREATE TABLE IF NOT EXISTS borrowing_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  borrowing_id INT UNSIGNED NOT NULL,
  book_id INT UNSIGNED NOT NULL,
  book_copy_id INT UNSIGNED NOT NULL,
  due_date DATETIME NOT NULL,
  returned_at DATETIME NULL,
  status ENUM('borrowed', 'returned', 'overdue', 'lost', 'damaged') NOT NULL DEFAULT 'borrowed',
  condition_on_issue ENUM('new', 'good', 'fair', 'poor', 'damaged') NOT NULL DEFAULT 'good',
  condition_on_return ENUM('new', 'good', 'fair', 'poor', 'damaged', 'lost') NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_bi_borrowing (borrowing_id),
  INDEX idx_bi_copy (book_copy_id),
  INDEX idx_bi_status (status),
  CONSTRAINT fk_bi_borrowing FOREIGN KEY (borrowing_id) REFERENCES borrowings(id) ON DELETE CASCADE,
  CONSTRAINT fk_bi_book FOREIGN KEY (book_id) REFERENCES books(id),
  CONSTRAINT fk_bi_copy FOREIGN KEY (book_copy_id) REFERENCES book_copies(id)
) ENGINE=InnoDB;

-- 17. Returns
CREATE TABLE IF NOT EXISTS returns (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  return_code VARCHAR(50) NOT NULL UNIQUE,
  borrowing_id INT UNSIGNED NOT NULL,
  borrowing_item_id INT UNSIGNED NOT NULL,
  book_copy_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  processed_by_user_id INT UNSIGNED NOT NULL,
  return_date DATETIME NOT NULL,
  overdue_days INT UNSIGNED NOT NULL DEFAULT 0,
  fine_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  book_condition ENUM('new', 'good', 'fair', 'poor', 'damaged', 'lost') NOT NULL DEFAULT 'good',
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_returns_member (member_id),
  INDEX idx_returns_date (return_date),
  CONSTRAINT fk_returns_borrowing FOREIGN KEY (borrowing_id) REFERENCES borrowings(id),
  CONSTRAINT fk_returns_item FOREIGN KEY (borrowing_item_id) REFERENCES borrowing_items(id),
  CONSTRAINT fk_returns_copy FOREIGN KEY (book_copy_id) REFERENCES book_copies(id),
  CONSTRAINT fk_returns_member FOREIGN KEY (member_id) REFERENCES members(id),
  CONSTRAINT fk_returns_staff FOREIGN KEY (processed_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- 18. Reservations
CREATE TABLE IF NOT EXISTS reservations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reservation_code VARCHAR(50) NOT NULL UNIQUE,
  member_id INT UNSIGNED NOT NULL,
  book_id INT UNSIGNED NOT NULL,
  book_copy_id INT UNSIGNED NULL,
  reservation_date DATETIME NOT NULL,
  expiration_date DATETIME NULL,
  status ENUM('pending', 'waiting', 'ready', 'fulfilled', 'cancelled', 'expired') NOT NULL DEFAULT 'pending',
  notified_at DATETIME NULL,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_res_member_book (member_id, book_id, status),
  INDEX idx_res_status (status),
  CONSTRAINT fk_res_member FOREIGN KEY (member_id) REFERENCES members(id),
  CONSTRAINT fk_res_book FOREIGN KEY (book_id) REFERENCES books(id),
  CONSTRAINT fk_res_copy FOREIGN KEY (book_copy_id) REFERENCES book_copies(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 19. Reservation Queue
CREATE TABLE IF NOT EXISTS reservation_queue (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT UNSIGNED NOT NULL UNIQUE,
  book_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  queue_position INT UNSIGNED NOT NULL,
  status ENUM('waiting', 'notified', 'fulfilled', 'removed') NOT NULL DEFAULT 'waiting',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rq_book_pos (book_id, status, queue_position),
  CONSTRAINT fk_rq_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_rq_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
  CONSTRAINT fk_rq_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 20. Fines
CREATE TABLE IF NOT EXISTS fines (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fine_code VARCHAR(50) NOT NULL UNIQUE,
  member_id INT UNSIGNED NOT NULL,
  borrowing_id INT UNSIGNED NULL,
  return_id INT UNSIGNED NULL,
  fine_type ENUM('overdue', 'damaged', 'lost', 'manual') NOT NULL DEFAULT 'overdue',
  amount DECIMAL(10, 2) NOT NULL,
  paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  adjusted_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  balance DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  status ENUM('unpaid', 'partial', 'paid', 'waived', 'adjusted') NOT NULL DEFAULT 'unpaid',
  reason VARCHAR(255) NOT NULL,
  adjustment_reason VARCHAR(255) NULL,
  assessed_by_user_id INT UNSIGNED NULL,
  adjusted_by_user_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_fines_member (member_id),
  INDEX idx_fines_status (status),
  CONSTRAINT fk_fines_member FOREIGN KEY (member_id) REFERENCES members(id),
  CONSTRAINT fk_fines_borrowing FOREIGN KEY (borrowing_id) REFERENCES borrowings(id) ON DELETE SET NULL,
  CONSTRAINT fk_fines_return FOREIGN KEY (return_id) REFERENCES returns(id) ON DELETE SET NULL,
  CONSTRAINT fk_fines_assessed_by FOREIGN KEY (assessed_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_fines_adjusted_by FOREIGN KEY (adjusted_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 21. Payments
CREATE TABLE IF NOT EXISTS payments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  payment_code VARCHAR(50) NOT NULL UNIQUE,
  receipt_number VARCHAR(60) NOT NULL UNIQUE,
  fine_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  payment_method ENUM('cash', 'bank_payment', 'mobile_money', 'other') NOT NULL DEFAULT 'cash',
  payment_reference VARCHAR(120) NULL,
  received_by_user_id INT UNSIGNED NOT NULL,
  payment_date DATETIME NOT NULL,
  notes VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_payments_member (member_id),
  INDEX idx_payments_date (payment_date),
  CONSTRAINT fk_payments_fine FOREIGN KEY (fine_id) REFERENCES fines(id),
  CONSTRAINT fk_payments_member FOREIGN KEY (member_id) REFERENCES members(id),
  CONSTRAINT fk_payments_staff FOREIGN KEY (received_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- 22. Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  type ENUM('borrowing', 'due_reminder', 'overdue', 'return', 'reservation', 'membership', 'fine', 'payment', 'announcement', 'system') NOT NULL DEFAULT 'system',
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  related_entity VARCHAR(60) NULL,
  related_id INT UNSIGNED NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  read_at DATETIME NULL,
  email_sent TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user_read (user_id, is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 23. Notification Preferences
CREATE TABLE IF NOT EXISTS notification_preferences (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL UNIQUE,
  in_app_enabled TINYINT(1) NOT NULL DEFAULT 1,
  email_enabled TINYINT(1) NOT NULL DEFAULT 1,
  due_reminders TINYINT(1) NOT NULL DEFAULT 1,
  overdue_alerts TINYINT(1) NOT NULL DEFAULT 1,
  reservation_alerts TINYINT(1) NOT NULL DEFAULT 1,
  fine_alerts TINYINT(1) NOT NULL DEFAULT 1,
  announcement_alerts TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_np_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 24. Library Settings
CREATE TABLE IF NOT EXISTS library_settings (
  id INT UNSIGNED PRIMARY KEY DEFAULT 1,
  library_name VARCHAR(180) NOT NULL DEFAULT 'Central Advanced Library',
  library_logo VARCHAR(255) NULL,
  library_address VARCHAR(255) NOT NULL DEFAULT '100 Knowledge Avenue, Academic District',
  contact_phone VARCHAR(50) NOT NULL DEFAULT '+1 (555) 234-5678',
  contact_email VARCHAR(150) NOT NULL DEFAULT 'library@alms.local',
  borrowing_duration_days INT UNSIGNED NOT NULL DEFAULT 14,
  max_borrowing_limit INT UNSIGNED NOT NULL DEFAULT 5,
  daily_fine_rate DECIMAL(8, 2) NOT NULL DEFAULT 1.00,
  damaged_fine_percentage DECIMAL(5, 2) NOT NULL DEFAULT 50.00,
  lost_book_penalty_fee DECIMAL(10, 2) NOT NULL DEFAULT 10.00,
  reservation_duration_days INT UNSIGNED NOT NULL DEFAULT 3,
  membership_duration_days INT UNSIGNED NOT NULL DEFAULT 365,
  opening_hours VARCHAR(255) NOT NULL DEFAULT 'Mon-Fri 08:00-20:00, Sat 09:00-17:00',
  currency_code VARCHAR(10) NOT NULL DEFAULT 'USD',
  currency_symbol VARCHAR(10) NOT NULL DEFAULT '$',
  timezone VARCHAR(80) NOT NULL DEFAULT 'UTC',
  email_notifications_enabled TINYINT(1) NOT NULL DEFAULT 1,
  due_reminder_days_before INT UNSIGNED NOT NULL DEFAULT 2,
  payment_methods_json JSON NULL,
  maintenance_mode TINYINT(1) NOT NULL DEFAULT 0,
  maintenance_message VARCHAR(255) NOT NULL DEFAULT 'The library portal is currently undergoing scheduled maintenance.',
  auto_backup_enabled TINYINT(1) NOT NULL DEFAULT 0,
  updated_by_user_id INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_settings_updater FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 25. Inventory Audits
CREATE TABLE IF NOT EXISTS inventory_audits (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  audit_code VARCHAR(50) NOT NULL UNIQUE,
  title VARCHAR(180) NOT NULL,
  conducted_by_user_id INT UNSIGNED NOT NULL,
  audit_date DATETIME NOT NULL,
  status ENUM('in_progress', 'completed') NOT NULL DEFAULT 'in_progress',
  total_expected INT UNSIGNED NOT NULL DEFAULT 0,
  total_found INT UNSIGNED NOT NULL DEFAULT 0,
  total_missing INT UNSIGNED NOT NULL DEFAULT 0,
  total_damaged INT UNSIGNED NOT NULL DEFAULT 0,
  notes TEXT NULL,
  completed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ia_conductor FOREIGN KEY (conducted_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- 26. Inventory Audit Items
CREATE TABLE IF NOT EXISTS inventory_audit_items (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  audit_id INT UNSIGNED NOT NULL,
  book_copy_id INT UNSIGNED NOT NULL,
  book_id INT UNSIGNED NOT NULL,
  expected_status VARCHAR(30) NOT NULL,
  observed_status ENUM('found', 'missing', 'damaged', 'lost', 'withdrawn') NOT NULL DEFAULT 'found',
  observed_condition ENUM('new', 'good', 'fair', 'poor', 'damaged') NOT NULL DEFAULT 'good',
  adjustment_applied TINYINT(1) NOT NULL DEFAULT 0,
  notes VARCHAR(255) NULL,
  checked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_audit_copy (audit_id, book_copy_id),
  CONSTRAINT fk_iai_audit FOREIGN KEY (audit_id) REFERENCES inventory_audits(id) ON DELETE CASCADE,
  CONSTRAINT fk_iai_copy FOREIGN KEY (book_copy_id) REFERENCES book_copies(id) ON DELETE CASCADE,
  CONSTRAINT fk_iai_book FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 27. Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  content TEXT NOT NULL,
  priority ENUM('normal', 'important', 'urgent') NOT NULL DEFAULT 'normal',
  target_audience ENUM('all', 'members', 'staff') NOT NULL DEFAULT 'all',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  published_by_user_id INT UNSIGNED NOT NULL,
  published_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_announcements_active (is_active, published_at),
  CONSTRAINT fk_ann_publisher FOREIGN KEY (published_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

-- 28. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  username_snapshot VARCHAR(80) NULL,
  action_type VARCHAR(60) NOT NULL,
  entity_type VARCHAR(60) NULL,
  entity_id INT UNSIGNED NULL,
  description VARCHAR(500) NOT NULL,
  old_values JSON NULL,
  new_values JSON NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_user (user_id),
  INDEX idx_audit_action (action_type),
  INDEX idx_audit_created (created_at),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- 29. Password Reset Tokens
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_prt_token (token_hash),
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 30. Login History (supports login activity tracking & attempt monitoring)
CREATE TABLE IF NOT EXISTS login_history (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  identifier VARCHAR(150) NOT NULL,
  status ENUM('success', 'failed', 'locked') NOT NULL,
  failure_reason VARCHAR(150) NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lh_user (user_id),
  INDEX idx_lh_created (created_at),
  CONSTRAINT fk_lh_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
