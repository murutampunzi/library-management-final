window.ALMS.pages.notifications = async function (container) {
  const { api, ui, auth } = window.ALMS;
  const canManage = auth.hasPermission('notifications.manage');

  const [notifRes, prefsRes] = await Promise.all([
    api.get('/notifications'),
    api.get('/notifications/preferences'),
  ]);
  const { notifications, unreadCount } = notifRes.data;
  const prefs = prefsRes.data || {};

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
      <div><h4 class="fw-bold mb-0">Notification Center</h4><div class="text-muted small">${unreadCount} unread notification(s)</div></div>
      <div class="d-flex gap-2">
        <button class="btn btn-outline-secondary btn-sm" id="mark-all-read-btn"><i class="fa-solid fa-check-double me-1"></i>Mark All Read</button>
        ${canManage ? `
          <button class="btn btn-outline-warning btn-sm" id="run-reminders-btn"><i class="fa-solid fa-clock me-1"></i>Run Overdue Reminders</button>
          <button class="btn btn-primary btn-sm" id="broadcast-btn"><i class="fa-solid fa-bullhorn me-1"></i>Broadcast</button>
        ` : ''}
      </div>
    </div>

    <div class="row g-3">
      <div class="col-lg-8">
        <div class="card">
          <div class="card-header">Inbox</div>
          <div class="list-group list-group-flush" id="notif-list">
            ${notifications.length ? notifications.map((n) => `
              <div class="list-group-item ${n.is_read ? '' : 'bg-primary bg-opacity-10'}">
                <div class="d-flex justify-content-between align-items-start">
                  <div>
                    <span class="badge bg-secondary me-1 text-capitalize">${ui.esc(n.type.replace(/_/g, ' '))}</span>
                    <strong>${ui.esc(n.title)}</strong>
                    <div class="small text-muted mt-1">${ui.esc(n.message)}</div>
                    <div class="small text-muted mt-1">${ui.formatDateTime(n.created_at)}</div>
                  </div>
                  ${!n.is_read ? `<button class="btn btn-sm btn-outline-primary mark-one-btn" data-id="${n.id}">Mark Read</button>` : '<span class="small text-muted">Read</span>'}
                </div>
              </div>`).join('') : '<div class="p-4 text-center text-muted">No notifications yet.</div>'}
          </div>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="card">
          <div class="card-header">Notification Preferences</div>
          <div class="card-body">
            <form id="notif-prefs-form" class="vstack gap-2 small">
              ${[
                ['in_app_enabled', 'In-App Notifications'],
                ['email_enabled', 'Email Notifications (Nodemailer)'],
                ['due_reminders', 'Upcoming Due Date Reminders'],
                ['overdue_alerts', 'Overdue Alerts'],
                ['reservation_alerts', 'Reservation Availability Alerts'],
                ['fine_alerts', 'Fine & Payment Alerts'],
                ['announcement_alerts', 'Library Announcements'],
              ]
                .map(
                  ([key, label]) => `
                <div class="form-check form-switch">
                  <input class="form-check-input" type="checkbox" name="${key}" id="pref-${key}" ${prefs[key] !== 0 ? 'checked' : ''} />
                  <label class="form-check-label" for="pref-${key}">${label}</label>
                </div>`
                )
                .join('')}
              <button type="submit" class="btn btn-primary btn-sm mt-2">Save Preferences</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  `;

  document.querySelectorAll('.mark-one-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api.patch(`/notifications/${btn.dataset.id}/read`, {});
      window.ALMS.refreshNotifications?.();
      window.ALMS.pages.notifications(container);
    });
  });

  document.getElementById('mark-all-read-btn').addEventListener('click', async () => {
    await api.patch('/notifications/read-all', {});
    ui.showToast('All notifications marked as read.');
    window.ALMS.refreshNotifications?.();
    window.ALMS.pages.notifications(container);
  });

  document.getElementById('notif-prefs-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {};
    e.target.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      payload[cb.name] = cb.checked;
    });
    await api.put('/notifications/preferences', payload);
    ui.showToast('Notification preferences updated.');
  });

  const remBtn = document.getElementById('run-reminders-btn');
  if (remBtn) {
    remBtn.addEventListener('click', async () => {
      const resp = await api.post('/notifications/run-reminders', {});
      ui.showToast(resp.message);
      window.ALMS.pages.notifications(container);
    });
  }

  const bcBtn = document.getElementById('broadcast-btn');
  if (bcBtn) {
    bcBtn.addEventListener('click', () => {
      const modalEl = ui.openModal({
        title: 'Broadcast Notification',
        size: 'md',
        bodyHtml: `
          <form id="bc-form" class="row g-3">
            <div class="col-12"><label class="form-label fw-semibold">Title *</label><input type="text" class="form-control" name="title" required /></div>
            <div class="col-12"><label class="form-label fw-semibold">Audience</label>
              <select class="form-select" name="target_audience"><option value="all">All Users</option><option value="members">Members Only</option><option value="staff">Staff Only</option></select>
            </div>
            <div class="col-12"><label class="form-label fw-semibold">Message *</label><textarea class="form-control" name="message" rows="3" required></textarea></div>
            <div class="col-12 form-check ms-2"><input class="form-check-input" type="checkbox" name="send_email" id="bc-email" /><label class="form-check-label" for="bc-email">Also send via email</label></div>
          </form>
        `,
        footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="send-bc-btn">Send</button>`,
      });
      modalEl.querySelector('#send-bc-btn').addEventListener('click', async () => {
        const form = modalEl.querySelector('#bc-form');
        const payload = Object.fromEntries(new FormData(form).entries());
        payload.send_email = form.querySelector('#bc-email').checked;
        try {
          const resp = await api.post('/notifications/broadcast', payload);
          ui.closeModal();
          ui.showToast(resp.message);
        } catch (err) {
          ui.showToast(err.message, 'error');
        }
      });
    });
  }
};
