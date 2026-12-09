(function () {
  'use strict';

  /* ---------- 1. Config ---------- */
  const SUPABASE_URL = 'https://qdxpqptxszazsqmhskow.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFkeHBxcHR4c3phenNxbWhza293Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU3NzExMTQsImV4cCI6MjEwMTM0NzExNH0.vUK5oVdaCk5gOlI_UHiGhp604ZCqrHJYAlKFJCW-Tl4';
  const TOOLS = ['cover', 'cgpa'];
  const GRADES = [['A+', 4], ['A', 3.75], ['A-', 3.5], ['B+', 3.25], ['B', 3], ['B-', 2.75], ['C+', 2.5], ['C', 2.25], ['D', 2], ['F', 0]];
  const BORDERS = ['border-solid-black', 'border-double-black', 'border-dotted-black', 'border-dashed-black', 'border-groove-black', 'border-ridge-black', 'border-none'];

  /* ---------- 2. Utils ---------- */
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const on = (id, ev, fn) => $(id).addEventListener(ev, fn);
  const todayISO = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };

  async function rest(table, method, body, query) {
    let url = `${SUPABASE_URL}/rest/v1/${table}?apikey=${encodeURIComponent(SUPABASE_KEY)}${query ? '&' + query : ''}`;
    const opts = { method, headers: {} };
    if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const ctrl = new AbortController(); opts.signal = ctrl.signal;
    const t = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(url, opts);
      if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || 'API error ' + res.status); }
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    } catch (e) {
      throw e.name === 'AbortError' ? new Error('Request timed out') : e;
    } finally { clearTimeout(t); }
  }

  /* ---------- 3. Router (hash-based tabs) ---------- */
  function showTool(tool) {
    if (!TOOLS.includes(tool)) tool = 'cover';
    TOOLS.forEach((t) => { $('tool-' + t).hidden = t !== tool; });
    document.querySelectorAll('.tool-tabs .tab').forEach((a) => { a.classList.toggle('active', a.dataset.tool === tool); a.setAttribute('aria-selected', a.dataset.tool === tool); });
    document.body.classList.toggle('on-cgpa', tool === 'cgpa');
    const titles = { cover: 'PU Cover Page Maker — PUCOP | Presidency University Assignment Covers', cgpa: 'PU CGPA Calculator — PUCOP | Presidency University GPA Tool' };
    document.title = titles[tool] || titles.cover;
    $('mobileBar').hidden = tool !== 'cover'; layoutMotion();
    if (tool === 'cover') { fitPreview(); syncStepUI(); }
  }

  /* ---------- 3b. Step wizard (cover maker) ---------- */
  let step = 1;
  const STEP_COUNT = 3;
  const NEXT_LABEL = { 1: 'Details', 2: 'Print' };
  function syncStepUI() {
    const p = document.querySelector(`.step-panel[data-step="${step}"]`);
    if (!p) return;
    $('panelTitle').textContent = p.dataset.title;
    $('panelSub').textContent = p.dataset.sub;
    $('panelCount').textContent = step + ' of ' + STEP_COUNT;
    $('panelIcon').innerHTML = `<i class="fas ${p.dataset.ico}"></i>`;
    document.querySelectorAll('.step-panel').forEach((sp) => sp.classList.toggle('active', sp === p));
    document.querySelectorAll('.rail-item').forEach((b) => b.classList.toggle('active', +b.dataset.stepGoto === step));
    $('stepBack').hidden = step === 1;
    $('stepNext').innerHTML = step < STEP_COUNT ? `Next: ${NEXT_LABEL[step]}<i class="fas fa-arrow-right"></i>` : '<i class="fas fa-print"></i>Print cover page';
  }
  function showStep(n, opts = {}) {
    step = Math.min(STEP_COUNT, Math.max(1, n));
    syncStepUI();
    try { localStorage.setItem('pucop-step', String(step)); } catch (e) { /* storage may be blocked */ }
    const vp = $('stepViewport'); if (vp) vp.scrollTop = 0;
    if (window.innerWidth <= 1024) window.scrollTo({ top: 0 });
    if (step >= 2) fitPreview();
    if (opts.focus && step === 2 && window.innerWidth > 1024) focusFirstEmpty();
  }
  // Put the cursor in the first still-empty required field when entering Details.
  function focusFirstEmpty() {
    const g = $('isGroupReport').checked;
    const ids = ['courseTitle', 'courseCode', 'teacherName'].concat(g ? ['groupMembers'] : ['studentName', 'studentID', 'section']);
    const el = ids.map((i) => $(i)).find((e) => !e.value.trim() && e.offsetParent !== null);
    if (el) el.focus();
  }
  // Enter jumps to the next field, or to the next step from the last one.
  function initEnterNav() {
    $('stepViewport').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey) return;
      const t = e.target;
      if (!t.matches('input[type=text],input[type=date]') || t.classList.contains('ghost-field')) return;
      e.preventDefault();
      const panel = document.querySelector('.step-panel.active');
      if (!panel) return;
      const fields = [...panel.querySelectorAll('input[type=text],input[type=date],select')]
        .filter((el) => !el.classList.contains('ghost-field') && el.offsetParent !== null);
      const i = fields.indexOf(t);
      if (i >= 0 && i < fields.length - 1) fields[i + 1].focus();
      else $('stepNext').click();
    });
  }
  function syncDocType() { document.querySelectorAll('[data-dtype]').forEach((b) => b.classList.toggle('active', b.dataset.dtype === $('reportType').value)); }
  function syncBorderSwatches() { document.querySelectorAll('[data-border]').forEach((b) => b.classList.toggle('active', b.dataset.border === $('borderSelect').value)); }

  function route() {
    const h = location.hash.replace('#', '');
    if (h === 'admin') return openAdmin();
    showTool(h);
  }
  function setPane(p) {
    $('tool-cover').dataset.pane = p;
    document.querySelectorAll('[data-pane-btn]').forEach((b) => b.classList.toggle('active', b.dataset.paneBtn === p));
    if (p === 'preview') fitPreview(); layoutMotion();
    window.scrollTo({ top: 0 });
  }
  function initNav() {
    window.addEventListener('hashchange', route);
    if (window.ResizeObserver) new ResizeObserver(() => fitPreview()).observe($('previewStage'));
    document.querySelectorAll('.rail-item').forEach((b) => b.addEventListener('click', () => showStep(+b.dataset.stepGoto, { focus: true })));
    on('stepBack', 'click', () => showStep(step - 1));
    on('stepNext', 'click', () => { if (step < STEP_COUNT) showStep(step + 1, { focus: true }); else printCover(); });
    document.querySelectorAll('[data-pane-btn]').forEach((b) => b.addEventListener('click', () => setPane(b.dataset.paneBtn)));
  }
  let ft;
  function flash(msg, action) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(ft);
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
      b.addEventListener('click', () => { t.classList.remove('show'); action.fn(); });
      t.appendChild(b);
      ft = setTimeout(() => t.classList.remove('show'), 6000);
    } else {
      ft = setTimeout(() => t.classList.remove('show'), 3200);
    }
  }
  const DRAFT = 'pucop-draft';
  const FIELDS = '.form-container input, .form-container select, .form-container textarea';
  let lastSnap = null;
  function saveDraft() {
    try {
      const d = {};
      document.querySelectorAll(FIELDS).forEach((el) => { if (el.id && el.id !== 'submissionDate') d[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
      d._border = $('borderSelect').value;
      localStorage.setItem(DRAFT, JSON.stringify(d));
    } catch (e) { /* storage may be blocked */ }
  }
  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (!d) return;
      Object.entries(d).forEach(([id, v]) => { const el = id[0] === '_' ? null : $(id); if (!el) return; if (el.type === 'checkbox') el.checked = v; else el.value = v; });
      if (d._border) setBorder(d._border);
      toggleGroup();
    } catch (e) { /* ignore */ }
  }

  /* ---------- 4. Cover page maker ---------- */
  // Value of a select that has an "Other" text box, with fallback.
  // "Other" custom departments always read "Department of ..."
  function deptName(t) { return /^department\s+of\s/i.test(t) ? t : 'Department of ' + t; }

  function pick(selectId, fallback) {
    const sel = $(selectId), other = $(selectId + '-other');
    const isOther = sel.value === 'Other';
    other.classList.toggle('show', isOther);
    if (!isOther) return sel.value || fallback;
    const t = other.value.trim();
    if (selectId === 'designation') return t || other.placeholder;
    return t ? deptName(t) : fallback;
  }

  function val(id, fallback) { const el = $(id); return el.value.trim() || el.placeholder.trim() || fallback; }


  function fmtDate() {
    const d = $('submissionDate').value;
    let date = new Date();
    if (d) { const [y, m, day] = d.split('-').map(Number); date = new Date(y, m - 1, day); }
    return date.toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  // Template 2 ("Frame"): same form data, table-based layout.
  function renderFrame() {
    const dept = pick('department', 'Department of Computer Science & Engineering');
    const num = $('reportNumber').value.trim();
    $('tDept').textContent = dept;
    $('tType').textContent = $('reportType').value.toUpperCase();
    $('tNum').textContent = num ? 'NO. ' + num : ''; $('tNum').hidden = !num;
    $('tSub').textContent = $('reportTitle').value.trim();

    let by;
    if ($('isGroupReport').checked) {
      const m = parseMembers();
      by = m.length ? m.map((x, i) => ['MEMBER ' + String(i + 1).padStart(2, '0'), [x.name, x.id, x.section && 'Sec ' + x.section].filter(Boolean).join(' \u00b7 ')]) : [['MEMBER', '\u2014']];
    } else {
      by = [['NAME', val('studentName', 'MHB')], ['STUDENT ID', val('studentID', '252***038')], ['SECTION', val('section', '03')]];
    }
    const tdept = pick('teacherDept', dept);
    const fs = tdept.length > 32 ? Math.max(7, 10.5 * 32 / tdept.length).toFixed(1) : null;
    const groups = [
      ['COURSE<br>INFORMATION', [['COURSE TITLE', val('courseTitle', 'Calculus I')], ['COURSE CODE', val('courseCode', 'MAT123')]]],
      ['SUBMITTED TO', [['NAME', val('teacherName', 'Nafia Mollik')], ['DESIGNATION', pick('designation', 'Lecturer')], ['DEPARTMENT', tdept, fs], ['UNIVERSITY', 'Presidency University']]],
      ['SUBMITTED BY', by],
      ['SUBMISSION', [['DATE', fmtDate()]]]
    ];
    const total = groups.reduce((n, g) => n + g[1].length, 0);
    $('tplSheet').style.setProperty('--rh', Math.min(10, 118 / total) + 'mm');
    $('tBody').innerHTML = groups.map(([th, rows]) => rows.map(([l, v, f], i) =>
      `<tr>${i ? '' : `<th rowspan="${rows.length}">${th}</th>`}<td class="lab">${esc(l)}</td><td class="val"${f ? ` style="font-size:${f}pt"` : ''}>${esc(v)}</td></tr>`).join('')).join('');
  }

  // Template 3 ("PU Format"): official PU assignment title page (Times New Roman).
  function tpRows(rows) {
    return rows.map(([l, v]) => `<div class="tp-row"><span class="tp-lbl">${esc(l)}</span><span class="tp-sep">:</span><span class="tp-val">${esc(v)}</span></div>`).join('');
  }
  // Numeric DD/MM/YYYY, matching the official sample (e.g., 09/12/2026).
  function fmtTitleDate() {
    const d = $('submissionDate').value;
    let date = new Date();
    if (d) { const [y, m, day] = d.split('-').map(Number); date = new Date(y, m - 1, day); }
    const p = (n) => String(n).padStart(2, '0');
    return p(date.getDate()) + '/' + p(date.getMonth() + 1) + '/' + date.getFullYear();
  }
  function renderTitle() {
    const dept = pick('department', 'Department of Computer Science & Engineering');
    const num = $('reportNumber').value.trim(), repTitle = $('reportTitle').value.trim();
    const typeLine = $('reportType').value + (num ? ' - ' + num : '');
    // Title sits on its own line, above the report type line.
    $('tpTitle').textContent = repTitle || typeLine;
    $('tpType').textContent = typeLine;
    $('tpType').hidden = !repTitle;
    $('tpSheet').classList.toggle('has-type', !!repTitle);
    $('tpCourseName').textContent = val('courseTitle', 'Calculus I');
    $('tpCourseCode').textContent = val('courseCode', 'MAT123');
    $('tpToRows').innerHTML = tpRows([
      ['Name', val('teacherName', 'Nafia Mollik')],
      ['Designation', pick('designation', 'Lecturer')],
      ['Department', pick('teacherDept', dept)]
    ]);
    let by;
    if ($('isGroupReport').checked) {
      const m = parseMembers();
      by = m.length
        ? m.map((x) => [['Name', x.name || '\u2014'], ['Student ID', x.id || '\u2014'], ['Section', x.section || '\u2014']]).flat()
        : [['Name', '\u2014'], ['Student ID', '\u2014'], ['Section', '\u2014']];
    } else {
      by = [['Name', val('studentName', 'MHB')], ['Student ID', val('studentID', '252***038')]];
      if ($('batch').value.trim()) by.push(['Batch', $('batch').value.trim()]);
      by.push(['Section', val('section', '03')]);
    }
    by.push(['Department', dept]);
    $('tpByRows').innerHTML = tpRows(by);
    // Long group lists shrink spacing so the fixed A4 sheet never clips.
    $('tpSheet').classList.toggle('tight', by.length >= 8 && by.length < 13);
    $('tpSheet').classList.toggle('xtight', by.length >= 13);
    $('tpDate').textContent = fmtTitleDate();
    $('tpDeptName').textContent = dept.replace(/^department\s+of\s+/i, '');
  }

  function setTemplate(t) {
    const frame = t === 'frame', title = t === 'title';
    $('coverPage').hidden = frame || title;
    $('tplSheet').hidden = !frame; $('tpSheet').hidden = !title;
    const bw = $('borderWrap'); if (bw) bw.hidden = frame || title; // border is Classic-only
    document.querySelectorAll('[data-tpl]').forEach((b) => b.classList.toggle('active', b.dataset.tpl === t));
    try { localStorage.setItem('pucop-tpl', t); } catch (e) { /* storage may be blocked */ }
    fitPreview(); layoutMotion();
  }

  // Scale the fixed-size A4 sheet: fit-width / fit-page, with manual zoom on top.
  let fitScale = 1, zoomAdj = 1, zoomMode = 'width';
  function fitPreview() {
    const stage = $('previewStage'), sc = $('sheetScaler');
    if (!stage || !stage.clientWidth) return;
    const w = Math.min(1, stage.clientWidth / sc.offsetWidth);
    const h = Math.min(1, (window.innerHeight - 200) / sc.offsetHeight);
    fitScale = zoomMode === 'page' ? Math.min(w, h) : w;
    applyScale();
  }
  function applyScale() {
    const stage = $('previewStage'), sc = $('sheetScaler');
    if (!stage || !stage.clientWidth) return;
    const s = Math.max(.2, fitScale * zoomAdj);
    sc.style.transform = `scale(${s})`;
    sc.style.marginLeft = Math.max(0, (stage.clientWidth - sc.offsetWidth * s) / 2) + 'px';
    stage.style.height = sc.offsetHeight * s + 'px';
    const pct = $('zoomPct'); if (pct) pct.textContent = Math.round(s * 100) + '%';
  }
  function nudgeZoom(d) { zoomAdj = Math.min(2.5, Math.max(.4, zoomAdj + d)); applyScale(); }
  function resetZoom(mode) { zoomMode = mode; zoomAdj = 1; fitPreview(); }

  function parseMembers() {
    return $('groupMembers').value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const p = l.split(',').map((x) => x.trim());
      return { name: p[0] || '', id: p[1] || '', section: p[2] || '' };
    });
  }

  let hlOn = false;
  function updateCover() {
    const els = [...document.querySelectorAll('#coverPage [id], #tplSheet [id], #tpSheet [id]')].filter((e) => e.id !== 'tBody' && e.id !== 'tpToRows' && e.id !== 'tpByRows');
    const before = els.map((e) => e.textContent);
    renderCover();
    if (hlOn) els.forEach((e, i) => { if (e.textContent !== before[i]) { e.classList.remove('hl'); void e.offsetWidth; e.classList.add('hl'); } });
    updateProgress();
    const hasData = ['reportNumber', 'reportTitle', 'courseTitle', 'courseCode', 'teacherName', 'studentName', 'studentID', 'section', 'batch', 'groupMembers'].some((id) => $(id).value.trim());
    $('samplePill').hidden = hasData;
  }
  function updateProgress() {
    const g = $('isGroupReport').checked;
    const ids = ['courseTitle', 'courseCode', 'teacherName'].concat(g ? [] : ['studentName', 'studentID', 'section']);
    let done = ids.filter((i) => $(i).value.trim()).length, total = ids.length;
    if (g) { total++; if (parseMembers().length) done++; }
    const ok = done === total;
    $('progBar').style.width = (done / total * 100) + '%';
    $('progText').textContent = ok ? 'Ready to print' : done + ' of ' + total + ' required';
    $('progText').classList.toggle('ok', ok);
    $('tabCoverMeta').textContent = done ? (ok ? 'Ready' : done + '/' + total) : ''; $('tabCoverMeta').classList.toggle('ok', ok);
    ['printBtn', 'printBtn2', 'printBtnStep'].forEach((i) => { if ($(i)) $(i).classList.toggle('ready', ok); });
    const nx = $('stepNext'); if (nx) nx.classList.toggle('ready', ok);
    // Per-step check badges on the rail: Design always done, Details/Print done when ready
    [true, ok, ok].forEach((d, i) => {
      const b = document.querySelector(`.rail-item[data-step-goto="${i + 1}"]`);
      if (b) b.classList.toggle('done', !!d);
    });
    const card = $('readinessCard');
    if (card) {
      card.classList.toggle('ok', ok);
      $('readinessTitle').textContent = ok ? 'Everything looks good' : 'Fill the required fields to finish';
      $('readinessSub').textContent = ok ? 'Your cover is ready \u2014 hit print and submit.' : done + ' of ' + total + ' required fields filled. Progress updates as you type.';
    }
  }
  function layoutMotion() {
    document.querySelectorAll('.seg').forEach((s) => {
      const a = s.querySelector('.active'); if (!a || !a.offsetWidth) return;
      s.style.setProperty('--x', a.offsetLeft + 'px'); s.style.setProperty('--w', a.offsetWidth + 'px');
    });
  }
  let tw;
  function tween(el, to) {
    cancelAnimationFrame(tw);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to.toFixed(2); return; }
    const from = parseFloat(el.textContent) || 0, t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = (from + (to - from) * e).toFixed(2); if (k < 1) tw = requestAnimationFrame(step); };
    tw = requestAnimationFrame(step);
  }
  function renderCover() {
    const dept = pick('department', 'Department of Computer Science & Engineering');
    const num = $('reportNumber').value.trim(), title = $('reportTitle').value.trim();
    $('pReportType').textContent = $('reportType').value + (num ? ' - ' + num : '');
    $('pReportTitle').textContent = title; $('pReportTitle').style.display = title ? 'block' : 'none';
    $('pDepartment').textContent = dept; $('pSubmittedDepartment').textContent = pick('teacherDept', dept);
    $('pCourseTitle').textContent = val('courseTitle', 'Calculus I');
    $('pCourseCode').textContent = val('courseCode', 'MAT123');
    $('pTeacherName').textContent = val('teacherName', 'Nafia Mollik');
    $('pDesignation').textContent = pick('designation', 'Lecturer');

    const by = $('pSubmittedByContent');
    if ($('isGroupReport').checked) {
      const m = parseMembers();
      by.innerHTML = m.length
        ? '<table class="group-members-table"><thead><tr><th style="width:40%">Name</th><th style="width:40%">ID</th><th style="width:20%">Section</th></tr></thead><tbody>' +
          m.map((x) => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.id)}</td><td>${esc(x.section)}</td></tr>`).join('') + '</tbody></table>'
        : '<p><i>No team members added</i></p>';
    } else {
      by.innerHTML = `<p><b>${esc(val('studentName', 'MHB'))}</b></p><p>ID: <b>${esc(val('studentID', '252***038'))}</b></p><p>Section: <b>${esc(val('section', '03'))}</b></p>`;
    }

    $('pDate').textContent = fmtDate();
    renderFrame();
    renderTitle();
  }

  function validateCover() {
    document.querySelectorAll('#tool-cover .err').forEach((e) => e.remove());
    document.querySelectorAll('#tool-cover .invalid').forEach((el) => el.classList.remove('invalid'));
    let first = null, count = 0;
    const flag = (el, msg) => { count++; el.classList.add('invalid'); el.insertAdjacentHTML('afterend', `<small class="err">${msg}</small>`); first = first || el; };
    const need = (id, msg) => { if (!$(id).value.trim()) flag($(id), msg); };
    if ($('department').value === 'Other') need('department-other', 'Type your department');
    need('courseTitle', 'Add the course title'); need('courseCode', 'Add the course code');
    need('teacherName', "Add your teacher's name");
    if ($('teacherDept').value === 'Other') need('teacherDept-other', "Type the teacher's department");
    if ($('designation').value === 'Other') need('designation-other', 'Type the designation');
    if ($('isGroupReport').checked) { if (!parseMembers().length) flag($('groupMembers'), 'Add at least one team member'); }
    else { need('studentName', 'Add your name'); need('studentID', 'Add your student ID'); need('section', 'Add your section'); }
    if (count) {
      const p = first.closest('.step-panel'); if (p) showStep(+p.dataset.step);
      setPane('edit'); first.scrollIntoView({ block: 'center', behavior: 'smooth' }); first.focus({ preventScroll: true });
      flash(count + (count > 1 ? ' fields need' : ' field needs') + ' your attention');
    }
    return !count;
  }

  // Anonymous print counter (feeds the admin "Students" tab).
  function trackPrint() {
    const dept = $('department').value === 'Other' ? $('department-other').value.trim() : $('department').value;
    const save = (id, name) => {
      if (!id || !name) return;
      rest('rpc/increment_print_count', 'POST', { p_student_id: id, p_name: name, p_department: dept }).catch(() => {});
    };
    if ($('isGroupReport').checked) parseMembers().forEach((m) => save(m.id, m.name));
    else save($('studentID').value.trim(), $('studentName').value.trim());
  }

  function printCover() { if (validateCover()) { trackPrint(); window.print(); } }

  function setBorder(cls) {
    $('coverPage').classList.remove(...BORDERS); $('coverPage').classList.add(cls); $('borderSelect').value = cls;
    syncBorderSwatches();
  }

  function resetCover() {
    try { lastSnap = { d: JSON.parse(localStorage.getItem(DRAFT) || 'null'), tpl: document.querySelector('[data-tpl].active')?.dataset.tpl || null, step: step }; } catch (e) { lastSnap = null; }
    document.querySelectorAll('#tool-cover input[type=text], #tool-cover textarea').forEach((el) => { el.value = ''; });
    document.querySelectorAll('#tool-cover select').forEach((s) => { s.selectedIndex = 0; });
    $('isGroupReport').checked = false; toggleGroup();
    $('submissionDate').value = todayISO();
    document.querySelectorAll('#tool-cover .invalid').forEach((el) => el.classList.remove('invalid'));
    setBorder('border-solid-black'); try { localStorage.removeItem(DRAFT); } catch (e) { /* ignore */ }
    document.querySelectorAll('#tool-cover .err').forEach((e) => e.remove()); updateCover();
    syncDocType(); syncBorderSwatches(); showStep(1);
    flash('All fields cleared', { label: 'Undo', fn: undoReset });
  }
  function undoReset() {
    if (!lastSnap) return;
    try { if (lastSnap.d) { localStorage.setItem(DRAFT, JSON.stringify(lastSnap.d)); loadDraft(); } } catch (e) { /* ignore */ }
    if (lastSnap.tpl) setTemplate(lastSnap.tpl);
    if (!$('submissionDate').value) $('submissionDate').value = todayISO();
    updateCover(); syncDocType(); syncBorderSwatches();
    showStep(lastSnap.step || 2, { focus: true });
    lastSnap = null;
  }

  function toggleGroup() {
    const g = $('isGroupReport').checked;
    $('individualSection').hidden = g; $('groupSection').hidden = !g;
    const t = $('groupToggle');
    t.classList.toggle('on', g); t.setAttribute('aria-pressed', String(g));
    updateCover();
  }

  function initCover() {
    initEnterNav();
    document.querySelectorAll(FIELDS).forEach((c) => {
      const h = () => { c.classList.remove('invalid'); const n = c.nextElementSibling; if (n && n.classList.contains('err')) n.remove(); updateCover(); saveDraft(); };
      c.addEventListener('input', h); c.addEventListener('change', h);
    });
    on('isGroupReport', 'change', toggleGroup);
    on('printBtn', 'click', printCover); on('printBtn2', 'click', printCover); on('printBtnStep', 'click', printCover);
    on('resetBtn', 'click', resetCover);
    on('submissionDate', 'click', () => { try { $('submissionDate').showPicker(); } catch (e) { /* older browser: native focus still works */ } });
    on('borderSelect', 'change', (e) => { setBorder(e.target.value); saveDraft(); });
    document.querySelectorAll('[data-tpl]').forEach((b) => b.addEventListener('click', () => setTemplate(b.dataset.tpl)));
    document.querySelectorAll('[data-dtype]').forEach((b) => b.addEventListener('click', () => { $('reportType').value = b.dataset.dtype; syncDocType(); updateCover(); saveDraft(); }));
    document.querySelectorAll('[data-border]').forEach((b) => b.addEventListener('click', () => { setBorder(b.dataset.border); saveDraft(); }));
    on('zoomIn', 'click', () => nudgeZoom(.1));
    on('zoomOut', 'click', () => nudgeZoom(-.1));
    on('zoomPct', 'click', () => { zoomAdj = 1; applyScale(); });
    on('zoomPage', 'click', () => resetZoom('page'));
    on('zoomWidth', 'click', () => resetZoom('width'));
    window.addEventListener('resize', () => { fitPreview(); layoutMotion(); });
    let restored = false;
    try { restored = !!localStorage.getItem(DRAFT); } catch (e) { /* ignore */ }
    loadDraft();
    if (!$('submissionDate').value) $('submissionDate').value = todayISO();
    updateCover();
    syncDocType(); syncBorderSwatches();
    let saved = 'classic';
    try { saved = localStorage.getItem('pucop-tpl') || 'classic'; } catch (e) { /* ignore */ }
    setTemplate(['classic', 'frame', 'title'].indexOf(saved) >= 0 ? saved : 'classic'); hlOn = true;
    let savedStep = 1;
    try { savedStep = parseInt(localStorage.getItem('pucop-step') || '1', 10) || 1; } catch (e) { /* ignore */ }
    if (restored) {
      showStep(savedStep);
      if ($('samplePill').hidden) flash('Draft restored \u2014 continue where you left off');
    } else showStep(1);
  }

  /* ---------- 5. CGPA calculator ---------- */
  const gradeOpts = '<option value="">Grade</option>' + GRADES.map(([l, p]) => `<option value="${p}">${l} (${p.toFixed(2)})</option>`).join('');
  function addCourse() {
    const row = document.createElement('div'); row.className = 'course-row';
    row.innerHTML = `<input type="text" class="course-name" aria-label="Course name" placeholder="Course ${$('courses-container').children.length + 1}">` +
      `<input type="number" class="course-credits" aria-label="Credits" step="0.5" min="0" max="6" value="3"><select class="grade-select" aria-label="Grade">${gradeOpts}</select>` +
      '<button type="button" class="icon-btn" aria-label="Remove course">&times;</button>';
    $('courses-container').appendChild(row); return row;
  }
  function calcCGPA() {
    let points = 0, credits = 0;
    document.querySelectorAll('.course-row').forEach((r) => {
      const c = parseFloat(r.querySelector('.course-credits').value) || 0, g = parseFloat(r.querySelector('.grade-select').value);
      if (c > 0 && !isNaN(g)) { points += c * g; credits += c; }
    });
    const pc = parseFloat($('prevCredits').value) || 0, pg = parseFloat($('prevCGPA').value) || 0;
    if (!credits) {
      $('tabCgpaMeta').textContent = ''; cancelAnimationFrame(tw); $('gpaCircle').textContent = '\u2013'; $('ringVal').style.strokeDashoffset = 326.7; $('cumulativeResult').hidden = true;
      $('cgpaResult').innerHTML = '<p class="empty-state">Pick a grade for at least one course to see your GPA.</p>'; return;
    }
    const gpa = points / credits;
    $('tabCgpaMeta').textContent = gpa.toFixed(2); tween($('gpaCircle'), gpa); $('ringVal').style.strokeDashoffset = 326.7 * (1 - Math.min(gpa, 4) / 4);
    $('cgpaResult').innerHTML = `<dl><dt>Credits counted</dt><dd>${credits}</dd><dt>Grade points</dt><dd>${points.toFixed(2)}</dd></dl>`;
    const show = $('includePreviousCGPA').checked && pc > 0 && pg > 0;
    $('cumulativeResult').hidden = !show;
    if (show) tween($('cumulativeCGPA'), (pg * pc + points) / (pc + credits));
  }
  function resetCGPA() {
    $('courses-container').innerHTML = ''; for (let i = 0; i < 5; i++) addCourse().style.animationDelay = i * 60 + 'ms';
    $('includePreviousCGPA').checked = false; $('previousCGPASection').hidden = true; $('prevCredits').value = ''; $('prevCGPA').value = '';
    calcCGPA();
  }
  function copyResults() {
    if ($('gpaCircle').textContent.length > 1 === false) return flash('Add a grade first');
    let text = 'Semester GPA: ' + $('gpaCircle').textContent;
    if (!$('cumulativeResult').hidden) text += '\nCumulative CGPA: ' + $('cumulativeCGPA').textContent;
    navigator.clipboard.writeText(text).then(() => flash('Results copied')).catch(() => flash("Couldn't copy. Select the numbers instead."));
  }
  function initCGPA() {
    $('scaleList').textContent = GRADES.map(([l, p]) => `${l} = ${p.toFixed(2)}`).join('  \u00b7  ');
    on('includePreviousCGPA', 'change', () => { $('previousCGPASection').hidden = !$('includePreviousCGPA').checked; calcCGPA(); });
    on('addCourseBtn', 'click', () => addCourse().querySelector('input').focus());
    on('cgpaResetBtn', 'click', resetCGPA); on('copyBtn', 'click', copyResults);
    $('tool-cgpa').addEventListener('input', calcCGPA); $('tool-cgpa').addEventListener('change', calcCGPA);
    on('courses-container', 'click', (e) => { const b = e.target.closest('.icon-btn'); if (!b) return; if ($('courses-container').children.length > 1) { const r = b.parentNode; r.classList.add('leaving'); setTimeout(() => { r.remove(); calcCGPA(); }, 230); } else flash('Keep at least one course'); });
    resetCGPA();
  }

  /* ---------- 6. Admin (students) ---------- */
  let authed = false;

  function toast(msg, type = 'info') {
    const t = document.createElement('div');
    t.className = 'admin-toast admin-toast-' + type; t.textContent = msg;
    $('adminToastContainer').appendChild(t); setTimeout(() => t.remove(), 3000);
  }
  function loginView(subtitle, mode) {
    $('adminLoginOverlay').hidden = false;
    $('adminLoginSubtitle').textContent = subtitle;
    $('adminSetPasswordForm').hidden = mode !== 'set';
    $('adminEnterPasswordForm').hidden = mode !== 'enter';
  }

  async function openAdmin() {
    $('admin-panel-overlay').classList.add('active');
    if (authed) return;
    loginView('Loading...', null);
    try {
      const data = await rest('admin_passwords', 'GET', null, 'select=id&limit=1');
      data && data.length ? loginView('Enter password to access', 'enter') : loginView('Set your admin password', 'set');
    } catch (e) { loginView('Connection error: ' + e.message, 'set'); toast(e.message, 'error'); }
  }
  function closeAdmin() {
    $('admin-panel-overlay').classList.remove('active');
    $('adminLoginOverlay').hidden = true; $('adminMainPanel').hidden = true;
    if (location.hash === '#admin') history.replaceState(null, '', location.pathname);
  }
  function enterPanel() { authed = true; $('adminLoginOverlay').hidden = true; $('adminMainPanel').hidden = false; loadStudents(); }

  async function setPassword() {
    const pw = $('adminNewPassword').value;
    if (pw.length < 4) return toast('Password must be at least 4 characters', 'error');
    if (pw !== $('adminConfirmPassword').value) return toast('Passwords do not match', 'error');
    try { await rest('admin_passwords', 'POST', { password: pw }); toast('Password set!', 'success'); enterPanel(); }
    catch (e) { toast(e.message, 'error'); }
  }
  async function login() {
    const pw = $('adminPassword').value;
    if (!pw) return toast('Please enter password', 'error');
    try {
      const data = await rest('admin_passwords', 'GET', null, 'select=password&limit=1');
      if (data && data[0] && data[0].password === pw) { toast('Logged in', 'success'); enterPanel(); }
      else toast('Incorrect password', 'error');
    } catch (e) { toast(e.message, 'error'); }
  }
  function logout() { authed = false; $('adminMainPanel').hidden = true; $('adminPassword').value = ''; openAdmin(); }

  async function loadStudents() {
    const s = encodeURIComponent($('studentSearch').value.trim());
    let q = 'select=*&order=created_at.desc';
    if (s) q += `&or=(student_id.ilike.*${s}*,name.ilike.*${s}*,department.ilike.*${s}*)`;
    try {
      const data = (await rest('students', 'GET', null, q)) || [];
      $('studentTableBody').innerHTML = data.length
        ? data.map((r) => `<tr><td>${esc(r.student_id)}</td><td>${esc(r.name)}</td><td>${esc(r.department)}</td><td><strong>${r.print_count || 0}</strong></td>` +
            `<td class="actions"><button class="admin-btn admin-btn-primary admin-btn-sm" data-edit="${esc(r.id)}"><i class="fas fa-edit"></i></button>` +
            `<button class="admin-btn admin-btn-danger admin-btn-sm" data-del="${esc(r.id)}"><i class="fas fa-trash"></i></button></td></tr>`).join('')
        : '<tr><td colspan="5" class="admin-empty">No students found</td></tr>';
    } catch (e) { toast(e.message, 'error'); }
  }
  async function saveStudent() {
    const id = $('studentEditId').value;
    const obj = { student_id: $('sStudentId').value.trim(), name: $('sName').value.trim(), department: $('sDepartment').value.trim() };
    if (!obj.student_id || !obj.name || !obj.department) return toast('All fields are required', 'error');
    try {
      if (id) { obj.updated_at = new Date().toISOString(); await rest('students', 'PATCH', obj, 'id=eq.' + encodeURIComponent(id)); toast('Student updated', 'success'); }
      else { await rest('students', 'POST', obj); toast('Student added', 'success'); }
      resetStudentForm(); loadStudents();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function editStudent(id) {
    try {
      const d = ((await rest('students', 'GET', null, 'select=*&limit=1&id=eq.' + encodeURIComponent(id))) || [])[0];
      if (!d) return toast('Student not found', 'error');
      $('studentEditId').value = d.id; $('sStudentId').value = d.student_id || ''; $('sName').value = d.name || '';
      $('sDepartment').value = d.department || ''; $('studentFormTitle').textContent = 'Edit Student';
    } catch (e) { toast(e.message, 'error'); }
  }
  async function deleteStudent(id) {
    if (!confirm('Delete this student?')) return;
    try { await rest('students', 'DELETE', null, 'id=eq.' + encodeURIComponent(id)); toast('Student deleted', 'success'); loadStudents(); }
    catch (e) { toast(e.message, 'error'); }
  }
  function resetStudentForm() {
    ['studentEditId', 'sStudentId', 'sName', 'sDepartment'].forEach((i) => { $(i).value = ''; });
    $('studentFormTitle').textContent = 'Add Student';
  }

  function initAdmin() {
    on('adminSetBtn', 'click', setPassword); on('adminLoginBtn', 'click', login);
    on('adminPassword', 'keydown', (e) => { if (e.key === 'Enter') login(); });
    on('adminCancelBtn', 'click', closeAdmin); on('adminCloseBtn', 'click', closeAdmin); on('adminLogoutBtn', 'click', logout);
    on('saveStudentBtn', 'click', saveStudent); on('resetStudentBtn', 'click', resetStudentForm);
    on('studentSearch', 'input', loadStudents);
    on('studentTableBody', 'click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.edit) editStudent(b.dataset.edit); if (b.dataset.del) deleteStudent(b.dataset.del);
    });
  }

  /* ---------- 7. Init ---------- */
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.altKey && e.key.toLowerCase() === 'a') { e.preventDefault(); openAdmin(); return; }
    if (e.key === 'Escape' && $('admin-panel-overlay').classList.contains('active')) closeAdmin();
    if (!e.ctrlKey || e.shiftKey || e.altKey) return;
    const coverOn = !$('tool-cover').hidden, cgpaOn = !$('tool-cgpa').hidden;
    const k = e.key.toLowerCase();
    if (k === 'p' && coverOn) { e.preventDefault(); printCover(); }
    else if (k === 'q' && coverOn) { e.preventDefault(); resetCover(); }
    else if (k === 'g' && cgpaOn) { e.preventDefault(); calcCGPA(); }
  });

  document.addEventListener('DOMContentLoaded', () => {
    initNav(); initCover(); initCGPA(); initAdmin(); route();
  });
  window.addEventListener('load', () => { fitPreview(); layoutMotion(); requestAnimationFrame(() => document.body.classList.remove('preload')); }); if (document.fonts) document.fonts.ready.then(layoutMotion);
})();
