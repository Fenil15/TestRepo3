// Analytics dashboard: KPI stat tiles + charts, scoped by one shared
// date-range + role filter row (filters scope everything below them).
(function () {
  'use strict';
  const { api, el, toast, fmtNum, fmtDayKey, roleLabel } = Admin;

  const $ = (id) => document.getElementById(id);
  const DAY_MS = 86400000;

  const ROLE_COLORS = {
    admin: 'var(--series-1)',
    manager: 'var(--series-2)',
    analyst: 'var(--series-3)',
    member: 'var(--series-4)',
  };
  const STATUS_META = {
    active: { label: 'Active', color: 'var(--status-good)' },
    invited: { label: 'Invited', color: 'var(--status-warning)' },
    suspended: { label: 'Suspended', color: 'var(--status-critical)' },
  };

  const state = { days: 30, from: null, to: null, label: 'Last 30 days', role: '' };

  init().catch((err) => {
    if (err.status !== 401) toast(err.message, 'error');
  });

  async function init() {
    const session = await Admin.requireSession();
    Admin.renderTopbar(session, 'dashboard.html');
    if (!session.permissions.includes('analytics.view')) {
      $('no-access').hidden = false;
      return;
    }
    $('page').hidden = false;

    const meta = await api('/api/roles').catch(() => null);
    if (meta) {
      for (const r of meta.roles) $('role-scope').append(el('option', { value: r.key, text: r.label }));
    }
    wireFilters();
    await refresh();
  }

  // ---- filters ---------------------------------------------------------

  function dayKey(t) {
    return new Date(t).toISOString().slice(0, 10);
  }

  function rangeParams() {
    const params = new URLSearchParams();
    if (state.from && state.to) {
      params.set('from', state.from);
      params.set('to', state.to);
    } else {
      const today = Date.now();
      params.set('from', dayKey(today - (state.days - 1) * DAY_MS));
      params.set('to', dayKey(today));
    }
    if (state.role) params.set('role', state.role);
    return params;
  }

  function wireFilters() {
    const menu = $('range-menu');
    const btn = $('range-btn');
    btn.addEventListener('click', () => {
      menu.hidden = !menu.hidden;
      btn.setAttribute('aria-expanded', String(!menu.hidden));
    });
    document.addEventListener('click', (e) => {
      if (!btn.parentElement.contains(e.target)) menu.hidden = true;
    });

    menu.querySelectorAll('button[data-days]').forEach((row) => {
      row.addEventListener('click', () => {
        menu.querySelectorAll('button[data-days]').forEach((r) => r.removeAttribute('aria-checked'));
        row.setAttribute('aria-checked', 'true');
        state.days = Number(row.dataset.days);
        state.from = state.to = null;
        state.label = row.querySelector('span').textContent;
        btn.textContent = state.label + ' ▾';
        menu.hidden = true;
        refresh();
      });
    });

    $('custom-apply').addEventListener('click', () => {
      const from = $('custom-from').value;
      const to = $('custom-to').value;
      if (!from || !to) return;
      state.from = from <= to ? from : to;
      state.to = from <= to ? to : from;
      state.label = `${fmtDayKey(state.from)} – ${fmtDayKey(state.to)}`;
      menu.querySelectorAll('button[data-days]').forEach((r) => r.removeAttribute('aria-checked'));
      btn.textContent = state.label + ' ▾';
      menu.hidden = true;
      refresh();
    });

    $('role-scope').addEventListener('change', () => {
      state.role = $('role-scope').value;
      refresh();
    });
  }

  // ---- data + render -----------------------------------------------------

  async function refresh() {
    document.querySelectorAll('.chart-box').forEach((b) => b.classList.add('loading'));
    try {
      const params = rangeParams().toString();
      const [summary, series] = await Promise.all([
        api('/api/analytics/summary?' + params),
        api('/api/analytics/timeseries?' + params),
      ]);
      render(summary, series);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      document.querySelectorAll('.chart-box').forEach((b) => b.classList.remove('loading'));
    }
  }

  function render(summary, series) {
    const scope = state.role ? ` · ${roleLabel(state.role)} accounts only` : '';
    $('range-sub').textContent =
      `${fmtDayKey(summary.range.from)} – ${fmtDayKey(summary.range.to)} · compared with the previous ${summary.range.days} days${scope}`;

    renderKpis(summary, series);
    renderTimeseriesCharts(summary, series);
    renderBreakdowns(summary);
  }

  // ---- KPI tiles -------------------------------------------------------

  function deltaNode(current, previous, { percent = false } = {}) {
    if (previous == null || current == null) return el('span', { class: 'delta flat', text: '—' });
    const diff = current - previous;
    let text;
    if (percent) {
      text = `${diff >= 0 ? '+' : '−'}${Math.abs(diff * 100).toFixed(1)} pts`;
    } else if (previous > 0) {
      text = `${diff >= 0 ? '+' : '−'}${Math.abs((diff / previous) * 100).toFixed(0)}%`;
    } else {
      text = `${diff >= 0 ? '+' : '−'}${fmtNum(Math.abs(diff))}`;
    }
    const dir = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';
    const arrow = diff > 0 ? '↑ ' : diff < 0 ? '↓ ' : '';
    return el('span', { class: 'delta ' + dir, text: arrow + text });
  }

  function tile({ label, value, delta, spark, title }) {
    const t = el('div', { class: 'card stat-tile', title: title || null },
      el('div', { class: 'label', text: label }),
      el('div', { class: 'value-row' },
        el('span', { class: 'value', text: value }),
        delta || null,
        el('span', { class: 'vs', text: 'vs prev. period' })));
    if (spark && spark.length > 1) {
      const box = el('div', { class: 'spark', 'aria-hidden': 'true' });
      t.append(box);
      requestAnimationFrame(() => Charts.sparkline(box, spark));
    }
    return t;
  }

  function renderKpis(summary, series) {
    const cur = summary.current;
    const prev = summary.previous;
    const pts = series.points;

    // Total users at the end of each bucket = start-of-range total + running new signups.
    const totalAtStart = cur.totalUsers - pts.reduce((s, p) => s + p.newUsers, 0);
    let running = totalAtStart;
    const totalSpark = pts.map((p) => (running += p.newUsers));

    const kpis = $('kpis');
    kpis.textContent = '';
    kpis.append(
      tile({
        label: 'Total users',
        value: fmtNum(cur.totalUsers),
        delta: deltaNode(cur.totalUsers, prev.totalUsers),
        spark: totalSpark,
      }),
      tile({
        label: 'New users',
        value: fmtNum(cur.newUsers),
        delta: deltaNode(cur.newUsers, prev.newUsers),
        spark: pts.map((p) => p.newUsers),
      }),
      tile({
        label: 'Active users',
        value: fmtNum(cur.activeUsers),
        delta: deltaNode(cur.activeUsers, prev.activeUsers),
        spark: pts.map((p) => p.activeUsers),
        title: 'Users with at least one active day in the period',
      }),
      tile({
        label: 'Retention',
        value: cur.retention == null ? '—' : Math.round(cur.retention * 100) + '%',
        delta: deltaNode(cur.retention, prev.retention, { percent: true }),
        title: `Share of the ${fmtNum(cur.existingBefore)} users who existed before the period that returned during it`,
      }));
  }

  // ---- time-series charts ----------------------------------------------

  function bucketLabel(p, bucketDays) {
    return bucketDays === 1 ? fmtDayKey(p.from) : `${fmtDayKey(p.from)} – ${fmtDayKey(p.to)}`;
  }

  function renderTimeseriesCharts(summary, series) {
    const pts = series.points;
    const bucketNoun = series.bucketDays === 1 ? 'day' : `${series.bucketDays}-day bucket`;
    $('new-users-sub').textContent = `Sign-ups per ${bucketNoun}`;
    $('active-users-sub').textContent = `Distinct users active per ${bucketNoun}`;

    const points = pts.map((p) => ({ label: bucketLabel(p, series.bucketDays) }));
    Charts.line($('chart-new'), {
      points,
      series: [{ name: 'New users', color: 'var(--series-1)', values: pts.map((p) => p.newUsers) }],
      ariaLabel: 'New users over time',
    });
    Charts.line($('chart-active'), {
      points,
      series: [{ name: 'Active users', color: 'var(--series-1)', values: pts.map((p) => p.activeUsers) }],
      ariaLabel: 'Active users over time',
    });

    fillTable($('table-new'), ['Period', 'New users'],
      pts.map((p) => [bucketLabel(p, series.bucketDays), fmtNum(p.newUsers)]));
    fillTable($('table-active'), ['Period', 'Active users'],
      pts.map((p) => [bucketLabel(p, series.bucketDays), fmtNum(p.activeUsers)]));
  }

  // ---- breakdown bars ---------------------------------------------------

  function renderBreakdowns(summary) {
    const roleSegs = Object.entries(summary.roleBreakdown).map(([key, value]) => ({
      label: roleLabel(key), value, color: ROLE_COLORS[key] || 'var(--muted)',
    }));
    Charts.stackedBar($('chart-roles'), {
      segments: roleSegs, title: 'Users by role', ariaLabel: 'Users by role',
    });
    fillLegend($('legend-roles'), roleSegs);
    fillTable($('table-roles'), ['Role', 'Users'],
      roleSegs.map((s) => [s.label, fmtNum(s.value)]));

    const statusSegs = Object.entries(summary.statusBreakdown).map(([key, value]) => ({
      label: STATUS_META[key].label, value, color: STATUS_META[key].color,
    }));
    Charts.stackedBar($('chart-status'), {
      segments: statusSegs, title: 'Users by status', ariaLabel: 'Users by status',
    });
    fillLegend($('legend-status'), statusSegs);
    fillTable($('table-status'), ['Status', 'Users'],
      statusSegs.map((s) => [s.label, fmtNum(s.value)]));
  }

  function fillLegend(host, segments) {
    host.textContent = '';
    for (const s of segments) {
      const swatch = el('span', { class: 'swatch', 'aria-hidden': 'true' });
      swatch.style.background = s.color;
      host.append(el('span', { class: 'key' }, swatch,
        el('span', { text: s.label + ' ' }),
        el('span', { class: 'count', text: fmtNum(s.value) })));
    }
  }

  function fillTable(host, headers, rows) {
    host.textContent = '';
    const table = document.createElement('table');
    const thead = el('tr', {});
    headers.forEach((h, i) => thead.append(el('th', { class: i > 0 ? 'num' : null, text: h })));
    table.append(el('thead', {}, thead));
    const tbody = document.createElement('tbody');
    for (const row of rows) {
      const tr = el('tr', {});
      row.forEach((cell, i) => tr.append(el('td', { class: i > 0 ? 'num' : null, text: cell })));
      tbody.append(tr);
    }
    table.append(tbody);
    host.append(table);
  }
})();
