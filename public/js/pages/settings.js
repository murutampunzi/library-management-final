window.ALMS.pages.settings = async function (container) {
  const { api, ui, state } = window.ALMS;
  const [settingsRes, backupsRes] = await Promise.all([api.get('/settings'), api.get('/backups')]);
  const s = settingsRes.data || {};
  const backups = backupsRes.data || [];

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">Library Settings & Database Backups</h4><div class="text-muted small">Configure borrowing policies, fine rates, branding, maintenance mode, and SQL backups</div></div>
    </div>

    <div class="row g-3">
      <div class="col-lg-8">
        <div class="card">
          <div class="card-header">System & Policy Configuration</div>
          <div class="card-body">
            <form id="settings-form" class="row g-3">
              <div class="col-md-6"><label class="form-label small fw-semibold">Library Name *</label><input type="text" class="form-control form-control-sm" name="library_name" value="${ui.esc(s.library_name)}" required /></div>
              <div class="col-md-6"><label class="form-label small fw-semibold">Contact Email</label><input type="email" class="form-control form-control-sm" name="contact_email" value="${ui.esc(s.contact_email)}" /></div>
              <div class="col-md-6"><label class="form-label small fw-semibold">Contact Phone</label><input type="text" class="form-control form-control-sm" name="contact_phone" value="${ui.esc(s.contact_phone)}" /></div>
              <div class="col-md-6"><label class="form-label small fw-semibold">Opening Hours</label><input type="text" class="form-control form-control-sm" name="opening_hours" value="${ui.esc(s.opening_hours)}" /></div>
              <div class="col-12"><label class="form-label small fw-semibold">Library Address</label><input type="text" class="form-control form-control-sm" name="library_address" value="${ui.esc(s.library_address)}" /></div>

              <div class="col-md-3"><label class="form-label small fw-semibold">Loan Days</label><input type="number" class="form-control form-control-sm" name="borrowing_duration_days" value="${s.borrowing_duration_days}" /></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Max Books/Member</label><input type="number" class="form-control form-control-sm" name="max_borrowing_limit" value="${s.max_borrowing_limit}" /></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Daily Fine Rate</label><input type="number" step="0.01" class="form-control form-control-sm" name="daily_fine_rate" value="${s.daily_fine_rate}" /></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Reservation Days</label><input type="number" class="form-control form-control-sm" name="reservation_duration_days" value="${s.reservation_duration_days}" /></div>

              <div class="col-md-3"><label class="form-label small fw-semibold">Damaged % Fee</label><input type="number" step="0.01" class="form-control form-control-sm" name="damaged_fine_percentage" value="${s.damaged_fine_percentage}" /></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Lost Penalty</label><input type="number" step="0.01" class="form-control form-control-sm" name="lost_book_penalty_fee" value="${s.lost_book_penalty_fee}" /></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Membership Days</label><input type="number" class="form-control form-control-sm" name="membership_duration_days" value="${s.membership_duration_days}" /></div>
              <div class="col-md-3"><label class="form-label small fw-semibold">Currency Symbol</label><input type="text" class="form-control form-control-sm" name="currency_symbol" value="${ui.esc(s.currency_symbol)}" /></div>

              <div class="col-md-4"><label class="form-label small fw-semibold">Currency Code</label><input type="text" class="form-control form-control-sm" name="currency_code" value="${ui.esc(s.currency_code)}" /></div>
              <div class="col-md-4"><label class="form-label small fw-semibold">System Timezone</label><input type="text" class="form-control form-control-sm" name="timezone" value="${ui.esc(s.timezone)}" /></div>
              <div class="col-md-4"><label class="form-label small fw-semibold">Library Logo</label><input type="file" class="form-control form-control-sm" name="library_logo" accept="image/*" /></div>

              <div class="col-md-4 form-check ms-2">
                <input class="form-check-input" type="checkbox" id="set-email-notif" ${s.email_notifications_enabled ? 'checked' : ''} />
                <label class="form-check-label small" for="set-email-notif">Enable Email Notifications</label>
              </div>
              <div class="col-md-4 form-check ms-2">
                <input class="form-check-input" type="checkbox" id="set-auto-backup" ${s.auto_backup_enabled ? 'checked' : ''} />
                <label class="form-check-label small" for="set-auto-backup">Automated Daily Backup</label>
              </div>
              <div class="col-md-4 form-check ms-2">
                <input class="form-check-input" type="checkbox" id="set-maint-mode" ${s.maintenance_mode ? 'checked' : ''} />
                <label class="form-check-label small text-danger fw-semibold" for="set-maint-mode">Maintenance Mode</label>
              </div>
              <div class="col-12"><label class="form-label small fw-semibold">Maintenance Banner Message</label><input type="text" class="form-control form-control-sm" name="maintenance_message" value="${ui.esc(s.maintenance_message)}" /></div>

              <div class="col-12 d-flex justify-content-end">
                <button type="submit" class="btn btn-primary btn-sm"><i class="fa-solid fa-save me-1"></i>Save Settings</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="card">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span>Database Backups</span>
            <button class="btn btn-sm btn-success" id="create-backup-btn"><i class="fa-solid fa-database me-1"></i>Backup Now</button>
          </div>
          <div class="list-group list-group-flush" id="backups-list">
            ${backups.length ? backups.map((b) => `
              <div class="list-group-item d-flex justify-content-between align-items-center small">
                <div class="text-truncate me-2">
                  <div class="fw-semibold text-truncate">${ui.esc(b.fileName)}</div>
                  <div class="text-muted">${(b.sizeBytes / 1024).toFixed(1)} KB • ${ui.formatDateTime(b.createdAt)}</div>
                </div>
                <button class="btn btn-sm btn-outline-primary dl-backup-btn" data-file="${ui.esc(b.fileName)}"><i class="fa-solid fa-download"></i></button>
              </div>`).join('') : '<div class="p-3 text-center text-muted small">No backups generated yet.</div>'}
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    fd.set('email_notifications_enabled', document.getElementById('set-email-notif').checked ? '1' : '0');
    fd.set('auto_backup_enabled', document.getElementById('set-auto-backup').checked ? '1' : '0');
    fd.set('maintenance_mode', document.getElementById('set-maint-mode').checked ? '1' : '0');
    try {
      const resp = await api.upload('PUT', '/settings', fd);
      state.settings = resp.data;
      document.getElementById('sidebar-library-name').textContent = resp.data.library_name || 'ALMS Library';
      ui.showToast('Library settings updated.');
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });

  document.getElementById('create-backup-btn').addEventListener('click', async () => {
    try {
      const resp = await api.post('/backups', {});
      ui.showToast(resp.message);
      window.ALMS.pages.settings(container);
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });

  document.querySelectorAll('.dl-backup-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api.download(`/backups/${encodeURIComponent(btn.dataset.file)}/download`, btn.dataset.file);
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  });
};
