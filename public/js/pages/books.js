window.ALMS.pages.books = async function (container) {
  const { api, ui, auth } = window.ALMS;
  const canManage = auth.hasPermission('books.manage');
  const canDelete = auth.hasPermission('books.delete');
  const canReserve = auth.hasPermission('reservations.create');

  const categoriesRes = await api.get('/categories');
  const categories = categoriesRes.data || [];

  const filters = {
    search: '',
    category_id: '',
    availability: '',
    publication_year: '',
    sort_by: 'created_at',
    sort_dir: 'DESC',
    page: 1,
    limit: 10,
  };

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div>
        <h4 class="fw-bold mb-0">Book Catalog</h4>
        <div class="text-muted small">Search, filter, manage, import, and export library books</div>
      </div>
      <div class="d-flex flex-wrap gap-2">
        ${canManage ? `
          <a href="#/books/add" class="btn btn-primary btn-sm"><i class="fa-solid fa-plus me-1"></i>Add Book</a>
          <button class="btn btn-outline-primary btn-sm" id="import-books-btn"><i class="fa-solid fa-file-import me-1"></i>Bulk Import</button>
        ` : ''}
        <div class="btn-group btn-group-sm">
          <button class="btn btn-outline-secondary export-books-btn" data-fmt="csv"><i class="fa-solid fa-file-csv me-1"></i>CSV</button>
          <button class="btn btn-outline-secondary export-books-btn" data-fmt="xlsx"><i class="fa-solid fa-file-excel me-1"></i>Excel</button>
          <button class="btn btn-outline-secondary export-books-btn" data-fmt="pdf"><i class="fa-solid fa-file-pdf me-1"></i>PDF</button>
        </div>
      </div>
    </div>

    <div class="card mb-3">
      <div class="card-body">
        <div class="row g-2 align-items-end">
          <div class="col-md-4 position-relative">
            <label class="form-label small fw-semibold">Search (Title, ISBN, Author, ID)</label>
            <input type="text" class="form-control form-control-sm" id="books-search" placeholder="Type to search..." autocomplete="off" />
            <div class="list-group position-absolute w-100 shadow-sm d-none" id="books-suggestions" style="z-index: 100;"></div>
          </div>
          <div class="col-md-2">
            <label class="form-label small fw-semibold">Category</label>
            <select class="form-select form-select-sm" id="books-category">
              <option value="">All Categories</option>
              ${categories.map((c) => `<option value="${c.id}">${ui.esc(c.parent_name ? `${c.parent_name} > ${c.name}` : c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-2">
            <label class="form-label small fw-semibold">Availability</label>
            <select class="form-select form-select-sm" id="books-availability">
              <option value="">All</option>
              <option value="available">Available Only</option>
              <option value="unavailable">Borrowed Out</option>
            </select>
          </div>
          <div class="col-md-2">
            <label class="form-label small fw-semibold">Sort By</label>
            <select class="form-select form-select-sm" id="books-sort">
              <option value="created_at:DESC">Newest First</option>
              <option value="title:ASC">Title (A-Z)</option>
              <option value="author:ASC">Author (A-Z)</option>
              <option value="year:DESC">Year (Newest)</option>
              <option value="available:DESC">Most Available</option>
            </select>
          </div>
          <div class="col-md-2 d-flex gap-1">
            <button class="btn btn-primary btn-sm flex-grow-1" id="books-apply-btn"><i class="fa-solid fa-filter me-1"></i>Filter</button>
            <button class="btn btn-outline-secondary btn-sm" id="books-clear-btn" title="Clear"><i class="fa-solid fa-xmark"></i></button>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th>Cover</th>
              <th>Book Details</th>
              <th>Category</th>
              <th>Location</th>
              <th>Copies</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody id="books-tbody"></tbody>
        </table>
      </div>
      <div class="card-footer d-flex justify-content-between align-items-center bg-white" id="books-footer"></div>
    </div>
  `;

  async function loadBooks() {
    const qs = new URLSearchParams(filters).toString();
    const res = await api.get(`/books?${qs}`);
    const tbody = document.getElementById('books-tbody');

    if (!res.data.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">No books match your search criteria.</td></tr>';
    } else {
      tbody.innerHTML = res.data
        .map(
          (b) => `
          <tr>
            <td>
              ${
                b.cover_image
                  ? `<img src="${ui.esc(b.cover_image)}" class="book-cover-thumb" alt="Cover" />`
                  : `<div class="book-cover-thumb d-flex align-items-center justify-content-center text-primary"><i class="fa-solid fa-book"></i></div>`
              }
            </td>
            <td>
              <a href="#/books/${b.id}" class="fw-bold text-decoration-none">${ui.esc(b.title)}</a>
              <div class="small text-muted">${ui.esc(b.author_name)} • ${ui.esc(b.publisher_name || 'N/A')} (${b.publication_year || '-'})</div>
              <div class="small"><span class="badge bg-light text-dark border">${ui.esc(b.book_code)}</span> <span class="text-muted">ISBN: ${ui.esc(b.isbn)}</span></div>
            </td>
            <td>
              <div>${ui.esc(b.category_name)}</div>
              ${b.subcategory_name ? `<div class="small text-muted">${ui.esc(b.subcategory_name)}</div>` : ''}
            </td>
            <td class="small">
              <div>${ui.esc(b.shelf_location || b.shelf_code || '-')}</div>
              <div class="text-muted">Rack: ${ui.esc(b.rack_number || '-')}</div>
            </td>
            <td>
              <span class="badge ${b.available_copies > 0 ? 'bg-success' : 'bg-danger'}">${b.available_copies} avail</span>
              <div class="small text-muted mt-1">Total: ${b.total_copies} | Borrowed: ${b.borrowed_copies}</div>
            </td>
            <td class="text-end text-nowrap">
              <a href="#/books/${b.id}" class="btn btn-sm btn-outline-primary" title="View Details"><i class="fa-solid fa-eye"></i></a>
              ${
                canReserve
                  ? `<button class="btn btn-sm btn-outline-info reserve-book-btn" data-id="${b.id}" title="Reserve"><i class="fa-solid fa-bookmark"></i></button>`
                  : ''
              }
              ${
                canManage
                  ? `<a href="#/books/add?id=${b.id}" class="btn btn-sm btn-outline-secondary" title="Edit"><i class="fa-solid fa-pen"></i></a>`
                  : ''
              }
              ${
                canDelete
                  ? `<button class="btn btn-sm btn-outline-danger delete-book-btn" data-id="${b.id}" data-title="${ui.esc(b.title)}" title="Delete"><i class="fa-solid fa-trash"></i></button>`
                  : ''
              }
            </td>
          </tr>`
        )
        .join('');
    }

    const footer = document.getElementById('books-footer');
    footer.innerHTML = `
      <div class="small text-muted">Showing ${res.data.length} of ${res.meta.total} books</div>
      ${ui.renderPagination(res.meta)}
    `;
    ui.bindPagination(footer, (page) => {
      filters.page = page;
      loadBooks();
    });

    tbody.querySelectorAll('.delete-book-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await ui.confirmAction('Delete Book', `Delete "${btn.dataset.title}" from the catalog?`);
        if (!ok) return;
        try {
          await api.delete(`/books/${btn.dataset.id}`);
          ui.showToast('Book deleted successfully.');
          loadBooks();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });

    tbody.querySelectorAll('.reserve-book-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          let payload = { book_id: Number(btn.dataset.id) };
          if (auth.hasRole('super_admin', 'librarian')) {
            const memId = window.prompt('Enter Member ID to reserve for (numeric Member ID):');
            if (!memId) return;
            payload.member_id = Number(memId);
          }
          const resp = await api.post('/reservations', payload);
          ui.showToast(resp.message);
          loadBooks();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }

  // Search suggestions
  const searchInput = document.getElementById('books-search');
  const suggBox = document.getElementById('books-suggestions');
  let suggTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(suggTimer);
    const q = searchInput.value.trim();
    if (q.length < 2) {
      suggBox.classList.add('d-none');
      return;
    }
    suggTimer = setTimeout(async () => {
      try {
        const resp = await api.get(`/books/suggestions?q=${encodeURIComponent(q)}`);
        if (!resp.data.length) {
          suggBox.classList.add('d-none');
          return;
        }
        suggBox.innerHTML = resp.data
          .map(
            (s) => `<button type="button" class="list-group-item list-group-item-action small sugg-item" data-title="${ui.esc(s.title)}">
              <strong>${ui.esc(s.title)}</strong> <span class="text-muted">by ${ui.esc(s.author_name)}</span>
            </button>`
          )
          .join('');
        suggBox.classList.remove('d-none');
        suggBox.querySelectorAll('.sugg-item').forEach((item) => {
          item.addEventListener('click', () => {
            searchInput.value = item.dataset.title;
            suggBox.classList.add('d-none');
            filters.search = searchInput.value;
            filters.page = 1;
            loadBooks();
          });
        });
      } catch (_err) {
        suggBox.classList.add('d-none');
      }
    }, 220);
  });

  document.getElementById('books-apply-btn').addEventListener('click', () => {
    suggBox.classList.add('d-none');
    filters.search = searchInput.value.trim();
    filters.category_id = document.getElementById('books-category').value;
    filters.availability = document.getElementById('books-availability').value;
    const [sb, sd] = document.getElementById('books-sort').value.split(':');
    filters.sort_by = sb;
    filters.sort_dir = sd;
    filters.page = 1;
    loadBooks();
  });

  document.getElementById('books-clear-btn').addEventListener('click', () => {
    searchInput.value = '';
    document.getElementById('books-category').value = '';
    document.getElementById('books-availability').value = '';
    document.getElementById('books-sort').value = 'created_at:DESC';
    filters.search = '';
    filters.category_id = '';
    filters.availability = '';
    filters.sort_by = 'created_at';
    filters.sort_dir = 'DESC';
    filters.page = 1;
    loadBooks();
  });

  document.querySelectorAll('.export-books-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const fmt = btn.dataset.fmt;
        const qs = new URLSearchParams({ ...filters, format: fmt }).toString();
        await api.download(`/books/export?${qs}`, `books-catalog.${fmt}`);
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  });

  const importBtn = document.getElementById('import-books-btn');
  if (importBtn) {
    importBtn.addEventListener('click', () => {
      const modalEl = ui.openModal({
        title: 'Bulk Import Books (CSV / Excel)',
        size: 'md',
        bodyHtml: `
          <p class="small text-muted">Upload a <code>.csv</code> or <code>.xlsx</code> file with columns:
          <code>title, author, category, publisher, isbn, publication_year, edition, language, total_copies, rack_number, shelf_location, replacement_cost</code>.</p>
          <form id="bulk-import-form">
            <input type="file" class="form-control" id="import-file-input" accept=".csv,.xlsx" required />
          </form>
        `,
        footerHtml: `
          <button class="btn btn-light" data-bs-dismiss="modal">Cancel</button>
          <button class="btn btn-primary" id="run-import-btn">Upload & Import</button>
        `,
      });
      modalEl.querySelector('#run-import-btn').addEventListener('click', async () => {
        const fileInput = modalEl.querySelector('#import-file-input');
        if (!fileInput.files.length) return ui.showToast('Please select a file.', 'warning');
        const fd = new FormData();
        fd.append('file', fileInput.files[0]);
        try {
          const resp = await api.upload('POST', '/books/import', fd);
          ui.closeModal();
          ui.showToast(`Imported ${resp.data.imported} books (${resp.data.skipped} skipped).`);
          loadBooks();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }

  await loadBooks();
};
