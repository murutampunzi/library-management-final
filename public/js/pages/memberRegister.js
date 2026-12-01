window.ALMS.pages.memberRegister = async function (container, params = {}) {
  const { api, ui } = window.ALMS;
  const editId = params.id ? Number(params.id) : null;
  const member = editId ? (await api.get(`/members/${editId}`)).data : {};

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h4 class="fw-bold mb-0">${editId ? 'Edit Library Member' : 'Register New Library Member'}</h4>
      <a href="#/members" class="btn btn-outline-secondary btn-sm"><i class="fa-solid fa-arrow-left me-1"></i>Back to Members</a>
    </div>

    <div class="card">
      <div class="card-body">
        <form id="member-form" class="row g-3">
          <div class="col-md-6">
            <label class="form-label fw-semibold">Full Name *</label>
            <input type="text" class="form-control" name="full_name" value="${ui.esc(member.full_name || '')}" required />
          </div>
          <div class="col-md-6">
            <label class="form-label fw-semibold">Email Address *</label>
            <input type="email" class="form-control" name="email" value="${ui.esc(member.email || '')}" required />
          </div>
          ${!editId ? `
          <div class="col-md-4">
            <label class="form-label fw-semibold">Username (optional)</label>
            <input type="text" class="form-control" name="username" placeholder="Auto-generated if blank" />
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">Initial Password</label>
            <input type="password" class="form-control" name="password" placeholder="Default: Member@123" minlength="8" />
          </div>` : ''}
          <div class="col-md-4">
            <label class="form-label fw-semibold">Phone Number</label>
            <input type="text" class="form-control" name="phone" value="${ui.esc(member.phone || '')}" />
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">Gender (optional)</label>
            <select class="form-select" name="gender">
              <option value="">Prefer not to specify</option>
              ${['male', 'female', 'other', 'prefer_not_to_say']
                .map((g) => `<option value="${g}" ${member.gender === g ? 'selected' : ''}>${g.replace(/_/g, ' ')}</option>`)
                .join('')}
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">Date of Birth (optional)</label>
            <input type="date" class="form-control" name="date_of_birth" value="${member.date_of_birth ? String(member.date_of_birth).slice(0, 10) : ''}" />
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">Membership Type</label>
            <select class="form-select" name="membership_type">
              ${['student', 'faculty', 'standard', 'premium', 'researcher']
                .map((t) => `<option value="${t}" ${(member.membership_type || 'standard') === t ? 'selected' : ''}>${t}</option>`)
                .join('')}
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label fw-semibold">Profile Photograph</label>
            <input type="file" class="form-control" name="avatar" accept="image/*" />
          </div>
          <div class="col-md-8">
            <label class="form-label fw-semibold">Address</label>
            <input type="text" class="form-control" name="address" value="${ui.esc(member.address || '')}" />
          </div>
          <div class="col-12">
            <label class="form-label fw-semibold">Notes</label>
            <textarea class="form-control" name="notes" rows="2">${ui.esc(member.notes || '')}</textarea>
          </div>
          <div class="col-12 d-flex justify-content-end gap-2">
            <a href="#/members" class="btn btn-light">Cancel</a>
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-save me-1"></i>${editId ? 'Save Changes' : 'Register Member'}</button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.getElementById('member-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const resp = editId
        ? await api.upload('PUT', `/members/${editId}`, fd)
        : await api.upload('POST', '/members', fd);
      ui.showToast(resp.message);
      window.location.hash = `#/members/${resp.data.id}`;
    } catch (err) {
      ui.showToast(err.message, 'error');
    }
  });
};
