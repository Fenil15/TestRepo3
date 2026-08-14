// User management page: list with search/sort/pagination, CRUD modals,
// CSV/JSON import & export. All rendering via textContent — no innerHTML.
(function () {
  'use strict';
  const { api, el, toast, fmtDate, debounce, roleLabel, initials } = Admin;

  const state = {
    search: '', role: '', status: '',
    sort: 'createdAt', order: 'desc',
    page: 1, pageSize: 10,
  };
  let session = null;
  let roles = [];
  let statuses = [];
  let can = () => false;

  const $ = (id) => document.getElementById(id);

  init().catch((err) => {
    if (err.status !== 401) toast(err.message, 'error');
  });

  async function init() {
    session = await Admin.requireSession();
    can = (p) => session.permissions.includes(p);
    Admin.renderTopbar(session, 'users.html');

    if (!can('users.view')) {
      $('no-access').hidden = false;
      return;
    }
    $('page').hidden = false;

    const meta = await api('/api/roles');
    roles = meta.roles;
    statuses = meta.statuses;
    fillFilters();
    wireToolbar();
    wireTable();
    wireUserModal();
    wireImport();
    await loadUsers();
  }

  // ---- filters & toolbar ----------------------------------------------

  function fillFilters() {
    for (const r of roles) {
      $('role-filter').append(el('option', { value: r.key, text: r.label }));
      $('f-role').append(el('option', { value: r.key, text: r.label }));
    }
    for (const s of statuses) {
      const label = s[0].toUpperCase() + s.slice(1);
      $('status-filter').append(el('option', { value: s, text: label }));
      $('f-status').append(el('option', { value: s, text: label }));
    }
  }

  function wireToolbar() {
    $('search').addEventListener('input', debounce(() => {
      state.search = $('search').value;
      state.page = 1;
      loadUsers();
    }, 250));
    $('role-filter').addEventListener('change', () => {
      state.role = $('role-filter').value;
      state.page = 1;
      loadUsers();
    });
    $('status-filter').addEventListener('change', () => {
      state.status = $('status-filter').value;
      state.page = 1;
      loadUsers();
    });
    $('page-size').addEventListener('change', () => {
      state.pageSize = Number($('page-size').value);
      state.page = 1;
      loadUsers();
    });

    if (can('users.create')) $('add-btn').hidden = false;
    $('add-btn').addEventListener('click', () => openUserModal(null));

    if (can('users.export')) $('export-wrap').hidden = false;
    const menu = $('export-menu');
    $('export-btn').addEventListener('click', () => {
      menu.hidden = !menu.hidden;
      $('export-btn').setAttribute('aria-expanded', String(!menu.hidden));
    });
    document.addEventListener('click', (e) => {
      if (!$('export-wrap').contains(e.target)) menu.hidden = true;
    });
    menu.querySelectorAll('button[data-format]').forEach((btn) => {
      btn.addEventListener('click', () => {
        menu.hidden = true;
        const params = filterParams();
        params.set('format', btn.dataset.format);
        // Navigation download; the endpoint responds with Content-Disposition.
        location.href = '/api/users/export?' + params.toString();
      });
    });

    if (can('users.import')) $('import-btn').hidden = false;
    $('import-btn').addEventListener('click', () => {
      $('import-file').value = '';
      $('import-error').textContent = '';
      $('import-report').textContent = '';
      $('import-run').disabled = true;
      $('import-modal').showModal();
    });
  }

  function filterParams() {
    const params = new URLSearchParams();
    if (state.search) params.set('search', state.search);
    if (state.role) params.set('role', state.role);
    if (state.status) params.set('status', state.status);
    params.set('sort', state.sort);
    params.set('order', state.order);
    return params;
  }

  // ---- table -------------------------------------------------------------

  function wireTable() {
    document.querySelectorAll('th[data-sort]').forEach((th) => {
      th.querySelector('button.sort').addEventListener('click', () => {
        const key = th.dataset.sort;
        if (state.sort === key) {
          state.order = state.order === 'asc' ? 'desc' : 'asc';
        } else {
          state.sort = key;
          state.order = key === 'createdAt' || key === 'lastActiveAt' ? 'desc' : 'asc';
        }
        state.page = 1;
        loadUsers();
      });
    });
  }

  async function loadUsers() {
    const params = filterParams();
    params.set('page', state.page);
    params.set('pageSize', state.pageSize);
    let data;
    try {
      data = await api('/api/users?' + params.toString());
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    renderSortIndicators();
    renderRows(data.users);
    renderPager(data);
    $('user-count-sub').textContent =
      `${data.total.toLocaleString()} account${data.total === 1 ? '' : 's'} · manage roles and access.`;
  }

  function renderSortIndicators() {
    document.querySelectorAll('th[data-sort]').forEach((th) => {
      if (th.dataset.sort === state.sort) {
        th.setAttribute('aria-sort', state.order === 'asc' ? 'ascending' : 'descending');
        th.querySelector('.arrow').textContent = state.order === 'asc' ? '▲' : '▼';
      } else {
        th.removeAttribute('aria-sort');
      }
    });
  }

  function renderRows(users) {
    const tbody = $('rows');
    tbody.textContent = '';
    $('empty').hidden = users.length > 0;

    for (const u of users) {
      const tr = document.createElement('tr');

      tr.append(el('td', {},
        el('div', { class: 'cell-user' },
          el('span', { class: 'avatar', 'aria-hidden': 'true', text: initials(u.name) }),
          el('div', {},
            el('div', { class: 'nm', text: u.name }),
            el('div', { class: 'em', text: u.email })))));

      tr.append(el('td', {}, el('span', { class: `badge role-${u.role}` },
        el('span', { class: 'dot', 'aria-hidden': 'true' }), roleLabel(u.role))));

      tr.append(el('td', {}, el('span', { class: `badge st-${u.status}` },
        el('span', { class: 'dot', 'aria-hidden': 'true' }),
        u.status[0].toUpperCase() + u.status.slice(1))));

      tr.append(el('td', { class: 'col-created num', text: fmtDate(u.createdAt) }));
      tr.append(el('td', { class: 'col-active num', text: fmtDate(u.lastActiveAt) }));

      const actions = el('td', { class: 'actions' });
      const adminLocked = u.role === 'admin' && session.user.role !== 'admin';
      if (can('users.edit') && !adminLocked) {
        actions.append(el('button', {
          class: 'btn', type: 'button', text: 'Edit',
          onclick: () => openUserModal(u),
        }));
      }
      if (can('users.delete') && u.id !== session.user.id && !adminLocked) {
        actions.append(' ', el('button', {
          class: 'btn danger', type: 'button', text: 'Delete',
          onclick: () => confirmDelete(u),
        }));
      }
      tr.append(actions);
      tbody.append(tr);
    }
  }

  function renderPager(data) {
    const from = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
    const to = Math.min(data.page * data.pageSize, data.total);
    $('range-label').textContent = `${from}–${to} of ${data.total.toLocaleString()}`;

    const pages = $('pages');
    pages.textContent = '';
    const btn = (label, page, opts = {}) => el('button', {
      class: 'btn', type: 'button', text: label,
      disabled: opts.disabled ? '' : null,
      'aria-current': opts.current ? 'page' : null,
      onclick: () => {
        state.page = page;
        loadUsers();
      },
    });
    pages.append(btn('‹', data.page - 1, { disabled: data.page <= 1 }));

    // Window of page numbers: first, last, and neighbours of the current page.
    const nums = new Set([1, data.totalPages, data.page - 1, data.page, data.page + 1]);
    let prev = 0;
    for (const n of [...nums].filter((n) => n >= 1 && n <= data.totalPages).sort((a, b) => a - b)) {
      if (prev && n - prev > 1) pages.append(el('span', { style: 'align-self:center;color:var(--muted)', text: '…' }));
      pages.append(btn(String(n), n, { current: n === data.page }));
      prev = n;
    }
    pages.append(btn('›', data.page + 1, { disabled: data.page >= data.totalPages }));
  }

  // ---- create / edit modal ------------------------------------------------

  let editing = null;

  function wireUserModal() {
    const dialog = $('user-modal');
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    $('f-role').addEventListener('change', updateRoleHint);
    $('user-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrors();
      const body = {
        name: $('f-name').value,
        email: $('f-email').value,
        role: $('f-role').value,
        status: $('f-status').value,
      };
      if ($('f-password').value) body.password = $('f-password').value;
      $('user-save').disabled = true;
      try {
        if (editing) {
          await api('/api/users/' + editing.id, { method: 'PATCH', body });
          toast('User updated');
        } else {
          await api('/api/users', { method: 'POST', body });
          toast('User created');
        }
        dialog.close();
        await loadUsers();
      } catch (err) {
        if (err.status === 422 && err.data && err.data.errors) showErrors(err.data.errors);
        else toast(err.message, 'error');
      } finally {
        $('user-save').disabled = false;
      }
    });
  }

  function updateRoleHint() {
    const role = roles.find((r) => r.key === $('f-role').value);
    $('role-hint').textContent = role ? role.description : '';
  }

  function clearErrors() {
    document.querySelectorAll('#user-form .err').forEach((p) => { p.textContent = ''; });
    document.querySelectorAll('#user-form .field').forEach((f) => f.removeAttribute('aria-invalid'));
  }

  function showErrors(errors) {
    for (const [field, message] of Object.entries(errors)) {
      const p = document.querySelector(`#user-form .err[data-for="${field}"]`);
      if (p) p.textContent = message;
      const input = document.getElementById('f-' + field);
      if (input) input.setAttribute('aria-invalid', 'true');
    }
  }

  function openUserModal(user) {
    editing = user;
    clearErrors();
    $('user-modal-title').textContent = user ? 'Edit user' : 'Add user';
    $('f-name').value = user ? user.name : '';
    $('f-email').value = user ? user.email : '';
    $('f-role').value = user ? user.role : 'member';
    $('f-status').value = user ? user.status : 'active';
    $('f-password').value = '';
    // Only admins may grant the admin role.
    const adminOption = $('f-role').querySelector('option[value="admin"]');
    if (adminOption) adminOption.disabled = session.user.role !== 'admin' && (!user || user.role !== 'admin');
    updateRoleHint();
    $('user-modal').showModal();
  }

  // ---- delete --------------------------------------------------------------

  function confirmDelete(user) {
    $('confirm-text').textContent =
      `Delete ${user.name} (${user.email})? This permanently removes the account and its activity history.`;
    const dialog = $('confirm-modal');
    const btn = $('confirm-delete');
    const handler = async () => {
      btn.disabled = true;
      try {
        await api('/api/users/' + user.id, { method: 'DELETE' });
        toast('User deleted');
        dialog.close();
        await loadUsers();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.removeEventListener('click', handler);
      }
    };
    btn.addEventListener('click', handler);
    dialog.querySelector('[data-close]').onclick = () => {
      btn.removeEventListener('click', handler);
      dialog.close();
    };
    dialog.showModal();
  }

  // ---- import ---------------------------------------------------------------

  function wireImport() {
    const dialog = $('import-modal');
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    let rows = null;

    $('import-file').addEventListener('change', async () => {
      $('import-error').textContent = '';
      $('import-report').textContent = '';
      rows = null;
      $('import-run').disabled = true;
      const file = $('import-file').files[0];
      if (!file) return;
      try {
        const text = await file.text();
        rows = file.name.toLowerCase().endsWith('.json') || text.trimStart().startsWith('[')
          ? parseJsonRows(text)
          : parseCsvRows(text);
        if (!rows.length) throw new Error('No rows found in file');
        $('import-report').textContent = `${rows.length} row${rows.length === 1 ? '' : 's'} ready to import.`;
        $('import-run').disabled = false;
      } catch (err) {
        $('import-error').textContent = err.message;
      }
    });

    $('import-run').addEventListener('click', async () => {
      if (!rows) return;
      $('import-run').disabled = true;
      const mode = document.querySelector('input[name="import-mode"]:checked').value;
      try {
        const report = await api('/api/users/import', { method: 'POST', body: { rows, mode } });
        const lines = [
          `Created: ${report.created} · Updated: ${report.updated} · Skipped: ${report.skipped}`,
        ];
        for (const e of report.errors.slice(0, 8)) lines.push(`Row ${e.row}: ${e.error}`);
        if (report.errors.length > 8) lines.push(`…and ${report.errors.length - 8} more errors`);
        $('import-report').textContent = lines.join('\n');
        if (report.created || report.updated) {
          toast(`Imported ${report.created + report.updated} user${report.created + report.updated === 1 ? '' : 's'}`);
          await loadUsers();
        }
      } catch (err) {
        $('import-error').textContent = err.message;
      } finally {
        $('import-run').disabled = false;
      }
    });
  }

  function parseJsonRows(text) {
    const data = JSON.parse(text);
    if (!Array.isArray(data)) throw new Error('JSON file must contain an array of users');
    return data.map((r) => ({ name: r.name, email: r.email, role: r.role, status: r.status }));
  }

  // RFC-4180-ish CSV parser: quoted fields, escaped quotes, CRLF.
  function parseCsvRows(text) {
    const records = [];
    let field = '';
    let record = [];
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
        } else field += c;
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === ',') {
        record.push(field); field = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        record.push(field); field = '';
        if (record.some((f) => f.trim() !== '')) records.push(record);
        record = [];
      } else field += c;
    }
    record.push(field);
    if (record.some((f) => f.trim() !== '')) records.push(record);

    if (records.length < 2) throw new Error('CSV needs a header row and at least one data row');
    const header = records[0].map((h) => h.trim().toLowerCase());
    const idx = {
      name: header.indexOf('name'),
      email: header.indexOf('email'),
      role: header.indexOf('role'),
      status: header.indexOf('status'),
    };
    if (idx.name === -1 || idx.email === -1) {
      throw new Error('CSV must include "name" and "email" columns');
    }
    return records.slice(1).map((r) => ({
      name: r[idx.name],
      email: r[idx.email],
      role: idx.role === -1 ? undefined : r[idx.role],
      status: idx.status === -1 ? undefined : r[idx.status],
    }));
  }
})();
