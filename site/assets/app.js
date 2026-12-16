/* ENAMED 2026 — infográfico interativo. Sem dependências externas. */
(function () {
  'use strict';

  // ------------------------------------------------------------------ utilidades
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n0 = (v) => (v == null || isNaN(v) ? '—' : nf0.format(v));
  const n1 = (v) => (v == null || isNaN(v) ? '—' : nf1.format(v));
  const EST_TIP = 'Estimativa: o Inep não informa quais notas são de concluintes e quais de quartanistas neste curso. Veja a metodologia.';
  // número estimado: "≈ 73,3" em itálico, com explicação ao passar o mouse
  const e1 = (v, est) => (v == null || isNaN(v) ? '—' : est ? `<span class="est" title="${EST_TIP}">≈${nf1.format(v)}</span>` : nf1.format(v));
  const n2 = (v) => (v == null || isNaN(v) ? '—' : nf2.format(v));
  const pct = (v) => (v == null || isNaN(v) ? '—' : nf1.format(v) + '%');
  const sgn = (v, f = n1) => (v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + f(Math.abs(v)));
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const UF_NOME = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' };
  const REGIOES = ['Norte', 'Nordeste', 'Sudeste', 'Sul', 'Centro-Oeste'];
  const CATEGS = ['Pública Federal', 'Pública Estadual', 'Pública Municipal', 'Especial', 'Comunitária/Confessional', 'Privada sem fins lucrativos', 'Privada com fins lucrativos'];
  const CATEG_CURTA = { 'Pública Federal': 'Federal', 'Pública Estadual': 'Estadual', 'Pública Municipal': 'Municipal', 'Especial': 'Especial', 'Comunitária/Confessional': 'Comunitária', 'Privada sem fins lucrativos': 'Priv. s/ fins', 'Privada com fins lucrativos': 'Priv. c/ fins' };
  const ORGS = ['Universidade', 'Centro Universitário', 'Faculdade'];
  const CONCEITO_FAIXA = { 1: 'menos de 40%', 2: '40% a 59,9%', 3: '60% a 74,9%', 4: '75% a 89,9%', 5: '90% ou mais' };

  let DATA = null;           // {cursos, nac, prova, meta, labels}
  const detailCache = new Map();

  // ------------------------------------------------------------------ dados
  async function load() {
    const get = (f) => fetch('data/' + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); });
    const [cursos, nac, prova, meta, labels] = await Promise.all(['cursos.json', 'nacional.json', 'prova.json', 'meta.json', 'labels.json'].map(get));
    cursos.forEach((c) => {
      c.conc = c.of ? c.of.conceito : null; // '1'..'5' | 'SC' | null
      c.pctOf = c.of && c.of.pct != null ? c.of.pct : null;
      // médias por grupo só onde a data de conclusão separa exatamente concluintes e quartanistas
      c.est = c.split === 'estimada';
      c.notaC = c.split && c.of && c.m.c.valid ? c.m.c.mean : null;
      c.medC = c.split && c.of && c.m.c.valid ? c.m.c.median : null;
      c.notaQ = c.split && c.m.q.valid ? c.m.q.mean : null;
      c.pctQ = c.split && c.m.q.valid ? c.m.q.pct : null; // exato também nos cursos estimados (total − oficial)
      c.label = (c.sigla ? c.sigla + ' — ' : '') + c.nome;
      c.key = norm([c.nome, c.sigla, c.mun, c.uf, UF_NOME[c.uf], c.id, c.ies].join(' '));
    });
    // ranking nacional por % de proficientes (oficial): posição por competição (empates dividem a posição)
    const ranked = cursos.filter((c) => c.pctOf != null).sort((a, b) => b.pctOf - a.pctOf);
    ranked.forEach((c, i) => { c.rank = i > 0 && ranked[i - 1].pctOf === c.pctOf ? ranked[i - 1].rank : i + 1; });
    const byId = new Map(cursos.map((c) => [c.id, c]));
    // instituições
    const ies = new Map();
    cursos.forEach((c) => {
      if (!ies.has(c.ies)) ies.set(c.ies, { id: c.ies, nome: c.nome, sigla: c.sigla, categ: c.categ, org: c.org, cursos: [] });
      ies.get(c.ies).cursos.push(c);
    });
    ies.forEach((i) => {
      const of = i.cursos.filter((c) => c.of && c.of.part != null);
      i.part = sum(of.map((c) => c.of.part));
      i.prof = sum(of.map((c) => c.of.prof));
      i.pct = i.part ? (100 * i.prof) / i.part : null;
      i.nConceito = of.length;
      i.ufs = [...new Set(i.cursos.map((c) => c.uf))];
      i.muns = [...new Set(i.cursos.map((c) => c.mun + '/' + c.uf))];
      i.insQ = sum(i.cursos.map((c) => c.ins_quart));
      i.insC = sum(i.cursos.map((c) => c.ins_conc));
      i.key = norm([i.nome, i.sigla, i.muns.join(' '), i.id].join(' '));
    });
    // cidades
    const muns = new Map();
    cursos.forEach((c) => {
      const k = c.co_mun;
      if (!muns.has(k)) muns.set(k, { id: k, mun: c.mun, uf: c.uf, cursos: [] });
      muns.get(k).cursos.push(c);
    });
    muns.forEach((m) => {
      const of = m.cursos.filter((c) => c.of && c.of.part != null);
      m.part = sum(of.map((c) => c.of.part)); m.prof = sum(of.map((c) => c.of.prof));
      m.pct = m.part ? (100 * m.prof) / m.part : null;
      m.key = norm(m.mun + ' ' + m.uf + ' ' + UF_NOME[m.uf]);
    });
    DATA = { cursos, byId, ies, muns, nac, prova, meta, labels };
  }

  function detail(id) {
    if (detailCache.has(id)) return detailCache.get(id);
    const p = fetch('data/cursos/' + encodeURIComponent(id) + '.json').then((r) => { if (!r.ok) throw new Error('curso ' + id); return r.json(); });
    detailCache.set(id, p);
    return p;
  }

  const lab = (fonte, v, k) => {
    const d = DATA.labels[fonte][v];
    return d && d.cats && d.cats[k] != null ? d.cats[k] : k;
  };
  const qdesc = (fonte, v) => (DATA.labels[fonte][v] ? DATA.labels[fonte][v].desc : v);

  // ------------------------------------------------------------------ tooltip
  const tip = $('#tip');
  function showTip(html, ev) {
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - 14;
    tip.style.left = Math.max(4, x) + 'px'; tip.style.top = Math.max(4, y) + 'px';
  }
  const hideTip = () => { tip.hidden = true; };
  document.addEventListener('pointerover', (e) => { const t = e.target.closest('[data-t]'); if (t) showTip(t.getAttribute('data-t'), e); });
  document.addEventListener('pointermove', (e) => { const t = e.target.closest('[data-t]'); if (t) showTip(t.getAttribute('data-t'), e); else hideTip(); });
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-t]')) hideTip(); });
  document.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('[data-t]'); if (t) { const r = t.getBoundingClientRect(); showTip(t.getAttribute('data-t'), { clientX: r.right, clientY: r.top }); } });
  document.addEventListener('focusout', hideTip);
  window.addEventListener('scroll', hideTip, { passive: true });
  const tipAttr = (html) => ' data-t="' + esc(html) + '"';

  // ------------------------------------------------------------------ componentes
  const ccBadge = (c, big) => {
    if (c == null) return `<span class="cc cc-na${big ? ' lg' : ''}" title="Sem resultado oficial: o curso só teve quartanistas inscritos">—</span>`;
    if (c === 'SC') return `<span class="cc cc-SC${big ? ' lg' : ''}" title="Sem conceito (SC): menos concluintes participantes do que o mínimo para o cálculo">SC</span>`;
    return `<span class="cc cc-${c}${big ? ' lg' : ''}" title="Conceito Enamed ${c} (escala de 1 a 5)">${c}</span>`;
  };
  const conceitoLegend = () => `<div class="legend">${[1, 2, 3, 4, 5].map((k) => `<span><i style="background:var(--c${k});border:1px solid var(--line)"></i>Conceito ${k}: ${CONCEITO_FAIXA[k]} proficientes</span>`).join('')}</div>`;
  const courseLink = (c) => `<a class="nm" href="#/curso/${esc(c.id)}">${esc(c.sigla || c.nome)}</a><span class="sub">${c.sigla ? `<span class="ies-nm">${esc(c.nome)} · </span>` : ''}${esc(c.mun)}/${esc(c.uf)}</span>`;
  const brasilPct = () => DATA.nac.oficial.brasil.pct;

  function hbars(rows, opt = {}) {
    // rows: {label, v (0-100 scale or max), v2?, mark?, val (string), tip}
    const max = opt.max || Math.max(1, ...rows.map((r) => Math.max(r.v || 0, r.v2 || 0, r.mark || 0)));
    return `<div class="hbars">${rows.map((r) => `
      <div class="hb"${r.tip ? tipAttr(r.tip) : ''}>
        <span class="lab" title="${esc(r.label)}">${esc(r.label)}</span>
        <span class="track">${r.v != null ? `<b style="width:${(100 * r.v) / max}%;background:${r.color || 'var(--s1)'}"></b>` : ''}${r.v2 != null ? `<b class="b2" style="width:${(100 * r.v2) / max}%"></b>` : ''}${r.mark != null ? `<span class="mk" style="left:calc(${(100 * r.mark) / max}% - 1px)"></span>` : ''}</span>
        <span class="val">${r.val}</span>
      </div>`).join('')}</div>`;
  }

  function stackBar(parts) {
    const tot = sum(parts.map((p) => p.n)) || 1;
    return `<div class="stack" role="img" aria-label="${esc(parts.map((p) => p.label + ': ' + nf1.format((100 * p.n) / tot) + '%').join('; '))}">${parts.filter((p) => p.n > 0).map((p) => `<span style="flex:${p.n};background:${p.color}"${tipAttr(`<b>${esc(p.label)}</b><br>${n0(p.n)} (${pct((100 * p.n) / tot)})`)}></span>`).join('')}</div>`;
  }

  // histograma em SVG: series = [{name, color, values:[...], total}] — exibe % de cada série por faixa
  function histogram(series, binW, opt = {}) {
    const W = 720, H = opt.h || 220, ml = 40, mr = 10, mt = 12, mb = 30;
    const nb = series[0].values.length;
    const shares = series.map((s) => { const t = s.total || sum(s.values) || 1; return s.values.map((v) => (100 * v) / t); });
    const ymax = Math.max(1, ...shares.flat()) * 1.1;
    const iw = W - ml - mr, ih = H - mt - mb;
    const bw = iw / nb;
    const y = (v) => mt + ih - (ih * v) / ymax;
    let g = '';
    const step = ymax > 40 ? 10 : ymax > 16 ? 5 : ymax > 6 ? 2 : 1;
    for (let v = 0; v <= ymax; v += step) g += `<line class="gl" x1="${ml}" x2="${W - mr}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`;
    const xs = opt.x0 || 0;
    const tickEvery = opt.tickEvery || 10;
    for (let i = 0; i <= nb; i++) { const val = xs + i * binW; if (val % tickEvery === 0) g += `<text x="${ml + i * bw}" y="${H - 10}" text-anchor="middle">${val}</text>`; }
    if (opt.cut != null) { const cx = ml + ((opt.cut - xs) / binW) * bw; g += `<line x1="${cx}" x2="${cx}" y1="${mt - 4}" y2="${mt + ih}" stroke="var(--ink)" stroke-dasharray="4 3"/><text x="${cx + 4}" y="${mt + 6}" class="lbl" style="font-size:11px">nota ${opt.cut}: proficiente</text>`; }
    const ns = series.length, gap = 2, sw = Math.max(1, (bw - gap) / ns);
    series.forEach((s, si) => {
      shares[si].forEach((v, i) => {
        if (!s.values[i]) return;
        const x = ml + i * bw + gap / 2 + si * sw, yy = y(v), h = mt + ih - yy;
        const lo = xs + i * binW, hi = lo + binW;
        const tipH = `<b>Nota ${lo} a ${hi === 100 ? '100' : 'menos de ' + hi}</b>` + series.map((ss, k) => `<div class="r"><span>${esc(ss.name)}</span><span>${pct(shares[k][i])} (${n0(ss.values[i])})</span></div>`).join('');
        g += `<rect x="${x}" y="${yy}" width="${Math.max(1, sw - (ns > 1 ? 1 : 0))}" height="${Math.max(0.5, h)}" rx="${sw > 6 ? 2 : 0}" fill="${s.color}"${tipAttr(tipH)}/>`;
      });
    });
    g += `<line class="ax" x1="${ml}" x2="${W - mr}" y1="${mt + ih}" y2="${mt + ih}"/>`;
    g += `<text x="${ml + iw / 2}" y="${H}" text-anchor="middle">nota (0 a 100)</text>`;
    const legend = series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)} (n = ${n0(s.total || sum(s.values))})</span>`).join('')}</div>` : '';
    return legend + `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.aria || 'Distribuição das notas')}">${g}</svg>`;
  }

  function table(cols, rows, opt = {}) {
    // cols: [{k, t, n(numeric), f(row)->html, sort(row)->val}]
    const id = 't' + Math.random().toString(36).slice(2, 8);
    return `<div class="tbl-wrap"${opt.maxh ? ` style="max-height:${opt.maxh}px"` : ''}><table class="t" id="${id}"><thead><tr>${cols.map((c) => `<th${c.n ? ' class="n"' : ''} scope="col">${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td${c.n ? ' class="n"' : ''}>${c.f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function downloadCSV(name, header, rows) {
    const q = (v) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const csv = '﻿' + [header, ...rows].map((r) => r.map(q).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ------------------------------------------------------------------ busca (autocomplete)
  function searchAll(q, limit = 12) {
    const t = norm(q).trim();
    if (!t) return [];
    const terms = t.split(/\s+/);
    const score = (key, name) => { if (!terms.every((w) => key.includes(w))) return -1; const nn = norm(name); return (nn.startsWith(t) ? 3 : 0) + (key.includes(' ' + t) ? 1 : 0); };
    const out = [];
    DATA.cursos.forEach((c) => { const s = score(c.key, c.sigla || c.nome); if (s >= 0) out.push({ type: 'curso', s: s + 1, c }); });
    DATA.ies.forEach((i) => { if (i.cursos.length < 2) return; const s = score(i.key, i.sigla || i.nome); if (s >= 0) out.push({ type: 'ies', s: s + 1.5, i }); });
    DATA.muns.forEach((m) => { const s = score(m.key, m.mun); if (s >= 0) out.push({ type: 'mun', s: s + (norm(m.mun).startsWith(t) ? 2 : 0), m }); });
    Object.keys(UF_NOME).forEach((uf) => { const s = score(norm(uf + ' ' + UF_NOME[uf]), UF_NOME[uf]); if (s >= 0 && (t.length > 2 || t === norm(uf))) out.push({ type: 'uf', s: s + 2, uf }); });
    out.sort((a, b) => b.s - a.s);
    return out.slice(0, limit);
  }
  function acItem(r) {
    if (r.type === 'curso') return { href: '#/curso/' + r.c.id, html: `<span class="k">Curso</span><span class="t">${esc(r.c.sigla || r.c.nome)} — ${esc(r.c.mun)}/${esc(r.c.uf)}<small>${esc(r.c.nome)}</small></span>${ccBadge(r.c.conc)}` };
    if (r.type === 'ies') return { href: '#/ies/' + r.i.id, html: `<span class="k">IES</span><span class="t">${esc(r.i.sigla || r.i.nome)}<small>${esc(r.i.nome)} · ${r.i.cursos.length} cursos</small></span>` };
    if (r.type === 'mun') return { href: '#/cursos?mun=' + r.m.id, html: `<span class="k">Cidade</span><span class="t">${esc(r.m.mun)}/${esc(r.m.uf)}<small>${r.m.cursos.length} curso${r.m.cursos.length > 1 ? 's' : ''}</small></span>` };
    return { href: '#/cursos?uf=' + r.uf, html: `<span class="k">Estado</span><span class="t">${esc(UF_NOME[r.uf])} (${r.uf})<small>${DATA.cursos.filter((c) => c.uf === r.uf).length} cursos</small></span>` };
  }
  function bindAutocomplete(input, list, onPick) {
    let items = [], sel = -1;
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); sel = -1; };
    const render = () => {
      const res = searchAll(input.value);
      items = res.map(acItem);
      if (!input.value.trim()) { close(); return; }
      list.innerHTML = items.length ? items.map((it, i) => `<li role="option" id="${list.id}-${i}" aria-selected="${i === sel}" data-i="${i}">${it.html}</li>`).join('') : '<li class="muted" aria-disabled="true">Nada encontrado. Tente a sigla, parte do nome ou a cidade.</li>';
      list.hidden = false; input.setAttribute('aria-expanded', 'true');
      input.setAttribute('aria-activedescendant', sel >= 0 ? list.id + '-' + sel : '');
    };
    const pick = (i) => { const it = items[i]; if (!it) return; close(); input.value = ''; (onPick || ((h) => { location.hash = h; }))(it.href); };
    input.addEventListener('input', () => { sel = -1; render(); });
    input.addEventListener('focus', render);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (sel >= 0) pick(sel); else if (items.length) pick(0); else if (input.value.trim()) { location.hash = '#/cursos?q=' + encodeURIComponent(input.value.trim()); close(); } }
      else if (e.key === 'Escape') close();
    });
    list.addEventListener('mousedown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); pick(+li.dataset.i); } });
    input.addEventListener('blur', () => setTimeout(close, 150));
  }

  // ------------------------------------------------------------------ roteador
  const routes = {};
  function parseHash() {
    const h = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    const params = new URLSearchParams(qs || '');
    return { parts, params };
  }
  function setQuery(params) {
    const { parts } = parseHash();
    const qs = params.toString();
    history.replaceState(null, '', '#/' + parts.join('/') + (qs ? '?' + qs : ''));
  }
  async function route() {
    const { parts, params } = parseHash();
    const name = parts[0] || 'inicio';
    $$('.nav a').forEach((a) => { if (a.dataset.nav === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const main = $('#main');
    const fn = routes[name] || routes.inicio;
    hideTip();
    try {
      await fn(main, parts.slice(1), params);
    } catch (err) {
      console.error(err);
      main.innerHTML = `<div class="card"><h2>Não foi possível abrir esta página</h2><p class="muted">${esc(err.message)}</p><p><a href="#/">Voltar ao início</a></p></div>`;
    }
    if (!window.__keepScroll) window.scrollTo(0, 0);
    window.__keepScroll = false;
  }

  // ================================================================== PÁGINAS
  // ------------------------------------------------------------------ início
  routes.inicio = (main) => {
    const br = DATA.nac.oficial.brasil;
    const nCursos = DATA.cursos.filter((c) => c.pctOf != null);
    const ins = DATA.nac.inscricao;
    const totalIns = ins['1'] + ins['2'] + ins['3'];
    const minP = Math.min(...nCursos.map((c) => c.pctOf)), maxP = Math.max(...nCursos.map((c) => c.pctOf));
    main.innerHTML = `
      <section class="hero">
        <div class="eyebrow">ENAMED 2026 · Medicina · resultados oficiais e microdados do Inep</div>
        <h1>Como foi o seu curso de medicina no ENAMED 2026?</h1>
        <p class="lead">Os ${n0(br.cursos)} cursos avaliados, com o conceito oficial e os microdados de cada um. Busque pela faculdade, pela sigla ou pela cidade.</p>
        <div class="hero-search">
          <label for="hq" class="sr">Buscar curso</label>
          <input id="hq" type="search" placeholder="Ex.: USP, UFMG, Uninove, Juiz de Fora, Bahia…" autocomplete="off" role="combobox" aria-autocomplete="list" aria-controls="hq-list" aria-expanded="false">
          <ul id="hq-list" class="ac-list" role="listbox" hidden></ul>
        </div>
        <div class="try">Experimente: ${['USP', 'UFMG', 'Unicamp', 'Juiz de Fora', 'Recife', 'Piauí'].map((t) => `<button class="chip" data-try="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      </section>
      <div class="tiles">
        <div class="tile"><div class="v">${n0(br.cursos)}</div><div class="l">cursos avaliados (${n0(br.com_conceito)} com conceito)</div></div>
        <div class="tile"><div class="v">${n0(br.part)}</div><div class="l">concluintes participantes nos cursos com conceito</div></div>
        <div class="tile"><div class="v">${pct(br.pct)}</div><div class="l">dos concluintes foram proficientes (nota ≥ 60)</div></div>
        <div class="tile"><div class="v">${n0(totalIns)}</div><div class="l">inscritos no exame (concluintes, quartanistas e graduados)</div></div>
      </div>
      <section class="card">
        <div class="card-head"><h2>Cada ponto é um curso: de ${pct(minP)} a ${pct(maxP)} de concluintes proficientes</h2></div>
        <p class="muted small">Posição horizontal: % de concluintes com nota igual ou acima de 60. Cor: conceito oficial. As linhas tracejadas marcam as faixas do conceito; a linha cheia é o Brasil (${pct(br.pct)}). Passe o mouse ou toque num ponto; clique para abrir o curso.</p>
        <div class="filters" style="margin-bottom:4px">
          <div class="f">Destacar estado<select id="hl-uf"><option value="">Todos</option>${Object.keys(UF_NOME).sort().map((u) => `<option value="${u}">${u} — ${UF_NOME[u]}</option>`).join('')}</select></div>
          <div class="f">Destacar rede<select id="hl-rede"><option value="">Todas</option>${CATEGS.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
          <div class="f grow">Destacar pelo nome<input id="hl-q" type="search" placeholder="Digite parte do nome ou cidade"></div>
        </div>
        <div id="strip"></div>
        ${conceitoLegend()}
      </section>
      <div class="grid g2">
        <section class="card"><h2>Cursos por conceito</h2><div id="byc"></div><p class="small muted" style="margin-top:8px">Mais ${n0(DATA.cursos.filter((c) => c.conc === 'SC').length)} cursos sem conceito (SC) e ${n0(DATA.cursos.filter((c) => !c.of).length)} cursos só com quartanistas, ainda sem concluintes.</p></section>
        <section class="card"><h2>Explorar</h2>
          <ul style="margin:0;padding-left:18px;line-height:1.9">
            <li><a href="#/cursos">Tabela de todos os cursos</a>, com filtros por estado, rede, conceito e nota, e exportação em CSV</li>
            <li><a href="#/instituicoes">Instituições</a> com mais de um curso somadas</li>
            <li><a href="#/locais">Mapa por estado</a> e lista de cidades</li>
            <li><a href="#/nota">Onde a minha nota fica?</a> Percentil entre concluintes, quartanistas e graduados</li>
            <li><a href="#/prova">As 100 questões</a>: gabarito, dificuldade e % de acerto</li>
            <li><a href="#/perfil">Perfil dos participantes</a> e avaliação dos cursos pelos estudantes</li>
            <li><a href="#/metodologia">Metodologia e limitações</a></li>
          </ul>
        </section>
      </div>`;
    bindAutocomplete($('#hq'), $('#hq-list'));
    $$('[data-try]').forEach((b) => b.addEventListener('click', () => { const i = $('#hq'); i.value = b.dataset.try; i.focus(); i.dispatchEvent(new Event('input')); }));
    // conceito bars
    const cnt = br.conceitos;
    $('#byc').innerHTML = hbars([1, 2, 3, 4, 5].map((k) => ({ label: `Conceito ${k}`, v: cnt[k] || 0, color: `var(--c${k})`, val: `${n0(cnt[k] || 0)} cursos · ${pct((100 * (cnt[k] || 0)) / br.com_conceito)}`, tip: `<b>Conceito ${k}</b><br>${CONCEITO_FAIXA[k]} de concluintes proficientes<br>${n0(cnt[k] || 0)} cursos` })));
    const draw = () => strip($('#strip'), nCursos, { uf: $('#hl-uf').value, categ: $('#hl-rede').value, q: $('#hl-q').value });
    ['hl-uf', 'hl-rede'].forEach((id) => $('#' + id).addEventListener('change', draw));
    $('#hl-q').addEventListener('input', draw);
    draw();
  };

  function strip(el, cursos, hl) {
    const W = 1000, r = 4.6, step = 1; // 1 ponto percentual por coluna
    const cols = new Map();
    const sorted = cursos.slice().sort((a, b) => a.pctOf - b.pctOf);
    sorted.forEach((c) => { const k = Math.floor(c.pctOf / step); if (!cols.has(k)) cols.set(k, []); cols.get(k).push(c); });
    const maxStack = Math.max(...[...cols.values()].map((a) => a.length));
    const ml = 14, mr = 14, mt = 18, colH = 2 * r + 1.2;
    const H = mt + maxStack * colH + 34;
    const x = (v) => ml + ((W - ml - mr) * v) / 100;
    const base = H - 30;
    const q = norm(hl.q).trim();
    const match = (c) => (!hl.uf || c.uf === hl.uf) && (!hl.categ || c.categ === hl.categ) && (!q || q.split(/\s+/).every((w) => c.key.includes(w)));
    const any = hl.uf || hl.categ || q;
    let g = '';
    [0, 20, 40, 60, 75, 90, 100].forEach((v) => { g += `<line class="${[40, 60, 75, 90].includes(v) ? '' : 'gl'}" x1="${x(v)}" x2="${x(v)}" y1="${mt - 6}" y2="${base}" ${[40, 60, 75, 90].includes(v) ? 'stroke="var(--axis)" stroke-dasharray="3 3"' : ''}/><text x="${x(v)}" y="${base + 16}" text-anchor="middle">${v}%</text>`; });
    const bx = x(brasilPct());
    g += `<line x1="${bx}" x2="${bx}" y1="${mt - 10}" y2="${base}" stroke="var(--brasil)" stroke-width="1.5"/><text x="${bx + 4}" y="${mt - 2}" class="lbl" style="font-size:11px">Brasil ${pct(brasilPct())}</text>`;
    [[20, 1], [50, 2], [67.5, 3], [82.5, 4], [95, 5]].forEach(([v, k]) => { g += `<text x="${x(v)}" y="${base + 30}" text-anchor="middle" style="font-weight:600">conceito ${k}</text>`; });
    let nMatch = 0;
    cols.forEach((arr, k) => {
      arr.forEach((c, i) => {
        const cx = x(k * step + step / 2), cy = base - r - 1 - i * colH;
        const m = match(c); if (m) nMatch++;
        const t = `<b>${esc(c.sigla || c.nome)}</b> — ${esc(c.mun)}/${c.uf}<br>${esc(c.nome)}<div class="r"><span>Concluintes proficientes</span><b>${pct(c.pctOf)}</b></div><div class="r"><span>Participantes</span><span>${n0(c.of.part)}</span></div><div class="r"><span>Conceito</span><b>${c.conc}</b></div><div class="r"><span>Posição no Brasil</span><span>${c.rank}º de ${DATA.nac.oficial.brasil.com_conceito}</span></div>`;
        g += `<a href="#/curso/${c.id}" aria-label="${esc((c.sigla || c.nome) + ', ' + c.mun + '/' + c.uf + ': ' + nf1.format(c.pctOf) + '% proficientes, conceito ' + c.conc)}"><circle class="dot${any && !m ? ' dim' : ''}${any && m ? ' on' : ''}" cx="${cx}" cy="${cy}" r="${r}" fill="var(--c${c.conc})"${tipAttr(t)}/></a>`;
      });
    });
    el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Distribuição dos cursos por percentual de concluintes proficientes">${g}</svg>${any ? `<p class="small muted">${n0(nMatch)} curso${nMatch === 1 ? '' : 's'} destacado${nMatch === 1 ? '' : 's'}.</p>` : ''}`;
  }

  // ------------------------------------------------------------------ lista de cursos
  const COURSE_COLS = [
    { k: 'rank', t: '#', n: true, v: (c) => c.rank ?? null, f: (c) => (c.rank ? c.rank + 'º' : '—'), h: 'Posição no Brasil pelo % de concluintes proficientes (oficial)' },
    { k: 'nome', t: 'Curso', v: (c) => norm(c.sigla || c.nome), f: (c) => courseLink(c) },
    { hm: true, k: 'categ', t: 'Rede', v: (c) => c.categ, f: (c) => `<span title="${esc(c.categ)} · ${esc(c.org)}">${esc(CATEG_CURTA[c.categ])}</span>` },
    { hm: true, k: 'part', t: 'Concluintes', n: true, v: (c) => (c.of ? c.of.part ?? c.of.ins : null), f: (c) => (c.of ? (c.of.part != null ? n0(c.of.part) : `<span title="inscritos; participantes não divulgados (SC)">${n0(c.of.ins)}*</span>`) : '—'), h: 'Concluintes participantes (oficial)' },
    { k: 'pct', t: 'Proficientes', ts: '% prof.', n: true, v: (c) => c.pctOf, f: (c) => (c.pctOf != null ? `<span class="bar-cell"><span class="minibar"><b style="width:${c.pctOf}%"></b><i style="left:${brasilPct()}%"></i></span>${pct(c.pctOf)}</span>` : '—'), h: '% de concluintes com nota ≥ 60 (oficial)' },
    { k: 'conc', t: 'Conceito', ts: 'Conc.', n: true, v: (c) => (c.conc && c.conc !== 'SC' ? +c.conc : null), f: (c) => ccBadge(c.conc) },
    { k: 'nota', t: 'Nota média', ts: 'Nota', n: true, v: (c) => c.notaC, f: (c) => e1(c.notaC, c.est), h: 'Nota média dos concluintes, calculada dos microdados (≈: estimativa, nos cursos em que o Inep não permite separar concluintes de quartanistas)' },
    { hm: true, k: 'quart', t: 'Quartanistas', n: true, v: (c) => c.ins_quart, f: (c) => n0(c.ins_quart), h: 'Inscritos quartanistas (4º ano)' },
    { hm: true, k: 'qnota', t: 'Nota média 4º ano', n: true, v: (c) => c.notaQ, f: (c) => e1(c.notaQ, c.est), h: 'Nota média dos quartanistas, calculada dos microdados (≈: estimativa)' },
  ];

  function filterCursos(p) {
    const q = norm(p.get('q') || '').trim();
    const uf = p.get('uf'), reg = p.get('reg'), cat = p.get('cat'), org = p.get('org'), mun = p.get('mun'), ies = p.get('ies');
    const cs = (p.get('c') || '').split(',').filter(Boolean);
    const pmin = p.get('pmin') !== null && p.get('pmin') !== '' ? +p.get('pmin') : null;
    const pmax = p.get('pmax') !== null && p.get('pmax') !== '' ? +p.get('pmax') : null;
    const nmin = p.get('nmin') !== null && p.get('nmin') !== '' ? +p.get('nmin') : null;
    const nmax = p.get('nmax') !== null && p.get('nmax') !== '' ? +p.get('nmax') : null;
    const todos = p.get('todos') === '1';
    return DATA.cursos.filter((c) => {
      if (!todos && !c.of) return false;
      if (q && !q.split(/\s+/).every((w) => c.key.includes(w))) return false;
      if (uf && c.uf !== uf) return false;
      if (reg && c.reg !== reg) return false;
      if (cat && (cat === 'Pública' ? c.rede !== 'Pública' : cat === 'Privada' ? c.rede !== 'Privada' : c.categ !== cat)) return false;
      if (org && c.org !== org) return false;
      if (mun && c.co_mun !== mun) return false;
      if (ies && c.ies !== ies) return false;
      if (cs.length && !cs.includes(c.conc || 'none')) return false;
      if (pmin != null && !(c.pctOf != null && c.pctOf >= pmin)) return false;
      if (pmax != null && !(c.pctOf != null && c.pctOf <= pmax)) return false;
      if (nmin != null && !(c.notaC != null && c.notaC >= nmin)) return false;
      if (nmax != null && !(c.notaC != null && c.notaC <= nmax)) return false;
      return true;
    });
  }

  routes.cursos = (main, _, params) => {
    const p = new URLSearchParams(params);
    if (!p.get('sort')) p.set('sort', 'rank');
    main.innerHTML = `
      <div class="eyebrow">ENAMED 2026 · Medicina</div>
      <h1>Explorar os cursos</h1>
      <p class="lead">Filtre por estado, cidade, rede, conceito e nota. Clique num título de coluna para reordenar e numa linha para abrir o curso.</p>
      <div class="card">
        <div class="filters">
          <div class="f grow">Faculdade, sigla ou cidade<input type="search" id="f-q" placeholder="Ex.: federal, Santa Casa, Campinas"></div>
          <button class="btn f-more" id="f-more" type="button" aria-expanded="false" aria-controls="f-adv">Mais filtros</button>
        </div>
        <div class="adv" id="f-adv"><div class="filters">
          <div class="f">Região ou estado<select id="f-loc"><option value="">Todo o Brasil</option>${REGIOES.map((r) => `<option value="r:${r}">${r}</option>`).join('')}${Object.keys(UF_NOME).sort((a, b) => UF_NOME[a].localeCompare(UF_NOME[b])).map((u) => `<option value="u:${u}">${UF_NOME[u]} (${u})</option>`).join('')}</select></div>
          <div class="f">Rede<select id="f-cat"><option value="">Todas</option><option>Pública</option><option>Privada</option>${CATEGS.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
          <div class="f">Organização<select id="f-org"><option value="">Todas</option>${ORGS.map((o) => `<option>${o}</option>`).join('')}</select></div>
        </div>
        <div class="filters">
          <div class="f">Conceito<div class="chips" id="f-c">${['1', '2', '3', '4', '5', 'SC'].map((k) => `<button class="chip" data-c="${k}" aria-pressed="false">${k === 'SC' ? 'Sem conceito' : k}</button>`).join('')}</div></div>
          <div class="f">% proficientes (oficial)<span class="range"><input type="number" id="f-pmin" min="0" max="100" step="1" placeholder="mín."> a <input type="number" id="f-pmax" min="0" max="100" step="1" placeholder="máx."></span></div>
          <div class="f">Nota média dos concluintes<span class="range"><input type="number" id="f-nmin" min="0" max="100" step="0.5" placeholder="mín."> a <input type="number" id="f-nmax" min="0" max="100" step="0.5" placeholder="máx."></span></div>
          <label class="f" style="flex-direction:row;align-items:center;gap:6px;color:var(--ink)"><input type="checkbox" id="f-todos"> Incluir cursos só com quartanistas</label>
          <button class="btn" id="f-clear" type="button">Limpar filtros</button>
        </div></div>
        <div id="f-extra"></div>
      </div>
      <div class="tiles" id="sum"></div>
      <div class="card-head"><div class="count-line" id="cnt"></div><div style="display:flex;gap:8px"><button class="btn" id="csv" type="button">Baixar CSV</button><a class="btn" id="cmp" href="#/comparar">Comparar selecionados (0)</a></div></div>
      <div id="tbl"></div>
      <p class="small muted" style="margin-top:10px">Proficientes, conceito e posição: oficiais (Inep). Notas médias: calculadas dos microdados; <span class="est">≈</span> = estimativa, nos ${n0(DATA.cursos.filter((c) => c.est).length)} cursos em que o Inep não informa quais notas são de concluintes e quais de quartanistas (veja a <a href="#/metodologia">metodologia</a>). * Curso sem conceito: o Inep divulga só os inscritos.<span class="hm-note"> No celular, algumas colunas ficam ocultas: gire a tela ou baixe o CSV para ver todas.</span></p>`;
    // estado dos controles
    $('#f-q').value = p.get('q') || '';
    $('#f-loc').value = p.get('uf') ? 'u:' + p.get('uf') : p.get('reg') ? 'r:' + p.get('reg') : '';
    $('#f-cat').value = p.get('cat') || '';
    $('#f-org').value = p.get('org') || '';
    const cs = (p.get('c') || '').split(',').filter(Boolean);
    $$('#f-c .chip').forEach((b) => b.setAttribute('aria-pressed', cs.includes(b.dataset.c)));
    ['pmin', 'pmax', 'nmin', 'nmax'].forEach((k) => { $('#f-' + k).value = p.get(k) || ''; });
    $('#f-todos').checked = p.get('todos') === '1';
    { // celular: filtros avançados recolhidos, com o nº de filtros ativos no botão
      const nAtivos = ['uf', 'reg', 'cat', 'org', 'c', 'pmin', 'pmax', 'nmin', 'nmax', 'todos'].filter((k) => p.get(k)).length;
      const btn = $('#f-more'), adv = $('#f-adv');
      const setOpen = (o) => { adv.classList.toggle('open', o); btn.setAttribute('aria-expanded', o); btn.textContent = o ? 'Menos filtros' : `Mais filtros${nAtivos ? ` (${nAtivos})` : ''}`; };
      setOpen(sessionStorage.getItem('filtrosAbertos') === '1');
      btn.addEventListener('click', () => { const o = !adv.classList.contains('open'); sessionStorage.setItem('filtrosAbertos', o ? '1' : '0'); setOpen(o); });
    }
    const extra = [];
    if (p.get('mun')) { const m = DATA.muns.get(p.get('mun')); if (m) extra.push(`Cidade: <b>${esc(m.mun)}/${m.uf}</b>`); }
    if (p.get('ies')) { const i = DATA.ies.get(p.get('ies')); if (i) extra.push(`Instituição: <b>${esc(i.sigla || i.nome)}</b>`); }
    $('#f-extra').innerHTML = extra.length ? `<div class="note">${extra.join(' · ')} <button class="chip" id="f-x" type="button">remover</button></div>` : '';
    if ($('#f-x')) $('#f-x').addEventListener('click', () => { p.delete('mun'); p.delete('ies'); location.hash = '#/cursos?' + p.toString(); });

    let shown = 60;
    const selected = new Set((sessionStorage.getItem('cmp') || '').split(',').filter(Boolean));
    const updCmp = () => { const a = [...selected]; sessionStorage.setItem('cmp', a.join(',')); const l = $('#cmp'); l.textContent = `Comparar selecionados (${a.length})`; l.href = '#/comparar?ids=' + a.join(','); };
    updCmp();

    const render = () => {
      const list = filterCursos(p);
      const sk = p.get('sort') || 'rank', dir = p.get('dir') === 'desc' ? -1 : p.get('dir') === 'asc' ? 1 : (['pct', 'conc', 'nota', 'part', 'quart', 'qnota'].includes(sk) ? -1 : 1);
      const col = COURSE_COLS.find((c) => c.k === sk) || COURSE_COLS[0];
      list.sort((a, b) => { const va = col.v(a), vb = col.v(b); if (va == null && vb == null) return 0; if (va == null) return 1; if (vb == null) return -1; return (va < vb ? -1 : va > vb ? 1 : 0) * dir || (a.rank || 9999) - (b.rank || 9999); });
      // resumo do conjunto (só valores oficiais)
      const off = list.filter((c) => c.of && c.of.part != null);
      const part = sum(off.map((c) => c.of.part)), prof = sum(off.map((c) => c.of.prof));
      $('#sum').innerHTML = `
        <div class="tile"><div class="v">${n0(list.length)}</div><div class="l">cursos no filtro</div></div>
        <div class="tile"><div class="v">${n0(part)}</div><div class="l">concluintes participantes (cursos com conceito)</div></div>
        <div class="tile"><div class="v">${part ? pct((100 * prof) / part) : '—'}</div><div class="l">proficientes no conjunto · Brasil ${pct(brasilPct())}</div></div>
        <div class="tile"><div class="v">${n0(sum(list.map((c) => c.ins_quart)))}</div><div class="l">quartanistas inscritos nesses cursos</div></div>`;
      $('#cnt').textContent = list.length === DATA.cursos.filter((c) => p.get('todos') === '1' || c.of).length ? `Mostrando todos os ${n0(list.length)} cursos` : `${n0(list.length)} curso${list.length === 1 ? '' : 's'} encontrado${list.length === 1 ? '' : 's'}`;
      const rows = list.slice(0, shown);
      const cls = (c) => (c.n || c.hm ? ` class="${[c.n ? 'n' : '', c.hm ? 'hm' : ''].join(' ').trim()}"` : '');
      $('#tbl').innerHTML = `<div class="tbl-wrap"><table class="t"><thead><tr><th scope="col"><span class="sr">Comparar</span></th>${COURSE_COLS.map((c) => `<th scope="col"${cls(c)} aria-sort="${c.k === sk ? (dir === 1 ? 'ascending' : 'descending') : 'none'}"><button data-sort="${c.k}" title="${esc(c.h || 'Ordenar por ' + c.t)}">${c.ts ? `<span class="tl">${esc(c.t)}</span><span class="ts">${esc(c.ts)}</span>` : esc(c.t)} <span class="arr">${c.k === sk ? (dir === 1 ? '▲' : '▼') : '↕'}</span></button></th>`).join('')}</tr></thead>
        <tbody>${rows.map((c) => `<tr class="clk" data-id="${c.id}"><td><input type="checkbox" data-cmp="${c.id}" aria-label="Selecionar ${esc(c.sigla || c.nome)} ${esc(c.mun)} para comparar"${selected.has(c.id) ? ' checked' : ''}></td>${COURSE_COLS.map((col) => `<td${cls(col)}>${col.f(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${COURSE_COLS.length + 1}" class="muted">Nenhum curso com esses filtros.</td></tr>`}</tbody></table></div>
        ${list.length > shown ? `<div class="more"><button class="btn" id="more" type="button">Mostrar mais ${Math.min(100, list.length - shown)} (de ${n0(list.length - shown)} restantes)</button></div>` : ''}`;
      if ($('#more')) $('#more').addEventListener('click', () => { shown += 100; window.__keepScroll = true; render(); });
      $$('#tbl [data-sort]').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.sort; const cur = p.get('sort');
        if (cur === k) p.set('dir', dir === 1 ? 'desc' : 'asc'); else { p.set('sort', k); p.delete('dir'); }
        setQuery(p); render();
      }));
      $$('#tbl tr.clk').forEach((tr) => tr.addEventListener('click', (e) => { if (e.target.closest('a,input')) return; location.hash = '#/curso/' + tr.dataset.id; }));
      $$('#tbl [data-cmp]').forEach((cb) => cb.addEventListener('change', () => {
        if (cb.checked) { if (selected.size >= 4) { cb.checked = false; alert('Compare até 4 cursos por vez.'); return; } selected.add(cb.dataset.cmp); } else selected.delete(cb.dataset.cmp);
        updCmp();
      }));
      $('#csv').onclick = () => downloadCSV('enamed2026_cursos.csv',
        ['co_curso', 'co_ies', 'ies', 'sigla', 'municipio', 'uf', 'regiao', 'categoria_administrativa', 'organizacao_academica', 'concluintes_inscritos', 'concluintes_participantes', 'concluintes_proficientes', 'pct_proficientes', 'conceito', 'posicao_brasil', 'nota_media_concluintes_microdados', 'separacao_grupos (exata|deducao|estimada: medias estimadas)', 'quartanistas_inscritos', 'quartanistas_com_nota', 'nota_media_quartanistas', 'pct_quartanistas_nota_60'],
        list.map((c) => [c.id, c.ies, c.nome, c.sigla, c.mun, c.uf, c.reg, c.categ, c.org, c.of ? c.of.ins : '', c.of ? c.of.part : '', c.of ? c.of.prof : '', c.pctOf != null ? String(c.pctOf).replace('.', ',') : '', c.conc || '', c.rank || '', c.notaC != null ? String(c.notaC).replace('.', ',') : '', c.split || '', c.ins_quart, c.split ? c.m.q.valid : '', c.notaQ != null ? String(c.notaQ).replace('.', ',') : '', c.pctQ != null ? String(c.pctQ).replace('.', ',') : '']));
    };
    const upd = () => { shown = 60; setQuery(p); render(); };
    let tq;
    $('#f-q').addEventListener('input', (e) => { clearTimeout(tq); tq = setTimeout(() => { e.target.value ? p.set('q', e.target.value) : p.delete('q'); upd(); }, 150); });
    $('#f-loc').addEventListener('change', (e) => { p.delete('uf'); p.delete('reg'); const v = e.target.value; if (v.startsWith('u:')) p.set('uf', v.slice(2)); if (v.startsWith('r:')) p.set('reg', v.slice(2)); upd(); });
    $('#f-cat').addEventListener('change', (e) => { e.target.value ? p.set('cat', e.target.value) : p.delete('cat'); upd(); });
    $('#f-org').addEventListener('change', (e) => { e.target.value ? p.set('org', e.target.value) : p.delete('org'); upd(); });
    $$('#f-c .chip').forEach((b) => b.addEventListener('click', () => {
      b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
      const v = $$('#f-c .chip').filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.dataset.c);
      v.length ? p.set('c', v.join(',')) : p.delete('c'); upd();
    }));
    ['pmin', 'pmax', 'nmin', 'nmax'].forEach((k) => $('#f-' + k).addEventListener('input', (e) => { e.target.value !== '' ? p.set(k, e.target.value) : p.delete(k); upd(); }));
    $('#f-todos').addEventListener('change', (e) => { e.target.checked ? p.set('todos', '1') : p.delete('todos'); upd(); });
    $('#f-clear').addEventListener('click', () => { location.hash = '#/cursos'; });
    render();
  };

  // ------------------------------------------------------------------ página do curso
  routes.curso = async (main, [id]) => {
    const c = DATA.byId.get(id);
    if (!c) throw new Error('Curso não encontrado: ' + id);
    main.innerHTML = '<div class="loading">Carregando o curso…</div>';
    const d = await detail(id);
    const nac = DATA.nac;
    const br = nac.oficial.brasil;
    const ies = DATA.ies.get(c.ies);
    const irmaos = ies.cursos.filter((x) => x.id !== c.id);
    const nConc = br.com_conceito;
    const mc = c.m.c, mq = c.m.q;
    const quartOnly = !c.of;
    const sep = !!c.split; // há separação concluinte/quartanista (exata, por dedução ou estimada)?
    const est = c.est;      // separação estimada por modelo
    const cv = DATA.meta.modelo.cv_sem_enare;

    let html = `<div class="crumbs"><a href="#/cursos">Cursos</a> › <a href="#/cursos?uf=${c.uf}">${esc(UF_NOME[c.uf])}</a> › <a href="#/cursos?mun=${c.co_mun}">${esc(c.mun)}</a></div>
      <div class="course-head">${ccBadge(c.conc, true)}<div>
        <div class="eyebrow">Curso de medicina · ENAMED 2026</div>
        <h1>${esc(c.sigla || c.nome)} — ${esc(c.mun)}/${esc(c.uf)}</h1>
        <p class="muted" style="margin:0">${esc(c.nome)} · ${esc(c.categ)} · ${esc(c.org)}${c.of && c.of.cebas === 'Sim' ? ' · CEBAS' : ''}<br><span class="small">Código do curso ${esc(c.id)} · código da IES ${esc(c.ies)} · ${esc(c.reg)}</span></p>
      </div></div>`;

    if (quartOnly) {
      html += `<div class="note warn">Este curso ainda não tem concluintes: só teve <b>quartanistas</b> (4º ano) inscritos no ENAMED 2026. Por isso não tem conceito nem resultado oficial. Abaixo, os resultados dos quartanistas a partir dos microdados.</div>`;
    }
    // ---- bloco oficial
    if (c.of) {
      const o = c.of;
      const sc = o.conceito === 'SC';
      html += `<section class="card"><div class="card-head"><h2>Resultado oficial (Inep)</h2><span class="pill">Planilha Conceito Enamed 2026</span></div>
        ${sc ? `<p>Curso <b>sem conceito (SC)</b>: o Inep divulga os inscritos (${n0(o.ins)}), mas não o número de participantes nem de proficientes.</p>` : `
        <div class="tiles" style="margin-top:4px">
          <div class="tile"><div class="v">${pct(o.pct)}</div><div class="l">concluintes proficientes (nota ≥ 60) · Brasil ${pct(br.pct)}</div></div>
          <div class="tile"><div class="v">${n0(o.prof)} <span class="muted" style="font-size:1rem">de ${n0(o.part)}</span></div><div class="l">proficientes entre os participantes (${n0(o.ins)} inscritos)</div></div>
          <div class="tile"><div class="v">${o.conceito}</div><div class="l">Conceito Enamed (faixa: ${CONCEITO_FAIXA[o.conceito]})</div></div>
          <div class="tile"><div class="v">${c.rank}º</div><div class="l">de ${n0(nConc)} cursos com conceito, pelo % de proficientes</div></div>
        </div>
        <div id="pcp-track"></div>`}
      </section>`;
    }
    // ---- microdados
    html += `<section class="card"><div class="card-head"><h2>Notas nos microdados</h2><span class="pill">Microdados Enamed 2026</span></div>
      ${c.split === 'exata' ? `<p class="small muted">O arquivo de notas não diz quem é concluinte e quem é quartanista. Os grupos abaixo seguem a data de conclusão do curso informada pela coordenação (concluinte = conclusão prevista até o 1º semestre de 2027). <span class="pill ok">Neste curso, essa separação reproduz exatamente os inscritos${c.of && c.of.part != null ? ', participantes e proficientes' : ''} oficiais.</span></p>`
        : c.split === 'deducao' ? `<p class="small muted">O arquivo de notas não diz quem é concluinte e quem é quartanista. <span class="pill ok">Neste curso, a separação é exata por dedução:</span> ${esc(c.split_motivo)}</p>`
        : est ? `<div class="note est-note"><b>Parte destes números é estimada.</b> O arquivo de notas não diz quem é concluinte e quem é quartanista, e neste curso a data de conclusão informada pela coordenação não confere com o tipo de inscrição registrado pelo Inep (${n0(c.ins_conc)} concluintes e ${n0(c.ins_quart)} quartanistas inscritos). Por isso:
            <ul style="margin:6px 0 0 18px;padding:0">
              <li><b>Exatos:</b> concluintes com nota (${n0(mc.valid)}) e proficientes (${n0(mc.prof)}), da planilha do Inep; quartanistas com nota (${n0(mq.valid)}) e com nota ≥ 60 (${n0(mq.prof)}, ${pct(mq.pct)}), pela diferença entre o total do curso e os concluintes oficiais.</li>
              <li><b>Limites exatos:</b> a nota média dos concluintes está entre <b>${n1(mc.lo)}</b> e <b>${n1(mc.hi)}</b>, as médias possíveis com essas contagens.</li>
              <li><b>Estimados (≈):</b> médias, medianas, distribuições, acerto por área e por questão de cada grupo. Vêm de um modelo treinado nos ${n0(DATA.meta.modelo.treino_cursos)} cursos em que a separação é exata, ajustado para respeitar as contagens oficiais. Testado nesses cursos, errou a média dos concluintes em ${n1(cv.conc.mae)} ponto em média (90% dos cursos com erro até ${n1(cv.conc.p90)}), mesmo sem usar a opção pelo Enare. <a href="#/metodologia">Como funciona</a>.</li>
            </ul></div>`
        : `<div class="note warn"><b>Neste curso, os microdados não permitem separar concluintes de quartanistas.</b> O arquivo de notas não traz o tipo de inscrição; o único indício é a data de conclusão informada pela coordenação, e ela não confere com o Inep: indica ${n0(nCdat)} estudante(s) com conclusão até 2027/1, mas o Inep registra ${n0(c.ins_conc)} concluinte(s) e ${n0(c.ins_quart)} quartanista(s) inscritos. Por isso, os números abaixo são de <b>todos os estudantes do curso juntos</b> e não são comparáveis com o resultado oficial, que considera só os concluintes${c.of && c.of.pct != null ? ` (${pct(c.of.pct)} de proficientes)` : ''}.</div>`}
      ${table([
        { t: 'Grupo', f: (r) => r.g },
        { t: 'Inscritos', n: 1, f: (r) => n0(r.s.n) },
        { t: 'Com nota', n: 1, f: (r) => n0(r.s.valid) },
        { t: 'Nota média', n: 1, f: (r) => e1(r.s.mean, r.e) + (r.e && r.s.lo != null ? `<div class="tiny muted">entre ${n1(r.s.lo)} e ${n1(r.s.hi)}</div>` : '') },
        { t: 'Mediana', n: 1, f: (r) => e1(r.s.median, r.e) },
        { t: '25%–75%', n: 1, f: (r) => (r.s.p25 != null ? e1(r.s.p25, r.e) + ' – ' + e1(r.s.p75, r.e) : '—') },
        { t: 'Nota ≥ 60', n: 1, f: (r) => (r.s.valid ? pct(r.s.pct) : '—') },
        { t: 'Brasil (mesmo grupo)', n: 1, f: (r) => (r.b ? `${n1(r.b.mean)} · ${pct(r.b.pct)}` : '—') },
      ], sep ? [
        { g: '<i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:var(--s1);margin-right:6px"></i>Concluintes', s: mc, b: nac.grupos.conc.stats, e: est },
        { g: '<i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:var(--s2);margin-right:6px"></i>Quartanistas', s: mq, b: nac.grupos.quart.stats, e: est },
        { g: 'Todos do curso', s: c.m.all, b: nac.grupos.enade.stats },
      ] : [
        { g: 'Todos os estudantes do curso (concluintes e quartanistas juntos)', s: c.m.all, b: nac.grupos.enade.stats },
      ])}
      <p class="tiny muted" style="margin-top:6px">Inscritos por tipo de inscrição (arquivo 1 dos microdados): ${n0(c.ins_conc)} concluintes e ${n0(c.ins_quart)} quartanistas. Ausentes: ${n0(c.m.all.aus)}. Eliminados: ${n0(c.m.all.elim)}. ${n0(c.enare)} inscritos optaram por usar a nota no Enare.${c.m.all.p555 !== c.m.all.valid ? ` ${n0(c.m.all.p555 - c.m.all.valid)} participante(s) com resultado válido têm a nota omitida pelo Inep (LGPD).` : ''}</p>
      ${sep ? '' : '<p class="tiny muted">Brasil: todos os concluintes e quartanistas que fizeram o exame.</p>'}
      <div class="tabs" role="tablist" id="htabs"${sep ? '' : ' hidden'}>
        <button role="tab" aria-selected="${!sep}" data-g="all" hidden>Todos</button>
        <button role="tab" aria-selected="${sep && !quartOnly}" data-g="c"${mc.valid ? '' : ' disabled'}>Concluintes × Brasil</button>
        <button role="tab" aria-selected="${sep && quartOnly}" data-g="q"${mq.valid ? '' : ' disabled'}>Quartanistas × Brasil</button>
        <button role="tab" aria-selected="false" data-g="cq"${mc.valid && mq.valid ? '' : ' disabled'}>Concluintes × quartanistas</button>
      </div>
      <div id="hist"></div>
    </section>`;

    // ---- áreas
    html += `<div class="grid g2"><section class="card"><h2>Acerto por área</h2><p class="small muted">% médio de acerto nas questões de cada área (só a prova de 13/09; a reaplicação tem outra composição). A barra é o curso; o traço vertical, o Brasil no mesmo grupo.</p>${sep ? '' : '<p class="small">Todos os estudantes do curso juntos (concluintes e quartanistas), comparados com todos os do Brasil.</p>'}<div class="tabs" role="tablist" id="atabs"${sep ? '' : ' hidden'}><button role="tab" data-g="all" aria-selected="${!sep}" hidden>Todos</button><button role="tab" data-g="c" aria-selected="${sep && !quartOnly}"${d.areas.c ? '' : ' disabled'}>Concluintes</button><button role="tab" data-g="q" aria-selected="${sep && quartOnly}"${d.areas.q ? '' : ' disabled'}>Quartanistas</button></div><div id="areas"></div></section>`;
    // ---- pcp e posição
    html += `<section class="card"><h2>Posição entre os cursos</h2><div id="pos"></div></section></div>`;
    // ---- questões
    html += `<section class="card"><h2>Questão a questão</h2><div id="itens"></div></section>`;
    // ---- avaliação pelos estudantes
    html += `<section class="card"><h2>O que os estudantes dizem do curso</h2><div id="aval"></div></section>`;
    // ---- perfil
    html += `<section class="card"><h2>Perfil dos estudantes do curso</h2><p class="small muted">Respostas de todos os inscritos do curso (concluintes e quartanistas juntos: nos microdados, os arquivos de perfil não permitem separar os grupos). Distribuições com menos de ${DATA.meta.min_perfil} respondentes ficam ocultas.</p><div id="perfil"></div></section>`;
    html += `<section class="card"><h2>Percepção da prova</h2><p class="small muted">Questionário respondido no dia da prova pelos presentes com resultado válido (concluintes e quartanistas do curso).</p><div id="perc"></div></section>`;
    if (irmaos.length) html += `<section class="card"><h2>Outros cursos de ${esc(c.sigla || c.nome)}</h2>${courseMiniTable(irmaos)}</section>`;
    main.innerHTML = html;

    // pcp track
    if ($('#pcp-track')) $('#pcp-track').innerHTML = pcpTrack(c.pctOf);

    // histogram tabs
    const brHist5 = (g) => { const h = nac.grupos[g].hist1; const out = []; for (let i = 0; i < 100; i += 5) out.push(sum(h.slice(i, i + 5))); return out; };
    const eN = est ? ' (estimativa)' : '';
    const drawHist = (g) => {
      let s;
      if (g === 'all') s = [{ name: 'Todos os estudantes do curso', color: 'var(--s1)', values: d.hist.all }, { name: 'Todos os estudantes do Brasil', color: 'var(--ink-3)', values: brHist5('enade') }];
      else if (g === 'c') s = [{ name: 'Concluintes do curso' + eN, color: 'var(--s1)', values: d.hist.c }, { name: 'Concluintes do Brasil', color: 'var(--ink-3)', values: brHist5('conc') }];
      else if (g === 'q') s = [{ name: 'Quartanistas do curso' + eN, color: 'var(--s2)', values: d.hist.q }, { name: 'Quartanistas do Brasil', color: 'var(--ink-3)', values: brHist5('quart') }];
      else s = [{ name: 'Concluintes do curso' + eN, color: 'var(--s1)', values: d.hist.c }, { name: 'Quartanistas do curso' + eN, color: 'var(--s2)', values: d.hist.q }];
      $('#hist').innerHTML = histogram(s, 5, { cut: 60, aria: 'Distribuição das notas do curso' }) + '<p class="tiny muted">Cada barra é a % do grupo naquela faixa de 5 pontos.' + (est && g !== 'all' ? ' Distribuição estimada: o total de cada grupo e a parte acima de 60 são exatos; a forma dentro de cada lado do 60 é estimada.' : '') + '</p>';
    };
    tabs('#htabs', drawHist);

    // áreas
    const drawAreas = (g) => {
      const a = d.areas[g], b = nac.grupos[{ all: 'enade', c: 'conc', q: 'quart' }[g]].areas;
      const col = g === 'q' ? 'var(--s2)' : 'var(--s1)';
      const ap = est && g !== 'all' ? '≈' : '';
      $('#areas').innerHTML = (ap ? '<p class="tiny muted">Valores estimados (≈) para este curso.</p>' : '') + (a ? hbars(DATA.meta.areas.map((ar, i) => ({ label: ar.nome, v: a[i], mark: b[i], color: col, val: `${ap}${pct(a[i])} <span class="tiny">(${sgn(a[i] - b[i])})</span>`, tip: `<b>${esc(ar.nome)}</b> (${ar.max} questões válidas)<div class="r"><span>Curso</span><b>${pct(a[i])}</b></div><div class="r"><span>Brasil</span><span>${pct(b[i])}</span></div>` })), { max: 100 }) + `<div class="legend" style="margin-top:8px"><span><i style="background:${col}"></i>Curso</span><span><i class="line" style="background:var(--brasil)"></i>Brasil</span></div>` : '<p class="muted">Sem notas neste grupo.</p>');
    };
    tabs('#atabs', drawAreas);

    // posição
    if (c.of && c.pctOf != null) {
      const same = DATA.cursos.filter((x) => x.pctOf != null && x.uf === c.uf).sort((a, b) => b.pctOf - a.pctOf);
      const sameCat = DATA.cursos.filter((x) => x.pctOf != null && x.categ === c.categ).sort((a, b) => b.pctOf - a.pctOf);
      const pos = (arr) => 1 + arr.filter((x) => x.pctOf > c.pctOf).length;
      $('#pos').innerHTML = `<dl class="kv">
        <dt>No Brasil</dt><dd><b>${c.rank}º</b> de ${n0(nConc)} cursos com conceito</dd>
        <dt>Em ${esc(UF_NOME[c.uf])}</dt><dd><b>${pos(same)}º</b> de ${same.length}</dd>
        <dt>Na rede (${esc(c.categ)})</dt><dd><b>${pos(sameCat)}º</b> de ${sameCat.length}</dd>
        <dt>Acima do % do Brasil?</dt><dd>${c.pctOf >= brasilPct() ? 'Sim' : 'Não'}: ${sgn(c.pctOf - brasilPct())} pontos percentuais</dd>
        ${sep && mc.mean != null ? `<dt>Nota média (concluintes)</dt><dd>${e1(mc.mean, est)}${est ? ` (entre ${n1(mc.lo)} e ${n1(mc.hi)})` : ""} · Brasil ${n1(nac.grupos.conc.stats.mean)}</dd>` : ''}
      </dl><p class="tiny muted" style="margin-top:8px">Empates dividem a posição. A posição usa o % oficial de concluintes proficientes, a mesma base do conceito.</p>
      <p><a href="#/cursos?uf=${c.uf}">Ver todos os cursos de ${esc(UF_NOME[c.uf])}</a> · <a href="#/comparar?ids=${c.id}">Comparar com outros</a></p>`;
    } else {
      $('#pos').innerHTML = `<p class="muted">Sem % oficial de proficientes para posicionar o curso.</p><p><a href="#/cursos?uf=${c.uf}&todos=1">Ver cursos de ${esc(UF_NOME[c.uf])}</a></p>`;
    }

    // itens
    const it = DATA.prova.aplicacao.filter((r) => r.st === 'valida');
    const itC = sep ? d.itens_c : d.itens_all, itN = sep ? d.itens_c_n : d.itens_all_n;
    const itQuem = sep ? 'concluintes' : 'estudantes (concluintes e quartanistas juntos)';
    const itEst = est ? ' <b>Neste curso, o acerto dos concluintes é estimado (≈)</b>, porque os microdados não dizem quais respostas são de concluintes.' : '';
    if (itC && itN >= 10) {
      const rows = it.map((r) => ({ p1: r.p1, p2: r.p2, cur: itC[r.p1], br: sep ? r.conc.ac : r.enade.ac, b: r.b })).filter((r) => r.cur != null).map((r) => ({ ...r, diff: r.cur - r.br }));
      const worst = rows.filter((r) => r.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 8);
      const best = rows.filter((r) => r.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 8);
      const W = 720, H = 200, ml = 36, mt = 10, mb = 26, iw = W - ml - 10, ih = H - mt - mb;
      const maxd = Math.max(20, ...rows.map((r) => Math.abs(r.diff)));
      const y = (v) => mt + ih / 2 - (ih / 2) * (v / maxd);
      const bw = iw / rows.length;
      let g = `<line class="ax" x1="${ml}" x2="${W - 10}" y1="${y(0)}" y2="${y(0)}"/>`;
      [-maxd, -maxd / 2, maxd / 2, maxd].forEach((v) => { g += `<line class="gl" x1="${ml}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end">${v > 0 ? '+' : ''}${Math.round(v)}</text>`; });
      rows.forEach((r, i) => { const yy = Math.min(y(0), y(r.diff)); const h = Math.abs(y(r.diff) - y(0)); g += `<rect x="${ml + i * bw + 0.5}" y="${yy}" width="${Math.max(1, bw - 1.5)}" height="${Math.max(0.5, h)}" fill="${r.diff >= 0 ? 'var(--s1)' : 'var(--s2)'}"${tipAttr(`<b>Questão ${r.p1}</b> (caderno 1) · ${r.p2} (caderno 2)<div class="r"><span>Curso${est ? ' (estimativa)' : ''}</span><b>${pct(r.cur)}</b></div><div class="r"><span>Brasil</span><span>${pct(r.br)}</span></div><div class="r"><span>Diferença</span><span>${sgn(r.diff)} p.p.</span></div>`)}/>`; });
      g += `<text x="${ml + iw / 2}" y="${H - 4}" text-anchor="middle">as ${rows.length} questões válidas, na ordem do caderno 1</text>`;
      const lst = (arr) => !arr.length ? '<p class="muted small">Nenhuma.</p>' : `<ol style="margin:0;padding-left:20px">${arr.map((r) => `<li>Questão ${r.p1}: ${est ? '≈' : ''}${pct(r.cur)} no curso × ${pct(r.br)} no Brasil (<b>${sgn(r.diff)}</b> p.p.)</li>`).join('')}</ol>`;
      $('#itens').innerHTML = `<p class="small muted">Diferença, em pontos percentuais, entre o acerto dos ${itQuem} do curso (${n0(itN)} com nota na prova de 13/09) e o dos ${itQuem} do Brasil em cada questão.${itEst} Com turmas pequenas, cada aluno pesa muito: trate como pista, não como diagnóstico.</p>
        <div class="legend"><span><i style="background:var(--s1)"></i>curso acima do Brasil</span><span><i style="background:var(--s2)"></i>curso abaixo do Brasil</span></div>
        <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diferença de acerto por questão entre o curso e o Brasil">${g}</svg>
        <div class="grid g2" style="margin-top:10px"><div><h3>Mais abaixo do Brasil <span class="tiny muted">(nº no caderno 1)</span></h3>${lst(worst)}</div><div><h3>Mais acima do Brasil <span class="tiny muted">(nº no caderno 1)</span></h3>${lst(best)}</div></div>
        <p class="small"><a href="#/prova">Ver gabarito e estatísticas de cada questão</a></p>`;
    } else {
      $('#itens').innerHTML = `<p class="muted">São necessários ao menos 10 ${sep ? 'concluintes' : 'estudantes'} com nota na prova de 13/09 para comparar questão a questão${itN ? ` (este curso tem ${itN})` : ''}.</p>`;
    }

    // avaliação
    if (d.avaliacao) {
      const A = d.avaliacao, B = nac.avaliacao_curso;
      const rec = (v, t) => (A[v] && A[v].n ? `<div class="tile"><div class="v">${n1(A[v].mean)}</div><div class="l">${t} (0 a 10) · Brasil ${n1(B[v].mean)} · ${n0(A[v].n)} respostas</div></div>` : '');
      const items = Object.keys(A).filter((k) => /^QE_I(1[89]|[2-4]\d|5[0-6])$/.test(k) && A[k].n >= DATA.meta.min_perfil);
      const sorted = items.map((k) => ({ k, a: A[k].mean, b: B[k].mean, d: A[k].mean - B[k].mean }));
      $('#aval').innerHTML = `<div class="tiles">${rec('QE_I57', 'recomendariam o curso')}${rec('QE_I58', 'recomendariam a instituição')}</div>
        <p class="small muted">Média de concordância de 1 (discordo totalmente) a 6 (concordo totalmente) com cada afirmação do Questionário do Estudante. Não entram na média “não sei” e “não se aplica”. Barra: curso. Traço: Brasil.</p>
        ${sorted.length ? hbars(sorted.map((r) => ({ label: shortQ(r.k), v: r.a - 1, mark: r.b - 1, val: `${n2(r.a)} <span class="tiny">(${sgn(r.d, n2)})</span>`, tip: `<b>${esc(qdesc('enade', r.k))}</b><div class="r"><span>Curso</span><b>${n2(r.a)}</b></div><div class="r"><span>Brasil</span><span>${n2(r.b)}</span></div><div class="r"><span>Respostas</span><span>${n0(A[r.k].n)}</span></div>` })), { max: 5 }) : '<p class="muted">Poucas respostas.</p>'}
        <p class="tiny muted">Escala da barra: de 1 (vazia) a 6 (cheia). Passe o mouse para ler a afirmação completa.</p>`;
    } else $('#aval').innerHTML = '<p class="muted">Sem respostas do Questionário do Estudante para este curso.</p>';

    // perfil
    $('#perfil').innerHTML = perfilBlocks(d.perfil, nac.perfil_enade);
    $('#perc').innerHTML = percepcaoBlocks(d.percepcao, nac.percepcao.enade, 'enade');
  };

  function tabs(sel, cb) {
    const el = $(sel);
    const btns = $$('button', el);
    const pick = (b) => { btns.forEach((x) => x.setAttribute('aria-selected', x === b)); cb(b.dataset.g); };
    btns.forEach((b) => b.addEventListener('click', () => { if (!b.disabled) pick(b); }));
    const cur = btns.find((b) => b.getAttribute('aria-selected') === 'true' && !b.disabled) || btns.find((b) => !b.disabled);
    if (cur) pick(cur);
  }

  function pcpTrack(p) {
    const W = 720, H = 64, ml = 8, mr = 8, y = 24, iw = W - ml - mr;
    const x = (v) => ml + (iw * v) / 100;
    let g = '';
    [[0, 40, 1], [40, 60, 2], [60, 75, 3], [75, 90, 4], [90, 100, 5]].forEach(([a, b, k]) => {
      g += `<rect x="${x(a) + 1}" y="${y}" width="${x(b) - x(a) - 2}" height="14" rx="3" fill="var(--c${k})"${tipAttr(`<b>Conceito ${k}</b>: ${CONCEITO_FAIXA[k]}`)}/><text x="${(x(a) + x(b)) / 2}" y="${y + 30}" text-anchor="middle">conceito ${k}</text>`;
    });
    [0, 40, 60, 75, 90, 100].forEach((v) => { g += `<text x="${x(v)}" y="${y - 6}" text-anchor="middle" class="tiny">${v}%</text>`; });
    const bx = x(brasilPct());
    g += `<line x1="${bx}" x2="${bx}" y1="${y - 2}" y2="${y + 16}" stroke="var(--brasil)" stroke-width="2" stroke-dasharray="2 2"/>`;
    if (p != null) g += `<path d="M${x(p)} ${y + 16} l-7 10 h14 z" fill="var(--ink)" transform="translate(0,-2)"/><line x1="${x(p)}" x2="${x(p)}" y1="${y - 3}" y2="${y + 17}" stroke="var(--ink)" stroke-width="3"/>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="O curso tem ${p != null ? nf1.format(p) : '—'}% de proficientes, na régua dos conceitos">${g}</svg><div class="legend"><span><i class="line" style="background:var(--ink);height:3px"></i>este curso (${pct(p)})</span><span><i class="line" style="background:var(--brasil)"></i>Brasil (${pct(brasilPct())}, tracejado)</span></div>`;
  }

  function courseMiniTable(list) {
    const rows = list.slice().sort((a, b) => (b.pctOf ?? -1) - (a.pctOf ?? -1));
    return table([
      { t: 'Curso', f: (c) => courseLink(c) },
      { t: 'Concluintes', n: 1, f: (c) => (c.of ? n0(c.of.part ?? c.of.ins) : '—') },
      { t: 'Proficientes', n: 1, f: (c) => pct(c.pctOf) },
      { t: 'Conceito', n: 1, f: (c) => ccBadge(c.conc) },
      { t: 'Quartanistas', n: 1, f: (c) => n0(c.ins_quart) },
    ], rows);
  }

  const SHORT = {
    QE_I18: 'Oportunidades de extensão', QE_I19: 'Iniciação científica', QE_I20: 'TCC contribuiu', QE_I21: 'Relação professor-aluno', QE_I22: 'Planos de ensino discutidos', QE_I23: 'Bibliografia útil', QE_I24: 'Avaliações coerentes', QE_I25: 'Domínio dos professores', QE_I26: 'Avaliações diversificadas', QE_I27: 'Devolutivas das avaliações', QE_I28: 'Participação ativa nas aulas', QE_I29: 'Professores e preceptores suficientes', QE_I30: 'Equipamentos nas práticas', QE_I31: 'Apoio para superar dificuldades', QE_I32: 'Coordenação disponível', QE_I33: 'Teoria articulada à prática', QE_I34: 'Conhecimento atualizado', QE_I35: 'Disciplinas contribuíram', QE_I36: 'Pensamento crítico', QE_I37: 'Avaliação das condições do curso', QE_I38: 'Acesso à bibliografia', QE_I39: 'Salas de aula adequadas', QE_I40: 'Ambientes de prática adequados', QE_I41: 'Laboratórios de habilidades', QE_I42: 'Simulação de alta fidelidade', QE_I43: 'Integração com o sistema de saúde',
    QE_I44: 'Aprendi: integrar básico e clínico', QE_I45: 'Aprendi: cuidado ético e humanizado', QE_I46: 'Aprendi: usar evidências científicas', QE_I47: 'Aprendi: metodologias ativas (PBL)', QE_I48: 'Aprendi: estágios na rede pública', QE_I49: 'Aprendi: estágios na rede privada', QE_I50: 'Aprendi: comunicação efetiva', QE_I51: 'Aprendi: equipe multiprofissional', QE_I52: 'Aprendi: tecnologia em saúde', QE_I53: 'Aprendi: liderança e gestão', QE_I54: 'Aprendi: refletir sobre a formação', QE_I55: 'Aprendi: contexto local e regional', QE_I56: 'Aprendi: atenção integral',
  };
  const shortQ = (k) => SHORT[k] || k;

  const PERFIL_Q = [
    ['TP_SEXO', 'Sexo'], ['NU_IDADE', 'Idade'], ['QE_I03', 'Cor ou raça'], ['QE_I09', 'Renda familiar'], ['QE_I11', 'Ingresso por ação afirmativa'], ['QE_I13', 'Bolsa ou financiamento'], ['QE_I05', 'Alguém da família com curso superior'], ['QE_I06', 'Escolaridade da mãe'], ['QE_I07', 'Escolaridade do pai'], ['QE_I08', 'Situação financeira'], ['QE_I10', 'Trabalhou durante o curso'], ['QE_I12', 'Por que escolheu a instituição'], ['QE_I14', 'O que dificultou a permanência'], ['QE_I15', 'Auxílio permanência'], ['QE_I16', 'Bolsa acadêmica (várias respostas)'], ['QE_I17', 'Horas de estudo por semana'], ['QE_I01', 'Estado civil'], ['QE_I02', 'Filhos'], ['QE_I04', 'Deficiência, TEA, TDAH etc. (várias respostas)'], ['CO_TURNO_GRADUACAO', 'Turno'],
  ];
  const IDADE_FX = ['até 22', '23–24', '25–26', '27–29', '30–34', '35 ou mais'];
  const SEXO = { F: 'Feminino', M: 'Masculino', 9: 'Indefinido' };
  const TURNO = { 1: 'Matutino', 2: 'Vespertino', 3: 'Integral', 4: 'Noturno' };

  function distRows(v, obj, ref, fonte = 'enade') {
    // retorna linhas {label, share, refShare, n}
    if (v === 'NU_IDADE') {
      const t = sum(obj.faixas) || 1, tr = ref ? sum(ref.faixas) || 1 : 1;
      return obj.faixas.map((n, i) => ({ label: IDADE_FX[i], n, share: (100 * n) / t, ref: ref ? (100 * ref.faixas[i]) / tr : null }));
    }
    const multi = v === 'QE_I04' || v === 'QE_I16' || v === 'NU_QUESTAO_04';
    const keys = Object.keys(obj.c).filter((k) => k !== '.' && k !== '' && k !== '*');
    const denom = multi ? obj.n : sum(keys.map((k) => obj.c[k]));
    const rdenom = ref ? (multi ? ref.n : sum(Object.keys(ref.c).filter((k) => k !== '.' && k !== '' && k !== '*').map((k) => ref.c[k]))) : 1;
    const allKeys = [...new Set([...keys, ...(ref ? Object.keys(ref.c).filter((k) => k !== '.' && k !== '' && k !== '*') : [])])].sort();
    const name = (k) => (v === 'TP_SEXO' ? SEXO[k] || k : v === 'CO_TURNO_GRADUACAO' ? TURNO[k] || k : lab(fonte, v, k));
    return allKeys.map((k) => ({ label: name(k), n: obj.c[k] || 0, share: denom ? (100 * (obj.c[k] || 0)) / denom : 0, ref: ref && rdenom ? (100 * (ref.c[k] || 0)) / rdenom : null }));
  }

  function perfilBlocks(P, R) {
    return `<div class="grid g2">${PERFIL_Q.map(([v, t]) => {
      const o = P[v];
      if (!o) return '';
      if (o.suprimido) return `<div><h3>${esc(t)}</h3><p class="muted small">Menos de ${DATA.meta.min_perfil} respostas.</p></div>`;
      const rows = distRows(v, o, R[v]);
      const extra = v === 'NU_IDADE' ? `<p class="tiny muted">Idade média ${n1(o.mean)} anos (Brasil ${n1(R[v].mean)}); mediana ${n1(o.median)}.</p>` : '';
      return `<div><h3 title="${esc(v === 'TP_SEXO' ? 'Sexo' : v === 'NU_IDADE' ? 'Idade no dia da prova' : qdesc('enade', v))}">${esc(t)}</h3>${hbars(rows.map((r) => ({ label: r.label, v: r.share, mark: r.ref, val: pct(r.share), tip: `<b>${esc(r.label)}</b><div class="r"><span>Curso</span><b>${pct(r.share)} (${n0(r.n)})</b></div>${r.ref != null ? `<div class="r"><span>Brasil</span><span>${pct(r.ref)}</span></div>` : ''}` })), { max: 100 })}<p class="tiny muted">${n0(o.n)} respostas${v === 'QE_I04' || v === 'QE_I16' ? '; cada pessoa pode marcar mais de uma opção' : ''}. Traço: Brasil.</p>${extra}</div>`;
    }).join('')}</div>`;
  }

  function percepcaoBlocks(P, R, fonte) {
    return `<div class="grid g3">${Object.keys(P).map((v) => {
      const o = { c: P[v] }; const ref = R ? { c: R[v] } : null;
      const tot = sum(Object.entries(P[v]).filter(([k]) => k !== '.' && k !== '*').map(([, n]) => n));
      if (tot < DATA.meta.min_perfil) return `<div><h3 style="font-size:.92rem">${esc(qdesc(fonte, v))}</h3><p class="muted small">Menos de ${DATA.meta.min_perfil} respostas.</p></div>`;
      const rows = distRows(v, o, ref, fonte);
      return `<div><h3 style="font-size:.92rem">${esc(qdesc(fonte, v))}</h3>${hbars(rows.map((r) => ({ label: r.label, v: r.share, mark: r.ref, val: pct(r.share), tip: `<b>${esc(r.label)}</b><div class="r"><span>${R ? 'Curso' : 'Respostas'}</span><b>${pct(r.share)} (${n0(r.n)})</b></div>${r.ref != null ? `<div class="r"><span>Brasil</span><span>${pct(r.ref)}</span></div>` : ''}` })), { max: 100 })}<p class="tiny muted">${n0(tot)} respostas válidas.</p></div>`;
    }).join('')}</div>`;
  }

  // ------------------------------------------------------------------ instituições
  routes.instituicoes = (main, _, params) => {
    const p = new URLSearchParams(params);
    main.innerHTML = `<div class="eyebrow">ENAMED 2026 · Medicina</div><h1>Instituições</h1>
      <p class="lead">Os cursos de cada instituição (IES) somados. O % de proficientes da instituição é a soma dos proficientes dividida pela soma dos participantes dos seus cursos com conceito.</p>
      <div class="card"><div class="filters"><div class="f grow">Nome ou sigla<input type="search" id="i-q" placeholder="Ex.: Estácio, Afya, Federal"></div>
      <div class="f">Rede<select id="i-cat"><option value="">Todas</option>${CATEGS.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>
      <div class="f">Mínimo de cursos<select id="i-min"><option value="1">1</option><option value="2">2 ou mais</option><option value="3">3 ou mais</option><option value="5">5 ou mais</option></select></div></div></div>
      <div class="count-line" id="i-cnt"></div><div id="i-tbl"></div>`;
    $('#i-q').value = p.get('q') || ''; $('#i-cat').value = p.get('cat') || ''; $('#i-min').value = p.get('min') || '1';
    let sortK = p.get('sort') || 'pct', dir = p.get('dir') === 'asc' ? 1 : -1;
    const render = () => {
      const q = norm($('#i-q').value).trim(), cat = $('#i-cat').value, min = +$('#i-min').value;
      const list = [...DATA.ies.values()].filter((i) => i.cursos.length >= min && (!cat || i.categ === cat) && (!q || q.split(/\s+/).every((w) => i.key.includes(w))));
      const cols = {
        nome: (i) => norm(i.sigla || i.nome), cursos: (i) => i.cursos.length, part: (i) => i.part, pct: (i) => i.pct, quart: (i) => i.insQ,
      };
      list.sort((a, b) => { const va = cols[sortK](a), vb = cols[sortK](b); if (va == null) return 1; if (vb == null) return -1; return (va < vb ? -1 : va > vb ? 1 : 0) * dir; });
      $('#i-cnt').textContent = `${n0(list.length)} instituições`;
      const th = (k, t, n) => `<th scope="col"${n ? ' class="n"' : ''} aria-sort="${sortK === k ? (dir === 1 ? 'ascending' : 'descending') : 'none'}"><button data-s="${k}">${t} <span class="arr">${sortK === k ? (dir === 1 ? '▲' : '▼') : '↕'}</span></button></th>`;
      $('#i-tbl').innerHTML = `<div class="tbl-wrap"><table class="t"><thead><tr>${th('nome', 'Instituição')}<th scope="col">Rede</th>${th('cursos', 'Cursos', 1)}<th scope="col">Onde</th>${th('part', 'Concluintes', 1)}${th('pct', 'Proficientes', 1)}<th scope="col" class="n">Conceitos</th>${th('quart', 'Quartanistas', 1)}</tr></thead><tbody>
        ${list.map((i) => `<tr class="clk" data-id="${i.id}"><td><a class="nm" href="#/ies/${i.id}">${esc(i.sigla || i.nome)}</a><span class="sub">${esc(i.sigla ? i.nome : '')}</span></td><td>${esc(CATEG_CURTA[i.categ])}</td><td class="n">${i.cursos.length}</td><td><span class="small">${esc(i.muns.slice(0, 3).join(', '))}${i.muns.length > 3 ? ` e mais ${i.muns.length - 3}` : ''}</span></td><td class="n">${n0(i.part)}</td><td class="n">${i.pct != null ? `<span class="bar-cell"><span class="minibar"><b style="width:${i.pct}%"></b><i style="left:${brasilPct()}%"></i></span>${pct(i.pct)}</span>` : '—'}</td><td class="n">${i.cursos.map((c) => ccBadge(c.conc)).join(' ')}</td><td class="n">${n0(i.insQ)}</td></tr>`).join('')}
      </tbody></table></div>`;
      $$('#i-tbl [data-s]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.s; if (sortK === k) dir = -dir; else { sortK = k; dir = k === 'nome' ? 1 : -1; } p.set('sort', sortK); p.set('dir', dir === 1 ? 'asc' : 'desc'); setQuery(p); render(); }));
      $$('#i-tbl tr.clk').forEach((tr) => tr.addEventListener('click', (e) => { if (!e.target.closest('a')) location.hash = '#/ies/' + tr.dataset.id; }));
    };
    const upd = () => { const v = $('#i-q').value; v ? p.set('q', v) : p.delete('q'); $('#i-cat').value ? p.set('cat', $('#i-cat').value) : p.delete('cat'); p.set('min', $('#i-min').value); setQuery(p); render(); };
    $('#i-q').addEventListener('input', upd); $('#i-cat').addEventListener('change', upd); $('#i-min').addEventListener('change', upd);
    render();
  };

  routes.ies = (main, [id]) => {
    const i = DATA.ies.get(id);
    if (!i) throw new Error('Instituição não encontrada: ' + id);
    main.innerHTML = `<div class="crumbs"><a href="#/instituicoes">Instituições</a></div>
      <div class="eyebrow">Instituição · código e-MEC ${esc(i.id)}</div><h1>${esc(i.sigla ? i.sigla + ' — ' : '')}${esc(i.nome)}</h1>
      <p class="muted">${esc(i.categ)} · ${esc(i.org)} · ${i.cursos.length} curso${i.cursos.length > 1 ? 's' : ''} de medicina no ENAMED 2026</p>
      <div class="tiles">
        <div class="tile"><div class="v">${pct(i.pct)}</div><div class="l">concluintes proficientes, somando os cursos com conceito · Brasil ${pct(brasilPct())}</div></div>
        <div class="tile"><div class="v">${n0(i.prof)} <span class="muted" style="font-size:1rem">de ${n0(i.part)}</span></div><div class="l">proficientes entre os concluintes participantes</div></div>
        <div class="tile"><div class="v">${n0(i.insQ)}</div><div class="l">quartanistas inscritos</div></div>
      </div>
      <section class="card"><h2>Cursos</h2>${courseMiniTable(i.cursos)}</section>`;
  };

  // ------------------------------------------------------------------ estados e cidades
  const TILE = { RR: [0, 1], AP: [0, 3], AM: [1, 0], PA: [1, 2], MA: [1, 3], CE: [1, 4], RN: [1, 5], AC: [2, 0], RO: [2, 1], TO: [2, 2], PI: [2, 3], PE: [2, 4], PB: [2, 5], MT: [3, 1], GO: [3, 2], BA: [3, 3], SE: [3, 4], AL: [3, 5], MS: [4, 1], DF: [4, 2], MG: [4, 3], ES: [4, 4], SP: [5, 2], RJ: [5, 3], PR: [6, 2], SC: [7, 2], RS: [8, 2] };
  routes.locais = (main) => {
    const O = DATA.nac.oficial;
    const ufs = Object.keys(UF_NOME);
    const vals = ufs.map((u) => O.uf[u] && O.uf[u].pct).filter((v) => v != null);
    const lo = Math.floor(Math.min(...vals) / 5) * 5, hi = Math.ceil(Math.max(...vals) / 5) * 5;
    const nSteps = 7;
    const step = (v) => (v == null ? null : clamp(Math.floor(((v - lo) / (hi - lo)) * nSteps), 0, nSteps - 1) + 1);
    const ink = (s) => (s >= 4 ? '#fff' : 'var(--ink)');
    main.innerHTML = `<div class="eyebrow">ENAMED 2026 · Medicina</div><h1>Estados e cidades</h1>
      <p class="lead">O % de concluintes proficientes de cada estado: proficientes somados sobre participantes somados, nos cursos com conceito (planilha oficial).</p>
      <div class="grid g2">
        <section class="card"><h2>Mapa por estado</h2><p class="small muted">Cada quadrado é um estado, na posição aproximada do mapa. Quanto mais escuro, maior o % de proficientes. Clique para ver os cursos.</p>
          <div class="tilemap" style="grid-template-rows:repeat(9,auto)">${ufs.map((u) => { const o = O.uf[u]; const s = step(o && o.pct); const [r, cc] = TILE[u]; return `<button style="grid-row:${r + 1};grid-column:${cc + 1};background:${s ? `var(--seq-${s})` : 'var(--surface-2)'};color:${s ? ink(s) : 'var(--ink-2)'}" data-uf="${u}" aria-label="${UF_NOME[u]}: ${o && o.pct != null ? nf1.format(o.pct) + '% proficientes' : 'sem cursos com conceito'}"${tipAttr(`<b>${UF_NOME[u]}</b>${o ? `<div class="r"><span>Cursos</span><span>${o.cursos}</span></div><div class="r"><span>Participantes</span><span>${n0(o.part)}</span></div><div class="r"><span>Proficientes</span><b>${pct(o.pct)}</b></div>` : '<br>sem cursos'}`)}>${u}<small>${o && o.pct != null ? nf0.format(o.pct) + '%' : '—'}</small></button>`; }).join('')}</div>
          <div class="legend" style="margin-top:10px">${Array.from({ length: nSteps }, (_, i) => `<span><i style="background:var(--seq-${i + 1})"></i>${nf1.format(lo + ((hi - lo) * i) / nSteps)}–${nf1.format(lo + ((hi - lo) * (i + 1)) / nSteps)}%</span>`).join('')}</div>
        </section>
        <section class="card"><h2>Por região</h2>${hbars(REGIOES.map((r) => ({ label: r, v: O.regiao[r].pct, mark: brasilPct(), val: `${pct(O.regiao[r].pct)} · ${O.regiao[r].cursos} cursos`, tip: `<b>${r}</b><div class="r"><span>Participantes</span><span>${n0(O.regiao[r].part)}</span></div><div class="r"><span>Proficientes</span><span>${n0(O.regiao[r].prof)}</span></div>` })), { max: 100 })}
          <p class="tiny muted">Traço: Brasil (${pct(brasilPct())}).</p>
          <h2 style="margin-top:18px">Por rede</h2>${hbars(CATEGS.filter((c) => O.categ[c]).map((c) => ({ label: c, v: O.categ[c].pct, mark: brasilPct(), val: `${pct(O.categ[c].pct)} · ${O.categ[c].cursos} cursos`, tip: `<b>${esc(c)}</b><div class="r"><span>Participantes</span><span>${n0(O.categ[c].part)}</span></div><div class="r"><span>Proficientes</span><span>${n0(O.categ[c].prof)}</span></div>` })), { max: 100 })}
        </section>
      </div>
      <section class="card"><h2>Estados</h2>${table([
        { t: 'Estado', f: (u) => `<a class="nm" href="#/cursos?uf=${u}">${esc(UF_NOME[u])}</a> <span class="muted">${u}</span>` },
        { t: 'Cursos', n: 1, f: (u) => n0(O.uf[u] ? O.uf[u].cursos : 0) },
        { t: 'Concluintes', n: 1, f: (u) => n0(O.uf[u] ? O.uf[u].part : 0) },
        { t: 'Proficientes', n: 1, f: (u) => pct(O.uf[u] && O.uf[u].pct) },
        { t: 'Conceitos 1–2', n: 1, f: (u) => n0(O.uf[u] ? (O.uf[u].conceitos['1'] || 0) + (O.uf[u].conceitos['2'] || 0) : 0) },
        { t: 'Conceitos 4–5', n: 1, f: (u) => n0(O.uf[u] ? (O.uf[u].conceitos['4'] || 0) + (O.uf[u].conceitos['5'] || 0) : 0) },
      ], ufs.slice().sort((a, b) => ((O.uf[b] && O.uf[b].pct) ?? -1) - ((O.uf[a] && O.uf[a].pct) ?? -1)))}</section>
      <section class="card"><div class="card-head"><h2>Cidades</h2><input type="search" id="m-q" placeholder="Filtrar cidade" style="width:240px"></div><div id="m-tbl"></div></section>`;
    $$('.tilemap [data-uf]').forEach((b) => b.addEventListener('click', () => { location.hash = '#/cursos?uf=' + b.dataset.uf; }));
    const renderM = () => {
      const q = norm($('#m-q').value).trim();
      const list = [...DATA.muns.values()].filter((m) => !q || m.key.includes(q)).sort((a, b) => b.cursos.length - a.cursos.length || a.mun.localeCompare(b.mun));
      $('#m-tbl').innerHTML = table([
        { t: 'Cidade', f: (m) => `<a class="nm" href="#/cursos?mun=${m.id}&todos=1">${esc(m.mun)}</a> <span class="muted">${m.uf}</span>` },
        { t: 'Cursos', n: 1, f: (m) => n0(m.cursos.length) },
        { t: 'Concluintes', n: 1, f: (m) => n0(m.part) },
        { t: 'Proficientes', n: 1, f: (m) => pct(m.pct) },
        { t: 'Conceitos', n: 1, f: (m) => m.cursos.map((c) => ccBadge(c.conc)).join(' ') },
      ], list, { maxh: 520 });
    };
    $('#m-q').addEventListener('input', renderM);
    renderM();
  };

  // ------------------------------------------------------------------ comparar
  routes.comparar = (main, _, params) => {
    const ids = (params.get('ids') || '').split(',').filter((x) => DATA.byId.has(x)).slice(0, 4);
    const list = ids.map((x) => DATA.byId.get(x));
    main.innerHTML = `<div class="eyebrow">ENAMED 2026 · Medicina</div><h1>Comparar cursos</h1>
      <p class="lead">Escolha até quatro cursos.</p>
      <div class="card"><div class="gsearch" style="max-width:520px"><label for="cq" class="sr">Adicionar curso</label><input id="cq" type="search" placeholder="Adicionar curso: faculdade, sigla ou cidade" style="width:100%" role="combobox" aria-autocomplete="list" aria-controls="cq-list" aria-expanded="false"><ul id="cq-list" class="ac-list" role="listbox" hidden></ul></div>
      <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">${list.map((c) => `<button class="chip" data-rm="${c.id}" aria-label="Remover ${esc(c.sigla || c.nome)}">${esc(c.sigla || c.nome)} — ${esc(c.mun)} ✕</button>`).join('')}</div></div>
      <div id="cmp-body"></div>`;
    const go = (arr) => { sessionStorage.setItem('cmp', arr.join(',')); location.hash = '#/comparar?ids=' + arr.join(','); };
    bindAutocomplete($('#cq'), $('#cq-list'), (href) => { const m = href.match(/^#\/curso\/(.+)$/); if (m) { if (ids.includes(m[1])) return; if (ids.length >= 4) { alert('Compare até 4 cursos por vez.'); return; } go([...ids, m[1]]); } else location.hash = href; });
    $$('[data-rm]').forEach((b) => b.addEventListener('click', () => go(ids.filter((x) => x !== b.dataset.rm))));
    if (!list.length) { $('#cmp-body').innerHTML = '<p class="muted">Nenhum curso selecionado. Busque acima ou marque cursos na <a href="#/cursos">tabela</a>.</p>'; return; }
    const N = DATA.nac;
    const nd = (c, v) => e1(v, c.est);
    const rows = [
      ['Instituição', (c) => esc(c.nome)], ['Cidade', (c) => `${esc(c.mun)}/${c.uf}`], ['Rede', (c) => esc(c.categ)],
      ['Conceito', (c) => ccBadge(c.conc)], ['% proficientes (oficial)', (c) => `<b>${pct(c.pctOf)}</b>`], ['Posição no Brasil', (c) => (c.rank ? c.rank + 'º' : '—')],
      ['Concluintes participantes', (c) => (c.of ? n0(c.of.part ?? c.of.ins) : '—')], ['Nota média concluintes', (c) => nd(c, c.notaC)],
      ['Mediana concluintes', (c) => nd(c, c.medC)], ['Quartanistas inscritos', (c) => n0(c.ins_quart)], ['Nota média quartanistas', (c) => nd(c, c.notaQ)], ['% quartanistas com nota ≥ 60', (c) => (c.pctQ != null ? pct(c.pctQ) : '—')],
    ];
    $('#cmp-body').innerHTML = `<section class="card"><div class="cmp-grid" style="--n:${list.length}"><div class="h"></div>${list.map((c) => `<div class="h"><a href="#/curso/${c.id}">${esc(c.sigla || c.nome)}</a></div>`).join('')}${rows.map(([k, f]) => `<div class="k">${k}</div>${list.map((c) => `<div class="num">${f(c)}</div>`).join('')}`).join('')}</div><p class="tiny muted">≈ estimativa: neste curso, os microdados não dizem quais notas são de concluintes e quais de quartanistas (veja a metodologia).</p></section>
      <section class="card"><h2>Acerto por área (concluintes)</h2><div id="cmp-areas" class="loading">Carregando…</div></section>`;
    Promise.all(list.map((c) => detail(c.id))).then((ds) => {
      const colors = ['var(--s1)', 'var(--s2)', 'var(--s3)', '#f2a600'];
      $('#cmp-areas').classList.remove('loading');
      $('#cmp-areas').innerHTML = `<div class="legend">${list.map((c, i) => `<span><i style="background:${colors[i]}"></i>${esc(c.sigla || c.nome)} — ${esc(c.mun)}</span>`).join('')}<span><i class="line" style="background:var(--brasil)"></i>Brasil</span></div>` +
        DATA.meta.areas.map((ar, ai) => `<h3 style="margin-top:12px;font-size:.95rem">${esc(ar.nome)}</h3>${hbars(list.map((c, i) => ({ label: c.sigla || c.nome, v: ds[i].areas.c ? ds[i].areas.c[ai] : null, mark: N.grupos.conc.areas[ai], color: colors[i], val: ds[i].areas.c ? (c.est ? '≈' : '') + pct(ds[i].areas.c[ai]) : '—' })), { max: 100 })}`).join('');
    });
  };

  // ------------------------------------------------------------------ nacional
  routes.nacional = (main) => {
    const N = DATA.nac, G = N.grupos, O = N.oficial;
    const groups = [['conc', 'Concluintes', 'var(--s1)'], ['quart', 'Quartanistas', 'var(--s2)'], ['dp', 'Graduados (demais participantes)', 'var(--s3)']];
    main.innerHTML = `<div class="eyebrow">ENAMED 2026 · Brasil</div><h1>O exame no Brasil</h1>
      <p class="lead">Três públicos fizeram a mesma prova em 13/09/2026: concluintes de medicina, estudantes do 4º ano (quartanistas, pela primeira vez em 2026) e médicos já formados que buscavam residência pelo Enare.</p>
      <div class="tiles">
        <div class="tile"><div class="v">${n0(N.inscricao['1'])}</div><div class="l">concluintes inscritos</div></div>
        <div class="tile"><div class="v">${n0(N.inscricao['3'])}</div><div class="l">quartanistas inscritos</div></div>
        <div class="tile"><div class="v">${n0(N.inscricao['2'])}</div><div class="l">graduados inscritos (demais participantes)</div></div>
        <div class="tile"><div class="v">${pct(O.brasil.pct)}</div><div class="l">concluintes proficientes (oficial, cursos com conceito)</div></div>
      </div>
      <section class="card"><h2>Notas por público</h2>
        ${table([
          { t: 'Público', f: (r) => `<i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${r[2]};margin-right:6px"></i>${r[1]}` },
          { t: 'Inscritos', n: 1, f: (r) => n0(G[r[0]].stats.n) }, { t: 'Com nota', n: 1, f: (r) => n0(G[r[0]].stats.valid) },
          { t: 'Ausentes', n: 1, f: (r) => n0(G[r[0]].stats.aus) }, { t: 'Média', n: 1, f: (r) => n1(G[r[0]].stats.mean) }, { t: 'Mediana', n: 1, f: (r) => n1(G[r[0]].stats.median) },
          { t: 'Desvio-padrão', n: 1, f: (r) => n1(G[r[0]].stats.sd) }, { t: 'Nota ≥ 60', n: 1, f: (r) => pct(G[r[0]].stats.pct) },
        ], groups)}
        <p class="tiny muted">Grupos dos microdados: ${n0(G.conc.stats.valid)} concluintes com nota (os ${n0(O.brasil.part)} participantes dos cursos com conceito, mais os dos cursos sem conceito) e ${n0(G.quart.stats.valid)} quartanistas. As contagens e o % de nota ≥ 60 são exatos. Em ${n0(DATA.cursos.filter((c) => c.est).length)} cursos, que somam ${pct(100 * sum(DATA.cursos.filter((c) => c.est).map((c) => c.m.c.valid)) / G.conc.stats.valid)} dos concluintes, a distribuição de notas de cada grupo é estimada, porque o Inep não informa quais notas são de concluintes; por isso médias, histogramas e acertos destes grupos são aproximados em poucos décimos. Veja a <a href="#/metodologia">metodologia</a>.</p>
        <div id="nh"></div>
      </section>
      <div class="grid g2">
        <section class="card"><h2>Acerto por área</h2><p class="small muted">% médio de acerto (prova de 13/09).</p><div id="na"></div></section>
        <section class="card"><h2>Por rede (oficial)</h2>${hbars(CATEGS.filter((c) => O.categ[c]).map((c) => ({ label: c, v: O.categ[c].pct, mark: O.brasil.pct, val: `${pct(O.categ[c].pct)} · ${n0(O.categ[c].part)}`, tip: `<b>${esc(c)}</b><div class="r"><span>Cursos com conceito</span><span>${O.categ[c].com_conceito}</span></div><div class="r"><span>Participantes</span><span>${n0(O.categ[c].part)}</span></div><div class="r"><span>Proficientes</span><span>${n0(O.categ[c].prof)}</span></div>` })), { max: 100 })}
          <h2 style="margin-top:16px">Por organização acadêmica</h2>${hbars(ORGS.filter((c) => O.org[c]).map((c) => ({ label: c, v: O.org[c].pct, mark: O.brasil.pct, val: `${pct(O.org[c].pct)} · ${n0(O.org[c].part)}` })), { max: 100 })}<p class="tiny muted">Valor: % de proficientes · concluintes participantes. Traço: Brasil.</p></section>
      </div>
      <section class="card"><h2>Conceito por rede</h2><p class="small muted">Distribuição dos conceitos dos cursos de cada rede (cursos com conceito).</p>
        ${CATEGS.filter((c) => O.categ[c]).map((c) => { const cc = O.categ[c].conceitos; return `<div style="display:grid;grid-template-columns:minmax(140px,28%) 1fr;gap:10px;align-items:center;margin:6px 0"><span class="small">${esc(c)} <span class="muted">(${O.categ[c].com_conceito})</span></span>${stackBar([1, 2, 3, 4, 5].map((k) => ({ label: 'Conceito ' + k, n: cc[k] || 0, color: `var(--c${k})` })))}</div>`; }).join('')}
        ${conceitoLegend()}
      </section>`;
    const hs = groups.map(([g, name, color]) => ({ name, color, values: G[g].hist1.reduce((acc, v, i) => { acc[Math.floor(i / 5)] = (acc[Math.floor(i / 5)] || 0) + v; return acc; }, []) }));
    $('#nh').innerHTML = histogram(hs, 5, { cut: 60, h: 240, aria: 'Distribuição das notas por público' }) + '<p class="tiny muted">% de cada público por faixa de 5 pontos (a nota só assume os valores correspondentes a cada nº de acertos, por isso faixas mais finas ficam serrilhadas).</p>';
    $('#na').innerHTML = `<div class="legend">${groups.map(([, n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>` + DATA.meta.areas.map((ar, i) => `<h3 style="margin:10px 0 4px;font-size:.92rem">${esc(ar.nome)} <span class="muted tiny">(${ar.max} questões)</span></h3>${hbars(groups.map(([g, n, c]) => ({ label: n.split(' (')[0], v: G[g].areas[i], color: c, val: pct(G[g].areas[i]) })), { max: 100 })}`).join('');
  };

  // ------------------------------------------------------------------ perfil
  routes.perfil = (main) => {
    const N = DATA.nac;
    const dpQ = [['TP_SEXO', 'Sexo'], ['NU_IDADE', 'Idade'], ...Array.from({ length: 10 }, (_, i) => { const v = 'NU_QUESTAO_' + String(i + 1).padStart(2, '0'); return [v, qdesc('dp', v)]; })];
    main.innerHTML = `<div class="eyebrow">ENAMED 2026 · Brasil</div><h1>Perfil dos participantes</h1>
      <p class="lead">Respostas aos questionários do exame. Estudantes (concluintes e quartanistas) responderam ao Questionário do Estudante; os graduados, a um Questionário Contextual próprio.</p>
      <div class="tabs" role="tablist" id="ptabs"><button role="tab" data-g="e" aria-selected="true">Estudantes (${n0(N.perfil_enade.TP_SEXO.n)})</button><button role="tab" data-g="d" aria-selected="false">Graduados (${n0(N.perfil_dp.TP_SEXO.n)})</button><button role="tab" data-g="a" aria-selected="false">Avaliação dos cursos</button><button role="tab" data-g="p" aria-selected="false">Percepção da prova</button></div>
      <div id="pbody"></div>`;
    tabs('#ptabs', (g) => {
      const el = $('#pbody');
      if (g === 'e') el.innerHTML = `<section class="card"><p class="small muted">Todos os ${n0(N.perfil_enade.TP_SEXO.n)} estudantes inscritos (concluintes e quartanistas). Proporções sobre quem respondeu.</p>${perfilBlocksNat(N.perfil_enade)}</section>`;
      else if (g === 'd') el.innerHTML = `<section class="card"><p class="small muted">${n0(N.perfil_dp.TP_SEXO.n)} graduados inscritos para o Enare (demais participantes).</p><div class="grid g2">${dpQ.map(([v, t]) => { const o = N.perfil_dp[v]; const rows = distRows(v, o, null, 'dp'); if (v === 'NU_IDADE') { const fx = ['até 24', '25–26', '27–29', '30–34', '35–39', '40 ou mais']; rows.forEach((r, i) => { r.label = fx[i]; }); } return `<div><h3>${esc(t)}</h3>${hbars(rows.map((r) => ({ label: r.label, v: r.share, color: 'var(--s3)', val: `${pct(r.share)}`, tip: `<b>${esc(r.label)}</b><br>${n0(r.n)} pessoas` })), { max: 100 })}<p class="tiny muted">${n0(o.n)} respostas${v === 'NU_QUESTAO_04' ? '; várias opções por pessoa' : ''}${v === 'NU_IDADE' ? `; média ${n1(o.mean)} anos` : ''}.</p></div>`; }).join('')}</div></section>`;
      else if (g === 'a') {
        const A = N.avaliacao_curso;
        const ks = Object.keys(SHORT);
        el.innerHTML = `<section class="card"><div class="tiles"><div class="tile"><div class="v">${n1(A.QE_I57.mean)}</div><div class="l">nota média de recomendação do curso (0 a 10)</div></div><div class="tile"><div class="v">${n1(A.QE_I58.mean)}</div><div class="l">recomendação da instituição (0 a 10)</div></div></div>
          <p class="small muted">Média de concordância de 1 a 6 de todos os estudantes (sem “não sei” e “não se aplica”). Barras ordenadas da maior para a menor concordância.</p>
          ${hbars(ks.map((k) => ({ k, m: A[k].mean })).sort((a, b) => b.m - a.m).map((r) => ({ label: shortQ(r.k), v: r.m - 1, val: n2(r.m), tip: `<b>${esc(qdesc('enade', r.k))}</b><br>${n0(A[r.k].n)} respostas` })), { max: 5 })}</section>`;
      } else {
        el.innerHTML = `<section class="card"><h2>Estudantes</h2>${percepcaoBlocks(N.percepcao.enade, null, 'enade')}</section><section class="card"><h2>Graduados</h2>${percepcaoBlocks(N.percepcao.dp, null, 'dp')}</section>`;
      }
    });
  };
  function perfilBlocksNat(P) {
    return `<div class="grid g2">${PERFIL_Q.map(([v, t]) => {
      const o = P[v]; const rows = distRows(v, o, null);
      return `<div><h3 title="${esc(qdesc('enade', v))}">${esc(t)}</h3>${hbars(rows.map((r) => ({ label: r.label, v: r.share, val: pct(r.share), tip: `<b>${esc(r.label)}</b><br>${n0(r.n)} pessoas` })), { max: 100 })}<p class="tiny muted">${n0(o.n)} respostas${v === 'QE_I04' || v === 'QE_I16' ? '; várias opções por pessoa' : ''}${v === 'NU_IDADE' ? `; média ${n1(o.mean)} anos` : ''}.</p></div>`;
    }).join('')}</div>`;
  }

  // ------------------------------------------------------------------ prova
  routes.prova = (main, _, params) => {
    const P = DATA.prova;
    main.innerHTML = `<div class="eyebrow">ENAMED 2026 · Prova objetiva</div><h1>As 100 questões</h1>
      <p class="lead">Gabarito, parâmetros da TRI publicados pelo Inep e % de acerto em cada público. As questões aparecem em ordens diferentes nos cadernos 1 e 2.</p>
      <div class="tabs" role="tablist" id="ptab"><button role="tab" data-g="a" aria-selected="true">Aplicação (13/09/2026)</button><button role="tab" data-g="r" aria-selected="false">Reaplicação (18/10/2026)</button><button role="tab" data-g="n" aria-selected="false">Acertos × nota</button></div>
      <div id="pv"></div>`;
    const stLab = { valida: 'válida', anulada: 'anulada', excluida_tri: 'fora da nota (TRI)' };
    tabs('#ptab', (g) => {
      const el = $('#pv');
      if (g === 'n') {
        const rows = P.acertos_nota;
        const W = 720, H = 260, ml = 40, mb = 30, mt = 10, iw = W - ml - 10, ih = H - mt - mb;
        const x = (k) => ml + (iw * k) / 94, y = (v) => mt + ih - (ih * v) / 100;
        let gg = '';
        [0, 20, 40, 60, 80, 100].forEach((v) => { gg += `<line class="gl" x1="${ml}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`; });
        [0, 10, 20, 30, 40, 50, 60, 70, 80, 90].forEach((k) => { gg += `<text x="${x(k)}" y="${H - 12}" text-anchor="middle">${k}</text>`; });
        gg += `<line x1="${ml}" x2="${W - 10}" y1="${y(60)}" y2="${y(60)}" stroke="var(--ink)" stroke-dasharray="4 3"/>`;
        gg += `<path d="${rows.map((r, i) => (i ? 'L' : 'M') + x(r.acertos) + ' ' + y(r.nota_min)).join(' ')}" fill="none" stroke="var(--s1)" stroke-width="2"/>`;
        rows.forEach((r) => { gg += `<circle cx="${x(r.acertos)}" cy="${y(r.nota_min)}" r="4" fill="var(--s1)" class="dot"${tipAttr(`<b>${r.acertos} acertos</b> → nota ${n1(r.nota_min)}<br>${n0(r.n)} participantes`)}/>`; });
        gg += `<text x="${ml + iw / 2}" y="${H}" text-anchor="middle">acertos nas 94 questões válidas</text>`;
        const cut = rows.find((r) => r.nota_min >= 60);
        el.innerHTML = `<section class="card"><h2>Quantos acertos dão quantos pontos</h2><p class="small muted">Na TRI do ENAMED (modelo de Rasch), a nota depende só do número de acertos nas questões válidas. Este mapa vem dos próprios microdados (prova de 13/09; todos os públicos): cada número de acertos observado corresponde a uma única nota.</p>
          <div class="tiles"><div class="tile"><div class="v">${cut ? cut.acertos : '—'}</div><div class="l">acertos é o mínimo para nota ≥ 60 (proficiente): nota ${cut ? n1(cut.nota_min) : '—'}</div></div></div>
          <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Nota em função do número de acertos">${gg}</svg>
          <details class="tbl"><summary>Ver tabela</summary>${table([{ t: 'Acertos', n: 1, f: (r) => r.acertos }, { t: 'Nota', n: 1, f: (r) => n1(r.nota_min) }, { t: 'Participantes', n: 1, f: (r) => n0(r.n) }], rows, { maxh: 400 })}</details></section>`;
        return;
      }
      const reap = g === 'r';
      const rows = reap ? P.reaplicacao : P.aplicacao;
      const acCols = reap
        ? [{ t: '% acerto (todos)', n: 1, f: (r) => (r.todos ? pct(r.todos.ac) : '—') }, { t: 'n', n: 1, f: (r) => (r.todos ? n0(r.todos.n) : '—') }]
        : [{ t: 'Acerto concluintes', n: 1, f: (r) => (r.conc ? acBar(r.conc.ac, 'var(--s1)') : '—') }, { t: 'Todos os estudantes', n: 1, f: (r) => (r.enade ? pct(r.enade.ac) : '—') }, { t: 'Graduados', n: 1, f: (r) => (r.dp ? pct(r.dp.ac) : '—') }];
      const src = (r) => (reap ? r.todos : r.conc);
      el.innerHTML = `<section class="card">
        ${reap ? `<p class="small muted">Prova de reaplicação, feita por ${n0(DATA.nac.reaplicacao.enade + DATA.nac.reaplicacao.dp)} pessoas (${n0(DATA.nac.reaplicacao.enade)} estudantes e ${n0(DATA.nac.reaplicacao.dp)} graduados). Com tão poucos participantes, os % de acerto oscilam muito.</p>` : `<p class="small muted">${P.aplicacao.filter((r) => r.st === 'valida').length} questões válidas, ${P.aplicacao.filter((r) => r.st === 'anulada').length} anuladas por recurso e ${P.aplicacao.filter((r) => r.st === 'excluida_tri').length} desconsideradas por desajuste ao modelo estatístico. % de acerto = quem marcou o gabarito entre os presentes com nota. Parâmetro b: dificuldade na escala da TRI (maior = mais difícil). Bisserial: quanto a questão separa quem vai bem de quem vai mal na prova.</p>`}
        <div class="filters"><div class="f">Ordenar por<select id="p-sort"><option value="p1">Número no caderno 1</option><option value="ac">% de acerto (menor primeiro)</option><option value="acd">% de acerto (maior primeiro)</option><option value="b">Dificuldade b (maior primeiro)</option><option value="bis">Bisserial (menor primeiro)</option></select></div>
        <div class="f">Mostrar<select id="p-st"><option value="">Todas</option><option value="valida">Válidas</option><option value="anulada">Anuladas</option><option value="excluida_tri">Fora da nota (TRI)</option></select></div>
        <button class="btn" id="p-csv" type="button">Baixar CSV</button></div>
        <div id="p-tbl"></div></section>`;
      const render = () => {
        const s = $('#p-sort').value, st = $('#p-st').value;
        const list = rows.filter((r) => !st || r.st === st).slice();
        const k = { p1: (r) => r.p1, ac: (r) => (src(r) ? src(r).ac : 999), acd: (r) => -(src(r) ? src(r).ac : -999), b: (r) => -(r.b ?? -99), bis: (r) => r.bis ?? 99 }[s];
        list.sort((a, b) => k(a) - k(b));
        $('#p-tbl').innerHTML = table([
          { t: 'Caderno 1', n: 1, f: (r) => r.p1 }, { t: 'Caderno 2', n: 1, f: (r) => r.p2 ?? '—' },
          { t: 'Gabarito', f: (r) => (r.gab === '6' ? '<span class="muted">anulada</span>' : `<b>${r.gab}</b>`) },
          { t: 'Situação', f: (r) => `<span class="pill${r.st === 'valida' ? ' ok' : ''}">${stLab[r.st]}</span>` },
          { t: 'b (TRI)', n: 1, f: (r) => (r.b != null ? n2(r.b) : '—') }, { t: 'Bisserial', n: 1, f: (r) => (r.bis != null ? n2(r.bis) : '—') },
          { t: 'Infit', n: 1, f: (r) => (r.infit != null ? n2(r.infit) : '—') }, { t: 'Outfit', n: 1, f: (r) => (r.outfit != null ? n2(r.outfit) : '—') },
          ...acCols,
          { t: 'Respostas (A/B/C/D)', f: (r) => { const e = src(r) ? src(r).esc : null; if (!e) return '—'; return `<div style="width:140px">${stackBar(['A', 'B', 'C', 'D'].map((L, i) => ({ label: L + (L === r.gab ? ' (gabarito)' : ''), n: e[L], color: L === r.gab ? 'var(--s1)' : ['var(--axis)', 'var(--grid)', 'var(--axis)', 'var(--grid)'][i] })))}</div>`; } },
        ], list, { maxh: 640 });
      };
      $('#p-sort').addEventListener('change', render); $('#p-st').addEventListener('change', render);
      $('#p-csv').addEventListener('click', () => downloadCSV(reap ? 'enamed2026_itens_reaplicacao.csv' : 'enamed2026_itens_aplicacao.csv',
        ['item_caderno1', 'item_caderno2', 'gabarito', 'situacao', 'parametro_b', 'bisserial', 'infit', 'outfit', reap ? 'pct_acerto_todos' : 'pct_acerto_concluintes', reap ? 'n' : 'pct_acerto_estudantes', reap ? '' : 'pct_acerto_graduados'],
        rows.map((r) => [r.p1, r.p2 ?? '', r.gab === '6' ? 'anulada' : r.gab, stLab[r.st], r.b ?? '', r.bis ?? '', r.infit ?? '', r.outfit ?? '', src(r) ? src(r).ac : '', reap ? (r.todos ? r.todos.n : '') : r.enade ? r.enade.ac : '', reap ? '' : r.dp ? r.dp.ac : ''].map((v) => (typeof v === 'number' ? String(v).replace('.', ',') : v)))));
      render();
    });
  };
  const acBar = (v, color) => `<span class="bar-cell"><span class="minibar"><b style="width:${v}%;background:${color}"></b></span>${pct(v)}</span>`;

  // ------------------------------------------------------------------ minha nota
  routes.nota = (main, _, params) => {
    const N = DATA.nac;
    main.innerHTML = `<div class="eyebrow">ENAMED 2026</div><h1>Onde a minha nota fica?</h1>
      <p class="lead">Digite sua nota (0 a 100) ou o número de acertos e veja quantos participantes ficaram abaixo de você em cada público. Nada do que você digita sai do seu navegador.</p>
      <div class="card"><div class="filters"><div class="f">Nota<input type="number" id="n-v" min="0" max="100" step="0.1" placeholder="ex.: 68,4" style="width:140px;font-size:1.1rem"></div><div class="f">ou acertos (de 94)<input type="number" id="n-a" min="0" max="94" step="1" placeholder="ex.: 60" style="width:120px"></div></div><div id="n-out"></div></div>`;
    const cdfPct = (arr, v) => { const i = clamp(Math.round(v * 10), 0, 1000); const total = arr === N.cdf.todos ? N.grupos.enade.stats.valid + N.grupos.dp.stats.valid : null; return { below: arr[i], total }; };
    const totals = { conc: N.grupos.conc.stats.valid, quart: N.grupos.quart.stats.valid, dp: N.grupos.dp.stats.valid, todos: N.grupos.enade.stats.valid + N.grupos.dp.stats.valid };
    const out = (v) => {
      if (v == null || isNaN(v) || v < 0 || v > 100) { $('#n-out').innerHTML = '<p class="muted">Digite uma nota entre 0 e 100.</p>'; return; }
      v = Math.round(v * 10) / 10;
      const rows = [['conc', 'Concluintes', 'var(--s1)'], ['quart', 'Quartanistas', 'var(--s2)'], ['dp', 'Graduados', 'var(--s3)'], ['todos', 'Todos os participantes', 'var(--ink-3)']].map(([k, n, c]) => { const b = cdfPct(N.cdf[k], v).below; return { label: n, v: (100 * b) / totals[k], color: c, val: `${pct((100 * b) / totals[k])} abaixo`, tip: `<b>${n}</b><br>${n0(b)} de ${n0(totals[k])} tiveram nota menor que ${n1(v)}` }; });
      const prof = v >= DATA.meta.prof_cut;
      const better = DATA.cursos.filter((c) => c.notaC != null && c.notaC <= v).length, tot = DATA.cursos.filter((c) => c.notaC != null).length;
      $('#n-out').innerHTML = `<div class="tiles"><div class="tile"><div class="v">${n1(v)}</div><div class="l">${prof ? '<b style="color:var(--good)">proficiente</b> (nota ≥ 60)' : 'abaixo de 60: <b>não proficiente</b>'}</div></div><div class="tile"><div class="v">${pct(rows[0].v)}</div><div class="l">dos concluintes tiveram nota menor</div></div><div class="tile"><div class="v">${n0(better)} <span class="muted" style="font-size:1rem">de ${tot}</span></div><div class="l">cursos têm nota média de concluintes igual ou menor que ${n1(v)} (${n0(DATA.cursos.filter((c) => c.est && c.notaC != null).length)} delas estimadas)</div></div></div>
        ${hbars(rows, { max: 100 })}
        <p class="tiny muted" style="margin-top:8px">Percentis calculados com as notas válidas dos microdados (aplicação e reaplicação). Os grupos “concluintes” e “quartanistas” incluem a parte estimada em ${n0(DATA.cursos.filter((c) => c.est).length)} cursos (veja a <a href="#/metodologia">metodologia</a>).</p>`;
    };
    const nv = $('#n-v'), na = $('#n-a');
    nv.addEventListener('input', () => { na.value = ''; const v = parseFloat(nv.value.replace(',', '.')); out(v); history.replaceState(null, '', '#/nota?v=' + (nv.value || '')); });
    na.addEventListener('input', () => {
      const k = parseInt(na.value, 10); const r = DATA.prova.acertos_nota.find((x) => x.acertos === k);
      if (r) { nv.value = r.nota_min; out(r.nota_min); }
      else { $('#n-out').innerHTML = isNaN(k) ? '' : `<p class="muted">Nenhum participante teve exatamente ${k} acertos, por isso não há nota correspondente nos microdados.</p>`; }
    });
    const v0 = params.get('v'); if (v0) { nv.value = v0; out(parseFloat(v0)); }
  };

  // ------------------------------------------------------------------ metodologia
  routes.metodologia = (main) => {
    const M = DATA.meta, N = DATA.nac, O = N.oficial.brasil;
    const nOf = DATA.cursos.filter((c) => c.of).length;
    const nPart = DATA.cursos.filter((c) => c.of && c.of.part != null);
    const nBate = nPart.filter((c) => c.bate).length;
    const so = DATA.cursos.filter((c) => !c.of).length;
    main.innerHTML = `<div class="eyebrow">ENAMED 2026</div><h1>Metodologia, fontes e limitações</h1>
      <section class="card"><h2>Fontes</h2><ul>
        <li><b>Microdados do Enamed 2026</b> (Inep, versão original de 08/12/2026, publicados em 16/12/2026): notas, acertos por área, vetores de respostas, questionários e parâmetros dos itens. <a href="https://download.inep.gov.br/microdados/microdados_enamed_2026.zip" rel="noopener">Download</a>.</li>
        <li><b>Planilha Conceito Enamed 2026</b> (Inep, 16/12/2026): nome, sigla e categoria das IES, município, inscritos, participantes, proficientes e conceito de ${n0(nOf)} cursos. <a href="https://download.inep.gov.br/educacao_superior/indicadores/resultados/2026/conceito_enamed_2026.xlsx" rel="noopener">Download</a>.</li>
        <li><b>Censo da Educação Superior 2024</b> (Inep): só para o nome das ${n0(new Set(DATA.cursos.filter((c) => c.fonte_nome === 'censo').map((c) => c.ies)).size)} instituições cujos cursos tiveram apenas quartanistas e, por isso, não estão na planilha do conceito.</li>
        <li><b>Apresentação dos resultados do Enamed 2026</b> (Inep/MEC, 16/12/2026): usada só para conferência.</li>
      </ul></section>
      <section class="card"><h2>O que é oficial e o que é calculado aqui</h2>
        <p><b>Oficial, copiado da planilha do Inep:</b> conceito, concluintes inscritos e participantes, proficientes e % de proficientes de cada curso. A posição dos cursos usa esse %. Os totais por estado, região, rede e instituição são somas dessas colunas.</p>
        <p><b>Calculado dos microdados:</b> nota média, mediana, distribuição de notas, acerto por área e por questão, perfil e questionários. Os números são contas diretas sobre os arquivos do Inep, sem modelos nem estimativas. A única aproximação é a separação entre concluintes e quartanistas, explicada abaixo.</p>
        <h3>Proficiência e conceito</h3>
        <p>Proficiente é quem tem nota igual ou acima de <b>60</b>. O conceito vem do percentual de concluintes proficientes (PCP): 1 abaixo de 40%; 2 de 40% a menos de 60%; 3 de 60% a menos de 75%; 4 de 75% a menos de 90%; 5 de 90% a 100% (Nota Técnica nº 40/2025/CEI/CGGI/DAES-Inep). Conferido: em todos os cursos da planilha, o conceito bate com o % de proficientes por essas faixas.</p>
        <h3>Concluintes × quartanistas nos microdados</h3>
        <p>Em 2026, pela primeira vez, os estudantes do 4º ano (quartanistas) também fizeram o exame. O arquivo com as notas (ARQ3) não informa o tipo de inscrição, e o Inep embaralha cada arquivo em outra ordem para impedir o cruzamento de dados de uma mesma pessoa (LGPD). Por isso não dá para separar, aluno a aluno, as notas dos concluintes oficiais.</p>
        <p>O único indício nos microdados é a data prevista de conclusão do curso (NU_ANO_CURSO e IN_SEMESTRE_CURSO, informada pela coordenação). Cada curso cai num de três casos, conferidos com o arquivo de inscrições (que traz o tipo de inscrição) e com a planilha oficial:</p>
        <ul>
          <li><b>Separação exata pela data (${n0(DATA.cursos.filter((c) => c.split === 'exata').length)} cursos):</b> considerar concluinte quem tem conclusão até o 1º semestre de 2027 reproduz exatamente os concluintes e quartanistas inscritos e, quando divulgados, os participantes e proficientes oficiais (${n0(nBate)} dos ${n0(nPart.length)} cursos com participantes divulgados).</li>
          <li><b>Separação exata por dedução (${n0(DATA.cursos.filter((c) => c.split === 'deducao').length)} cursos):</b> uma conta fecha a resposta. Exemplos: o curso não tem quartanistas inscritos, todas as notas válidas são de concluintes, ou o único concluinte de um curso sem conceito teve a nota omitida pelo Inep. A página do curso diz qual foi a conta.</li>
          <li><b>Separação estimada (${n0(DATA.cursos.filter((c) => c.est).length)} cursos, marcados com ≈):</b> a data informada não confere com o tipo de inscrição, às vezes por muito. Na UNIFESP, a coordenação informou conclusão em 2026/2 para todos os 261 inscritos, mas só 125 eram concluintes.</li>
        </ul>
        <h3>Como é feita a estimativa</h3>
        <p><b>O que continua exato.</b> A planilha do Inep diz quantos concluintes do curso tiveram nota e quantos tiveram nota ≥ 60. Subtraindo do total do curso, saem exatamente os quartanistas com nota e com nota ≥ 60. Isso fixa quantos concluintes há acima e abaixo de 60, mas não quais notas são deles. Daí saem limites exatos para a nota média dos concluintes: a menor média possível (os concluintes com as menores notas de cada lado do 60) e a maior. A página do curso mostra essa faixa.</p>
        <p><b>O que é estimado.</b> Para chegar a um valor dentro dessa faixa, o site usa uma regressão logística treinada com os ${n0(DATA.meta.modelo.treino_alunos)} estudantes com nota dos ${n0(DATA.meta.modelo.treino_cursos)} cursos de separação exata. Ela dá a cada estudante a chance de ser concluinte a partir do próprio registro de notas: nota, distribuição dos acertos entre as áreas, opção por usar a nota no Enare, prova na reaplicação e respostas ao questionário de percepção da prova. A data de conclusão fica de fora, porque é justamente o dado que falha nesses cursos. Em cada curso, as chances são ajustadas para que somem exatamente o nº oficial de concluintes acima e abaixo de 60. Médias, medianas, histogramas e acertos de cada grupo são médias ponderadas por essas chances.</p>
        <p><b>Quanto erra.</b> Testado nos cursos de separação exata, prevendo cada curso com um modelo treinado sem ele (validação cruzada em 5 partes, ${n0(DATA.meta.modelo.cv.cursos)} cursos com pelo menos 5 alunos em cada grupo), o erro da média dos concluintes foi de ${n1(DATA.meta.modelo.cv.conc.mae)} ponto em média; em 90% dos cursos ficou até ${n1(DATA.meta.modelo.cv.conc.p90)}, e o maior foi ${n1(DATA.meta.modelo.cv.conc.max)}. O principal sinal é a opção pelo Enare, quase exclusiva dos concluintes. Para um cenário pessimista, como o de cursos em que poucos concluintes optaram pelo Enare, o teste foi repetido escondendo essa opção: erro médio de ${n1(DATA.meta.modelo.cv_sem_enare.conc.mae)}, 90% até ${n1(DATA.meta.modelo.cv_sem_enare.conc.p90)} e máximo de ${n1(DATA.meta.modelo.cv_sem_enare.conc.max)} ponto. Os números estimados são uma reconstrução: o Inep não os divulga.</p>
        <p>A posição e o conceito vêm sempre da planilha oficial e nunca usam estimativa.</p>
        <p>Nos ${n0(DATA.cursos.filter((c) => c.of && c.ins_quart === 0 && c.of.part != null).length)} cursos sem quartanistas, os microdados reproduzem exatamente os participantes e proficientes da planilha, o que confirma o corte de 60.</p>
        <h3>Questionários e perfil</h3>
        <p>Cada pergunta do questionário está num arquivo próprio, com o código do curso mas sem o tipo de inscrição. O perfil de um curso mistura concluintes e quartanistas. Distribuições com menos de ${M.min_perfil} respostas ficam ocultas.</p>
        <h3>Prova</h3>
        <p>A prova tinha 100 questões em dois cadernos com ordens diferentes. Na aplicação (13/09/2026), 94 questões valeram, 2 foram anuladas por recurso e 4 ficaram fora da nota por desajuste ao modelo estatístico. Na reaplicação (18/10/2026), foram 93, 1 e 6. A correspondência entre os cadernos vem do arquivo de parâmetros; o gabarito confere nas 98 e nas 99 questões mapeadas. O acerto por área usa só a aplicação, porque a reaplicação tem outra composição.</p>
      </section>
      <section class="card"><h2>Diferenças e lacunas nos dados oficiais</h2><ul>
        <li>A planilha soma ${n0(O.part)} concluintes participantes e ${n0(O.prof)} proficientes nos cursos com conceito (${pct(O.pct)}). A apresentação do Inep fala em 26.801 e 19.671 (73%): inclui os cursos sem conceito, cujos números a planilha não detalha.</li>
        <li>A tabela “Conceito Enamed” da apresentação soma 26.787 participantes, e as tabelas por categoria administrativa diferem em poucas unidades da planilha. Este site usa sempre a planilha, curso a curso.</li>
        <li>Os microdados têm ${n0(N.inscricao['2'])} graduados (demais participantes); a apresentação fala em 68.086.</li>
        <li>${n0(N.grupos.enade.stats.p555 - N.grupos.enade.stats.valid)} estudantes com resultado válido aparecem sem nota: o Inep omite os resultados de cursos com menos de dois participantes válidos (Manual do Usuário, seção 4).</li>
        <li>${n0(so)} cursos só tiveram quartanistas: não têm conceito nem linha na planilha. O nome da instituição de ${n0(DATA.cursos.filter((c) => c.fonte_nome === 'conceito_ies').length)} deles vem da própria planilha, por outro curso da mesma IES; o dos outros ${n0(DATA.cursos.filter((c) => c.fonte_nome === 'censo').length)}, do Censo da Educação Superior 2024. O município vem do código IBGE dos microdados.</li>
      </ul></section>
      <section class="card"><h2>Privacidade</h2><p>Nenhum dado identifica pessoas. O site usa só os arquivos públicos do Inep e não cruza dados individuais entre arquivos. A calculadora de nota roda no seu navegador.</p></section>
      <section class="card"><h2>Dados deste site</h2><p>Os arquivos processados podem ser baixados e reutilizados: <a href="data/cursos.json">cursos.json</a>, <a href="data/nacional.json">nacional.json</a>, <a href="data/prova.json">prova.json</a>, <a href="data/labels.json">labels.json</a>. Na página <a href="#/cursos">Cursos</a> há exportação em CSV. Gerado em ${esc(M.gerado_em)}.</p>
      <p class="small muted">Como citar a fonte: INSTITUTO NACIONAL DE ESTUDOS E PESQUISAS EDUCACIONAIS ANÍSIO TEIXEIRA. Microdados Enamed 2026. Brasília: Inep, 2026.</p></section>`;
  };

  // ------------------------------------------------------------------ inicialização
  function initTheme() {
    const btn = $('#theme');
    btn.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('tema', next); } catch (e) { /* ok */ }
    });
  }

  // menu: fica na mesma linha da marca e da busca se couber inteiro; senão, vai para uma linha própria (rolável)
  function layoutNav() {
    const top = $('.top-in'), nav = $('.nav');
    if (!top || !nav) return;
    top.classList.remove('nav-2l', 'nav-fits');
    if (nav.scrollWidth > nav.clientWidth + 1) {
      top.classList.add('nav-2l');
      if (nav.scrollWidth <= nav.clientWidth + 1) top.classList.add('nav-fits');
    }
    const cur = $('.nav a[aria-current="page"]');
    if (cur && !top.classList.contains('nav-fits')) nav.scrollLeft = Math.max(0, cur.offsetLeft - nav.clientWidth / 2 + cur.offsetWidth / 2);
  }
  layoutNav();
  let navRaf = 0;
  window.addEventListener('resize', () => { cancelAnimationFrame(navRaf); navRaf = requestAnimationFrame(layoutNav); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutNav);
  window.addEventListener('hashchange', () => setTimeout(layoutNav, 0));

  initTheme();
  load().then(() => {
    bindAutocomplete($('#gq'), $('#gq-list'));
    window.addEventListener('hashchange', route);
    route();
  }).catch((err) => {
    console.error(err);
    $('#main').innerHTML = `<div class="card"><h2>Não foi possível carregar os dados</h2><p>${esc(err.message)}</p><p class="muted">Abra o site por um servidor web (por exemplo, <code>python -m http.server</code> dentro da pasta <code>site</code>). Abrindo o arquivo direto do disco, o navegador bloqueia a leitura dos dados.</p></div>`;
  });
})();
