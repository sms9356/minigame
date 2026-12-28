'use strict';
// ───────── 모험 대결: 두 팀이 같은 협동 맵을 동시에 달린다 (먼저 모두 문에 들어간 팀이 한 세트를 가져간다) ─────────
// 팀마다 협동 세계(Coop sim)를 하나씩 같은 박자로 돌린다. 세트제(3판 2선승 …) · 제한 시간 · 퍼즈 · 우리 팀 다시 · 진 팀이 다음 맵 고르기.
// room.rc 가 한 경기의 상태, room.state 는 rpick(맵 고르기) → race(경주) → raceres(세트 결과) → raceend(최종 결과)
const Coop = require('./public/js/coop.js');
const NW = Coop.WORLDS.length, ALL_W = (1 << NW) - 1;
const CD_MS = +process.env.PYONG_RACE_CD || 6500;     // 세트 소개 + 3 · 2 · 1
const LIM = +process.env.PYONG_RACE_LIM || 0;         // 시험용: 제한 시간(초)
const RES_MS = 7500, PICK_MS = 12000, BACK_MS = 3200, HOLD_MAX = 60 * 60000, LEFT_MS = +process.env.PYONG_RACE_LEFT || 90000;
const FROM = []; { let a = 0; for (const w of Coop.WORLDS) { FROM.push(a); a += w.n; } }

module.exports = ({ cast, castRoom, send, stopTimers, note, awayMs, alive }) => {
  const side = (room, k) => room.players.filter(p => p.tm === k);
  const crew = (room, k) => room.players.filter(p => p.tm === k && p.playing);   // 이번 세트를 뛰는 팀원 (잠깐 끊긴 친구도 센다)
  const raw = (ws, s) => { if (ws.readyState === 1) ws.send(s); };
  const watchers = room => [...room.players.filter(p => !p.playing), ...room.specs];   // 관전석 + 이번 세트를 쉬는 친구: 두 팀을 다 본다

  // ── 맵 정하기: 고른 테마 안에서, 세트가 갈수록 어려운 스테이지를 (같은 맵은 다시 나오지 않게) ──
  function deal(room, n) {
    const rc = room.rc, mask = (room.rw | 0) & ALL_W || ALL_W, goal = rc.of > 1 ? Math.min(4, rc.sets.length / (rc.of - 1) * 4) : 2;
    let all = []; for (let s = 0; s < Coop.COUNT; s++) if (mask >> Coop.worldOf(s).w & 1) all.push(s);
    const last = rc.used[rc.used.length - 1], played = s => rc.used.filter(x => x === s).length * 50 + (s === last ? 200 : 0);   // 안 해 본 맵 먼저, 방금 한 맵은 맨 나중
    const lastW = rc.used.length ? Coop.worldOf(rc.used[rc.used.length - 1]).w : -1, out = [];
    while (out.length < n && all.length) {
      const seen = out.map(s => Coop.worldOf(s).w), cost = s => { const w = Coop.worldOf(s); return Math.max(0, Math.abs(w.no - goal) - 0.6) * 2 + (seen.includes(w.w) ? 20 : 0) + (w.w === lastW ? 4 : 0) + played(s) + Math.random() * 1.5; };
      const s = all.map(x => [x, cost(x)]).sort((a, b) => a[1] - b[1])[0][0]; out.push(s); all = all.filter(x => x !== s);
    }
    return out;
  }

  // ── 시작할 수 있는지: 안 되면 까닭을 돌려준다 ──
  function cannot(room) {
    const old = [...room.players, ...room.specs].filter(p => !(p.ws.user && p.ws.user.pv >= 5)), n = [0, 1].map(k => side(room, k).length);
    if (old.length) return '예전 화면을 쓰는 친구가 있어요: ' + old.map(p => p.name).join(', ') + '. 새로고침한 뒤에 시작해 주세요!';
    if (room.ts && n.some(x => x !== room.ts)) return room.ts + ':' + room.ts + '는 양쪽에 ' + room.ts + '명씩 있어야 해요 (지금 ' + n[0] + ':' + n[1] + '). ' + (room.state === 'lobby' ? '인원이 안 맞으면 "자유"를 골라 주세요!' : '대기실로 돌아가 인원을 바꿔 주세요!');
    if (n.some(x => x < 2)) return '모험 대결은 힘을 합쳐야 해서 양쪽에 2명 이상씩 있어야 해요 (지금 ' + n[0] + ':' + n[1] + ').';
    return '';
  }
  function start(room) {
    const of = room.ro || 3;
    room.rc = { of, need: (of + 1) >> 1, lim: LIM || (room.rl || 5) * 60, n: 0, w: [0, 0], size: [0, 1].map(k => side(room, k).length), sets: [], used: [], lastWin: -1, sims: null, st: new Map(), st0: [], next: null };
    for (const p of [...room.players]) { p.total = 0; p.hc = 0; }
    room.lastR = null; note('rc');
    next(room);
  }
  // 다음 세트로: 진 팀이 고르는 방식이면 먼저 고르기
  function next(room) {
    const rc = room.rc; if (!alive(room) || !rc) return;
    stopTimers(room);
    const n = [0, 1].map(k => side(room, k).length);   // 잠깐 끊긴 친구도 센다: 세트를 열어 두고 기다린다 (run)
    if (n[0] < 2 || n[1] < 2) return finish(room, n[0] >= 2 ? 0 : n[1] >= 2 ? 1 : -1, true);   // 혼자서는 깰 수 없는 맵이 많다: 두 명이 안 되는 팀은 기권
    if (room.rm === 'loser' && rc.lastWin >= 0 && rc.next == null) return pick(room);
    const s = rc.next != null ? rc.next : deal(room, 1)[0]; rc.next = null; rc.used.push(s);
    run(room, s);
  }
  function pick(room) {
    const rc = room.rc; room.state = 'rpick';
    rc.cand = deal(room, 3); rc.pk = 1 - rc.lastWin; rc.v = new Map(); rc.pEnd = Date.now() + PICK_MS; rc.fast = false;
    castRoom(room); cast(room, pickMsg(room));
    room.timer = setTimeout(() => picked(room), PICK_MS);
  }
  const pickMsg = room => { const rc = room.rc; return { t: 'rpick', k: rc.pk, c: rc.cand, ms: Math.max(0, rc.pEnd - Date.now()), n: rc.sets.length + 1, of: rc.of, need: rc.need, w: rc.w, v: [...rc.v] }; };
  function picked(room) {
    const rc = room.rc; if (!rc || room.state !== 'rpick') return;
    const cnt = rc.cand.map((_, i) => [...rc.v].filter(([id, j]) => j === i && room.players.some(p => p.id === id && p.tm === rc.pk)).length), top = Math.max(...cnt), best = rc.cand.filter((_, i) => cnt[i] === top);
    rc.next = best[Math.floor(Math.random() * best.length)]; next(room);
  }
  function vote(room, p, i) {
    const rc = room.rc; if (room.state !== 'rpick' || !rc || p.spec || p.tm !== rc.pk || !(i >= 0 && i < rc.cand.length)) return;
    rc.v.set(p.id, i); cast(room, { t: 'rvotes', v: [...rc.v] });
    if (!rc.fast && rc.pEnd - Date.now() > 1800 && side(room, rc.pk).every(q => q.away || rc.v.has(q.id))) { rc.fast = true; clearTimeout(room.timer); room.timer = setTimeout(() => picked(room), 1800); }
  }

  // ── 한 세트 ──
  function run(room, stage) {
    const rc = room.rc, now = Date.now();
    stopTimers(room);
    room.state = 'race'; rc.n = rc.sets.length + 1; rc.stage = stage;
    for (const p of room.players) p.playing = true;
    rc.st0[rc.n] = copySt(rc.st);   // 이 세트를 무르면 활약 기록도 되돌린다
    rc.sims = [0, 1].map(k => Coop.createSim(stage, side(room, k).filter(p => p.playing).sort((a, b) => a.slot - b.slot).map(p => p.id)));
    rc.same = same(rc);   // 두 팀 맵이 똑같으면 상대 팀 그림자를 보여 준다
    rc.goAt = now + CD_MS; rc.last = now; rc.acc = 0; rc.tk = 0; rc.hold = null; rc.votes = [new Set(), new Set()]; rc.far = new Map(); rc.d = [0, 0]; rc.key = ['', '']; rc.keyAt = [0, 0]; rc.first = [0, 0]; rc.live = false;
    castRoom(room); cast(room, setMsg(room)); snap(room, 0, true); snap(room, 1, true);   // 세는 동안에도 내 자리가 보이게
    waitAway(room);
  }
  const copySt = st => new Map([...st].map(([id, s]) => [id, Object.assign({}, s)]));
  // 두 팀 맵이 정말 같은지 (인원이 다르면 발판 높이 · 배 크기가 다른 맵이 있다)
  const sig = (s, n) => { const L = Coop.build(s, n); return JSON.stringify([L.tiles, L.ents.map(e => [e.k, e.x, e.y, e.w])]); };
  const same = rc => rc.sims[0].n === rc.sims[1].n || sig(rc.stage, rc.sims[0].n) === sig(rc.stage, rc.sims[1].n);
  const setMsg = room => { const rc = room.rc; return { t: 'rset', n: rc.n, of: rc.of, need: rc.need, w: rc.w, stage: rc.stage, name: rc.sims[0].L.name, hint: rc.sims[0].L.hint, nn: rc.sims.map(s => s.n), cd: Math.max(0, rc.goAt - Date.now()), tk: rc.tk, lim: rc.lim, sz: rc.size, sets: rc.sets.map(s => s.win) }; };
  const holdMsg = rc => ({ t: 'hold', on: 1, why: rc.hold.why, by: rc.hold.by });

  // 한 사람의 진행도(0~100): 문까지의 길에서 지금까지 가장 멀리 간 곳. 문에 들어가면 100
  // 열쇠를 한 번도 못 챙긴 팀은 열쇠 자리까지만 센다 (잠긴 문 앞으로 그냥 달려가면 이기는 일이 없게)
  function progress(rc) {
    const pr = [];
    rc.sims.forEach((sim, k) => {
      const L = sim.L, door = L.ents.find(e => e.k === 'door'), x0 = L.spawn.x, len = Math.max(1, door.x - x0), key = L.ents.find(e => e.k === 'key');
      if (key && (key.holder || key.used)) sim.hadKey = true;
      const cap = !key || sim.hadKey ? 97 : Math.max(1, Math.min(97, (key.hx - x0) / len * 97));
      for (const p of sim.players) {
        const v = p.in ? 100 : p.dead ? 0 : Math.max(0, Math.min(cap, (p.x - x0) / len * 97)), f = Math.max(rc.far.get(p.id) || 0, v); rc.far.set(p.id, f); pr.push([p.id, Math.round(f), k, p.in ? 1 : p.dead ? 2 : 0]);
      }
    });
    return pr;
  }
  const teamPr = (rc, k) => { const l = rc.sims[k].players; return l.length ? l.reduce((a, p) => a + (p.in ? 100 : rc.far.get(p.id) || 0), 0) / l.length : 0; };
  const deaths = (rc, k) => rc.d[k] + rc.sims[k].deaths;
  function castPr(room) { const rc = room.rc; cast(room, { t: 'rv', tk: rc.tk, p: progress(rc), d: [0, 1].map(k => deaths(rc, k)) }); }

  // 활약 세기 (마지막 시상): 아이쿠 · 문에 가장 먼저 · 열쇠
  function tally(rc, k) {
    const sim = rc.sims[k], of = id => { let s = rc.st.get(id); if (!s) rc.st.set(id, s = { d: 0, first: 0, key: 0 }); return s; };
    for (const ev of sim.ev) {
      const [t, id] = ev.split(':');
      if (t === 'die') of(+id).d++;
      else if (t === 'in' && !rc.first[k]) { rc.first[k] = +id; of(+id).first++; }
      else if (t === 'key') { sim.hadKey = true; const e = sim.L.ents.find(x => x.k === 'key' && x.holder); if (e) of(e.holder).key++; }
    }
  }
  function snap(room, k, force) {
    const rc = room.rc, sim = rc.sims[k], now = Date.now();
    const o = rc.same ? rc.sims[1 - k].players.map(q => [q.id, Math.round(q.x), Math.round(q.y), (q.face > 0 ? 1 : 0) | (q.ground ? 2 : 0) | (q.dead ? 4 : 0) | (q.in ? 8 : 0) | (q.mv ? 32 : 0)]) : undefined;
    const s = Coop.snapshot(sim), key = JSON.stringify([s.p, s.e, s.d, o]);
    if (key === rc.key[k] && !s.ev.length && !force && now - rc.keyAt[k] < 500) return;
    rc.key[k] = key; rc.keyAt[k] = now; s.t = 'cs'; s.k = k;
    const wide = JSON.stringify(s), mine = o ? JSON.stringify(Object.assign(s, { o })) : wide;
    for (const p of room.players) if (p.playing && p.tm === k) raw(p.ws, mine);
    for (const p of watchers(room)) raw(p.ws, wide);
  }
  function tick(room, now) {
    const rc = room.rc; if (!rc || !rc.sims || room.state !== 'race') return;
    if (rc.hold) { rc.last = now; if (now >= rc.hold.until) release(room); return; }
    if (now < rc.goAt) { rc.last = now; return; }
    if (!rc.live) { rc.live = true; snap(room, 0, true); snap(room, 1, true); castPr(room); }
    rc.acc += Math.min(250, now - rc.last); rc.last = now;
    let n = 0;
    while (rc.acc >= 1000 / 60 && n++ < 8) {
      rc.acc -= 1000 / 60; rc.tk++;
      for (const k of [0, 1]) { Coop.step(rc.sims[k]); if (rc.sims[k].ev.length) tally(rc, k); }
      const c = rc.sims.map(s => s.cleared), over = rc.tk >= rc.lim * 60, end = c[0] || c[1] || over;
      if (rc.tk % 12 === 0 || end) castPr(room);
      for (const k of [0, 1]) if (rc.tk % 3 === 0 || end || rc.sims[k].ev.length) snap(room, k, end);
      if (!end) continue;
      if (c[0] !== c[1]) return endSet(room, c[0] ? 0 : 1, 'clear');
      // 같은 순간에 도착하거나 시간이 다 되면: 더 멀리 간 팀 → 아이쿠가 적은 팀 → 비김(다른 맵으로 한 번 더)
      const a = c[0] ? 0 : Math.round(teamPr(rc, 0)) - Math.round(teamPr(rc, 1)), b = deaths(rc, 1) - deaths(rc, 0);
      return endSet(room, a ? (a > 0 ? 0 : 1) : (c[0] || teamPr(rc, 0) > 5) && b ? (b > 0 ? 0 : 1) : -1, c[0] ? 'clear' : 'time');
    }
  }
  function endSet(room, win, why) {
    const rc = room.rc; stopTimers(room);
    if (win >= 0) rc.w[win]++; rc.lastWin = win;
    rc.sets.push({ stage: rc.stage, win, why, ms: Math.round(rc.tk * 1000 / 60), pr: [0, 1].map(k => Math.round(teamPr(rc, k))), d: [0, 1].map(k => deaths(rc, k)) });
    const last = rc.w[0] >= rc.need || rc.w[1] >= rc.need || rc.sets.length >= rc.of + 2;   // 비긴 세트가 이어져도 두 번까지만 더 한다
    room.state = 'raceres';
    room.lastRres = Object.assign({ t: 'rres', n: rc.n, of: rc.of, need: rc.need, w: rc.w.slice(), last, next: RES_MS, lose: room.rm === 'loser' && win >= 0 ? 1 - win : -1, first: rc.first }, rc.sets[rc.sets.length - 1]);
    cast(room, room.lastRres); castRoom(room);
    room.timer = setTimeout(() => last ? finish(room, rc.w[0] === rc.w[1] ? -1 : rc.w[0] > rc.w[1] ? 0 : 1) : next(room), RES_MS);
  }
  function finish(room, win, off) {
    const rc = room.rc; stopTimers(room); room.state = 'raceend'; rc.sims = null; rc.hold = null;
    room.lastR = { t: 'rend', win, off: !!off, w: rc.w, of: rc.of, sets: rc.sets, aw: awards(room) };
    castRoom(room); cast(room, room.lastR);
  }
  // 시상: 한 사람에 하나씩. 모두에게 고르게 가도록 정말 가장 많이 한 사람만
  function awards(room) {
    const rc = room.rc, out = [], has = new Set(), S = p => rc.st.get(p.id) || { d: 0, first: 0, key: 0 };
    const give = (k, f, min) => { const l = room.players.filter(p => rc.st.has(p.id)), mx = Math.max(0, ...l.map(f)); if (mx < min) return; const c = l.filter(p => !has.has(p.id) && f(p) === mx)[0]; if (c) { has.add(c.id); out.push({ k, id: c.id, n: mx }); } };
    give('door', p => S(p).first, 1); give('key', p => S(p).key, 2); give('oops', p => S(p).d, 3);
    return out;
  }

  // ── 우리 팀 다시: 막혔을 때 팀의 절반이 넘게 누르면 우리 팀만 처음부터 (시간은 계속 흐른다) ──
  function redo(room, p) {
    const rc = room.rc, k = p.tm; if (room.state !== 'race' || !rc || !rc.live || rc.hold || !p.playing || rc.sims[k].cleared) return;
    const v = rc.votes[k]; if (v.has(p.id)) v.delete(p.id); else v.add(p.id);
    if (v.size >= redoNeed(room, k)) resetTeam(room, k);
    castVotes(room, k);
  }
  const redoNeed = (room, k) => (crew(room, k).length >> 1) + 1;
  function castVotes(room, k) { // 나간 사람의 표는 지운다. 사람이 줄었다고 남은 표가 저절로 통과되지는 않는다 (누를 때만 센다)
    const v = room.rc.votes[k], ms = crew(room, k); for (const id of [...v]) if (!ms.some(p => p.id === id)) v.delete(id);
    cast(room, { t: 'rrev', k, v: v.size, ids: [...v], need: redoNeed(room, k) });
  }
  function resetTeam(room, k) {
    const rc = room.rc;
    rc.votes[k].clear(); rc.d[k] += rc.sims[k].deaths; for (const p of rc.sims[k].players) rc.far.delete(p.id);
    const ids = rc.sims[k].players.map(p => p.id), inp = new Map(rc.sims[k].players.map(p => [p.id, p.inp]));
    rc.sims[k] = Coop.createSim(rc.stage, ids); for (const q of rc.sims[k].players) q.inp = inp.get(q.id);
    rc.same = same(rc); rc.key[k] = '';
    cast(room, { t: 'rreset', k, n: rc.sims[k].n }); snap(room, k, true);
  }

  // ── 퍼즈: 방장이 누르거나, 달리던 친구의 연결이 끊기면 저절로 (한 사람에 두 번까지) ──
  function hold(room, why, by, ms) { const rc = room.rc, now = Date.now(); if (!rc.hold) rc.rem = Math.max(0, rc.goAt - now); rc.hold = { why, by, until: now + ms }; cast(room, holdMsg(rc)); }
  function release(room) {
    const rc = room.rc; if (!rc || !rc.hold) return; const cd = Math.max(BACK_MS, rc.rem || 0);
    rc.hold = null; rc.goAt = Date.now() + cd; rc.last = Date.now(); rc.acc = 0; cast(room, { t: 'hold', on: 0, cd, tk: rc.tk });
  }
  // on: 멈추기 / 이어가기를 분명히 받는다 (저절로 멈춘 순간과 엇갈려 눌러도 반대로 되지 않게). 기다리는 중에 멈추기를 누르면 방장이 풀 때까지 멈춘다
  function pause(room, p, on) {
    const rc = room.rc; if (room.state !== 'race' || !rc) return;
    if (!on) release(room); else if (!rc.hold || rc.hold.why !== 'host') hold(room, 'host', p.name, HOLD_MAX);
  }
  // 방장: 이 세트를 처음부터 다시 (양 팀 모두, 점수는 그대로). n 을 주면 방금 끝난 n번째 세트의 결과를 무르고 같은 맵을 다시 한다
  function again(room, n) {
    const rc = room.rc, undo = Number.isInteger(n); if (!rc || (undo ? !n || rc.sets.length !== n || room.state === 'raceend' && room.lastR.off : room.state !== 'race')) return '';
    if ([0, 1].some(k => side(room, k).length < 2)) return '양쪽에 2명 이상씩 있어야 다시 할 수 있어요. 친구가 돌아오면 눌러 주세요!';
    let stage = rc.stage;
    if (undo) { const s = rc.sets.pop(); stage = s.stage; if (s.win >= 0) rc.w[s.win]--; rc.lastWin = rc.sets.length ? rc.sets[rc.sets.length - 1].win : -1; rc.next = null; }
    rc.st = copySt(rc.st0[rc.sets.length + 1] || new Map());
    cast(room, { t: 'chat', sys: 1, msg: undo ? '↩ 방장이 ' + n + '세트 결과를 무르고 다시 시작해요' : '🔄 방장이 이번 세트를 처음부터 다시 시작해요' }); run(room, stage);
    return '';
  }
  const gone = room => room.players.filter(p => p.playing && p.away);
  function waitAway(room) { const g = gone(room); if (g.length) hold(room, 'away', g.map(q => q.name).join(', '), awayMs + 1000); }   // 끊긴 친구가 있으면 세트를 연 채로 기다린다
  function onAway(room, p) {
    const rc = room.rc; if (room.state !== 'race' || !rc || !p.playing) return;
    Coop.setInput(rc.sims[p.tm], p.id, {});
    if (rc.hold ? rc.hold.why === 'away' : (p.hc = (p.hc | 0) + 1) <= 2) waitAway(room);
  }
  function onBack(room) { const rc = room.rc; if (room.state !== 'race' || !rc || !rc.hold || rc.hold.why !== 'away') return; const g = gone(room); if (!g.length) release(room); else { rc.hold.by = g.map(q => q.name).join(', '); cast(room, holdMsg(rc)); } }
  function onLeave(room, p) {
    const rc = room.rc; if (!rc || p.spec) return;
    if (p.uid) (rc.old || (rc.old = new Map())).set(p.uid, p.tm);   // 늦게 돌아와도 원래 팀으로 (server.js seat)
    if (room.state === 'race') {
      const sim = rc.sims[p.tm], q = sim.players.find(x => x.id === p.id); Coop.removePlayer(sim, p.id);
      if (p.playing && !room.players.some(q => q.tm === p.tm && q.playing)) return finish(room, room.players.some(q => q.tm === 1 - p.tm && q.playing) ? 1 - p.tm : -1, true);
      if (q && !q.in && sim.players.length && sim.players.every(x => x.in)) resetTeam(room, p.tm);   // 뒤처진 친구가 나가서 "모두 도착"이 되는 일은 없게: 남은 팀원이 처음부터
      if (p.playing) castVotes(room, p.tm);
      if (rc.hold && rc.hold.why === 'away') { if (gone(room).length) onBack(room); else if (p.kick) release(room); else hold(room, 'left', p.name, LEFT_MS); }   // 끝내 안 돌아오면 방장이 정한다 (안 정하면 얼마 뒤 이어진다)
    }
  }
  function input(room, p, m) { const rc = room.rc; if (room.state === 'race' && rc && p.playing && !p.spec) Coop.setInput(rc.sims[p.tm], p.id, m); }
  // 도중에 들어오거나 다시 이어진 화면에 지금 모습을 보낸다
  function sync(room, ws) {
    const rc = room.rc; if (!rc) return;
    if (room.state === 'rpick') send(ws, pickMsg(room));
    else if (room.state === 'race') { send(ws, setMsg(room)); if (rc.hold) send(ws, holdMsg(rc)); rc.key = ['', '']; if (rc.live) send(ws, { t: 'rv', tk: rc.tk, p: progress(rc), d: [0, 1].map(k => deaths(rc, k)) }); snapTo(room, ws); }
    else if (room.state === 'raceres' && room.lastRres) send(ws, room.lastRres);
    else if (room.state === 'raceend' && room.lastR) send(ws, room.lastR);
  }
  // 멈춰 있는 동안(퍼즈) 들어와도 빈 화면이 아니게: 지금 모습 한 장 (소리 · 효과 알림은 빼지 않고 다음 장으로 넘긴다)
  function snapTo(room, ws) {
    const rc = room.rc, p = ws.player; for (const k of p && p.playing && !p.spec ? [p.tm] : [0, 1]) { const sim = rc.sims[k], ev = sim.ev, s = Coop.snapshot(sim); sim.ev = ev; s.ev = []; s.t = 'cs'; s.k = k; send(ws, s); }
  }
  return { cannot, start, tick, vote, redo, pause, again, onAway, onBack, onLeave, input, sync, ALL_W };
};
