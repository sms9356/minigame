// ───────── 협동 모험: 스테이지 + 물리 (서버가 돌리고, 클라이언트는 지형을 그릴 때만 쓴다) ─────────
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Coop = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const T = 48, PW = 38, PH = 44, GRAV = 0.7, JUMP = 13.2, SPEED = 4.2, MAXFALL = 15, ROWS = 15, GROUND = 12;

  // ── 스테이지 만들기 ──
  function base(w, name, hint) {
    const tiles = [];
    for (let r = 0; r < ROWS; r++) tiles.push(new Array(w).fill(r >= GROUND ? 1 : 0));
    return { name, hint, w, tiles, ents: [], cps: [], spawn: { x: 2 * T, y: GROUND * T - PH } };
  }
  function fill(L, x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) L.tiles[y][x] = v; }
  const box = (L, tx, need) => L.ents.push({ k: 'box', solid: true, x: tx * T, y: (GROUND - 2) * T, w: 96, h: 96, need, vy: 0, cnt: 0 });
  const plate = (L, tx, id, ty) => L.ents.push({ k: 'plate', x: tx * T + 4, y: (ty == null ? GROUND : ty) * T - 8, w: T - 8, h: 8, id, on: false });
  const gate = (L, tx, ty0, ty1, need, alt) => L.ents.push({ k: 'gate', solid: true, x: tx * T, y: ty0 * T, w: T, H: (ty1 - ty0 + 1) * T, h: (ty1 - ty0 + 1) * T, open: 0, need, alt });
  const lift = (L, tx, ty, wt, tx1, ty1, need, sp) => L.ents.push({ k: 'lift', solid: true, x: tx * T, y: ty * T, w: wt * T, h: 20, x0: tx * T, y0: ty * T, x1: tx1 * T, y1: ty1 * T, need, sp, cnt: 0, rq: 1 });
  const key = (L, tx, ty) => L.ents.push({ k: 'key', x: tx * T + 10, y: ty * T + 10, w: 28, h: 32, hx: tx * T + 10, hy: ty * T + 10, holder: 0, used: false });
  const door = (L, tx, ty) => L.ents.push({ k: 'door', x: tx * T, y: ((ty == null ? GROUND : ty) - 2) * T, w: T, h: 2 * T, open: false, cnt: 0 });
  const cp = (L, tx, ty) => L.cps.push({ x: tx * T, y: (ty == null ? GROUND : ty) * T - PH });

  const STAGES = [
    n => {
      const L = base(46, '어깨 좀 빌려줘', '높은 곳의 열쇠는 친구 머리를 밟고 올라가요. 열쇠를 든 친구가 문에 닿으면 문이 열려요!');
      fill(L, 12, 10, 13, 11, 1);
      fill(L, 18, 11, 19, 11, 2);
      fill(L, 24, 9, 27, 10, 1); // 두 칸 두께: 친구 머리 위에 탄 채로는 밑으로 못 지나간다
      key(L, 26, 8); door(L, 40); cp(L, 21);
      return L;
    },
    n => {
      const L = base(58, '영차영차', '큰 상자는 여럿이 같이 밀어야 움직여요. 벽까지 밀어서 계단으로 써요!');
      box(L, 9, 'half');
      fill(L, 26, 8, 27, 11, 1);
      fill(L, 31, 11, 32, 11, 2);
      key(L, 36, 11); door(L, 52); cp(L, 28); cp(L, 34);
      return L;
    },
    n => {
      const L = base(62, '밟고 있어 줘!', '발판을 밟고 있는 동안만 문이 열려요. 먼저 건너간 친구가 반대쪽 발판을 밟아 줘요.');
      fill(L, 16, 0, 16, 7, 1); plate(L, 10, 'a'); gate(L, 16, 8, 11, ['a'], ['b']); plate(L, 21, 'b');
      fill(L, 36, 0, 36, 7, 1);
      if (n >= 3) { plate(L, 28, 'c'); plate(L, 31, 'd'); gate(L, 36, 8, 11, ['c', 'd'], ['e']); }
      else { plate(L, 30, 'c'); gate(L, 36, 8, 11, ['c'], ['e']); }
      plate(L, 41, 'e');
      fill(L, 46, 9, 49, 10, 1); key(L, 48, 8);
      door(L, 56); cp(L, 18); cp(L, 38);
      return L;
    },
    n => {
      const L = base(72, '다 같이 타야 출발!', '뗏목은 아직 못 건넌 친구가 모두 올라타야 움직여요. 자리가 모자라면 친구 머리 위에 올라타요!');
      fill(L, 15, 12, 50, 13, 0); fill(L, 15, 13, 50, 13, 2);
      fill(L, 31, 12, 34, 13, 1);                 // 가운데 섬
      lift(L, 15, 12, 6, 25, 12, 'all', 1.6);     // 첫 번째 뗏목 (6칸)
      lift(L, 35, 12, 5, 46, 12, 'all', 1.6);     // 두 번째 뗏목 (5칸)
      key(L, 33, 11); door(L, 64); cp(L, 31); cp(L, 52);
      return L;
    },
    n => {
      const L = base(58, '하늘까지 탑 쌓기', '탑을 쌓아 꼭대기 발판을 밟으면 아래 문이 열려요. 승강기는 둘이 타야 올라가요!');
      const ht = n >= 3 ? 4 : 3;
      fill(L, 20, GROUND - ht, 23, 9, 1);
      gate(L, 20, 10, 11, ['a'], ['b']); plate(L, 22, 'a', GROUND - ht); key(L, 21, GROUND - ht - 1); plate(L, 27, 'b');
      fill(L, 37, 12, 39, 12, 0); lift(L, 37, 12, 3, 37, 6, 2, 1.5);
      fill(L, 40, 6, 57, 11, 1);
      door(L, 50, 6); cp(L, 25);
      return L;
    },
  ];
  function build(stage, n) { return STAGES[stage](Math.max(1, n | 0)); }

  // ── 충돌 도우미 ──
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  function tileAt(L, tx, ty) { if (tx < 0 || tx >= L.w) return 1; if (ty < 0 || ty >= ROWS) return 0; return L.tiles[ty][tx]; }
  function tileSolid(L, x, y, w, h) {
    const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 0.001) / T), y0 = Math.floor(y / T), y1 = Math.floor((y + h - 0.001) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (tileAt(L, tx, ty) === 1) return true;
    return false;
  }
  function tileSpike(L, b) {
    const x0 = Math.floor(b.x / T), x1 = Math.floor((b.x + b.w - 0.001) / T), y0 = Math.floor(b.y / T), y1 = Math.floor((b.y + b.h - 0.001) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (tileAt(L, tx, ty) !== 2) continue;
      const sx = tx * T + 10, sy = ty * T + 24;
      if (b.x < sx + 28 && b.x + b.w > sx && b.y + b.h > sy) return true;
    }
    return false;
  }
  const alive = p => !p.dead && !p.in;
  // b와 부딪힐 수 있는 것들 (이미 겹쳐 있는 것은 통과 — 같은 자리에서 다시 태어나도 끼지 않는다)
  function solids(sim, b) {
    const out = [];
    for (const e of sim.L.ents) if (e.solid && e !== b && e.h > 0 && !overlap(b, e)) out.push(e);
    for (const p of sim.players) if (p !== b && alive(p) && !overlap(b, p)) out.push(p);
    return out;
  }
  function moveX(sim, b, dx) {
    if (!dx) return 0;
    const pre = solids(sim, b), x0 = b.x;
    b.x += dx;
    if (tileSolid(sim.L, b.x, b.y, b.w, b.h)) b.x = dx > 0 ? Math.floor((b.x + b.w - 0.001) / T) * T - b.w : (Math.floor(b.x / T) + 1) * T;
    for (const o of pre) if (overlap(b, o)) b.x = dx > 0 ? Math.min(b.x, o.x - b.w) : Math.max(b.x, o.x + o.w);
    return b.x - x0;
  }
  function moveY(sim, b, dy, depth) {
    if (!dy) return { moved: 0, hit: null };
    const pre = solids(sim, b), y0 = b.y;
    let hit = null;
    b.y += dy;
    if (tileSolid(sim.L, b.x, b.y, b.w, b.h)) { b.y = dy > 0 ? Math.floor((b.y + b.h - 0.001) / T) * T - b.h : (Math.floor(b.y / T) + 1) * T; hit = 'tile'; }
    for (const o of pre) {
      if (!overlap(b, o)) continue;
      if (dy > 0) { b.y = Math.min(b.y, o.y - b.h); hit = o; }
      else {
        // 위에 올라탄 친구는 같이 밀어 올린다
        if (o.isPlayer && (depth | 0) < 12) {
          const need = o.y + o.h - b.y;
          if (moveY(sim, o, -need, (depth | 0) + 1).moved <= -need + 0.01) { if (b.vy < o.vy) o.vy = b.vy; continue; }
        }
        b.y = Math.max(b.y, o.y + o.h); hit = o;
      }
    }
    return { moved: b.y - y0, hit };
  }
  function carry(sim, ent, dx, dy, depth) {
    if ((depth | 0) > 12) return;
    for (const p of sim.players) {
      if (!alive(p) || p.ground !== ent) continue;
      const mx = dx ? moveX(sim, p, dx) : 0;
      if (dy) p.y += dy;
      carry(sim, p, mx, dy, (depth | 0) + 1);
    }
  }
  function rides(p, ent) {
    let g = p.ground, d = 0;
    while (g && d++ < 14) { if (g === ent) return true; g = g.isPlayer ? g.ground : null; }
    return false;
  }
  function needOf(sim, need, e) {
    const act = sim.players.filter(p => !p.in).length;
    // 'all' = 이 뗏목의 도착 지점을 아직 못 넘은 친구 전원 (이미 건너간 친구는 세지 않는다)
    if (need === 'all') return Math.max(1, sim.players.filter(p => !p.in && p.x + p.w / 2 < e.x1 + e.w).length);
    if (need === 'half') return Math.max(1, Math.min(act, Math.max(2, Math.min(4, Math.ceil(sim.players.length / 2)))));
    return Math.max(1, Math.min(act, need));
  }
  function pushers(sim, bx, dir) {
    const cand = sim.players.filter(p => alive(p) && (dir > 0 ? p.inp.r && !p.inp.l : p.inp.l && !p.inp.r));
    const got = [];
    const touch = (p, o) => p.y + p.h > o.y + 4 && p.y < o.y + o.h - 4 && Math.abs(dir > 0 ? p.x + p.w - o.x : o.x + o.w - p.x) <= 2.5;
    let grew = true;
    while (grew) {
      grew = false;
      for (const p of cand) {
        if (got.includes(p)) continue;
        if (touch(p, bx) || got.some(q => touch(p, q))) { got.push(p); grew = true; }
      }
    }
    return got.length;
  }

  // ── 시뮬레이션 ──
  function mkPlayer(id, L, i) {
    return { id, isPlayer: true, x: L.spawn.x + (i % 6) * 10, y: L.spawn.y, w: PW, h: PH, vy: 0, ground: null, face: 1, inp: { l: 0, r: 0, j: 0 }, jprev: 0, jbuf: 0, coy: 0, dead: 0, in: false, cp: -1, mv: 0 };
  }
  function createSim(stage, ids) {
    const L = build(stage, ids.length);
    const sim = { stage, L, n: ids.length, tick: 0, deaths: 0, cleared: false, ev: [], players: [] };
    ids.forEach((id, i) => sim.players.push(mkPlayer(id, L, i)));
    return sim;
  }
  function setInput(sim, id, inp) {
    const p = sim.players.find(q => q.id === id);
    if (p) p.inp = { l: inp.l ? 1 : 0, r: inp.r ? 1 : 0, j: inp.j ? 1 : 0 };
  }
  function dropKey(sim, p) { for (const e of sim.L.ents) if (e.k === 'key' && e.holder === p.id) { e.holder = 0; e.x = e.hx; e.y = e.hy; } }
  function removePlayer(sim, id) {
    const i = sim.players.findIndex(q => q.id === id);
    if (i < 0) return;
    dropKey(sim, sim.players[i]);
    for (const q of sim.players) if (q.ground === sim.players[i]) q.ground = null;
    sim.players.splice(i, 1);
  }
  function addPlayer(sim, id) { if (!sim.players.some(q => q.id === id)) sim.players.push(mkPlayer(id, sim.L, sim.players.length)); }
  function kill(sim, p) {
    if (!alive(p)) return;
    p.dead = 55; p.ground = null; p.vy = 0; sim.deaths++; sim.ev.push('die:' + p.id);
    dropKey(sim, p);
  }
  function step(sim) {
    if (sim.cleared) return;
    const L = sim.L, ents = L.ents;
    sim.tick++;
    // 발판 · 문
    const on = {};
    for (const e of ents) if (e.k === 'plate') {
      const z = { x: e.x, y: e.y - 4, w: e.w, h: 12 }, was = e.on;
      e.on = sim.players.some(p => alive(p) && overlap(p, z)) || ents.some(b => b.k === 'box' && overlap(b, z));
      if (e.on && !was) sim.ev.push('plate');
      if (e.on) on[e.id] = true;
    }
    for (const e of ents) if (e.k === 'gate') {
      const want = (e.need.length && e.need.every(id => on[id])) || e.alt.some(id => on[id]);
      if (want) e.open = Math.min(1, e.open + 0.07);
      else if (e.open > 0) {
        const nh = e.H * (1 - Math.max(0, e.open - 0.04)), r = { x: e.x, y: e.y, w: e.w, h: nh };
        if (!sim.players.some(p => alive(p) && overlap(p, r))) e.open = Math.max(0, e.open - 0.04);
      }
      e.h = e.H * (1 - e.open);
    }
    // 승강기 · 뗏목
    for (const e of ents) if (e.k === 'lift') {
      e.cnt = sim.players.filter(p => alive(p) && rides(p, e)).length;
      e.rq = needOf(sim, e.need, e);
      const fwd = e.cnt >= e.rq, tx = fwd ? e.x1 : e.x0, ty = fwd ? e.y1 : e.y0, sp = fwd ? e.sp : e.sp * 0.6;
      const dx = Math.max(-sp, Math.min(sp, tx - e.x)), dy = Math.max(-sp, Math.min(sp, ty - e.y));
      if (dx) { e.x += dx; carry(sim, e, dx, 0); }
      if (dy < 0) {
        e.y += dy; carry(sim, e, 0, dy);
        for (const p of sim.players) if (alive(p) && overlap(p, e) && p.y + p.h < e.y + e.h) { p.y = e.y - p.h; p.vy = Math.min(p.vy, 0); }
      } else if (dy > 0) {
        const r = { x: e.x, y: e.y + dy, w: e.w, h: e.h };
        if (!sim.players.some(p => alive(p) && overlap(p, r) && p.y + p.h > e.y + e.h)) { e.y += dy; carry(sim, e, 0, dy); }
      }
    }
    // 상자
    for (const e of ents) if (e.k === 'box') {
      const rq = needOf(sim, e.need, e), pr = pushers(sim, e, 1), pl = pushers(sim, e, -1);
      e.cnt = Math.max(pr, pl); e.rq = rq;
      const dx = pr >= rq && pl < rq ? 2 : pl >= rq && pr < rq ? -2 : 0;
      if (dx) { const mx = moveX(sim, e, dx); if (mx) carry(sim, e, mx, 0); }
      e.vy = Math.min(e.vy + GRAV, MAXFALL);
      if (moveY(sim, e, e.vy).hit) e.vy = 0;
    }
    // 플레이어 (아래쪽부터: 밑에 있는 친구가 먼저 움직여야 위에 탄 친구를 태우고 간다)
    const order = sim.players.slice().sort((a, b) => b.y - a.y);
    for (const p of order) {
      if (p.in) continue;
      if (p.dead) {
        if (--p.dead === 0) { const c = p.cp >= 0 ? L.cps[p.cp] : L.spawn; p.x = c.x; p.y = c.y; p.vy = 0; p.ground = null; sim.ev.push('re:' + p.id); }
        continue;
      }
      const dir = (p.inp.r ? 1 : 0) - (p.inp.l ? 1 : 0);
      if (dir) p.face = dir;
      p.mv = dir;
      if (p.jbuf > 0) p.jbuf--;
      if (p.inp.j && !p.jprev) p.jbuf = 7;
      p.jprev = p.inp.j;
      if (p.ground) p.coy = 6; else if (p.coy > 0) p.coy--;
      if (p.jbuf > 0 && p.coy > 0) { p.vy = -JUMP; p.jbuf = 0; p.coy = 0; sim.ev.push('jump:' + p.id); }
      p.vy = Math.min(p.vy + GRAV, MAXFALL);
      if (dir) { const mx = moveX(sim, p, dir * SPEED); if (mx) carry(sim, p, mx, 0); }
      p.ground = null;
      const r = moveY(sim, p, p.vy);
      if (r.hit) { if (p.vy > 0) p.ground = r.hit; p.vy = 0; }
      if (p.y > ROWS * T + 120 || tileSpike(L, p)) { kill(sim, p); continue; }
      if (p.ground) for (let i = L.cps.length - 1; i > p.cp; i--) if (p.x >= L.cps[i].x) { p.cp = i; break; }
      for (const e of ents) {
        if (e.k === 'key' && !e.used && !e.holder && overlap(p, e)) { e.holder = p.id; sim.ev.push('key'); }
        if (e.k === 'door') {
          if (!e.open && overlap(p, e) && ents.some(k => k.k === 'key' && k.holder === p.id)) {
            e.open = true; sim.ev.push('door');
            for (const k of ents) if (k.k === 'key' && k.holder === p.id) { k.used = true; k.holder = 0; }
          }
          if (e.open && p.ground && Math.abs(p.x + p.w / 2 - (e.x + e.w / 2)) < 16 && overlap(p, e)) {
            p.in = true; p.ground = null; e.cnt++; sim.ev.push('in:' + p.id);
            for (const q of sim.players) if (q.ground === p) q.ground = null;
          }
        }
      }
    }
    for (const e of ents) if (e.k === 'key' && e.holder) {
      const h = sim.players.find(p => p.id === e.holder);
      if (h && alive(h)) { e.x = h.x + 5; e.y = h.y - 40; } else { e.holder = 0; e.x = e.hx; e.y = e.hy; }
    }
    if (sim.players.length && sim.players.every(p => p.in)) { sim.cleared = true; sim.ev.push('clear'); }
  }
  function snapshot(sim) {
    const p = sim.players.map(q => [q.id, Math.round(q.x), Math.round(q.y),
      (q.face > 0 ? 1 : 0) | (q.ground ? 2 : 0) | (q.dead ? 4 : 0) | (q.in ? 8 : 0) | (q.mv ? 32 : 0)]);
    const e = sim.L.ents.map(o => {
      switch (o.k) {
        case 'box': return [Math.round(o.x), Math.round(o.y), o.cnt, o.rq || 1];
        case 'plate': return o.on ? 1 : 0;
        case 'gate': return Math.round(o.open * 20);
        case 'lift': return [Math.round(o.x), Math.round(o.y), o.cnt, o.rq];
        case 'key': return [Math.round(o.x), Math.round(o.y), o.holder, o.used ? 1 : 0];
        case 'door': return [o.open ? 1 : 0, o.cnt];
      }
      return 0;
    });
    const ev = sim.ev; sim.ev = [];
    return { p, e, tk: sim.tick, d: sim.deaths, ev };
  }

  return { T, PW, PH, ROWS, GROUND, JUMP, SPEED, COUNT: STAGES.length, build, createSim, setInput, addPlayer, removePlayer, step, snapshot, tileAt };
});
