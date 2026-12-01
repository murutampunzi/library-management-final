window.ALMS.pages.borrowBooks = async function (container) {
  const { api, ui, state } = window.ALMS;
  const settingsRes = await api.get('/settings').catch(() => ({ data: state.settings || {} }));
  const settings = settingsRes.data || {};
  const defaultDays = settings.borrowing_duration_days || 14;
  const defaultDue = new Date(Date.now() + defaultDays * 86400000).toISOString().slice(0, 10);

  let selectedMember = null;
  let selectedCopies = [];

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div>
        <h4 class="fw-bold mb-0">Issue / Borrow Books</h4>
        <div class="text-muted small">Verify member eligibility, scan or select book copies, and generate borrowing receipts</div>
      </div>
      <a href="#/borrowings" class="btn btn-outline-secondary btn-sm"><i class="fa-solid fa-clock-rotate-left me-1"></i>Borrowing History</a>
    </div>

    <div class="row g-3">
      <div class="col-lg-5">
        <div class="card mb-3">
          <div class="card-header">1. Select Member</div>
          <div class="card-body">
            <div class="input-group input-group-sm mb-2">
              <input type="text" class="form-control" id="borrow-mem-search" placeholder="Search member by name, ID, email..." />
              <button class="btn btn-primary" id="borrow-mem-btn"><i class="fa-solid fa-search"></i></button>
            </div>
            <div id="borrow-mem-results" class="list-group mb-2"></div>
            <div id="borrow-mem-selected" class="d-none border rounded p-3 bg-light"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">3. Loan Terms & Issue</div>
          <div class="card-body">
            <div class="mb-2">
              <label class="form-label small fw-semibold">Due Date (Default: ${defaultDays} days)</label>
              <input type="date" class="form-control form-control-sm" id="borrow-due-date" value="${defaultDue}" />
            </div>
            <div class="mb-3">
              <label class="form-label small fw-semibold">Notes (optional)</label>
              <input type="text" class="form-control form-control-sm" id="borrow-notes" placeholder="Circulation notes..." />
            </div>
            <button class="btn btn-success w-100 fw-semibold" id="confirm-issue-btn" disabled>
              <i class="fa-solid fa-check-circle me-1"></i>Issue Selected Books
            </button>
          </div>
        </div>
      </div>

      <div class="col-lg-7">
        <div class="card mb-3">
          <div class="card-header">2. Scan Barcode or Search Available Book Copies</div>
          <div class="card-body">
            <div class="row g-2 mb-3">
              <div class="col-md-6">
                <div class="input-group input-group-sm">
                  <span class="input-group-text"><i class="fa-solid fa-barcode"></i></span>
                  <input type="text" class="form-control" id="barcode-scan-input" placeholder="Scan barcode or copy # and press Enter" />
                  <button class="btn btn-outline-primary" id="barcode-add-btn">Add</button>
                </div>
              </div>
              <div class="col-md-6">
                <div class="input-group input-group-sm">
                  <input type="text" class="form-control" id="borrow-copy-search" placeholder="Search by book title or ISBN..." />
                  <button class="btn btn-outline-secondary" id="borrow-copy-search-btn"><i class="fa-solid fa-search"></i></button>
                </div>
              </div>
            </div>
            <div id="borrow-copy-results" class="table-responsive" style="max-height: 240px; overflow-y: auto;"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Selected Copies to Issue</span>
            <span class="badge bg-primary" id="selected-copy-count">0</span>
          </div>
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Copy #</th><th>Barcode</th><th>Book Title</th><th></th></tr></thead>
              <tbody id="selected-copies-tbody">
                <tr><td colspan="4" class="text-center text-muted py-3">No copies selected yet</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  function updateSelectedUI() {
    document.getElementById('selected-copy-count').textContent = selectedCopies.length;
    const tbody = document.getElementById('selected-copies-tbody');
    tbody.innerHTML = selectedCopies.length
      ? selectedCopies
          .map(
            (c) => `
          <tr>
            <td class="fw-semibold">${ui.esc(c.copy_number)}</td>
            <td class="small">${ui.esc(c.barcode)}</td>
            <td>${ui.esc(c.book_title)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-danger rm-copy-btn" data-id="${c.id}"><i class="fa-solid fa-xmark"></i></button></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="4" class="text-center text-muted py-3">No copies selected yet</td></tr>';

    tbody.querySelectorAll('.rm-copy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCopies = selectedCopies.filter((x) => x.id !== Number(btn.dataset.id));
        updateSelectedUI();
      });
    });

    const eligible = selectedMember && selectedMember.account_status === 'active';
    document.getElementById('confirm-issue-btn').disabled = !(eligible && selectedCopies.length > 0);
  }

  async function searchMembers() {
    const q = document.getElementById('borrow-mem-search').value.trim();
    const res = await api.get(`/members?search=${encodeURIComponent(q)}&limit=5`);
    const list = document.getElementById('borrow-mem-results');
    list.innerHTML = res.data
      .map(
        (m) => `
      <button type="button" class="list-group-item list-group-item-action small pick-mem-btn" data-id="${m.id}">
        <div class="d-flex justify-content-between">
          <strong>${ui.esc(m.full_name)} (${ui.esc(m.membership_number)})</strong>
          ${ui.statusBadge(m.account_status)}
        </div>
        <div class="text-muted">Active loans: ${m.active_borrows} | Fines: ${ui.formatMoney(m.outstanding_fines)}</div>
      </button>`
      )
      .join('');
    list.querySelectorAll('.pick-mem-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMember = res.data.find((x) => x.id === Number(btn.dataset.id));
        list.innerHTML = '';
        const box = document.getElementById('borrow-mem-selected');
        box.classList.remove('d-none');
        box.innerHTML = `
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <div class="fw-bold">${ui.esc(selectedMember.full_name)}</div>
              <div class="small text-muted">${ui.esc(selectedMember.membership_number)} • ${selectedMember.membership_type}</div>
              <div class="small mt-1">Active Loans: <strong>${selectedMember.active_borrows}</strong> | Fines: <strong>${ui.formatMoney(selectedMember.outstanding_fines)}</strong></div>
            </div>
            ${ui.statusBadge(selectedMember.account_status)}
          </div>
          ${selectedMember.account_status !== 'active' ? '<div class="text-danger small mt-2 fw-semibold">Member is not active and cannot borrow books.</div>' : ''}
        `;
        updateSelectedUI();
      });
    });
  }

  async function searchCopies(queryOverride = null) {
    const q = queryOverride !== null ? queryOverride : document.getElementById('borrow-copy-search').value.trim();
    const res = await api.get(`/inventory/copies?search=${encodeURIComponent(q)}&limit=12`);
    const copies = res.data || [];
    const box = document.getElementById('borrow-copy-results');
    box.innerHTML = `
      <table class="table table-sm table-hover align-middle mb-0">
        <thead class="table-light"><tr><th>Copy</th><th>Book</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${copies.length ? copies.map((c) => `
            <tr>
              <td class="small"><strong>${ui.esc(c.copy_number)}</strong><div class="text-muted">${ui.esc(c.barcode)}</div></td>
              <td class="small">${ui.esc(c.book_title)}</td>
              <td>${ui.statusBadge(c.status)}</td>
              <td class="text-end">
                <button class="btn btn-sm btn-outline-primary add-copy-pick" data-id="${c.id}" ${!['available', 'reserved'].includes(c.status) ? 'disabled' : ''}>Add</button>
              </td>
            </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-2">No copies found</td></tr>'}
        </tbody>
      </table>
    `;
    box.querySelectorAll('.add-copy-pick').forEach((btn) => {
      btn.addEventListener('click', () => {
        const copy = copies.find((x) => x.id === Number(btn.dataset.id));
        if (copy && !selectedCopies.some((x) => x.id === copy.id)) {
          selectedCopies.push(copy);
          updateSelectedUI();
        }
      });
    });
  }

  async function addByBarcode() {
    const input = document.getElementById('barcode-scan-input');
    const code = input.value.trim();
    if (!code) return;
    try {
      const res = await api.get(`/inventory/copies?search=${encodeURIComponent(code)}&limit=5`);
      const match = (res.data || []).find((c) => c.barcode === code || c.copy_number === code) || res.data[0];
      if (!match) return ui.showToast(`No copy found for "${code}".`, 'warning');
      if (!['available', 'reserved'].includes(match.status)) {
        return ui.showToast(`Copy ${match.copy_number} is currently ${match.status}.`, 'error');
      }
      if (!selectedCopies.some((x) => x.id === match.id)) {
        selectedCopies.push(match);
        updateSelectedUI();
      }
      input.value = '';
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  }

  document.getElementById('borrow-mem-btn').addEventListener('click', searchMembers);
  document.getElementById('borrow-copy-search-btn').addEventListener('click', () => searchCopies());
  document.getElementById('barcode-add-btn').addEventListener('click', addByBarcode);
  document.getElementById('barcode-scan-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addByBarcode();
    }
  });

  document.getElementById('confirm-issue-btn').addEventListener('click', async () => {
    try {
      const resp = await api.post('/borrowings', {
        member_id: selectedMember.id,
        copy_ids: selectedCopies.map((c) => c.id),
        due_date: document.getElementById('borrow-due-date').value,
        notes: document.getElementById('borrow-notes').value.trim(),
      });
      ui.showToast(resp.message);
      const receipt = resp.data;
      const receiptHtml = `
        <div class="border p-4 rounded">
          <h5 class="fw-bold mb-1">BORROWING RECEIPT</h5>
          <div class="text-muted small mb-3">Transaction: <strong>${ui.esc(receipt.transactionCode)}</strong></div>
          <div class="row small mb-3">
            <div class="col-6"><strong>Member:</strong> ${ui.esc(receipt.memberName)} (${ui.esc(receipt.membershipNumber)})</div>
            <div class="col-6 text-end"><strong>Due Date:</strong> ${ui.formatDate(receipt.dueDate)}</div>
          </div>
          <table class="table table-sm table-bordered">
            <thead><tr><th>Copy #</th><th>Barcode</th><th>Book Title</th></tr></thead>
            <tbody>
              ${receipt.items.map((it) => `<tr><td>${ui.esc(it.copyNumber)}</td><td>${ui.esc(it.barcode)}</td><td>${ui.esc(it.title)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      `;
      ui.openModal({
        title: `Receipt: ${receipt.transactionCode}`,
        bodyHtml: receiptHtml,
        footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Close</button><button class="btn btn-primary" id="print-brw-receipt"><i class="fa-solid fa-print me-1"></i>Print Receipt</button>`,
      });
      document.getElementById('print-brw-receipt').addEventListener('click', () => ui.printHtml(receiptHtml));
      selectedCopies = [];
      updateSelectedUI();
      searchCopies('');
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });

  await searchCopies('');
};
