window.ALMS.pages.returnBooks = async function (container) {
  const { api, ui } = window.ALMS;

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div>
        <h4 class="fw-bold mb-0">Book Return Desk</h4>
        <div class="text-muted small">Scan barcode or select an active loan to calculate overdue days, fines, and update stock</div>
      </div>
      <a href="#/borrowings" class="btn btn-outline-secondary btn-sm">All Transactions</a>
    </div>

    <div class="card mb-3">
      <div class="card-body">
        <div class="row g-2 align-items-end">
          <div class="col-md-5">
            <label class="form-label small fw-semibold">Quick Barcode / Copy Scan</label>
            <div class="input-group input-group-sm">
              <span class="input-group-text"><i class="fa-solid fa-barcode"></i></span>
              <input type="text" class="form-control" id="return-barcode-input" placeholder="Scan copy barcode & press Enter..." />
              <select class="form-select" id="return-quick-cond" style="max-width: 130px;">
                <option value="good">Good</option>
                <option value="fair">Fair</option>
                <option value="damaged">Damaged</option>
                <option value="lost">Lost</option>
              </select>
              <button class="btn btn-success" id="quick-return-btn">Return</button>
            </div>
          </div>
          <div class="col-md-5">
            <label class="form-label small fw-semibold">Filter Active Loans</label>
            <input type="text" class="form-control form-control-sm" id="return-filter-input" placeholder="Search by member, transaction, book, barcode..." />
          </div>
          <div class="col-md-2">
            <button class="btn btn-primary btn-sm w-100" id="return-filter-btn"><i class="fa-solid fa-search me-1"></i>Find</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">Active Borrowed Items</div>
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead class="table-light">
            <tr><th>Transaction</th><th>Member</th><th>Book & Copy</th><th>Due Date</th><th>Overdue</th><th class="text-end">Process Return</th></tr>
          </thead>
          <tbody id="active-loans-tbody"></tbody>
        </table>
      </div>
    </div>
  `;

  function showReturnReceipt(r) {
    const html = `
      <div class="border p-4 rounded">
        <h5 class="fw-bold mb-1">BOOK RETURN RECEIPT</h5>
        <div class="small text-muted mb-3">Return Code: <strong>${ui.esc(r.returnCode)}</strong> | Borrowing: ${ui.esc(r.transactionCode)}</div>
        <div class="row g-2 small">
          <div class="col-6"><strong>Member:</strong> ${ui.esc(r.memberName)} (${ui.esc(r.membershipNumber)})</div>
          <div class="col-6"><strong>Return Date:</strong> ${ui.formatDateTime(r.returnDate)}</div>
          <div class="col-6"><strong>Book:</strong> ${ui.esc(r.bookTitle)}</div>
          <div class="col-6"><strong>Copy / Barcode:</strong> ${ui.esc(r.copyNumber)} (${ui.esc(r.barcode)})</div>
          <div class="col-4"><strong>Condition:</strong> ${ui.esc(r.bookCondition)}</div>
          <div class="col-4"><strong>Overdue Days:</strong> ${r.overdueDays}</div>
          <div class="col-4"><strong>Fine Assessed:</strong> ${ui.formatMoney(r.fineAmount)}</div>
        </div>
        ${r.promotedReservation ? `<div class="alert alert-info small mt-3 mb-0">Next reservation promoted: <strong>${ui.esc(r.promotedReservation)}</strong></div>` : ''}
      </div>
    `;
    ui.openModal({
      title: `Return Processed (${r.returnCode})`,
      bodyHtml: html,
      footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Close</button><button class="btn btn-primary" id="print-ret-btn"><i class="fa-solid fa-print me-1"></i>Print Receipt</button>`,
    });
    document.getElementById('print-ret-btn').addEventListener('click', () => ui.printHtml(html));
  }

  async function loadActive() {
    const q = document.getElementById('return-filter-input').value.trim();
    const res = await api.get(`/borrowings/active-items?search=${encodeURIComponent(q)}`);
    const items = res.data || [];
    const tbody = document.getElementById('active-loans-tbody');
    tbody.innerHTML = items.length
      ? items
          .map(
            (it) => `
          <tr>
            <td class="fw-semibold">${ui.esc(it.transaction_code)}</td>
            <td>${ui.esc(it.member_name)}<div class="small text-muted">${ui.esc(it.membership_number)}</div></td>
            <td><div class="fw-semibold">${ui.esc(it.title)}</div><div class="small text-muted">${ui.esc(it.copy_number)} • ${ui.esc(it.barcode)}</div></td>
            <td>${ui.formatDate(it.due_date)}</td>
            <td>${it.overdue_days > 0 ? `<span class="badge bg-danger">${it.overdue_days}d overdue</span>` : '<span class="badge bg-success">On time</span>'}</td>
            <td class="text-end">
              <button class="btn btn-sm btn-success open-return-btn" data-item-id="${it.borrowing_item_id}" data-title="${ui.esc(it.title)}">
                <i class="fa-solid fa-rotate-left me-1"></i>Return
              </button>
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="6" class="text-center text-muted py-4">No active borrowed items found.</td></tr>';

    tbody.querySelectorAll('.open-return-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modalEl = ui.openModal({
          title: `Return: ${btn.dataset.title}`,
          size: 'md',
          bodyHtml: `
            <div class="mb-3">
              <label class="form-label fw-semibold">Book Condition on Return</label>
              <select class="form-select" id="modal-ret-cond">
                <option value="good">Good</option>
                <option value="new">New / Like New</option>
                <option value="fair">Fair</option>
                <option value="poor">Poor</option>
                <option value="damaged">Damaged (Assess Damage Fine)</option>
                <option value="lost">Lost (Assess Replacement Fine)</option>
              </select>
            </div>
            <div class="mb-2">
              <label class="form-label fw-semibold">Return Notes</label>
              <textarea class="form-control" id="modal-ret-notes" rows="2"></textarea>
            </div>
          `,
          footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-success" id="modal-ret-submit">Confirm Return</button>`,
        });
        modalEl.querySelector('#modal-ret-submit').addEventListener('click', async () => {
          try {
            const resp = await api.post('/returns', {
              borrowing_item_id: Number(btn.dataset.itemId),
              book_condition: modalEl.querySelector('#modal-ret-cond').value,
              notes: modalEl.querySelector('#modal-ret-notes').value.trim(),
            });
            ui.closeModal();
            showReturnReceipt(resp.data);
            loadActive();
          } catch (err) {
            ui.showToast(err.message, 'error');
          }
        });
      });
    });
  }

  async function quickReturn() {
    const barcode = document.getElementById('return-barcode-input').value.trim();
    if (!barcode) return;
    try {
      const resp = await api.post('/returns', {
        barcode,
        book_condition: document.getElementById('return-quick-cond').value,
      });
      document.getElementById('return-barcode-input').value = '';
      showReturnReceipt(resp.data);
      loadActive();
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  }

  document.getElementById('quick-return-btn').addEventListener('click', quickReturn);
  document.getElementById('return-barcode-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      quickReturn();
    }
  });
  document.getElementById('return-filter-btn').addEventListener('click', loadActive);

  await loadActive();
};
