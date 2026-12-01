window.ALMS.pages.categories = async function (container) {
  const { api, ui } = window.ALMS;
  let search = '';

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div>
        <h4 class="fw-bold mb-0">Book Categories & Subcategories</h4>
        <div class="text-muted small">Organize books into subjects and nested subcategories</div>
      </div>
      <button class="btn btn-primary btn-sm" id="add-cat-btn"><i class="fa-solid fa-plus me-1"></i>Add Category</button>
    </div>
    <div class="card mb-3">
      <div class="card-body py-2">
        <div class="input-group input-group-sm" style="max-width: 340px;">
          <input type="text" class="form-control" id="cat-search" placeholder="Search categories..." />
          <button class="btn btn-outline-secondary" id="cat-search-btn"><i class="fa-solid fa-search"></i></button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light"><tr><th>Name</th><th>Parent Category</th><th>Description</th><th>Books</th><th class="text-end">Actions</th></tr></thead>
          <tbody id="cat-tbody"></tbody>
        </table>
      </div>
    </div>
  `;

  async function load() {
    const res = await api.get(`/categories?search=${encodeURIComponent(search)}`);
    const cats = res.data || [];
    const tbody = document.getElementById('cat-tbody');
    tbody.innerHTML = cats.length
      ? cats
          .map(
            (c) => `
          <tr>
            <td class="fw-semibold">${c.parent_id ? '<span class="text-muted me-1">↳</span>' : ''}${ui.esc(c.name)}</td>
            <td>${ui.esc(c.parent_name || 'Top-Level')}</td>
            <td class="small text-muted">${ui.esc(c.description || '-')}</td>
            <td><span class="badge bg-light text-dark border">${c.book_count}</span></td>
            <td class="text-end">
              <button class="btn btn-sm btn-outline-secondary edit-cat-btn" data-id="${c.id}"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-sm btn-outline-danger del-cat-btn" data-id="${c.id}" data-name="${ui.esc(c.name)}"><i class="fa-solid fa-trash"></i></button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="5" class="text-center text-muted py-3">No categories found</td></tr>';

    tbody.querySelectorAll('.edit-cat-btn').forEach((btn) => {
      btn.addEventListener('click', () => openCatModal(cats.find((x) => x.id === Number(btn.dataset.id)), cats));
    });
    tbody.querySelectorAll('.del-cat-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await ui.confirmAction('Delete Category', `Delete "${btn.dataset.name}"?`))) return;
        try {
          await api.delete(`/categories/${btn.dataset.id}`);
          ui.showToast('Category deleted.');
          load();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }

  function openCatModal(cat = null, allCats = []) {
    const parents = allCats.filter((c) => !c.parent_id && (!cat || c.id !== cat.id));
    const modalEl = ui.openModal({
      title: cat ? 'Edit Category' : 'Add Category / Subcategory',
      size: 'md',
      bodyHtml: `
        <form id="cat-form" class="row g-3">
          <div class="col-12">
            <label class="form-label fw-semibold">Name *</label>
            <input type="text" class="form-control" name="name" value="${ui.esc(cat?.name || '')}" required />
          </div>
          <div class="col-12">
            <label class="form-label fw-semibold">Parent Category (optional)</label>
            <select class="form-select" name="parent_id">
              <option value="">None (Top-Level Category)</option>
              ${parents.map((p) => `<option value="${p.id}" ${cat?.parent_id === p.id ? 'selected' : ''}>${ui.esc(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="col-12">
            <label class="form-label fw-semibold">Description</label>
            <textarea class="form-control" name="description" rows="2">${ui.esc(cat?.description || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-cat-btn">Save</button>`,
    });

    modalEl.querySelector('#save-cat-btn').addEventListener('click', async () => {
      const fd = new FormData(modalEl.querySelector('#cat-form'));
      const payload = Object.fromEntries(fd.entries());
      try {
        if (cat) await api.put(`/categories/${cat.id}`, payload);
        else await api.post('/categories', payload);
        ui.closeModal();
        ui.showToast('Category saved.');
        load();
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  }

  document.getElementById('add-cat-btn').addEventListener('click', async () => {
    const res = await api.get('/categories');
    openCatModal(null, res.data || []);
  });
  document.getElementById('cat-search-btn').addEventListener('click', () => {
    search = document.getElementById('cat-search').value.trim();
    load();
  });

  await load();
};
