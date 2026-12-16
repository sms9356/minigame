// ───────── 협동 모험: 스테이지 + 물리 (서버가 돌리고, 클라이언트는 지형을 그릴 때만 쓴다) ─────────
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Coop = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const T = 48, PW = 38, PH = 44, GRAV = 0.7, JUMP = 13.2, SPEED = 4.2, MAXFALL = 15, ROWS = 15, GROUND = 12;
  const LGRAV = 0.3, LJUMP = 10.4, LMAX = 6;   // 저중력: 뛰면 더 높이(약 3.7칸) · 더 멀리(약 6칸) 날고, 천천히 떨어진다
  const JB = 13.5, JBH = 18.5;                 // 젤리: 그냥 밟으면 점프만큼(약 2.5칸), 점프를 누르고 있으면 약 4.8칸 튀어 오른다
  const BELT = 5.5, BOXBELT = 2;               // 초콜릿 컨베이어: 걷기(4.2)보다 빨라서 거슬러 못 간다. 타고 뛰면 그 빠르기 그대로 날아간다
  const GSPEED = 0.45, GJUMP = 9.5;            // 캐러멜 늪: 느릿느릿, 점프는 한 칸 남짓
  const SINK = 1.6, SWIM = 4.6, SGRAV = 0.22, SWX = 0.7, SURF = 30;   // 바닷물: 천천히 가라앉고, 점프마다 헤엄쳐 오른다(약 1칸). 물 위 가까이(SURF)에서 뛰면 물 밖으로 펄쩍
  const QSINK = 0.9, QSX = 0.5, QJUMP = 9.6, QDEC = 2.5;    // 모래늪: 천천히 빠지고 느릿느릿. 점프할 때마다 톡 튀어 오른다(약 1.4칸)
  const STORM = 6.5, SHL = 96, WARN = 75;     // 모래바람: 걷기(4.2)보다 훨씬 세게 왼쪽으로 민다. 바람 쪽(오른쪽) SHL px 안에 바위 · 친구가 있으면 안 밀린다. 불기 전 WARN틱은 예고
  const RS = 64, RSINKT = 50;                  // 굴러오는 바위 크기 · 돌턱에 부딪혀 부서지는 시간
  const FLOW = 4.6, TIDE = 1.2;               // 물살(헤엄 2.94 · 걷기 4.2보다 빨라서 거슬러 못 간다. 펄쩍 뛰어도 물살 빠르기를 지닌 채 날아간다) · 밀물이 차오르고 빠지는 빠르기

  // ── 스테이지 만들기 ──
  function base(w, name, hint) {
    const tiles = [];
    for (let r = 0; r < ROWS; r++) tiles.push(new Array(w).fill(r >= GROUND ? 1 : 0));
    return { name, hint, w, tiles, ents: [], cps: [], spawn: { x: 2 * T, y: GROUND * T - PH } };
  }
  // 칸: 1 = 벽 · 바닥, 2 = 바닥 가시(물), 3 = 천장 고드름 (밑에서 뛰거나 높이 쌓으면 아이쿠)
  function fill(L, x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) L.tiles[y][x] = v; }
  const box = (L, tx, need, ty) => L.ents.push({ k: 'box', solid: true, x: tx * T, y: ((ty == null ? GROUND : ty) - 2) * T, w: 96, h: 96, need, vy: 0, cnt: 0 });
  const plate = (L, tx, id, ty) => L.ents.push({ k: 'plate', x: tx * T + 4, y: (ty == null ? GROUND : ty) * T - 8, w: T - 8, h: 8, id, on: false });
  const gate = (L, tx, ty0, ty1, need, alt) => L.ents.push({ k: 'gate', solid: true, x: tx * T, y: ty0 * T, w: T, H: (ty1 - ty0 + 1) * T, h: (ty1 - ty0 + 1) * T, open: 0, need, alt });
  const lift = (L, tx, ty, wt, tx1, ty1, need, sp) => L.ents.push({ k: 'lift', solid: true, x: tx * T, y: ty * T, w: wt * T, h: 20, x0: tx * T, y0: ty * T, x1: tx1 * T, y1: ty1 * T, need, sp, cnt: 0, rq: 1 });
  const key = (L, tx, ty) => L.ents.push({ k: 'key', x: tx * T + 10, y: ty * T + 10, w: 28, h: 32, hx: tx * T + 10, hy: ty * T + 10, holder: 0, used: false });
  const door = (L, tx, ty) => L.ents.push({ k: 'door', x: tx * T, y: ((ty == null ? GROUND : ty) - 2) * T, w: T, h: 2 * T, open: false, cnt: 0 });
  // 불기둥: 바닥(ty) 구멍에서 ht칸 높이로 뿜는다. per = 0 이면 늘 뿜고, 아니면 per틱마다 dur틱 동안 뿜는다(ph = 박자 어긋남).
  // off = 밟고 있는 동안 불을 꺼 주는 발판들. 구멍을 바위(상자)로 덮으면 꺼진다
  const vent = (L, tx, ty, wt, ht, per, dur, ph, off) => L.ents.push({ k: 'vent', x: tx * T, y: (ty - ht) * T, w: wt * T, h: ht * T, per: per || 0, dur: dur || 0, ph: ph || 0, off: off || [], st: per ? 0 : 2, cool: 0, age: 0 });
  // 용암에 뜬 돌: 정원(capOf)까지만 버틴다. 넘치면 가라앉고, 내리면 다시 떠오른다
  const stone = (L, tx, wt, ty) => L.ents.push({ k: 'lift', solid: true, x: tx * T, y: (ty == null ? GROUND : ty) * T, w: wt * T, h: 20, x0: tx * T, y0: (ty == null ? GROUND : ty) * T, x1: tx * T, y1: ((ty == null ? GROUND : ty) + 1) * T, need: 'cap', sp: 0.25, cnt: 0, rq: 1 });
  // 용암 못: 땅 높이 바로 아래가 용암이라, 발이 반 칸(24px)만 잠겨도 아이쿠. 돌과 돌배는 용암 위로 살짝 떠 있다
  const lava = (L, x0, x1) => fill(L, x0, GROUND, x1, GROUND, 2);
  // 사라지는 구름: 누가 밟고 있는 시간이 life틱을 넘으면 사라졌다가 back틱 뒤에 다시 생긴다. 아무도 없으면 금방 원래대로 돌아온다
  const cloud = (L, tx, ty, wt) => L.ents.push({ k: 'cloud', solid: true, x: tx * T, y: ty * T, w: wt * T, h: 24, H: 24, life: 75, t: 0, gone: 0, back: 150 });
  // 바람 기둥: 안에 들어가면 둥실 떠오른다 (꼭대기 ty0 높이에서 머문다). need · alt 발판이 있으면 밟는 동안만 분다 (문과 같은 규칙)
  const wind = (L, tx, ty0, wt, ty1, need, alt) => L.ents.push({ k: 'wind', x: tx * T, y: ty0 * T, w: wt * T, h: (ty1 - ty0) * T, need: need || [], alt: alt || [], on: !(need && need.length) && !(alt && alt.length) });
  // 저중력 구역 (tx0~tx1, ty0~ty1 칸): 몸 가운데가 안에 있으면 둥실둥실
  const lowg = (L, tx0, ty0, tx1, ty1) => L.ents.push({ k: 'lowg', x: tx0 * T, y: ty0 * T, w: (tx1 - tx0 + 1) * T, h: (ty1 - ty0 + 1) * T });
  // 순간이동 포탈: (tx, ty 바닥) 고리에 들어가면 (ox, oy 바닥) 나가는 고리로. 나가는 자리에 친구가 서 있으면 비킬 때까지 기다린다.
  // need · alt 발판이 있으면 밟는 동안만 켜진다 (문과 같은 규칙)
  const tele = (L, tx, ty, ox, oy, need, alt) => L.ents.push({ k: 'tele', x: tx * T, y: (ty - 2) * T, w: T, h: 2 * T, ox: ox * T, oy: (oy - 2) * T, need: need || [], alt: alt || [], on: !(need && need.length) && !(alt && alt.length) });
  // 왕복 우주선: 누가 타든 말든 (x0,y0) ↔ (x1,y1)을 오가고, 양 끝에서 pause틱 쉰다
  const shuttle = (L, tx, ty, wt, tx1, ty1, sp, pause) => L.ents.push({ k: 'lift', solid: true, x: tx * T, y: ty * T, w: wt * T, h: 20, x0: tx * T, y0: ty * T, x1: tx1 * T, y1: ty1 * T, need: 'auto', sp, cnt: 0, rq: 0, go: false, hw: 0, pause: pause || 100 });
  // 젤리 트램펄린: (tx ~ tx+wt-1, ty) 칸이 말랑한 젤리. 밟으면 퐁 튀어 오른다 (그 위에 서 있을 수는 없다)
  const jelly = (L, tx, wt, ty) => { const y = ty == null ? GROUND : ty; fill(L, tx, y, tx + wt - 1, y, 0); L.ents.push({ k: 'jelly', solid: true, x: tx * T, y: y * T, w: wt * T, h: T, sq: 0 }); };
  // 초콜릿 컨베이어: (tx ~, ty 바닥) 위에 선 친구와 상자를 dir 쪽으로 실어 간다. need · alt 발판을 밟는 동안 반대로 돈다 (문과 같은 규칙)
  const belt = (L, tx, wt, dir, ty, need, alt) => L.ents.push({ k: 'belt', x: tx * T, y: (ty == null ? GROUND : ty) * T, w: wt * T, h: 0, dir, need: need || [], alt: alt || [], on: false });
  // 캐러멜 늪: (tx0 ~ tx1, ty 바닥) 위에 서 있으면 느릿느릿, 점프도 낮다
  const goo = (L, tx0, tx1, ty) => L.ents.push({ k: 'goo', x: tx0 * T, y: (ty == null ? GROUND : ty) * T, w: (tx1 - tx0 + 1) * T, h: 0 });
  // 받침대 발판: 바닥(ty)보다 두 칸 위 블록에 놓인 발판. 밟고 있는 친구는 위에 서 있고, 다른 친구들은 그 밑으로 지나간다
  const perch = (L, tx, id, ty) => { const y = ty == null ? GROUND : ty; fill(L, tx, y - 2, tx, y - 2, 1); plate(L, tx, id, y - 2); };
  // 유령: (tx,ty) ↔ (tx1,ty1) 칸 사이를 둥실둥실 오간다 (가장 빠를 때 sp px/틱, ph = 박자 어긋남). 닿으면 아이쿠.
  // off = 이 발판 · 전등이 켜져 있는 동안 숨는다 ('!id' 는 꺼져 있는 동안). big = 두 칸짜리 큰 유령 (낮은 복도를 꽉 막는다)
  const ghost = (L, tx, ty, tx1, ty1, sp, ph, off, big) => {
    const s = big ? 88 : 40, e = { k: 'ghost', x: 0, y: 0, w: s, h: s, x0: tx * T + 4, y0: ty * T + 4, x1: tx1 * T + 4, y1: ty1 * T + 4, sp, ph: ph || 0, off: off || [], big: !!big, show: 40 };
    [e.x, e.y] = ghostAt(e, 0); L.ents.push(e);
  };
  // 전등 줄 스위치: 천장에서 늘어진 줄 끝(tx, ty 칸)을 뛰어서 머리로 툭 치면 불이 켜졌다 꺼졌다 한다. 같은 id 스위치는 같은 전등
  const pull = (L, tx, ty, id) => L.ents.push({ k: 'pull', x: tx * T + 12, y: ty * T + 10, w: 24, h: 28, id, cd: 0, was: false });
  // 유령 계단: need 가 켜지면 사라지는 반투명 발판 (문과 같은 규칙: ['!L'] 이면 전등이 켜져 있을 때만 나타난다)
  const phantom = (L, tx, ty, wt, need) => { const o = need.every(id => id[0] === '!') ? 1 : 0; L.ents.push({ k: 'gate', ph: 1, solid: true, x: tx * T, y: ty * T, w: wt * T, H: T, h: T * (1 - o), open: o, need, alt: [] }); };
  // 흔들리는 샹들리에: 낭떠러지(gx0~gx1 칸) 위에서 흔들흔들. 양 끝에서는 발판 윗면이 ye(px) 높이이고 양쪽 땅 끝에 바짝 붙는다. per틱에 한 번 왕복
  const chand = (L, gx0, gx1, ye, wt, per, ph) => {
    const w = wt * T, xa = gx0 * T + 2 + w / 2, xb = (gx1 + 1) * T - 2 - w / 2, off = (xb - xa) / 2, py = T, hh = ye - py;
    const e = { k: 'lift', solid: true, need: 'swing', x: 0, y: 0, w, h: 20, x0: xa - w / 2, y0: ye, x1: xb - w / 2, y1: ye, px: (xa + xb) / 2, py, len: Math.hypot(off, hh), amp: Math.atan(off / hh), per, ph: ph || 0, sp: 0, cnt: 0, rq: 0 };
    [e.x, e.y] = swingAt(e, 0); L.ents.push(e);
  };
  // 바닷물: (tx0~tx1) 칸, 물 높이 lo 칸 윗선. need · alt 발판을 밟는 동안 hi 칸 윗선까지 차오른다 (밀물 수문). 바닥은 그 밑의 땅
  const pool = (L, tx0, tx1, lo, need, alt, hi) => L.ents.push({ k: 'pool', x: tx0 * T, y: lo * T, w: (tx1 - tx0 + 1) * T, h: 0, lo: lo * T, hi: (hi == null ? lo : hi) * T, top: lo * T, need: need || [], alt: alt || [], on: false });
  // 물살: (tx0~tx1) 칸 바닷물 안에서 dir 쪽으로 떠민다. need · alt 발판을 밟는 동안 반대로 흐른다
  const flow = (L, tx0, tx1, dir, need, alt) => L.ents.push({ k: 'flow', x: tx0 * T, y: 0, w: (tx1 - tx0 + 1) * T, h: 0, dir, need: need || [], alt: alt || [], on: false });
  // 게: (tx0 ~ tx1) 칸 모래 위(ty 바닥)를 옆으로 오간다. 닿으면 아이쿠 (뛰어넘는다)
  const crab = (L, tx0, tx1, ty, sp, ph) => { const y = (ty == null ? GROUND : ty) * T - 30, e = { k: 'ghost', crab: 1, x: 0, y: 0, w: 44, h: 30, x0: tx0 * T, y0: y, x1: tx1 * T, y1: y, sp, ph: ph || 0, off: [], big: false, show: 40 }; [e.x, e.y] = ghostAt(e, 0); L.ents.push(e); };
  // 해파리: 바닷물 속 (tx, ty0) ↔ (tx, ty1) 칸을 오르내린다. 닿으면 아이쿠
  const jfish = (L, tx, ty0, ty1, sp, ph) => { ghost(L, tx, ty0, tx, ty1, sp, ph); L.ents[L.ents.length - 1].fish = 1; };
  // 바닷물 웅덩이 파기: (tx0~tx1) 칸, ty0~ty1 줄을 비운다
  const dig = (L, tx0, tx1, ty0, ty1) => fill(L, tx0, ty0, tx1, ty1, 0);
  // 모래늪: (tx0~tx1) 칸, 겉면은 ty 칸 윗선 (땅과 같은 높이). 밑바닥이 없어서 톡톡 튀며 건너야 한다
  const qs = (L, tx0, tx1, ty) => { const y = ty == null ? GROUND : ty; fill(L, tx0, y, tx1, ROWS - 1, 0); L.ents.push({ k: 'qs', x: tx0 * T, y: y * T, w: (tx1 - tx0 + 1) * T, h: (ROWS - y) * T }); };
  // 모래바람: (tx0~tx1) 칸에서 per틱마다 마지막 dur틱 동안 왼쪽으로 세게 분다 (ph = 박자 어긋남)
  const storm = (L, tx0, tx1, per, dur, ph) => L.ents.push({ k: 'storm', x: tx0 * T, y: 0, w: (tx1 - tx0 + 1) * T, h: 0, per, dur, ph: ph || 0, st: 0 });
  // 굴러오는 바위: tx 칸 왼쪽 선(굴 입구)에서 나와 왼쪽으로 굴러가다가 to 칸 돌턱에 부딪혀 부서진다. per틱마다 하나, ty = 굴러가는 바닥
  const rock = (L, tx, to, ty, sp, per, ph) => { fill(L, to, (ty == null ? GROUND : ty) - 1, to, (ty == null ? GROUND : ty) - 1, 1); const y = (ty == null ? GROUND : ty) * T - RS, e = { k: 'rock', x: 0, y, w: RS, h: RS, x0: (to + 1) * T, x1: tx * T, y0: y, sp, per, ph: ph || 0, st: 0 }; [e.x, e.y, e.st] = rockAt(e, 0); L.ents.push(e); };
  const cp = (L, tx, ty) => L.cps.push({ x: tx * T, y: (ty == null ? GROUND : ty) * T - PH });

  const gap = (L, x0, x1, y0) => fill(L, x0, y0 == null ? GROUND : y0, x1, ROWS - 1, 0);   // 건물 사이 낭떠러지 (떨어지면 아이쿠)
  // 유령 · 샹들리에 자리는 틱으로 정해진다 (서버 · 화면 · 봇이 똑같이 계산한다)
  function ghostAt(e, tick) {
    const d = Math.hypot(e.x1 - e.x0, e.y1 - e.y0); if (d < 0.5) return [e.x0, e.y0];
    const f = (1 - Math.cos(2 * (tick + e.ph) * e.sp / d)) / 2;   // 한 번 왕복 = π·d/sp 틱 (가운데에서 가장 빠르다)
    return [e.x0 + (e.x1 - e.x0) * f, e.y0 + (e.y1 - e.y0) * f];
  }
  // 굴러오는 바위 자리: [x, y, 0 = 없음 · 1 = 굴러감 · 2 = 부서짐]
  function rockAt(e, tick) {
    const t = (tick + e.ph) % e.per, d = t * e.sp, tr = e.x1 - e.x0;
    if (d <= tr) return [e.x1 - d, e.y0, 1];
    const s = (d - tr) / e.sp;
    return s < RSINKT ? [e.x0, e.y0, 2] : [e.x0, e.y0, 0];
  }
  function swingAt(e, tick) { const a = -e.amp * Math.cos(2 * Math.PI * (tick + e.ph) / e.per); return [e.px + e.len * Math.sin(a) - e.w / 2, e.py + e.len * Math.cos(a)]; }
  const lit = (on, id) => id[0] === '!' ? !on[id.slice(1)] : !!on[id];

  // 인원수에 맞춰 커지는 것들 (2~12명)
  const rideW = (n, w) => Math.max(w, Math.ceil(n * 0.9));         // 다 같이 타는 뗏목 · 곤돌라 너비(칸)
  const elevW = n => n <= 5 ? 3 : n <= 8 ? 4 : 5;                  // 승강기 너비(칸)
  const elevNeed = n => n <= 5 ? 2 : n <= 8 ? 3 : 4;               // 승강기에 같이 타야 하는 인원
  const capOf = n => n <= 3 ? 1 : n <= 6 ? 2 : n <= 9 ? 3 : 4;     // 용암 돌 하나에 탈 수 있는 인원
  const shipW = n => n <= 4 ? 3 : n <= 8 ? 4 : 5;                  // 왕복 우주선 너비(칸)

  // 테마: 스테이지를 앞에서부터 n개씩 묶는다
  const WORLDS = [{ id: 'forest', name: '숲', icon: '🌲', n: 5 }, { id: 'city', name: '도시', icon: '🏙️', n: 5 }, { id: 'snow', name: '설산', icon: '❄️', n: 5 }, { id: 'volcano', name: '화산', icon: '🌋', n: 5 }, { id: 'sky', name: '하늘', icon: '☁️', n: 5 }, { id: 'space', name: '우주', icon: '🚀', n: 5 }, { id: 'candy', name: '사탕 나라', icon: '🍭', n: 5 }, { id: 'haunt', name: '유령 저택', icon: '👻', n: 5 }, { id: 'sea', name: '바닷가', icon: '🏖️', n: 5 }, { id: 'desert', name: '사막', icon: '🏜️', n: 5 }];

  const STAGES = [
    // ── 1테마: 숲 ──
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
      if (n >= 8) { plate(L, 25, 'c'); plate(L, 28, 'd'); plate(L, 31, 'f'); gate(L, 36, 8, 11, ['c', 'd', 'f'], ['e']); }
      else if (n >= 3) { plate(L, 28, 'c'); plate(L, 31, 'd'); gate(L, 36, 8, 11, ['c', 'd'], ['e']); }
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
      const w1 = rideW(n, 6), w2 = rideW(n, 5);   // 인원이 많으면 뗏목이 넓어진다 (12명이면 11칸)
      lift(L, 15, 12, w1, 31 - w1, 12, 'all', 1.6);     // 첫 번째 뗏목
      lift(L, 35, 12, w2, 51 - w2, 12, 'all', 1.6);     // 두 번째 뗏목
      key(L, 33, 11); door(L, 64); cp(L, 31); cp(L, 52);
      return L;
    },
    n => {
      const ew = elevW(n), en = elevNeed(n);
      const L = base(58, '하늘까지 탑 쌓기', '탑을 쌓아 꼭대기 발판을 밟으면 아래 문이 열려요. 승강기는 ' + (en === 2 ? '둘이' : en + '명이') + ' 타야 올라가요!');
      const ht = n >= 3 ? 4 : 3;
      fill(L, 20, GROUND - ht, 23, 9, 1);
      gate(L, 20, 10, 11, ['a'], ['b']); plate(L, 22, 'a', GROUND - ht); key(L, 21, GROUND - ht - 1); plate(L, 27, 'b');
      fill(L, 40 - ew, 12, 39, 12, 0); lift(L, 40 - ew, 12, ew, 40 - ew, 6, en, 1.5);
      fill(L, 40, 6, 57, 11, 1);
      door(L, 50, 6); cp(L, 25);
      return L;
    },
    // ── 2테마: 도시 (옥상) ──
    n => {
      const L = base(52, '옥상 건너뛰기', '건물 사이로 떨어지지 않게 폴짝! 전광판 위 열쇠는 친구 머리를 밟고 올라가서 잡아요.');
      gap(L, 9, 10); gap(L, 17, 19); gap(L, 33, 34);
      fill(L, 24, 9, 27, 9, 1); key(L, 26, 8);      // 전광판 (밑으로 지나갈 수 있다)
      door(L, 45); cp(L, 12); cp(L, 21); cp(L, 36);
      return L;
    },
    n => {
      const L = base(62, '택배 상자 배달', '상자를 버튼 위까지 밀어 두면 셔터가 계속 열려 있어요. 두 번째 상자는 왼쪽으로 밀어서 계단으로 써요!');
      fill(L, 0, 11, 4, 11, 1); L.spawn.y = 11 * T - PH;   // 출발 단: 상자를 왼쪽 끝까지 밀어도 뒤에 설 자리가 남는다
      box(L, 8, 'half'); plate(L, 17, 'a');
      fill(L, 19, 0, 19, 7, 1); gate(L, 19, 8, 10, ['a'], []); fill(L, 19, 11, 19, 11, 1);   // 문턱: 상자는 여기서 멈춘다
      fill(L, 24, 8, 27, 8, 1); key(L, 25, 7);      // 높이 뜬 간판 위 열쇠 (밑으로 지나갈 수 있다)
      fill(L, 27, 11, 27, 11, 1);                   // 낮은 턱: 왼쪽으로 민 상자가 간판 바로 옆에서 멈춘다
      box(L, 34, 'half'); fill(L, 41, 11, 44, 11, 1);   // 넓은 턱: 상자를 오른쪽 끝까지 밀어도 뒤에 설 자리가 남는다
      door(L, 52); cp(L, 21);
      return L;
    },
    n => {
      const L = base(58, '위층 아래층', '위층과 아래층으로 나뉘어 서로 셔터를 열어 줘요. 위층은 친구 머리를 밟고 올라가요!');
      fill(L, 10, 9, 46, 9, 1);                     // 위층 바닥
      plate(L, 15, 'a'); fill(L, 20, 0, 20, 4, 1); gate(L, 20, 5, 8, ['a'], []);
      plate(L, 23, 'b', 9); gate(L, 26, 10, 11, ['b'], []);
      plate(L, 30, 'c'); fill(L, 34, 0, 34, 4, 1); gate(L, 34, 5, 8, ['c'], []);
      plate(L, 37, 'd', 9); gate(L, 40, 10, 11, ['d'], []);
      key(L, 28, 8); door(L, 52);
      return L;
    },
    n => {
      const w1 = rideW(n, 5), w2 = rideW(n, 5), ew = elevW(n), a = w1 - 5, b = a + w2 - 5;   // 넓어진 만큼 뒤쪽 건물을 민다
      const L = base(66 + b, '곤돌라 환승', '곤돌라는 아직 못 건넌 친구가 모두 타야 움직여요. 높이 뜬 열쇠는 곤돌라 위에서 폴짝 뛰어 잡아요!');
      gap(L, 13, 24 + a); lift(L, 13, 12, w1, 20, 12, 'all', 1.8);     // 첫 번째 곤돌라
      fill(L, 34 + a - ew, 12, 33 + a, 12, 0); lift(L, 34 + a - ew, 12, ew, 34 + a - ew, 6, elevNeed(n), 1.5);   // 승강기
      fill(L, 34 + a, 6, 65 + b, 11, 1);            // 높은 건물
      gap(L, 41 + a, 50 + b, 6); lift(L, 41 + a, 6, w2, 46 + a, 6, 'all', 1.8);   // 두 번째 곤돌라 (높은 곳)
      key(L, 48 + a, 4); door(L, 58 + b, 6); cp(L, 26 + a); cp(L, 35 + a, 6);
      return L;
    },
    n => {
      const ew = Math.max(2, Math.min(4, Math.ceil(n / 2))) + 1, d = ew - 3;   // 승강기 = 타야 하는 인원 + 1칸. 넓어지면 타워를 그만큼 오른쪽으로 민다
      const L = base(70 + d, '네온 타워 꼭대기', '상자로 구덩이를 메우고, 승강기를 타고, 탑을 쌓아 전광판 위 열쇠까지! 배운 걸 모두 써요.');
      fill(L, 0, 11, 3, 11, 1); L.spawn.y = 11 * T - PH;
      box(L, 6, 'half'); fill(L, 13, 12, 17, 13, 0); fill(L, 15, 13, 17, 13, 2);   // 구덩이: 상자가 빠지면 다리가 된다
      gap(L, 23, 25);
      fill(L, 30, 12, 29 + ew, 12, 0); lift(L, 30, 12, ew, 30, 7, 'half', 1.5);
      fill(L, 33 + d, 7, 69 + d, 11, 1);            // 타워
      plate(L, 37 + d, 'a', 7); fill(L, 41 + d, 0, 41 + d, 2, 1); gate(L, 41 + d, 3, 6, ['a'], ['b']); plate(L, 44 + d, 'b', 7);
      const ht = n >= 3 ? 4 : 3;
      fill(L, 50 + d, 7 - ht, 52 + d, 7 - ht, 1); key(L, 51 + d, 7 - ht - 1);     // 전광판 (밑으로 지나갈 수 있다)
      door(L, 62 + d, 7); cp(L, 19); cp(L, 27); cp(L, 34 + d, 7); cp(L, 46 + d, 7);
      return L;
    },
    // ── 3테마: 설산 (고드름 밑에서는 뛰면 안 돼요) ──
    n => {
      const L = base(52, '고드름 동굴', '고드름 밑에서는 뛰면 안 돼요! 열쇠는 고드름이 없는 쪽에서 친구 머리를 밟고 올라가요.');
      fill(L, 8, 9, 16, 9, 1); fill(L, 9, 10, 15, 10, 3);          // 낮은 동굴: 걸어서만 지나간다
      fill(L, 18, 11, 19, 11, 2);                                   // 동굴을 나온 다음에 뛰어넘기
      fill(L, 26, 9, 29, 9, 1); key(L, 27, 8);                      // 열쇠 얼음판
      fill(L, 23, 7, 25, 7, 1); fill(L, 23, 8, 25, 8, 3);           // 왼쪽 위 고드름: 왼쪽에서 올라가면 아이쿠
      door(L, 44); cp(L, 21); cp(L, 32);
      return L;
    },
    n => {
      const L = base(72, '얼음배를 타고', '얼음배는 아직 못 건넌 친구가 모두 타야 움직여요. 고드름 밑을 지날 때는 뛰지 말고 얌전히!');
      fill(L, 15, 12, 50, 13, 0); fill(L, 15, 13, 50, 13, 2);
      fill(L, 31, 12, 34, 13, 1);                                   // 가운데 섬
      const w1 = rideW(n, 6), w2 = rideW(n, 5);
      lift(L, 15, 12, w1, 31 - w1, 12, 'all', 1.6); lift(L, 35, 12, w2, 51 - w2, 12, 'all', 1.6);
      fill(L, 18, 8, 27, 8, 1); fill(L, 18, 9, 27, 9, 3);           // 물 위 얼음 천장 + 고드름
      fill(L, 38, 8, 47, 8, 1); fill(L, 38, 9, 47, 9, 3);
      fill(L, 31, 8, 31, 8, 1); fill(L, 31, 9, 31, 9, 3); fill(L, 34, 8, 34, 8, 1); fill(L, 34, 9, 34, 9, 3);   // 섬 양 끝 고드름
      key(L, 32, 9);                                                // 고드름 사이에서 폴짝 뛰어 잡는다
      door(L, 64); cp(L, 31); cp(L, 52);
      return L;
    },
    n => {
      const L = base(66, '얼음 블록 떨어뜨리기', '얼음 블록을 절벽 아래 버튼 위로 떨어뜨리면 얼음 벽이 열려요. 두 번째 블록은 물구덩이를 메워요!');
      fill(L, 0, 8, 13, 11, 1); fill(L, 0, 7, 3, 7, 1); L.spawn.y = 7 * T - PH;   // 높은 언덕에서 출발
      box(L, 6, 'half', 8); plate(L, 14, 'a'); plate(L, 15, 'a');
      fill(L, 17, 11, 22, 11, 1);                                   // 얼음 단: 블록은 버튼 위에서 멈추고, 두 번째 블록을 잘못 밀어도 여기 서서 되밀 수 있다
      fill(L, 20, 9, 21, 9, 1); fill(L, 17, 7, 18, 7, 1);           // 얼음 발판 두 개: 먼저 내려온 친구가 언덕으로 되돌아가는 길
      fill(L, 22, 0, 22, 7, 1); gate(L, 22, 8, 10, ['a'], []);
      box(L, 25, 'half'); fill(L, 30, 12, 34, 13, 0); fill(L, 32, 13, 34, 13, 2);   // 물구덩이: 블록이 빠지면 다리가 된다
      fill(L, 40, 9, 43, 9, 1); key(L, 41, 8);                      // 열쇠 얼음판
      fill(L, 44, 7, 46, 7, 1); fill(L, 44, 8, 46, 8, 3);           // 이번에는 오른쪽 위에 고드름
      door(L, 56); cp(L, 24); cp(L, 36);
      return L;
    },
    n => {
      const w1 = rideW(n, 5), w2 = rideW(n, 5), p1 = 19 + w1, g2 = p1 + 16, e2 = g2 + 5 + w2;   // 케이블카가 넓어진 만큼 뒤쪽을 민다
      const L = base(e2 + 14, '케이블카 타고 산 위로', '케이블카는 아직 못 건넌 친구가 모두 타야 움직여요. 산 위 동굴에서는 뛰지 말고, 발판으로 얼음 벽을 열어요!');
      gap(L, 12, p1 - 1); lift(L, 12, 12, w1, 19, 7, 'all', 1.8);   // 올라가는 케이블카
      fill(L, p1, 7, p1 + 15, 11, 1);                               // 산 위
      fill(L, p1 + 2, 4, p1 + 7, 4, 1); fill(L, p1 + 3, 5, p1 + 6, 5, 3);   // 고드름 동굴 (한 줄로 걸어서)
      key(L, p1 + 5, 6); plate(L, p1 + 10, 'a', 7);
      fill(L, p1 + 12, 0, p1 + 12, 2, 1); gate(L, p1 + 12, 3, 6, ['a'], ['b']); plate(L, p1 + 14, 'b', 7);
      gap(L, g2, e2 - 1); lift(L, g2, 7, w2, g2 + 5, 12, 'all', 1.8);   // 내려가는 케이블카
      door(L, e2 + 8); cp(L, p1 + 1, 7); cp(L, e2 + 1);
      return L;
    },
    n => {
      const en = Math.max(2, Math.min(4, Math.ceil(n / 2))), ew = en + 1, c = 26 + ew, w = rideW(n, 5), ht = n >= 3 ? 4 : 3, t0 = c + 23 + w;
      const L = base(t0 + 14, '얼음 성 꼭대기', '동굴은 걸어서, 승강기는 같이, 열쇠는 고드름 없는 쪽에서! 마지막 케이블카를 타면 얼음 성 꼭대기예요.');
      fill(L, 9, 9, 16, 9, 1); fill(L, 10, 10, 15, 10, 3); fill(L, 18, 11, 19, 11, 2);   // 동굴 + 가시
      fill(L, 26, 12, 25 + ew, 12, 0); lift(L, 26, 12, ew, 26, 7, 'half', 1.5);        // 승강기
      fill(L, c, 7, t0 + 13, 11, 1);                                // 얼음 성
      plate(L, c + 3, 'a', 7); fill(L, c + 7, 0, c + 7, 2, 1); gate(L, c + 7, 3, 6, ['a'], ['b']); plate(L, c + 9, 'b', 7);
      fill(L, c + 14, 7 - ht, c + 16, 7 - ht, 1); key(L, c + 15, 7 - ht - 1);          // 열쇠 얼음판
      fill(L, c + 11, 5 - ht, c + 13, 5 - ht, 1); fill(L, c + 11, 6 - ht, c + 13, 6 - ht, 3);   // 왼쪽 위 고드름
      fill(L, c + 19, 7, c + 18 + w, 7, 0); lift(L, c + 19, 7, w, c + 23, 4, 'all', 1.8);   // 꼭대기로 가는 케이블카
      fill(L, t0, 4, t0 + 13, 6, 1);                                // 성 꼭대기
      door(L, t0 + 7, 4); cp(L, 21); cp(L, c + 1, 7); cp(L, c + 11, 7); cp(L, t0 + 1, 4);
      return L;
    },
    // ── 4테마: 화산 (불기둥은 쉴 때 지나가고, 용암 돌에는 정원이 있어요) ──
    n => {
      const L = base(54, '불기둥이 쉴 때', '불기둥은 뿜다가 쉬다가 해요. 연기가 피어오르면 곧 뿜는다는 뜻! 쉴 때 얼른 지나가요.');
      vent(L, 9, 12, 1, 5, 240, 80, 0);
      vent(L, 16, 12, 1, 5, 240, 80, 0); vent(L, 20, 12, 1, 5, 240, 80, 120);   // 번갈아 뿜는 두 불기둥. 사이(17~19)는 안전하다
      fill(L, 27, 9, 30, 10, 1); key(L, 29, 8);                     // 높은 바위 위 열쇠
      lava(L, 35, 36);
      vent(L, 41, 12, 1, 5, 240, 80, 60);
      door(L, 47); cp(L, 12); cp(L, 23); cp(L, 38);
      return L;
    },
    n => {
      const K = capOf(n), sw = K + 2, a = 12 + sw, e = a + 10 + 2 * sw;   // 정원이 늘면 돌도 넓어지고, 그만큼 뒤쪽을 민다
      const L = base(e + 14, '돌다리는 조심조심', '용암 위 돌에는 ' + (K === 1 ? '한 명씩만' : K + '명까지만') + ' 탈 수 있어요. 더 타면 가라앉으니까 차례차례 건너요!');
      lava(L, 12, e - 1);
      stone(L, 12, sw);                                             // 뭍에 붙은 첫 번째 돌: 걸어서 건넌다
      fill(L, a, 12, a + 3, 12, 1);                                 // 가운데 섬
      stone(L, a + 6, sw); stone(L, a + 8 + sw, sw);                // 폴짝 뛰어 건너는 돌 두 개
      key(L, a + 8 + sw + (sw >> 1), 9);                            // 마지막 돌 위에서 폴짝 뛰어 잡는다
      door(L, e + 8); cp(L, a + 1); cp(L, e + 1);
      return L;
    },
    n => {
      const L = base(68, '바위로 불구멍 막기', '꺼지지 않는 불기둥은 바위를 밀어 구멍을 막아요. 발판을 밟고 있으면 그동안 불기둥이 꺼져요!');
      fill(L, 0, 11, 4, 11, 1); L.spawn.y = 11 * T - PH;            // 출발 단: 바위를 왼쪽 끝까지 밀어도 뒤에 설 자리가 남는다
      box(L, 7, 'half');
      fill(L, 15, 12, 16, 12, 0); fill(L, 15, 0, 16, 5, 1); vent(L, 15, 13, 2, 7);   // 첫째 불구멍 + 굴뚝: 바위가 빠지면 딱 막힌다
      fill(L, 20, 11, 31, 11, 1);                                   // 돌 단: 둘째 바위를 잘못 밀어도 여기 서서 되밀 수 있다
      plate(L, 22, 'a', 11); fill(L, 25, 0, 25, 6, 1); vent(L, 25, 11, 1, 4, 0, 0, 0, ['a', 'b']); plate(L, 28, 'b', 11);   // 발판으로 끄는 불기둥
      box(L, 34, 'half');
      vent(L, 39, 12, 1, 5, 240, 80, 0);                            // 바위를 밀고 가는 길목의 불기둥 (바위가 덮는 동안은 꺼진다)
      fill(L, 46, 12, 47, 12, 0); fill(L, 46, 0, 47, 5, 1); vent(L, 46, 13, 2, 7);   // 둘째 불구멍 (여섯이 밀어도 맨 뒤 친구가 길목 불기둥을 벗어나 있게 멀찍이)
      fill(L, 49, 9, 51, 9, 1); key(L, 50, 8);                      // 구멍을 막은 바위를 밟고 올라가는 바위 턱
      door(L, 60); cp(L, 18); cp(L, 27, 11); cp(L, 53);
      return L;
    },
    n => {
      const w1 = rideW(n, 5), a = w1 - 5, K = capOf(n), sw = K + 2, mid = n <= 4 ? 2 : n <= 8 ? 3 : 4, ew = elevW(n);
      const i0 = 25 + a, i1 = i0 + 8 + mid, b0 = i1 + 6 + 2 * sw, c0 = b0 + 5 + ew;   // 섬 · 섬 끝 · 건너편 뭍 · 높은 절벽
      const L = base(c0 + 16, '용암 강 건너기', '돌배는 다 같이, 돌다리는 차례차례! 번갈아 뿜는 불기둥은 가운데에서 한 번 쉬었다 가요.');
      lava(L, 13, i0 - 1); lift(L, 13, 12, w1, 20, 12, 'all', 1.8);   // 다 같이 타는 돌배
      vent(L, i0 + 3, 12, 1, 5, 240, 80, 0); vent(L, i0 + 4 + mid, 12, 1, 5, 240, 80, 120);   // 번갈아 뿜는다. 사이는 인원에 맞춰 넓어진다
      lava(L, i1, b0 - 1); stone(L, i1 + 2, sw); stone(L, i1 + 4 + sw, sw);
      key(L, i1 + 4 + sw + (sw >> 1), 9);
      fill(L, b0 + 5, 12, b0 + 4 + ew, 12, 0); lift(L, b0 + 5, 12, ew, b0 + 5, 6, elevNeed(n), 1.5);   // 승강기
      fill(L, c0, 6, c0 + 15, 11, 1);                               // 높은 절벽
      vent(L, c0 + 4, 6, 1, 5, 240, 80, 60);                        // 문 앞을 지키는 불기둥
      door(L, c0 + 9, 6); cp(L, i0 + 1); cp(L, b0 + 1); cp(L, c0 + 1, 6);
      return L;
    },
    n => {
      const en = Math.max(2, Math.min(4, Math.ceil(n / 2))), ew = en + 1, K = capOf(n), sw = K + 2, w = rideW(n, 5), ht = n >= 3 ? 4 : 3;
      const q = 26 + 2 * sw, c = q + 4 + ew, t0 = c + 23 + w;        // 건너편 뭍 · 분화구 벽 · 꼭대기
      const L = base(t0 + 14, '분화구 꼭대기', '바위로 불구멍을 막고, 돌다리를 건너고, 발판으로 불을 꺼요. 열쇠는 불기둥이 없는 쪽에서 쌓아 올라가요!');
      fill(L, 0, 11, 4, 11, 1); L.spawn.y = 11 * T - PH;
      box(L, 7, 'half');
      fill(L, 14, 12, 15, 12, 0); fill(L, 14, 0, 15, 5, 1); vent(L, 14, 13, 2, 7);   // 불구멍 + 굴뚝
      lava(L, 20, q - 1); stone(L, 22, sw); stone(L, 24 + sw, sw);  // 돌다리
      fill(L, q + 4, 12, q + 3 + ew, 12, 0); lift(L, q + 4, 12, ew, q + 4, 7, 'half', 1.5);   // 승강기
      fill(L, c, 7, t0 + 13, 11, 1);                                // 분화구 벽 위
      plate(L, c + 3, 'a', 7); fill(L, c + 7, 0, c + 7, 2, 1); vent(L, c + 7, 7, 1, 4, 0, 0, 0, ['a', 'b']); plate(L, c + 9, 'b', 7);   // 발판으로 끄는 불기둥
      vent(L, c + 12, 7, 1, 6, 240, 80, 0);                         // 열쇠 바위 왼쪽의 불기둥
      fill(L, c + 14, 7 - ht, c + 16, 7 - ht, 1); key(L, c + 15, 7 - ht - 1);          // 열쇠 바위 (밑으로 지나갈 수 있다)
      fill(L, c + 19, 7, c + 18 + w, 7, 0); lift(L, c + 19, 7, w, c + 23, 4, 'all', 1.8);   // 꼭대기로 가는 쇠바구니
      fill(L, t0, 4, t0 + 13, 6, 1);                                // 분화구 꼭대기
      door(L, t0 + 7, 4); cp(L, 17); cp(L, q + 1); cp(L, c + 1, 7); cp(L, c + 10, 7); cp(L, t0 + 1, 4);
      return L;
    },
    // ── 5테마: 하늘 (사라지는 구름 · 바람 기둥 · 열기구) ──
    n => {
      const L = base(60, '사라지는 구름', '구름을 밟고 있으면 조금 뒤에 사라져요(잠시 뒤 다시 생겨요). 한 명씩 폴짝폴짝 얼른 건너요!');
      gap(L, 12, 29); cloud(L, 14, 12, 2); cloud(L, 18, 11, 2); cloud(L, 22, 12, 2); cloud(L, 26, 11, 2);
      fill(L, 33, 9, 35, 9, 1); key(L, 34, 8);                      // 구름섬 위 열쇠 (친구 머리를 밟고)
      gap(L, 38, 47); cloud(L, 40, 12, 2); cloud(L, 44, 11, 2);
      door(L, 54); cp(L, 31); cp(L, 49);
      return L;
    },
    n => {
      const L = base(56, '바람 타고 위로', '바람 기둥에 들어가면 둥실 떠올라요. 높이 떠오르면 옆으로 걸어서 올라서요!');
      wind(L, 16, 5, 3, 12); fill(L, 19, 6, 28, 11, 1);            // 바람 타고 구름 언덕으로
      fill(L, 23, 3, 25, 3, 1); key(L, 24, 2);                      // 열쇠 구름판 (친구 머리를 밟고)
      gap(L, 34, 35);
      wind(L, 41, 2, 2, 12); fill(L, 43, 3, 55, 11, 1);             // 높은 바람 기둥 → 높은 구름 언덕
      door(L, 50, 3); cp(L, 20, 6); cp(L, 30); cp(L, 44, 3);
      return L;
    },
    n => {
      const L = base(60, '바람개비 스위치', '발판을 밟고 있는 동안만 바람개비가 돌아요. 먼저 올라간 친구가 위쪽 발판을 밟아 주면 마지막 친구도 올라와요!');
      plate(L, 12, 'a'); wind(L, 16, 4, 3, 12, ['a'], ['b']);
      fill(L, 19, 5, 32, 11, 1); plate(L, 21, 'b', 5);
      fill(L, 27, 2, 29, 2, 1); key(L, 28, 1);
      gap(L, 33, 46); cloud(L, 35, 6, 2); cloud(L, 39, 7, 2); cloud(L, 43, 7, 2);
      fill(L, 47, 7, 59, 11, 1);
      door(L, 54, 7); cp(L, 20, 5); cp(L, 48, 7);
      return L;
    },
    n => {
      const w1 = rideW(n, 5), p1 = 20 + w1;                          // 열기구가 넓어진 만큼 뒤쪽을 민다
      const L = base(p1 + 42, '열기구 여행', '열기구는 아직 못 탄 친구가 모두 타야 떠올라요. 높은 열쇠는 친구가 발판을 밟아 바람개비를 돌려 줘야 올라갈 수 있어요!');
      gap(L, 13, p1 - 1); lift(L, 13, 12, w1, 20, 7, 'all', 1.8);   // 비스듬히 떠오르는 열기구
      fill(L, p1, 7, p1 + 13, 11, 1);                               // 구름섬
      plate(L, p1 + 2, 'a', 7); wind(L, p1 + 5, 2, 2, 7, ['a'], []); fill(L, p1 + 7, 3, p1 + 8, 3, 1); key(L, p1 + 8, 2);   // 바람으로만 올라가는 높은 열쇠 구름판 (밑으로는 걸어서 지나간다)
      gap(L, p1 + 14, p1 + 27); cloud(L, p1 + 16, 8, 2); cloud(L, p1 + 20, 9, 2); cloud(L, p1 + 24, 10, 2);   // 내려가는 구름 계단
      door(L, p1 + 35); cp(L, p1 + 1, 7); cp(L, p1 + 29);
      return L;
    },
    n => {
      const w = rideW(n, 5), ht = n >= 3 ? 4 : 3, c = 30, t0 = c + 29 + w;
      const L = base(t0 + 14, '구름 성 꼭대기', '구름 · 바람개비 · 탑 쌓기 · 열기구까지! 배운 걸 모두 써서 구름 성 꼭대기 문으로!');
      gap(L, 11, 20); cloud(L, 13, 12, 2); cloud(L, 17, 11, 2);
      plate(L, 24, 'a'); wind(L, 27, 5, 3, 12, ['a'], ['b']);
      fill(L, c, 6, t0 + 13, 11, 1); plate(L, c + 2, 'b', 6);        // 구름 성
      fill(L, c + 8, 6 - ht, c + 10, 6 - ht, 1); key(L, c + 9, 5 - ht);   // 열쇠 구름판 (3명부터는 한 칸 더 높다)
      gap(L, c + 13, c + 22, 6); cloud(L, c + 15, 6, 2); cloud(L, c + 19, 6, 2);   // 성 가운데 낭떠러지
      fill(L, c + 25, 6, c + 24 + w, 6, 0); lift(L, c + 25, 6, w, c + 29, 4, 'all', 1.8);   // 꼭대기로 가는 열기구
      fill(L, t0, 4, t0 + 13, 5, 1);                                // 성 꼭대기
      door(L, t0 + 7, 4); cp(L, 21); cp(L, c + 1, 6); cp(L, c + 24, 6); cp(L, t0 + 1, 4);
      return L;
    },
    // ── 6테마: 우주 (저중력 구역 · 순간이동 포탈 · 왕복 우주선) ──
    n => {
      const L = base(60, '둥실둥실 저중력', '보라색 저중력 구역에서는 높이, 멀리 뛸 수 있어요. 넓은 구덩이와 높은 벽도 폴짝!');
      lowg(L, 8, 0, 27, 11);
      gap(L, 13, 16);                                               // 저중력이 아니면 못 건너는 구덩이
      fill(L, 23, 9, 24, 11, 1);                                    // 저중력이 아니면 못 넘는 벽
      fill(L, 33, 9, 35, 9, 1); key(L, 34, 8);                      // 저중력 밖 열쇠 (친구 머리를 밟고)
      door(L, 52); cp(L, 18); cp(L, 29);
      return L;
    },
    n => {
      const L = base(70, '순간이동 포탈', '발판을 밟고 있는 동안 포탈이 켜져요. 먼저 건너간 친구가 건너편 발판을 밟아 주면 마지막 친구도 건너와요!');
      tele(L, 6, 12, 24, 12, ['a'], ['b']); plate(L, 12, 'a');
      fill(L, 17, 0, 19, 11, 1); plate(L, 21, 'b');                // 우주 정거장 벽
      fill(L, 31, 9, 33, 9, 1); key(L, 32, 8);
      tele(L, 40, 12, 50, 7);                                       // 절벽 위로 가는 포탈 (늘 켜져 있다)
      fill(L, 44, 7, 69, 11, 1);
      door(L, 53, 7); cp(L, 22); cp(L, 46, 7);
      return L;
    },
    n => {
      const sw = shipW(n), L = base(70, '우주 왕복선', '왕복 우주선은 혼자서 오가요. 우주선이 오면 얼른 타고, 끝에 닿으면 얼른 내려요!');
      gap(L, 11, 24); shuttle(L, 11, 12, sw, 25 - sw, 12, 3, 100);
      fill(L, 29, 9, 31, 9, 1); key(L, 30, 8);                      // 운석섬 위 열쇠
      gap(L, 35, 50); shuttle(L, 35, 12, sw, 51 - sw, 8, 3, 100); // 비스듬히 올라가는 우주선
      fill(L, 51, 8, 69, 11, 1);
      door(L, 56, 8); cp(L, 26); cp(L, 52, 8);
      return L;
    },
    n => {
      const sw = shipW(n), kr = n >= 3 ? 7 : 8;
      const L = base(70, '저중력 탑 쌓기', '저중력에서 탑을 쌓으면 아주 높이 닿아요. 벽 위 발판을 밟고 있으면 아래 문이 열려요!');
      lowg(L, 11, 0, 33, 11);
      fill(L, 17, 8, 17, 9, 1); gate(L, 17, 10, 11, ['a'], ['b']); plate(L, 17, 'a', 8); plate(L, 20, 'b');   // 벽 위 발판(또는 건너편 발판) + 밑의 문
      fill(L, 26, kr, 28, kr, 1); key(L, 27, kr - 1);               // 아주 높은 열쇠판 (3명부터는 한 칸 더 높다)
      gap(L, 37, 46); shuttle(L, 37, 12, sw, 47 - sw, 12, 3, 100);
      door(L, 52); cp(L, 21); cp(L, 35); cp(L, 48);
      return L;
    },
    n => {
      const sw = shipW(n), kr = n >= 3 ? 7 : 8, s0 = 52, t0 = s0 + 12;
      const L = base(t0 + 22, '우주 정거장', '저중력 · 포탈 · 탑 쌓기 · 왕복 우주선까지! 배운 걸 모두 써서 우주 정거장 문으로!');
      lowg(L, 5, 0, 16, 11); gap(L, 10, 13);                        // 저중력 구덩이
      tele(L, 20, 12, 33, 12, ['a'], ['b']); plate(L, 23, 'a');
      fill(L, 27, 0, 29, 11, 1); plate(L, 31, 'b');                // 포탈로 넘는 벽
      lowg(L, 36, 0, 48, 11); fill(L, 41, kr, 43, kr, 1); key(L, 42, kr - 1);   // 저중력 탑 쌓기 열쇠
      gap(L, s0, t0 - 1); shuttle(L, s0, 12, sw, t0 - sw, 8, 3, 100);   // 정거장으로 올라가는 우주선
      fill(L, t0, 8, t0 + 21, 11, 1);
      door(L, t0 + 5, 8); cp(L, 15); cp(L, 32); cp(L, 50); cp(L, t0 + 1, 8);
      return L;
    },
    // ── 7테마: 사탕 나라 (젤리 트램펄린 · 초콜릿 컨베이어 · 캐러멜 늪) ──
    n => {
      const L = base(60, '말랑말랑 젤리', '젤리를 밟으면 퐁 튀어 올라요. 점프를 누르고 있으면 더 높이! 높은 열쇠는 친구 머리를 밟고 닿아요.');
      jelly(L, 10, 2); fill(L, 12, 8, 13, 11, 1);                   // 젤리로만 넘는 높은 사탕 벽 (4칸, 젤리는 벽 바로 밑)
      fill(L, 22, 9, 24, 9, 1); key(L, 23, 8);                       // 친구 머리를 밟고 닿는 열쇠
      jelly(L, 35, 2); fill(L, 37, 8, 59, 11, 1);                    // 젤리로 올라가는 케이크 언덕
      door(L, 48, 8); cp(L, 16); cp(L, 39, 8);
      return L;
    },
    n => {
      const L = base(72, '초콜릿 컨베이어', '컨베이어는 너무 빨라서 거꾸로는 못 가요. 발판을 밟고 있으면 반대로 돌아요. 컨베이어를 타고 달리다 뛰면 아주 멀리 날아가요!');
      perch(L, 7, 'a'); belt(L, 10, 16, -1, null, ['a'], ['b']); perch(L, 28, 'b');   // 왼쪽으로 도는 컨베이어 (받침대 발판을 밟는 동안 오른쪽으로)
      fill(L, 34, 9, 36, 9, 1); key(L, 35, 8);
      belt(L, 38, 10, 1); gap(L, 48, 52);                            // 오른쪽으로 도는 컨베이어 끝의 넓은 구덩이 (타고 달리다 뛰어야 건넌다)
      door(L, 58); cp(L, 29); cp(L, 36); cp(L, 55);
      return L;
    },
    n => {
      const L = base(60, '캐러멜 늪', '끈적한 캐러멜 위에서는 느리고 점프도 낮아요. 친구 머리를 밟고 올라가서 발판을 밟아 주면 젤리를 막은 사탕 울타리가 열려요!');
      goo(L, 7, 22);
      fill(L, 13, 9, 15, 9, 1); key(L, 14, 8);                       // 캐러멜 위 열쇠판
      jelly(L, 23, 1); gate(L, 23, 10, 11, ['a'], []);                    // 문으로 막힌 젤리 (위에서 발판을 밟는 동안 열린다)
      fill(L, 24, 10, 59, 11, 1); perch(L, 27, 'a', 10);            // 캐러멜 밖 높은 땅 (2칸) + 받침대 발판
      door(L, 46, 10); cp(L, 25, 10);
      return L;
    },
    n => {
      const L = base(70, '사탕 공장', '두 발판을 함께 밟는 동안 컨베이어가 반대로 돌아요. 사탕 상자를 아래 버튼에 떨어뜨리면 사탕 울타리가 열려요!');
      fill(L, 13, 5, 13, 7, 1); fill(L, 14, 7, 27, 7, 1);            // 높은 공장 선반 (밑으로 걸어 다니고, 떨어진 상자도 뛰어넘는다) + 왼쪽 기둥
      belt(L, 14, 14, -1, 7, ['a', 'c']); box(L, 14, 'half', 7);     // 왼쪽으로 도는 컨베이어 위 사탕 상자
      perch(L, 6, 'a'); perch(L, 31, 'c'); plate(L, 28, 'p'); gate(L, 33, 0, 11, ['p'], []);   // 상자가 버튼에 떨어지면 울타리가 열린다
      fill(L, 38, 9, 40, 9, 1); key(L, 39, 8);
      jelly(L, 46, 2); fill(L, 48, 8, 69, 11, 1);                    // 젤리로 올라가는 출구
      door(L, 55, 8); cp(L, 34); cp(L, 49, 8);
      return L;
    },
    n => {
      const kr = n >= 3 ? 8 : 9, r0 = 36;
      const L = base(88, '사탕 성 꼭대기', '젤리 · 탑 쌓기 · 캐러멜 · 컨베이어까지! 배운 걸 모두 써서 사탕 성 꼭대기 문으로!');
      jelly(L, 8, 2); fill(L, 10, 8, 11, 11, 1);                     // 젤리로 넘는 벽
      fill(L, 18, kr, 20, kr, 1); key(L, 19, kr - 1);                // 아주 높은 열쇠판 (3명부터는 한 칸 더 높다. 벽 위에서 뛰어도 안 닿게 떨어뜨려 둔다)
      goo(L, 24, r0 - 2); jelly(L, r0 - 1, 1); gate(L, r0 - 1, 10, 11, ['a'], []);   // 캐러멜 늪 끝의 문 달린 젤리
      fill(L, r0, 10, 87, 11, 1); perch(L, r0 + 2, 'a', 10);         // 높은 땅 (2칸)
      perch(L, 42, 'b', 10); belt(L, 44, 12, -1, 10, ['b'], ['c']);  // 거꾸로 도는 컨베이어 (받침대 발판을 밟는 동안 오른쪽으로)
      gap(L, 56, 60, 10); perch(L, 63, 'c', 10);                     // 컨베이어를 타고 달리다 뛰어야 건너는 구덩이
      jelly(L, 66, 2, 10); fill(L, 68, 6, 87, 9, 1);                 // 젤리로 올라가는 성 꼭대기
      door(L, 76, 6); cp(L, 13); cp(L, 22); cp(L, r0 + 1, 10); cp(L, 62, 10); cp(L, 69, 6);
      return L;
    },
    // ── 8테마: 유령 저택 (유령 · 등불 발판 · 전등 스위치와 유령 계단 · 흔들리는 샹들리에) ──
    n => {
      const L = base(60, '유령이 둥실둥실', '유령에 닿으면 아이쿠! 유령이 위로 올라갔을 때 얼른 지나가요. 높은 열쇠는 친구 머리를 밟고 닿아요.');
      ghost(L, 10, 5, 10, 11, 2.2, 0); ghost(L, 15, 5, 15, 11, 2.2, 230);   // 오르내리는 유령 둘 (박자가 어긋난다)
      fill(L, 22, 9, 24, 9, 1); key(L, 23, 8);
      ghost(L, 33, 5, 33, 11, 2.2, 100);
      door(L, 46); cp(L, 18); cp(L, 36);
      return L;
    },
    n => {
      const L = base(68, '등불을 켜 줘', '등불 발판을 밟는 동안 유령이 숨어요. 큰 유령 복도는 등불을 켜야 지나가요. 건너간 친구가 건너편 등불을 밟아 줘요!');
      perch(L, 8, 'a');                                               // 등불 받침대 (다른 친구들은 밑으로 지나간다)
      fill(L, 12, 0, 28, 9, 1);                                       // 천장이 낮은 복도
      ghost(L, 12, 10, 27, 10, 3, 0, ['a', 'b'], 1); ghost(L, 27, 10, 12, 10, 2.2, 0, ['a', 'b'], 1);   // 복도를 꽉 막는 큰 유령 둘
      perch(L, 31, 'b');
      fill(L, 36, 9, 38, 9, 1); key(L, 37, 8);
      door(L, 52); cp(L, 10); cp(L, 30);
      return L;
    },
    n => {
      const L = base(82, '전등 스위치', '전등 줄을 머리로 툭 치면 불이 켜지고 꺼져요. 켜면 유령 계단이 나타나고, 끄면 2층 유령이 숨어요. 다 올라간 뒤 불을 꺼요!');
      pull(L, 5, 10, 'L');                                            // 1층 스위치
      phantom(L, 9, 10, 2, ['!L']); phantom(L, 12, 8, 2, ['!L']);     // 불이 켜져 있을 때만 보이는 유령 계단
      fill(L, 15, 6, 50, 11, 1);                                      // 2층 (다 같이 기다릴 만큼 넓다)
      pull(L, 17, 3, 'L');                                            // 2층 스위치 (계단 바로 위)
      fill(L, 29, 0, 45, 3, 1); ghost(L, 29, 4, 43, 4, 3, 0, ['!L'], 1);   // 2층 복도의 큰 유령 (불이 꺼져 있으면 숨는다)
      fill(L, 58, 9, 60, 9, 1); key(L, 59, 8);
      door(L, 68); cp(L, 16, 6); cp(L, 52);
      return L;
    },
    n => {
      const sw = shipW(n);
      const L = base(70, '흔들흔들 샹들리에', '샹들리에가 가까이 왔을 때 뛰어내려 올라타고, 건너편에 닿으면 내려요. 열쇠는 가운데 섬에서 친구 머리를 밟고 닿아요!');
      fill(L, 0, 8, 9, 11, 1); L.spawn.y = 8 * T - PH;               // 높은 출발 단
      gap(L, 10, 19); chand(L, 10, 19, 9 * T, sw, 330, 0);            // 첫 번째 샹들리에 (양 끝에서 출발 단보다 한 칸 낮다)
      fill(L, 20, 10, 31, 11, 1);                                     // 가운데 섬
      fill(L, 26, 7, 28, 7, 1); key(L, 27, 6);                        // 섬 위 높은 열쇠판
      gap(L, 32, 41); chand(L, 32, 41, 11 * T, sw, 330, 165);
      ghost(L, 48, 5, 48, 11, 2.2, 0);
      door(L, 56); cp(L, 21, 10); cp(L, 43);
      return L;
    },
    n => {
      const kr = n >= 3 ? 8 : 9, sw = shipW(n);
      const L = base(110, '유령 저택 꼭대기', '유령 · 등불 · 전등 스위치 · 샹들리에까지! 배운 걸 모두 써서 유령 저택 꼭대기 문으로!');
      ghost(L, 8, 5, 8, 11, 2.2, 0);
      fill(L, 13, kr, 15, kr, 1); key(L, 14, kr - 1);                 // 아주 높은 열쇠판 (3명부터는 한 칸 더 높다)
      perch(L, 19, 'a'); fill(L, 22, 0, 34, 9, 1); ghost(L, 22, 10, 33, 10, 3, 0, ['a', 'b'], 1); perch(L, 37, 'b');   // 등불 받침대 + 복도
      pull(L, 44, 10, 'L'); phantom(L, 47, 10, 2, ['!L']); phantom(L, 50, 8, 2, ['!L']);   // 스위치 + 유령 계단
      fill(L, 53, 6, 66, 11, 1); pull(L, 54, 3, 'L');                 // 2층 + 2층 스위치 (계단 바로 위)
      gap(L, 67, 76); chand(L, 67, 76, 7 * T, sw, 330, 0);            // 2층에서 탑으로 건너가는 샹들리에
      fill(L, 77, 8, 109, 11, 1);                                     // 탑
      fill(L, 80, 0, 92, 5, 1); ghost(L, 80, 6, 91, 6, 3, 0, ['!L'], 1);   // 탑 복도의 큰 유령 (불을 끄면 숨는다)
      door(L, 97, 8); cp(L, 17); cp(L, 39); cp(L, 54, 6); cp(L, 78, 8);
      return L;
    },
    // ── 9테마: 바닷가 (바닷물 헤엄 · 밀물 수문 · 물살 · 게와 해파리) ──
    n => {
      const L = base(66, '첨벙첨벙 헤엄', '물에서는 점프할 때마다 헤엄쳐 올라가요. 물 위에서 뛰면 물 밖으로 펄쩍! 게는 뛰어넘어요.');
      dig(L, 9, 16, 12, 13); pool(L, 9, 16, 12);                     // 첫 바닷물 (두 칸 깊이)
      fill(L, 17, 11, 22, 11, 1);                                     // 물 위로 한 칸 높은 바위 (물 위에서 펄쩍 뛰어야 오른다)
      crab(L, 26, 29, 12, 1.6, 0);                                    // 모래 위 게
      fill(L, 36, 9, 38, 9, 1); key(L, 37, 8);                        // 높은 열쇠판
      dig(L, 43, 50, 12, 13); pool(L, 43, 50, 12);
      door(L, 54); cp(L, 18, 11); cp(L, 33); cp(L, 52);
      return L;
    },
    n => {
      const L = base(74, '밀물 수문', '수문 발판을 밟는 동안 물이 차올라요. 헤엄쳐 건너 벼랑에 펄쩍! 건너간 친구가 건너편 발판을 밟아 줘요.');
      fill(L, 0, 7, 13, 11, 1); L.spawn.y = 7 * T - PH; plate(L, 3, 'a', 7);   // 높은 출발 단 + 수문 발판
      dig(L, 14, 27, 12, 13);                                         // 바닷물 웅덩이 (왼쪽은 나오는 계단)
      for (let k = 0; k < 6; k++) fill(L, 14 + k, 8 + k, 14 + k, 13, 1);
      pool(L, 14, 27, 12, ['a'], ['b'], 8);                           // 밀물: 발판을 밟는 동안 4칸 차오른다
      fill(L, 28, 7, 73, 11, 1); plate(L, 31, 'b', 7);                // 벼랑 (밀물 위로 한 칸) + 건너편 수문 발판
      fill(L, 39, 4, 41, 4, 1); key(L, 40, 3);
      door(L, 56, 7); cp(L, 29, 7);
      return L;
    },
    n => {
      const L = base(80, '물살을 거슬러', '물살이 세서 거슬러 못 가요. 발판을 밟는 동안 물살이 반대로 흘러요. 건너간 친구가 건너편 발판을 밟아 줘요!');
      perch(L, 8, 'a');                                               // 받침대 발판 (다른 친구들은 밑으로 지나간다)
      dig(L, 12, 39, 12, 13); pool(L, 12, 39, 12); flow(L, 12, 39, -1, ['a'], ['b']);   // 왼쪽으로 흐르는 긴 물살
      fill(L, 40, 11, 79, 11, 1); perch(L, 43, 'b', 11);             // 물 위로 한 칸 높은 건너편 + 받침대 발판
      fill(L, 50, 8, 52, 8, 1); key(L, 51, 7);
      door(L, 62, 11); cp(L, 10); cp(L, 41, 11);
      return L;
    },
    n => {
      const L = base(74, '게와 해파리', '게는 뛰어넘고, 해파리가 위로 올라갔을 때 바닥으로 지나가요. 높은 열쇠는 친구 머리를 밟고 닿아요.');
      fill(L, 0, 9, 73, 11, 1); L.spawn.y = 9 * T - PH;              // 높은 모래밭
      crab(L, 8, 11, 9, 1.6, 0);
      dig(L, 18, 31, 9, 13); pool(L, 18, 31, 9);                      // 다섯 칸 깊은 바닷물
      jfish(L, 22, 9, 13, 1.6, 0); jfish(L, 27, 9, 13, 1.6, 180);     // 바닥까지 오르내리는 해파리 둘
      crab(L, 35, 38, 9, 1.8, 120);
      fill(L, 43, 6, 45, 6, 1); key(L, 44, 5);
      door(L, 56, 9); cp(L, 15, 9); cp(L, 33, 9); cp(L, 41, 9);
      return L;
    },
    n => {
      const kr = n >= 3 ? 8 : 9;
      const L = base(100, '등대 가는 길', '게 · 밀물 수문 · 해파리까지! 배운 걸 모두 써서 등대 앞 문으로!');
      crab(L, 6, 9, 12, 1.6, 0);
      fill(L, 14, kr, 16, kr, 1); key(L, 15, kr - 1);                // 아주 높은 열쇠판 (3명부터는 한 칸 더 높다)
      for (let k = 0; k < 4; k++) fill(L, 21 + k, 11 - k, 21 + k, 11, 1);   // 높은 단으로 오르는 계단
      fill(L, 25, 7, 28, 11, 1); perch(L, 26, 'a', 7);                // 높은 단 + 수문 받침대 발판
      dig(L, 29, 42, 12, 13);
      for (let k = 0; k < 6; k++) fill(L, 29 + k, 8 + k, 29 + k, 13, 1);   // 웅덩이에서 나오는 계단
      pool(L, 29, 42, 12, ['a'], ['b'], 8);
      fill(L, 43, 7, 99, 11, 1); perch(L, 45, 'b', 7);                // 벼랑 + 건너편 받침대 발판
      dig(L, 51, 61, 7, 11); pool(L, 51, 61, 7);                      // 다섯 칸 깊은 해파리 바다
      jfish(L, 54, 7, 11, 1.6, 0); jfish(L, 58, 7, 11, 1.6, 180);
      door(L, 84, 7); cp(L, 12); cp(L, 27, 7); cp(L, 47, 7); cp(L, 63, 7);
      return L;
    },
    // ── 10테마: 사막 (모래늪 · 모래바람 · 굴러오는 바위 · 선인장) ──
    n => {
      const L = base(66, '꿀렁꿀렁 모래늪', '모래늪에서는 점프를 톡톡 눌러 튀어 올라요. 가만히 있으면 쑥 빠져요! 선인장은 뛰어넘어요.');
      qs(L, 9, 15);                                                   // 일곱 칸 모래늪
      fill(L, 22, 11, 22, 11, 2);                                     // 선인장
      fill(L, 30, 9, 32, 9, 1); key(L, 31, 8);                        // 높은 열쇠판
      qs(L, 38, 45);
      door(L, 52); cp(L, 18); cp(L, 34); cp(L, 48);
      return L;
    },
    n => {
      const L = base(80, '휘잉 모래바람', '모래바람이 불면 뒤로 밀려요. 바위나 친구 뒤에 숨었다가 바람이 멎으면 달려요!');
      fill(L, 7, 11, 7, 11, 2); storm(L, 12, 58, 420, 170);           // 선인장 + 모래바람
      fill(L, 20, 10, 21, 11, 1); fill(L, 31, 10, 32, 11, 1); key(L, 31, 9); fill(L, 42, 10, 43, 11, 1);   // 바람을 막아 주는 바위들
      plate(L, 41, 'a'); fill(L, 50, 0, 50, 6, 1); gate(L, 50, 7, 11, ['a'], ['b']);   // 바위 뒤에 숨은 발판 + 돌기둥 · 돌문
      plate(L, 53, 'b'); fill(L, 54, 10, 55, 11, 1);                  // 건너편 발판 (바위 뒤)
      door(L, 64); cp(L, 10); cp(L, 22); cp(L, 44); cp(L, 56);
      return L;
    },
    n => {
      const L = base(84, '데굴데굴 바위', '굴러오는 바위는 마주 보고 뛰어넘어요. 높은 열쇠는 친구 머리를 밟고 닿아요.');
      qs(L, 9, 13);
      fill(L, 44, 10, 47, 11, 1); fill(L, 48, 8, 83, 11, 1);          // 바위 굴이 있는 언덕 (두 칸씩 오른다)
      rock(L, 44, 24, 12, 4, 420, 0); rock(L, 44, 24, 12, 4, 420, 210);   // 24칸 돌턱에서 부서진다
      fill(L, 55, 5, 57, 5, 1); key(L, 56, 4);                        // 언덕 위 높은 열쇠판
      door(L, 68, 8); cp(L, 7); cp(L, 16); cp(L, 45, 10); cp(L, 49, 8);
      return L;
    },
    n => {
      const L = base(96, '피라미드 함정', '받침대 발판을 밟으면 돌문이 열려요. 건너간 친구가 발판을 밟아 주고, 바위를 피해 위로!');
      qs(L, 7, 12);
      perch(L, 16, 'a'); fill(L, 20, 0, 20, 6, 1); gate(L, 20, 7, 11, ['a'], ['b']); plate(L, 23, 'b');   // 받침대 발판 + 돌문 + 건너편 발판
      qs(L, 26, 29);
      fill(L, 53, 10, 95, 11, 1);                                     // 피라미드 첫 단 (바위 굴)
      rock(L, 53, 39, 12, 4, 420, 0); rock(L, 53, 39, 12, 4, 420, 210);
      fill(L, 61, 7, 63, 7, 1); key(L, 62, 6);                        // 높은 열쇠판
      door(L, 80, 10); cp(L, 14); cp(L, 24); cp(L, 31); cp(L, 54, 10);
      return L;
    },
    n => {
      const kr = n >= 3 ? 6 : 7;
      const L = base(116, '피라미드 꼭대기', '모래바람 · 모래늪 · 굴러오는 바위까지! 배운 걸 모두 써서 피라미드 꼭대기 문으로!');
      storm(L, 8, 34, 420, 170);
      fill(L, 15, 10, 16, 11, 1); fill(L, 25, 10, 26, 11, 1);         // 바람을 막아 주는 바위들
      plate(L, 24, 'a'); fill(L, 32, 0, 32, 6, 1); gate(L, 32, 7, 11, ['a'], ['b']); plate(L, 35, 'b');
      qs(L, 39, 45);
      fill(L, 77, 10, 115, 11, 1);                                    // 피라미드 첫 단 (바위 굴)
      rock(L, 77, 56, 12, 4, 420, 0); rock(L, 77, 56, 12, 4, 420, 210);
      fill(L, 84, kr, 86, kr, 1); key(L, 85, kr - 1);                 // 아주 높은 열쇠판 (3명부터는 한 칸 더 높다)
      door(L, 100, 10); cp(L, 6); cp(L, 27); cp(L, 37); cp(L, 47); cp(L, 78, 10);
      return L;
    },
  ];
  function worldOf(stage) { let s = stage; for (let w = 0; w < WORLDS.length; w++) { if (s < WORLDS[w].n) return { w, no: s }; s -= WORLDS[w].n; } return { w: WORLDS.length - 1, no: s }; }
  function build(stage, n) {
    const L = STAGES[stage](Math.max(1, n | 0)), at = worldOf(stage);
    L.world = at.w; L.no = at.no; L.theme = WORLDS[at.w].id;
    return L;
  }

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
      const v = tileAt(L, tx, ty); if (v !== 2 && v !== 3) continue;
      const sx = tx * T + 10, sy = ty * T + 24;   // 가시는 칸 아래쪽 절반, 고드름은 위쪽 절반
      if (b.x < sx + 28 && b.x + b.w > sx && (v === 2 ? b.y + b.h > sy : b.y < sy)) return true;
    }
    return false;
  }
  // 뿜는 불기둥에 닿았는지 (막 뿜기 시작한 몇 틱은 봐준다: 화면이 조금 늦게 보여도 억울하지 않게)
  function burnt(L, b) {
    for (const e of L.ents) if (e.k === 'vent' && e.st === 2 && e.age > 8 && b.x < e.x + e.w - 9 && b.x + b.w > e.x + 9 && b.y < e.y + e.h && b.y + b.h > e.y) return true;
    return false;
  }
  // 또렷한 유령에 닿았는지 (유령 그림 가장자리는 봐준다)
  function haunted(L, b) {
    for (const e of L.ents) if (e.k === 'ghost' && e.show >= 40) {
      const m = e.big ? 10 : 6;
      if (b.x < e.x + e.w - m && b.x + b.w > e.x + m && b.y < e.y + e.h - m && b.y + b.h > e.y + m) return true;
    }
    return false;
  }
  // 모래늪에 머리까지 잠겼는지
  function sunk(L, b) {
    const c = b.x + b.w / 2;
    for (const e of L.ents) if (e.k === 'qs' && c > e.x && c < e.x + e.w && b.y > e.y + 8) return true;
    return false;
  }
  // 굴러오는 바위에 닿았는지 (둥근 바위라 가장자리는 봐준다)
  function crushed(L, b) {
    for (const e of L.ents) if (e.k === 'rock' && e.st === 1 && b.x < e.x + e.w - 12 && b.x + b.w > e.x + 12 && b.y < e.y + e.h - 12 && b.y + b.h > e.y + 12) return true;
    return false;
  }
  const alive = p => !p.dead && !p.in;
  // 모래바람을 막아 주는 것: 몸 가운데 높이에서 바람 쪽(오른쪽) SHL px 안에 있는 벽 · 바위 · 문 · 친구
  function shelter(sim, p) {
    const y = p.y + p.h / 2, x0 = p.x + p.w, x1 = x0 + SHL, ty = Math.floor(y / T);
    for (let tx = Math.floor((x0 + 0.5) / T); tx <= Math.floor(x1 / T); tx++) if (tileAt(sim.L, tx, ty) === 1) return true;
    for (const e of sim.L.ents) if (e.solid && e.h > 0 && e.x < x1 && e.x + e.w > x0 - 2 && e.y < y && e.y + e.h > y) return true;
    for (const q of sim.players) if (q !== p && alive(q) && q.x < x1 && q.x + q.w > x0 - 2 && q.y < y && q.y + q.h > y) return true;
    return false;
  }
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
    // 'all' = 이 뗏목의 도착 지점을 아직 못 넘은 친구 전원 (이미 건너간 친구는 세지 않는다).
    // 뗏목 끝에 걸쳐 서 있다가 건너편 땅에 먼저 발이 닿은 친구도 건넌 것으로 본다 (그 친구 때문에 뗏목이 되돌아가지 않게)
    if (need === 'all') return Math.max(1, sim.players.filter(p => !p.in && (p.ground === e || p.x + p.w <= e.x1 + e.w)).length);
    // 위로 가는 승강기: 아직 아래에 남은 친구 수보다 많이 요구하지 않는다 (마지막에 한두 명만 남아도 탈 수 있다)
    const cap = e && e.k === 'lift' && e.y1 < e.y0 ? Math.min(act, sim.players.filter(p => !p.in && p.y + p.h > e.y1 + 2).length) : act;
    if (need === 'half') return Math.max(1, Math.min(cap, Math.max(2, Math.min(e && e.k === 'box' ? 6 : 4, Math.ceil(sim.players.length / 2)))));
    return Math.max(1, Math.min(cap, need));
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
    return { tp: 0, bx: 0, id, isPlayer: true, x: L.spawn.x + (i % 6) * 10, y: L.spawn.y, w: PW, h: PH, vy: 0, ground: null, face: 1, inp: { l: 0, r: 0, j: 0 }, jprev: 0, jbuf: 0, coy: 0, dead: 0, in: false, cp: -1, mv: 0 };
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
    // 전등 줄 스위치: 새로 툭 칠 때마다 전등이 켜졌다 꺼졌다 (계속 닿아 있으면 한 번만)
    const sw = L.sw || (L.sw = {});
    for (const e of ents) if (e.k === 'pull') {
      const t = sim.players.some(p => alive(p) && overlap(p, e));
      if (e.cd > 0) e.cd--;
      if (t && !e.was && e.cd === 0) { sw[e.id] = !sw[e.id]; e.cd = 30; sim.ev.push('click'); }
      e.was = t;
    }
    for (const id in sw) if (sw[id]) on[id] = true;
    for (const e of ents) if (e.k === 'gate') {
      const want = (e.need.length && e.need.every(id => lit(on, id))) || e.alt.some(id => lit(on, id));
      if (want) e.open = Math.min(1, e.open + 0.07);
      else if (e.open > 0) {
        const nh = e.H * (1 - Math.max(0, e.open - 0.04)), r = { x: e.x, y: e.y, w: e.w, h: nh };
        if (!sim.players.some(p => alive(p) && overlap(p, r))) e.open = Math.max(0, e.open - 0.04);
      }
      e.h = e.H * (1 - e.open);
    }
    for (const e of ents) if ((e.k === 'wind' || e.k === 'tele' || e.k === 'belt' || e.k === 'pool' || e.k === 'flow') && (e.need.length || e.alt.length)) e.on = (e.need.length && e.need.every(id => on[id])) || e.alt.some(id => on[id]);
    // 밀물 수문: 발판을 밟는 동안 hi 까지 차오르고, 놓으면 lo 까지 빠진다
    for (const e of ents) if (e.k === 'pool' && e.hi !== e.lo) { const t = e.on ? e.hi : e.lo, d = t - e.top; e.top += Math.sign(d) * Math.min(TIDE, Math.abs(d)); e.y = e.top; }
    // 승강기 · 뗏목
    for (const e of ents) if (e.k === 'lift') {
      e.cnt = sim.players.filter(p => alive(p) && rides(p, e)).length;
      let fwd, sp, gx = null, gy = null;
      if (e.need === 'swing') {
        // 흔들리는 샹들리에: 틱으로 정해진 자리로 (밑에 친구가 끼어 있으면 그동안 내려가지 못하고, 비키면 따라잡는다)
        [gx, gy] = swingAt(e, sim.tick); sp = 40; e.rq = 0;
      } else if (e.need === 'auto') {
        // 왕복 우주선: 끝에 닿으면 pause틱 쉬었다가 돌아간다
        const at = Math.abs(e.x - (e.go ? e.x1 : e.x0)) < 0.01 && Math.abs(e.y - (e.go ? e.y1 : e.y0)) < 0.01;
        if (at && ++e.hw >= e.pause) { e.go = !e.go; e.hw = 0; }
        fwd = e.go; sp = e.sp; e.rq = 0;
      } else if (e.need === 'cap') {
        // 용암 돌: 정원을 넘으면 넘은 만큼 빨리 가라앉고, 내리면 다시 떠오른다
        e.rq = capOf(sim.players.length);
        const over = Math.min(4, e.cnt - e.rq);
        fwd = over > 0; sp = fwd ? e.sp * over : 1;
      } else {
        e.rq = needOf(sim, e.need, e);
        // 도착한 뒤에는 누가 타고 있는 동안 그 자리에 머문다 (먼저 내린 친구 때문에 남은 친구가 도로 실려 가지 않게)
        const atEnd = Math.abs(e.x - e.x1) < 0.01 && Math.abs(e.y - e.y1) < 0.01;
        fwd = e.cnt >= e.rq || (atEnd && e.cnt > 0); sp = fwd ? e.sp : e.sp * 0.6;
      }
      const tx = gx != null ? gx : fwd ? e.x1 : e.x0, ty = gy != null ? gy : fwd ? e.y1 : e.y0;
      const rx = tx - e.x, ry = ty - e.y, dist = Math.hypot(rx, ry), kk = dist > sp ? sp / dist : 1;   // 비스듬한 길도 곧게 간다
      const dx = rx * kk, dy = ry * kk;
      if (dx) { e.x += dx; carry(sim, e, dx, 0); }
      if (dy < 0) {
        e.y += dy; carry(sim, e, 0, dy);
        for (const p of sim.players) if (alive(p) && overlap(p, e) && p.y + p.h < e.y + e.h) { p.y = e.y - p.h; p.vy = Math.min(p.vy, 0); }
      } else if (dy > 0) {
        const r = { x: e.x, y: e.y + dy, w: e.w, h: e.h };
        if (!sim.players.some(p => alive(p) && overlap(p, r) && p.y + p.h > e.y + e.h)) { e.y += dy; carry(sim, e, 0, dy); }
      }
    }
    // 사라지는 구름
    for (const e of ents) if (e.k === 'cloud') {
      if (e.gone > 0) {
        if (--e.gone === 0) {   // 다시 생길 자리에 친구가 있으면 비킬 때까지 기다린다
          const r = { x: e.x, y: e.y, w: e.w, h: e.H };
          if (sim.players.some(p => alive(p) && overlap(p, r))) e.gone = 1; else { e.h = e.H; e.t = 0; }
        }
        continue;
      }
      if (sim.players.some(p => alive(p) && rides(p, e))) { if (++e.t >= e.life) { e.gone = e.back; e.h = 0; sim.ev.push('poof'); } }
      else e.t = Math.max(0, e.t - 3);
    }
    // 상자
    for (const e of ents) if (e.k === 'box') {
      const rq = needOf(sim, e.need, e), pr = pushers(sim, e, 1), pl = pushers(sim, e, -1);
      e.cnt = Math.max(pr, pl); e.rq = rq;
      const dx = pr >= rq && pl < rq ? 2 : pl >= rq && pr < rq ? -2 : 0;
      if (dx) { const mx = moveX(sim, e, dx); if (mx) carry(sim, e, mx, 0); }
      const bt = ents.find(b => b.k === 'belt' && Math.abs(e.y + e.h - b.y) < 0.5 && e.x < b.x + b.w && e.x + e.w > b.x);
      if (bt) { const mx = moveX(sim, e, (bt.on ? -bt.dir : bt.dir) * BOXBELT); if (mx) carry(sim, e, mx, 0); }
      e.vy = Math.min(e.vy + GRAV, MAXFALL);
      if (moveY(sim, e, e.vy).hit) e.vy = 0;
    }
    // 불기둥: 0 = 쉼, 1 = 연기(곧 뿜음), 2 = 뿜는 중
    for (const e of ents) if (e.k === 'vent') {
      const mx = e.x + e.w / 2, by = e.y + e.h;
      const plug = ents.some(b => b.k === 'box' && b.x < mx && b.x + b.w > mx && b.y + b.h > by - 30 && b.y < by);
      if (plug || e.off.some(id => on[id])) { e.st = 0; e.age = 0; e.cool = Math.max(e.cool, plug ? 150 : 45); }   // 꺼졌다가 다시 뿜기 전에는 한동안 연기만 난다
      else if (e.cool > 0) { e.cool--; e.st = 1; e.age = 0; }
      else if (!e.per) { e.st = 2; e.age++; }
      else { const c = (sim.tick + e.ph) % e.per; e.st = c < e.dur ? 2 : c >= e.per - 45 ? 1 : 0; e.age = e.st === 2 ? e.age + 1 : 0; }
    }
    for (const e of ents) if (e.k === 'jelly' && e.sq > 0) e.sq--;
    // 유령: 정해진 길을 둥실둥실. 등불 · 전등에 숨었다가 다시 나타날 때는 40틱 동안 흐릿해서 닿아도 괜찮다
    for (const e of ents) if (e.k === 'ghost') {
      [e.x, e.y] = ghostAt(e, sim.tick);
      if (e.off.some(id => lit(on, id))) e.show = 0; else if (e.show < 40) e.show++;
    }
    // 모래바람: 0 = 잠잠, 1 = 곧 분다, 2 = 부는 중 · 굴러오는 바위
    for (const e of ents) if (e.k === 'storm') { const c = (sim.tick + e.ph) % e.per; e.st = c >= e.per - e.dur ? 2 : c >= e.per - e.dur - WARN ? 1 : 0; }
    for (const e of ents) if (e.k === 'rock') [e.x, e.y, e.st] = rockAt(e, sim.tick);
    // 플레이어 (아래쪽부터: 밑에 있는 친구가 먼저 움직여야 위에 탄 친구를 태우고 간다)
    const order = sim.players.slice().sort((a, b) => b.y - a.y);
    for (const p of order) {
      if (p.in) continue;
      if (p.dead) {
        if (--p.dead === 0) { const c = p.cp >= 0 ? L.cps[p.cp] : L.spawn; p.x = c.x; p.y = c.y; p.vy = 0; p.bx = 0; p.ground = null; sim.ev.push('re:' + p.id); }
        continue;
      }
      const dir = (p.inp.r ? 1 : 0) - (p.inp.l ? 1 : 0);
      if (dir) p.face = dir;
      p.mv = dir;
      if (p.jbuf > 0) p.jbuf--;
      if (p.inp.j && !p.jprev) p.jbuf = 7;
      p.jprev = p.inp.j;
      if (p.ground) p.coy = 6; else if (p.coy > 0) p.coy--;
      const pc = p.x + p.w / 2, lg = ents.some(e => e.k === 'lowg' && pc > e.x && pc < e.x + e.w && p.y + p.h > e.y && p.y < e.y + e.h);
      // 땅을 딛고 있으면 발밑이 컨베이어인지 · 캐러멜인지 본다. 컨베이어에서 뛰면 그 빠르기(bx)를 지닌 채 날아간다
      const onT = (k, f) => p.ground === 'tile' && ents.find(e => e.k === k && Math.abs(p.y + p.h - e.y) < 0.5 && f(e));
      const bt = onT('belt', e => p.x < e.x + e.w && p.x + p.w > e.x), gu = onT('goo', e => pc > e.x && pc < e.x + e.w);
      if (p.ground) p.bx = bt ? (bt.on ? -bt.dir : bt.dir) * BELT : 0;
      // 바닷물 속(몸 가운데가 물 아래): 점프할 때마다 헤엄쳐 오르고, 물 위 가까이에서 뛰면 물 밖으로 펄쩍
      const pw = ents.find(e => e.k === 'pool' && pc > e.x && pc < e.x + e.w && p.y + p.h / 2 > e.top);
      if (p.sc > 0) p.sc--;
      // 모래늪 속(발이 겉면 아래): 느릿느릿 빠지고, 점프할 때마다 톡 튀어 오른다
      const qz = !pw && ents.find(e => e.k === 'qs' && pc > e.x && pc < e.x + e.w && p.y + p.h > e.y + 2);
      if (p.qc > 0) p.qc--;
      if (pw) { if (p.vy >= -SWIM) p.bx = 0; if (p.jbuf > 0 && !(p.sc > 0)) { const out = p.y + p.h / 2 - pw.top < SURF, f0 = out && ents.find(e => e.k === 'flow' && pc > e.x && pc < e.x + e.w); if (f0) p.bx = (f0.on ? -f0.dir : f0.dir) * FLOW; p.vy = out ? -JUMP : -SWIM; p.jbuf = 0; p.coy = 0; p.sc = 12; sim.ev.push((out ? 'jump:' : 'swim:') + p.id); } }
      else if (qz && p.jbuf > 0 && !(p.qc > 0)) { p.vy = -QJUMP; p.jbuf = 0; p.coy = 0; p.qc = 14; sim.ev.push('sand:' + p.id); }
      else if (p.jbuf > 0 && p.coy > 0) { p.vy = lg ? -LJUMP : gu ? -GJUMP : -JUMP; p.jbuf = 0; p.coy = 0; sim.ev.push('jump:' + p.id); }
      const wd = ents.find(e => e.k === 'wind' && e.on && pc > e.x + 4 && pc < e.x + e.w - 4 && p.y + p.h > e.y && p.y < e.y + e.h);
      // 바람 기둥 안에서는 둥실 떠오른다 (꼭대기에 가까울수록 천천히: 거기서 둥둥 머문다). 저중력에서는 천천히 떨어진다
      p.vy = wd ? Math.max(p.vy - 0.9, -Math.min(7, 1.5 + (p.y + p.h - wd.y) / 8))
        : pw ? (p.vy < -SWIM ? p.vy + GRAV : p.vy > SINK ? Math.max(SINK, p.vy - 1.5) : Math.min(p.vy + SGRAV, SINK))   // 펄쩍 뛰어오를 때는 물 밖과 같은 중력
        : qz ? (p.vy < 0 ? p.vy + GRAV : p.vy > QSINK ? Math.max(QSINK, p.vy - QDEC) : Math.min(p.vy + GRAV, QSINK))
        : lg ? (p.vy > LMAX ? Math.max(LMAX, p.vy - 1) : Math.min(p.vy + LGRAV, LMAX)) : Math.min(p.vy + GRAV, MAXFALL);
      if (dir) { const mx = moveX(sim, p, dir * SPEED * (pw ? SWX : qz ? QSX : gu ? GSPEED : 1)); if (mx) carry(sim, p, mx, 0); }
      const fl = pw && !p.bx && ents.find(e => e.k === 'flow' && pc > e.x && pc < e.x + e.w);
      if (fl) { const mx = moveX(sim, p, (fl.on ? -fl.dir : fl.dir) * FLOW); if (mx) carry(sim, p, mx, 0); }
      if (p.bx) { const mx = moveX(sim, p, p.bx); if (mx) carry(sim, p, mx, 0); }
      if (ents.some(e => e.k === 'storm' && e.st === 2 && pc > e.x && pc < e.x + e.w) && !shelter(sim, p)) { const mx = moveX(sim, p, -STORM); if (mx) carry(sim, p, mx, 0); }
      p.ground = null;
      const r = moveY(sim, p, p.vy);
      if (r.hit && p.vy > 0 && r.hit.k === 'jelly') {   // 젤리에 내려앉으면 퐁! (점프를 누르고 있으면 더 높이)
        p.vy = -(p.inp.j ? JBH : JB); p.coy = 0; p.jbuf = 0; r.hit.sq = 10; sim.ev.push('boing:' + p.id);
      } else if (r.hit) { if (p.vy > 0) p.ground = r.hit; p.vy = 0; }
      if (p.y > ROWS * T + 120 || tileSpike(L, p) || burnt(L, p) || haunted(L, p) || sunk(L, p) || crushed(L, p)) { kill(sim, p); continue; }
      if (p.ground) for (let i = L.cps.length - 1; i > p.cp; i--) if (p.x >= L.cps[i].x) { p.cp = i; break; }
      if (p.tp > 0) p.tp--;
      else for (const e of ents) if (e.k === 'tele' && e.on && Math.abs(p.x + p.w / 2 - (e.x + e.w / 2)) < 14 && p.y + p.h > e.y + 8 && p.y < e.y + e.h) {
        const ox = e.ox + (e.w - p.w) / 2, oy = e.oy + e.h - p.h, r = { x: ox, y: oy, w: p.w, h: p.h };
        if (sim.players.some(q => q !== p && alive(q) && overlap(q, r)) || tileSolid(L, ox, oy, p.w, p.h)) break;   // 나가는 자리가 비면 간다
        for (const q of sim.players) if (q.ground === p) q.ground = null;
        p.x = ox; p.y = oy; p.vy = 0; p.bx = 0; p.ground = null; p.tp = 30; sim.ev.push('tele:' + p.id);
        break;
      }
      for (const e of ents) {
        if (e.k === 'key' && !e.used && !e.holder && overlap(p, e)) { e.holder = p.id; sim.ev.push('key'); }
        if (e.k === 'door') {
          const atDoor = p.x < e.x + e.w + 24 && p.x + p.w > e.x - 24 && p.y + p.h <= e.y + e.h + 2 && p.y + p.h > e.y - 14 * T;
          if (!e.open && atDoor && ents.some(k => k.k === 'key' && k.holder === p.id)) {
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
        case 'vent': return o.st;
        case 'cloud': return o.gone ? 0 : 1 + Math.min(9, Math.floor(o.t * 10 / o.life));
        case 'wind': case 'tele': case 'belt': case 'flow': return o.on ? 1 : 0;
        case 'pool': return Math.round(o.top);
        case 'storm': return o.st;
        case 'rock': return [Math.round(o.x), Math.round(o.y), o.st];
        case 'jelly': return o.sq > 0 ? 1 : 0;
        case 'ghost': return [Math.round(o.x), Math.round(o.y), o.show >= 40 ? 2 : o.show > 0 ? 1 : 0];
        case 'pull': return (sim.L.sw && sim.L.sw[o.id] ? 1 : 0) | (o.cd > 18 ? 2 : 0);
      }
      return 0;
    });
    const ev = sim.ev; sim.ev = [];
    return { p, e, tk: sim.tick, d: sim.deaths, ev };
  }

  return { T, PW, PH, ROWS, GROUND, JUMP, SPEED, COUNT: STAGES.length, MAXP: 12, WORLDS, capOf, worldOf, ghostAt, swingAt, rockAt, build, createSim, setInput, addPlayer, removePlayer, step, snapshot, tileAt };
});
