window.ALMS.pages.borrowingHistory = async function (container) {
  const { api, ui } = window.ALMS;
  const filters = { search: '', status: '', page: 1, limit: 15 };

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">Borrowing & Return History</h4><div class="text-muted small">Track all circulation transactions</div></div>
    </div>
    <div class="card mb-3"><div class="card-body">
      <div class="row g-2 align-items-end">
        <div class="col-md-5"><input type="text" class="form-control form-control-sm" id="brw-search" placeholder="Search transaction, member, book, barcode..." /></div>
        <div class="col-md-3">
          <select class="form-select form-select-sm" id="brw-status">
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="overdue">Overdue</option>
            <option value="partial_return">Partial Return</option>
            <option value="returned">Returned</option>
          </select>
        </div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" id="brw-filter-btn">Filter</button></div>
      </div>
    </div></div>
    <div class="card">
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead class="table-light"><tr><th>Transaction</th><th>Member</th><th>Books</th><th>Issued</th><th>Due Date</th><th>Status</th><th class="text-end">Details</th></tr></thead>
        <tbody id="brw-tbody"></tbody>
      </table></div>
      <div class="card-footer d-flex justify-content-between align-items-center bg-white" id="brw-footer"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams(filters).toString();
    const res = await api.get(`/borrowings?${qs}`);
    const tbody = document.getElementById('brw-tbody');
    tbody.innerHTML = res.data.length
      ? res.data
          .map(
            (b) => `
          <tr>
            <td class="fw-semibold">${ui.esc(b.transaction_code)}</td>
            <td>${ui.esc(b.member_name)}<div class="small text-muted">${ui.esc(b.membership_number)}</div></td>
            <td class="small text-truncate" style="max-width:240px;">${ui.esc(b.book_titles || '-')}</td>
            <td class="small">${ui.formatDate(b.issue_date)}</td>
            <td class="small">${ui.formatDate(b.due_date)}</td>
            <td>${ui.statusBadge(b.status)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-primary view-brw-btn" data-id="${b.id}"><i class="fa-solid fa-eye"></i></button></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="7" class="text-center text-muted py-4">No borrowing transactions found</td></tr>';

    const footer = document.getElementById('brw-footer');
    footer.innerHTML = `<div class="small text-muted">Total: ${res.meta.total}</div>${ui.renderPagination(res.meta)}`;
    ui.bindPagination(footer, (page) => {
      filters.page = page;
      load();
    });

    tbody.querySelectorAll('.view-brw-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const detail = (await api.get(`/borrowings/${btn.dataset.id}`)).data;
        ui.openModal({
          title: `Borrowing ${detail.transaction_code}`,
          bodyHtml: `
            <div class="row small mb-3 g-2">
              <div class="col-6"><strong>Member:</strong> ${ui.esc(detail.member_name)} (${ui.esc(detail.membership_number)})</div>
              <div class="col-6"><strong>Issued By:</strong> ${ui.esc(detail.issued_by_name || detail.issued_by_username)}</div>
              <div class="col-6"><strong>Issue Date:</strong> ${ui.formatDateTime(detail.issue_date)}</div>
              <div class="col-6"><strong>Due Date:</strong> ${ui.formatDateTime(detail.due_date)}</div>
            </div>
            <table class="table table-sm table-bordered">
              <thead><tr><th>Book</th><th>Copy</th><th>Barcode</th><th>Status</th><th>Returned At</th></tr></thead>
              <tbody>
                ${detail.items.map((it) => `<tr>
                  <td>${ui.esc(it.title)}</td><td>${ui.esc(it.copy_number)}</td><td>${ui.esc(it.barcode)}</td>
                  <td>${ui.statusBadge(it.status)}</td><td>${ui.formatDateTime(it.returned_at)}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          `,
        });
      });
    });
  }

  document.getElementById('brw-filter-btn').addEventListener('click', () => {
    filters.search = document.getElementById('brw-search').value.trim();
    filters.status = document.getElementById('brw-status').value;
    filters.page = 1;
    load();
  });

  await load();
};
