window.ALMS.pages.fines = async function (container) {
  const { api, ui, auth } = window.ALMS;
  const canManage = auth.hasPermission('fines.manage');
  const canAdjust = auth.hasPermission('fines.adjust');
  const canPay = auth.hasPermission('payments.record');
  const filters = { search: '', status: '', page: 1, limit: 15 };

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">Fine Management</h4><div class="text-muted small">Track overdue, damaged, lost, and manual fines</div></div>
      ${canManage ? '<button class="btn btn-primary btn-sm" id="add-fine-btn"><i class="fa-solid fa-plus me-1"></i>Assess Fine</button>' : ''}
    </div>

    <div class="card mb-3"><div class="card-body">
      <div class="row g-2">
        <div class="col-md-5"><input type="text" class="form-control form-control-sm" id="fine-search" placeholder="Search fine ID, member, reason..." /></div>
        <div class="col-md-3">
          <select class="form-select form-select-sm" id="fine-status">
            <option value="">All Statuses</option>
            <option value="unpaid_only">Outstanding Balance</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
            <option value="adjusted">Adjusted</option>
            <option value="waived">Waived</option>
          </select>
        </div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" id="fine-filter-btn">Filter</button></div>
      </div>
    </div></div>

    <div class="card">
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead class="table-light"><tr><th>Fine ID</th><th>Member</th><th>Type & Reason</th><th>Amount</th><th>Paid</th><th>Adjusted</th><th>Balance</th><th>Status</th><th class="text-end">Actions</th></tr></thead>
        <tbody id="fines-tbody"></tbody>
      </table></div>
      <div class="card-footer d-flex justify-content-between align-items-center bg-white" id="fines-footer"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams(filters).toString();
    const res = await api.get(`/fines?${qs}`);
    const tbody = document.getElementById('fines-tbody');
    tbody.innerHTML = res.data.length
      ? res.data
          .map(
            (f) => `
          <tr>
            <td class="fw-semibold">${ui.esc(f.fine_code)}</td>
            <td>${ui.esc(f.member_name)}<div class="small text-muted">${ui.esc(f.membership_number)}</div></td>
            <td class="small"><span class="badge bg-light text-dark border text-capitalize">${ui.esc(f.fine_type)}</span><div>${ui.esc(f.reason)}</div></td>
            <td>${ui.formatMoney(f.amount)}</td>
            <td class="text-success">${ui.formatMoney(f.paid_amount)}</td>
            <td class="text-info">${ui.formatMoney(f.adjusted_amount)}</td>
            <td class="fw-bold ${Number(f.balance) > 0 ? 'text-danger' : ''}">${ui.formatMoney(f.balance)}</td>
            <td>${ui.statusBadge(f.status)}</td>
            <td class="text-end text-nowrap">
              ${canPay && Number(f.balance) > 0 ? `<button class="btn btn-sm btn-success pay-fine-btn" data-id="${f.id}" data-code="${ui.esc(f.fine_code)}" data-bal="${f.balance}">Pay</button>` : ''}
              ${canAdjust && Number(f.balance) > 0 ? `<button class="btn btn-sm btn-outline-primary adj-fine-btn" data-id="${f.id}" data-code="${ui.esc(f.fine_code)}" data-bal="${f.balance}">Adjust</button>` : ''}
            </td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="9" class="text-center text-muted py-4">No fines found</td></tr>';

    const footer = document.getElementById('fines-footer');
    footer.innerHTML = `<div class="small text-muted">Total: ${res.meta.total}</div>${ui.renderPagination(res.meta)}`;
    ui.bindPagination(footer, (page) => {
      filters.page = page;
      load();
    });

    tbody.querySelectorAll('.pay-fine-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modalEl = ui.openModal({
          title: `Record Payment for ${btn.dataset.code}`,
          size: 'md',
          bodyHtml: `
            <form id="pay-form" class="row g-3">
              <div class="col-md-6"><label class="form-label fw-semibold">Amount *</label><input type="number" step="0.01" class="form-control" name="amount" value="${btn.dataset.bal}" max="${btn.dataset.bal}" min="0.01" required /></div>
              <div class="col-md-6">
                <label class="form-label fw-semibold">Payment Method *</label>
                <select class="form-select" name="payment_method" required>
                  <option value="cash">Cash</option>
                  <option value="bank_payment">Bank Payment</option>
                  <option value="mobile_money">Mobile Money</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div class="col-12"><label class="form-label fw-semibold">Payment Reference</label><input type="text" class="form-control" name="payment_reference" placeholder="Receipt / Tx reference..." /></div>
              <div class="col-12"><label class="form-label fw-semibold">Notes</label><input type="text" class="form-control" name="notes" /></div>
            </form>
          `,
          footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-success" id="save-pay-btn">Record Payment</button>`,
        });
        modalEl.querySelector('#save-pay-btn').addEventListener('click', async () => {
          const payload = Object.fromEntries(new FormData(modalEl.querySelector('#pay-form')).entries());
          payload.fine_id = Number(btn.dataset.id);
          try {
            const resp = await api.post('/payments', payload);
            ui.closeModal();
            ui.showToast(resp.message);
            load();
          } catch (err) {
            ui.showToast(err.message, 'error');
          }
        });
      });
    });

    tbody.querySelectorAll('.adj-fine-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modalEl = ui.openModal({
          title: `Adjust / Waive Fine ${btn.dataset.code}`,
          size: 'md',
          bodyHtml: `
            <form id="adj-form" class="row g-3">
              <div class="col-12"><label class="form-label fw-semibold">Waive / Adjustment Amount *</label><input type="number" step="0.01" class="form-control" name="adjusted_amount" value="${btn.dataset.bal}" min="0" required /></div>
              <div class="col-12"><label class="form-label fw-semibold">Reason *</label><input type="text" class="form-control" name="reason" required placeholder="Authorized waiver or correction" /></div>
            </form>
          `,
          footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-adj-btn">Apply Adjustment</button>`,
        });
        modalEl.querySelector('#save-adj-btn').addEventListener('click', async () => {
          const payload = Object.fromEntries(new FormData(modalEl.querySelector('#adj-form')).entries());
          try {
            await api.patch(`/fines/${btn.dataset.id}/adjust`, payload);
            ui.closeModal();
            ui.showToast('Fine adjusted.');
            load();
          } catch (err) {
            ui.showToast(err.message, 'error');
          }
        });
      });
    });
  }

  const addFineBtn = document.getElementById('add-fine-btn');
  if (addFineBtn) {
    addFineBtn.addEventListener('click', async () => {
      const membersRes = await api.get('/members?limit=100');
      const modalEl = ui.openModal({
        title: 'Assess Manual Fine',
        size: 'md',
        bodyHtml: `
          <form id="new-fine-form" class="row g-3">
            <div class="col-12">
              <label class="form-label fw-semibold">Member *</label>
              <select class="form-select" name="member_id" required>
                <option value="">Select Member</option>
                ${membersRes.data.map((m) => `<option value="${m.id}">${ui.esc(m.full_name)} (${ui.esc(m.membership_number)})</option>`).join('')}
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label fw-semibold">Type</label>
              <select class="form-select" name="fine_type">
                <option value="manual">Manual Charge</option>
                <option value="overdue">Overdue</option>
                <option value="damaged">Damaged Book</option>
                <option value="lost">Lost Book</option>
              </select>
            </div>
            <div class="col-md-6"><label class="form-label fw-semibold">Amount *</label><input type="number" step="0.01" class="form-control" name="amount" min="0.01" required /></div>
            <div class="col-12"><label class="form-label fw-semibold">Reason *</label><input type="text" class="form-control" name="reason" required /></div>
          </form>
        `,
        footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-new-fine-btn">Assess Fine</button>`,
      });
      modalEl.querySelector('#save-new-fine-btn').addEventListener('click', async () => {
        const payload = Object.fromEntries(new FormData(modalEl.querySelector('#new-fine-form')).entries());
        try {
          await api.post('/fines', payload);
          ui.closeModal();
          ui.showToast('Fine assessed.');
          load();
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }

  document.getElementById('fine-filter-btn').addEventListener('click', () => {
    filters.search = document.getElementById('fine-search').value.trim();
    filters.status = document.getElementById('fine-status').value;
    filters.page = 1;
    load();
  });

  await load();
};
