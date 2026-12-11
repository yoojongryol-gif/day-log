'use strict';
/* 입력 시트들: 기록(칸/블록), 블록·반복 틀, 루틴 빠른 기록, 루틴 편집 */

const DCH_ORDER = [1, 2, 3, 4, 5, 6, 0];
function dayChips(sel) {
  const set = new Set(sel); const el = h('div', { class: 'dchips', role: 'group', 'aria-label': '요일' });
  DCH_ORDER.forEach(d => { const b = h('button', { type: 'button', 'aria-pressed': set.has(d) ? 'true' : 'false', onclick: () => { set.has(d) ? set.delete(d) : set.add(d); b.setAttribute('aria-pressed', set.has(d) ? 'true' : 'false'); } }, DOW[d]); el.append(b); });
  return { el, get: () => [...set].sort((a, b) => DCH_ORDER.indexOf(a) - DCH_ORDER.indexOf(b)) };
}
function timeSelect(val, label) {
  const s = h('select', { 'aria-label': label });
  for (let m = DAY0; m <= DAY1; m += 30) s.append(h('option', { value: String(m) }, fmtT(m)));
  s.value = String(val); return s;
}
function timeStep(val, label, { step: st = 30, min = DAY0, max = DAY1, fmt = fmtT } = {}) { // 큰 −/+ 버튼식 시간 선택 (기본 30분 단위)
  let v = val; const out = h('b', { class: 'tstep-v', 'aria-label': label + ' 시간', role: 'status' });
  const lim = x => Math.min(api.max, Math.max(api.min, x));
  const draw = () => { out.textContent = fmt(v); };
  const step = d => { v = lim(v + d); draw(); api.onchange && api.onchange(v); };
  const api = { min, max, get value() { return String(v); }, set(x) { v = lim(x); draw(); }, onchange: null,
    el: h('div', { class: 'tstep' }, h('button', { type: 'button', 'aria-label': label + ' ' + st + '분 앞으로', onclick: () => step(-st) }, '−'), out, h('button', { type: 'button', 'aria-label': label + ' ' + st + '분 뒤로', onclick: () => step(st) }, '+')) };
  draw(); return api;
}
function seg(options, cur, on) { // options [[value,label]]
  const el = h('div', { class: 'seg' }); let c = cur;
  options.forEach(([v, l]) => { const b = h('button', { type: 'button', 'aria-pressed': v === c ? 'true' : 'false', onclick: () => { c = v; [...el.children].forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); on(v); } }, l); el.append(b); });
  return el;
}
function stepper(init, { step = 1, min = 0, max = 999, label } = {}) {
  const inp = h('input', { type: 'number', inputmode: 'decimal', value: String(init), step: String(step), min: String(min), 'aria-label': label || '수량' });
  const dec = h('button', { type: 'button', 'aria-label': '줄이기', onclick: () => { inp.value = fmtNum(Math.max(min, (parseFloat(inp.value) || 0) - step)); } }, '−');
  const inc = h('button', { type: 'button', 'aria-label': '늘리기', onclick: () => { inp.value = fmtNum(Math.min(max, (parseFloat(inp.value) || 0) + step)); } }, '+');
  return { el: h('div', { class: 'stepper' }, dec, inp, inc), get: () => parseFloat(inp.value) || 0, set: v => { inp.value = String(v); }, inp };
}

/* ---------- 사진 ---------- */
function photoThumb(id, onTap) {
  const img = h('img', { alt: '사진', loading: 'lazy' });
  DB.getPhoto(id).then(p => { if (p && p.data) img.src = p.data; });
  return h('div', { class: 'ph', onclick: onTap }, img);
}
function viewPhoto(id) {
  const v = h('div', { class: 'viewer', onclick: e => { if (e.target === v) v.remove(); } }, h('button', { 'aria-label': '닫기', onclick: () => v.remove() }, '✕'));
  const img = h('img', { alt: '사진' }); v.append(img); document.body.append(v);
  DB.getPhoto(id).then(p => { if (p && p.data) img.src = p.data; });
}

/* ---------- 기록 시트 (한 줄·긴 글·사진) ---------- */
function shiftBlock(id, dS, dE) {
  const b = DB.get(id); if (!b) return false;
  const s = b.start + dS, e = b.end + dE;
  if (s < DAY0 || e > DAY1 || e - s < 30) { toast('00:00~24:00, 최소 30분 범위를 벗어나요'); return false; }
  b.start = s; b.end = e; b.ovr = true; DB.put(b); toast('이 날만 ' + fmtT(s) + '~' + fmtT(e) + '로 바꿨어요');
  return true;
}
function targetTitle(t) {
  if (t.kind === 'entry') return fmtDateK(t.date) + ' ' + pad(t.hour) + ':00~' + pad(t.hour + 1) + ':00';
  const b = DB.get(t.id); return (b ? b.title : '블록') + ' · ' + (b ? fmtT(b.start) + '~' + fmtT(b.end) : '');
}

/* ---------- 시간 칸 '이 시간 루틴 체크' ---------- */
function hourChecks(date, hour) {
  const box = h('div', { class: 'hc' }); const ui = {};
  const draw = () => {
    box.replaceChildren(h('div', { class: 'muted small', style: 'margin-bottom:6px' }, '✅ 이 시간(' + pad(hour) + '시) 루틴 체크 — 누르면 이 시간으로 기록돼요'));
    const rs = routines(); if (!rs.length) { box.append(h('div', { class: 'muted small' }, '루틴 탭에서 루틴을 만들면 여기서 시간별로 체크할 수 있어요')); return; }
    rs.forEach(r => {
      const mine = hourLogs(r, date, [hour]), row = h('div', { class: 'hcr' });
      const head = h('div', { class: 'row' }, h('b', { class: 'grow' }, (r.emoji || '') + ' ' + r.name));
      row.append(head);
      const undo = (l, label) => h('button', { class: 'chip done', 'aria-label': label + ' 취소', onclick: () => { logDel(l.id); toast('취소했어요'); } }, label, h('span', { 'aria-hidden': 'true' }, '✕'));
      if (r.kind === 'score') {
        const acts = r.acts || [], a0 = acts.find(a => a.strength) || acts[0];
        if (a0) {
          row.append(h('button', { class: 'btn acc block big', onclick: () => { addLog(r, date, { aid: a0.id, qty: 1, points: a0.points }, hour); toast(a0.name + ' +1 ✓'); } }, (a0.name.split(' ')[0]) + ' +1'));
          const more = h('div', { class: 'hidden', style: 'margin-top:8px' });
          const sel = h('select', { 'aria-label': '활동' }, acts.map(a => h('option', { value: a.id }, a.name + ' · ' + fmtNum(a.points) + '점/' + a.unit)));
          const q = stepper(1, { step: 0.5, min: 0.5, label: '수량' });
          more.append(sel, h('div', { class: 'row', style: 'margin-top:6px' }, q.el, h('button', { class: 'btn acc', onclick: () => { const a = actOf(r, sel.value), n = q.get(); if (!a || n <= 0) return; addLog(r, date, { aid: a.id, qty: n, points: n * a.points }, hour); toast(a.name + ' ' + fmtNum(n) + a.unit + ' ✓'); } }, '기록')));
          row.append(h('button', { class: 'btn sm', style: 'margin-top:6px', onclick: () => more.classList.toggle('hidden') }, '다른 활동·일부만(수량)'), more);
        }
        if (mine.length) row.append(h('div', { class: 'chips', style: 'margin-top:8px' }, mine.map(l => { const a = actOf(r, l.aid); return undo(l, (a ? a.name.split(' ')[0] : '활동') + ' ' + fmtNum(l.qty) + ' · +' + fmtNum(l.points) + '점'); })));
      } else if (r.kind === 'count') {
        const done = mine.filter(l => !l.partial);
        row.append(h('button', { class: 'btn block big' + (done.length ? ' acc' : ''), 'aria-pressed': done.length ? 'true' : 'false', onclick: () => { if (done.length) { mine.forEach(l => logDel(l.id)); toast('취소했어요'); } else { addLog(r, date, { n: 1 }, hour); toast(r.name + ' 완료 ✓'); } } }, done.length ? '✓ 완료 (누르면 취소)' : '완료'));
      } else if (r.kind === 'progress') {
        row.append(subjectChips(r, date, () => hour));
      } else if (r.kind === 'weight') {
        const w = weightOf(date), inp = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', placeholder: 'kg', value: w && !w.deleted ? String(w.kg) : '', 'aria-label': '체중(kg)', style: 'width:110px' });
        row.append(h('div', { class: 'row', style: 'margin-top:6px' }, inp, h('button', { class: 'btn acc', onclick: () => saveWeight(date, inp.value) }, '저장'), h('span', { class: 'muted small' }, '하루 1번')));
      }
      box.append(row);
    });
  };
  draw(); return { el: box, draw };
}
function openEntry(target) {
  const ex = getTarget(target) || {};
  const orig = { line: ex.line || '', text: ex.text || '', photos: [...(ex.photos || [])] };
  const st = { line: orig.line, text: orig.text, photos: [...orig.photos] };
  const added = []; let saved = false, unsubHc = null;
  const lineIn = h('input', { type: 'text', maxlength: '120', placeholder: '한 줄로 (예: 주간보고 정리)', value: st.line, 'aria-label': '한 줄 기록', oninput: e => { st.line = e.target.value; } });
  const textIn = h('textarea', { placeholder: '자세히 적고 싶으면 여기에', 'aria-label': '긴 글', oninput: e => { st.text = e.target.value; } }); textIn.value = st.text;
  const ph = h('div', { class: 'photos' });
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'hidden', onchange: async e => {
    const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return;
    toast('사진 줄이는 중…');
    for (const f of fs) {
      try { const data = await shrinkImage(f); const id = 'photo:' + uid(); await DB.putPhoto({ id, type: 'photo', data }); st.photos.push(id); added.push(id); }
      catch (err) { toast('사진을 불러오지 못했어요'); }
    }
    drawPhotos(); toast('사진 ' + fs.length + '장 추가 (저장을 눌러야 기록돼요)');
  } });
  const drawPhotos = () => {
    ph.replaceChildren(...st.photos.map(id => { const t = photoThumb(id, () => viewPhoto(id)); t.append(h('button', { class: 'x', type: 'button', 'aria-label': '사진 빼기', onclick: ev => { ev.stopPropagation(); st.photos = st.photos.filter(x => x !== id); drawPhotos(); } }, '✕')); return t; }),
      h('button', { class: 'add', type: 'button', onclick: () => file.click() }, h('span', { style: 'font-size:22px' }, '📷'), '사진 추가'));
  };
  const isDirty = () => st.line !== orig.line || st.text !== orig.text || st.photos.join() !== orig.photos.join();
  openSheet(targetTitle(target), api => {
    api.isDirty = isDirty;
    if (target.kind === 'block') {
      const b = DB.get(target.id);
      const s = (l, ds, de) => h('button', { type: 'button', class: 'btn sm', onclick: () => { if (shiftBlock(target.id, ds, de)) { const nb = DB.get(target.id); api.el.querySelector('h3').textContent = targetTitle(target); } } }, l);
      api.body.append(h('div', { class: 'muted small', style: 'margin-bottom:6px' }, '시간 바꾸기 (이 날만)'),
        h('div', { class: 'shift' }, s('통째로 1시간 뒤로 →', 60, 60), s('← 통째로 1시간 앞으로', -60, -60), s('끝 30분 줄이기', 0, -30), s('끝 30분 늘리기', 0, 30)));
    }
    if (target.kind === 'entry') {
      const hc = hourChecks(target.date, target.hour); api.body.append(hc.el, h('hr', { style: 'border:0;border-top:1px solid var(--line);margin:12px 0' }));
      unsubHc = DB.onChange(() => { if (!document.activeElement || !hc.el.contains(document.activeElement) || document.activeElement.tagName === 'BUTTON') hc.draw(); });
    }
    api.body.append(h('label', { class: 'f' }, h('span', null, '한 줄'), lineIn), h('label', { class: 'f' }, h('span', null, '긴 글'), textIn), h('div', { class: 'muted small', style: 'margin-bottom:6px' }, '사진 (여러 장 가능, 기기에서 줄여서 저장)'), ph, file);
    drawPhotos();
    if (target.kind === 'block') api.foot.append(h('button', { class: 'btn', onclick: () => { api.close(); const b = DB.get(target.id); if (b) openBlockSheet({ block: b }); } }, '블록 수정·삭제'));
    else api.foot.append(h('button', { class: 'btn', onclick: () => { api.destroy(); openBlockSheet({ date: target.date, start: target.hour * 60, end: Math.min(DAY1, target.hour * 60 + 60) }); } }, '이 시간부터 블록 만들기'));
    api.foot.append(h('button', { class: 'btn acc', onclick: async () => {
      const cur = getTarget(target);
      const empty = !st.line.trim() && !st.text.trim() && !st.photos.length;
      if (!cur && empty) { toast('적은 내용이 없어요'); return; }
      const it = cur || { id: entryId(target.date, target.hour), type: 'entry', date: target.date, hour: target.hour };
      it.line = st.line.trim(); it.text = st.text; it.photos = st.photos;
      for (const id of orig.photos) if (!st.photos.includes(id)) await DB.deletePhoto(id);
      saved = true; DB.put(it); Sync.kick(); api.destroy(); toast('저장했어요 ✓');
    } }, '저장'));
  }, { onClose: () => { unsubHc && unsubHc(); if (!saved) added.forEach(id => DB.deletePhoto(id)); } });
}

/* ---------- 블록 시트 (새 블록 / 그 날 블록 수정 / 주간 기본 틀 수정) ---------- */
function openBlockSheet({ date, block, tpl, start, end }) {
  date = date || (block && block.date);
  const isTpl = !!tpl, isNew = !block && !tpl;
  const base = block || tpl || {};
  const nm = nowMin();
  let defStart = base.start != null ? base.start : start != null ? start : Math.min(DAY1 - 60, Math.max(DAY0, Math.ceil(nm / 30) * 30));
  const titleIn = h('input', { type: 'text', maxlength: '40', placeholder: '무슨 일정인가요? (예: 회의)', value: base.title || '', 'aria-label': '일정 이름' });
  const sIn = timeStep(defStart, '시작'), eIn = timeStep(base.end != null ? base.end : end != null ? end : Math.min(DAY1, defStart + 60), '끝');
  let dur = eIn.value - sIn.value; sIn.onchange = v => { eIn.set(Math.min(DAY1, v + Math.max(30, dur))); }; eIn.onchange = v => { dur = v - +sIn.value; };
  const quick = h('div', { class: 'chips', style: 'margin-bottom:12px' }, [1, 2, 3, 4].map(n => h('button', { type: 'button', class: 'chip', onclick: () => { const s0 = Math.min(DAY1 - 30, Math.max(DAY0, Math.floor(nowMin() / 30) * 30)); sIn.set(s0); eIn.set(Math.min(DAY1, s0 + n * 60)); dur = eIn.value - sIn.value; } }, '지금부터 ' + n + '시간')));
  let repeat = 'once', scope = 'day';
  const dc = dayChips(isTpl ? tpl.dow : [dowOf(date || todayStr())]);
  const dcWrap = h('div', { class: isTpl ? '' : 'hidden', style: 'margin-bottom:12px' }, h('div', { class: 'muted small', style: 'margin-bottom:4px' }, '반복 요일'), dc.el);
  const ttl = isTpl ? (tpl.id ? '주간 기본 틀 수정' : '반복 블록 추가') : isNew ? '블록 추가 · ' + fmtDateK(date) : '블록 수정 · ' + fmtDateK(date);
  openSheet(ttl, api => {
    api.body.append(h('label', { class: 'f' }, h('span', null, '이름'), titleIn), h('div', { class: 'row', style: 'margin-bottom:12px' }, h('div', { class: 'f grow', style: 'margin:0' }, h('span', null, '시작'), sIn.el), h('div', { class: 'f grow', style: 'margin:0' }, h('span', null, '끝'), eIn.el)), quick);
    if (isNew) api.body.append(seg([['once', '이 날만'], ['weekly', '매주 반복']], 'once', v => { repeat = v; dcWrap.classList.toggle('hidden', v !== 'weekly'); }));
    if (!isTpl && block && block.tplId) api.body.append(h('div', { class: 'muted small', style: 'margin-bottom:4px' }, '매주 반복 일정이에요 — 어디에 적용할까요?'), seg([['day', '이 날만'], ['tpl', '앞으로 매주']], 'day', v => { scope = v; }));
    api.body.append(dcWrap);
    api.body.append(h('div', { class: 'muted small' }, '30분 단위 · 00:00~24:00'));
    if (!isNew && (block || tpl.id)) api.foot.append(h('button', { class: 'btn danger', onclick: () => del(api) }, '삭제'));
    api.foot.append(h('button', { class: 'btn acc', onclick: () => save(api) }, '저장'));
  });
  function read() {
    const title = titleIn.value.trim(), start = +sIn.value, end = +eIn.value;
    if (!title) { toast('일정 이름을 적어 주세요'); return null; }
    if (end <= start) { toast('끝 시간이 시작보다 늦어야 해요'); return null; }
    return { title, start, end };
  }
  function save(api) {
    const v = read(); if (!v) return;
    if (isTpl || (isNew && repeat === 'weekly')) {
      const dow = dc.get(); if (!dow.length) { toast('요일을 하나 이상 골라 주세요'); return; }
      const t = tpl && tpl.id ? tpl : { id: 'tpl:' + uid(), type: 'tpl', since: date || todayStr() };
      Object.assign(t, v, { dow }); DB.put(t); api.destroy(); toast('매주 반복으로 저장했어요 ✓'); return;
    }
    if (isNew) { DB.put({ id: 'block:' + uid(), type: 'block', date, ...v, line: '', text: '', photos: [] }); api.destroy(); toast('블록을 추가했어요 ✓'); return; }
    const b = block; const pristine = !b.line && !b.text && !(b.photos && b.photos.length);
    if (scope === 'tpl' && b.tplId && tplById(b.tplId)) {
      const t = tplById(b.tplId); Object.assign(t, v); DB.put(t);
      Object.assign(b, v, { ovr: false, tplV: t.updatedAt }); DB.put(b, { silent: pristine });
      api.destroy(); toast('앞으로 매주 이렇게 적용돼요 ✓'); return;
    }
    Object.assign(b, v, { ovr: true }); DB.put(b); api.destroy(); toast('이 날만 바꿨어요 ✓');
  }
  async function del(api) {
    if (isTpl) { if (await askConfirm('이 반복 일정을 지울까요?\n앞으로의 날짜에서 사라져요. (이미 남긴 기록이 있는 날은 유지)', { ok: '지우기', danger: true })) { DB.del(tpl.id); api.destroy(); toast('지웠어요'); } return; }
    if (block.tplId) {
      const i = await askChoice('"' + block.title + '" 은 매주 반복 일정이에요.', [{ label: '이 날만 지우기' }, { label: '매주 반복 전체 지우기', danger: true }]);
      if (i === 0) { DB.del(block.id, { userDeleted: true }); }
      else if (i === 1) { const t = tplById(block.tplId); if (t) DB.del(t.id); DB.del(block.id, { userDeleted: true }); }
      else return;
      api.destroy(); toast('지웠어요'); return;
    }
    if (await askConfirm('"' + block.title + '" 블록을 지울까요?' + ((block.line || block.text) ? '\n적어 둔 기록도 함께 사라져요.' : ''), { ok: '지우기', danger: true })) { DB.del(block.id, { userDeleted: true }); api.destroy(); toast('지웠어요'); }
  }
}

/* ---------- 루틴 빠른 기록 패널 (오늘 화면·체크 화면·루틴 탭에서 공용) ---------- */
function logList(logs, labelFn) {
  if (!logs.length) return h('div', { class: 'muted small', style: 'margin-top:8px' }, '아직 기록이 없어요');
  return h('ul', { class: 'lst', style: 'margin-top:8px' }, logs.sort((a, b) => logHour(a) - logHour(b) || a.ts - b.ts).map(l => h('li', null, h('span', { class: 'grow' }, pad(logHour(l)) + '시 · ' + labelFn(l)), h('button', { class: 'btn sm', 'aria-label': '기록 지우기', onclick: async () => { if (await askConfirm('이 기록을 지울까요?', { ok: '지우기', danger: true })) { logDel(l.id); toast('지웠어요'); } } }, '지우기'))));
}
// 진도형: 과목 버튼 한 번 = 그 과목 했음(진행 여부). 한 과목은 ✓, 다시 누르면 취소 확인
function subjectChips(r, date, hourFn, label) {
  const subs = r.subjects || [], done = doneSubjIds(r, date);
  if (!subs.length) return h('div', { class: 'muted small' }, '루틴 편집에서 과목을 추가해 주세요');
  return h('div', { class: 'chips', style: 'margin:8px 0' }, subs.map(x => {
    const on = done.has(x.id), lg = on ? logsOf(r.id).filter(l => l.date === date && l.sid === x.id) : [];
    return h('button', { class: 'chip big' + (on ? ' done' : ''), style: 'flex:1;justify-content:center;min-width:80px', 'aria-pressed': on ? 'true' : 'false', onclick: async () => {
      if (on) { if (await askConfirm('"' + x.name + '" 기록을 취소할까요?', { ok: '취소하기', danger: true })) { lg.forEach(l => logDel(l.id)); toast('취소했어요'); } return; }
      const hr = hourFn(); addLog(r, date, { sid: x.id, lessons: 1, minutes: 0 }, hr);
      toast(x.name + ' · ' + pad(hr != null ? clampHour(hr) : clampHour(new Date().getHours())) + '시 칸에 기록했어요 ✓');
    } }, (on ? '✓ ' : '') + x.name + (on ? ' ' + lg.map(l => pad(logHour(l)) + '시').join(',') : ''));
  }));
}
function routineSheet(r, date) {
  let unsub; const ui = { aid: null, qty: null, sid: null, n: null };
  openSheet((r.emoji || '') + ' ' + r.name + ' · ' + fmtDateK(date), api => {
    const box = h('div'); api.body.append(box);
    const draw = () => { const fresh = DB.get(r.id) || r; box.replaceChildren(routinePanel(fresh, date, ui, draw)); };
    draw(); unsub = DB.onChange(draw);
  }, { onClose: () => unsub && unsub() });
}
function barOf(pct) { return h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': Math.round(pct) }, h('i', { style: 'width:' + Math.max(0, Math.min(100, pct)) + '%' })); }
function routinePanel(r, date, ui, redraw) {
  const box = h('div');
  const isToday = date === todayStr(), nowH = clampHour(new Date().getHours());
  const curHour = () => ui.hour != null ? ui.hour : (isToday ? nowH : 12);
  const addLogH = (rr, d, f, msg) => { const hr = curHour(); addLog(rr, d, f, hr); toast(msg + ' · ' + pad(hr) + '시 칸에 기록했어요'); };
  if (r.kind !== 'weight') {
    const pick = (x, text, on, off) => h('button', { class: 'chip' + (on ? ' done' : ''), style: 'flex:none;justify-content:center' + (off ? ';opacity:.35' : ''), disabled: !!off, 'aria-pressed': on ? 'true' : 'false', onclick: () => { ui.hour = x; redraw && redraw(); } }, text);
    const sel = curHour(), strip = h('div', { style: 'display:flex;gap:6px;overflow-x:auto;padding:2px 0 6px;-webkit-overflow-scrolling:touch' });
    let selEl = null;
    for (let x = 0; x <= 23; x++) { const el = pick(x, pad(x) + '시', x === sel, isToday && x > nowH); if (x === sel) selEl = el; strip.append(el); }
    const quick = isToday ? h('div', { class: 'chips', style: 'margin-bottom:6px' },
      h('button', { class: 'chip' + (ui.hour == null ? ' done' : ''), onclick: () => { ui.hour = null; redraw && redraw(); } }, '지금 ' + pad(nowH) + '시'),
      [1, 2].filter(k => nowH - k >= 0).map(k => pick(nowH - k, k + '시간 전', ui.hour === nowH - k))) : null;
    box.append(h('div', { class: 'f', style: 'margin-bottom:8px' }, h('span', null, '언제 했어요? (시간표 ' + pad(sel) + '시 칸에 기록돼요)'), quick, strip));
    requestAnimationFrame(() => { if (selEl) strip.scrollLeft = Math.max(0, selEl.offsetLeft - 90); });
  }
  if (r.kind === 'count') {
    const s = countStat(r, date), per = { day: '오늘', week: '이번 주', month: '이번 달' }[r.period];
    box.append(h('div', { class: 'row' }, h('b', { class: 'grow', style: 'font-size:20px' }, per + ' ' + s.done + ' / ' + s.target + '회'), s.ok ? h('span', { class: 'tag' }, '달성 ✓') : null), barOf(s.done / s.target * 100),
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn acc grow', onclick: () => addLogH(r, date, { n: 1 }, '완료 ✓') }, '완료 +1'), h('button', { class: 'btn grow', onclick: () => addLogH(r, date, { n: 0, partial: true }, '일부만') }, '일부만')),
      logList(s.logs.filter(l => r.period === 'day' || true), l => (r.name) + ' ' + (l.partial ? '일부만' : '완료')));
  } else if (r.kind === 'score') {
    const s = scoreStat(r, date);
    const acts = r.acts || []; if (!ui.aid || !actOf(r, ui.aid)) ui.aid = acts[0] && acts[0].id;
    const act = actOf(r, ui.aid);
    if (ui.qty == null && act) ui.qty = act.unit === '시간' ? 1 : 1;
    box.append(h('div', { class: 'row' }, h('b', { class: 'grow', style: 'font-size:22px' }, fmtNum(s.points) + ' / ' + s.target + '점'), s.ok ? h('span', { class: 'tag' }, '달성 ✓') : h('span', { class: 'tag' }, '남은 ' + fmtNum(s.remain) + '점')), barOf(s.points / s.target * 100),
      h('div', { class: 'kv' }, h('span', null, '근력 세트 (최소 ' + s.minSets + '개)'), h('b', { style: 'color:' + (s.setsRemain ? 'var(--warn)' : 'var(--acc)') }, fmtNum(s.sets) + '개' + (s.setsRemain ? ' · ' + fmtNum(s.setsRemain) + '개 더' : ' ✓'))));
    if (!acts.length) box.append(h('div', { class: 'muted' }, '활동이 없어요. 루틴 편집에서 활동(세트·달리기 등)을 추가해 주세요.'));
    else {
      const qs = stepper(ui.qty, { step: act.unit === '시간' ? 0.5 : 1, min: 0.5, label: '수량' }); qs.inp.addEventListener('input', () => { ui.qty = qs.get(); });
      const pv = h('span', { class: 'muted small' });
      const upd = () => { ui.qty = qs.get(); pv.textContent = '= ' + fmtNum(ui.qty * act.points) + '점'; }; qs.inp.addEventListener('input', upd); qs.el.addEventListener('click', upd); upd();
      box.append(h('div', { class: 'chips', style: 'margin:10px 0' }, acts.map(a => h('button', { class: 'chip' + (a.id === ui.aid ? ' done' : ''), onclick: () => { ui.aid = a.id; ui.qty = 1; redraw && redraw(); } }, a.name + ' · ' + fmtNum(a.points) + '점/' + a.unit))),
        h('div', { class: 'row' }, qs.el, h('span', { class: 'muted' }, act.unit), pv), h('button', { class: 'btn acc block', style: 'margin-top:10px', onclick: () => { const q = qs.get(); if (q <= 0) { toast('수량을 입력해 주세요'); return; } addLogH(r, date, { aid: act.id, qty: q, points: q * act.points }, act.name + ' ' + fmtNum(q) + act.unit + ' (+' + fmtNum(q * act.points) + '점) ✓'); } }, '기록하기'));
    }
    const cand = matchActBlocks(r, date);
    if (cand.length) box.append(h('h2', { style: 'margin-top:14px' }, '오늘 블록에서 점수 가져오기'), h('ul', { class: 'lst' }, cand.map(c => { const lg = DB.get(c.logId), on = lg && !lg.deleted, same = on && lg.qty === c.hours; return h('li', null, h('span', { class: 'grow' }, c.b.title + ' ' + fmtT(c.b.start) + '~' + fmtT(c.b.end) + ' · ' + fmtNum(c.hours) + '시간 = ' + fmtNum(c.points) + '점'), h('button', { class: 'btn sm' + (same ? '' : ' acc'), disabled: same, onclick: () => { DB.put({ id: c.logId, type: 'log', rid: r.id, date, ts: Date.now(), aid: c.a.id, qty: c.hours, points: c.points, blockId: c.b.id }); toast('점수에 반영했어요 ✓'); } }, same ? '반영됨 ✓' : on ? '다시 반영' : '점수 반영')); })));
    box.append(logList(s.logs, l => { const a = actOf(r, l.aid); return (a ? a.name : '활동') + ' ' + fmtNum(l.qty) + (a ? a.unit : '') + ' · +' + fmtNum(l.points) + '점'; }));
  } else if (r.kind === 'progress') {
    const s = progressStat(r, date), doneIds = doneSubjIds(r, date);
    box.append(h('div', { class: 'row' }, h('b', { class: 'grow', style: 'font-size:20px' }, s.isDay ? (doneIds.size ? doneIds.size + '개 했어요' : '아직 안 했어요') : '오늘은 쉬는 날'), s.isDay && s.ok ? h('span', { class: 'tag' }, '달성 ✓') : null),
      h('div', { class: 'muted small', style: 'margin-top:4px' }, '한 과목 누르면 그 과목 했다고 기록돼요'), subjectChips(r, date, curHour));
    box.append(h('h2', { style: 'margin-top:14px' }, '과목별 진도'), progressBars(s));
    box.append(logList(s.logs, l => { const sb = (r.subjects || []).find(x => x.id === l.sid); return (sb ? sb.name : '과목'); }));
  } else if (r.kind === 'weight') {
    const w = weightOf(date), cur = w && !w.deleted ? w.kg : '';
    const inp = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', min: '20', max: '300', placeholder: '예: 72.4', value: String(cur), 'aria-label': '체중(kg)' });
    box.append(h('label', { class: 'f' }, h('span', null, fmtDateK(date) + ' 체중 (kg) — 하루 1번'), inp), h('button', { class: 'btn acc block', onclick: () => { saveWeight(date, inp.value); } }, cur ? '수정 저장' : '저장'), h('div', { style: 'margin-top:12px' }, weightChart(date)));
  }
  return box;
}
function progressBars(s) {
  if (!s.subs.length) return h('div', { class: 'muted' }, '과목이 없어요');
  return h('div', null, s.subs.map(x => h('div', { style: 'margin-bottom:12px' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, x.s.name), h('span', { class: 'muted small' }, x.total ? x.done + ' / ' + x.total + '과 (' + x.pct + '%)' : x.done + '과 · 전체 분량 미입력')), x.total ? barOf(x.pct) : null,
    h('div', { class: 'muted small' }, !x.total ? '루틴 편집에서 전체 분량(과)을 입력하면 예상 완료일이 나와요' : x.finished ? '완료! 🎉' : x.eta ? '예상 완료 ' + fmtDateK(x.eta) + ' · ' + x.basis + ' 기준' : '속도 계산 중'))));
}
function saveWeight(date, v) {
  const kg = Math.round(parseFloat(v) * 10) / 10;
  if (!(kg >= 20 && kg <= 300)) { toast('체중을 20~300 사이 숫자로 적어 주세요'); return false; }
  const ex = DB.get('weight:' + date) || { id: 'weight:' + date, type: 'weight', date };
  ex.kg = kg; delete ex.deleted; DB.put(ex); toast('체중 ' + kg + 'kg 저장했어요 ✓'); return true;
}
/* ---------- 루틴 편집 시트 ---------- */
function openRoutineEditor(r, kind) {
  const isNew = !r; const k = kind || r.kind;
  const d = r ? JSON.parse(JSON.stringify(r)) : { id: 'routine:' + uid(), type: 'routine', kind: k, name: '', emoji: { count: '🙏', score: '💪', progress: '📖', weight: '⚖️' }[k], order: Date.now() };
  if (k === 'count') { d.period = d.period || 'day'; d.target = d.target || 1; }
  if (k === 'score') { d.target = d.target || 10; d.minSets = d.minSets != null ? d.minSets : 0; d.setMin = d.setMin || 10; d.acts = d.acts || []; }
  if (k === 'progress') { d.days = d.days || [1, 5, 6]; d.perDay = d.perDay || 3; d.subMin = d.subMin || 60; d.subjects = d.subjects || []; }
  const nameIn = h('input', { type: 'text', maxlength: '20', value: d.name, placeholder: '루틴 이름 (예: 독서)', 'aria-label': '루틴 이름' });
  const emoIn = h('input', { type: 'text', maxlength: '4', value: d.emoji || '', 'aria-label': '아이콘(이모지)', style: 'width:72px;text-align:center' });
  let dcs = null;
  openSheet((isNew ? '루틴 추가 · ' : '루틴 수정 · ') + { count: '횟수형', score: '점수형', progress: '진도형', weight: '체중' }[k], api => {
    api.body.append(h('div', { class: 'row', style: 'margin-bottom:12px' }, h('label', { class: 'f', style: 'margin:0' }, h('span', null, '아이콘'), emoIn), h('label', { class: 'f grow', style: 'margin:0' }, h('span', null, '이름'), nameIn)));
    if (k === 'count') {
      const per = seg([['day', '하루'], ['week', '주'], ['month', '달']], d.period, v => { d.period = v; });
      const tg = stepper(d.target, { min: 1, label: '목표 횟수' }); tg.inp.addEventListener('input', () => { d.target = tg.get(); }); tg.el.addEventListener('click', () => { d.target = tg.get(); });
      api.body.append(h('div', { class: 'muted small' }, '주기'), per, h('div', { class: 'muted small', style: 'margin-bottom:4px' }, '주기마다 목표 횟수'), tg.el);
    }
    if (k === 'score') {
      const mk = (key, label, step) => { const s = stepper(d[key], { step, min: 0, label }); s.inp.addEventListener('input', () => { d[key] = s.get(); }); s.el.addEventListener('click', () => { d[key] = s.get(); }); return h('label', { class: 'f' }, h('span', null, label), s.el); };
      api.body.append(mk('target', '하루 목표 점수', 1), mk('minSets', '근력 최소선 (실제 세트 하루 N개 이상, 없으면 0)', 1), mk('setMin', '세트 1개에 걸리는 시간(분) — 시간 예산 계산용', 5));
      const list = h('div'); const draw = () => list.replaceChildren(...d.acts.map((a, i) => actRow(a, () => { d.acts.splice(i, 1); draw(); })));
      api.body.append(h('h2', { style: 'margin-top:6px' }, '활동별 점수 환산'), list, h('button', { class: 'btn sm', onclick: () => { d.acts.push({ id: 'a' + uid(), name: '', unit: '시간', points: 1 }); draw(); } }, '+ 활동 추가'),
        h('div', { class: 'muted small', style: 'margin-top:6px' }, '"블록 이름 포함어"를 적으면, 그 말이 들어간 블록(예: 달리기)의 시간을 점수로 한 번에 가져올 수 있어요.'));
      draw();
    }
    if (k === 'progress') {
      dcs = dayChips(d.days);
      const pd = stepper(d.perDay, { min: 1, label: '하루 과 수' }); pd.inp.addEventListener('input', () => { d.perDay = pd.get(); }); pd.el.addEventListener('click', () => { d.perDay = pd.get(); });
      const sm = stepper(d.subMin, { step: 10, min: 10, max: 240, label: '과목당 시간(분)' }); sm.inp.addEventListener('input', () => { d.subMin = sm.get(); }); sm.el.addEventListener('click', () => { d.subMin = sm.get(); });
      const list = h('div'); const draw = () => list.replaceChildren(...d.subjects.map((s, i) => subjRow(s, () => { d.subjects.splice(i, 1); draw(); })));
      api.body.append(h('div', { class: 'muted small', style: 'margin-bottom:4px' }, '하는 요일'), dcs.el, h('div', { class: 'muted small', style: 'margin:12px 0 4px' }, '하는 날 하루 목표 (과)'), pd.el, h('div', { class: 'muted small', style: 'margin:12px 0 4px' }, '과목당 시간(분) — 시간 예산에 공부 시간으로 들어가요'), sm.el,
        h('h2', { style: 'margin-top:14px' }, '과목 · 전체 분량(과 수)'), list, h('button', { class: 'btn sm', onclick: () => { d.subjects.push({ id: 's' + uid(), name: '', total: null }); draw(); } }, '+ 과목 추가'));
      draw();
    }
    if (k === 'weight') api.body.append(h('div', { class: 'muted' }, '매일 아침 체중을 한 번 적는 칸이에요. 오늘 화면에 입력칸과 30일 그래프가 나와요.'));
    if (!isNew) api.foot.append(h('button', { class: 'btn danger', onclick: async () => { if (await askConfirm('"' + d.name + '" 루틴을 지울까요?\n지난 기록은 남지만 목록에서 사라져요.', { ok: '지우기', danger: true })) { DB.del(d.id); api.destroy(); toast('지웠어요'); } } }, '삭제'));
    api.foot.append(h('button', { class: 'btn acc', onclick: () => {
      d.name = nameIn.value.trim(); d.emoji = emoIn.value.trim();
      if (!d.name) { toast('루틴 이름을 적어 주세요'); return; }
      if (k === 'score') { d.acts = d.acts.filter(a => a.name.trim()); if (!(d.target > 0)) { toast('목표 점수를 입력해 주세요'); return; } }
      if (k === 'progress') { d.days = dcs.get(); d.subjects = d.subjects.filter(s => s.name.trim()); if (!d.days.length) { toast('하는 요일을 골라 주세요'); return; } }
      const prev = DB.get(d.id); if (prev) Object.assign(prev, d); DB.put(prev || d); api.destroy(); toast('저장했어요 ✓');
    } }, '저장'));
  });
  function actRow(a, rm) {
    return h('div', { class: 'card', style: 'padding:10px;margin-bottom:8px' },
      h('div', { class: 'row' }, h('input', { class: 'grow', value: a.name, placeholder: '활동 이름 (예: 달리기)', 'aria-label': '활동 이름', oninput: e => { a.name = e.target.value; } }), h('button', { class: 'btn sm', 'aria-label': '활동 빼기', onclick: rm }, '✕')),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('select', { 'aria-label': '단위', onchange: e => { a.unit = e.target.value; } }, ['세트', '시간', '회'].map(u => h('option', { value: u, selected: u === a.unit }, u + ' 당'))), h('input', { type: 'number', inputmode: 'decimal', step: '0.5', min: '0', value: String(a.points), style: 'width:90px', 'aria-label': '점수', oninput: e => { a.points = parseFloat(e.target.value) || 0; } }), h('span', { class: 'muted' }, '점')),
      h('label', { class: 'row', style: 'margin-top:8px;font-size:14px;min-height:40px' }, h('input', { type: 'checkbox', checked: !!a.strength, style: 'width:22px;height:22px;min-height:0', onchange: e => { a.strength = e.target.checked; } }), '근력 세트로 셈 (최소선에 포함)'),
      h('input', { value: a.match || '', placeholder: '블록 이름 포함어 (선택, 예: 달리기)', 'aria-label': '블록 이름 포함어', oninput: e => { a.match = e.target.value.trim(); }, style: 'margin-top:4px' }));
  }
  function subjRow(s, rm) {
    return h('div', { class: 'row', style: 'margin-bottom:8px' }, h('input', { class: 'grow', value: s.name, placeholder: '과목 (예: 초등)', 'aria-label': '과목 이름', oninput: e => { s.name = e.target.value; } }), h('input', { type: 'number', inputmode: 'numeric', min: '1', value: s.total ? String(s.total) : '', placeholder: '전체 과', style: 'width:100px', 'aria-label': '전체 과 수', oninput: e => { s.total = parseInt(e.target.value) || null; } }), h('button', { class: 'btn sm', 'aria-label': '과목 빼기', onclick: rm }, '✕'));
  }
}

/* ---------- 취침: 잘게요 / 일어났어요 / 시각 수정 시트 / 잘게요 마감 요약 ---------- */
const nightLabel = D => { const d = parseYmd(D); return (d.getMonth() + 1) + '/' + d.getDate() + '(' + DOW[d.getDay()] + ') 밤'; };
const clockNext = m => fmtClock(m) + (m >= 1440 ? ' (다음날)' : '');
function sleepNow(act) {
  if (!act) return;
  if (act.kind === 'bed') {
    const ex = sleepOf(act.D) || { id: 'sleep:' + act.D, type: 'sleep', date: act.D };
    ex.bed = act.rel; ex.wake = null; delete ex.deleted; DB.put(ex); Sync.kick();
    closingSummary(act.D, act.rel);
  } else {
    const s = act.s; s.wake = act.rel; DB.put(s); Sync.kick();
    toast('☀️ ' + fmtClock(act.rel) + ' 기상 · ' + fmtDur(act.rel - s.bed) + ' 잤어요');
  }
}
/* 잘게요 → 그 날 빈 칸·운동 점수 마감 요약, 지금 채울지 */
function closingSummary(D, bed) {
  const empty = emptyHours(D), sr = routines().find(r => r.kind === 'score'), sc = sr ? scoreStat(sr, D) : null;
  const msg = '오늘 빈 칸 ' + empty.length + '개' + (sc ? ' · ' + (sr.name || '운동') + ' ' + fmtNum(sc.points) + '/' + sc.target + '점' : '') + (empty.length ? ' — 지금 채울까요?' : ' — 다 채웠어요 👏');
  const choices = empty.length ? [{ label: '지금 채우기 (' + pad(empty[0]) + '시 칸부터)', acc: true }, { label: '괜찮아요, 잘게요' }] : [{ label: '잘 자요 🌙', acc: true }];
  askChoice(msg, choices, { title: '🌙 ' + fmtClock(bed) + ' 취침 기록' }).then(i => {
    if (empty.length && i === 0) { S.date = D; S.scrollTo = { min: empty[0] * 60 }; if (view !== 'today') location.hash = '#today'; else render(); openEntry({ kind: 'entry', date: D, hour: empty[0] }); }
    else toast('🌙 잘 자요');
  });
}
/* 그 밤(D)의 잔 시각·일어난 시각 입력 (10분 단위, 큰 −/+) */
function openSleepSheet(D) {
  const ex = sleepOf(D), pf = prefSleep();
  const bed0 = ex && ex.bed != null ? ex.bed : pf.bed, wake0 = ex && ex.wake != null ? ex.wake : 1440 + pf.wake;
  const bIn = timeStep(bed0, '잔 시각', { step: 10, min: 12 * 60, max: 1440 + 8 * 60, fmt: clockNext });
  const wIn = timeStep(Math.max(wake0, bed0 + 30), '일어난 시각', { step: 10, min: bed0 + 10, max: bed0 + 18 * 60, fmt: clockNext });
  const dur = h('div', { class: 'muted', style: 'text-align:center;margin:4px 0 10px;font-weight:600' });
  const upd = () => { const b = +bIn.value; wIn.min = b + 10; wIn.max = b + 18 * 60; wIn.set(+wIn.value); dur.textContent = '🌙 ' + fmtDur(+wIn.value - b) + ' 잠'; };
  bIn.onchange = upd; wIn.onchange = upd;
  openSheet('🌙 취침 · ' + nightLabel(D), api => {
    api.body.append(h('div', { class: 'f' }, h('span', null, '잔 시각'), bIn.el), h('div', { class: 'f' }, h('span', null, '일어난 시각'), wIn.el), dur,
      h('div', { class: 'muted small' }, '10분 단위 · ' + (ex ? '기록을 고쳐요' : '기록이 없어서 기본 취침 시간으로 채워 뒀어요')));
    upd();
    if (ex) api.foot.append(h('button', { class: 'btn danger', onclick: async () => { if (await askConfirm('이 밤 취침 기록을 지울까요?', { ok: '지우기', danger: true })) { DB.del(ex.id); api.destroy(); toast('지웠어요'); } } }, '삭제'));
    api.foot.append(h('button', { class: 'btn acc', onclick: () => {
      const it = sleepOf(D) || { id: 'sleep:' + D, type: 'sleep', date: D };
      it.bed = +bIn.value; it.wake = +wIn.value; delete it.deleted; DB.put(it); Sync.kick(); api.destroy();
      toast('🌙 ' + fmtClock(it.bed) + '~' + fmtClock(it.wake) + ' · ' + fmtDur(it.wake - it.bed) + ' 저장했어요');
    } }, '저장'));
  });
}
