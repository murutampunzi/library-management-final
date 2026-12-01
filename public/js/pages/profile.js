window.ALMS.pages.profile = async function (container) {
  const { api, ui, state } = window.ALMS;
  const res = await api.get('/profile');
  const p = res.data;

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">My Profile & Security</h4><div class="text-muted small">Manage personal details, avatar, and account password</div></div>
      ${p.member_id ? `<a href="#/members/${p.member_id}" class="btn btn-outline-primary btn-sm"><i class="fa-solid fa-id-card me-1"></i>View My QR Membership Card</a>` : ''}
    </div>

    <div class="row g-3">
      <div class="col-lg-7">
        <div class="card">
          <div class="card-header">Personal Information</div>
          <div class="card-body">
            <form id="profile-form" class="row g-3">
              <div class="col-md-6"><label class="form-label small fw-semibold">Full Name</label><input type="text" class="form-control" name="full_name" value="${ui.esc(p.full_name || '')}" required /></div>
              <div class="col-md-6"><label class="form-label small fw-semibold">Email</label><input type="email" class="form-control" name="email" value="${ui.esc(p.email || '')}" required /></div>
              <div class="col-md-6"><label class="form-label small fw-semibold">Phone</label><input type="text" class="form-control" name="phone" value="${ui.esc(p.phone || '')}" /></div>
              <div class="col-md-6"><label class="form-label small fw-semibold">Gender</label>
                <select class="form-select" name="gender">
                  <option value="">Prefer not to say</option>
                  ${['male', 'female', 'other', 'prefer_not_to_say'].map((g) => `<option value="${g}" ${p.gender === g ? 'selected' : ''}>${g.replace(/_/g, ' ')}</option>`).join('')}
                </select>
              </div>
              <div class="col-md-6"><label class="form-label small fw-semibold">Date of Birth</label><input type="date" class="form-control" name="date_of_birth" value="${p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : ''}" /></div>
              <div class="col-md-6"><label class="form-label small fw-semibold">Profile Photo</label><input type="file" class="form-control" name="avatar" accept="image/*" /></div>
              <div class="col-12"><label class="form-label small fw-semibold">Address</label><input type="text" class="form-control" name="address" value="${ui.esc(p.address || '')}" /></div>
              <div class="col-12"><label class="form-label small fw-semibold">Bio</label><textarea class="form-control" name="bio" rows="2">${ui.esc(p.bio || '')}</textarea></div>
              <div class="col-12 text-end"><button type="submit" class="btn btn-primary btn-sm">Save Profile</button></div>
            </form>
          </div>
        </div>
      </div>

      <div class="col-lg-5">
        <div class="card mb-3">
          <div class="card-header">Account Summary</div>
          <div class="card-body small vstack gap-2">
            <div><strong>Username:</strong> ${ui.esc(p.username)}</div>
            <div><strong>Role:</strong> ${ui.esc(p.role_display_name)}</div>
            ${p.membership_number ? `<div><strong>Membership #:</strong> ${ui.esc(p.membership_number)} (${ui.esc(p.membership_type)})</div><div><strong>Expires:</strong> ${ui.formatDate(p.expiration_date)}</div>` : ''}
            ${p.staff_code ? `<div><strong>Staff Code:</strong> ${ui.esc(p.staff_code)} (${ui.esc(p.designation)})</div>` : ''}
            <div><strong>Last Login:</strong> ${ui.formatDateTime(p.last_login_at)}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">Change Password</div>
          <div class="card-body">
            <form id="change-pw-form" class="vstack gap-2">
              <input type="password" class="form-control form-control-sm" name="currentPassword" placeholder="Current Password" required />
              <input type="password" class="form-control form-control-sm" name="newPassword" placeholder="New Password (min 8 chars)" minlength="8" required />
              <button type="submit" class="btn btn-outline-primary btn-sm mt-1">Update Password</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const resp = await api.upload('PUT', '/profile', fd);
      state.user.full_name = resp.data.full_name;
      document.getElementById('topbar-username').textContent = resp.data.full_name || state.user.username;
      ui.showToast('Profile updated.');
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });

  document.getElementById('change-pw-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    try {
      await api.post('/auth/change-password', payload);
      e.target.reset();
      ui.showToast('Password updated successfully.');
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });
};
