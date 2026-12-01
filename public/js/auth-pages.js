document.addEventListener('DOMContentLoaded', async () => {
  // Load public branding on login page
  const titleEl = document.getElementById('library-name-title');
  const maintEl = document.getElementById('maintenance-alert');
  if (titleEl) {
    try {
      const res = await fetch('/api/settings/public');
      const json = await res.json();
      if (json.success && json.data) {
        if (json.data.library_name) titleEl.textContent = json.data.library_name;
        if (json.data.maintenance_mode && maintEl) {
          maintEl.textContent = json.data.maintenance_message || 'System is currently in maintenance mode (Super Admin login only).';
          maintEl.classList.remove('d-none');
        }
      }
    } catch (_err) {
      // Ignore branding fetch errors
    }
  }

  // Toggle password visibility
  const toggleBtn = document.getElementById('toggle-password');
  const passwordInput = document.getElementById('password');
  if (toggleBtn && passwordInput) {
    toggleBtn.addEventListener('click', () => {
      const isPass = passwordInput.type === 'password';
      passwordInput.type = isPass ? 'text' : 'password';
      toggleBtn.innerHTML = isPass ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-eye"></i>';
    });
  }

  // Quick demo fill buttons
  document.querySelectorAll('.quick-login-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('identifier').value = btn.dataset.user;
      document.getElementById('password').value = btn.dataset.pass;
    });
  });

  // Login form
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('auth-error');
      const btn = document.getElementById('login-submit-btn');
      errBox.classList.add('d-none');
      btn.disabled = true;

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: document.getElementById('identifier').value.trim(),
            password: document.getElementById('password').value,
            rememberMe: document.getElementById('remember-me').checked,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || 'Login failed.');
        }

        localStorage.setItem('alms_token', data.data.token);
        localStorage.setItem('alms_user', JSON.stringify(data.data.user));
        localStorage.setItem('alms_inactivity_minutes', String(data.data.inactivityTimeoutMinutes || 30));
        window.location.href = '/index.html#/dashboard';
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('d-none');
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Student self-registration form
  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('auth-error');
      const okBox = document.getElementById('auth-success');
      const btn = document.getElementById('register-submit-btn');
      errBox.classList.add('d-none');
      okBox.classList.add('d-none');

      const pw = document.getElementById('password').value;
      const confirmPw = document.getElementById('reg-confirm-password').value;
      if (pw.length < 8) {
        errBox.textContent = 'Password must be at least 8 characters long.';
        errBox.classList.remove('d-none');
        return;
      }
      if (pw !== confirmPw) {
        errBox.textContent = 'Passwords do not match.';
        errBox.classList.remove('d-none');
        return;
      }

      btn.disabled = true;
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: document.getElementById('reg-fullname').value.trim(),
            email: document.getElementById('reg-email').value.trim(),
            username: document.getElementById('reg-username').value.trim() || undefined,
            phone: document.getElementById('reg-phone').value.trim() || undefined,
            gender: document.getElementById('reg-gender').value || undefined,
            date_of_birth: document.getElementById('reg-dob').value || undefined,
            address: document.getElementById('reg-address').value.trim() || undefined,
            password: pw,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.message || 'Registration failed.');
        }

        localStorage.setItem('alms_token', data.data.token);
        localStorage.setItem('alms_user', JSON.stringify(data.data.user));
        localStorage.setItem('alms_inactivity_minutes', String(data.data.inactivityTimeoutMinutes || 30));
        okBox.textContent = `Account created! Membership #: ${data.data.user.membership_number}. Redirecting to your dashboard...`;
        okBox.classList.remove('d-none');
        setTimeout(() => {
          window.location.href = '/index.html#/dashboard';
        }, 700);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('d-none');
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Forgot password form
  const forgotForm = document.getElementById('forgot-form');
  if (forgotForm) {
    forgotForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('auth-error');
      const okBox = document.getElementById('auth-success');
      errBox.classList.add('d-none');
      okBox.classList.add('d-none');

      try {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: document.getElementById('email').value.trim() }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'Request failed.');

        okBox.innerHTML = data.message;
        if (data.data?.devResetUrl) {
          okBox.innerHTML += `<div class="mt-2 pt-2 border-top"><strong>Development Reset Link:</strong> <a href="${data.data.devResetUrl}">Click here to reset password</a></div>`;
        }
        okBox.classList.remove('d-none');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('d-none');
      }
    });
  }

  // Reset password form
  const resetForm = document.getElementById('reset-form');
  if (resetForm) {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenParam = urlParams.get('token');
    if (tokenParam) {
      document.getElementById('token').value = tokenParam;
    }

    const toggleNew = document.getElementById('toggle-new-password');
    const newPassEl = document.getElementById('new-password');
    if (toggleNew && newPassEl) {
      toggleNew.addEventListener('click', () => {
        const isPass = newPassEl.type === 'password';
        newPassEl.type = isPass ? 'text' : 'password';
      });
    }

    resetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('auth-error');
      const okBox = document.getElementById('auth-success');
      errBox.classList.add('d-none');
      okBox.classList.add('d-none');

      const p1 = document.getElementById('new-password').value;
      const p2 = document.getElementById('confirm-password').value;
      if (p1 !== p2) {
        errBox.textContent = 'Passwords do not match.';
        errBox.classList.remove('d-none');
        return;
      }

      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: document.getElementById('token').value.trim(),
            password: p1,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'Reset failed.');
        okBox.innerHTML = `${data.message} <a href="/login.html" class="fw-bold ms-1">Sign In now</a>`;
        okBox.classList.remove('d-none');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('d-none');
      }
    });
  }
});
