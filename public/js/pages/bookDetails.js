window.ALMS.pages.bookDetails = async function (container, params = {}) {
  const { api, ui, auth } = window.ALMS;
  const bookId = params.id;
  const res = await api.get(`/books/${bookId}`);
  const b = res.data;
  const canManage = auth.hasPermission('books.manage');
  const canReserve = auth.hasPermission('reservations.create');

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2 no-print">
      <div class="d-flex align-items-center gap-2">
        <a href="#/books" class="btn btn-outline-secondary btn-sm"><i class="fa-solid fa-arrow-left me-1"></i>Catalog</a>
        <h4 class="fw-bold mb-0">${ui.esc(b.title)}</h4>
      </div>
      <div class="d-flex gap-2">
        ${canReserve ? `<button class="btn btn-primary btn-sm" id="detail-reserve-btn"><i class="fa-solid fa-bookmark me-1"></i>Reserve Book</button>` : ''}
        ${canManage ? `
          <a href="#/books/add?id=${b.id}" class="btn btn-outline-primary btn-sm"><i class="fa-solid fa-pen me-1"></i>Edit</a>
          <button class="btn btn-outline-success btn-sm" id="add-copy-btn"><i class="fa-solid fa-plus me-1"></i>Add Copy</button>
        ` : ''}
        <button class="btn btn-outline-secondary btn-sm" id="print-book-btn"><i class="fa-solid fa-print me-1"></i>Print</button>
      </div>
    </div>

    <div class="row g-3 mb-4">
      <div class="col-md-3 text-center">
        <div class="card p-3">
          ${
            b.cover_image
              ? `<img src="${ui.esc(b.cover_image)}" class="book-cover-lg mx-auto" alt="Book Cover" />`
              : `<div class="book-cover-lg mx-auto d-flex flex-column align-items-center justify-content-center text-primary">
                   <i class="fa-solid fa-book fa-3x mb-2"></i>
                   <span class="small fw-semibold">${ui.esc(b.book_code)}</span>
                 </div>`
          }
          <div class="mt-3">
            <span class="badge ${b.available_copies > 0 ? 'bg-success' : 'bg-danger'} fs-6">
              ${b.available_copies} of ${b.total_copies} Available
            </span>
          </div>
        </div>
      </div>

      <div class="col-md-9">
        <div class="card h-100">
          <div class="card-header">Bibliographic Details</div>
          <div class="card-body">
            <div class="row g-3 small">
              <div class="col-sm-4"><div class="text-muted">Book ID</div><div class="fw-semibold">${ui.esc(b.book_code)}</div></div>
              <div class="col-sm-4"><div class="text-muted">ISBN</div><div class="fw-semibold">${ui.esc(b.isbn)}</div></div>
              <div class="col-sm-4"><div class="text-muted">Author</div><div class="fw-semibold">${ui.esc(b.author_name)}</div></div>
              <div class="col-sm-4"><div class="text-muted">Publisher</div><div class="fw-semibold">${ui.esc(b.publisher_name || '-')}</div></div>
              <div class="col-sm-4"><div class="text-muted">Year / Edition</div><div class="fw-semibold">${ui.esc(b.publication_year || '-')} / ${ui.esc(b.edition || '-')}</div></div>
              <div class="col-sm-4"><div class="text-muted">Language</div><div class="fw-semibold">${ui.esc(b.language)}</div></div>
              <div class="col-sm-4"><div class="text-muted">Category</div><div class="fw-semibold">${ui.esc(b.category_name)} ${b.subcategory_name ? `(${ui.esc(b.subcategory_name)})` : ''}</div></div>
              <div class="col-sm-4"><div class="text-muted">Shelf & Rack</div><div class="fw-semibold">${ui.esc(b.shelf_location || b.shelf_code || '-')} / ${ui.esc(b.rack_number || '-')}</div></div>
              <div class="col-sm-4"><div class="text-muted">Replacement Cost</div><div class="fw-semibold">${ui.formatMoney(b.replacement_cost)}</div></div>
              <div class="col-12"><div class="text-muted">Description</div><div>${ui.esc(b.description || 'No description provided.')}</div></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">Physical Copies & Barcodes (${b.copies.length})</div>
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr><th>Copy #</th><th>Barcode</th><th>Rack</th><th>Condition</th><th>Status</th><th>Acquired</th></tr>
          </thead>
          <tbody>
            ${b.copies
              .map(
                (c) => `
              <tr>
                <td class="fw-semibold">${ui.esc(c.copy_number)}</td>
                <td><svg class="copy-barcode-svg" data-barcode="${ui.esc(c.barcode)}"></svg></td>
                <td>${ui.esc(c.rack_number || '-')}</td>
                <td class="text-capitalize">${ui.esc(c.book_condition)}</td>
                <td>${ui.statusBadge(c.status)}</td>
                <td>${ui.formatDate(c.acquisition_date)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll('.copy-barcode-svg').forEach((svg) => {
    ui.renderBarcode(svg, svg.dataset.barcode);
  });

  document.getElementById('print-book-btn').addEventListener('click', () => window.print());

  const reserveBtn = document.getElementById('detail-reserve-btn');
  if (reserveBtn) {
    reserveBtn.addEventListener('click', async () => {
      try {
        const payload = { book_id: b.id };
        if (auth.hasRole('super_admin', 'librarian')) {
          const memId = window.prompt('Enter Member ID for reservation:');
          if (!memId) return;
          payload.member_id = Number(memId);
        }
        const resp = await api.post('/reservations', payload);
        ui.showToast(resp.message);
        window.ALMS.pages.bookDetails(container, params);
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  }

  const addCopyBtn = document.getElementById('add-copy-btn');
  if (addCopyBtn) {
    addCopyBtn.addEventListener('click', async () => {
      try {
        const resp = await api.post(`/books/${b.id}/copies`, {});
        ui.showToast(`Added copy ${resp.data.copy_number}`);
        window.ALMS.pages.bookDetails(container, params);
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  }
};
