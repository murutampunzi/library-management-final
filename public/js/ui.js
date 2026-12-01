(function () {
  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showLoading(show) {
    const el = document.getElementById('loading-overlay');
    if (el) el.classList.toggle('d-none', !show);
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const bgMap = {
      success: 'text-bg-success',
      error: 'text-bg-danger',
      warning: 'text-bg-warning',
      info: 'text-bg-primary',
    };
    const toastEl = document.createElement('div');
    toastEl.className = `toast align-items-center border-0 ${bgMap[type] || 'text-bg-primary'}`;
    toastEl.setAttribute('role', 'alert');
    toastEl.innerHTML = `
      <div class="d-flex">
        <div class="toast-body fw-medium">${esc(message)}</div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
      </div>
    `;
    container.appendChild(toastEl);
    const toast = new bootstrap.Toast(toastEl, { delay: 3800 });
    toast.show();
    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
  }

  let modalInstance = null;
  function openModal({ title, bodyHtml, footerHtml = '', size = 'lg' }) {
    const dialog = document.getElementById('app-modal-dialog');
    dialog.className = `modal-dialog modal-${size} modal-dialog-scrollable`;
    document.getElementById('app-modal-title').textContent = title;
    document.getElementById('app-modal-body').innerHTML = bodyHtml;
    document.getElementById('app-modal-footer').innerHTML =
      footerHtml || '<button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>';
    const modalEl = document.getElementById('app-modal');
    modalInstance = bootstrap.Modal.getOrCreateInstance(modalEl);
    modalInstance.show();
    return modalEl;
  }

  function closeModal() {
    if (modalInstance) modalInstance.hide();
  }

  function confirmAction(title, message) {
    return new Promise((resolve) => {
      const modalEl = openModal({
        title,
        size: 'md',
        bodyHtml: `<p class="mb-0">${esc(message)}</p>`,
        footerHtml: `
          <button type="button" class="btn btn-light" data-bs-dismiss="modal" id="confirm-cancel-btn">Cancel</button>
          <button type="button" class="btn btn-danger" id="confirm-ok-btn">Confirm</button>
        `,
      });
      let resolved = false;
      modalEl.querySelector('#confirm-ok-btn').addEventListener('click', () => {
        resolved = true;
        closeModal();
        resolve(true);
      });
      modalEl.addEventListener(
        'hidden.bs.modal',
        () => {
          if (!resolved) resolve(false);
        },
        { once: true }
      );
    });
  }

  function formatDate(dt) {
    if (!dt) return '-';
    const d = new Date(dt);
    if (Number.isNaN(d.getTime())) return String(dt);
    return d.toLocaleDateString();
  }

  function formatDateTime(dt) {
    if (!dt) return '-';
    const d = new Date(dt);
    if (Number.isNaN(d.getTime())) return String(dt);
    return d.toLocaleString();
  }

  function formatMoney(amount) {
    const sym = window.ALMS.state.settings?.currency_symbol || '$';
    return `${sym}${Number(amount || 0).toFixed(2)}`;
  }

  function statusBadge(status) {
    const map = {
      active: 'success',
      available: 'success',
      returned: 'success',
      paid: 'success',
      fulfilled: 'success',
      completed: 'success',
      found: 'success',
      ready: 'primary',
      borrowed: 'warning',
      partial_return: 'info',
      partial: 'info',
      pending: 'warning',
      waiting: 'info',
      adjusted: 'info',
      waived: 'secondary',
      in_progress: 'warning',
      overdue: 'danger',
      unpaid: 'danger',
      suspended: 'danger',
      damaged: 'danger',
      lost: 'dark',
      missing: 'danger',
      expired: 'secondary',
      cancelled: 'secondary',
      inactive: 'secondary',
      withdrawn: 'secondary',
      reserved: 'primary',
    };
    const color = map[String(status || '').toLowerCase()] || 'secondary';
    return `<span class="badge bg-${color} text-capitalize">${esc(String(status || '').replace(/_/g, ' '))}</span>`;
  }

  function renderPagination(meta, onPageChange) {
    if (!meta || meta.totalPages <= 1) return '';
    let html = '<nav><ul class="pagination pagination-sm mb-0">';
    html += `<li class="page-item ${meta.page <= 1 ? 'disabled' : ''}">
      <a class="page-link" href="#" data-page="${meta.page - 1}">Prev</a></li>`;
    const start = Math.max(1, meta.page - 2);
    const end = Math.min(meta.totalPages, meta.page + 2);
    for (let p = start; p <= end; p++) {
      html += `<li class="page-item ${p === meta.page ? 'active' : ''}">
        <a class="page-link" href="#" data-page="${p}">${p}</a></li>`;
    }
    html += `<li class="page-item ${meta.page >= meta.totalPages ? 'disabled' : ''}">
      <a class="page-link" href="#" data-page="${meta.page + 1}">Next</a></li>`;
    html += '</ul></nav>';
    return html;
  }

  function bindPagination(container, onPageChange) {
    container.querySelectorAll('.pagination a[data-page]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const page = parseInt(a.dataset.page, 10);
        if (page > 0) onPageChange(page);
      });
    });
  }

  function renderBarcode(selectorOrEl, value) {
    if (window.JsBarcode && value) {
      try {
        window.JsBarcode(selectorOrEl, value, {
          format: 'CODE128',
          width: 1.6,
          height: 36,
          displayValue: true,
          fontSize: 11,
          margin: 4,
        });
      } catch (_err) {
        // Ignore invalid barcode characters
      }
    }
  }

  function printHtml(html) {
    const w = window.open('', '_blank', 'width=800,height=700');
    if (!w) {
      window.print();
      return;
    }
    w.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Print | ALMS</title>
        <link rel="stylesheet" href="/vendor/bootstrap/css/bootstrap.min.css" />
        <style>body { padding: 24px; font-family: Arial, sans-serif; } @media print { .no-print { display: none; } }</style>
      </head>
      <body>
        ${html}
        <div class="mt-4 no-print text-center">
          <button class="btn btn-primary" id="print-popup-btn">Print Now</button>
        </div>
      </body>
      </html>
    `);
    w.document.close();
    const printBtn = w.document.getElementById('print-popup-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => w.print());
    }
  }

  window.ALMS.ui = {
    esc,
    showLoading,
    showToast,
    openModal,
    closeModal,
    confirmAction,
    formatDate,
    formatDateTime,
    formatMoney,
    statusBadge,
    renderPagination,
    bindPagination,
    renderBarcode,
    printHtml,
  };
})();
