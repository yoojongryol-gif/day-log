'use strict';
/* 화면: 오늘 / 일기 / 루틴 / 설정 / 체크(#check) */
const S = { date: todayStr(), seg: 'routines' };
const cleanups = [];
const TABS = [['today', '☀️', '오늘'], ['journal', '📖', '일기'], ['routine', '✅', '루틴'], ['settings', '⚙️', '설정']];
const $app = () => document.getElementById('app');
let view = 'today', pendingRender = false;

function route() {
  const hs = location.hash.replace('#', '');
  view = ['today', 'journal', 'routine', 'settings', 'check'].includes(hs) ? hs : 'today';
  // 오늘 화면을 처음 열 때 1회: 지금 시각 칸이 보이게 (다른 날이면 기상 시각 근처)
  if (view === 'today' && !S.didScroll && !S.scrollTo) { S.didScroll = true; S.scrollTo = { min: S.date === todayStr() ? nowMin() : wakeMinOf(S.date) }; }
  window.scrollTo(0, 0); render();
}
function render() {
  pendingRender = false;
  cleanups.splice(0).forEach(f => { try { f(); } catch (e) { } });
  const y = window.scrollY, app = $app();
  app.replaceChildren();
  const v = { today: viewToday, journal: viewJournal, routine: viewRoutine, settings: viewSettings, check: viewCheck }[view];
  app.append(...[].concat(v()), h('div', { class: 'build', id: 'build' }, '하루기록 ' + BUILD));
  renderTabs();
  window.scrollTo(0, y);
  if (view === 'today' && S.scrollTo) { const want = S.scrollTo; S.scrollTo = null; requestAnimationFrame(() => scrollTimeline(want.min)); }
}
/* 시간표에서 그 분(min)이 화면 위쪽 1/3쯤 오게 스크롤 */
function scrollTimeline(min) {
  const tl = document.getElementById('tl'); if (!tl) return;
  const top = tl.getBoundingClientRect().top + window.scrollY + min / 60 * HH;
  window.scrollTo(0, Math.max(0, top - window.innerHeight / 3));
}
const wakeMinOf = date => awakeWindow(date)[0];
function renderTabs() {
  const t = document.getElementById('tabs');
  t.replaceChildren(...TABS.map(([k, e, l]) => h('button', { 'aria-current': (view === k || (view === 'check' && k === 'today')) ? 'page' : null, onclick: () => { location.hash = '#' + k; } }, h('span', { class: 'e' }, e), l)));
}
function softRender() { // 입력 중이면 끝날 때까지 미룸
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $app().contains(a)) { pendingRender = true; return; }
  render();
}
document.addEventListener('focusout', () => { if (pendingRender) setTimeout(() => { if (pendingRender) softRender(); }, 50); });

/* ---------- 동기화 상태 줄 ---------- */
function syncLabel() {
  const s = Sync.st;
  if (s.status === 'off') return { t: '☁ 이 기기에만 저장 중', err: false };
  if (s.status === 'loading') return { t: '☁ 연결 중…', err: false };
  if (s.status === 'signedout') return { t: '☁ 로그인 필요 — 설정에서', err: false };
  if (s.status === 'offline') return { t: '☁ 오프라인 — 이 기기에 저장 중', err: false };
  if (s.status === 'error') return { t: '☁ 동기화 문제 — 눌러서 확인 (기록은 안전)', err: true };
  if (s.pending > 0) return { t: '☁ 올리는 중 ' + s.pending + '건', err: false };
  return { t: '☁ 동기화됨', err: false };
}
function syncChip() {
  const el = h('button', { class: 'sync', style: 'display:block;width:100%', onclick: () => { location.hash = '#settings'; } });
  const upd = () => { const l = syncLabel(); el.textContent = l.t; el.className = 'sync' + (l.err ? ' err' : ''); };
  upd(); cleanups.push(Sync.onChange(upd)); return el;
}

/* ==================== 오늘 ==================== */
function viewToday() {
  const date = S.date, isToday = date === todayStr();
  const dp = h('input', { type: 'date', value: date, 'aria-label': '날짜 고르기', onchange: e => { if (e.target.value) { goDate(e.target.value); } } });
  const top = h('div', { class: 'top' }, h('div', { class: 'datebar' },
    h('button', { class: 'ib', 'aria-label': '이전 날', onclick: () => goDate(addDays(S.date, -1)) }, '‹'),
    h('div', { class: 'ttl' }, h('span', null, fmtDateK(date)), h('small', null, isToday ? '오늘' : (date < todayStr() ? '지난 날 · 소급 기록 가능' : '다가올 날')), dp),
    isToday ? null : h('button', { class: 'pill acc', onclick: () => goDate(todayStr()) }, '오늘'),
    h('button', { class: 'ib', 'aria-label': '다음 날', onclick: () => goDate(addDays(S.date, 1)) }, '›')), syncChip(), isToday ? sleepBar() : null);
  const out = [top];
  const blocks = blocksFor(date), rs = routines();
  const noData = !rs.length && !items('tpl').length && !blocks.length;
  if (noData) out.push(h('div', { class: 'card acc' }, h('div', { class: 'empty-state', style: 'padding:10px' }, h('div', { class: 'big' }, '👋'), h('b', null, '처음 오셨네요'), h('p', null, '아래 칸을 눌러 바로 기록을 시작할 수 있어요.\n주간 일정과 루틴은 한 번에 불러올 수도 있어요.'), h('div', { class: 'row', style: 'justify-content:center;flex-wrap:wrap' }, presetBtn('btn acc'), h('button', { class: 'btn', onclick: () => { location.hash = '#settings'; } }, '주간 일정 가져오기'), h('button', { class: 'btn', onclick: () => { location.hash = '#routine'; } }, '직접 만들기')))));
  else if (!rs.length) out.push(h('div', { class: 'card acc' }, h('b', null, '아직 루틴이 없어요'), h('p', { class: 'muted small', style: 'margin:4px 0 10px' }, '운동·기도·말씀 묵상·체중 루틴을 한 번에 만들 수 있어요.'), presetBtn('btn acc block')));
  out.push(budgetCard(date, blocks, rs));
  const chips = rs.filter(r => r.kind !== 'weight' || true);
  if (rs.length) out.push(h('div', { class: 'card' }, h('h2', null, '오늘의 루틴'), h('div', { class: 'chips' }, rs.map(r => { const s = routineSummary(r, date); return h('button', { class: 'chip' + (s.done ? ' done' : '') + (s.off ? ' off' : ''), onclick: () => routineSheet(r, date) }, (r.emoji || '') + ' ' + r.name + ' ', h('span', { style: 'font-weight:500' }, s.text), s.done ? ' ✅' : ''); }))));
  const wr = rs.find(r => r.kind === 'weight');
  if (wr) out.push(weightCard(date));
  out.push(sleepCard(date));
  out.push(timelineCard(date, blocks));
  if (isToday) { const t = setInterval(() => { if (!sheets.length && view === 'today' && S.date === todayStr()) softRender(); }, 60000); cleanups.push(() => clearInterval(t)); }
  return out;
}
function goDate(d) { S.date = d; S.scrollTo = { min: d === todayStr() ? nowMin() : Math.max(0, wakeMinOf(d) - 30) }; render(); }
/* 오늘 화면 상단 고정 줄: 밤엔 🌙 잘게요, 아침(잔 시각만 있음)엔 ☀️ 일어났어요 */
function sleepBar() {
  const a = sleepAction(); if (!a) return null;
  const txt = a.kind === 'bed' ? '🌙 잘게요' : '☀️ 일어났어요', sub = a.kind === 'bed' ? '지금 ' + fmtClock(a.rel) + ' 취침으로 기록' : fmtClock(a.s.bed) + '에 잠 · 지금까지 ' + fmtDur(a.rel - a.s.bed);
  return h('button', { class: 'sleepbar ' + a.kind, id: 'sleep-btn', onclick: () => sleepNow(sleepAction()) }, h('b', null, txt), h('span', null, sub));
}
/* 수면 카드: 어젯밤 기록 + 최근 30일 그래프 */
function sleepCard(date) {
  const D = addDays(date, -1), s = sleepOf(D), m = sleepMins(s);
  const line = m ? fmtClock(s.bed) + '~' + fmtClock(s.wake) + ' · ' + fmtDur(m) : s && s.bed != null ? fmtClock(s.bed) + '에 잠 · 일어난 시각 미기록' : '기록 없음';
  return h('div', { class: 'card', id: 'sleep-card' }, h('div', { class: 'row' }, h('h2', { style: 'margin:0;flex:1' }, '🌙 수면'), h('button', { class: 'btn sm', onclick: () => openSleepSheet(D) }, m ? '수정' : '입력')),
    h('div', { class: 'row', style: 'margin:6px 0' }, h('span', { class: 'muted small' }, date === todayStr() ? '어젯밤' : nightLabel(D)), h('b', { id: 'sleep-last' }, line)), sleepChart(date));
}
/* 설정: 기본 취침 시간 (기록 없는 밤의 '예정' 표시·예산·빈 칸 계산에 씀) */
function sleepPrefCard() {
  const pf = prefSleep();
  const bIn = timeStep(pf.bed, '기본 잔 시각', { step: 30, min: 18 * 60, max: 1440 + 4 * 60, fmt: m => fmtClock(m) + (m >= 1440 ? ' (다음날)' : '') });
  const wIn = timeStep(pf.wake, '기본 일어날 시각', { step: 30, min: 3 * 60, max: 12 * 60 });
  const info = h('div', { class: 'muted small', style: 'margin-top:6px' });
  const show = () => { info.textContent = '잠 ' + fmtDur(1440 + +wIn.value - +bIn.value) + ' · 기록이 없는 밤은 이 시간을 흐린 "예정"으로 보여 줘요'; };
  const save = () => { savePrefSleep(+bIn.value, +wIn.value); show(); };
  bIn.onchange = save; wIn.onchange = save; show();
  return h('div', { class: 'card', id: 'sleep-pref' }, h('h2', null, '🌙 기본 취침 시간'), h('div', { class: 'row' }, h('div', { class: 'f grow', style: 'margin:0' }, h('span', null, '잠'), bIn.el), h('div', { class: 'f grow', style: 'margin:0' }, h('span', null, '기상'), wIn.el)), info);
}
function budgetCard(date, blocks, rs) {
  // 24시간 기준: 전체 = 24h − 취침(실제 또는 기본), 남는 시간 = (지금 또는 기상)~그날 밤 취침 사이에서 블록·남은 공부 빼기
  const isToday = date === todayStr(), [wk, bd] = awakeWindow(date), sleepMin = unionMinutes(sleepSegsFor(date), DAY0, DAY1);
  const from = Math.min(bd, Math.max(wk, isToday ? nowMin() : wk));
  const pr = rs.find(x => x.kind === 'progress'), ps = pr ? progressStat(pr, date) : null, subMin = pr ? (pr.subMin || 60) : 0;
  const studyAll = ps && ps.isDay ? ps.perDay * subMin : 0, studyLeft = ps && ps.isDay ? Math.max(0, ps.perDay - doneSubjIds(pr, date).size) * subMin : 0;
  const total = unionMinutes(blocks, DAY0, DAY1) + studyAll, free = Math.max(0, (bd - from) - unionMinutes(blocks, from, bd) - studyLeft);
  const card = h('div', { class: 'card', id: 'budget-card' }, h('h2', null, '시간 예산 (24시간)'), h('div', { class: 'budget' },
    h('div', null, h('b', { id: 'bud-total' }, fmtH(total)), h('span', null, studyAll ? '블록·공부 합계' : '블록 합계'), studyAll ? h('span', { class: 'small', style: 'display:block' }, '공부 ' + fmtH(studyAll) + ' 포함') : null), h('div', null, h('b', { id: 'bud-free' }, fmtH(free)), h('span', null, isToday ? '남는 시간(지금부터)' : '남는 시간'), h('span', { class: 'small', style: 'display:block' }, '~' + fmtClock(bd) + ' 취침까지')), h('div', null, h('b', { id: 'bud-all' }, fmtH(DAY1 - DAY0 - sleepMin)), h('span', null, '전체'), h('span', { class: 'small', style: 'display:block' }, '취침 ' + fmtH(sleepMin) + ' 제외'))));
  const r = rs.find(x => x.kind === 'score');
  if (r) {
    const sc = scoreStat(r, date), cand = matchActBlocks(r, date).filter(c => { const l = DB.get(c.logId); return !(l && !l.deleted); });
    const planned = cand.reduce((s, c) => s + c.points, 0);
    const need = Math.max(0, sc.remain - planned), sets = Math.max(Math.ceil(need), Math.ceil(sc.setsRemain));
    const mins = sets * (r.setMin || 10);
    let t, ok = true;
    if (sc.ok) t = (r.emoji || '💪') + ' 운동 목표 달성 ✓ (' + fmtNum(sc.points) + '점)';
    else if (!sets) t = (r.emoji || '💪') + ' 블록 운동 +' + fmtNum(planned) + '점 예정 → 목표 채울 수 있어요';
    else { ok = mins <= free; t = (r.emoji || '💪') + ' ' + r.target + '점까지 ' + fmtNum(sc.remain) + '점 남음' + (planned ? ' (블록 +' + fmtNum(planned) + '점 예정)' : '') + ' · 세트 약 ' + sets + '개(' + mins + '분) 필요 → ' + (ok ? '가능해요' : '시간이 부족해요'); }
    card.append(h('div', { class: 'verdict ' + (ok ? 'ok' : 'no') }, t));
  }
  return card;
}
function weightCard(date) {
  const w = weightOf(date), cur = w && !w.deleted ? w.kg : '';
  let prev = null; for (let i = 1; i <= 30; i++) { const p = weightOf(addDays(date, -i)); if (p && !p.deleted) { prev = p; break; } }
  const inp = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', min: '20', max: '300', placeholder: 'kg', value: String(cur), 'aria-label': '체중(kg)', style: 'width:110px', onkeydown: e => { if (e.key === 'Enter') saveWeight(date, inp.value); } });
  return h('div', { class: 'card' }, h('div', { class: 'row' }, h('h2', { style: 'margin:0;flex:1' }, '⚖️ 체중'), prev && cur ? h('span', { class: 'muted small' }, '직전 기록 대비 ' + (cur - prev.kg >= 0 ? '+' : '') + round1(cur - prev.kg) + 'kg') : null),
    h('div', { class: 'row', style: 'margin:8px 0' }, inp, h('span', { class: 'muted' }, 'kg'), h('button', { class: 'btn acc', onclick: () => saveWeight(date, inp.value) }, cur ? '수정' : '저장'), !cur && prev ? h('span', { class: 'muted small' }, '최근 ' + prev.kg) : null), weightChart(date));
}
function timelineCard(date, blocks) {
  const card = h('div', { class: 'card' });
  const hasTpl = items('tpl').some(t => t.dow.includes(dowOf(date)) && !DB.get('block:t:' + t.id + ':' + date));
  card.append(h('div', { class: 'row', style: 'margin-bottom:6px' }, h('h2', { style: 'margin:0;flex:1' }, '하루 시간표'), hasTpl ? h('button', { class: 'btn sm', onclick: () => { const n = forceApplyTemplates(date); toast(n + '개 기본 틀을 깔았어요'); } }, '기본 틀 적용') : null, h('button', { class: 'btn sm acc', onclick: () => openBlockSheet({ date }) }, '+ 블록')));
  const tl = h('div', { class: 'tl', id: 'tl', style: 'height:' + (24 * HH) + 'px' });
  for (let hr = 0; hr <= 24; hr++) { const y = hr * HH; tl.append(h('div', { class: 'hl', style: 'top:' + y + 'px' }), h('div', { class: 'ht', style: 'top:' + y + 'px' }, pad(hr))); }
  const sl = sleepSegsFor(date), cover = blocks.concat(sl);   // 취침 칸엔 기록 칸 대신 취침 블록
  for (let hr = 0; hr < 24; hr++) {
    const seg = freeSeg(hr, cover); if (!seg) continue;
    const it = DB.get(entryId(date, hr)), has = it && !it.deleted && (it.line || it.text || (it.photos || []).length);
    const top = (seg[0] - DAY0) / 60 * HH + 2, ht = (seg[1] - seg[0]) / 60 * HH - 4;
    const bd = hourBadge(date, [hr]), has2 = has || bd;
    let lp = 0, lpDone = false; const cell = h('button', { class: 'cell ' + (has ? 'has' : bd ? 'chk' : 'empty'), style: 'top:' + top + 'px;height:' + ht + 'px', 'aria-label': hr + '시 칸 기록' + (bd ? ' (' + bd + ')' : ''), onclick: () => { if (lpDone) { lpDone = false; return; } openEntry({ kind: 'entry', date, hour: hr }); }, oncontextmenu: e => { e.preventDefault(); } },
      h('span', { class: 't' }, has ? (it.line || it.text.slice(0, 40) || '사진') : bd ? '' : '＋ 기록'), bd ? h('span', { class: 'bd' }, bd) : null, it && it.text ? h('span', { class: 'ic' }, '📝') : null, it && (it.photos || []).length ? h('span', { class: 'ic' }, '📷' + it.photos.length) : null);
    cell.addEventListener('pointerdown', () => { lpDone = false; clearTimeout(lp); lp = setTimeout(() => { lpDone = true; openBlockSheet({ date, start: hr * 60, end: Math.min(DAY1, hr * 60 + 60) }); }, 600); });
    ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(ev => cell.addEventListener(ev, () => clearTimeout(lp)));
    tl.append(cell);
  }
  // 블록 (겹치면 옆으로 나눔)
  const lanes = []; const place = new Map();
  blocks.forEach(b => { let l = lanes.findIndex(e => e <= b.start); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = b.end; place.set(b.id, l); });
  const nl = Math.max(1, lanes.length);
  blocks.forEach(b => {
    const l = place.get(b.id), top = (Math.max(b.start, DAY0) - DAY0) / 60 * HH + 1, ht = (Math.min(b.end, DAY1) - Math.max(b.start, DAY0)) / 60 * HH - 2;
    tl.append(h('button', { class: 'blk', style: `top:${top}px;height:${ht}px;left:calc(48px + (100% - 48px) * ${l / nl});width:calc((100% - 48px) / ${nl} - 3px)`, 'aria-label': b.title + ' ' + fmtT(b.start) + '~' + fmtT(b.end), onclick: () => openEntry({ kind: 'block', id: b.id }) },
      h('b', null, (b.tplId ? '↻ ' : '') + b.title), h('span', { class: 'tm' }, fmtT(b.start) + '~' + fmtT(b.end) + ((b.photos || []).length ? ' 📷' + b.photos.length : '') + blockBadge(date, b, cover)), b.line ? h('div', { class: 'ln' }, b.line) : (b.text ? h('div', { class: 'ln' }, '📝') : null)));
  });
  // 취침 (자정 넘으면 두 날짜에 나뉘어 표시, 기록 없으면 기본 취침 시간을 흐린 '예정'으로)
  sl.forEach(z => {
    const top = z.start / 60 * HH + 1, ht = Math.max(22, (z.end - z.start) / 60 * HH - 2), m = sleepMins(z.rec);
    const lbl = z.plan ? '🌙 취침 예정 ' + fmtClock(z.start === 0 ? prefSleep().bed : z.start) + '~' + fmtClock(z.end === 1440 ? 1440 + prefSleep().wake : z.end) : z.open ? '🌙 취침 중 · ' + fmtClock(z.rec.bed) + '~' : '🌙 취침 ' + fmtDur(m);
    const sub = (z.plan ? '눌러서 실제 시각 입력' : fmtClock(z.rec.bed) + '~' + (z.rec.wake != null ? fmtClock(z.rec.wake) : '')) + blockBadge(date, z, cover).replace(/^ /, ' · ');
    tl.append(h('button', { class: 'blk sleep' + (z.plan ? ' plan' : ''), style: `top:${top}px;height:${ht}px;left:48px;width:calc(100% - 51px)`, 'aria-label': lbl, 'data-night': z.D, onclick: () => openSleepSheet(z.D) },
      h('b', null, lbl), ht > 40 ? h('span', { class: 'tm' }, sub) : null));
  });
  if (date === todayStr()) tl.append(h('div', { class: 'now', style: 'top:' + ((nowMin() - DAY0) / 60 * HH) + 'px' }));
  card.append(tl);
  if (!blocks.length) card.append(h('div', { class: 'muted small', style: 'text-align:center;margin-top:6px' }, '블록이 없어요 — "+ 블록"으로 일정을 넣거나, 칸을 눌러 바로 기록하세요'));
  return card;
}
function blockBadge(date, b, blocks) { // 이 블록이 덮은 시간 중 빈 칸이 없는 시간의 루틴 완료 표시
  const hs = []; for (let x = Math.floor(b.start / 60); x * 60 < b.end; x++) if (x >= 0 && x < 24 && !freeSeg(x, blocks)) hs.push(x);
  const t = hs.length ? hourBadge(date, hs) : ''; return t ? ' ' + t : '';
}
function freeSeg(hour, bl) {
  const s = hour * 60, e = s + 60;
  const cov = bl.filter(b => b.end > s && b.start < e).map(b => [Math.max(b.start, s), Math.min(b.end, e)]).sort((a, b) => a[0] - b[0]);
  let best = null, cur = s;
  for (const [a, b] of cov) { if (a - cur > 0 && (!best || a - cur > best[1] - best[0])) best = [cur, a]; cur = Math.max(cur, b); }
  if (e - cur > 0 && (!best || e - cur > best[1] - best[0])) best = [cur, e];
  return best;
}

/* ==================== 일기 (3단계) ====================
   일기 아이템은 서버(03:00 전날 일기 자동 생성)가 동기화로 넣어 줌: {id:'diary:day:날짜'|'diary:week:월요일'|'diary:month:YYYY-MM', scope, period, text, summary, model, edited?} */
const JSCOPES = [['day', '일간'], ['week', '주간'], ['month', '월간']];
S.jscope = 'day'; S.jdate = todayStr();
const monthShift = (s, n) => { const d = parseYmd(s); return ymd(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
function diaryId(scope, date) { return 'diary:' + scope + ':' + (scope === 'day' ? date : scope === 'week' ? weekStart(date) : date.slice(0, 7)); }
function diaryOf(scope, date) { const it = DB.get(diaryId(scope, date)); return it && !it.deleted && it.type === 'diary' ? it : null; }
function periodStart(scope, date) { return scope === 'day' ? date : scope === 'week' ? weekStart(date) : monthRange(date)[0]; }
function journalShift(scope, date, n) { return scope === 'day' ? addDays(date, n) : scope === 'week' ? addDays(date, 7 * n) : monthShift(date, n); }
function journalTitle(scope, date) {
  if (scope === 'day') return fmtDateK(date);
  if (scope === 'week') { const a = weekStart(date), b = addDays(a, 6), f = s => (parseYmd(s).getMonth() + 1) + '월 ' + parseYmd(s).getDate() + '일'; return f(a) + ' ~ ' + f(b); }
  const d = parseYmd(date); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월';
}
function journalSub(scope, date) {
  const t = todayStr(), cur = periodStart(scope, date) === periodStart(scope, t);
  return scope === 'day' ? (cur ? '오늘' : date < t ? '지난 날' : '다가올 날') : scope === 'week' ? (cur ? '이번 주' : date < t ? '지난 주' : '다가올 주') : (cur ? '이번 달' : date < t ? '지난 달' : '다가올 달');
}
function itemDateOf(it) { return it.scope === 'month' ? it.period + '-01' : it.period; }
function viewJournal() {
  const scope = S.jscope, date = S.jdate, today = todayStr();
  const canNext = periodStart(scope, journalShift(scope, date, 1)) <= today;
  const go = d => { S.jdate = d; render(); };
  const top = h('div', { class: 'top' }, h('h1', { style: 'margin:6px 0 8px;font-size:20px' }, '일기'),
    seg(JSCOPES, scope, v => { S.jscope = v; render(); }),
    h('div', { class: 'datebar' },
      h('button', { class: 'ib', id: 'j-prev', 'aria-label': '이전', onclick: () => go(journalShift(scope, date, -1)) }, '‹'),
      h('div', { class: 'ttl', id: 'j-title' }, h('span', null, journalTitle(scope, date)), h('small', null, journalSub(scope, date))),
      periodStart(scope, date) === periodStart(scope, today) ? null : h('button', { class: 'pill acc', onclick: () => go(today) }, '오늘'),
      h('button', { class: 'ib', id: 'j-next', 'aria-label': '다음', disabled: !canNext, style: canNext ? null : 'opacity:.35', onclick: () => canNext && go(journalShift(scope, date, 1)) }, '›')));
  const out = [top];
  const it = diaryOf(scope, date);
  if (it) {
    out.push(h('div', { class: 'card', id: 'diary-card' },
      h('div', { class: 'diary-text', id: 'diary-text' }, it.text || ''),
      it.summary ? h('div', { class: 'diary-sum', id: 'diary-sum' }, it.summary) : null,
      h('div', { class: 'row', style: 'margin-top:12px' }, h('span', { class: 'muted small grow' }, it.edited ? '직접 고친 일기' : (it.model && it.model !== 'none' ? 'AI가 정리한 일기' : '자동 정리')), h('button', { class: 'btn sm', id: 'diary-edit', onclick: () => openDiaryEditor(it) }, '수정'))));
  } else {
    const past = periodStart(scope, date) < periodStart(scope, today);
    const WHEN = { day: '다음날 새벽 03:00에', week: '월요일 새벽 03:00에 지난주(월~일) 일기로', month: '다음 달 1일 새벽 03:00에 지난달 일기로' }[scope];
    out.push(h('div', { class: 'card', id: 'diary-empty' }, h('div', { class: 'empty-state' }, h('div', { class: 'big' }, '🌙'),
      h('b', null, past ? '이 ' + { day: '날', week: '주', month: '달' }[scope] + '의 일기가 없어요' : '새벽 03:00에 자동으로 만들어져요'),
      h('p', null, WHEN + ' 시간 칸·루틴·수면 기록으로 자동으로 만들어져요. 알림을 켜 두면 그날 첫 알림에 "어제 일기가 나왔어요"가 붙어요.' + (past ? '\n기록이 없어서 만들어지지 않았을 수 있어요.' : '')),
      h('button', { class: 'btn sm', id: 'diary-write', onclick: () => openDiaryEditor(null) }, '직접 쓰기'))));
  }
  const list = DB.list('diary').filter(x => x.scope === scope && x.text).sort((a, b) => a.period < b.period ? 1 : -1).slice(0, 40);
  if (list.length) {
    out.push(h('div', { class: 'card', id: 'diary-list' }, h('h2', null, '지난 일기'), h('ul', { class: 'lst' }, list.map(x => {
      const on = x.id === diaryId(scope, date);
      return h('li', null, h('button', { class: 'grow', style: 'text-align:left;min-height:44px;' + (on ? 'color:var(--acc)' : ''), 'aria-current': on ? 'true' : null, onclick: () => go(itemDateOf(x)) },
        h('b', null, journalTitle(scope, itemDateOf(x)) + (x.edited ? ' ✎' : '')), h('div', { class: 'muted small', style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis' }, (x.text || '').replace(/\s+/g, ' ').slice(0, 60))));
    }))));
  }
  return out;
}
function openDiaryEditor(it) {
  const scope = S.jscope, date = S.jdate;
  const ta = h('textarea', { id: 'diary-ta', 'aria-label': '일기 본문', style: 'min-height:260px;line-height:1.6' }); ta.value = it ? it.text || '' : '';
  const start = ta.value;
  openSheet(it ? '일기 수정' : '일기 직접 쓰기', api => {
    api.body.append(h('div', { class: 'muted small', style: 'margin:0 0 8px' }, journalTitle(scope, date) + (it ? ' · 고치면 자동 생성이 이 일기를 다시 덮어쓰지 않아요' : '')), ta);
    api.foot.append(h('button', { class: 'btn', onclick: () => api.close() }, '취소'), h('button', { class: 'btn acc', id: 'diary-save', onclick: () => {
      const text = ta.value.trim();
      if (!text) { toast('내용을 적어 주세요'); return; }
      const base = it || { id: diaryId(scope, date), type: 'diary', scope, period: scope === 'day' ? date : scope === 'week' ? weekStart(date) : date.slice(0, 7), summary: '', model: '', createdAt: Date.now() };
      DB.put({ ...base, text, edited: true, deleted: false });
      api.destroy(); toast('저장했어요 ✓');
    } }, '저장'));
  }, { isDirty: () => ta.value !== start });
}

/* ==================== 루틴 탭 ==================== */
function viewRoutine() {
  const out = [h('div', { class: 'top' }, h('h1', { style: 'margin:6px 0 8px;font-size:20px' }, '루틴'), seg([['routines', '루틴'], ['tpl', '주간 기본 틀']], S.seg, v => { S.seg = v; render(); }))];
  if (S.seg === 'tpl') return out.concat(tplList());
  const rs = routines(), date = todayStr();
  if (!rs.length) out.push(h('div', { class: 'card' }, h('div', { class: 'empty-state' }, h('div', { class: 'big' }, '✅'), h('b', null, '아직 루틴이 없어요'), h('p', null, '추천 루틴(운동·기도·말씀 묵상·체중)을 한 번에 만들거나, 아래에서 직접 추가하세요.'), h('div', { class: 'row', style: 'justify-content:center' }, presetBtn('btn acc')))));
  rs.forEach(r => {
    const s = routineSummary(r, date);
    const c = h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', { class: 'grow', style: 'font-size:17px' }, (r.emoji || '') + ' ' + r.name), h('span', { class: 'tag' }, { count: '횟수형', score: '점수형', progress: '진도형', weight: '체중' }[r.kind])));
    if (r.kind === 'progress') c.append(h('div', { class: 'muted small', style: 'margin:4px 0 8px' }, '주 ' + (r.days || []).length + '일(' + (r.days || []).map(d => DOW[d]).join('·') + ') × 하루 ' + (r.perDay || 3) + '과'), progressBars(progressStat(r, date)));
    else if (r.kind === 'score') { const sc = scoreStat(r, date); c.append(h('div', { class: 'muted small', style: 'margin:4px 0 6px' }, '하루 ' + r.target + '점 · 오늘 ' + fmtNum(sc.points) + '점 · 남은 ' + fmtNum(sc.remain) + '점' + (r.minSets ? ' · 근력 세트 ' + fmtNum(sc.sets) + '/' + r.minSets : '')), barOf(sc.points / sc.target * 100), h('div', { class: 'muted small', style: 'margin-top:6px' }, (r.acts || []).map(a => a.name + ' ' + fmtNum(a.points) + '점/' + a.unit).join(' · ')));
    } else c.append(h('div', { class: 'muted small', style: 'margin:4px 0' }, (r.kind === 'count' ? { day: '매일', week: '매주', month: '매달' }[r.period] + ' ' + r.target + '회 · ' : '') + '현재 ' + s.text));
    c.append(h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn acc grow', onclick: () => routineSheet(r, date) }, '기록하기'), h('button', { class: 'btn grow', onclick: () => openRoutineEditor(r) }, '수정·삭제')));
    out.push(c);
  });
  out.push(h('button', { class: 'btn block', onclick: () => {
    openSheet('어떤 루틴을 추가할까요?', api => {
      api.body.append(...[['count', '🔁 횟수형', '주기(하루/주/달)마다 목표 N회 — 예: 기도, 독서 1회'], ['score', '🎯 점수형', '활동을 점수로 환산해 목표 채우기 — 예: 운동'], ['progress', '📈 진도형', '과목·분량·진도바·예상 완료일 — 예: 말씀 묵상'], ['weight', '⚖️ 체중', '아침 체중 기록·그래프']].map(([k, t, d]) => h('button', { class: 'card', style: 'display:block;width:100%;text-align:left', onclick: () => { api.destroy(); openRoutineEditor(null, k); } }, h('b', null, t), h('div', { class: 'muted small' }, d))));
    });
  } }, '+ 루틴 추가'));
  return out;
}
function tplList() {
  const ts = items('tpl'); const out = [];
  out.push(h('div', { class: 'muted small', style: 'margin:0 0 10px' }, '요일마다 반복되는 블록이에요. 그 날 시간표에 자동으로 깔리고, 당일엔 그 날만 고칠 수 있어요.'));
  if (!ts.length) out.push(h('div', { class: 'card' }, h('div', { class: 'empty-state' }, h('div', { class: 'big' }, '🗓️'), h('b', null, '반복 블록이 없어요'), h('p', null, '아래 버튼으로 추가하거나, 설정에서 기본 틀을 가져오세요.'))));
  DCH_ORDER.forEach(d => {
    const list = ts.filter(t => t.dow.includes(d)).sort((a, b) => a.start - b.start); if (!list.length) return;
    out.push(h('div', { class: 'card' }, h('h2', null, DOW[d] + '요일'), h('ul', { class: 'lst' }, list.map(t => h('li', null, h('button', { class: 'grow', style: 'text-align:left;min-height:44px', onclick: () => openBlockSheet({ tpl: t }) }, h('b', null, t.title), h('div', { class: 'muted small' }, fmtT(t.start) + '~' + fmtT(t.end) + (t.dow.length > 1 ? ' · ' + t.dow.map(x => DOW[x]).join('·') + ' 반복' : ''))), h('button', { class: 'btn sm', onclick: () => openBlockSheet({ tpl: t }) }, '수정'))))));
  });
  out.push(h('button', { class: 'btn acc block', onclick: () => openBlockSheet({ date: todayStr(), tpl: { title: '', dow: [dowOf(todayStr())] } }) }, '+ 반복 블록 추가'));
  return out;
}

/* ==================== 설정 ==================== */
function viewSettings() {
  const out = [h('div', { class: 'top' }, h('h1', { style: 'margin:6px 0;font-size:20px' }, '설정'))];
  out.push(syncCard());
  out.push(sleepPrefCard());
  out.push(pushCard());
  const theme = localStorage.getItem('dl.theme') || 'auto';
  out.push(h('div', { class: 'card' }, h('h2', null, '화면 색'), seg([['auto', '자동'], ['light', '밝게'], ['dark', '어둡게']], theme, v => { localStorage.setItem('dl.theme', v); applyTheme(); })));
  const file = h('input', { type: 'file', class: 'hidden', onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (f) importSeedFile(f); } }); // accept 제한 없음: iOS 파일 앱에서 .json 이 회색으로 막히는 문제 회피
  const res = importResult ? h('div', { class: importResult.ok ? 'okbox' : 'errbox', id: 'import-result', style: 'white-space:pre-line' }, importResult.text) : null;
  const lp = h('label', { class: 'row', style: 'min-height:44px' }, h('input', { type: 'checkbox', checked: Sync.longPoll(), style: 'width:22px;height:22px;min-height:0', onchange: e => { Sync.setLongPoll(e.target.checked); toast('앱을 다시 열면 적용돼요'); } }), h('span', { class: 'small' }, '연결이 불안정하면 켜기 (롱폴링)'));
  const ver = h('span', null, BUILD);
  const more = h('details', { class: 'card more', id: 'more-card', open: !!importResult },
    h('summary', null, '더보기', h('span', { class: 'muted small' }, '기본 틀 · 백업 · 연결 · 앱 정보')),
    h('div', { class: 'mbody' },
      h('h3', null, '기본 틀 가져오기'),
      h('p', { class: 'muted small', style: 'margin:0 0 8px' }, '처음 한 번만 쓰면 돼요. 이미 있는 항목은 건너뛰어 중복되지 않아요.'),
      presetBtn('btn acc block'),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn grow nowrap', onclick: openPasteImport }, '📋 텍스트 붙여넣기'), h('button', { class: 'btn grow nowrap', onclick: () => file.click() }, '📂 파일 고르기')), file, res,
      h('h3', null, '내 데이터'),
      h('button', { class: 'btn block', onclick: exportData }, '⬇ 백업 파일 내려받기 (사진 제외)'),
      h('div', { class: 'muted small', style: 'margin-top:8px' }, DB.mem ? '⚠ 이 브라우저에서는 저장소를 쓸 수 없어 창을 닫으면 기록이 사라져요. (' + DB.openErr + ')' : '기록은 이 기기 브라우저 저장소(IndexedDB)에 먼저 저장돼요. 인터넷 없이도 동작해요.'),
      h('h3', null, '연결 옵션'), lp,
      h('h3', null, '앱 정보'),
      h('div', { class: 'kv' }, h('span', null, '빌드 · 서비스워커'), h('span', null, ver, ' · ', h('span', { id: 'swv' }, '확인 중…')))));
  out.push(more);
  swVersion().then(v => { const e = document.getElementById('swv'); if (e) e.textContent = v || '없음(미등록)'; });
  return out;
}
function agoText(t) {
  if (!t) return '—';
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 1) return '방금'; if (m < 60) return m + '분 전'; const hh = Math.floor(m / 60); if (hh < 24) return hh + '시간 전'; return Math.floor(hh / 24) + '일 전';
}
function syncCard() {
  const box = h('div', { class: 'card' });
  const em = h('input', { type: 'email', autocomplete: 'username', placeholder: '이메일 (마이플래너와 같은 계정)', 'aria-label': '이메일', value: Sync.ls.get('email') || '' });
  const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: '비밀번호', 'aria-label': '비밀번호', style: 'margin-top:8px' });
  const msg = h('div', { class: 'errbox hidden' });
  const body = h('div');
  const login = async () => {
    const e = em.value.trim(), p = pw.value;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { msg.textContent = '이메일 주소를 확인해 주세요'; msg.classList.remove('hidden'); return; }
    if (p.length < 6) { msg.textContent = '비밀번호는 6자 이상이에요'; msg.classList.remove('hidden'); return; }
    if (!navigator.onLine) { msg.textContent = '인터넷에 연결된 뒤 다시 눌러 주세요'; msg.classList.remove('hidden'); return; }
    msg.classList.add('hidden'); btn.disabled = true; btn.textContent = '로그인 중…';
    try { Sync.ls.set('email', e); await Sync.signIn(e, p, false); pw.value = ''; toast('로그인했어요'); } catch (err) { msg.textContent = (Sync.st.err && Sync.st.err.text) || '로그인하지 못했어요'; msg.classList.remove('hidden'); }
    btn.disabled = false; btn.textContent = '로그인';
  };
  const btn = h('button', { class: 'btn acc block', style: 'margin-top:10px', onclick: login }, '로그인');
  pw.addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
  const form = h('div', null, em, pw, msg, btn, h('p', { class: 'muted small' }, '로그인하면 폰과 노트북이 같은 기록을 공유해요. 로그인 없이도 이 기기에선 정상 동작해요.'));
  const draw = () => {
    const s = Sync.st, l = syncLabel();
    if (s.user) {
      const pend = DB.dirtyItems().length;
      body.replaceChildren(h('div', { class: 'sumline' }, h('b', { class: 'grow', style: l.err ? 'color:var(--warn)' : '' }, '✓ ' + s.user.email), h('span', { class: 'muted small' }, '마지막 동기화 ' + agoText(s.last) + (pend ? ' · 대기 ' + pend + '건' : ''))));
      if (s.err) body.append(h('div', { class: 'errbox' }, '⚠ ' + s.err.text + (s.err.code ? ' (' + s.err.code + ')' : '')));
      body.append(h('div', { class: 'row', style: 'margin-top:8px;justify-content:flex-end' }, h('button', { class: 'btn sm', onclick: () => { Sync.st.err = null; Sync.now(); toast('동기화를 시도해요'); } }, '지금 동기화'), h('button', { class: 'btn sm danger', onclick: async () => { if (await askConfirm('로그아웃할까요?\n이 기기의 기록은 그대로 남고, 다른 기기와 맞추는 것만 멈춰요.', { ok: '로그아웃', danger: true })) { await Sync.signOut(); toast('로그아웃했어요'); } } }, '로그아웃')));
    } else {
      body.replaceChildren(h('div', { class: 'kv' }, h('span', null, '상태'), h('b', { style: l.err ? 'color:var(--warn)' : '' }, l.t.replace('☁ ', ''))));
      if (s.err && s.status !== 'signedout' || s.err && s.err.where === 'load') body.append(h('div', { class: 'errbox' }, '⚠ ' + s.err.text));
      if (s.status === 'loading') body.append(h('div', { class: 'muted' }, '서버에 연결하는 중…'));
      else body.append(form);
    }
  };
  box.append(h('h2', null, '내 계정 · 동기화'), body); draw();
  cleanups.push(Sync.onChange(() => { if (!document.activeElement || !form.contains(document.activeElement)) draw(); else { const l = syncLabel(); } }));
  return box;
}
/* 🔔 알림 — 이 기기에서 매시 정각 알림 켜기/끄기 */
function pushCard() {
  const body = h('div'), box = h('div', { class: 'card', id: 'push-card' }, h('h2', null, '🔔 알림'), body);
  let busy = false, err = '';
  const MSG = {
    unsupported: '이 브라우저는 알림을 지원하지 않아요.',
    needinstall: '아이폰은 공유 버튼 → "홈 화면에 추가" 후 앱에서 켜세요. (iOS 16.4+)',
    denied: '차단됨 — 브라우저·기기 설정에서 허용 후 다시 켜 주세요.',
    loggedout: '위에서 로그인하면 켤 수 있어요.',
    off: '깨어 있는 동안 매시 정각(기상 기록 후, 없으면 07시부터 · 🌙 잘게요 누르면 멈춤) · 23시 마감은 취침 기록 없을 때만 · 블록 시간·00~05시엔 쉼',
    on: '깨어 있는 동안 매시 정각(기상 기록 후, 없으면 07시부터 · 🌙 잘게요 누르면 멈춤) · 23시 마감은 취침 기록 없을 때만 · 블록 시간·00~05시엔 쉼'
  };
  const LABEL = { unsupported: '지원 안 됨', needinstall: '홈 화면 추가 필요', denied: '권한 거부됨', loggedout: '로그인 필요', off: '꺼짐', on: '켜짐' };
  async function draw() {
    const s = await Push.state();
    if (!box.isConnected && body.childNodes.length) return;
    const kids = [h('div', { class: 'kv' }, h('span', null, '상태'), h('b', null, LABEL[s])), h('p', { class: 'muted small', style: 'margin:4px 0 8px' }, MSG[s])];
    if (err) kids.push(h('div', { class: 'errbox' }, '⚠ ' + err));
    if (s === 'off') kids.push(h('button', { class: 'btn acc block', id: 'push-on', disabled: busy, onclick: toggle(true) }, busy ? '켜는 중…' : '이 기기 알림 켜기'));
    if (s === 'on') kids.push(h('button', { class: 'btn danger block', id: 'push-off', disabled: busy, onclick: toggle(false) }, '이 기기 알림 끄기'));
    body.replaceChildren(...kids);
  }
  const toggle = on => async () => {
    busy = true; err = ''; draw();
    try { if (on) { await Push.enable(); toast('알림을 켰어요'); } else { await Push.disable(); toast('알림을 껐어요'); } }
    catch (e) { err = String(e && e.message || e); }
    busy = false; draw();
  };
  draw();
  cleanups.push(Sync.onChange(draw));
  return box;
}
async function swVersion() {
  try { if (!('serviceWorker' in navigator)) return null; const reg = await navigator.serviceWorker.getRegistration(); if (!reg || !reg.active) return null; return await new Promise(res => { const t = setTimeout(() => res('응답 없음'), 1500); navigator.serviceWorker.addEventListener('message', function f(e) { if (e.data && e.data.version) { clearTimeout(t); navigator.serviceWorker.removeEventListener('message', f); res(e.data.version); } }); reg.active.postMessage('version'); }); } catch (e) { return null; }
}
function exportData() {
  const blob = new Blob([JSON.stringify({ format: 'daylog-backup', version: 1, at: new Date().toISOString(), items: DB.exportAll() }, null, 1)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'daylog-backup-' + todayStr() + '.json' }); document.body.append(a); a.click(); a.remove(); toast('백업 파일을 만들었어요');
}
function applyTheme() { const t = localStorage.getItem('dl.theme') || 'auto'; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }

/* ---------- 기본 틀(seed) 가져오기 · 추천 루틴 ---------- */
const DAYMAP = { 일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6 };
// 파일 없이도(아이폰 등) 바로 만드는 추천 루틴 — 일반 루틴만 담음(개인 주간 일정은 넣지 않음)
const PRESET_ROUTINES = [
  { kind: 'score', name: '운동', emoji: '💪', target: 10, minSets: 4, setMin: 5, acts: [{ name: '세트', unit: '세트', points: 1, strength: true }, { name: '축구', unit: '시간', points: 3, match: '축구' }, { name: '기초체력반 운영', unit: '시간', points: 1, match: '기초체력반' }] },
  { kind: 'count', name: '기도', emoji: '🙏', period: 'day', target: 1 },
  { kind: 'progress', name: '말씀 묵상', emoji: '📖', days: ['월', '금', '토'], perDay: 3, subjects: [{ name: '초등', total: null }, { name: '중등', total: null }, { name: '고등', total: null }] },
  { kind: 'weight', name: '체중', emoji: '⚖️' }
];
let importResult = null; // 설정 화면에 마지막 가져오기 결과를 남겨 둠 {ok, text}
function setImportResult(ok, text) { importResult = { ok, text, at: Date.now() }; toast((ok ? '' : '⚠ ') + text.split('\n')[0]); render(); }
function readFileText(f) { // 옛 iOS Safari 는 Blob.text() 가 없어 FileReader 로 대체
  if (f.text) return f.text();
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(f); });
}
function routineRecord(r, ord) {
  const d = { id: 'routine:' + uid(), type: 'routine', kind: r.kind, name: r.name, emoji: r.emoji || '', order: ord };
  if (r.kind === 'count') Object.assign(d, { period: r.period || 'day', target: r.target || 1 });
  if (r.kind === 'score') Object.assign(d, { target: r.target || 10, minSets: r.minSets || 0, setMin: r.setMin || 10, acts: (r.acts || []).map(a => ({ id: 'a' + uid(), name: a.name, unit: a.unit || '시간', points: a.points || 1, strength: !!a.strength, match: a.match || '' })) });
  if (r.kind === 'progress') Object.assign(d, { days: (r.days || []).map(x => typeof x === 'number' ? x : DAYMAP[x]).filter(x => x != null), perDay: r.perDay || 3, subjects: (r.subjects || []).map(s => ({ id: 's' + uid(), name: s.name, total: s.total > 0 ? s.total : null })) });
  return d;
}
function addRoutines(list) { // 이름이 같은 루틴은 건너뜀 → 여러 번 눌러도 중복 없음
  const have = new Set(routines().map(r => r.name)); let ord = Date.now(); const added = [], skipped = [];
  for (const r of list) { if (have.has(r.name)) { skipped.push(r.name); continue; } DB.put(routineRecord(r, ord++)); have.add(r.name); added.push(r.name); }
  return { added, skipped };
}
async function addPresetRoutines() {
  const { added, skipped } = addRoutines(PRESET_ROUTINES);
  if (added.length) { toast('추천 루틴 ' + added.length + '개를 만들었어요 ✓' + (skipped.length ? ' (이미 있는 ' + skipped.length + '개 건너뜀)' : '')); Sync.kick(); }
  else toast('추천 루틴이 이미 모두 있어요');
  render();
}
const presetBtn = (cls = 'btn acc') => h('button', { class: cls, onclick: addPresetRoutines }, '✨ 추천 루틴 한 번에 만들기');
async function importSeedFile(f) {
  let txt;
  try { txt = await readFileText(f); } catch (e) { setImportResult(false, '파일을 읽지 못했어요: ' + (e && e.message || e)); return; }
  return importSeedText(txt, '파일 ' + (f.name || ''));
}
async function importSeedText(txt, src = '붙여넣기') {
  let o;
  const s = String(txt || '').replace(/^\uFEFF/, '').trim();
  if (!s) { setImportResult(false, '내용이 비어 있어요. JSON 텍스트를 붙여넣어 주세요'); return; }
  try { o = JSON.parse(s); } catch (e) { setImportResult(false, 'JSON 형식이 아니에요 (' + src + ')\n오류: ' + e.message + '\n중괄호 { } 전체를 빠짐없이 붙여넣었는지 확인해 주세요'); return; }
  if (!o || typeof o !== 'object' || Array.isArray(o) || (o.format && o.format !== 'daylog-seed') || (!Array.isArray(o.templates) && !Array.isArray(o.routines))) { setImportResult(false, '하루기록 기본 틀이 아니에요 (' + src + ')\n"templates"(주간 블록) 또는 "routines"(루틴) 목록이 있어야 해요'); return; }
  const tplKey = t => [t.title, t.start, t.end, [...t.dow].sort().join('')].join('|');
  const have = new Set(items('tpl').map(tplKey)), haveR = new Set(routines().map(r => r.name));
  const newT = [], newR = [], bad = []; let dupT = 0, dupR = 0;
  for (const t of o.templates || []) {
    const dow = (t.days || t.dow || []).map(d => typeof d === 'number' ? d : DAYMAP[d]).filter(x => x != null);
    if (!t.title || !dow.length || !/^\d\d:\d\d$/.test(t.start) || !/^\d\d:\d\d$/.test(t.end)) { bad.push('블록 "' + (t.title || '제목없음') + '": 요일·시간(HH:MM) 확인'); continue; }
    const rec = { title: t.title, start: toMin(t.start), end: toMin(t.end), dow };
    if (rec.end <= rec.start) { bad.push('블록 "' + t.title + '": 끝 시간이 시작보다 빨라요'); continue; }
    const k = tplKey(rec); if (have.has(k)) { dupT++; continue; } have.add(k); newT.push(rec);
  }
  for (const r of o.routines || []) {
    if (!r || !r.name || !['count', 'score', 'progress', 'weight'].includes(r.kind)) { bad.push('루틴 "' + (r && r.name || '이름없음') + '": 종류(kind) 확인'); continue; }
    if (haveR.has(r.name)) { dupR++; continue; } haveR.add(r.name); newR.push(r);
  }
  const skipTxt = (dupT || dupR ? '\n이미 있어서 건너뜀: 블록 ' + dupT + '개 · 루틴 ' + dupR + '개' : '') + (bad.length ? '\n형식 오류로 건너뜀 ' + bad.length + '개:\n· ' + bad.slice(0, 5).join('\n· ') : '');
  if (!newT.length && !newR.length) { setImportResult(!bad.length, (bad.length ? '추가된 항목이 없어요' : '이미 모두 들어 있어요 (새로 추가할 것 없음)') + skipTxt); return; }
  if (!(await askConfirm('주간 반복 블록 ' + newT.length + '개, 루틴 ' + newR.length + '개를 추가할까요?' + skipTxt, { ok: '추가하기' }))) { setImportResult(false, '가져오기를 취소했어요'); return; }
  const since = todayStr();
  newT.forEach(t => DB.put({ id: 'tpl:' + uid(), type: 'tpl', since, ...t }));
  addRoutines(newR);
  Sync.kick();
  setImportResult(true, '가져왔어요 ✓ 블록 ' + newT.length + '개 · 루틴 ' + newR.length + '개 추가' + skipTxt);
  return { blocks: newT.length, routines: newR.length };
}
function openPasteImport() {
  openSheet('텍스트 붙여넣어 가져오기', api => {
    const ta = h('textarea', { placeholder: '{ "format": "daylog-seed", "templates": [...], "routines": [...] }', 'aria-label': '기본 틀 JSON', style: 'min-height:200px;font-family:ui-monospace,monospace;font-size:13px', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
    api.isDirty = () => !!ta.value.trim();
    api.body.append(h('p', { class: 'muted small', style: 'margin:0 0 8px' }, '메모·카톡 등에 있는 기본 틀 JSON 전체를 복사해서 아래 칸에 붙여넣으세요.'), ta);
    api.foot.append(h('button', { class: 'btn acc grow', onclick: async () => { const v = ta.value; api.destroy(); await importSeedText(v, '붙여넣기'); } }, '가져오기'));
  });
}

/* ==================== 체크 화면 (#check) ==================== */
function viewCheck() {
  const date = todayStr(), now = new Date(), hr = now.getHours();
  const prev = hr === 0 ? 23 : hr - 1, pdate = hr === 0 ? addDays(date, -1) : date;   // 00시대엔 어제 23시 칸
  const out = [h('div', { class: 'top' }, h('h1', { style: 'margin:6px 0;font-size:20px' }, '⏰ ' + pad(hr) + ':' + pad(now.getMinutes()) + ' 체크'), h('div', { class: 'muted small' }, fmtDateK(date)), syncChip())];
  const rs = routines();
  if (!rs.length) out.push(h('div', { class: 'card' }, h('div', { class: 'empty-state' }, '아직 루틴이 없어요. 설정에서 기본 틀을 가져오거나 루틴 탭에서 추가하세요.')));
  rs.forEach(r => {
    const s = routineSummary(r, date), c = h('div', { class: 'card' + (s.done ? ' acc' : '') }, h('div', { class: 'row' }, h('b', { class: 'grow' }, (r.emoji || '') + ' ' + r.name), h('span', { class: 'muted' }, s.text + (s.done ? ' ✅' : ''))));
    if (r.kind === 'count') c.append(h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn acc grow', onclick: () => { addLog(r, date, { n: 1 }); toast(r.name + ' 완료 ✓'); } }, '완료'), h('button', { class: 'btn grow', onclick: () => { addLog(r, date, { n: 0, partial: true }); toast(r.name + ' 일부만 기록'); } }, '일부만')));
    if (r.kind === 'score') {
      const st = scoreStat(r, date), a0 = (r.acts || []).find(a => a.strength) || (r.acts || [])[0];
      c.append(h('div', { style: 'margin-top:8px' }, barOf(st.points / st.target * 100)), h('div', { class: 'muted small', style: 'margin:4px 0 8px' }, '남은 ' + fmtNum(st.remain) + '점' + (st.setsRemain ? ' · 근력 세트 ' + fmtNum(st.setsRemain) + '개 더' : '')),
        h('div', { class: 'row' }, a0 ? h('button', { class: 'btn acc grow', onclick: () => { addLog(r, date, { aid: a0.id, qty: 1, points: a0.points }); toast(a0.name + ' +1 ✓'); } }, a0.name.split(' ')[0] + ' +1') : null, h('button', { class: 'btn grow', onclick: () => routineSheet(r, date) }, '다른 활동·일부만')));
    }
    if (r.kind === 'progress') {
      const ps = progressStat(r, date); const subs = r.subjects || [];
      if (!ps.isDay) c.append(h('div', { class: 'muted small', style: 'margin-top:6px' }, '오늘은 묵상 쉬는 날이에요'), h('button', { class: 'btn sm', style: 'margin-top:6px', onclick: () => routineSheet(r, date) }, '그래도 기록하기'));
      else if (subs.length) {
        c.append(subjectChips(r, date, () => hr));
      } else c.append(h('button', { class: 'btn sm', style: 'margin-top:6px', onclick: () => openRoutineEditor(r) }, '과목 추가하기'));
    }
    if (r.kind === 'weight') {
      const w = weightOf(date), inp = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', placeholder: 'kg', value: w && !w.deleted ? String(w.kg) : '', 'aria-label': '체중(kg)', style: 'width:110px' });
      c.append(h('div', { class: 'row', style: 'margin-top:8px' }, inp, h('button', { class: 'btn acc', onclick: () => saveWeight(date, inp.value) }, '저장')));
    }
    out.push(c);
  });
  // 지난 1시간
  const tg = targetAt(pdate, prev), ex = getTarget(tg);
  const inp = h('input', { type: 'text', maxlength: '120', placeholder: '한 줄로 (예: 주간보고 정리)', value: ex && ex.line || '', 'aria-label': '지난 1시간 한 일' });
  const doSave = () => {
    const v = inp.value.trim(); if (!v) { toast('한 줄을 적어 주세요'); return; }
    const cur = getTarget(tg) || { id: entryId(pdate, prev), type: 'entry', date: pdate, hour: prev, text: '', photos: [] };
    cur.line = v; DB.put(cur); Sync.kick(); toast('저장했어요 ✓'); status.textContent = '✓ ' + pad(prev) + '시 칸에 저장됨';
  };
  const status = h('div', { class: 'muted small', style: 'margin-top:6px;font-weight:600' }, S.chkSaved === prev ? '✓ ' + pad(prev) + '시 칸에 저장됐어요 (고치면 덮어써요)' : (ex && ex.line ? '이미 적은 내용이 있어요 — 고치면 덮어써요' : ''));
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') doSave(); });
  out.push(h('div', { class: 'card' }, h('h2', null, '지난 1시간 뭐 했어요?  (' + pad(prev) + ':00~' + pad(prev + 1) + ':00' + (tg.kind === 'block' ? ' · ' + DB.get(tg.id).title : '') + ')'), inp, h('button', { class: 'btn acc block', style: 'margin-top:10px', onclick: doSave }, '저장'), status));
  out.push(h('button', { class: 'btn block', onclick: () => { location.hash = '#today'; } }, '오늘 화면 보기'));
  return out;
}

/* ==================== 시작 ==================== */
async function boot() {
  applyTheme();
  await DB.open();
  window.addEventListener('hashchange', route);
  DB.onChange(softRender);
  window.addEventListener('db-write-error', () => toast('이 기기에 저장하지 못했어요: ' + DB.lastWriteErr));
  DB.onChange(() => Sync.kick());
  route();
  if ('serviceWorker' in navigator) {
    // 새 버전 자동 적용: 앱을 다시 볼 때마다 업데이트 확인, 새 SW가 제어권을 잡으면 1회 새로고침 (입력 시트가 열려 있으면 닫힐 때까지 보류)
    const hadCtl = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadCtl || reloaded) return; reloaded = true;
      const go = () => { if (document.querySelector('.sheet')) return setTimeout(go, 3000); location.reload(); };
      go();
    });
    navigator.serviceWorker.register('sw.js').then(reg => {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
    }).catch(() => { });
  }
  // 알림을 켜 둔 기기의 구독이 사라졌거나 바뀌었으면 자동 재구독(로그인 직후·앱 복귀 시). SW 의 구독 변경 신호도 받음
  let ensureT = 0;
  const ensurePush = () => { if (Date.now() - ensureT < 30000) return; ensureT = Date.now(); Push.ensure(); };
  Sync.onChange(() => { if (Sync.st.user && Sync.st.status === 'ok') ensurePush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { ensureT = 0; ensurePush(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'pushsubchange') { ensureT = 0; ensurePush(); } });
  Sync.init();
}
boot();
