window.ALMS.pages.announcements = async function (container) {
  const { api, ui, auth } = window.ALMS;
  const canManage = auth.hasPermission('announcements.manage');

  async function load() {
    const res = await api.get('/announcements');
    const items = res.data || [];
    container.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-3">
        <div><h4 class="fw-bold mb-0">Library Announcements</h4><div class="text-muted small">Official library notices, schedule changes, and updates</div></div>
        ${canManage ? '<button class="btn btn-primary btn-sm" id="add-ann-btn"><i class="fa-solid fa-plus me-1"></i>New Announcement</button>' : ''}
      </div>
      <div class="vstack gap-3">
        ${items.length ? items.map((a) => `
          <div class="card">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start">
                <div>
                  <span class="badge bg-${a.priority === 'urgent' ? 'danger' : a.priority === 'important' ? 'warning text-dark' : 'primary'} text-uppercase me-1">${ui.esc(a.priority)}</span>
                  <span class="badge bg-light text-dark border text-capitalize">${ui.esc(a.target_audience)}</span>
                  <h5 class="fw-bold mt-2 mb-1">${ui.esc(a.title)}</h5>
                </div>
                ${canManage ? `<button class="btn btn-sm btn-outline-danger del-ann-btn" data-id="${a.id}"><i class="fa-solid fa-trash"></i></button>` : ''}
              </div>
              <p class="mb-2">${ui.esc(a.content)}</p>
              <div class="small text-muted">Published by ${ui.esc(a.published_by_name)} on ${ui.formatDateTime(a.published_at)}</div>
            </div>
          </div>`).join('') : '<div class="card p-4 text-center text-muted">No announcements at this time.</div>'}
      </div>
    `;

    const addBtn = document.getElementById('add-ann-btn');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const modalEl = ui.openModal({
          title: 'Publish Announcement',
          size: 'md',
          bodyHtml: `
            <form id="ann-form" class="row g-3">
              <div class="col-12"><label class="form-label fw-semibold">Title *</label><input type="text" class="form-control" name="title" required /></div>
              <div class="col-6"><label class="form-label fw-semibold">Priority</label>
                <select class="form-select" name="priority"><option value="normal">Normal</option><option value="important">Important</option><option value="urgent">Urgent</option></select>
              </div>
              <div class="col-6"><label class="form-label fw-semibold">Audience</label>
                <select class="form-select" name="target_audience"><option value="all">All</option><option value="members">Members</option><option value="staff">Staff</option></select>
              </div>
              <div class="col-12"><label class="form-label fw-semibold">Content *</label><textarea class="form-control" name="content" rows="4" required></textarea></div>
            </form>
          `,
          footerHtml: `<button class="btn btn-light" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" id="save-ann-btn">Publish</button>`,
        });
        modalEl.querySelector('#save-ann-btn').addEventListener('click', async () => {
          const payload = Object.fromEntries(new FormData(modalEl.querySelector('#ann-form')).entries());
          try {
            await api.post('/announcements', payload);
            ui.closeModal();
            ui.showToast('Announcement published.');
            load();
          } catch (err) {
            ui.showToast(err.message, 'error');
          }
        });
      });
    }

    document.querySelectorAll('.del-ann-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        if (!(await ui.confirmAction('Delete Announcement', 'Remove this announcement?'))) return;
        await api.delete(`/announcements/${b.dataset.id}`);
        ui.showToast('Announcement deleted.');
        load();
      });
    });
  }

  await load();
};
