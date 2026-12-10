/* 웹 푸시 구독 (이 기기 알림 켜기/끄기). 구독 정보는 일반 기록(type 'pushsub')으로 저장돼 동기화되고, 서버가 그걸 읽어 정각에 알림을 보냄.
   VAPID 공개키는 공개용(비밀 아님). */
const Push = (() => {
  const VAPID_PUBLIC = 'BCUDTRMMEO6FCF0C5GmooNi0pp-xc3HCHBOUpMui1vGDPlc4hFxss-DR9uX34WMlDflLw0LKN7oPhO3vqXE06F0';
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  const devId = () => { let d = null; try { d = localStorage.getItem('dl.devId'); } catch (e) { } if (!d) { d = uid(); try { localStorage.setItem('dl.devId', d); } catch (e) { } } return d; };
  const itemId = () => 'push:' + devId();
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const uaShort = () => { const u = navigator.userAgent; const os = /iPhone|iPad/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '기기'; const br = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '브라우저'; return os + ' ' + br; };
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  /* 현재 상태: unsupported | needinstall | denied | loggedout | off | on */
  async function state() {
    if (!supported()) return isIOS() && !standalone() ? 'needinstall' : 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    const it = DB.get(itemId());
    let sub = null;
    try { const reg = await navigator.serviceWorker.getRegistration(); sub = reg && await reg.pushManager.getSubscription(); } catch (e) { }
    if (it && it.on && !it.deleted && sub && Notification.permission === 'granted') return 'on';
    return Sync.st.user ? 'off' : 'loggedout';
  }
  async function enable() {
    if (!Sync.st.user) throw new Error('동기화 로그인 후 켤 수 있어요');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error(perm === 'denied' ? '알림이 차단됐어요. 브라우저·기기 설정에서 허용해 주세요' : '알림 허용이 필요해요');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLIC) });
    const prev = DB.get(itemId());
    DB.put({ ...(prev || {}), id: itemId(), type: 'pushsub', sub: sub.toJSON(), ua: uaShort(), on: true, deleted: false });
    Sync.kick();
    return sub;
  }
  async function disable() {
    try { const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { }
    const prev = DB.get(itemId());
    if (prev) { DB.put({ ...prev, on: false }); Sync.kick(); }
  }
  return { state, enable, disable, itemId, VAPID_PUBLIC };
})();
