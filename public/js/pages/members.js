window.ALMS.pages.members = async function (container) {
  const { api, ui } = window.ALMS;
  const filters = { search: '', status: '', membership_type: '', page: 1, limit: 12 };

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold mb-0">Library Members</h4>
        <div class="text-muted small">Manage memberships, renewals, suspensions, and QR ID cards</div>
      </div>
      <a href="#/members/register" class="btn btn-primary btn-sm"><i class="fa-solid fa-user-plus me-1"></i>Register Member</a>
    </div>

    <div class="card mb-3">
      <div class="card-body">
        <div class="row g-2 align-items-end">
          <div class="col-md-4">
            <label class="form-label small fw-semibold">Search</label>
            <input type="text" class="form-control form-control-sm" id="mem-search" placeholder="Name, member #, email, phone..." />
          </div>
          <div class="col-md-3">
            <label class="form-label small fw-semibold">Status</label>
            <select class="form-select form-select-sm" id="mem-status">
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="inactive">Inactive</option>
              <option value="expired">Expired</option>
            </select>
          </div>
          <div class="col-md-3">
            <label class="form-label small fw-semibold">Membership Type</label>
            <select class="form-select form-select-sm" id="mem-type">
              <option value="">All Types</option>
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
              <option value="standard">Standard</option>
              <option value="premium">Premium</option>
              <option value="researcher">Researcher</option>
            </select>
          </div>
          <div class="col-md-2">
            <button class="btn btn-primary btn-sm w-100" id="mem-filter-btn"><i class="fa-solid fa-filter me-1"></i>Filter</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr><th>Member</th><th>Type</th><th>Expires</th><th>Active Loans</th><th>Fines</th><th>Status</th><th class="text-end">Actions</th></tr>
          </thead>
          <tbody id="mem-tbody"></tbody>
        </table>
      </div>
      <div class="card-footer d-flex justify-content-between align-items-center bg-white" id="mem-footer"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams(filters).toString();
    const res = await api.get(`/members?${qs}`);
    const tbody = document.getElementById('mem-tbody');
    tbody.innerHTML = res.data.length
      ? res.data
          .map(
            (m) => `
          <tr>
            <td>
              <div class="d-flex align-items-center gap-2">
                ${
                  m.avatar_path
                    ? `<img src="${ui.esc(m.avatar_path)}" class="avatar-circle" alt="Photo" />`
                    : `<div class="avatar-circle">${ui.esc((m.full_name || 'M')[0].toUpperCase())}</div>`
                }
                <div>
                  <a href="#/members/${m.id}" class="fw-bold text-decoration-none">${ui.esc(m.full_name)}</a>
                  <div class="small text-muted">${ui.esc(m.membership_number)} • ${ui.esc(m.email)}</div>
                </div>
              </div>
            </td>
            <td class="text-capitalize">${ui.esc(m.membership_type)}</td>
            <td class="small">${ui.formatDate(m.expiration_date)}</td>
            <td><span class="badge bg-light text-dark border">${m.active_borrows}</span></td>
            <td class="${Number(m.outstanding_fines) > 0 ? 'text-danger fw-semibold' : 'text-muted'}">${ui.formatMoney(m.outstanding_fines)}</td>
            <td>${ui.statusBadge(m.account_status)}</td>
            <td class="text-end text-nowrap">
              <a href="#/members/${m.id}" class="btn btn-sm btn-outline-primary" title="Profile & Card"><i class="fa-solid fa-id-card"></i></a>
              <a href="#/members/register?id=${m.id}" class="btn btn-sm btn-outline-secondary" title="Edit"><i class="fa-solid fa-pen"></i></a>
              <button class="btn btn-sm btn-outline-success renew-btn" data-id="${m.id}" title="Renew"><i class="fa-solid fa-rotate"></i></button>
              <button class="btn btn-sm btn-outline-${m.account_status === 'active' ? 'danger' : 'success'} toggle-btn"
                data-id="${m.id}" data-next="${m.account_status === 'active' ? 'suspended' : 'active'}"
                title="${m.account_status === 'active' ? 'Suspend' : 'Activate'}">
                <i class="fa-solid fa-${m.account_status === 'active' ? 'ban' : 'check'}"></i>
              </button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="7" class="text-center text-muted py-4">No members found.</td></tr>';

    const footer = document.getElementById('mem-footer');
    footer.innerHTML = `<div class="small text-muted">Total: ${res.meta.total} members</div>${ui.renderPagination(res.meta)}`;
    ui.bindPagination(footer, (page) => {
      filters.page = page;
      load();
    });

    tbody.querySelectorAll('.renew-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const resp = await api.post(`/members/${btn.dataset.id}/renew`, {});
          ui.showToast(resp.message);
          load();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });

    tbody.querySelectorAll('.toggle-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextStatus = btn.dataset.next;
        if (!(await ui.confirmAction('Update Member Status', `Set member status to ${nextStatus}?`))) return;
        try {
          await api.patch(`/members/${btn.dataset.id}/status`, { status: nextStatus });
          ui.showToast(`Member status updated to ${nextStatus}.`);
          load();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }

  document.getElementById('mem-filter-btn').addEventListener('click', () => {
    filters.search = document.getElementById('mem-search').value.trim();
    filters.status = document.getElementById('mem-status').value;
    filters.membership_type = document.getElementById('mem-type').value;
    filters.page = 1;
    load();
  });

  await load();
};
