'use strict';
// ───────── 커스텀 캐릭터 (크루 캐릭터 · 내가 올린 그림 · 불러온 크루 파일) ─────────
// 저장된 선택 sk: '' 기본 동물 · 'c:<크루>:<번호>' 기본 크루 · 'u:<번호>' 이 기기에 저장된 그림
// 그리기 번호: 1000~ 기본 크루 · 1999 내 그림 · 2000+방 번호 친구가 올린 그림 (core.js SKINS)
// 내 그림은 이 기기(IndexedDB)에만 있고, 친구 전용 방에서만 작은 그림(16KB 이하)을 나눈다
const Skin = (() => {
  const MINE = 1999, REMOTE = 2000;
  const crewId = new Map();   // 'c:ugd:1' → 그리기 번호
  let n = 0;
  const baseOf = key => { let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % NC; };
  for (const c of (typeof CREWS !== 'undefined' ? CREWS : [])) c.chars.forEach((ch, i) => {
    const key = 'c:' + c.id + ':' + (i + 1), id = 1000 + n++;
    ch.key = key; ch.id = id;
    crewId.set(key, id);
    ch.src = (typeof CREW_DATA !== 'undefined' && CREW_DATA[ch.f]) || 'crew/' + ch.f;   // CREW_DATA: 파일 하나짜리 HTML(build.js)에만 있다
    skinSet(id, ch.src, { name: ch.n, body: ch.body, col: ch.col, base: baseOf(key) });
  });

  // ── 이 기기에 저장 (IndexedDB, 안 되면 이번에만 메모리에) ──
  let db = null, mem = false;
  const local = new Map();      // id → { id, name, d, share, body, col, grp, at }
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const ready = (async () => {
    try {
      if (typeof indexedDB === 'undefined') throw new Error('no idb');
      const o = indexedDB.open('pyong_skins', 1);
      o.onupgradeneeded = () => { if (!o.result.objectStoreNames.contains('skins')) o.result.createObjectStore('skins', { keyPath: 'id' }); };
      db = await req(o);
      const all = await req(db.transaction('skins').objectStore('skins').getAll());
      for (const r of all) if (r && /^[a-z0-9]{1,16}$/.test(r.id) && typeof r.d === 'string') local.set(r.id, r);
    } catch (e) { mem = true; }
  })();
  async function put(rec) {
    local.set(rec.id, rec);
    if (db) try { await req(db.transaction('skins', 'readwrite').objectStore('skins').put(rec)); } catch (e) { mem = true; }
  }
  async function del(id) {
    local.delete(id);
    if (db) try { await req(db.transaction('skins', 'readwrite').objectStore('skins').delete(id)); } catch (e) { }
  }
  const newId = () => { let s = ''; for (let i = 0; i < 10; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]; return local.has(s) ? newId() : s; };

  // 내가 고른 그림을 1999 번으로 올려 둔다
  let mineKey = '';
  function useMine(sk, base) {
    const r = sk && sk[0] === 'u' ? local.get(sk.slice(2)) : null;
    if (!r) { if (mineKey) { skinDel(MINE); mineKey = ''; } return; }
    if (mineKey !== sk + '|' + r.at) { skinDel(MINE); mineKey = sk + '|' + r.at; }
    skinSet(MINE, r.d, { name: r.name, body: r.body, col: r.col, base });
  }
  // 친구 전용 방: 다른 사람이 올린 그림
  const remote = new Set();
  function setRemote(pid, d, base) {
    if (!d) { skinDel(REMOTE + pid); remote.delete(pid); return; }
    skinSet(REMOTE + pid, d, { name: '', base }); remote.add(pid);
  }
  function clearRemote() { for (const pid of remote) skinDel(REMOTE + pid); remote.clear(); }
  // 그리기 번호: who = 'me' 이거나 방에서의 번호(다른 사람)
  function drawId(ci, sk, who) {
    if (sk && sk[0] === 'c') { const id = crewId.get(sk); if (id != null) return id; }
    if (sk && sk[0] === 'u') {
      if (who === 'me') { if (SKINS.has(MINE)) return MINE; }
      else if (remote.has(who)) return REMOTE + who;
    }
    return ci;
  }
  // 저장된 sk 가 지금도 쓸 수 있는지 (크루 번호가 없어졌거나 그림이 지워졌으면 '')
  function valid(sk) {
    if (typeof sk !== 'string' || !sk) return '';
    if (sk[0] === 'c') return crewId.has(sk) ? sk : '';
    if (sk[0] === 'u') return /^u:[a-z0-9]{1,16}$/.test(sk) && local.has(sk.slice(2)) ? sk : '';
    return '';
  }
  // 그림 한 장 → 저장할 기록 (보기용 224px · 나눔용 128px 16KB 이하)
  function makeRec(canvas, name, grp) {
    const c = SkinKit.colors(canvas);
    return {
      id: newId(), name: String(name || '내 캐릭터').slice(0, 10), grp: grp || '', at: Date.now(),
      d: SkinKit.encode(SkinKit.fit(canvas, 224, 300), 90000, 0.9),
      share: SkinKit.encode(SkinKit.fit(canvas, 128, 170), 15500, 0.85),
      body: c.body, col: c.col,
    };
  }
  // 크루 파일(.json) 불러오기 → 불러온 수
  async function importCrew(o) {
    if (!o || o.type !== 'pyong-crew' || !Array.isArray(o.chars) || !o.chars.length) throw new Error('크루 파일이 아니에요');
    const grp = String(o.name || '불러온 크루').slice(0, 12) || '불러온 크루', list = o.chars.slice(0, 60);
    let k = 0;
    for (const ch of list) {
      if (!ch || typeof ch.d !== 'string' || ch.d.length > 200000 || !/^data:image\/(webp|png|jpeg);base64,/.test(ch.d)) continue;
      try {
        const im = await SkinKit.load(ch.d), c = SkinKit.trim(SkinKit.toCanvas(im, 512), 2);
        if (!c) continue;
        const r = makeRec(c, ch.n || ('캐릭터' + (k + 1)), grp);
        r.grp = grp; await put(r); k++;
      } catch (e) { }
    }
    return k;
  }
  return {
    MINE, crews: () => (typeof CREWS !== 'undefined' ? CREWS : []), ready, local, put, del, makeRec, importCrew,
    useMine, setRemote, clearRemote, drawId, valid, crewId: k => crewId.get(k), saved: () => !mem,
    srcOf: k => { const id = crewId.get(k), e = id != null && SKINS.get(id); return e ? e.src : ''; },
    groups() { const g = new Map(); for (const r of [...local.values()].sort((a, b) => a.at - b.at)) { const k = r.grp || ''; if (!g.has(k)) g.set(k, []); g.get(k).push(r); } return g; },
  };
})();
