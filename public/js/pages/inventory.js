window.ALMS.pages.inventory = async function (container) {
  const { api, ui } = window.ALMS;
  let activeTab = 'copies';
  const copyFilters = { search: '', status: '', page: 1, limit: 15 };

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div><h4 class="fw-bold mb-0">Inventory & Shelf Management</h4><div class="text-muted small">Track individual copies, shelves/racks, stock adjustments, and audits</div></div>
      <div class="d-flex gap-2">
        <button class="btn btn-outline-primary btn-sm" id="add-shelf-btn"><i class="fa-solid fa-layer-group me-1"></i>Add Shelf</button>
        <button class="btn btn-primary btn-sm" id="start-audit-btn"><i class="fa-solid fa-clipboard-check me-1"></i>New Audit</button>
      </div>
    </div>

    <ul class="nav nav-tabs mb-3" id="inv-tabs">
      <li class="nav-item"><button class="nav-link active" data-tab="copies">Book Copies</button></li>
      <li class="nav-item"><button class="nav-link" data-tab="shelves">Shelves & Racks</button></li>
      <li class="nav-item"><button class="nav-link" data-tab="audits">Inventory Audits</button></li>
    </ul>

    <div id="inv-tab-body"></div>
  `;

  async function renderCopies() {
    const body = document.getElementById('inv-tab-body');
    body.innerHTML = `
      <div class="card mb-3"><div class="card-body">
        <div class="row g-2">
          <div class="col-md-5"><input type="text" class="form-control form-control-sm" id="inv-copy-search" value="${ui.esc(copyFilters.search)}" placeholder="Copy #, barcode, book title, rack..." /></div>
          <div class="col-md-3">
            <select class="form-select form-select-sm" id="inv-copy-status">
              <option value="">All Statuses</option>
              ${['available', 'borrowed', 'reserved', 'damaged', 'lost', 'missing', 'withdrawn']
                .map((s) => `<option value="${s}" ${copyFilters.status === s ? 'selected' : ''}>${s}</option>`)
                .join('')}
            </select>
          </div>
          <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" id="inv-copy-btn">Filter</button></div>
        </div>
      </div></div>
      <div class="card">
        <div class="table-responsive"><table class="table table-hover align-middle mb-0">
          <thead class="table-light"><tr><th>Copy #</th><th>Barcode</th><th>Book</th><th>Shelf / Rack</th><th>Condition</th><th>Status</th><th class="text-end">Adjust</th></tr></thead>
          <tbody id="inv-copies-tbody"></tbody>
        </table></div>
        <div class="card-footer d-flex justify-content-between align-items-center bg-white" id="inv-copies-footer"></div>
      </div>
    `;

    const qs = new URLSearchParams(copyFilters).toString();
    const res = await api.get(`/inventory/copies?${qs}`);
    const copies = res.data || [];
    const tbody = document.getElementById('inv-copies-tbody');
    tbody.innerHTML = copies.length
      ? copies
          .map(
            (c) => `
          <tr>
            <td class="fw-semibold">${ui.esc(c.copy_number)}</td>
            <td class="small font-monospace">${ui.esc(c.barcode)}</td>
            <td><a href="#/books/${c.book_id}" class="text-decoration-none">${ui.esc(c.book_title)}</a></td>
            <td class="small">${ui.esc(c.shelf_code || '-')} / ${ui.esc(c.rack_number || '-')}</td>
            <td class="text-capitalize small">${ui.esc(c.book_condition)}</td>
            <td>${ui.statusBadge(c.status)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-secondary adj-copy-btn" data-id="${c.id}"><i class="fa-solid fa-sliders"></i></button></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="7" class="text-center text-muted py-3">No copies found</td></tr>';

    const footer = document.getElementById('inv-copies-footer');
    footer.innerHTML = `<div class="small text-muted">Total: ${res.meta.total}</div>${ui.renderPagination(res.meta)}`;
    ui.bindPagination(footer, (page) => {
      copyFilters.page = page;
      renderCopies();
    });

    document.getElementById('inv-copy-btn').addEventListener('click', () => {
      copyFilters.search = document.getElementById('inv-copy-search').value.trim();
      copyFilters.status = document.getElementById('inv-copy-status').value;
      copyFilters.page = 1;
      renderCopies();
    });

    tbody.querySelectorAll('.adj-copy-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const copy = copies.find((x) => x.id === Number(btn.dataset.id));
        const shelves = (await api.get('/inventory/shelves')).data || [];
        const modalEl = ui.openModal({
          title: `Adjust Copy ${copy.copy_number}`,
          size: 'md',
          bodyHtml: `
            <form id="adj-copy-form" class="row g-3">
              <div class="col-6">
                <label class="form-label fw-semibold">Status</label>
                <select class="form-select" name="status">
                  ${['available', 'borrowed', 'reserved', 'damaged', 'lost', 'missing', 'withdrawn']
                    .map((s) => `<option value="${s}" ${copy.status === s ? 'selected' : ''}>${s}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="col-6">
                <label class="form-label fw-semibold">Condition</label>
                <select class="form-select" name="book_condition">
                  ${['new', 'good', 'fair', 'poor', 'damaged']
                    .map((s) => `<option value="${s}" ${copy.book_condition === s ? 'selected' : ''}>${s}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="col-6">
                <label class="form-label fw-semibold">Shelf</label>
                <select class="form-select" name="shelf_id">
                  <option value="">None</option>
                  ${shelves.map((s) => `<option value="${s.id}" ${copy.shelf_id === s.id ? 'selected' : ''}>${ui.esc(s.shelf_code)}</option>`).join('')}
                </select>
              </div>
              <div class="col-6"><label class="form-label fw-semibold">Rack #</label><input type="text" class="form-control" name="rack_number" value="${ui.esc(copy.rack_number || '')}" /></div>
              <div class="col-12"><label class="form-label fw-semibold">Notes</label><input type="text" class="form-control" name="notes" value="${ui.esc(copy.notes || '')}" /></div>
            </form>
          `,
          footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-copy-adj">Save Adjustment</button>`,
        });
        modalEl.querySelector('#save-copy-adj').addEventListener('click', async () => {
          const payload = Object.fromEntries(new FormData(modalEl.querySelector('#adj-copy-form')).entries());
          try {
            await api.patch(`/inventory/copies/${copy.id}`, payload);
            ui.closeModal();
            ui.showToast('Copy inventory updated.');
            renderCopies();
          } catch (err) {
            ui.showToast(err.message, 'error');
          }
        });
      });
    });
  }

  async function renderShelves() {
    const res = await api.get('/inventory/shelves');
    const shelves = res.data || [];
    document.getElementById('inv-tab-body').innerHTML = `
      <div class="card"><div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead class="table-light"><tr><th>Shelf Code</th><th>Location</th><th>Rack #</th><th>Floor</th><th>Capacity</th><th>Copies Stored</th></tr></thead>
        <tbody>
          ${shelves.map((s) => `<tr>
            <td class="fw-semibold">${ui.esc(s.shelf_code)}</td>
            <td>${ui.esc(s.location_name)}</td>
            <td>${ui.esc(s.rack_number)}</td>
            <td>${ui.esc(s.floor || '-')}</td>
            <td>${s.capacity}</td>
            <td><span class="badge bg-primary">${s.copy_count}</span></td>
          </tr>`).join('')}
        </tbody>
      </table></div></div>
    `;
  }

  async function renderAudits() {
    const res = await api.get('/inventory/audits');
    const audits = res.data || [];
    document.getElementById('inv-tab-body').innerHTML = `
      <div class="card"><div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead class="table-light"><tr><th>Audit Code</th><th>Title</th><th>Conducted By</th><th>Expected / Found / Missing / Damaged</th><th>Status</th><th class="text-end">Action</th></tr></thead>
        <tbody>
          ${audits.length ? audits.map((a) => `<tr>
            <td class="fw-semibold">${ui.esc(a.audit_code)}</td>
            <td>${ui.esc(a.title)}<div class="small text-muted">${ui.formatDateTime(a.audit_date)}</div></td>
            <td>${ui.esc(a.conducted_by_name)}</td>
            <td class="small">${a.total_expected} exp / <span class="text-success">${a.total_found} found</span> / <span class="text-danger">${a.total_missing} miss</span> / <span class="text-warning">${a.total_damaged} dmg</span></td>
            <td>${ui.statusBadge(a.status)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-primary open-audit-btn" data-id="${a.id}">Inspect</button></td>
          </tr>`).join('') : '<tr><td colspan="6" class="text-center text-muted py-3">No inventory audits conducted yet</td></tr>'}
        </tbody>
      </table></div></div>
    `;

    document.querySelectorAll('.open-audit-btn').forEach((btn) => {
      btn.addEventListener('click', () => openAuditModal(Number(btn.dataset.id)));
    });
  }

  async function openAuditModal(auditId) {
    const detail = (await api.get(`/inventory/audits/${auditId}`)).data;
    const modalEl = ui.openModal({
      title: `Audit: ${detail.audit_code} — ${detail.title}`,
      size: 'xl',
      bodyHtml: `
        <div class="table-responsive" style="max-height: 440px;">
          <table class="table table-sm align-middle">
            <thead class="table-light"><tr><th>Copy #</th><th>Book</th><th>Expected</th><th>Observed Status</th><th>Apply Stock Update</th></tr></thead>
            <tbody>
              ${detail.items.map((it) => `
                <tr>
                  <td class="fw-semibold">${ui.esc(it.copy_number)}<div class="small text-muted">${ui.esc(it.barcode)}</div></td>
                  <td class="small">${ui.esc(it.book_title)}</td>
                  <td>${ui.statusBadge(it.expected_status)}</td>
                  <td>
                    <select class="form-select form-select-sm audit-obs-sel" data-item="${it.id}" ${detail.status === 'completed' ? 'disabled' : ''}>
                      ${['found', 'missing', 'damaged', 'lost', 'withdrawn'].map((st) => `<option value="${st}" ${it.observed_status === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                  </td>
                  <td>
                    ${detail.status !== 'completed' ? `<button class="btn btn-sm btn-outline-success save-audit-item" data-item="${it.id}">Update</button>` : ui.statusBadge(it.observed_status)}
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-light" data-bs-dismiss="modal">Close</button>
        ${detail.status !== 'completed' ? `<button class="btn btn-success" id="complete-audit-btn">Mark Audit Completed</button>` : ''}
      `,
    });

    modalEl.querySelectorAll('.save-audit-item').forEach((b) => {
      b.addEventListener('click', async () => {
        const itemId = b.dataset.item;
        const obs = modalEl.querySelector(`.audit-obs-sel[data-item="${itemId}"]`).value;
        try {
          await api.patch(`/inventory/audits/${auditId}/items/${itemId}`, {
            observed_status: obs,
            apply_adjustment: obs !== 'found',
          });
          ui.showToast('Audit item updated.');
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });

    const compBtn = modalEl.querySelector('#complete-audit-btn');
    if (compBtn) {
      compBtn.addEventListener('click', async () => {
        await api.post(`/inventory/audits/${auditId}/complete`, {});
        ui.closeModal();
        ui.showToast('Inventory audit marked completed.');
        renderAudits();
      });
    }
  }

  document.querySelectorAll('#inv-tabs button').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      document.querySelectorAll('#inv-tabs button').forEach((b) => b.classList.remove('active'));
      tabBtn.classList.add('active');
      activeTab = tabBtn.dataset.tab;
      if (activeTab === 'copies') renderCopies();
      else if (activeTab === 'shelves') renderShelves();
      else renderAudits();
    });
  });

  document.getElementById('add-shelf-btn').addEventListener('click', () => {
    const modalEl = ui.openModal({
      title: 'Add Shelf / Rack',
      size: 'md',
      bodyHtml: `
        <form id="shelf-form" class="row g-3">
          <div class="col-6"><label class="form-label fw-semibold">Shelf Code *</label><input type="text" class="form-control" name="shelf_code" required placeholder="SH-E1" /></div>
          <div class="col-6"><label class="form-label fw-semibold">Rack # *</label><input type="text" class="form-control" name="rack_number" required placeholder="R-E1" /></div>
          <div class="col-8"><label class="form-label fw-semibold">Location Name *</label><input type="text" class="form-control" name="location_name" required placeholder="Floor 1 - West Wing" /></div>
          <div class="col-4"><label class="form-label fw-semibold">Capacity</label><input type="number" class="form-control" name="capacity" value="100" /></div>
        </form>
      `,
      footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-shelf-btn">Save Shelf</button>`,
    });
    modalEl.querySelector('#save-shelf-btn').addEventListener('click', async () => {
      const payload = Object.fromEntries(new FormData(modalEl.querySelector('#shelf-form')).entries());
      try {
        await api.post('/inventory/shelves', payload);
        ui.closeModal();
        ui.showToast('Shelf added.');
        if (activeTab === 'shelves') renderShelves();
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  });

  document.getElementById('start-audit-btn').addEventListener('click', async () => {
    const title = window.prompt('Enter Inventory Audit Title:', `Stock Audit ${new Date().toISOString().slice(0, 10)}`);
    if (!title) return;
    try {
      const resp = await api.post('/inventory/audits', { title });
      ui.showToast(`Audit ${resp.data.audit_code} created.`);
      document.querySelector('#inv-tabs button[data-tab="audits"]').click();
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });

  await renderCopies();
};
