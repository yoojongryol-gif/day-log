/* Firebase 동기화 (마이플래너와 같은 프로젝트·이메일 로그인). 데이터 경로: daylog/{uid}/items/{id}
   - 로컬이 원본. 서버가 막혀 있거나 인터넷이 없어도 앱은 그대로 동작하고, 실패는 상태 표시로 보여줌.
   - Firestore 는 영속(IndexedDB) 캐시를 끄고 메모리 캐시만 사용 (iOS Safari 에서 'terminated' 오류 사례). 필요 시 롱폴링. */
const Sync = (() => {
  const CFG = {
    apiKey: 'AIzaSyA0SBhPmEha0SV5RqR-73HoGLXJgkt-QN4', authDomain: 'my-planner-tongshin2.firebaseapp.com',
    projectId: 'my-planner-tongshin2', storageBucket: 'my-planner-tongshin2.firebasestorage.app',
    messagingSenderId: '1094106178290', appId: '1:1094106178290:web:368afab633e695dc86a66b'
  }; // 웹 설정값은 공개용(비밀 아님). 보안은 Firestore 규칙(본인 uid만)으로 처리
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const st = { status: 'off', err: null, user: null, last: 0, pending: 0 };
  let M = null, app = null, auth = null, db = null, unsub = null, loading = null, pushing = false, pushT = 0, retryT = 0;
  const fns = new Set();
  const note = () => fns.forEach(f => { try { f(); } catch (e) { } });
  const ls = { get: k => { try { return localStorage.getItem('dl.' + k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem('dl.' + k, v); } catch (e) { } }, del: k => { try { localStorage.removeItem('dl.' + k); } catch (e) { } } };
  const scrub = s => String(s || '').replace(/AIza[0-9A-Za-z_-]+/g, '***').slice(0, 160);

  function errText(e) {
    const c = (e && e.code) || '';
    if (/permission-denied/.test(c)) return '서버 보안규칙이 아직 daylog 경로를 허용하지 않아요. 기록은 이 기기에 정상 저장되고, 규칙이 추가되면 자동으로 올라가요.';
    if (/network|unavailable|timeout|deadline/.test(c)) return '서버에 닿지 못했어요(인터넷 확인). 기록은 이 기기에 안전하게 있어요.';
    if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return '이메일 또는 비밀번호가 맞지 않아요.';
    if (/invalid-email/.test(c)) return '이메일 주소 형식을 확인해 주세요.';
    if (/too-many-requests/.test(c)) return '시도가 너무 많아 잠시 막혔어요. 잠시 후 다시 해 주세요.';
    return scrub((e && (e.message || e.code)) || e) || '알 수 없는 오류';
  }
  function setErr(e, where) { st.err = { where, code: (e && e.code) || '', text: errText(e), at: Date.now() }; st.status = 'error'; note(); }
  const timeout = (p, ms, what) => { let t; return Promise.race([p, new Promise((_, rj) => { t = setTimeout(() => { const e = new Error(what + ' 응답 없음'); e.code = 'timeout'; rj(e); }, ms); })]).finally(() => clearTimeout(t)); };
  const docId = id => id.replace(/\//g, '_');

  async function load() {
    if (M) return M;
    if (loading) return loading;
    loading = (async () => {
      st.status = 'loading'; note();
      const [A, U, F] = await timeout(Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]), 15000, 'Firebase 불러오기');
      M = Object.assign({}, A, U, F);
      app = M.initializeApp(CFG, 'daylog');
      auth = M.initializeAuth(app, { persistence: [M.indexedDBLocalPersistence, M.browserLocalPersistence] });
      makeDb();
      M.onAuthStateChanged(auth, onAuth);
      return M;
    })();
    loading.catch(e => { loading = null; M = null; setErr(e, 'load'); });
    return loading;
  }
  function makeDb() {
    const o = { ignoreUndefinedProperties: true, localCache: M.memoryLocalCache() };
    if (ls.get('lp') === '1') o.experimentalForceLongPolling = true; else o.experimentalAutoDetectLongPolling = true;
    db = M.initializeFirestore(app, o);
  }

  async function onAuth(u) {
    if (unsub) { try { unsub(); } catch (e) { } unsub = null; }
    st.user = u ? { uid: u.uid, email: u.email } : null;
    if (!u) { st.status = 'signedout'; note(); return; }
    ls.set('on', '1');
    st.status = 'syncing'; st.err = null; note();
    const col = M.collection(db, 'daylog', u.uid, 'items');
    try {
      unsub = M.onSnapshot(col, snap => {
        let n = 0;
        snap.docChanges().forEach(ch => { if (ch.type !== 'removed') { if (applyRemote(ch.doc.data())) n++; } });
        if (st.status !== 'error') { st.status = 'ok'; st.last = Date.now(); }
        note(); schedulePush(300);
      }, e => { setErr(e, 'listen'); retryLater(); });
    } catch (e) { setErr(e, 'listen'); }
    schedulePush(300);
  }

  function applyRemote(d) {
    let it; try { it = JSON.parse(d.payload); } catch (e) { return false; }
    if (!it || !it.id) return false;
    if (it.type === 'photo') {
      DB.getPhoto(it.id).then(loc => { if (!loc || (loc.updatedAt || 0) < it.updatedAt) { it.dirty = 0; DB.putPhotoRaw(it); } });
      return true;
    }
    const loc = DB.get(it.id);
    if (loc && (loc.updatedAt || 0) >= it.updatedAt) return false; // 내 쪽이 더 최신(또는 같음)
    DB.applyRemote(it); return true;
  }

  function schedulePush(ms) { clearTimeout(pushT); pushT = setTimeout(push, ms == null ? 1200 : ms); }
  function retryLater() { clearTimeout(retryT); retryT = setTimeout(() => { if (st.user) { st.err = null; push(true); } }, 60000); }

  async function push() {
    if (pushing || !st.user || !db) return;
    if (!navigator.onLine) { st.pending = DB.dirtyItems().length; note(); return; }
    pushing = true;
    try {
      const col = M.collection(db, 'daylog', st.user.uid, 'items');
      const list = DB.dirtyItems();
      const photos = await DB.dirtyPhotos();
      st.pending = list.length + photos.length; note();
      for (const it of list) {
        const c = { ...it }; delete c.dirty;
        await timeout(M.setDoc(M.doc(col, docId(it.id)), { id: it.id, type: it.type, updatedAt: it.updatedAt, deleted: !!it.deleted, payload: JSON.stringify(c) }), 15000, '저장');
        DB.markClean(it.id, it.updatedAt); st.pending--;
      }
      for (const it of photos) {
        const c = { ...it }; delete c.dirty;
        const payload = JSON.stringify(c);
        if (payload.length > 950000) { st.pending--; await DB.markPhotoClean(it.id, it.updatedAt); continue; } // 문서 1MB 한도
        await timeout(M.setDoc(M.doc(col, docId(it.id)), { id: it.id, type: 'photo', updatedAt: it.updatedAt, deleted: !!it.deleted, payload }), 20000, '사진 저장');
        await DB.markPhotoClean(it.id, it.updatedAt); st.pending--;
      }
      st.pending = 0;
      if (st.status !== 'error' || st.err && st.err.where === 'push') { st.status = 'ok'; st.err = null; }
      st.last = Date.now(); note();
    } catch (e) {
      setErr(e, 'push'); st.pending = DB.dirtyItems().length; note(); retryLater();
    }
    pushing = false;
  }

  return {
    st, ls,
    onChange(f) { fns.add(f); return () => fns.delete(f); },
    async init() { if (ls.get('on') === '1' && navigator.onLine) { try { await load(); } catch (e) { } } else if (ls.get('on') === '1') { st.status = 'offline'; note(); } },
    async signIn(email, pw, create) {
      await load();
      try {
        if (create) await M.createUserWithEmailAndPassword(auth, email, pw); else await M.signInWithEmailAndPassword(auth, email, pw);
        st.err = null;
      } catch (e) { st.err = { where: 'login', code: e.code || '', text: errText(e), at: Date.now() }; st.status = st.user ? st.status : 'signedout'; note(); throw e; }
    },
    async signOut() { if (unsub) { unsub(); unsub = null; } try { await M.signOut(auth); } catch (e) { } ls.del('on'); st.user = null; st.status = 'off'; st.err = null; note(); },
    now() { schedulePush(0); },
    kick() { schedulePush(); },
    setLongPoll(on) { ls.set('lp', on ? '1' : '0'); },
    longPoll() { return ls.get('lp') === '1'; },
  };
})();
window.addEventListener('online', () => Sync.now());
