# Advanced Library Management System (ALMS)

A full-stack, production-oriented Library Management System built with **Node.js**, **Express.js**, **MySQL (`mysql2`)**, **JWT**, **bcrypt**, **Express Validator**, **Bootstrap 5**, **Font Awesome**, **Chart.js**, **JsBarcode**, and **QRCode**.

---

## Key Features

- **Role-Based Authentication & Security**:
  - JWT authentication with `Remember Me`, password visibility toggle, forgot/reset password tokens, account lockout after failed attempts, inactivity auto-logout, login history tracking, Helmet security headers, rate limiting, and parameterized MySQL queries.
  - Backend RBAC enforcement across **Super Admin**, **Librarian**, and **Library Member** roles.
- **Role-Specific Dashboards**:
  - **Admin Dashboard**: KPIs, monthly borrowing bar chart, category distribution doughnut chart, recent members/books/borrowings/returns.
  - **Librarian Dashboard**: Today's issues/returns, overdue list, pending reservations, damaged/lost attention queue, today's activity feed.
  - **Member Dashboard**: Current loans, due dates, outstanding fines, active reservations, personalized book recommendations, and notifications.
- **Catalog & Inventory Management**:
  - Books, multi-copy tracking with auto-generated Code128 barcodes & ISBN-13, cover image uploads, categories/subcategories, authors, publishers, shelves/racks, stock adjustments, physical inventory audits, and bulk CSV/Excel import & export.
- **Circulation, Reservations & Finances**:
  - Issue books (barcode scan or search) with eligibility & borrowing-limit checks and printable receipts.
  - Return desk with automatic overdue-day and fine calculation (including damaged/lost assessments) and automatic reservation queue promotion.
  - Fine management (manual charges, waivers/adjustments) and multi-method payment recording (`Cash`, `Bank Payment`, `Mobile Money`, `Other`) with printable receipts.
- **Membership & QR ID Cards**:
  - Member registration with photo upload, status controls (active/suspended/inactive), membership renewal, and printable QR-coded membership cards.
- **Reports, Audit Logs, Notifications & Backups**:
  - Books, Members, Borrowings, and Financial reports with date filtering, print view, and **PDF / Excel / CSV** export.
  - In-system notification center + optional Nodemailer SMTP email delivery + scheduled overdue/due-date sweeps.
  - Super Admin audit trail, role permission matrix editor, library configuration, maintenance mode, and on-demand/automated SQL database backups.

---

## Project Architecture (MVC)

```
├── config/          # Environment, MySQL pool, Nodemailer, Multer upload config
├── controllers/     # Request handlers separating HTTP from business logic
├── database/        # schema.sql, seed.sql, initDb.js, backups/
├── middleware/      # JWT auth, RBAC, validation, rate limit, maintenance, errors
├── models/          # Parameterized MySQL data access modules
├── public/          # HTML5, CSS3, Bootstrap 5, Font Awesome, Vanilla JS SPA/pages
├── routes/          # Modular REST API routes
├── services/        # Transactions (borrow/return/reserve/fines), audit, reports, backups
├── tests/           # Unit & API integration tests (node:test)
├── uploads/         # Controlled storage for book covers, member photos, library logo
├── validators/      # express-validator request schemas
├── utils/           # Response formatters, AppError, code/ISBN/barcode generators
├── app.js
└── server.js
```

---

## Installation & Setup

### 1. Prerequisites
- **Node.js** v18+ (tested on Node v26)
- **MySQL** 8.0+ (or MariaDB / XAMPP MySQL)

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and update your MySQL credentials and JWT secret:
```bash
cp .env.example .env
```
Key variables in `.env`:
```env
PORT=5000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=alms_db
JWT_SECRET=replace_with_a_secure_random_string
```

### 4. Initialize Database Schema & Seed Data
Option A (Recommended — creates schema, all 30 tables, permissions, and sample data with bcrypt hashes):
```bash
npm run db:init
```
Option B (Manual SQL):
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql
```

### 5. Start the Application
```bash
# Production mode
npm start

# Development mode (auto-restarts on backend changes with nodemon)
npm run dev
```
Open `http://localhost:5000/login.html` in your browser (clickable links are also printed in the terminal on startup).

---

## Default Accounts

| Role | Email / Username | Password |
|------|------------------|----------|
| **Super Admin** | `admin@alms.local` / `admin` | `Admin@123` |
| **Librarian** | `librarian@alms.local` / `librarian` | `Librarian@123` |
| **Library Member** | `member@alms.local` / `alice.johnson` | `Member@123` |

> **Security Note:** Change default passwords immediately after first login in production.

---

## REST API Overview

| Module | Endpoints |
|--------|-----------|
| **Auth** | `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/change-password` |
| **Dashboards** | `GET /api/dashboard/admin`, `GET /api/dashboard/librarian`, `GET /api/dashboard/member`, `GET /api/dashboard/search` |
| **Books** | `GET/POST /api/books`, `GET/PUT/DELETE /api/books/:id`, `POST /api/books/:id/copies`, `POST /api/books/import`, `GET /api/books/export`, `GET /api/books/suggestions`, `GET /api/books/generate-isbn` |
| **Catalog** | `GET/POST/PUT/DELETE /api/categories`, `/api/authors`, `/api/publishers` |
| **Members** | `GET/POST /api/members`, `GET/PUT /api/members/:id`, `PATCH /api/members/:id/status`, `POST /api/members/:id/renew`, `GET /api/members/:id/card` |
| **Borrowings & Returns** | `GET/POST /api/borrowings`, `GET /api/borrowings/active-items`, `GET /api/borrowings/:id`, `GET/POST /api/returns` |
| **Reservations** | `GET/POST /api/reservations`, `DELETE /api/reservations/:id` |
| **Fines & Payments** | `GET/POST /api/fines`, `PATCH /api/fines/:id/adjust`, `GET/POST /api/payments` |
| **Inventory** | `GET/PATCH /api/inventory/copies`, `GET/POST /api/inventory/shelves`, `GET/POST /api/inventory/audits`, `GET /api/inventory/audits/:id`, `PATCH /api/inventory/audits/:auditId/items/:itemId`, `POST /api/inventory/audits/:id/complete` |
| **Notifications** | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`, `GET/PUT /api/notifications/preferences`, `POST /api/notifications/broadcast`, `GET/POST/DELETE /api/announcements` |
| **Reports** | `GET /api/reports/books`, `/api/reports/members`, `/api/reports/borrowings`, `/api/reports/finances` (`?format=json|csv|xlsx|pdf`) |
| **Admin** | `GET/POST/PUT /api/staff`, `GET /api/login-history`, `GET /api/roles`, `PUT /api/roles/:id/permissions`, `GET /api/audit-logs`, `GET/PUT /api/settings`, `GET/POST /api/backups`, `GET /api/backups/:fileName/download` |

---

## Running Tests

Run the unit and integration test suite:
```bash
npm test
```
