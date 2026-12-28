// ───────── 팀 대 팀 게임: 규칙 (서버가 승부를 정하고, 화면은 같은 박자 · 길이를 그릴 때 쓴다) ─────────
// 줄다리기 tug · 이어달리기 relay · 박 터트리기 bak. 두 팀이 한 화면에서 함께 겨룬다.
// 힘은 언제나 "한 사람 평균"으로 셈한다: 인원이 달라도, 도중에 누가 끊겨도 공평하게.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TeamPlay = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LIST = { tug: { cap: 40 }, relay: { cap: 55 }, bak: { cap: 45 } };

  // ── 줄다리기: 박자마다 한 번씩 당긴다. 박자는 갈수록 빨라진다 ──
  const BEATS = []; for (let t = 1.8, p = 1.05; t < LIST.tug.cap - 0.6; t += p, p = Math.max(0.66, p * 0.985)) BEATS.push(t);
  const GRACE = 0.5, PULL = 14;   // 다 누르면 바로, 아니면 GRACE초 기다렸다가 셈한다
  const judge = dt => { dt = Math.abs(dt); return dt <= 0.05 ? 100 : dt <= 0.1 ? 80 : dt <= 0.16 ? 50 : 10; };   // 박자와 어긋난 초 → 당기는 힘
  // ── 이어달리기: 한 구간 50m. 연타로 달리고, 다음 주자는 바통을 받는 순간에 누른다 ──
  const LEG = 50, BASE = 2.6, KICK = 1.05, FADE = 1.05, VMAX = 11, ZONE = 14;
  const legs = big => big <= 3 ? Math.max(4, big * 2) : big;
  const baton = d => d < 1.6 ? 100 : d < 3.6 ? 70 : d < 7 ? 40 : 15;   // 앞 주자가 남긴 거리(m) → 바통 점수
  // ── 박 터트리기: 한 사람이 HP 만큼 맞히면 박이 열린다 ──
  const HP = 36, THROW = 0.36;

  function create(g, teams) {
    const s = { g, teams: teams.map(l => l.slice()), m: new Map(), win: null, t: 0 };
    teams.forEach((l, k) => l.forEach(id => s.m.set(id, { k, sum: 0, n: 0, tok: 3, at: 0 })));
    if (g === 'tug') Object.assign(s, { n: 0, p: 0, q: new Map() });
    if (g === 'relay') { s.legs = legs(Math.max(1, ...teams.map(l => l.length))); s.r = teams.map(() => ({ p: 0, v: 0, leg: 0, id: 0, b: 0, bn: 0 })); s.ev = []; }
    if (g === 'bak') { s.d = [0, 0]; s.ev = []; }
    return s;
  }
  // 너무 잦은 누름 막기: rate 개/초, 모아 둘 수 있는 건 max 개
  function spend(u, t, rate, max) { u.tok = Math.min(max, u.tok + (t - u.at) * rate); u.at = t; if (u.tok < 1) return false; u.tok -= 1; return true; }
  const here = (s, k, on) => s.teams[k].filter(on);
  const nextId = (s, k, leg, on) => { const l = s.teams[k], n = l.length; for (let i = 0; i < n; i++) { const id = l[(leg + i) % n]; if (on(id)) return id; } return 0; };

  function input(s, id, m, t) {
    const u = s.m.get(id); if (!u || s.win !== null || t < 0) return;
    if (s.g === 'tug') {
      const n = m.n | 0, q = Math.max(0, Math.min(100, m.q | 0));
      if (n < s.n || n >= BEATS.length || BEATS[n] > t + 0.6) return;   // 지난 박자 · 아직 멀리 있는 박자
      const b = s.q.get(n) || new Map(); if (!b.has(id)) { b.set(id, q); s.q.set(n, b); }
    } else if (s.g === 'relay') {
      const r = s.r[u.k];
      if (m.b != null) { if (r.nx === id && r.bn !== r.leg + 1 && r.p > (r.leg + 1) * LEG - ZONE - 4) { r.bn = r.leg + 1; r.b = Math.max(0, Math.min(100, m.b | 0)); s.ev.push([u.k, r.b]); } }
      else if (r.id === id && spend(u, t, 11, 4)) r.v = Math.min(VMAX, r.v + KICK);
    } else if (s.g === 'bak') {
      const q = Math.max(0, Math.min(2, m.q | 0)); if (!spend(u, t, 1 / THROW, 3)) return;
      u.sum += q; s.ev.push([id, q]); u.hit = (u.hit || 0) + q;
    }
  }
  // t: 시작하고 지난 초. on(id): 지금 이어져 있는 사람인지. 알릴 것이 있으면 돌려준다
  function step(s, t, on) {
    const dt = Math.max(0, Math.min(0.5, t - s.t)); s.t = t; if (t < 0 || s.win !== null) return null;
    if (s.g === 'tug') {
      const n = s.n; if (n >= BEATS.length || t < BEATS[n]) return null;
      const b = s.q.get(n) || new Map(), al = [here(s, 0, on), here(s, 1, on)];
      if (t < BEATS[n] + GRACE && ![...al[0], ...al[1]].every(id => b.has(id))) return null;
      const f = [0, 0], c = [0, 0];
      al.forEach((l, k) => { if (!l.length) return; f[k] = l.reduce((a, id) => a + (b.get(id) || 0), 0) / l.length / 100; if (l.length > 1 && l.every(id => (b.get(id) || 0) >= 80)) c[k] = 1; });   // 모두 박자가 맞으면 "영차!" (보여 주기만: 힘을 더하면 인원이 적은 팀이 유리해진다)
      for (const [id, u] of s.m) { u.sum += b.get(id) || 0; u.n++; }
      s.p = Math.max(-100, Math.min(100, s.p + (f[1] - f[0]) * PULL * (0.8 + n / 40))); s.q.delete(n); s.n++;
      if (Math.abs(s.p) >= 100) s.win = s.p < 0 ? 0 : 1;
      return { t: 'tp', g: 'tug', n, p: Math.round(s.p * 10) / 10, f: f.map(x => Math.round(x * 100)), c, q: [...b] };
    }
    if (s.g === 'relay') {
      s.r.forEach((r, k) => {
        if (!r.id || !on(r.id)) r.id = nextId(s, k, r.leg, on);
        if (!r.id) return;
        const nx = r.leg + 1 < s.legs ? nextId(s, k, s.teams[k].indexOf(r.id) + 1, on) : 0; if (nx !== r.nx) r.nx = nx;
        const u = s.m.get(r.id), sp = BASE + r.v; r.p += sp * dt; r.v -= r.v * FADE * dt; u.sum += sp * dt; u.n += dt;
        if (r.p >= (r.leg + 1) * LEG && r.leg + 1 < s.legs) { const self = r.nx === r.id; r.leg++; if (!self) r.v = 1 + (r.bn === r.leg ? r.b : 0) / 100 * 6; r.id = r.nx || r.id; r.nx = r.leg + 1 < s.legs ? nextId(s, k, s.teams[k].indexOf(r.id) + 1, on) : 0; }
      });
      const L = s.legs * LEG, a = s.r[0].p - L, b = s.r[1].p - L; if (a >= 0 || b >= 0) s.win = a > b ? 0 : b > a ? 1 : -1;
      const ev = s.ev; s.ev = [];
      return { t: 'tp', g: 'relay', p: s.r.map(r => Math.round(Math.min(L, r.p) * 100) / 100), v: s.r.map(r => Math.round((r.id ? BASE + r.v : 0) * 10) / 10), r: s.r.map(r => r.id), nx: s.r.map(r => r.nx || 0), b: ev.length ? ev : undefined };
    }
    if (!s.ev.length) return null;
    const ev = s.ev; s.ev = [];
    for (const [id, q] of ev) { const k = s.m.get(id).k; s.d[k] += q / Math.max(1, here(s, k, on).length); }
    if (s.d[0] >= HP || s.d[1] >= HP) s.win = s.d[0] === s.d[1] ? -1 : s.d[0] > s.d[1] ? 0 : 1;
    return { t: 'tp', g: 'bak', d: s.d.map(x => Math.min(100, Math.round(x / HP * 1000) / 10)), e: ev };
  }
  // 시간이 다 되면 앞선 팀이 이긴다
  function finish(s) {
    if (s.win !== null) return s.win;
    const [a, b] = s.g === 'tug' ? [-s.p, s.p] : s.g === 'relay' ? s.r.map(r => r.p) : s.d;
    return s.win = Math.abs(a - b) < 0.5 ? -1 : a > b ? 0 : 1;
  }
  // 한 사람의 활약: 줄다리기 = 박자 정확도 · 이어달리기 = 평균 빠르기(km/h) · 박 터트리기 = 맞힌 점수
  function score(s, id) { const u = s.m.get(id); if (!u) return 0; return Math.round(s.g === 'bak' ? u.sum : u.n ? (s.g === 'relay' ? u.sum / u.n * 3.6 : u.sum / u.n) : 0); }
  function sub(s, k) {
    if (s.g === 'tug') { const v = Math.round(k ? s.p : -s.p); return v >= 100 ? '줄을 끝까지 끌어왔어요!' : v > 0 ? '줄을 ' + v + '% 끌어왔어요' : v < 0 ? '줄을 ' + -v + '% 빼앗겼어요' : '줄이 한가운데예요'; }
    if (s.g === 'relay') { const L = s.legs * LEG, r = s.r[k]; return r.p >= L ? L + 'm를 완주했어요!' : L + 'm 중 ' + Math.floor(r.p) + 'm를 달렸어요'; }
    return s.d[k] >= HP ? '박을 터트렸어요!' : '박에 금이 ' + Math.floor(s.d[k] / HP * 100) + '% 갔어요';
  }
  return { LIST, IDS: Object.keys(LIST), BEATS, judge, LEG, ZONE, baton, legs, HP, THROW, create, input, step, finish, score, sub };
});
