window.ALMS.pages.memberProfile = async function (container, params = {}) {
  const { api, ui, auth } = window.ALMS;
  const memberId = params.id;
  const [memRes, cardRes] = await Promise.all([
    api.get(`/members/${memberId}`),
    api.get(`/members/${memberId}/card`),
  ]);

  const m = memRes.data;
  const { qrDataUrl, library } = cardRes.data;
  const isStaff = auth.hasRole('super_admin', 'librarian');

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2 no-print">
      <div class="d-flex align-items-center gap-2">
        ${isStaff ? '<a href="#/members" class="btn btn-outline-secondary btn-sm"><i class="fa-solid fa-arrow-left me-1"></i>Members</a>' : ''}
        <h4 class="fw-bold mb-0">${ui.esc(m.full_name)} (${ui.esc(m.membership_number)})</h4>
      </div>
      <div class="d-flex gap-2">
        <button class="btn btn-primary btn-sm" id="print-card-btn"><i class="fa-solid fa-print me-1"></i>Print ID Card</button>
        ${isStaff ? `<a href="#/members/register?id=${m.id}" class="btn btn-outline-secondary btn-sm"><i class="fa-solid fa-pen me-1"></i>Edit</a>` : ''}
      </div>
    </div>

    <div class="row g-3 mb-4">
      <div class="col-lg-5">
        <div class="id-card-preview" id="printable-id-card">
          <div class="id-card-header d-flex justify-content-between align-items-center">
            <div>
              <div class="fw-bold">${ui.esc(library.library_name || 'ALMS Library')}</div>
              <div class="small opacity-75">OFFICIAL MEMBERSHIP CARD</div>
            </div>
            <i class="fa-solid fa-book-open-reader fa-lg"></i>
          </div>
          <div class="p-3 d-flex gap-3 align-items-center">
            <div>
              ${
                m.avatar_path
                  ? `<img src="${ui.esc(m.avatar_path)}" class="rounded border" style="width:76px;height:86px;object-fit:cover;" alt="Member" />`
                  : `<div class="rounded border bg-light d-flex align-items-center justify-content-center text-primary fw-bold" style="width:76px;height:86px;font-size:1.8rem;">${ui.esc((m.full_name || 'M')[0])}</div>`
              }
            </div>
            <div class="flex-grow-1 small">
              <div class="fw-bold fs-6">${ui.esc(m.full_name)}</div>
              <div class="text-primary fw-semibold">${ui.esc(m.membership_number)}</div>
              <div class="text-capitalize text-muted">Type: ${ui.esc(m.membership_type)}</div>
              <div class="text-muted">Valid Until: ${ui.formatDate(m.expiration_date)}</div>
              <div class="mt-1">${ui.statusBadge(m.account_status)}</div>
            </div>
            <div class="text-center">
              <img src="${qrDataUrl}" alt="Member QR" style="width:92px;height:92px;" />
            </div>
          </div>
        </div>
      </div>

      <div class="col-lg-7">
        <div class="card h-100">
          <div class="card-header">Member Information</div>
          <div class="card-body row g-3 small">
            <div class="col-sm-6"><div class="text-muted">Email</div><div class="fw-semibold">${ui.esc(m.email)}</div></div>
            <div class="col-sm-6"><div class="text-muted">Phone</div><div class="fw-semibold">${ui.esc(m.phone || '-')}</div></div>
            <div class="col-sm-6"><div class="text-muted">Gender</div><div class="fw-semibold text-capitalize">${ui.esc((m.gender || '-').replace(/_/g, ' '))}</div></div>
            <div class="col-sm-6"><div class="text-muted">Date of Birth</div><div class="fw-semibold">${ui.formatDate(m.date_of_birth)}</div></div>
            <div class="col-sm-6"><div class="text-muted">Registered On</div><div class="fw-semibold">${ui.formatDate(m.registration_date)}</div></div>
            <div class="col-sm-6"><div class="text-muted">Expiration Date</div><div class="fw-semibold">${ui.formatDate(m.expiration_date)}</div></div>
            <div class="col-12"><div class="text-muted">Address</div><div class="fw-semibold">${ui.esc(m.address || '-')}</div></div>
          </div>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">Borrowing History (${m.borrowings.length})</div>
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Tx</th><th>Book</th><th>Due</th><th>Status</th></tr></thead>
              <tbody>
                ${m.borrowings.length ? m.borrowings.map((b) => `
                  <tr>
                    <td class="fw-semibold">${ui.esc(b.transaction_code)}</td>
                    <td>${ui.esc(b.title)}</td>
                    <td>${ui.formatDate(b.due_date)}</td>
                    <td>${ui.statusBadge(b.item_status)}</td>
                  </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted py-3">No borrowings</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">Fines & Payments</div>
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0">
              <thead class="table-light"><tr><th>Fine</th><th>Reason</th><th>Amount</th><th>Balance</th><th>Status</th></tr></thead>
              <tbody>
                ${m.fines.length ? m.fines.map((f) => `
                  <tr>
                    <td class="fw-semibold">${ui.esc(f.fine_code)}</td>
                    <td class="small">${ui.esc(f.reason)}</td>
                    <td>${ui.formatMoney(f.amount)}</td>
                    <td class="fw-semibold">${ui.formatMoney(f.balance)}</td>
                    <td>${ui.statusBadge(f.status)}</td>
                  </tr>`).join('') : '<tr><td colspan="5" class="text-center text-muted py-3">No fines on record</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('print-card-btn').addEventListener('click', () => {
    ui.printHtml(document.getElementById('printable-id-card').outerHTML);
  });
};
