window.ALMS.pages.roles = async function (container) {
  const { api, ui } = window.ALMS;
  const res = await api.get('/roles');
  const { roles, permissions } = res.data;

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center mb-3">
      <div><h4 class="fw-bold mb-0">Roles & Permissions</h4><div class="text-muted small">Configure fine-grained backend permissions per role</div></div>
    </div>

    <div class="row g-3">
      ${roles
        .map(
          (role) => `
        <div class="col-lg-4">
          <div class="card h-100">
            <div class="card-header d-flex justify-content-between align-items-center">
              <div>
                <div class="fw-bold">${ui.esc(role.display_name)}</div>
                <div class="small text-muted">${ui.esc(role.description)}</div>
              </div>
              <button class="btn btn-sm btn-primary save-role-btn" data-role="${role.id}" ${role.name === 'super_admin' ? 'disabled' : ''}>Save</button>
            </div>
            <div class="card-body" style="max-height: 480px; overflow-y: auto;">
              ${permissions
                .map(
                  (p) => `
                <div class="form-check small mb-1">
                  <input class="form-check-input role-perm-cb" type="checkbox"
                    data-role="${role.id}" value="${p.id}" id="rp-${role.id}-${p.id}"
                    ${role.permission_ids.includes(p.id) || role.name === 'super_admin' ? 'checked' : ''}
                    ${role.name === 'super_admin' ? 'disabled' : ''} />
                  <label class="form-check-label" for="rp-${role.id}-${p.id}">
                    <span class="fw-semibold">${ui.esc(p.code)}</span> — ${ui.esc(p.description)}
                  </label>
                </div>`
                )
                .join('')}
            </div>
          </div>
        </div>`
        )
        .join('')}
    </div>
  `;

  container.querySelectorAll('.save-role-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const roleId = btn.dataset.role;
      const permIds = Array.from(
        container.querySelectorAll(`.role-perm-cb[data-role="${roleId}"]:checked`)
      ).map((cb) => Number(cb.value));
      try {
        await api.put(`/roles/${roleId}/permissions`, { permission_ids: permIds });
        ui.showToast('Role permissions updated.');
      } catch (err) {
        ui.showToast(err.message, 'error');
      }
    });
  });
};
