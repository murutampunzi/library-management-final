window.ALMS.pages.dashboardMember = async function (container) {
  const { api, ui, state } = window.ALMS;
  const res = await api.get('/dashboard/member');
  const { stats, currentBorrowed, borrowingHistory, activeReservations, recommendedBooks, notifications } = res.data;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
      <div>
        <h4 class="fw-bold mb-0">Welcome, ${ui.esc(state.user.full_name || state.user.username)}</h4>
        <div class="text-muted small">Member No: <strong>${ui.esc(state.user.membership_number || '-')}</strong></div>
      </div>
      <div class="d-flex gap-2">
        <a href="#/books" class="btn btn-primary btn-sm"><i class="fa-solid fa-magnifying-glass me-1"></i>Browse Catalog</a>
        <a href="#/members/${state.user.member_id}" class="btn btn-outline-primary btn-sm"><i class="fa-solid fa-id-card me-1"></i>My QR Card</a>
      </div>
    </div>

    <div class="row g-3 mb-4">
      ${[
        ['Currently Borrowed', stats.active_borrows, 'fa-book-open', 'primary'],
        ['Overdue Books', stats.overdue_books, 'fa-triangle-exclamation', 'danger'],
        ['Active Reservations', stats.active_reservations, 'fa-bookmark', 'info'],
        ['Outstanding Fines', ui.formatMoney(stats.outstanding_fines), 'fa-coins', 'warning'],
      ]
        .map(
          ([label, val, icon, color]) => `
          <div class="col-6 col-lg-3">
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

    <div class="row g-3 mb-4">
      <div class="col-lg-7">
        <div class="card h-100">
          <div class="card-header">Currently Borrowed & Upcoming Due Dates</div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Book Title</th><th>Copy</th><th>Due Date</th><th>Status</th></tr></thead>
              <tbody>
                ${currentBorrowed.length ? currentBorrowed.map((b) => `
                  <tr>
                    <td><a href="#/books/${b.book_id}" class="fw-semibold text-decoration-none">${ui.esc(b.title)}</a></td>
                    <td>${ui.esc(b.copy_number)}</td>
                    <td>${ui.formatDate(b.due_date)}</td>
                    <td>${ui.statusBadge(b.status)}</td>
                  </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">No books currently borrowed</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-5">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Active Reservations</span>
            <a href="#/reservations" class="small text-decoration-none">Manage</a>
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Book</th><th>Queue</th><th>Status</th></tr></thead>
              <tbody>
                ${activeReservations.length ? activeReservations.map((r) => `
                  <tr>
                    <td>${ui.esc(r.title)}</td>
                    <td>#${r.queue_position || 1}</td>
                    <td>${ui.statusBadge(r.status)}</td>
                  </tr>`).join('') : '<tr><td colspan="3" class="text-center text-muted py-3">No active reservations</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <div class="card mb-4">
      <div class="card-header"><i class="fa-solid fa-wand-magic-sparkles me-2 text-primary"></i>Recommended Books For You</div>
      <div class="card-body">
        <div class="row g-3">
          ${recommendedBooks.length ? recommendedBooks.map((bk) => `
            <div class="col-md-6 col-lg-4">
              <div class="border rounded p-3 h-100 d-flex flex-column justify-content-between">
                <div>
                  <span class="badge bg-light text-primary border mb-2">${ui.esc(bk.category_name || 'General')}</span>
                  <h6 class="fw-bold mb-1"><a href="#/books/${bk.id}" class="text-decoration-none">${ui.esc(bk.title)}</a></h6>
                  <div class="small text-muted mb-2">by ${ui.esc(bk.author_name)}</div>
                </div>
                <div class="d-flex justify-content-between align-items-center mt-2">
                  <span class="small text-success fw-semibold">${bk.available_copies} available</span>
                  <button class="btn btn-sm btn-outline-primary member-reserve-rec-btn" data-book-id="${bk.id}">Reserve</button>
                </div>
              </div>
            </div>`).join('') : '<div class="text-muted">No recommendations available yet.</div>'}
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">Recent Borrowing History</div>
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Book</th><th>Issued</th><th>Returned</th><th>Status</th></tr></thead>
              <tbody>
                ${borrowingHistory.length ? borrowingHistory.map((h) => `
                  <tr>
                    <td>${ui.esc(h.title)}</td>
                    <td>${ui.formatDate(h.issue_date)}</td>
                    <td>${ui.formatDate(h.returned_at)}</td>
                    <td>${ui.statusBadge(h.status)}</td>
                  </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">No history yet</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Recent Notifications</span>
            <a href="#/notifications" class="small text-decoration-none">Open Center</a>
          </div>
          <ul class="list-group list-group-flush">
            ${notifications.length ? notifications.map((n) => `
              <li class="list-group-item small ${n.is_read ? '' : 'bg-light fw-semibold'}">
                <div>${ui.esc(n.title)}</div>
                <div class="text-muted">${ui.esc(n.message)}</div>
              </li>`).join('') : '<li class="list-group-item text-muted text-center py-3">No notifications</li>'}
          </ul>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('.member-reserve-rec-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const resp = await api.post('/reservations', { book_id: Number(btn.dataset.bookId) });
        ui.showToast(resp.message);
        window.ALMS.pages.dashboardMember(container);
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  });
};
