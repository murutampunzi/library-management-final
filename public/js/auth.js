(function () {
  function hasPermission(perm) {
    const user = window.ALMS.state.user;
    if (!user) return false;
    if (user.role === 'super_admin') return true;
    return Array.isArray(user.permissions) && user.permissions.includes(perm);
  }

  function hasRole(...roles) {
    const user = window.ALMS.state.user;
    return Boolean(user && roles.includes(user.role));
  }

  async function logout(reason = null) {
    try {
      await window.ALMS.api.post('/auth/logout', {});
    } catch (_err) {
      // Ignore logout API error
    }
    localStorage.removeItem('alms_token');
    localStorage.removeItem('alms_user');
    if (reason) {
      sessionStorage.setItem('alms_logout_reason', reason);
    }
    window.location.href = '/login.html';
  }

  function startInactivityWatcher() {
    const mins = parseInt(localStorage.getItem('alms_inactivity_minutes') || '30', 10);
    const maxIdleMs = Math.max(5, mins) * 60 * 1000;
    let lastActivity = Date.now();

    const bump = () => {
      lastActivity = Date.now();
    };
    ['mousemove', 'keydown', 'click', 'scroll'].forEach((evt) => {
      window.addEventListener(evt, bump, { passive: true });
    });

    setInterval(() => {
      if (Date.now() - lastActivity > maxIdleMs) {
        logout('Logged out automatically due to inactivity.');
      }
    }, 30000);
  }

  window.ALMS.auth = {
    hasPermission,
    hasRole,
    logout,
    startInactivityWatcher,
  };
})();
