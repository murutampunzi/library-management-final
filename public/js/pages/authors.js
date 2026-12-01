window.ALMS.pages.authors = async function (container) {
  const { api, ui } = window.ALMS;
  let search = '';

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">Authors Management</h4><div class="text-muted small">Manage book authors and biographies</div></div>
      <button class="btn btn-primary btn-sm" id="add-author-btn"><i class="fa-solid fa-plus me-1"></i>Add Author</button>
    </div>
    <div class="card mb-3"><div class="card-body py-2">
      <div class="input-group input-group-sm" style="max-width:340px;">
        <input type="text" class="form-control" id="author-search" placeholder="Search authors..." />
        <button class="btn btn-outline-secondary" id="author-search-btn"><i class="fa-solid fa-search"></i></button>
      </div>
    </div></div>
    <div class="card"><div class="table-responsive"><table class="table table-hover align-middle mb-0">
      <thead class="table-light"><tr><th>Name</th><th>Nationality</th><th>Birth Year</th><th>Books</th><th class="text-end">Actions</th></tr></thead>
      <tbody id="authors-tbody"></tbody>
    </table></div></div>
  `;

  async function load() {
    const res = await api.get(`/authors?search=${encodeURIComponent(search)}`);
    const rows = res.data || [];
    const tbody = document.getElementById('authors-tbody');
    tbody.innerHTML = rows.length
      ? rows
          .map(
            (a) => `
          <tr>
            <td><div class="fw-semibold">${ui.esc(a.name)}</div><div class="small text-muted text-truncate" style="max-width:360px;">${ui.esc(a.biography || '')}</div></td>
            <td>${ui.esc(a.nationality || '-')}</td>
            <td>${ui.esc(a.birth_year || '-')}</td>
            <td><span class="badge bg-light text-dark border">${a.book_count}</span></td>
            <td class="text-end">
              <button class="btn btn-sm btn-outline-secondary edit-btn" data-id="${a.id}"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-sm btn-outline-danger del-btn" data-id="${a.id}" data-name="${ui.esc(a.name)}"><i class="fa-solid fa-trash"></i></button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="5" class="text-center text-muted py-3">No authors found</td></tr>';

    tbody.querySelectorAll('.edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => openModal(rows.find((x) => x.id === Number(btn.dataset.id))));
    });
    tbody.querySelectorAll('.del-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await ui.confirmAction('Delete Author', `Delete "${btn.dataset.name}"?`))) return;
        try {
          await api.delete(`/authors/${btn.dataset.id}`);
          ui.showToast('Author deleted.');
          load();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }

  function openModal(item = null) {
    const modalEl = ui.openModal({
      title: item ? 'Edit Author' : 'Add Author',
      size: 'md',
      bodyHtml: `
        <form id="author-form" class="row g-3">
          <div class="col-12"><label class="form-label fw-semibold">Name *</label><input type="text" class="form-control" name="name" value="${ui.esc(item?.name || '')}" required /></div>
          <div class="col-md-6"><label class="form-label fw-semibold">Nationality</label><input type="text" class="form-control" name="nationality" value="${ui.esc(item?.nationality || '')}" /></div>
          <div class="col-md-6"><label class="form-label fw-semibold">Birth Year</label><input type="number" class="form-control" name="birth_year" value="${ui.esc(item?.birth_year || '')}" /></div>
          <div class="col-12"><label class="form-label fw-semibold">Biography</label><textarea class="form-control" name="biography" rows="3">${ui.esc(item?.biography || '')}</textarea></div>
        </form>
      `,
      footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-author-btn">Save</button>`,
    });
    modalEl.querySelector('#save-author-btn').addEventListener('click', async () => {
      const payload = Object.fromEntries(new FormData(modalEl.querySelector('#author-form')).entries());
      try {
        if (item) await api.put(`/authors/${item.id}`, payload);
        else await api.post('/authors', payload);
        ui.closeModal();
        ui.showToast('Author saved.');
        load();
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  }

  document.getElementById('add-author-btn').addEventListener('click', () => openModal(null));
  document.getElementById('author-search-btn').addEventListener('click', () => {
    search = document.getElementById('author-search').value.trim();
    load();
  });

  await load();
};
