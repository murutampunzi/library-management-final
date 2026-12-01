window.ALMS.pages.dashboardLibrarian = async function (container) {
  const { api, ui } = window.ALMS;
  const res = await api.get('/dashboard/librarian');
  const { stats, overdueList, pendingReservations, recentMembers, booksAttention, todaysActivities } = res.data;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
      <div>
        <h4 class="fw-bold mb-0">Librarian Circulation Dashboard</h4>
        <div class="text-muted small">Daily desk operations, overdue follow-ups, reservations, and stock attention</div>
      </div>
      <div class="d-flex gap-2">
        <a href="#/borrow" class="btn btn-primary btn-sm"><i class="fa-solid fa-hand-holding-hand me-1"></i>Issue Book</a>
        <a href="#/return" class="btn btn-success btn-sm"><i class="fa-solid fa-rotate-left me-1"></i>Process Return</a>
        <a href="#/members/register" class="btn btn-outline-primary btn-sm"><i class="fa-solid fa-user-plus me-1"></i>Register Member</a>
      </div>
    </div>

    <div class="row g-3 mb-4">
      ${[
        ['Books Issued Today', stats.issued_today, 'fa-arrow-right-from-bracket', 'primary'],
        ['Books Returned Today', stats.returned_today, 'fa-arrow-right-to-bracket', 'success'],
        ['Overdue Books', stats.overdue_books, 'fa-clock', 'danger'],
        ['Pending Reservations', stats.pending_reservations, 'fa-bookmark', 'info'],
        ['Books Needing Attention', stats.books_needing_attention, 'fa-wrench', 'warning'],
      ]
        .map(
          ([label, val, icon, color]) => `
          <div class="col-6 col-md-4 col-lg">
            <div class="stat-card d-flex align-items-center gap-3">
              <div class="stat-icon bg-${color} bg-opacity-10 text-${color}"><i class="fa-solid ${icon}"></i></div>
              <div>
                <div class="stat-label">${label}</div>
                <div class="stat-value">${val}</div>
              </div>
            </div>
          </div>`
        )
        .join('')}
    </div>

    <div class="row g-3">
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span class="text-danger"><i class="fa-solid fa-triangle-exclamation me-2"></i>Overdue Books</span>
            <a href="#/return" class="small text-decoration-none">Return Desk</a>
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Book</th><th>Member</th><th>Due</th><th>Days Late</th></tr></thead>
              <tbody>
                ${overdueList.length ? overdueList.map((o) => `
                  <tr>
                    <td><div class="fw-semibold">${ui.esc(o.title)}</div><div class="small text-muted">${ui.esc(o.copy_number)}</div></td>
                    <td>${ui.esc(o.member_name)}</td>
                    <td>${ui.formatDate(o.due_date)}</td>
                    <td><span class="badge bg-danger">${o.overdue_days}d</span></td>
                  </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">No overdue books right now</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span><i class="fa-solid fa-bookmark me-2 text-primary"></i>Pending & Ready Reservations</span>
            <a href="#/reservations" class="small text-decoration-none">Manage</a>
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Code</th><th>Book</th><th>Member</th><th>Status</th></tr></thead>
              <tbody>
                ${pendingReservations.length ? pendingReservations.map((r) => `
                  <tr>
                    <td class="fw-semibold">${ui.esc(r.reservation_code)}</td>
                    <td>${ui.esc(r.title)}</td>
                    <td>${ui.esc(r.member_name)}</td>
                    <td>${ui.statusBadge(r.status)}</td>
                  </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">No active reservations</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">Books Requiring Attention (Damaged / Missing / Lost)</div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Copy</th><th>Title</th><th>Status</th><th>Condition</th></tr></thead>
              <tbody>
                ${booksAttention.length ? booksAttention.map((b) => `
                  <tr>
                    <td class="fw-semibold">${ui.esc(b.copy_number)}</td>
                    <td>${ui.esc(b.title)}</td>
                    <td>${ui.statusBadge(b.status)}</td>
                    <td class="text-capitalize">${ui.esc(b.book_condition)}</td>
                  </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">All copies in good standing</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">Today's Activities & Recent Members</div>
          <div class="card-body p-0">
            <ul class="list-group list-group-flush">
              ${todaysActivities.length ? todaysActivities.map((a) => `
                <li class="list-group-item small d-flex justify-content-between">
                  <span><strong>${ui.esc(a.action_type)}:</strong> ${ui.esc(a.description)}</span>
                  <span class="text-muted ms-2">${ui.formatDateTime(a.created_at)}</span>
                </li>`).join('') : '<li class="list-group-item text-muted text-center py-3">No logged actions yet today</li>'}
            </ul>
          </div>
        </div>
      </div>
    </div>
  `;
};
