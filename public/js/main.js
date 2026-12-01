document.addEventListener('DOMContentLoaded', async () => {
  const { api, auth, ui, state, router } = window.ALMS;

  const token = localStorage.getItem('alms_token');
  if (!token) {
    window.location.href = '/login.html';
    return;
  }

  try {
    const [meRes, settingsRes] = await Promise.all([
      api.get('/auth/me'),
      api.get('/settings/public').catch(() => ({ data: {} })),
    ]);
    state.user = meRes.data;
    state.settings = settingsRes.data || {};
  } catch (_err) {
    window.location.href = '/login.html';
    return;
  }

  // Populate brand & user topbar
  document.getElementById('sidebar-library-name').textContent = state.settings.library_name || 'ALMS Library';
  document.getElementById('sidebar-role-badge').textContent = state.user.role_display_name || state.user.role;
  document.getElementById('topbar-username').textContent = state.user.full_name || state.user.username;
  document.getElementById('topbar-avatar').textContent = (state.user.full_name || state.user.username || 'U')[0].toUpperCase();
  document.getElementById('menu-fullname').textContent = state.user.full_name || state.user.username;
  document.getElementById('menu-role').textContent = state.user.role_display_name || state.user.role;

  // Build role/permission-aware sidebar
  const navSections = [
    {
      label: 'Overview',
      items: [
        { href: '#/dashboard', icon: 'fa-gauge-high', label: 'Dashboard', show: true },
        { href: '#/librarian-dashboard', icon: 'fa-clipboard-list', label: 'Desk View', show: auth.hasRole('super_admin') },
      ],
    },
    {
      label: 'Catalog',
      items: [
        { href: '#/books', icon: 'fa-book', label: 'Books Catalog', show: auth.hasPermission('books.view') },
        { href: '#/books/add', icon: 'fa-plus-circle', label: 'Add Book', show: auth.hasPermission('books.manage') },
        { href: '#/categories', icon: 'fa-tags', label: 'Categories', show: auth.hasPermission('categories.manage') },
        { href: '#/authors', icon: 'fa-feather', label: 'Authors', show: auth.hasPermission('authors.manage') },
        { href: '#/publishers', icon: 'fa-building', label: 'Publishers', show: auth.hasPermission('publishers.manage') },
      ],
    },
    {
      label: 'Circulation & Members',
      items: [
        { href: '#/members', icon: 'fa-users', label: 'Members', show: auth.hasPermission('members.view') },
        { href: '#/members/register', icon: 'fa-user-plus', label: 'Register Member', show: auth.hasPermission('members.manage') },
        { href: '#/borrow', icon: 'fa-hand-holding-hand', label: 'Borrow / Issue', show: auth.hasPermission('borrowings.issue') },
        { href: '#/return', icon: 'fa-rotate-left', label: 'Return Books', show: auth.hasPermission('returns.process') },
        { href: '#/borrowings', icon: 'fa-clock-rotate-left', label: 'Borrowing History', show: auth.hasPermission('borrowings.view') },
        { href: '#/reservations', icon: 'fa-bookmark', label: 'Reservations', show: auth.hasPermission('reservations.view') },
      ],
    },
    {
      label: 'Finances & Inventory',
      items: [
        { href: '#/fines', icon: 'fa-file-invoice-dollar', label: 'Fines', show: auth.hasPermission('fines.view') },
        { href: '#/payments', icon: 'fa-credit-card', label: 'Payments', show: auth.hasPermission('payments.view') },
        { href: '#/inventory', icon: 'fa-boxes-stacked', label: 'Inventory & Audits', show: auth.hasPermission('inventory.manage') },
        { href: '#/reports', icon: 'fa-chart-column', label: 'Reports & Analytics', show: auth.hasPermission('reports.view') },
      ],
    },
    {
      label: 'Communication',
      items: [
        { href: '#/notifications', icon: 'fa-bell', label: 'Notifications', show: true },
        { href: '#/announcements', icon: 'fa-bullhorn', label: 'Announcements', show: true },
      ],
    },
    {
      label: 'Administration',
      items: [
        { href: '#/staff', icon: 'fa-user-shield', label: 'Staff & Logins', show: auth.hasPermission('staff.manage') },
        { href: '#/roles', icon: 'fa-key', label: 'Roles & Permissions', show: auth.hasPermission('roles.manage') },
        { href: '#/audit-logs', icon: 'fa-list-check', label: 'Audit Logs', show: auth.hasRole('super_admin') },
        { href: '#/settings', icon: 'fa-gear', label: 'Settings & Backups', show: auth.hasPermission('settings.manage') },
        { href: '#/profile', icon: 'fa-user-gear', label: 'My Profile', show: true },
      ],
    },
  ];

  const navEl = document.getElementById('sidebar-nav');
  navEl.innerHTML = navSections
    .map((sec) => {
      const visible = sec.items.filter((i) => i.show);
      if (!visible.length) return '';
      return `
        <div class="sidebar-section-label">${sec.label}</div>
        ${visible.map((i) => `<a class="sidebar-link" href="${i.href}"><i class="fa-solid ${i.icon}"></i><span>${i.label}</span></a>`).join('')}
      `;
    })
    .join('');

  // Mobile sidebar toggle
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    sidebar.classList.toggle('open');
    backdrop.classList.toggle('show');
  });
  backdrop.addEventListener('click', () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
  });

  // Logout
  document.getElementById('logout-btn').addEventListener('click', () => auth.logout());

  // Global search
  const gsInput = document.getElementById('global-search-input');
  const gsResults = document.getElementById('global-search-results');
  let gsTimer = null;
  gsInput.addEventListener('input', () => {
    clearTimeout(gsTimer);
    const q = gsInput.value.trim();
    if (q.length < 2) {
      gsResults.classList.add('d-none');
      return;
    }
    gsTimer = setTimeout(async () => {
      try {
        const res = await api.get(`/dashboard/search?q=${encodeURIComponent(q)}`);
        const { books, members, borrowings } = res.data;
        if (!books.length && !members.length && !borrowings.length) {
          gsResults.innerHTML = '<div class="p-3 small text-muted text-center">No matching records</div>';
        } else {
          gsResults.innerHTML = `
            ${books.length ? `<div class="px-3 py-1 bg-light small fw-bold text-muted">Books</div>${books.map((b) => `<a href="#/books/${b.id}" class="d-block px-3 py-2 text-decoration-none text-dark border-bottom small gs-link"><strong>${ui.esc(b.title)}</strong> <span class="text-muted">(${ui.esc(b.book_code)})</span></a>`).join('')}` : ''}
            ${members.length ? `<div class="px-3 py-1 bg-light small fw-bold text-muted">Members</div>${members.map((m) => `<a href="#/members/${m.id}" class="d-block px-3 py-2 text-decoration-none text-dark border-bottom small gs-link"><strong>${ui.esc(m.full_name)}</strong> <span class="text-muted">${ui.esc(m.membership_number)}</span></a>`).join('')}` : ''}
            ${borrowings.length ? `<div class="px-3 py-1 bg-light small fw-bold text-muted">Borrowings</div>${borrowings.map((br) => `<a href="#/borrowings" class="d-block px-3 py-2 text-decoration-none text-dark border-bottom small gs-link"><strong>${ui.esc(br.transaction_code)}</strong> — ${ui.esc(br.member_name)}</a>`).join('')}` : ''}
          `;
        }
        gsResults.classList.remove('d-none');
        gsResults.querySelectorAll('.gs-link').forEach((l) => {
          l.addEventListener('click', () => gsResults.classList.add('d-none'));
        });
      } catch (_err) {
        gsResults.classList.add('d-none');
      }
    }, 250);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.global-search-box')) {
      gsResults.classList.add('d-none');
    }
  });

  // Notification badge refresh
  async function refreshNotifications() {
    try {
      const res = await api.get('/notifications');
      const { notifications, unreadCount } = res.data;
      const badge = document.getElementById('notif-badge');
      if (unreadCount > 0) {
        badge.textContent = unreadCount > 99 ? '99+' : unreadCount;
        badge.classList.remove('d-none');
      } else {
        badge.classList.add('d-none');
      }
      const list = document.getElementById('notif-dropdown-list');
      list.innerHTML = notifications.slice(0, 6).length
        ? notifications
            .slice(0, 6)
            .map(
              (n) => `<a href="#/notifications" class="dropdown-item py-2 border-bottom text-wrap ${n.is_read ? '' : 'bg-light fw-semibold'}">
                <div class="small">${ui.esc(n.title)}</div>
                <div class="small text-muted">${ui.esc(n.message.slice(0, 80))}</div>
              </a>`
            )
            .join('')
        : '<div class="p-3 small text-muted text-center">No notifications</div>';
    } catch (_err) {
      // Ignore notification poll errors
    }
  }
  window.ALMS.refreshNotifications = refreshNotifications;
  refreshNotifications();
  setInterval(refreshNotifications, 60000);

  // Inactivity watcher & routing
  auth.startInactivityWatcher();
  window.addEventListener('hashchange', router.navigate);
  if (!window.location.hash) {
    window.location.hash = '#/dashboard';
  } else {
    router.navigate();
  }
});
