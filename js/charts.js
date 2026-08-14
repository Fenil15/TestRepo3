// Minimal dependency-free SVG charts for the analytics dashboard.
// Marks follow the dataviz spec: 2px lines, hairline solid gridlines, area
// washes at 10%, surface-ringed end markers, crosshair + tooltip hover layer.
(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }

  // ---- shared tooltip -----------------------------------------------------

  let tipNode = null;
  function tooltip() {
    if (!tipNode) {
      tipNode = document.createElement('div');
      tipNode.className = 'viz-tooltip';
      tipNode.hidden = true;
      document.body.append(tipNode);
    }
    return tipNode;
  }

  // rows: [{ value, name, color }] — values lead, labels follow; line keys.
  function showTip(clientX, clientY, title, rows) {
    const tip = tooltip();
    tip.textContent = '';
    const t = document.createElement('div');
    t.className = 'tt-title';
    t.textContent = title;
    tip.append(t);
    for (const row of rows) {
      const r = document.createElement('div');
      r.className = 'tt-row';
      const key = document.createElement('span');
      key.className = 'tt-key';
      key.style.borderTopColor = row.color;
      const val = document.createElement('span');
      val.className = 'tt-val';
      val.textContent = row.value;
      const name = document.createElement('span');
      name.className = 'tt-name';
      name.textContent = row.name;
      r.append(key, val, name);
      tip.append(r);
    }
    tip.hidden = false;
    const rect = tip.getBoundingClientRect();
    let x = clientX + 14;
    let y = clientY + 14;
    if (x + rect.width > window.innerWidth - 8) x = clientX - rect.width - 14;
    if (y + rect.height > window.innerHeight - 8) y = clientY - rect.height - 14;
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }

  function hideTip() {
    if (tipNode) tipNode.hidden = true;
  }

  // ---- scales -------------------------------------------------------------

  // Axis scale with whole-number tick steps (this data is counts of users).
  function niceScale(max) {
    if (max <= 0) return { max: 4, ticks: 4 };
    if (max <= 4) {
      const m = Math.ceil(max);
      return { max: m, ticks: m };
    }
    const target = max / 4;
    const pow = Math.pow(10, Math.floor(Math.log10(target)));
    let step = 10 * pow;
    for (const m of [1, 2, 2.5, 5, 10]) {
      const s = m * pow;
      if (s >= target && Number.isInteger(s)) { step = s; break; }
    }
    const niceMax = Math.ceil(max / step) * step;
    return { max: niceMax, ticks: Math.round(niceMax / step) };
  }

  function fmtTick(n) {
    if (n >= 1000) return (n / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 }) + 'K';
    return n.toLocaleString();
  }

  // Re-render on container resize, coalesced to one frame.
  function onResize(container, render) {
    let frame = null;
    const ro = new ResizeObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        render();
      });
    });
    ro.observe(container);
  }

  // ---- line chart ---------------------------------------------------------

  // config: { points: [{ label }], series: [{ name, color, values: [] }],
  //           height?, formatValue? }
  function line(container, config) {
    const height = config.height || 240;
    const fmt = config.formatValue || ((v) => v.toLocaleString());

    function render() {
      const width = Math.max(container.clientWidth, 280);
      container.textContent = '';
      const svg = svgEl('svg', {
        viewBox: `0 0 ${width} ${height}`,
        width, height,
        role: 'img',
        'aria-label': config.ariaLabel || 'Line chart',
      });
      container.append(svg);

      const points = config.points;
      const series = config.series;
      if (!points.length) return;

      const m = { top: 14, right: 18, bottom: 26, left: 44 };
      const iw = width - m.left - m.right;
      const ih = height - m.top - m.bottom;
      const scale = niceScale(Math.max(1, ...series.flatMap((s) => s.values)));
      const maxVal = scale.max;
      const x = (i) => m.left + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
      const y = (v) => m.top + ih - (v / maxVal) * ih;

      // horizontal gridlines + y ticks (clean whole numbers — never 0.5 users)
      const TICKS = scale.ticks;
      for (let t = 0; t <= TICKS; t++) {
        const val = (maxVal / TICKS) * t;
        const gy = y(val);
        svg.append(svgEl('line', {
          x1: m.left, x2: m.left + iw, y1: gy, y2: gy,
          stroke: t === 0 ? 'var(--baseline)' : 'var(--grid)', 'stroke-width': 1,
        }));
        const label = svgEl('text', {
          x: m.left - 8, y: gy + 3.5, 'text-anchor': 'end',
          fill: 'var(--muted)', 'font-size': 11, 'font-variant-numeric': 'tabular-nums',
        });
        label.textContent = fmtTick(val);
        svg.append(label);
      }

      // x tick labels (~5, first and last always)
      const step = Math.max(1, Math.ceil(points.length / 5));
      for (let i = 0; i < points.length; i += step) {
        const idx = (i + step >= points.length) ? points.length - 1 : i;
        const label = svgEl('text', {
          x: x(idx), y: m.top + ih + 17,
          'text-anchor': idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle',
          fill: 'var(--muted)', 'font-size': 11,
        });
        label.textContent = points[idx].label;
        svg.append(label);
        if (idx === points.length - 1) break;
      }

      for (const s of series) {
        const coords = s.values.map((v, i) => `${x(i)},${y(v)}`);
        if (points.length > 1) {
          // area wash: series hue at 10%
          svg.append(svgEl('path', {
            d: `M${m.left},${y(0)} L${coords.join(' L')} L${m.left + iw},${y(0)} Z`,
            fill: s.color, 'fill-opacity': 0.1, stroke: 'none',
          }));
          svg.append(svgEl('path', {
            d: `M${coords.join(' L')}`,
            fill: 'none', stroke: s.color, 'stroke-width': 2,
            'stroke-linejoin': 'round', 'stroke-linecap': 'round',
          }));
        }
        // end marker: >=8px with 2px surface ring
        const li = s.values.length - 1;
        svg.append(svgEl('circle', {
          cx: x(li), cy: y(s.values[li]), r: 4.5,
          fill: s.color, stroke: 'var(--surface-1)', 'stroke-width': 2,
        }));
        // selective direct label: the endpoint only
        const endLabel = svgEl('text', {
          x: Math.min(x(li) + 8, width - 4), y: y(s.values[li]) - 8,
          'text-anchor': 'end', fill: 'var(--ink-2)', 'font-size': 11.5, 'font-weight': 600,
        });
        endLabel.textContent = fmt(s.values[li]);
        svg.append(endLabel);
      }

      // hover layer: crosshair snaps to nearest x; one tooltip, every series
      const crosshair = svgEl('line', {
        y1: m.top, y2: m.top + ih, stroke: 'var(--baseline)', 'stroke-width': 1, opacity: 0,
      });
      svg.append(crosshair);
      const hoverDots = series.map((s) => {
        const dot = svgEl('circle', {
          r: 4.5, fill: s.color, stroke: 'var(--surface-1)', 'stroke-width': 2, opacity: 0,
        });
        svg.append(dot);
        return dot;
      });
      const overlay = svgEl('rect', {
        x: m.left, y: m.top, width: iw, height: ih, fill: 'transparent',
      });
      svg.append(overlay);

      function moveTo(clientX, clientY) {
        const rect = svg.getBoundingClientRect();
        const px = ((clientX - rect.left) / rect.width) * width;
        const frac = points.length === 1 ? 0 : (px - m.left) / iw;
        const i = Math.max(0, Math.min(points.length - 1, Math.round(frac * (points.length - 1))));
        crosshair.setAttribute('x1', x(i));
        crosshair.setAttribute('x2', x(i));
        crosshair.setAttribute('opacity', 1);
        series.forEach((s, si) => {
          hoverDots[si].setAttribute('cx', x(i));
          hoverDots[si].setAttribute('cy', y(s.values[i]));
          hoverDots[si].setAttribute('opacity', 1);
        });
        showTip(clientX, clientY, points[i].label,
          series.map((s) => ({ value: fmt(s.values[i]), name: s.name, color: s.color })));
      }
      function leave() {
        crosshair.setAttribute('opacity', 0);
        hoverDots.forEach((d) => d.setAttribute('opacity', 0));
        hideTip();
      }
      overlay.addEventListener('pointermove', (e) => moveTo(e.clientX, e.clientY));
      overlay.addEventListener('pointerleave', leave);
      svg.addEventListener('pointerleave', leave);
    }

    render();
    onResize(container, render);
  }

  // ---- horizontal 100% stacked bar ---------------------------------------

  // config: { segments: [{ label, value, color }], formatValue? }
  function stackedBar(container, config) {
    const H = 34;
    const BAR_H = 22;
    const GAP = 2; // surface gap between touching segments

    function render() {
      const width = Math.max(container.clientWidth, 240);
      container.textContent = '';
      const svg = svgEl('svg', {
        viewBox: `0 0 ${width} ${H}`, width, height: H,
        role: 'img', 'aria-label': config.ariaLabel || 'Stacked bar chart',
      });
      container.append(svg);

      const segments = config.segments.filter((s) => s.value > 0);
      const total = segments.reduce((sum, s) => sum + s.value, 0);
      if (!total) return;
      const fmt = config.formatValue || ((v) => v.toLocaleString());

      // 4px rounded outer data-ends via clip; 2px gaps do the separating
      const clipId = 'clip-' + Math.random().toString(36).slice(2, 9);
      const clip = svgEl('clipPath', { id: clipId });
      clip.append(svgEl('rect', { x: 0, y: (H - BAR_H) / 2, width, height: BAR_H, rx: 4 }));
      const defs = svgEl('defs');
      defs.append(clip);
      svg.append(defs);
      const group = svgEl('g', { 'clip-path': `url(#${clipId})` });
      svg.append(group);

      const gaps = (segments.length - 1) * GAP;
      let cursor = 0;
      for (const seg of segments) {
        const w = (seg.value / total) * (width - gaps);
        const rect = svgEl('rect', {
          x: cursor, y: (H - BAR_H) / 2, width: Math.max(w, 1), height: BAR_H,
          fill: seg.color, tabindex: 0, role: 'img',
          'aria-label': `${seg.label}: ${fmt(seg.value)} (${Math.round((seg.value / total) * 100)}%)`,
        });
        const pct = Math.round((seg.value / total) * 100);
        const rows = [{ value: `${fmt(seg.value)} · ${pct}%`, name: seg.label, color: seg.color }];
        rect.addEventListener('pointermove', (e) => {
          rect.setAttribute('opacity', 0.82);
          showTip(e.clientX, e.clientY, config.title || '', rows);
        });
        rect.addEventListener('pointerleave', () => {
          rect.setAttribute('opacity', 1);
          hideTip();
        });
        rect.addEventListener('focus', () => {
          const r = rect.getBoundingClientRect();
          showTip(r.left + r.width / 2, r.bottom, config.title || '', rows);
        });
        rect.addEventListener('blur', hideTip);
        group.append(rect);
        cursor += w + GAP;
      }
    }

    render();
    onResize(container, render);
  }

  // ---- sparkline ----------------------------------------------------------

  // 12-point trend in the de-emphasis hue; current period in the accent.
  function sparkline(container, values) {
    function render() {
      const width = Math.max(container.clientWidth, 60);
      const height = 30;
      container.textContent = '';
      if (values.length < 2) return;
      const svg = svgEl('svg', {
        viewBox: `0 0 ${width} ${height}`, width, height, 'aria-hidden': 'true',
      });
      container.append(svg);
      const max = Math.max(1, ...values);
      const x = (i) => 2 + (i / (values.length - 1)) * (width - 8);
      const y = (v) => 3 + (1 - v / max) * (height - 8);
      const coords = values.map((v, i) => `${x(i)},${y(v)}`);
      svg.append(svgEl('path', {
        d: `M${coords.slice(0, -1).join(' L')}`,
        fill: 'none', stroke: 'var(--baseline)', 'stroke-width': 1.5,
        'stroke-linejoin': 'round', 'stroke-linecap': 'round',
      }));
      const n = values.length;
      svg.append(svgEl('path', {
        d: `M${coords[n - 2]} L${coords[n - 1]}`,
        fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.5, 'stroke-linecap': 'round',
      }));
      svg.append(svgEl('circle', {
        cx: x(n - 1), cy: y(values[n - 1]), r: 3,
        fill: 'var(--accent)', stroke: 'var(--surface-1)', 'stroke-width': 1.5,
      }));
    }
    render();
    onResize(container, render);
  }

  window.Charts = { line, stackedBar, sparkline };
})();
