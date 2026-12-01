window.ALMS.pages.reservations = async function (container) {
  const { api, ui, auth } = window.ALMS;
  const isStaff = auth.hasRole('super_admin', 'librarian');
  const filters = { search: '', status: '', page: 1, limit: 15 };

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">Book Reservations & Waiting Queue</h4><div class="text-muted small">Reserve available books or join the waiting list</div></div>
      <button class="btn btn-primary btn-sm" id="new-res-btn"><i class="fa-solid fa-bookmark me-1"></i>New Reservation</button>
    </div>

    <div class="card mb-3"><div class="card-body">
      <div class="row g-2">
        <div class="col-md-5"><input type="text" class="form-control form-control-sm" id="res-search" placeholder="Search reservation code, book, member..." /></div>
        <div class="col-md-3">
          <select class="form-select form-select-sm" id="res-status">
            <option value="">All Statuses</option>
            <option value="ready">Ready for Pickup</option>
            <option value="waiting">Waiting List</option>
            <option value="fulfilled">Fulfilled</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>
        </div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" id="res-filter-btn">Filter</button></div>
      </div>
    </div></div>

    <div class="card">
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead class="table-light"><tr><th>Code</th><th>Book</th><th>Member</th><th>Queue Pos</th><th>Expires</th><th>Status</th><th class="text-end">Action</th></tr></thead>
        <tbody id="res-tbody"></tbody>
      </table></div>
      <div class="card-footer d-flex justify-content-between align-items-center bg-white" id="res-footer"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams(filters).toString();
    const res = await api.get(`/reservations?${qs}`);
    const tbody = document.getElementById('res-tbody');
    tbody.innerHTML = res.data.length
      ? res.data
          .map(
            (r) => `
          <tr>
            <td class="fw-semibold">${ui.esc(r.reservation_code)}</td>
            <td><a href="#/books/${r.book_id}" class="text-decoration-none fw-semibold">${ui.esc(r.book_title)}</a></td>
            <td>${ui.esc(r.member_name)}<div class="small text-muted">${ui.esc(r.membership_number)}</div></td>
            <td>#${r.queue_position || 1}</td>
            <td class="small">${ui.formatDate(r.expiration_date)}</td>
            <td>${ui.statusBadge(r.status)}</td>
            <td class="text-end">
              ${['pending', 'waiting', 'ready'].includes(r.status) ? `<button class="btn btn-sm btn-outline-danger cancel-res-btn" data-id="${r.id}">Cancel</button>` : '-'}
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="7" class="text-center text-muted py-4">No reservations found</td></tr>';

    const footer = document.getElementById('res-footer');
    footer.innerHTML = `<div class="small text-muted">Total: ${res.meta.total}</div>${ui.renderPagination(res.meta)}`;
    ui.bindPagination(footer, (page) => {
      filters.page = page;
      load();
    });

    tbody.querySelectorAll('.cancel-res-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await ui.confirmAction('Cancel Reservation', 'Cancel this reservation?'))) return;
        try {
          await api.delete(`/reservations/${btn.dataset.id}`);
          ui.showToast('Reservation cancelled.');
          load();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }

  document.getElementById('new-res-btn').addEventListener('click', async () => {
    const booksRes = await api.get('/books?limit=100');
    const membersRes = isStaff ? await api.get('/members?limit=100') : { data: [] };
    const modalEl = ui.openModal({
      title: 'Create Book Reservation',
      size: 'md',
      bodyHtml: `
        <form id="res-create-form" class="row g-3">
          ${isStaff ? `
          <div class="col-12">
            <label class="form-label fw-semibold">Member *</label>
            <select class="form-select" name="member_id" required>
              <option value="">Select Member</option>
              ${membersRes.data.map((m) => `<option value="${m.id}">${ui.esc(m.full_name)} (${ui.esc(m.membership_number)})</option>`).join('')}
            </select>
          </div>` : ''}
          <div class="col-12">
            <label class="form-label fw-semibold">Book *</label>
            <select class="form-select" name="book_id" required>
              <option value="">Select Book</option>
              ${booksRes.data.map((b) => `<option value="${b.id}">${ui.esc(b.title)} (${b.available_copies} avail)</option>`).join('')}
            </select>
          </div>
          <div class="col-12">
            <label class="form-label fw-semibold">Notes</label>
            <input type="text" class="form-control" name="notes" />
          </div>
        </form>
      `,
      footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-res-btn">Reserve</button>`,
    });
    modalEl.querySelector('#save-res-btn').addEventListener('click', async () => {
      const payload = Object.fromEntries(new FormData(modalEl.querySelector('#res-create-form')).entries());
      try {
        const resp = await api.post('/reservations', payload);
        ui.closeModal();
        ui.showToast(resp.message);
        load();
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  });

  document.getElementById('res-filter-btn').addEventListener('click', () => {
    filters.search = document.getElementById('res-search').value.trim();
    filters.status = document.getElementById('res-status').value;
    filters.page = 1;
    load();
  });

  await load();
};
