window.ALMS = window.ALMS || { pages: {}, state: { user: null, settings: {} } };

(function () {
  function getToken() {
    return localStorage.getItem('alms_token') || '';
  }

  async function request(method, url, body = null, isFormData = false) {
    const headers = {};
    const token = getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    if (!isFormData && body !== null) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(`/api${url}`, {
      method,
      headers,
      body: body === null ? undefined : isFormData ? body : JSON.stringify(body),
    });

    if (res.status === 401) {
      localStorage.removeItem('alms_token');
      localStorage.removeItem('alms_user');
      if (!window.location.pathname.endsWith('login.html')) {
        window.location.href = '/login.html';
      }
      throw new Error('Session expired. Please sign in again.');
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.message || `Request failed (${res.status})`);
    }
    return data;
  }

  async function download(url, filename) {
    const token = getToken();
    const res = await fetch(`/api${url}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || 'Download failed');
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  }

  window.ALMS.api = {
    get: (url) => request('GET', url),
    post: (url, body) => request('POST', url, body),
    put: (url, body) => request('PUT', url, body),
    patch: (url, body) => request('PATCH', url, body),
    delete: (url) => request('DELETE', url),
    upload: (method, url, formData) => request(method, url, formData, true),
    download,
  };
})();
