window.ALMS.pages.publishers = async function (container) {
  const { api, ui } = window.ALMS;
  let search = '';

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">Publishers Management</h4><div class="text-muted small">Manage publishing houses and contact details</div></div>
      <button class="btn btn-primary btn-sm" id="add-pub-btn"><i class="fa-solid fa-plus me-1"></i>Add Publisher</button>
    </div>
    <div class="card mb-3"><div class="card-body py-2">
      <div class="input-group input-group-sm" style="max-width:340px;">
        <input type="text" class="form-control" id="pub-search" placeholder="Search publishers..." />
        <button class="btn btn-outline-secondary" id="pub-search-btn"><i class="fa-solid fa-search"></i></button>
      </div>
    </div></div>
    <div class="card"><div class="table-responsive"><table class="table table-hover align-middle mb-0">
      <thead class="table-light"><tr><th>Name</th><th>Email / Phone</th><th>Address</th><th>Books</th><th class="text-end">Actions</th></tr></thead>
      <tbody id="pubs-tbody"></tbody>
    </table></div></div>
  `;

  async function load() {
    const res = await api.get(`/publishers?search=${encodeURIComponent(search)}`);
    const rows = res.data || [];
    const tbody = document.getElementById('pubs-tbody');
    tbody.innerHTML = rows.length
      ? rows
          .map(
            (p) => `
          <tr>
            <td class="fw-semibold">${ui.esc(p.name)}${p.website ? `<div class="small text-muted">${ui.esc(p.website)}</div>` : ''}</td>
            <td class="small">${ui.esc(p.email || '-')}<div class="text-muted">${ui.esc(p.phone || '')}</div></td>
            <td class="small">${ui.esc(p.address || '-')}</td>
            <td><span class="badge bg-light text-dark border">${p.book_count}</span></td>
            <td class="text-end">
              <button class="btn btn-sm btn-outline-secondary edit-btn" data-id="${p.id}"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-sm btn-outline-danger del-btn" data-id="${p.id}" data-name="${ui.esc(p.name)}"><i class="fa-solid fa-trash"></i></button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="5" class="text-center text-muted py-3">No publishers found</td></tr>';

    tbody.querySelectorAll('.edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => openModal(rows.find((x) => x.id === Number(btn.dataset.id))));
    });
    tbody.querySelectorAll('.del-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await ui.confirmAction('Delete Publisher', `Delete "${btn.dataset.name}"?`))) return;
        try {
          await api.delete(`/publishers/${btn.dataset.id}`);
          ui.showToast('Publisher deleted.');
          load();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }

  function openModal(item = null) {
    const modalEl = ui.openModal({
      title: item ? 'Edit Publisher' : 'Add Publisher',
      size: 'md',
      bodyHtml: `
        <form id="pub-form" class="row g-3">
          <div class="col-12"><label class="form-label fw-semibold">Name *</label><input type="text" class="form-control" name="name" value="${ui.esc(item?.name || '')}" required /></div>
          <div class="col-md-6"><label class="form-label fw-semibold">Email</label><input type="email" class="form-control" name="email" value="${ui.esc(item?.email || '')}" /></div>
          <div class="col-md-6"><label class="form-label fw-semibold">Phone</label><input type="text" class="form-control" name="phone" value="${ui.esc(item?.phone || '')}" /></div>
          <div class="col-12"><label class="form-label fw-semibold">Website</label><input type="url" class="form-control" name="website" value="${ui.esc(item?.website || '')}" /></div>
          <div class="col-12"><label class="form-label fw-semibold">Address</label><input type="text" class="form-control" name="address" value="${ui.esc(item?.address || '')}" /></div>
        </form>
      `,
      footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-pub-btn">Save</button>`,
    });
    modalEl.querySelector('#save-pub-btn').addEventListener('click', async () => {
      const payload = Object.fromEntries(new FormData(modalEl.querySelector('#pub-form')).entries());
      try {
        if (item) await api.put(`/publishers/${item.id}`, payload);
        else await api.post('/publishers', payload);
        ui.closeModal();
        ui.showToast('Publisher saved.');
        load();
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  }

  document.getElementById('add-pub-btn').addEventListener('click', () => openModal(null));
  document.getElementById('pub-search-btn').addEventListener('click', () => {
    search = document.getElementById('pub-search').value.trim();
    load();
  });

  await load();
};
