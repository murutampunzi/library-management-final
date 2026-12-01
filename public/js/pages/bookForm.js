window.ALMS.pages.bookForm = async function (container, params = {}) {
  const { api, ui } = window.ALMS;
  const editId = params.id ? Number(params.id) : null;

  const [authorsRes, pubsRes, catsRes, shelvesRes, bookRes] = await Promise.all([
    api.get('/authors'),
    api.get('/publishers'),
    api.get('/categories'),
    api.get('/inventory/shelves'),
    editId ? api.get(`/books/${editId}`) : Promise.resolve({ data: null }),
  ]);

  const book = bookRes.data || {};
  const authors = authorsRes.data || [];
  const publishers = pubsRes.data || [];
  const categories = catsRes.data || [];
  const shelves = shelvesRes.data || [];

  const mainCats = categories.filter((c) => !c.parent_id);
  const subCats = categories.filter((c) => c.parent_id);

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h4 class="fw-bold mb-0">${editId ? 'Edit Book' : 'Register New Book'}</h4>
      <a href="#/books" class="btn btn-outline-secondary btn-sm"><i class="fa-solid fa-arrow-left me-1"></i>Back to Catalog</a>
    </div>

    <div class="card">
      <div class="card-body">
        <form id="book-form" class="row g-3">
          <div class="col-md-8">
            <label class="form-label fw-semibold">Book Title *</label>
            <input type="text" class="form-control" name="title" value="${ui.esc(book.title || '')}" required />
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">ISBN</label>
            <div class="input-group">
              <input type="text" class="form-control" name="isbn" id="book-isbn-input" value="${ui.esc(book.isbn || '')}" placeholder="Leave blank or generate" />
              <button class="btn btn-outline-secondary" type="button" id="gen-isbn-btn" title="Generate ISBN-13"><i class="fa-solid fa-wand-sparkles"></i></button>
            </div>
          </div>

          <div class="col-md-4">
            <label class="form-label fw-semibold">Author *</label>
            <select class="form-select" name="author_id" required>
              <option value="">Select Author</option>
              ${authors.map((a) => `<option value="${a.id}" ${Number(book.author_id) === a.id ? 'selected' : ''}>${ui.esc(a.name)}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">Publisher</label>
            <select class="form-select" name="publisher_id">
              <option value="">Select Publisher</option>
              ${publishers.map((p) => `<option value="${p.id}" ${Number(book.publisher_id) === p.id ? 'selected' : ''}>${ui.esc(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-2">
            <label class="form-label fw-semibold">Publication Year</label>
            <input type="number" class="form-control" name="publication_year" value="${ui.esc(book.publication_year || '')}" min="1000" max="2100" />
          </div>
          <div class="col-md-2">
            <label class="form-label fw-semibold">Edition</label>
            <input type="text" class="form-control" name="edition" value="${ui.esc(book.edition || '1st Edition')}" />
          </div>

          <div class="col-md-4">
            <label class="form-label fw-semibold">Category *</label>
            <select class="form-select" name="category_id" required>
              <option value="">Select Category</option>
              ${mainCats.map((c) => `<option value="${c.id}" ${Number(book.category_id) === c.id ? 'selected' : ''}>${ui.esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">Subcategory</label>
            <select class="form-select" name="subcategory_id">
              <option value="">None</option>
              ${subCats.map((c) => `<option value="${c.id}" ${Number(book.subcategory_id) === c.id ? 'selected' : ''}>${ui.esc(c.parent_name)} &gt; ${ui.esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">Language</label>
            <input type="text" class="form-control" name="language" value="${ui.esc(book.language || 'English')}" />
          </div>

          <div class="col-md-3">
            <label class="form-label fw-semibold">Shelf</label>
            <select class="form-select" name="shelf_id">
              <option value="">Select Shelf</option>
              ${shelves.map((s) => `<option value="${s.id}" ${Number(book.shelf_id) === s.id ? 'selected' : ''}>${ui.esc(s.shelf_code)} (${ui.esc(s.location_name)})</option>`).join('')}
            </select>
          </div>
          <div class="col-md-3">
            <label class="form-label fw-semibold">Shelf Location</label>
            <input type="text" class="form-control" name="shelf_location" value="${ui.esc(book.shelf_location || '')}" placeholder="Floor 1 - Wing A" />
          </div>
          <div class="col-md-2">
            <label class="form-label fw-semibold">Rack Number</label>
            <input type="text" class="form-control" name="rack_number" value="${ui.esc(book.rack_number || 'R-A1')}" />
          </div>
          ${!editId ? `
          <div class="col-md-2">
            <label class="form-label fw-semibold">Total Copies *</label>
            <input type="number" class="form-control" name="total_copies" value="1" min="1" max="500" required />
          </div>` : ''}
          <div class="col-md-2">
            <label class="form-label fw-semibold">Replacement Cost</label>
            <input type="number" step="0.01" class="form-control" name="replacement_cost" value="${ui.esc(book.replacement_cost ?? 25)}" min="0" />
          </div>

          <div class="col-md-4">
            <label class="form-label fw-semibold">Book Condition</label>
            <select class="form-select" name="book_condition">
              ${['new', 'good', 'fair', 'poor', 'damaged']
                .map((cond) => `<option value="${cond}" ${(book.book_condition || 'good') === cond ? 'selected' : ''}>${cond}</option>`)
                .join('')}
            </select>
          </div>
          <div class="col-md-8">
            <label class="form-label fw-semibold">Cover Image</label>
            <input type="file" class="form-control" name="cover_image" accept="image/*" />
          </div>

          <div class="col-12">
            <label class="form-label fw-semibold">Description</label>
            <textarea class="form-control" name="description" rows="3">${ui.esc(book.description || '')}</textarea>
          </div>

          <div class="col-12 d-flex justify-content-end gap-2">
            <a href="#/books" class="btn btn-light">Cancel</a>
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save me-1"></i>${editId ? 'Save Changes' : 'Register Book'}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById('gen-isbn-btn').addEventListener('click', async () => {
    try {
      const resp = await api.get('/books/generate-isbn');
      document.getElementById('book-isbn-input').value = resp.data.isbn;
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });

  document.getElementById('book-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const resp = editId
        ? await api.upload('PUT', `/books/${editId}`, fd)
        : await api.upload('POST', '/books', fd);
      ui.showToast(resp.message);
      window.location.hash = `#/books/${resp.data.id}`;
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });
};
