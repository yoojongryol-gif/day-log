'use strict';
/* 공통 도구 + 데이터 계산(모델) + 시트/알림 UI 부품 */
const BUILD = 'v2026.12.11d';
const DAY0 = 0, DAY1 = 24 * 60, HH = 64;   // 24시간 시간표 (00:00~24:00)
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

/* ---------- 날짜·시간 ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const todayStr = () => ymd(new Date());
const dowOf = s => parseYmd(s).getDay();
const fmtT = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const toMin = s => { const [a, b] = s.split(':').map(Number); return a * 60 + (b || 0); };
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const weekStart = s => addDays(s, -((dowOf(s) + 6) % 7));
const monthRange = s => { const d = parseYmd(s); return [ymd(new Date(d.getFullYear(), d.getMonth(), 1)), ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0))]; };
const fmtDateK = s => { const d = parseYmd(s); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ')'; };
const round1 = x => Math.round(x * 10) / 10;
const fmtH = min => round1(min / 60) + '시간';
const fmtNum = x => (Math.round(x * 100) / 100).toString();

/* ---------- 작은 DOM 헬퍼 ---------- */
function h(tag, props, ...kids) {
  const e = document.createElement(tag); let val;
  for (const k in props || {}) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') val = v;
    else if (k === 'checked' || k === 'disabled') e[k] = !!v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(9)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(c)); }
  if (val !== undefined) e.value = val;
  return e;
}
const svgEl = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); return e; };

let toastT = 0;
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }

/* ---------- 시트(아래서 올라오는 입력창) — 키보드가 올라와도 안 잘리게 visualViewport 에 맞춤 ---------- */
const sheets = [];
function openSheet(title, build, opts = {}) {
  const ov = h('div', { class: 'ov' + (opts.center ? ' center' : '') + (opts.top ? ' top2' : '') });
  const body = h('div', { class: 'sb' });
  const foot = h('div', { class: 'sf' });
  const sh = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const api = {
    el: ov, body, foot, isDirty: opts.isDirty || (() => false),
    close(force) { if (!force && api.isDirty()) { askConfirm('저장하지 않은 내용이 있어요.\n그래도 닫을까요?', { ok: '닫기', danger: true }).then(y => y && api.close(true)); return; } api.destroy(); },
    destroy() { if (api.gone) return; api.gone = true; const v = window.visualViewport; if (v) { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit); } ov.remove(); const i = sheets.indexOf(api); if (i >= 0) sheets.splice(i, 1); if (!sheets.length) document.documentElement.classList.remove('lock'); if (opts.onClose) opts.onClose(); }
  };
  const fit = () => { const v = window.visualViewport; if (v) { ov.style.top = v.offsetTop + 'px'; ov.style.height = v.height + 'px'; } };
  sh.append(h('div', { class: 'sh' }, h('h3', null, title), h('button', { class: 'ib', style: 'width:40px;height:40px', 'aria-label': '닫기', onclick: () => api.close() }, '✕')), body, foot);
  ov.append(sh);
  ov.addEventListener('mousedown', e => { if (e.target === ov) api.close(); });
  build(api);
  if (!foot.childNodes.length) foot.remove();
  document.body.append(ov); document.documentElement.classList.add('lock'); sheets.push(api);
  const v = window.visualViewport; if (v) { v.addEventListener('resize', fit); v.addEventListener('scroll', fit); fit(); }
  return api;
}
function askChoice(msg, choices, opts = {}) { // choices: [{label, danger, acc}] → Promise<index|-1>
  return new Promise(res => {
    const done = i => { a.destroy(); res(i); };
    const a = openSheet(opts.title || '확인', api => {
      api.body.append(h('p', { style: 'white-space:pre-line;margin:6px 0 10px;font-size:16px' }, msg));
      api.foot.style.flexDirection = 'column';
      choices.forEach((c, i) => api.foot.append(h('button', { class: 'btn' + (c.acc ? ' acc' : '') + (c.danger ? ' danger' : ''), onclick: () => done(i) }, c.label)));
      api.foot.append(h('button', { class: 'btn', onclick: () => done(-1) }, '취소'));
      api.close = () => done(-1);
    }, { center: true, top: true });
  });
}
const askConfirm = (msg, { ok = '확인', danger = false, title } = {}) => askChoice(msg, [{ label: ok, danger, acc: !danger }], { title }).then(i => i === 0);

/* ---------- 사진 축소 ---------- */
async function shrinkImage(file, max = 1280) {
  let bmp = null;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { }
  if (!bmp) {
    bmp = await new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { res(i); }; i.onerror = () => rej(new Error('이미지를 열 수 없어요')); i.src = u; });
  }
  const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight, k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  let q = 0.72, out = c.toDataURL('image/jpeg', q);
  while (out.length > 380000 && q > 0.3) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
  return out;
}

/* ==================== 데이터 모델 ==================== */
const items = t => DB.list(t);
const tplById = id => DB.get(id);

/* 하루의 블록 목록. 주간 기본 틀(tpl)은 이 날짜를 처음 볼 때 칸으로 펼쳐지고, 이후엔 그 날만 따로 고칠 수 있음 */
function blocksFor(date) {
  const dw = dowOf(date);
  for (const b of [...DB.cache.values()]) {
    if (b.type !== 'block' || b.date !== date || b.deleted || !b.tplId) continue;
    const t = tplById(b.tplId), ok = t && !t.deleted && t.dow.includes(dw) && date >= t.since;
    const pristine = !b.ovr && !b.line && !b.text && !(b.photos && b.photos.length);
    if (!ok) { if (pristine) DB.dropLocal(b.id); else { b.tplId = null; DB.put(b, { noEmit: true }); } continue; }
    if (!b.ovr && b.tplV !== t.updatedAt) { Object.assign(b, { start: t.start, end: t.end, title: t.title, tplV: t.updatedAt }); DB.put(b, { silent: true, noEmit: true }); }
  }
  for (const t of items('tpl')) {
    if (!t.dow.includes(dw) || date < t.since) continue;
    const id = 'block:t:' + t.id + ':' + date;
    if (DB.get(id)) continue;
    DB.put({ id, type: 'block', date, start: t.start, end: t.end, title: t.title, tplId: t.id, tplV: t.updatedAt, line: '', text: '', photos: [] }, { silent: true, noEmit: true });
  }
  return items('block').filter(b => b.date === date).sort((a, b) => a.start - b.start || a.end - b.end);
}
function forceApplyTemplates(date) { // 기본 틀 시작일 이전 날짜에도 수동 적용
  const dw = dowOf(date); let n = 0;
  for (const t of items('tpl')) {
    if (!t.dow.includes(dw)) continue;
    const id = 'block:t:' + t.id + ':' + date;
    if (DB.get(id)) continue;
    DB.put({ id, type: 'block', date, start: t.start, end: t.end, title: t.title, tplId: t.id, tplV: t.updatedAt, line: '', text: '', photos: [], ovr: true }, { noEmit: false }); n++;
  }
  return n;
}
function unionMinutes(blocks, from, to) { // 블록 시간 합(겹침 제거)
  const iv = blocks.map(b => [Math.max(b.start, from), Math.min(b.end, to)]).filter(x => x[1] > x[0]).sort((a, b) => a[0] - b[0]);
  let tot = 0, cur = null;
  for (const x of iv) { if (!cur || x[0] > cur[1]) { if (cur) tot += cur[1] - cur[0]; cur = [...x]; } else cur[1] = Math.max(cur[1], x[1]); }
  if (cur) tot += cur[1] - cur[0];
  return tot;
}
const entryId = (date, hour) => 'entry:' + date + ':' + hour;
/* 어떤 시각의 기록 대상: 그 시각을 덮는 블록이 있으면 블록, 없으면 시간 칸 */
function targetAt(date, hour) {
  const m = hour * 60, b = blocksFor(date).find(x => x.start <= m && x.end > m);
  return b ? { kind: 'block', id: b.id } : { kind: 'entry', date, hour };
}
const getTarget = t => t.kind === 'block' ? DB.get(t.id) : DB.get(entryId(t.date, t.hour));

/* ---------- 루틴 ---------- */
const routines = () => items('routine').sort((a, b) => a.order - b.order);
const logsOf = rid => items('log').filter(l => l.rid === rid);
function periodRange(period, date) {
  if (period === 'week') { const s = weekStart(date); return [s, addDays(s, 6)]; }
  if (period === 'month') return monthRange(date);
  return [date, date];
}
function countStat(r, date) {
  const [a, b] = periodRange(r.period, date);
  const ls = logsOf(r.id).filter(l => l.date >= a && l.date <= b);
  const done = ls.filter(l => !l.partial).reduce((s, l) => s + (l.n || 1), 0);
  const partial = ls.filter(l => l.partial).length;
  return { done, partial, target: r.target || 1, ok: done >= (r.target || 1), logs: ls };
}
function actOf(r, id) { return (r.acts || []).find(a => a.id === id); }
function scoreStat(r, date) {
  const ls = logsOf(r.id).filter(l => l.date === date);
  const points = ls.reduce((s, l) => s + (l.points || 0), 0);
  const sets = ls.reduce((s, l) => { const a = actOf(r, l.aid); return s + (a && a.strength ? l.qty : 0); }, 0);
  const target = r.target || 10, minSets = r.minSets || 0;
  return { points, sets, target, minSets, remain: Math.max(0, target - points), setsRemain: Math.max(0, minSets - sets), ok: points >= target && sets >= minSets, logs: ls };
}
const blockHours = b => (b.end - b.start) / 60;
function matchActBlocks(r, date) { // 블록 제목이 활동 키워드와 맞으면 점수 후보
  const out = [];
  for (const b of blocksFor(date)) for (const a of r.acts || []) if (a.match && b.title.includes(a.match)) out.push({ b, a, hours: blockHours(b), points: blockHours(b) * a.points, logId: 'log:blk:' + b.id });
  return out;
}
function progressStat(r, date) {
  const today = date;
  const ls = logsOf(r.id);
  const day = ls.filter(l => l.date === date);
  const todayLessons = day.reduce((s, l) => s + (l.lessons || 0), 0);
  const isDay = (r.days || []).includes(dowOf(date));
  const subs = (r.subjects || []).map(s => {
    const mine = ls.filter(l => l.sid === s.id);
    const done = mine.reduce((x, l) => x + (l.lessons || 0), 0);
    const mins = mine.reduce((x, l) => x + (l.minutes || 0), 0);
    const total = s.total > 0 ? s.total : null;
    let eta = null, basis = '';
    if (total && done < total) {
      const from = addDays(today, -27), recent = mine.filter(l => l.date >= from && l.date <= today);
      const L = recent.reduce((x, l) => x + (l.lessons || 0), 0);
      let rate = 0;
      if (L > 0) { const first = recent.reduce((m, l) => l.date < m ? l.date : m, today); const span = Math.max(7, Math.min(28, Math.round((parseYmd(today) - parseYmd(first)) / 864e5) + 1)); rate = L / span; basis = '최근 속도'; }
      else { rate = (r.days || []).length * (r.perDay || 3) / 7; basis = '계획 속도'; }
      if (rate > 0) eta = addDays(today, Math.ceil((total - done) / rate));
    }
    return { s, done, mins, total, pct: total ? Math.min(100, Math.round(done / total * 100)) : 0, eta, basis, finished: !!total && done >= total };
  });
  return { isDay, todayLessons, perDay: r.perDay || 3, subs, ok: todayLessons >= (r.perDay || 3), logs: day };
}
const doneSubjIds = (r, date) => new Set(logsOf(r.id).filter(l => l.date === date && l.sid).map(l => l.sid));
const weightOf = date => DB.get('weight:' + date);
function routineSummary(r, date) {
  if (r.kind === 'count') { const s = countStat(r, date); const per = { day: '', week: '주 ', month: '월 ' }[r.period]; return { text: per + s.done + '/' + s.target + (s.partial ? ' (일부 ' + s.partial + ')' : ''), done: s.ok }; }
  if (r.kind === 'score') { const s = scoreStat(r, date); return { text: fmtNum(s.points) + '/' + s.target + '점', done: s.ok }; }
  if (r.kind === 'progress') { const s = progressStat(r, date); const doneIds = doneSubjIds(r, date); const t = (r.subjects || []).map(x => x.name + (doneIds.has(x.id) ? '✓' : '')).join(' '); return s.isDay ? { text: t, done: s.ok } : { text: doneIds.size ? t : '쉬는 날', done: false, off: !doneIds.size }; }
  if (r.kind === 'weight') { const w = weightOf(date); return w && !w.deleted ? { text: w.kg + 'kg', done: true } : { text: '미기록', done: false }; }
  return { text: '', done: false };
}
const logDel = id => DB.del(id);
const clampHour = x => Math.min(23, Math.max(0, x));
const logHour = l => clampHour(l.hour != null ? l.hour : new Date(l.ts).getHours()); // hour 없는 옛 기록은 ts 시각으로 해석
function addLog(r, date, fields, hour) {
  const hr = clampHour(hour != null ? hour : (fields && fields.hour != null ? fields.hour : new Date().getHours()));
  DB.put({ id: 'log:' + uid(), type: 'log', rid: r.id, date, ts: Date.now(), hour: hr, ...fields });
}
// 그 날 그 시간(들)의 루틴 기록 (블록 점수 반영 로그 제외)
function hourLogs(r, date, hours) { return logsOf(r.id).filter(l => l.date === date && !l.blockId && hours.includes(logHour(l))); }
function hourBadge(date, hours) { // 시간표 칸 배지: 진도형=과목 이름, 점수형=세트 ×n·활동 이름, 횟수형=루틴 이름
  const out = [];
  for (const r of routines()) {
    if (r.kind === 'weight') continue;
    const ls = hourLogs(r, date, hours); if (!ls.length) continue;
    const em = r.emoji || r.name[0];
    if (r.kind === 'progress') {
      const names = [...new Set(ls.map(l => { const s = (r.subjects || []).find(x => x.id === l.sid); return s ? s.name : ''; }).filter(Boolean))];
      out.push(em + (names.length ? names.join('·') : r.name));
    } else if (r.kind === 'score') {
      const sets = ls.filter(l => { const a = actOf(r, l.aid); return !a || a.strength; }).length;
      const others = [...new Set(ls.map(l => actOf(r, l.aid)).filter(a => a && !a.strength).map(a => a.name.split(' ')[0].slice(0, 4)))];
      out.push(em + others.join('·') + (sets ? '×' + sets : ''));
    } else {
      const n = ls.filter(l => !l.partial).length || ls.length;
      out.push(em + r.name + (n > 1 ? '×' + n : ''));
    }
  }
  return out.join(' ');
}

/* ---------- 취침 ----------
   sleep 아이템 {id:'sleep:'+D, type:'sleep', date:D, bed, wake} — D = "그날 밤" 날짜, 분은 D 00:00 기준
   (23:40=1420, 다음날 01:10=1510, 다음날 06:50=1850). 기본 취침 시간 = 'pref:sleep' {bed, wake(다음날 시계 분)} */
const PREF_SLEEP0 = { bed: 23 * 60, wake: 6 * 60 + 30 };
function prefSleep() { const p = DB.get('pref:sleep'); return { bed: p && !p.deleted && p.bed != null ? p.bed : PREF_SLEEP0.bed, wake: p && !p.deleted && p.wake != null ? p.wake : PREF_SLEEP0.wake }; }
function savePrefSleep(bed, wake) { const p = DB.get('pref:sleep') || { id: 'pref:sleep', type: 'pref' }; p.bed = bed; p.wake = wake; delete p.deleted; DB.put(p); }
const sleepOf = D => { const s = DB.get('sleep:' + D); return s && !s.deleted && s.type === 'sleep' ? s : null; };
const fmtClock = m => fmtT(((m % 1440) + 1440) % 1440);   // 1510 → 01:10
const fmtDur = m => Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + (m % 60) + '분' : '');
const sleepMins = s => s && s.bed != null && s.wake != null && s.wake > s.bed ? s.wake - s.bed : null;
/* 그 날 시간표 위 취침 구간: 오늘 밤(D=date) bed~24:00, 지난밤(D=date-1) 00:00~wake. 기록 없으면 기본 취침 시간을 '예정'(plan)으로 */
function sleepSegsFor(date) {
  const pf = prefSleep(), out = [];
  const prevD = addDays(date, -1), prev = sleepOf(prevD), cur = sleepOf(date);
  if (prev && prev.bed != null) {
    const s = Math.max(0, prev.bed - 1440), e = prev.wake != null ? prev.wake - 1440 : pf.wake;
    if (e > s) out.push({ D: prevD, start: s, end: Math.min(1440, e), plan: false, open: prev.wake == null, rec: prev });
  } else { const s = Math.max(0, pf.bed - 1440); if (pf.wake > s) out.push({ D: prevD, start: s, end: pf.wake, plan: true }); }
  if (cur && cur.bed != null) { if (cur.bed < 1440) out.push({ D: date, start: cur.bed, end: cur.wake != null ? Math.min(1440, cur.wake) : 1440, plan: false, open: cur.wake == null, rec: cur }); }
  else if (pf.bed < 1440) out.push({ D: date, start: pf.bed, end: 1440, plan: true });
  return out.filter(x => x.end > x.start);
}
/* 그 날 깨어 있는 시간 [기상, 취침) — 기록 우선, 없으면 기본 취침 시간. 취침이 자정 넘으면 1440+ */
function awakeWindow(date) {
  const pf = prefSleep(), prev = sleepOf(addDays(date, -1)), cur = sleepOf(date);
  const w = prev && prev.bed != null && prev.wake != null && prev.wake > 1440 ? prev.wake - 1440 : pf.wake;
  const b = cur && cur.bed != null ? cur.bed : pf.bed;
  return [w, Math.max(w, b)];
}
/* 빈 칸 = 깨어 있던 시간(1시간 중 30분 넘게) 중 블록 아님 & 기록·루틴 로그 없는 칸 (서버 logic.emptySlots 와 같은 규칙) */
function emptyHours(date) {
  const [w, b] = awakeWindow(date), bl = blocksFor(date), out = [];
  const ent = new Set(items('entry').filter(e => e.date === date && (e.line || e.text || (e.photos || []).length)).map(e => e.hour));
  const lh = new Set(items('log').filter(l => l.date === date && !l.blockId).map(logHour));
  for (let x = 0; x < 24; x++) {
    if (Math.min(b, x * 60 + 60) - Math.max(w, x * 60) <= 30) continue;
    if (bl.some(k => k.start <= x * 60 && k.end > x * 60)) continue;
    if (ent.has(x) || lh.has(x)) continue;
    out.push(x);
  }
  return out;
}
/* 지금 누를 버튼: 열린 취침(잔 시각만 있고 16시간 안) → 일어났어요, 밤(18시~06시)이고 그날 밤 기록 없음 → 잘게요 */
function sleepAction() {
  const t = todayStr(), nm = nowMin();
  for (const D of [t, addDays(t, -1)]) {
    const s = sleepOf(D); if (!s || s.bed == null || s.wake != null) continue;
    const rel = (D === t ? 0 : 1440) + nm;
    if (rel > s.bed && rel - s.bed < 16 * 60) return { kind: 'wake', D, s, rel };
  }
  const night = nm < 6 * 60 ? addDays(t, -1) : t, s = sleepOf(night);
  if ((nm >= 18 * 60 || nm < 6 * 60) && !(s && s.bed != null)) return { kind: 'bed', D: night, rel: (night === t ? 0 : 1440) + nm };
  return null;
}

/* ---------- 체중 그래프 (라이브러리 없이 SVG) ---------- */
function weightChart(date) {
  const from = addDays(date, -29), pts = [];
  for (let i = 0; i < 30; i++) { const d = addDays(from, i), w = weightOf(d); if (w && !w.deleted && w.kg) pts.push({ i, kg: w.kg, d }); }
  // 30일을 하루 한 칸으로 이어 그림: 아래 날짜 줄(기록한 날 ●, 빠진 날 ○ — 누르면 그 날 체중 입력), 빠진 날을 건너는 선은 점선
  const W = 320, Hh = 136, pl = 30, pr = 10, pt = 14, pb = 40, rowY = Hh - 26;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'chart', role: 'img', 'aria-label': '최근 30일 체중 추이 (날짜별)' });
  const X = i => pl + (W - pl - pr) * i / 29;
  const wr = items('routine').find(r => r.kind === 'weight' && !r.deleted);
  const has = new Set(pts.map(p => p.i));
  for (let i = 0; i < 30; i++) {
    const d = addDays(from, i), on = has.has(i), future = d > todayStr();
    const c = svgEl('circle', { cx: X(i), cy: rowY, r: on ? 3 : 2.6, fill: on ? 'var(--acc)' : 'none', stroke: on ? 'none' : 'var(--ink2)', 'stroke-width': 1, opacity: future ? .3 : on ? 1 : .55 });
    svg.append(c);
    if (!on && !future && wr && typeof routineSheet === 'function') { // 빠진 날 → 누르면 그 날 체중 입력 (손가락 크기 터치 영역)
      const hit = svgEl('rect', { x: X(i) - 5.5, y: rowY - 12, width: 11, height: 24, fill: 'transparent', style: 'cursor:pointer' });
      const tt = svgEl('title', {}); tt.textContent = d.slice(5).replace('-', '/') + ' 체중 입력'; hit.append(tt);
      hit.addEventListener('click', () => routineSheet(wr, d)); svg.append(hit);
    }
  }
  [0, 7, 14, 21, 29].forEach(i => { const d = addDays(from, i), t = svgEl('text', { x: X(i), y: Hh - 6, 'text-anchor': i === 0 ? 'start' : i === 29 ? 'end' : 'middle', fill: 'var(--ink2)', 'font-size': 10 }); t.textContent = d.slice(5).replace('-', '/'); svg.append(t); });
  if (pts.length < 1) { const t = svgEl('text', { x: W / 2, y: (pt + rowY) / 2, 'text-anchor': 'middle', fill: 'var(--ink2)', 'font-size': 12 }); t.textContent = '기록이 쌓이면 추이가 그려져요'; svg.append(t); return svg; }
  let mn = Math.min(...pts.map(p => p.kg)), mx = Math.max(...pts.map(p => p.kg)); if (mx - mn < 1) { mn -= .5; mx += .5; } const padv = (mx - mn) * .15; mn -= padv; mx += padv;
  const Y = k => pt + (rowY - 16 - pt) * (1 - (k - mn) / (mx - mn));
  [mn + padv, mx - padv].forEach(v => { const l = svgEl('line', { x1: pl, x2: W - pr, y1: Y(v), y2: Y(v), stroke: 'var(--line)', 'stroke-width': 1 }); svg.append(l); const t = svgEl('text', { x: pl - 4, y: Y(v) + 4, 'text-anchor': 'end', fill: 'var(--ink2)', 'font-size': 10 }); t.textContent = round1(v); svg.append(t); });
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], gap = b.i - a.i > 1; svg.append(svgEl('line', { x1: X(a.i), y1: Y(a.kg), x2: X(b.i), y2: Y(b.kg), stroke: 'var(--acc)', 'stroke-width': gap ? 1.5 : 2.5, ...(gap ? { 'stroke-dasharray': '3 4' } : {}), 'stroke-linecap': 'round', opacity: gap ? .6 : 1 })); }
  pts.forEach(p => svg.append(svgEl('circle', { cx: X(p.i), cy: Y(p.kg), r: 3.5, fill: 'var(--acc)' })));
  const last = pts[pts.length - 1], lt = svgEl('text', { x: last.i > 25 ? X(last.i) - 8 : X(last.i), y: last.i > 25 ? Y(last.kg) + 4 : Y(last.kg) - 8, 'text-anchor': last.i > 25 ? 'end' : 'middle', fill: 'var(--ink)', 'font-size': 10, 'font-weight': 700 }); lt.textContent = last.kg; svg.append(lt);
  return svg;
}

/* ---------- 수면 그래프: 최근 30일 밤(그 날 밤 → 다음날 아침) 수면 시간. 날짜 줄 ●기록/○빠짐(누르면 그 밤 입력) ---------- */
function sleepChart(date) {
  const from = addDays(date, -30), pts = [], today = todayStr();
  for (let i = 0; i < 30; i++) { const D = addDays(from, i), m = sleepMins(sleepOf(D)); if (m) pts.push({ i, v: m / 60, D }); }
  const W = 320, Hh = 136, pl = 30, pr = 10, pt = 14, rowY = Hh - 26;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${Hh}`, class: 'chart', role: 'img', 'aria-label': '최근 30일 수면 시간 (날짜별)' });
  const X = i => pl + (W - pl - pr) * i / 29;
  const has = new Set(pts.map(p => p.i));
  for (let i = 0; i < 30; i++) {
    const D = addDays(from, i), on = has.has(i), future = D >= today;
    svg.append(svgEl('circle', { cx: X(i), cy: rowY, r: on ? 3 : 2.6, fill: on ? 'var(--acc)' : 'none', stroke: on ? 'none' : 'var(--ink2)', 'stroke-width': 1, opacity: future ? .3 : on ? 1 : .55 }));
    if (!on && !future && typeof openSleepSheet === 'function') {
      const hit = svgEl('rect', { x: X(i) - 5.5, y: rowY - 12, width: 11, height: 24, fill: 'transparent', style: 'cursor:pointer', class: 'sleep-miss', 'data-d': D });
      const tt = svgEl('title', {}); tt.textContent = D.slice(5).replace('-', '/') + ' 밤 수면 입력'; hit.append(tt);
      hit.addEventListener('click', () => openSleepSheet(D)); svg.append(hit);
    }
  }
  [0, 7, 14, 21, 29].forEach(i => { const d = addDays(from, i), t = svgEl('text', { x: X(i), y: Hh - 6, 'text-anchor': i === 0 ? 'start' : i === 29 ? 'end' : 'middle', fill: 'var(--ink2)', 'font-size': 10 }); t.textContent = d.slice(5).replace('-', '/'); svg.append(t); });
  if (!pts.length) { const t = svgEl('text', { x: W / 2, y: (pt + rowY) / 2, 'text-anchor': 'middle', fill: 'var(--ink2)', 'font-size': 12 }); t.textContent = '🌙 잘게요 · ☀️ 일어났어요를 누르면 쌓여요'; svg.append(t); return svg; }
  let mn = Math.min(5, ...pts.map(p => p.v)), mx = Math.max(9, ...pts.map(p => p.v));
  const Y = v => pt + (rowY - 16 - pt) * (1 - (v - mn) / (mx - mn));
  [mn, 7, mx].forEach(v => { svg.append(svgEl('line', { x1: pl, x2: W - pr, y1: Y(v), y2: Y(v), stroke: 'var(--line)', 'stroke-width': 1, ...(v === 7 ? { 'stroke-dasharray': '2 3' } : {}) })); const t = svgEl('text', { x: pl - 4, y: Y(v) + 4, 'text-anchor': 'end', fill: 'var(--ink2)', 'font-size': 10 }); t.textContent = round1(v) + 'h'; svg.append(t); });
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], gap = b.i - a.i > 1; svg.append(svgEl('line', { x1: X(a.i), y1: Y(a.v), x2: X(b.i), y2: Y(b.v), stroke: 'var(--acc)', 'stroke-width': gap ? 1.5 : 2.5, ...(gap ? { 'stroke-dasharray': '3 4' } : {}), 'stroke-linecap': 'round', opacity: gap ? .6 : 1 })); }
  pts.forEach(p => { const c = svgEl('circle', { cx: X(p.i), cy: Y(p.v), r: 3.5, fill: 'var(--acc)', style: 'cursor:pointer' }); if (typeof openSleepSheet === 'function') c.addEventListener('click', () => openSleepSheet(p.D)); svg.append(c); });
  const last = pts[pts.length - 1], lt = svgEl('text', { x: last.i > 25 ? X(last.i) - 8 : X(last.i), y: last.i > 25 ? Y(last.v) + 4 : Y(last.v) - 8, 'text-anchor': last.i > 25 ? 'end' : 'middle', fill: 'var(--ink)', 'font-size': 10, 'font-weight': 700 }); lt.textContent = fmtDur(Math.round(last.v * 60)); svg.append(lt);
  return svg;
}
