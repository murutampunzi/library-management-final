window.ALMS.pages.reports = async function (container) {
  const { api, ui } = window.ALMS;

  const REPORT_TYPES = {
    books: [
      ['all', 'All Registered Books'],
      ['available', 'Available Books'],
      ['borrowed', 'Borrowed Books'],
      ['damaged', 'Damaged Books'],
      ['lost', 'Lost Books'],
      ['most_borrowed', 'Most Borrowed Books'],
      ['least_borrowed', 'Least Borrowed Books'],
    ],
    members: [
      ['all', 'All Registered Members'],
      ['active', 'Active Members'],
      ['suspended', 'Suspended Members'],
      ['expired', 'Expired Memberships'],
      ['most_active', 'Most Active Members'],
    ],
    borrowings: [
      ['all', 'All Borrowings'],
      ['daily', 'Daily Borrowing'],
      ['weekly', 'Weekly Borrowing'],
      ['monthly', 'Monthly Borrowing'],
      ['annual', 'Annual Borrowing'],
      ['overdue', 'Overdue Books'],
      ['returned', 'Returned Books'],
      ['unreturned', 'Unreturned Books'],
    ],
    finances: [
      ['all', 'All Fines Generated'],
      ['outstanding', 'Outstanding Fines'],
      ['collected', 'Collected Fines'],
      ['payments', 'Payment History'],
      ['daily_payments', 'Daily Payments'],
      ['monthly_payments', 'Monthly Payments'],
    ],
  };

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2 no-print">
      <div><h4 class="fw-bold mb-0">Reports & Analytics</h4><div class="text-muted small">Generate, filter, print, and export PDF / Excel / CSV reports</div></div>
      <div class="btn-group btn-group-sm">
        <button class="btn btn-outline-secondary" id="rep-print-btn"><i class="fa-solid fa-print me-1"></i>Print</button>
        <button class="btn btn-outline-danger rep-export-btn" data-fmt="pdf"><i class="fa-solid fa-file-pdf me-1"></i>PDF</button>
        <button class="btn btn-outline-success rep-export-btn" data-fmt="xlsx"><i class="fa-solid fa-file-excel me-1"></i>Excel</button>
        <button class="btn btn-outline-primary rep-export-btn" data-fmt="csv"><i class="fa-solid fa-file-csv me-1"></i>CSV</button>
      </div>
    </div>

    <div class="card mb-3 no-print"><div class="card-body">
      <div class="row g-2 align-items-end">
        <div class="col-md-3">
          <label class="form-label small fw-semibold">Report Module</label>
          <select class="form-select form-select-sm" id="rep-module">
            <option value="books">Book Reports</option>
            <option value="members">Member Reports</option>
            <option value="borrowings">Borrowing Reports</option>
            <option value="finances">Financial Reports</option>
          </select>
        </div>
        <div class="col-md-3">
          <label class="form-label small fw-semibold">Report Subtype</label>
          <select class="form-select form-select-sm" id="rep-type"></select>
        </div>
        <div class="col-md-2">
          <label class="form-label small fw-semibold">From Date</label>
          <input type="date" class="form-control form-control-sm" id="rep-start" />
        </div>
        <div class="col-md-2">
          <label class="form-label small fw-semibold">To Date</label>
          <input type="date" class="form-control form-control-sm" id="rep-end" />
        </div>
        <div class="col-md-2">
          <button class="btn btn-primary btn-sm w-100" id="rep-run-btn"><i class="fa-solid fa-play me-1"></i>Generate</button>
        </div>
      </div>
    </div></div>

    <div id="rep-summary" class="mb-3"></div>
    <div class="card">
      <div class="table-responsive" id="rep-table-wrap"></div>
    </div>
  `;

  function populateSubtypes() {
    const mod = document.getElementById('rep-module').value;
    const sel = document.getElementById('rep-type');
    sel.innerHTML = REPORT_TYPES[mod].map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  }

  function buildParams() {
    const p = new URLSearchParams();
    p.set('type', document.getElementById('rep-type').value);
    const s = document.getElementById('rep-start').value;
    const e = document.getElementById('rep-end').value;
    if (s) p.set('startDate', s);
    if (e) p.set('endDate', e);
    return p;
  }

  async function runReport() {
    const mod = document.getElementById('rep-module').value;
    const qs = buildParams().toString();
    const res = await api.get(`/reports/${mod}?${qs}`);
    const { rows = [], summary = {} } = res.data;

    const sumEntries = Object.entries(summary || {});
    document.getElementById('rep-summary').innerHTML = sumEntries.length
      ? `<div class="row g-2">${sumEntries.map(([k, v]) => `<div class="col-auto"><div class="badge bg-primary bg-opacity-10 text-primary p-2 fs-6">${ui.esc(k.replace(/_/g, ' '))}: <strong>${ui.esc(v)}</strong></div></div>`).join('')}</div>`
      : '';

    const wrap = document.getElementById('rep-table-wrap');
    if (!rows.length) {
      wrap.innerHTML = '<div class="p-4 text-center text-muted">No records found for the selected report filters.</div>';
      return;
    }
    const cols = Object.keys(rows[0]);
    wrap.innerHTML = `
      <table class="table table-hover table-sm align-middle mb-0">
        <thead class="table-light"><tr>${cols.map((c) => `<th class="text-capitalize">${ui.esc(c.replace(/_/g, ' '))}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.map((r) => `<tr>${cols.map((c) => `<td class="small">${ui.esc(r[c] ?? '-')}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    `;
  }

  document.getElementById('rep-module').addEventListener('change', () => {
    populateSubtypes();
    runReport();
  });
  document.getElementById('rep-run-btn').addEventListener('click', runReport);
  document.getElementById('rep-print-btn').addEventListener('click', () => window.print());

  document.querySelectorAll('.rep-export-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const mod = document.getElementById('rep-module').value;
        const p = buildParams();
        const fmt = btn.dataset.fmt;
        p.set('format', fmt);
        await api.download(`/reports/${mod}?${p.toString()}`, `alms-${mod}-report.${fmt}`);
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  });

  populateSubtypes();
  await runReport();
};
