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
  // 칸: 1 = 벽 · 바닥, 2 = 바닥 가시(물), 3 = 천장 고드름 (밑에서 뛰거나 높이 쌓으면 아이쿠)
  function fill(L, x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) L.tiles[y][x] = v; }
  const box = (L, tx, need, ty) => L.ents.push({ k: 'box', solid: true, x: tx * T, y: ((ty == null ? GROUND : ty) - 2) * T, w: 96, h: 96, need, vy: 0, cnt: 0 });
  const plate = (L, tx, id, ty) => L.ents.push({ k: 'plate', x: tx * T + 4, y: (ty == null ? GROUND : ty) * T - 8, w: T - 8, h: 8, id, on: false });
  const gate = (L, tx, ty0, ty1, need, alt) => L.ents.push({ k: 'gate', solid: true, x: tx * T, y: ty0 * T, w: T, H: (ty1 - ty0 + 1) * T, h: (ty1 - ty0 + 1) * T, open: 0, need, alt });
  const lift = (L, tx, ty, wt, tx1, ty1, need, sp) => L.ents.push({ k: 'lift', solid: true, x: tx * T, y: ty * T, w: wt * T, h: 20, x0: tx * T, y0: ty * T, x1: tx1 * T, y1: ty1 * T, need, sp, cnt: 0, rq: 1 });
  const key = (L, tx, ty) => L.ents.push({ k: 'key', x: tx * T + 10, y: ty * T + 10, w: 28, h: 32, hx: tx * T + 10, hy: ty * T + 10, holder: 0, used: false });
  const door = (L, tx, ty) => L.ents.push({ k: 'door', x: tx * T, y: ((ty == null ? GROUND : ty) - 2) * T, w: T, h: 2 * T, open: false, cnt: 0 });
  const cp = (L, tx, ty) => L.cps.push({ x: tx * T, y: (ty == null ? GROUND : ty) * T - PH });

  const gap = (L, x0, x1, y0) => fill(L, x0, y0 == null ? GROUND : y0, x1, ROWS - 1, 0);   // 건물 사이 낭떠러지 (떨어지면 아이쿠)

  // 인원수에 맞춰 커지는 것들 (2~12명)
  const rideW = (n, w) => Math.max(w, Math.ceil(n * 0.9));         // 다 같이 타는 뗏목 · 곤돌라 너비(칸)
  const elevW = n => n <= 5 ? 3 : n <= 8 ? 4 : 5;                  // 승강기 너비(칸)
  const elevNeed = n => n <= 5 ? 2 : n <= 8 ? 3 : 4;               // 승강기에 같이 타야 하는 인원

  // 테마: 스테이지를 앞에서부터 n개씩 묶는다
  const WORLDS = [{ id: 'forest', name: '숲', icon: '🌲', n: 5 }, { id: 'city', name: '도시', icon: '🏙️', n: 5 }, { id: 'snow', name: '설산', icon: '❄️', n: 5 }];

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
      // 도착한 뒤에는 누가 타고 있는 동안 그 자리에 머문다 (먼저 내린 친구 때문에 남은 친구가 도로 실려 가지 않게)
      const atEnd = Math.abs(e.x - e.x1) < 0.01 && Math.abs(e.y - e.y1) < 0.01;
      const fwd = e.cnt >= e.rq || (atEnd && e.cnt > 0), tx = fwd ? e.x1 : e.x0, ty = fwd ? e.y1 : e.y0, sp = fwd ? e.sp : e.sp * 0.6;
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
      }
      return 0;
    });
    const ev = sim.ev; sim.ev = [];
    return { p, e, tk: sim.tick, d: sim.deaths, ev };
  }

  return { T, PW, PH, ROWS, GROUND, JUMP, SPEED, COUNT: STAGES.length, MAXP: 12, WORLDS, worldOf, build, createSim, setInput, addPlayer, removePlayer, step, snapshot, tileAt };
});
