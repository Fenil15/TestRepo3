// Shared admin utilities: API client, auth gate, topbar, toasts, formatting.
(function () {
  'use strict';

  async function api(path, options = {}) {
    const opts = { credentials: 'same-origin', headers: {}, ...options };
    if (opts.body && typeof opts.body !== 'string') {
      opts.body = JSON.stringify(opts.body);
      opts.headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(path, opts);
    let data = null;
    const type = res.headers.get('content-type') || '';
    if (type.includes('application/json')) data = await res.json();
    if (res.status === 401 && !path.startsWith('/api/auth/login')) {
      const next = encodeURIComponent(location.pathname);
      location.href = 'login.html?next=' + next;
      throw new ApiError('Signed out', 401, null);
    }
    if (!res.ok) {
      throw new ApiError((data && data.error) || 'Request failed', res.status, data);
    }
    return data;
  }

  class ApiError extends Error {
    constructor(message, status, data) {
      super(message);
      this.status = status;
      this.data = data;
    }
  }

  // Resolves with { user, permissions }; redirects to login when signed out.
  function requireSession() {
    return api('/api/auth/me');
  }

  function initials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2)
      .map((p) => p[0].toUpperCase()).join('') || '?';
  }

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const child of children) {
      if (child == null) continue;
      node.append(child);
    }
    return node;
  }

  function renderTopbar(session, active) {
    const bar = document.querySelector('.topbar');
    if (!bar) return;
    bar.textContent = '';
    bar.append(el('a', { class: 'brand', href: 'index.html', text: 'Acme Admin' }));

    const nav = el('nav', { 'aria-label': 'Admin' });
    const links = [];
    if (session.permissions.includes('analytics.view')) links.push(['dashboard.html', 'Dashboard']);
    if (session.permissions.includes('users.view')) links.push(['users.html', 'Users']);
    for (const [href, label] of links) {
      const a = el('a', { href, text: label });
      if (href === active) a.setAttribute('aria-current', 'page');
      nav.append(a);
    }
    bar.append(nav, el('div', { class: 'spacer' }));

    const who = el('div', { class: 'who' },
      el('div', { class: 'name', text: session.user.name }),
      el('div', { class: 'role-line', text: roleLabel(session.user.role) }));
    bar.append(el('div', { class: 'user-chip' },
      who,
      el('span', { class: 'avatar', 'aria-hidden': 'true', text: initials(session.user.name) }),
      el('button', {
        class: 'btn', type: 'button', text: 'Sign out',
        onclick: async () => {
          await api('/api/auth/logout', { method: 'POST' });
          location.href = 'login.html';
        },
      })));
  }

  const ROLE_LABELS = { admin: 'Admin', manager: 'Manager', analyst: 'Analyst', member: 'Member' };
  function roleLabel(role) {
    return ROLE_LABELS[role] || role;
  }

  function toast(message, kind) {
    let host = document.getElementById('toasts');
    if (!host) {
      host = el('div', { id: 'toasts' });
      document.body.append(host);
    }
    const node = el('div', {
      class: 'toast' + (kind === 'error' ? ' error' : ''),
      role: 'status', text: message,
    });
    host.append(node);
    setTimeout(() => node.remove(), 4200);
  }

  const numFmt = new Intl.NumberFormat();
  function fmtNum(n) { return numFmt.format(n); }
  function fmtDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }
  function fmtDayKey(key) {
    return new Date(key + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  function debounce(fn, ms) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  window.Admin = {
    api, ApiError, requireSession, renderTopbar, roleLabel,
    toast, el, fmtNum, fmtDate, fmtDayKey, debounce, initials,
  };
})();
