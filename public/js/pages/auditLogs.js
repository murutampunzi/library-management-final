window.ALMS.pages.auditLogs = async function (container) {
  const { api, ui } = window.ALMS;
  const filters = { search: '', action_type: '', page: 1, limit: 25 };

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">System Audit Logs</h4><div class="text-muted small">Immutable trail of logins, circulation, catalog, financial, and configuration changes</div></div>
    </div>

    <div class="card mb-3"><div class="card-body">
      <div class="row g-2">
        <div class="col-md-5"><input type="text" class="form-control form-control-sm" id="aud-search" placeholder="Search description, user, entity..." /></div>
        <div class="col-md-4"><input type="text" class="form-control form-control-sm" id="aud-action" placeholder="Action type (e.g. LOGIN, BORROW_ISSUE, BOOK_CREATE)" /></div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" id="aud-filter-btn">Filter</button></div>
      </div>
    </div></div>

    <div class="card">
      <div class="table-responsive"><table class="table table-hover table-sm align-middle mb-0">
        <thead class="table-light"><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Entity</th><th>Description</th><th>IP</th></tr></thead>
        <tbody id="aud-tbody"></tbody>
      </table></div>
      <div class="card-footer d-flex justify-content-between align-items-center bg-white" id="aud-footer"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams(filters).toString();
    const res = await api.get(`/audit-logs?${qs}`);
    const tbody = document.getElementById('aud-tbody');
    tbody.innerHTML = res.data.length
      ? res.data
          .map(
            (a) => `
          <tr>
            <td class="small text-nowrap">${ui.formatDateTime(a.created_at)}</td>
            <td class="small fw-semibold">${ui.esc(a.username_snapshot || 'system')}</td>
            <td><span class="badge bg-light text-primary border">${ui.esc(a.action_type)}</span></td>
            <td class="small">${ui.esc(a.entity_type || '-')} ${a.entity_id ? `#${a.entity_id}` : ''}</td>
            <td class="small">${ui.esc(a.description)}</td>
            <td class="small font-monospace">${ui.esc(a.ip_address || '-')}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="6" class="text-center text-muted py-3">No audit entries found</td></tr>';

    const footer = document.getElementById('aud-footer');
    footer.innerHTML = `<div class="small text-muted">Total: ${res.meta.total} entries</div>${ui.renderPagination(res.meta)}`;
    ui.bindPagination(footer, (page) => {
      filters.page = page;
      load();
    });
  }

  document.getElementById('aud-filter-btn').addEventListener('click', () => {
    filters.search = document.getElementById('aud-search').value.trim();
    filters.action_type = document.getElementById('aud-action').value.trim();
    filters.page = 1;
    load();
  });

  await load();
};
