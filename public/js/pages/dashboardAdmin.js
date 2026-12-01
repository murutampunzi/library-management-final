window.ALMS.pages.dashboardAdmin = async function (container) {
  const { api, ui } = window.ALMS;
  const res = await api.get('/dashboard/admin');
  const { stats, recentMembers, recentBooks, recentBorrowings, recentReturns, charts } = res.data;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
      <div>
        <h4 class="fw-bold mb-0">Administrator Dashboard</h4>
        <div class="text-muted small">Real-time overview of library catalog, circulation, members, and finances</div>
      </div>
      <div class="d-flex gap-2">
        <a href="#/books/add" class="btn btn-primary btn-sm"><i class="fa-solid fa-plus me-1"></i>Add Book</a>
        <a href="#/borrow" class="btn btn-outline-primary btn-sm"><i class="fa-solid fa-hand-holding-hand me-1"></i>Issue Book</a>
        <a href="#/reports" class="btn btn-outline-secondary btn-sm"><i class="fa-solid fa-chart-pie me-1"></i>Reports</a>
      </div>
    </div>

    <div class="row g-3 mb-4">
      ${[
        ['Registered Books', stats.total_books, 'fa-book', 'primary', `${stats.total_copies} total copies`],
        ['Available Copies', stats.available_books, 'fa-circle-check', 'success', 'Ready for circulation'],
        ['Borrowed Copies', stats.borrowed_books, 'fa-book-reader', 'warning', 'Currently on loan'],
        ['Registered Members', stats.total_members, 'fa-users', 'info', `${stats.total_librarians} librarians`],
        ['Overdue Books', stats.overdue_books, 'fa-triangle-exclamation', 'danger', 'Require follow-up'],
        ['Active Reservations', stats.reserved_books, 'fa-bookmark', 'primary', 'Waiting / ready'],
        ['Outstanding Fines', ui.formatMoney(stats.outstanding_fines), 'fa-file-invoice-dollar', 'danger', 'Unpaid balance'],
        ['Fines Collected', ui.formatMoney(stats.total_fines_collected), 'fa-sack-dollar', 'success', 'Total revenue'],
      ]
        .map(
          ([label, val, icon, color, sub]) => `
          <div class="col-6 col-md-4 col-xl-3">
            <div class="stat-card d-flex align-items-center gap-3">
              <div class="stat-icon bg-${color} bg-opacity-10 text-${color}">
                <i class="fa-solid ${icon}"></i>
              </div>
              <div class="min-width-0">
                <div class="stat-label text-truncate">${label}</div>
                <div class="stat-value">${val}</div>
                <div class="small text-muted text-truncate">${sub}</div>
              </div>
            </div>
          </div>`
        )
        .join('')}
    </div>

    <div class="row g-3 mb-4">
      <div class="col-lg-7">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span><i class="fa-solid fa-chart-line me-2 text-primary"></i>Monthly Borrowing Activity</span>
          </div>
          <div class="card-body"><canvas id="admin-borrow-chart" height="120"></canvas></div>
        </div>
      </div>
      <div class="col-lg-5">
        <div class="card h-100">
          <div class="card-header"><i class="fa-solid fa-layer-group me-2 text-primary"></i>Books by Category</div>
          <div class="card-body"><canvas id="admin-cat-chart" height="160"></canvas></div>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Recent Borrowing Activities</span>
            <a href="#/borrowings" class="small text-decoration-none">View all</a>
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Code</th><th>Member</th><th>Books</th><th>Status</th></tr></thead>
              <tbody>
                ${recentBorrowings.length ? recentBorrowings.map((b) => `
                  <tr>
                    <td class="fw-semibold">${ui.esc(b.transaction_code)}</td>
                    <td>${ui.esc(b.member_name)}</td>
                    <td class="text-truncate" style="max-width:180px;">${ui.esc(b.titles || '-')}</td>
                    <td>${ui.statusBadge(b.status)}</td>
                  </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">No recent borrowings</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Recent Book Returns</span>
            <a href="#/return" class="small text-decoration-none">Process return</a>
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Return ID</th><th>Book</th><th>Member</th><th>Fine</th></tr></thead>
              <tbody>
                ${recentReturns.length ? recentReturns.map((r) => `
                  <tr>
                    <td class="fw-semibold">${ui.esc(r.return_code)}</td>
                    <td class="text-truncate" style="max-width:180px;">${ui.esc(r.title)}</td>
                    <td>${ui.esc(r.member_name)}</td>
                    <td>${ui.formatMoney(r.fine_amount)}</td>
                  </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">No recent returns</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Recently Added Books</span>
            <a href="#/books" class="small text-decoration-none">Browse catalog</a>
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Title</th><th>Author</th><th>Category</th><th>Avail</th></tr></thead>
              <tbody>
                ${recentBooks.map((b) => `
                  <tr>
                    <td><a href="#/books/${b.id}" class="text-decoration-none fw-semibold">${ui.esc(b.title)}</a></td>
                    <td>${ui.esc(b.author_name)}</td>
                    <td>${ui.esc(b.category_name)}</td>
                    <td><span class="badge bg-light text-dark border">${b.available_copies}/${b.total_copies}</span></td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Recently Registered Members</span>
            <a href="#/members" class="small text-decoration-none">View members</a>
          </div>
          <div class="table-responsive">
            <table class="table table-hover table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Member No</th><th>Name</th><th>Type</th><th>Status</th></tr></thead>
              <tbody>
                ${recentMembers.map((m) => `
                  <tr>
                    <td><a href="#/members/${m.id}" class="fw-semibold text-decoration-none">${ui.esc(m.membership_number)}</a></td>
                    <td>${ui.esc(m.full_name)}</td>
                    <td class="text-capitalize">${ui.esc(m.membership_type)}</td>
                    <td>${ui.statusBadge(m.account_status)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  if (window.Chart) {
    new Chart(document.getElementById('admin-borrow-chart'), {
      type: 'bar',
      data: {
        labels: charts.borrowingsByMonth.map((x) => x.month),
        datasets: [{
          label: 'Borrowings',
          data: charts.borrowingsByMonth.map((x) => x.count),
          backgroundColor: '#2563eb',
          borderRadius: 6,
        }],
      },
      options: { responsive: true, plugins: { legend: { display: false } } },
    });

    new Chart(document.getElementById('admin-cat-chart'), {
      type: 'doughnut',
      data: {
        labels: charts.booksByCategory.map((x) => x.category),
        datasets: [{
          data: charts.booksByCategory.map((x) => x.count),
          backgroundColor: ['#1e3a8a', '#2563eb', '#0891b2', '#059669', '#d97706', '#dc2626', '#7c3aed', '#475569'],
        }],
      },
      options: { responsive: true, plugins: { legend: { position: 'bottom' } } },
    });
  }
};
