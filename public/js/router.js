(function () {
  function parseHash() {
    const raw = (window.location.hash || '#/dashboard').slice(1);
    const [pathPart, queryPart] = raw.split('?');
    const query = {};
    if (queryPart) {
      new URLSearchParams(queryPart).forEach((v, k) => {
        query[k] = v;
      });
    }
    return { path: pathPart || '/dashboard', query };
  }

  function resolveRoute(path) {
    const { pages, state } = window.ALMS;
    const role = state.user?.role;

    if (path === '/dashboard' || path === '/') {
      if (role === 'super_admin') return { handler: pages.dashboardAdmin, nav: '/dashboard' };
      if (role === 'librarian') return { handler: pages.dashboardLibrarian, nav: '/dashboard' };
      return { handler: pages.dashboardMember, nav: '/dashboard' };
    }
    if (path === '/librarian-dashboard') return { handler: pages.dashboardLibrarian, nav: '/librarian-dashboard' };
    if (path === '/books') return { handler: pages.books, nav: '/books' };
    if (path === '/books/add') return { handler: pages.bookForm, nav: '/books' };
    if (/^\/books\/\d+$/.test(path)) return { handler: pages.bookDetails, params: { id: path.split('/')[2] }, nav: '/books' };
    if (path === '/categories') return { handler: pages.categories, nav: '/categories' };
    if (path === '/authors') return { handler: pages.authors, nav: '/authors' };
    if (path === '/publishers') return { handler: pages.publishers, nav: '/publishers' };
    if (path === '/members') return { handler: pages.members, nav: '/members' };
    if (path === '/members/register') return { handler: pages.memberRegister, nav: '/members' };
    if (/^\/members\/\d+$/.test(path)) return { handler: pages.memberProfile, params: { id: path.split('/')[2] }, nav: '/members' };
    if (path === '/borrow') return { handler: pages.borrowBooks, nav: '/borrow' };
    if (path === '/return') return { handler: pages.returnBooks, nav: '/return' };
    if (path === '/borrowings') return { handler: pages.borrowingHistory, nav: '/borrowings' };
    if (path === '/reservations') return { handler: pages.reservations, nav: '/reservations' };
    if (path === '/fines') return { handler: pages.fines, nav: '/fines' };
    if (path === '/payments') return { handler: pages.payments, nav: '/payments' };
    if (path === '/inventory') return { handler: pages.inventory, nav: '/inventory' };
    if (path === '/notifications') return { handler: pages.notifications, nav: '/notifications' };
    if (path === '/announcements') return { handler: pages.announcements, nav: '/announcements' };
    if (path === '/reports') return { handler: pages.reports, nav: '/reports' };
    if (path === '/staff') return { handler: pages.staff, nav: '/staff' };
    if (path === '/roles') return { handler: pages.roles, nav: '/roles' };
    if (path === '/audit-logs') return { handler: pages.auditLogs, nav: '/audit-logs' };
    if (path === '/settings') return { handler: pages.settings, nav: '/settings' };
    if (path === '/profile') return { handler: pages.profile, nav: '/profile' };

    return null;
  }

  async function navigate() {
    const container = document.getElementById('app-content');
    const { path, query } = parseHash();
    const match = resolveRoute(path);

    // Highlight active sidebar item
    document.querySelectorAll('.sidebar-link').forEach((a) => {
      a.classList.toggle('active', a.getAttribute('href') === `#${match?.nav || path}`);
    });

    // Close mobile sidebar drawer
    document.getElementById('app-sidebar')?.classList.remove('open');
    document.getElementById('sidebar-backdrop')?.classList.remove('show');

    if (!match || !match.handler) {
      container.innerHTML = `<div class="alert alert-warning">Page not found: <code>${window.ALMS.ui.esc(path)}</code></div>`;
      return;
    }

    window.ALMS.ui.showLoading(true);
    try {
      await match.handler(container, { ...(match.params || {}), ...query });
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger"><i class="fa-solid fa-circle-exclamation me-2"></i>${window.ALMS.ui.esc(err.message)}</div>`;
    } finally {
      window.ALMS.ui.showLoading(false);
    }
  }

  window.ALMS.router = { navigate };
})();
