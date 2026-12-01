window.ALMS.pages.staff = async function (container) {
  const { api, ui } = window.ALMS;

  const [rolesRes, loginRes] = await Promise.all([
    api.get('/roles'),
    api.get('/login-history?limit=30'),
  ]);
  const staffRoles = (rolesRes.data.roles || []).filter((r) => ['super_admin', 'librarian'].includes(r.name));
  const loginHistory = loginRes.data || [];

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">User & Staff Management</h4><div class="text-muted small">Create librarian/admin accounts, assign roles, reset passwords, and inspect login history</div></div>
      <button class="btn btn-primary btn-sm" id="add-staff-btn"><i class="fa-solid fa-user-plus me-1"></i>Add Staff Account</button>
    </div>

    <div class="card mb-4">
      <div class="card-header">Staff & Administrator Accounts</div>
      <div class="table-responsive"><table class="table table-hover align-middle mb-0">
        <thead class="table-light"><tr><th>Staff</th><th>Role</th><th>Department / Shift</th><th>Last Login</th><th>Status</th><th class="text-end">Actions</th></tr></thead>
        <tbody id="staff-tbody"></tbody>
      </table></div>
    </div>

    <div class="card">
      <div class="card-header">Recent Login Activity</div>
      <div class="table-responsive"><table class="table table-sm align-middle mb-0">
        <thead class="table-light"><tr><th>Identifier</th><th>User</th><th>Status</th><th>Reason</th><th>IP Address</th><th>Time</th></tr></thead>
        <tbody>
          ${loginHistory.map((h) => `
            <tr>
              <td class="small fw-semibold">${ui.esc(h.identifier)}</td>
              <td class="small">${ui.esc(h.full_name || h.username || '-')}</td>
              <td>${ui.statusBadge(h.status)}</td>
              <td class="small text-muted">${ui.esc(h.failure_reason || '-')}</td>
              <td class="small font-monospace">${ui.esc(h.ip_address || '-')}</td>
              <td class="small">${ui.formatDateTime(h.created_at)}</td>
            </tr>`).join('')}
        </tbody>
      </table></div>
    </div>
  `;

  async function loadStaff() {
    const res = await api.get('/staff');
    const staff = res.data || [];
    const tbody = document.getElementById('staff-tbody');
    tbody.innerHTML = staff
      .map(
        (s) => `
      <tr>
        <td>
          <div class="fw-bold">${ui.esc(s.full_name)}</div>
          <div class="small text-muted">${ui.esc(s.staff_code || '-')} • ${ui.esc(s.username)} • ${ui.esc(s.email)}</div>
        </td>
        <td><span class="badge bg-primary bg-opacity-10 text-primary">${ui.esc(s.role_display_name)}</span></td>
        <td class="small">${ui.esc(s.department || 'Administration')}<div class="text-muted">${ui.esc(s.shift_schedule || '')}</div></td>
        <td class="small">${ui.formatDateTime(s.last_login_at)}</td>
        <td>${ui.statusBadge(s.status)}</td>
        <td class="text-end text-nowrap">
          <button class="btn btn-sm btn-outline-secondary edit-staff-btn" data-id="${s.id}"><i class="fa-solid fa-pen"></i></button>
          <button class="btn btn-sm btn-outline-warning reset-staff-pw" data-id="${s.id}" data-name="${ui.esc(s.username)}" title="Reset Password"><i class="fa-solid fa-key"></i></button>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.edit-staff-btn').forEach((b) => {
      b.addEventListener('click', () => openStaffModal(staff.find((x) => x.id === Number(b.dataset.id))));
    });
    tbody.querySelectorAll('.reset-staff-pw').forEach((b) => {
      b.addEventListener('click', async () => {
        const pw = window.prompt(`Enter new password (min 8 chars) for ${b.dataset.name}:`);
        if (!pw || pw.length < 8) return ui.showToast('Password must be at least 8 characters.', 'warning');
        await api.put(`/staff/${b.dataset.id}`, { new_password: pw });
        ui.showToast('Staff password reset.');
      });
    });
  }

  function openStaffModal(item = null) {
    const modalEl = ui.openModal({
      title: item ? `Edit Staff: ${item.username}` : 'Create Staff / Librarian Account',
      size: 'md',
      bodyHtml: `
        <form id="staff-form" class="row g-3">
          <div class="col-12"><label class="form-label fw-semibold">Full Name *</label><input type="text" class="form-control" name="full_name" value="${ui.esc(item?.full_name || '')}" required /></div>
          ${!item ? `<div class="col-6"><label class="form-label fw-semibold">Username *</label><input type="text" class="form-control" name="username" required /></div>` : ''}
          <div class="col-6"><label class="form-label fw-semibold">Email *</label><input type="email" class="form-control" name="email" value="${ui.esc(item?.email || '')}" required /></div>
          ${!item ? `<div class="col-6"><label class="form-label fw-semibold">Password *</label><input type="password" class="form-control" name="password" minlength="8" required /></div>` : ''}
          <div class="col-6">
            <label class="form-label fw-semibold">Role *</label>
            <select class="form-select" name="role_id">
              ${staffRoles.map((r) => `<option value="${r.id}" ${item?.role_id === r.id ? 'selected' : ''}>${ui.esc(r.display_name)}</option>`).join('')}
            </select>
          </div>
          ${item ? `
          <div class="col-6">
            <label class="form-label fw-semibold">Account Status</label>
            <select class="form-select" name="status">
              ${['active', 'inactive', 'suspended'].map((st) => `<option value="${st}" ${item.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>` : ''}
          <div class="col-6"><label class="form-label fw-semibold">Department</label><input type="text" class="form-control" name="department" value="${ui.esc(item?.department || 'General Circulation')}" /></div>
          <div class="col-6"><label class="form-label fw-semibold">Designation</label><input type="text" class="form-control" name="designation" value="${ui.esc(item?.designation || 'Librarian')}" /></div>
          <div class="col-12"><label class="form-label fw-semibold">Shift Schedule</label><input type="text" class="form-control" name="shift_schedule" value="${ui.esc(item?.shift_schedule || 'Mon-Fri 08:00-17:00')}" /></div>
        </form>
      `,
      footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-staff-btn">Save</button>`,
    });
    modalEl.querySelector('#save-staff-btn').addEventListener('click', async () => {
      const payload = Object.fromEntries(new FormData(modalEl.querySelector('#staff-form')).entries());
      try {
        if (item) await api.put(`/staff/${item.id}`, payload);
        else await api.post('/staff', payload);
        ui.closeModal();
        ui.showToast('Staff account saved.');
        loadStaff();
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  }

  document.getElementById('add-staff-btn').addEventListener('click', () => openStaffModal(null));
  await loadStaff();
};
