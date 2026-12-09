/* 로컬 저장소 (IndexedDB). 모든 기록은 item {id,type,updatedAt,deleted?,dirty?} 형태.
   - items: 메모리에 전부 올려 두고 쓰는 일반 기록 / photos: 사진(용량이 커서 필요할 때만 읽음)
   - dirty=1 이면 아직 서버(동기화)에 못 올린 것 */
const DB = (() => {
  const cache = new Map();
  const photoMem = new Map();
  let idb = null, memOnly = false, openErr = null;
  const listeners = new Set();
  let emitT = 0;

  const P = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

  async function open() {
    try {
      idb = await new Promise((res, rej) => {
        const r = indexedDB.open('daylog', 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          d.createObjectStore('items', { keyPath: 'id' });
          d.createObjectStore('photos', { keyPath: 'id' });
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error('blocked'));
      });
      const all = await P(idb.transaction('items').objectStore('items').getAll());
      all.forEach(x => cache.set(x.id, x));
    } catch (e) {
      memOnly = true; openErr = String(e && e.message || e);
    }
  }

  function w(store, obj) {
    if (memOnly || !idb) return Promise.resolve();
    return P(idb.transaction(store, 'readwrite').objectStore(store).put(obj)).catch(e => { api.lastWriteErr = String(e && e.message || e); window.dispatchEvent(new Event('db-write-error')); });
  }
  function emit() { clearTimeout(emitT); emitT = setTimeout(() => listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }), 0); }

  const api = {
    cache, lastWriteErr: null,
    open,
    get mem() { return memOnly; },
    get openErr() { return openErr; },
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    get(id) { return cache.get(id) || null; },
    /* 삭제 안 된 기록 목록 */
    list(type) { const o = []; for (const x of cache.values()) if (x.type === type && !x.deleted) o.push(x); return o; },
    /* 저장. silent=서버 동기화 대상 아님(기본 틀에서 자동 생성된 칸 등), noEmit=화면 갱신 알림 생략 */
    put(it, { silent = false, noEmit = false } = {}) {
      const prev = cache.get(it.id);
      it.updatedAt = Math.max(Date.now(), (prev && prev.updatedAt || 0) + 1);
      if (!silent) it.dirty = 1;
      cache.set(it.id, it);
      w('items', it);
      if (!noEmit) emit();
      return it;
    },
    /* 지우기 = 표식(tombstone)만 남김 → 다른 기기에도 전달됨 */
    del(id, extra) {
      const it = cache.get(id); if (!it) return;
      Object.assign(it, extra || {}, { deleted: true });
      return api.put(it);
    },
    /* 기기에서만 조용히 제거 (아직 서버에 간 적 없는 자동 생성 칸용) */
    dropLocal(id) {
      cache.delete(id);
      if (!memOnly && idb) idb.transaction('items', 'readwrite').objectStore('items').delete(id);
    },
    /* 서버에서 받은 값 적용 */
    applyRemote(it) {
      if (it.type === 'photo') return api.putPhotoRaw(it);
      it.dirty = 0; delete it.dirty;
      cache.set(it.id, it); w('items', it); emit();
    },
    markClean(id, updatedAt) {
      const it = cache.get(id);
      if (it && it.updatedAt === updatedAt) { delete it.dirty; w('items', it); }
    },
    dirtyItems() { const o = []; for (const x of cache.values()) if (x.dirty) o.push(x); return o; },
    /* 사진 */
    async getPhoto(id) {
      if (memOnly || !idb) return photoMem.get(id) || null;
      return (await P(idb.transaction('photos').objectStore('photos').get(id))) || null;
    },
    async putPhoto(it) { it.updatedAt = Date.now(); it.dirty = 1; return api.putPhotoRaw(it, true); },
    async putPhotoRaw(it, keepDirty) {
      if (!keepDirty) delete it.dirty;
      if (memOnly || !idb) { photoMem.set(it.id, it); emit(); return; }
      await w('photos', it); emit();
    },
    async dirtyPhotos() {
      if (memOnly || !idb) return [...photoMem.values()].filter(x => x.dirty);
      const all = await P(idb.transaction('photos').objectStore('photos').getAll());
      return all.filter(x => x.dirty);
    },
    async markPhotoClean(id, updatedAt) {
      const it = await api.getPhoto(id);
      if (it && it.updatedAt === updatedAt) { delete it.dirty; await api.putPhotoRaw(it, true); }
    },
    async deletePhoto(id) { const it = await api.getPhoto(id); if (it) { it.deleted = true; it.data = null; await api.putPhoto(it); } },
    exportAll() { return [...cache.values()].map(x => { const c = { ...x }; delete c.dirty; return c; }); },
  };
  return api;
})();
