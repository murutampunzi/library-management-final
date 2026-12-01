window.ALMS.pages.payments = async function (container) {
  const { api, ui } = window.ALMS;
  const filters = { search: '', payment_method: '', page: 1, limit: 15 };

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">Payment History & Receipts</h4><div class="text-muted small">View recorded payments, references, staff receivers, and printable receipts</div></div>
    </div>

    <div class="card mb-3"><div class="card-body">
      <div class="row g-2">
        <div class="col-md-5"><input type="text" class="form-control form-control-sm" id="pay-search" placeholder="Search receipt #, payment code, member, reference..." /></div>
        <div class="col-md-3">
          <select class="form-select form-select-sm" id="pay-method">
            <option value="">All Methods</option>
            <option value="cash">Cash</option>
            <option value="bank_payment">Bank Payment</option>
            <option value="mobile_money">Mobile Money</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div class="col-md-2"><button class="btn btn-primary btn-sm w-100" id="pay-filter-btn">Filter</button></div>
      </div>
    </div></div>

    <div class="card">
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead class="table-light"><tr><th>Receipt #</th><th>Member</th><th>Fine ID</th><th>Amount</th><th>Method & Ref</th><th>Received By</th><th>Date</th><th class="text-end">Receipt</th></tr></thead>
        <tbody id="pay-tbody"></tbody>
      </table></div>
      <div class="card-footer d-flex justify-content-between align-items-center bg-white" id="pay-footer"></div>
    </div>
  `;

  async function load() {
    const qs = new URLSearchParams(filters).toString();
    const res = await api.get(`/payments?${qs}`);
    const rows = res.data || [];
    const tbody = document.getElementById('pay-tbody');
    tbody.innerHTML = rows.length
      ? rows
          .map(
            (p) => `
          <tr>
            <td class="fw-semibold">${ui.esc(p.receipt_number)}<div class="small text-muted">${ui.esc(p.payment_code)}</div></td>
            <td>${ui.esc(p.member_name)}<div class="small text-muted">${ui.esc(p.membership_number)}</div></td>
            <td>${ui.esc(p.fine_code)}</td>
            <td class="fw-bold text-success">${ui.formatMoney(p.amount)}</td>
            <td class="small text-capitalize">${ui.esc(p.payment_method.replace(/_/g, ' '))}<div class="text-muted">${ui.esc(p.payment_reference || '-')}</div></td>
            <td class="small">${ui.esc(p.received_by_name)}</td>
            <td class="small">${ui.formatDateTime(p.payment_date)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-primary print-pay-btn" data-id="${p.id}"><i class="fa-solid fa-print"></i></button></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="8" class="text-center text-muted py-4">No payments found</td></tr>';

    const footer = document.getElementById('pay-footer');
    footer.innerHTML = `<div class="small text-muted">Total: ${res.meta.total}</div>${ui.renderPagination(res.meta)}`;
    ui.bindPagination(footer, (page) => {
      filters.page = page;
      load();
    });

    tbody.querySelectorAll('.print-pay-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = rows.find((x) => x.id === Number(btn.dataset.id));
        if (!p) return;
        ui.printHtml(`
          <div class="border p-4 rounded">
            <h4 class="fw-bold mb-1">PAYMENT RECEIPT</h4>
            <div class="small text-muted mb-3">Receipt #: <strong>${ui.esc(p.receipt_number)}</strong> | Code: ${ui.esc(p.payment_code)}</div>
            <table class="table table-bordered small">
              <tr><th>Member</th><td>${ui.esc(p.member_name)} (${ui.esc(p.membership_number)})</td></tr>
              <tr><th>Fine Reference</th><td>${ui.esc(p.fine_code)} — ${ui.esc(p.fine_reason)}</td></tr>
              <tr><th>Amount Paid</th><td class="fw-bold">${ui.formatMoney(p.amount)}</td></tr>
              <tr><th>Payment Method</th><td class="text-capitalize">${ui.esc(p.payment_method.replace(/_/g, ' '))} (${ui.esc(p.payment_reference || 'N/A')})</td></tr>
              <tr><th>Received By</th><td>${ui.esc(p.received_by_name)}</td></tr>
              <tr><th>Payment Date</th><td>${ui.formatDateTime(p.payment_date)}</td></tr>
            </table>
          </div>
        `);
      });
    });
  }

  document.getElementById('pay-filter-btn').addEventListener('click', () => {
    filters.search = document.getElementById('pay-search').value.trim();
    filters.payment_method = document.getElementById('pay-method').value;
    filters.page = 1;
    load();
  });

  await load();
};
