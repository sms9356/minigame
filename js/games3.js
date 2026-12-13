'use strict';
// ───────── 미니게임 3탄: 종이비행기 · 딱지치기 · 창던지기 (v2.7) ─────────
// games.js 와 같은 규칙: make(E) → { score, dead, fin, update(inp), draw(g, others), ghost() }
// 난수는 E.rng 만 쓰고, 플레이어의 조작과 상관없이 같은 순서로 뽑는다 (모두에게 같은 판).

// 21 ─ 종이비행기 ──────────────────────────────────────────
function paperPlane(g, x, y, pitch, a) {
  g.save(); g.translate(x, y); g.rotate(-pitch); if (a != null) g.globalAlpha *= a;
  g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = OL;
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(32, 0); g.lineTo(-26, -14); g.lineTo(-16, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#D6E4F5'; g.beginPath(); g.moveTo(32, 0); g.lineTo(-16, 0); g.lineTo(-26, 10); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
GAMES.push({
  id: 'plane', name: '종이비행기', icon: '✈️', color: '#9BD4FF', unit: 'm', stars: [350, 700, 1100], cap: 60, isNew: true,
  how: '화살표가 오르내릴 때 눌러 종이비행기를 날려요. 날아가는 동안 누르고 있으면 위로, 떼면 아래로! 하얀 상승 기류를 타고 나무와 새를 피해 멀리 보내요. 멀리 갈수록 새 떼·연·먹구름이 나타나 어려워져요! 3번 날린 거리를 모두 더해요.',
  ctl: '누르기 = 날리기 / 누르고 있기 = 위로',
  make(E) {
    const R = E.rng, N = 3, GY = 600, Y0 = 452, PX = 330, M = 10, END = 30000;
    // 멀리 갈수록 장애물이 늘어나는 구간 (px, 10px = 1m)
    const ZB = 1500, ZK = 2500, ZS = 4000, ZF = 5500;
    const ZONES = [[ZB, '150m! 새가 많아져요'], [ZK, '250m! 연이 나타나요 — 연줄 위로!'], [ZS, '400m! 먹구름 아래는 쑥 가라앉아요'], [ZF, '550m! 새 떼가 몰려와요']];
    const worlds = [];
    for (let k = 0; k < N; k++) {
      const ups = [], trees = [], birds = [], kites = [], storms = [];
      let x = 420; while (x < END) { x += 420 + R() * 560; ups.push({ x, w: 130 + R() * 70 }); }
      x = 650; while (x < END) { x += 380 + R() * 620; trees.push({ x, h: 60 + R() * 110 + Math.min(60, x / 200) }); }
      x = 1100; while (x < END) { x += x > ZB ? 300 + R() * 450 : 520 + R() * 760; birds.push({ x, y: 150 + R() * 280, ph: R() * 6 }); }
      x = ZK; while (x < END) { x += 650 + R() * 650; kites.push({ x, y: 190 + R() * 170, ax: x + 90 + R() * 70, ph: R() * 6, col: ['#FF6B6B', '#FFD43B', '#845EF7', '#20C997'][Math.floor(R() * 4)] }); }
      x = ZS; while (x < END) { x += 700 + R() * 700; storms.push({ x, w: 170 + R() * 90 }); }
      x = ZF; while (x < END) { x += 900 + R() * 600; const fy = 170 + R() * 220, fp = R() * 6; for (const [dx, dy] of [[0, 0], [46, -34], [46, 34]]) birds.push({ x: x + dx, y: fy + dy, ph: fp }); }
      worlds.push({ ups, trees, birds, kites, storms });
    }
    let n = 0, ph = 0, pt = 0, t = 0, x = 0, y = Y0, v = 0, p = 0, aim = 0.3, total = 0, res = [], msg = '', msgCol = '#fff', crash = '', cam = -PX, inUp = false, inStorm = false, zone = 0, zoneT = 0;
    const birdAt = (b, ft) => [b.x - ft * 1.3, b.y + Math.sin(ft * 0.06 + b.ph) * 22];
    const kiteAt = (k, tt) => [k.x + Math.sin(tt * 0.03 + k.ph) * 14, k.y + Math.sin(tt * 0.05 + k.ph) * 12];
    function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, u = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(px - ax - u * dx, py - ay - u * dy); }
    function land(self) {
      const d = Math.max(0, Math.round(x / M));
      res.push(d); total += d; ph = 2; pt = 0;
      if (crash) { msg = crash + ' ' + d + 'm'; msgCol = '#FFD9B0'; S.bad(); }
      else { msg = d + 'm 비행!'; msgCol = d >= 350 ? '#FFD93B' : '#fff'; if (d >= 350) S.perfect(); else S.good(); }
      FX.burst(PX, GY - 6, '#fff', 10);
    }
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) return;
        t++; pt++;
        const Wd = worlds[n];
        if (ph === 0) {
          aim = 0.1 + 0.62 * (0.5 - 0.5 * Math.cos(pt * 0.05));
          if (inp.pressed && pt > 15) { ph = 1; pt = 0; v = 9; p = aim; S.jump(); }
        } else if (ph === 1) {
          if (crash) { y += 5; x += 1.5; p = Math.max(-1.2, p - 0.08); if (y >= GY - 6) { y = GY - 6; land(this); } }
          else {
            p += inp.down ? 0.022 : -0.02; p = clamp(p, -0.65, 0.6);
            v += -Math.sin(p) * 0.12 + (6.5 - v) * 0.004;   // 내려가면 빨라지고 올라가면 느려진다, 평소엔 6.5로 돌아온다
            if (v < 3) p -= 0.04;                             // 너무 느리면 기수가 떨어진다
            v = clamp(v, 1.8, 14);
            let vx = Math.cos(p) * v, vy = -Math.sin(p) * v + 0.5;
            inUp = false;
            for (const u of Wd.ups) { if (u.x - u.w / 2 > x + 40) break; if (Math.abs(x - u.x) < u.w / 2) { vy -= 2.6 * Math.max(0.45, 1 - x / 12000); inUp = true; } }
            inStorm = false;
            for (const st of Wd.storms) { if (st.x - st.w / 2 > x + 40) break; if (Math.abs(x - st.x) < st.w / 2) { vy += 1.7; inStorm = true; } }
            while (zone < ZONES.length && x >= ZONES[zone][0]) { zone++; zoneT = 110; S.tick(); }
            x += vx; y += vy;
            if (y < 50) { y = 50; if (p > 0) p *= 0.5; }
            for (const tr of Wd.trees) { if (tr.x - 40 > x) break; if (Math.abs(x - tr.x) < 34 && y > GY - tr.h - 34) { crash = '나무에 걸렸어요!'; break; } }
            for (const b of Wd.birds) { const [bx, by] = birdAt(b, pt); if (bx - 40 > x) continue; if (Math.abs(x - bx) < 28 && Math.abs(y - by) < 20) { crash = '새와 쿵!'; break; } }
            if (!crash) for (const k of Wd.kites) {
              if (k.x - 60 > x) break; if (k.ax + 20 < x) continue;
              const [kx, ky] = kiteAt(k, t);
              if (Math.abs(x - kx) < 26 && Math.abs(y - ky) < 30) { crash = '연이랑 쿵!'; break; }
              if (segDist(x, y, kx, ky + 30, k.ax, GY) < 9) { crash = '연줄에 걸렸어요!'; break; }
            }
            if (crash) { S.hit(); FX.burst(PX, y, '#fff', 14); }
            if (y >= GY - 6) { y = GY - 6; land(this); }
          }
        } else if (pt >= 80) {
          n++;
          if (n >= N) { n = N - 1; this.fin = true; }
          else { ph = 0; pt = 0; x = 0; y = Y0; v = 0; p = 0; crash = ''; zone = 0; zoneT = 0; }
        }
        this.score = total + (ph === 1 ? Math.max(0, Math.round(x / M)) : 0);
        if (zoneT > 0) zoneT--;
        cam = x - PX;   // 던지는 자리도 화면 안에 보이게 (처음엔 음수)
      },
      draw(g, others) {
        const Wd = worlds[n], ft = ph === 1 ? pt : 0;
        sky(g, '#8FD3FF', '#E9F8FF'); clouds(g, cam * 0.12 + t * 0.2, 40);
        hills(g, cam * 0.3, 470, '#BFECAC', 40, 240); hills(g, cam * 0.55, 530, '#98DB7C', 26, 160);
        ground(g, GY, '#9BD77A', '#7ACC5A');
        // 거리 표시
        for (let m = Math.floor(cam / M / 10) * 10; m * M - cam < W + 20; m += 10) {
          const X = m * M - cam; if (X < -20 || m < 0) continue;
          g.fillStyle = OL; g.fillRect(X - 2, GY + 2, 4, m % 50 ? 12 : 22);
          if (m % 50 === 0) txt(g, m + 'm', X, GY + 46, 22, '#fff', 'center', OL, 5);
        }
        // 상승 기류
        for (const u of Wd.ups) {
          const X = u.x - cam; if (X + u.w < 0) continue; if (X - u.w > W) break;
          g.fillStyle = 'rgba(255,255,255,.26)'; g.fillRect(X - u.w / 2, 0, u.w, GY);
          g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4; g.lineCap = 'round';
          for (let k = 0; k < 7; k++) {
            const yy = GY - ((t * 3 + k * 86) % GY), xx = X + Math.sin(k * 2.1) * u.w * 0.25;
            g.beginPath(); g.moveTo(xx - 10, yy + 8); g.lineTo(xx, yy); g.lineTo(xx + 10, yy + 8); g.stroke();
          }
        }
        // 먹구름 (하강 기류)
        for (const st of Wd.storms) {
          const X = st.x - cam; if (X + st.w < 0) continue; if (X - st.w > W) break;
          g.fillStyle = 'rgba(70,80,110,.18)'; g.fillRect(X - st.w / 2, 90, st.w, GY - 90);
          g.strokeStyle = 'rgba(90,110,160,.55)'; g.lineWidth = 3; g.lineCap = 'round';
          for (let k = 0; k < 9; k++) { const rx = X - st.w / 2 + 12 + ((k * 37) % (st.w - 24)), ry = 110 + ((t * 7 + k * 61) % (GY - 130)); g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 4, ry + 18); g.stroke(); }
          g.fillStyle = '#7C849E'; g.strokeStyle = OL; g.lineWidth = 4;
          for (const [dx, dy, r] of [[-st.w * 0.3, 78, 34], [0, 64, 44], [st.w * 0.3, 80, 32]]) { ell(g, X + dx, dy, r * 1.3, r); g.fill(); g.stroke(); }
          g.fillStyle = '#7C849E'; ell(g, X, 84, st.w * 0.48, 26); g.fill();
          if ((t + Math.floor(st.x)) % 150 < 6) { g.strokeStyle = '#FFE066'; g.lineWidth = 5; g.beginPath(); g.moveTo(X + 10, 104); g.lineTo(X - 6, 150); g.lineTo(X + 8, 150); g.lineTo(X - 10, 200); g.stroke(); }
          g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 4;
          for (let k = 0; k < 3; k++) { const yy = 140 + ((t * 2.4 + k * 140) % (GY - 160)); g.beginPath(); g.moveTo(X - 10, yy - 8); g.lineTo(X, yy); g.lineTo(X + 10, yy - 8); g.stroke(); }
        }
        // 연
        for (const k of Wd.kites) {
          const [kx, ky] = kiteAt(k, t), X = kx - cam, AX = k.ax - cam; if (AX < -40) continue; if (X > W + 60) break;
          g.strokeStyle = OL; g.lineWidth = 2.5; g.beginPath(); g.moveTo(X, ky + 30); g.quadraticCurveTo((X + AX) / 2 + 10, (ky + GY) / 2 + 20, AX, GY); g.stroke();
          g.fillStyle = '#C9A06B'; g.lineWidth = 3; rr(g, AX - 6, GY - 14, 12, 14, 3); g.fill(); g.stroke();
          g.save(); g.translate(X, ky); g.rotate(Math.sin(t * 0.05 + k.ph) * 0.15);
          g.fillStyle = k.col; g.lineWidth = 3.5; g.beginPath(); g.moveTo(0, -32); g.lineTo(24, 0); g.lineTo(0, 32); g.lineTo(-24, 0); g.closePath(); g.fill(); g.stroke();
          g.lineWidth = 2; g.beginPath(); g.moveTo(0, -32); g.lineTo(0, 32); g.moveTo(-24, 0); g.lineTo(24, 0); g.stroke();
          g.strokeStyle = OL; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 32); g.quadraticCurveTo(-10, 48, 4, 62); g.stroke();
          g.fillStyle = '#fff'; for (const ty of [44, 56]) { tri(g, -4 + (ty - 44) * 0.2, ty, 6, ty - 4, 6, ty + 4); g.fill(); }
          g.restore();
        }
        // 나무
        for (const tr of Wd.trees) {
          const X = tr.x - cam; if (X < -60) continue; if (X > W + 60) break;
          g.lineWidth = 4; g.strokeStyle = OL;
          g.fillStyle = '#9A6B44'; rr(g, X - 9, GY - tr.h + 10, 18, tr.h - 8, 6); g.fill(); g.stroke();
          g.fillStyle = '#4FB55B'; ell(g, X, GY - tr.h, 36, 34); g.fill(); g.stroke();
          g.fillStyle = '#6FD07A'; ell(g, X - 10, GY - tr.h - 10, 12, 9); g.fill();
        }
        // 새
        for (const b of Wd.birds) {
          const [bx, by] = birdAt(b, ft), X = bx - cam; if (X < -40 || X > W + 40) continue;
          const fl = Math.sin(t * 0.35 + b.ph) * 10;
          g.lineWidth = 3.5; g.strokeStyle = OL; g.fillStyle = '#5B6B8C';
          ell(g, X, by, 16, 10); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(X - 4, by - 2); g.lineTo(X - 2, by - 14 - fl); g.lineTo(X + 8, by - 2); g.closePath(); g.fill(); g.stroke();
          g.fillStyle = '#FFB020'; tri(g, X - 16, by - 2, X - 26, by + 1, X - 16, by + 4); g.fill(); g.stroke();
          g.fillStyle = '#fff'; ell(g, X - 8, by - 3, 3, 3); g.fill();
        }
        // 지난 기록 깃발
        res.forEach((d, i) => {
          const X = d * M - cam; if (X < -30 || X > W + 30) return;
          g.lineWidth = 3; g.strokeStyle = OL; g.beginPath(); g.moveTo(X, GY); g.lineTo(X, GY - 50); g.stroke();
          g.fillStyle = ['#FF8FB1', '#FFD93B', '#7FD1FF'][i]; tri(g, X, GY - 50, X + 26, GY - 42, X, GY - 34); g.fill(); g.stroke();
        });
        others.forEach(o => { const X = o.b - cam; if (X > -40 && X < W + 40) ghostChar(g, o, X, GY, { s: 0.5 }); });
        // 던지는 친구
        const CX = -46 - cam;
        if (CX > -80 && CX < W + 80) drawChar(g, CX, GY, E.ci, { face: ph === 1 && x < 200 ? 'h' : 'n', rot: ph === 1 && pt < 10 ? 0.2 : 0 });
        // 조준 화살표
        if (ph === 0) {
          const ax = 4 - cam, ay = Y0;
          g.save(); g.translate(ax, ay); g.rotate(-aim);
          g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 8; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(40, 0); g.lineTo(150, 0); g.stroke(); g.setLineDash([]);
          g.fillStyle = '#FFD93B'; g.strokeStyle = OL; g.lineWidth = 3.5; tri(g, 172, 0, 146, -14, 146, 14); g.fill(); g.stroke();
          g.restore();
        }
        paperPlane(g, x - cam + (ph === 0 ? 10 : 0), y, ph === 0 ? aim : p);
        if (ph === 1 && inUp && !crash) txt(g, '상승 기류!', x - cam, y - 40, 22, '#fff', 'center', OL, 5);
        else if (ph === 1 && inStorm && !crash) txt(g, '쑥…!', x - cam, y - 40, 22, '#C5D0FF', 'center', OL, 5);
        if (ph === 1 && zoneT > 0 && zone > 0) { g.save(); g.globalAlpha = Math.min(1, zoneT / 20); txt(g, ZONES[zone - 1][1], 640, 210, 38, '#FFD93B', 'center', OL); g.restore(); }
        txt(g, (n + 1) + ' / ' + N, 640, 60, 40, '#fff', 'center', OL);
        if (ph === 0) txt(g, '화살표 각도를 보고 눌러요!', 640, 150, 40, '#fff', 'center', OL);
        else if (ph === 2) txt(g, msg, 640, 150, 54, msgCol, 'center', OL);
        res.forEach((d, i) => txt(g, (i + 1) + '번째  ' + d + 'm', W - 30, 150 + i * 38, 26, '#fff', 'right', OL));
      },
      ghost() { return [n, Math.round(x)]; },
      dbg() { const Wd = worlds[n]; return { ph, pt, x, y, v, p, aim, n, crash, total, GY, ups: Wd.ups.filter(u => u.x > x - 200).slice(0, 3), trees: Wd.trees.filter(q => q.x > x - 50).slice(0, 3), kites: Wd.kites.map(k => { const [kx, ky] = kiteAt(k, t); return { x: kx, y: ky, ax: k.ax }; }).filter(q => q.ax > x - 20).slice(0, 2), storms: Wd.storms.filter(q => q.x + q.w > x - 20).slice(0, 2), birds: Wd.birds.map(b => birdAt(b, ph === 1 ? pt : 0)).filter(q => q[0] > x - 50).slice(0, 6) }; },
    };
  },
});

// 22 ─ 딱지치기 ──────────────────────────────────────────
function ddakji(g, x, y, s, col, back, flip) {
  // flip: 0 → 1 (뒤집히는 중), 위로 떠올랐다 내려온다
  const f = flip || 0, sy = Math.cos(Math.PI * f), lift = Math.sin(Math.PI * f) * 90;
  const w = 128 * s, h = 46 * s, show = sy >= 0 ? col : back;
  g.save(); g.translate(x, y - lift); g.scale(1, Math.max(0.06, Math.abs(sy)));
  g.lineWidth = 4; g.strokeStyle = OL; g.lineJoin = 'round';
  g.fillStyle = 'rgba(0,0,0,.25)'; rr(g, -w / 2, -h / 2 + 7, w, h, 8); g.fill();
  g.fillStyle = show; rr(g, -w / 2, -h / 2, w, h, 8); g.fill(); g.stroke();
  g.lineWidth = 2.5; g.strokeStyle = 'rgba(59,42,74,.55)';
  g.beginPath(); g.moveTo(-w / 2 + 6, -h / 2 + 4); g.lineTo(w / 2 - 6, h / 2 - 4); g.moveTo(w / 2 - 6, -h / 2 + 4); g.lineTo(-w / 2 + 6, h / 2 - 4); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.35)'; rr(g, -w / 2 + 8, -h / 2 + 5, w * 0.3, 7, 3); g.fill();
  g.restore();
}
GAMES.push({
  id: 'ddakji', name: '딱지치기', icon: '🟥', color: '#FF9E7A', unit: '장', stars: [5, 10, 16], cap: 60, isNew: true,
  how: '먼저 움직이는 표시가 상대 딱지의 끝자리에 올 때 눌러 칠 곳을 정하고, 힘 막대가 초록 칸에 올 때 한 번 더 눌러요. 끝을 세게 칠수록 잘 넘어가요! 상대가 바뀔수록 딱지가 무거워져요. 3번 실패하면 끝.',
  ctl: '누르기 = 칠 곳 정하기 → 힘 정하기',
  make(E) {
    const R = E.rng, CX = 640, GYd = 548, HALF = 64;
    const COLS = [['#FF6B6B', '#4DABF7'], ['#FFD43B', '#51CF66'], ['#845EF7', '#FF922B'], ['#20C997', '#F06595'], ['#4C6EF5', '#FAB005'], ['#E64980', '#12B886']];
    const L = [];
    for (let i = 0; i < 80; i++) {
      const c = COLS[Math.floor(R() * COLS.length)];
      L.push({ col: c[0], back: c[1], pc: 0.52 + R() * 0.32, pw: Math.max(0.1, 0.3 - i * 0.014), as: 0.045 + Math.min(i, 20) * 0.0035, gs: 0.017 + Math.min(i, 20) * 0.0013, need: Math.min(0.85, 0.5 + i * 0.025), opp: Math.floor(R() * NC), s: Math.min(1.25, 0.9 + i * 0.025) });
    }
    let lv = 0, hearts = 3, ph = 0, pt = 0, t = 0, ap = R() * 6, pos = 0, gv = 0, gd = 1, pow = 0, q = 0, ok = false, perfect = false, msg = '', msgCol = '#fff', combo = 0;
    const posQ = a => a > 1.08 ? 0 : a >= 0.68 && a <= 0.95 ? 1 : a < 0.68 ? Math.max(0, 1 - (0.68 - a) / 0.3) : 1 - (a - 0.95) / 0.13;
    const powQ = (v, Lv) => { const d = Math.abs(v - Lv.pc); return d <= Lv.pw / 2 ? 1 : Math.max(0, 1 - (d - Lv.pw / 2) / 0.12); };
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead) { pt++; return; }
        t++; pt++;
        const Lv = L[Math.min(lv, L.length - 1)];
        if (ph === 0) {
          ap += Lv.as; pos = Math.sin(ap) * 1.22;
          if (inp.pressed && pt > 12) { ph = 1; pt = 0; gv = 0; gd = 1; S.tick(); }
        } else if (ph === 1) {
          gv += Lv.gs * gd; if (gv >= 1) { gv = 1; gd = -1; } else if (gv <= 0) { gv = 0; gd = 1; }
          if (inp.pressed) {
            pow = gv; const a = Math.abs(pos), pq = posQ(a), wq = powQ(pow, Lv);
            q = pq * wq; ok = q >= Lv.need; perfect = ok && pq === 1 && Math.abs(pow - Lv.pc) < Lv.pw / 5;
            ph = 2; pt = 0; S.step();
          }
        } else if (ph === 2) {
          if (pt === 16) {
            const ix = CX + pos * HALF * Lv.s;
            FX.burst(ix, GYd, '#E8D2A8', 14, 7);
            if (ok) { S.perfect(); if (perfect) FX.burst(CX, GYd - 40, '#FFD93B', 22, 9); } else if (Math.abs(pos) > 1.08) S.bad(); else S.hit();
            if (ok) { combo++; msg = perfect ? '완벽해요! 딱지 획득!' : '넘어갔다! 딱지 획득!'; msgCol = '#FFD93B'; }
            else { combo = 0; msg = Math.abs(pos) > 1.08 ? '헛쳤어요!' : q >= Lv.need * 0.8 ? '아깝다! 조금만 더' : Math.abs(pos) < 0.68 ? '가운데는 잘 안 넘어가요' : '힘이 안 맞았어요'; msgCol = '#FFB3B3'; }
          }
          if (pt >= 30) { ph = 3; pt = 0; }
        } else if (ph === 3) {
          if (pt >= 64) {
            if (ok) { this.score++; lv++; }
            else { hearts--; if (hearts <= 0) { this.dead = true; return; } }
            ph = 0; pt = 0; ok = false; perfect = false;
          }
        }
      },
      draw(g, others) {
        const Lv = L[Math.min(lv, L.length - 1)];
        sky(g, '#9ED8FF', '#EAF8FF'); clouds(g, t * 0.25, 46);
        g.fillStyle = '#F2C6A0'; g.fillRect(0, 300, W, 120); g.fillStyle = OL; g.fillRect(0, 298, W, 4);
        for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#FFE3C2' : '#FFD3A6'; g.fillRect(i * 150, 318, 120, 70); g.lineWidth = 3; g.strokeStyle = OL; g.strokeRect(i * 150, 318, 120, 70); }
        g.fillStyle = '#E8C48E'; g.fillRect(0, 420, W, H - 420); g.fillStyle = OL; g.fillRect(0, 418, W, 4);
        g.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 16; i++) ell(g, (i * 211) % W, 460 + (i * 67) % 220, 30, 6);
        g.fill();
        others.forEach((o, k) => ghostChar(g, o, 44 + (k % 6) * 34, 706 - Math.floor(k / 6) * 18, { s: 0.55, noTag: true }));
        // 상대 친구
        drawChar(g, 1010, 610, Lv.opp, { flip: true, face: ph === 3 ? (ok ? 'o' : 'h') : 'n', rot: ph === 3 && ok ? -0.15 : 0 });
        // 나
        drawChar(g, 280, 610, E.ci, { face: ph === 3 ? (ok ? 'h' : 'd') : 'n', sy: ph === 2 && pt < 16 ? 1.08 : 1, rot: ph === 2 && pt < 16 ? 0.2 : 0 });
        // 상대 딱지
        const flipT = ph === 3 && ok ? Math.min(1, pt / 30) : 0;
        const wob = (ph === 3 && !ok && Math.abs(pos) <= 1.08) ? Math.sin(pt * 0.8) * Math.max(0, 1 - pt / 24) * 0.25 : 0;
        if (wob) { g.save(); g.translate(CX, GYd); g.rotate(wob); g.translate(-CX, -GYd); }
        ddakji(g, CX, GYd, Lv.s, Lv.col, Lv.back, flipT);
        if (wob) g.restore();
        // 칠 곳 표시
        const ix = CX + pos * HALF * Lv.s;
        if (ph <= 1) {
          g.strokeStyle = ph === 0 ? '#fff' : '#FFD93B'; g.lineWidth = 5;
          g.beginPath(); g.ellipse(ix, GYd, 18, 8, 0, 0, TAU); g.stroke();
          g.fillStyle = 'rgba(77,171,247,.42)'; g.strokeStyle = '#fff'; g.lineWidth = 2.5;
          for (const m of [-1, 1]) { rr(g, CX + m * HALF * Lv.s * 0.68 - (m < 0 ? HALF * Lv.s * 0.27 : 0), GYd - 30, HALF * Lv.s * 0.27, 60, 8); g.fill(); g.stroke(); }
        }
        // 내 딱지 (위에서 내리친다)
        if (ph <= 2) {
          const hy = ph === 2 ? lerp(270, GYd - 14, Math.min(1, pt / 16) ** 2) : 270 + Math.sin(t * 0.12) * 6;
          if (!(ph === 2 && pt >= 16)) ddakji(g, ix, hy, 0.8, '#FFF3BF', '#FFF3BF', 0);
        }
        // 힘 막대
        if (ph >= 1 && ph <= 2) {
          const bx = 860, by = 300, bh = 240;
          g.fillStyle = '#fff'; g.lineWidth = 4; g.strokeStyle = OL; rr(g, bx, by, 40, bh, 12); g.fill(); g.stroke();
          g.fillStyle = '#69DB7C'; g.fillRect(bx + 4, by + bh - (Lv.pc + Lv.pw / 2) * bh, 32, Lv.pw * bh);
          const v = ph === 1 ? gv : pow, yy = by + bh - v * bh;
          g.fillStyle = '#FF6B6B'; tri(g, bx - 4, yy, bx - 24, yy - 12, bx - 24, yy + 12); g.fill(); g.stroke();
          txt(g, '힘', bx + 20, by - 22, 26, '#fff', 'center', OL, 6);
        }
        txt(g, '상대 ' + (lv + 1), 640, 60, 40, '#fff', 'center', OL);
        txt(g, '♥'.repeat(Math.max(0, hearts)) + '♡'.repeat(3 - Math.max(0, hearts)), W - 30, 60, 40, '#FF6B8B', 'right', OL);
        if (combo >= 2 && ph !== 3) txt(g, combo + '연속!', W - 30, 108, 28, '#FFD93B', 'right', OL);
        if (ph === 0) txt(g, '파란 끝자리에 왔을 때 눌러요!', 640, 150, 40, '#fff', 'center', OL);
        else if (ph === 1) txt(g, '초록 칸에서 한 번 더!', 640, 150, 40, '#fff', 'center', OL);
        else if (ph === 3) txt(g, msg, 640, 150, 50, msgCol, 'center', OL);
      },
      ghost() { return [this.score, hearts]; },
      dbg() { const Lv = L[Math.min(lv, L.length - 1)]; return { ph, pt, pos, gv, gd, ap, as: Lv.as, gs: Lv.gs, pc: Lv.pc, pw: Lv.pw, need: Lv.need, lv, hearts, ok, q }; },
    };
  },
});

// 23 ─ 창던지기 ──────────────────────────────────────────
GAMES.push({
  id: 'javelin', name: '창던지기', icon: '🏹', color: '#FFC46B', unit: 'm', stars: [90, 160, 220], cap: 60, isNew: true,
  how: '버튼을 빠르게 연타해서 달려요. 하얀 선 앞 던지는 곳에 들어오면 길게 눌러 각도를 올리고, 손을 떼면 던져요. 선을 밟으면 파울! 3번 던진 거리를 모두 더해요.',
  ctl: '연타 = 달리기 / 길게 눌렀다 떼기 = 던지기',
  make(E) {
    const N = 3, ZONE = 1050, LINE = 1300, RX = 330, GYj = 590, M = 10, VMAX = 12;
    let n = 0, ph = 0, pt = 0, t = 0, x = 0, v = 0, ang = 8, jx = 0, jy = 0, jvx = 0, jvy = 0, res = [], total = 0, msg = '', msgCol = '#fff', cam = 0, run = 0, idle = 0;
    function reset() { ph = 0; pt = 0; x = 0; v = 0; ang = 8; idle = 0; cam = 0; }
    function foul() { res.push(0); ph = 3; pt = 0; msg = '파울! 선을 밟았어요'; msgCol = '#FF8A8A'; S.bad(); }
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) return;
        t++; pt++;
        if (ph === 0) {
          if (inp.pressed) {
            idle = 0;
            if (x < ZONE) { v = Math.min(VMAX, v + 0.9); S.step(); }
            else { ph = 1; pt = 0; ang = 8; S.tick(); }
          } else idle++;
          v *= x < ZONE ? 0.988 : 0.997;
          if (idle > 150) v = Math.max(v, 1.2);   // 가만히 있으면 천천히 걸어간다
          x += v; run += v;
          if (x >= LINE) { x = LINE; foul(); }
        } else if (ph === 1) {
          ang = Math.min(80, ang + 1.9);
          v *= 0.997; x += v; run += v;
          if (x >= LINE) { x = LINE; foul(); }
          else if (!inp.down) {
            const s = v * 2.05, a = ang * Math.PI / 180;
            jx = x + 14; jy = GYj - 78; jvx = s * Math.cos(a); jvy = -s * Math.sin(a);
            ph = 2; pt = 0; S.jump();
          }
        } else if (ph === 2) {
          v *= 0.86; x = Math.min(LINE - 6, x + v);
          jvy += 0.6; jx += jvx; jy += jvy;
          if (jy >= GYj) {
            jy = GYj;
            const d = Math.max(0, Math.round((jx - LINE) / M));
            res.push(d); total += d; ph = 3; pt = 0;
            msg = d > 0 ? d + 'm!' : '선 앞에 떨어졌어요';
            msgCol = d >= 80 ? '#FFD93B' : d > 0 ? '#fff' : '#FFB3B3';
            if (d >= 80) { S.perfect(); FX.burst(jx - cam, GYj, '#FFD93B', 20, 8); } else if (d > 0) S.good(); else S.bad();
          }
        } else if (pt >= 80) {
          n++;
          if (n >= N) { n = N - 1; this.fin = true; } else reset();
        }
        this.score = total;
        const target = ph === 2 || (ph === 3 && res[res.length - 1] > 0) ? Math.max(x - RX, jx - 760) : x - RX;
        cam = lerp(cam, Math.max(0, target), ph >= 2 ? 0.12 : 0.5);
      },
      draw(g, others) {
        sky(g, '#86CCFF', '#E2F5FF'); clouds(g, cam * 0.1 + t * 0.2, 40);
        // 관중석
        const so = cam * 0.4;
        g.fillStyle = '#8E7BD6'; g.fillRect(0, 250, W, 150); g.fillStyle = OL; g.fillRect(0, 248, W, 4);
        for (let i = -1; i < 46; i++) { const sx = ((i * 29 - so) % (46 * 29) + 46 * 29) % (46 * 29) - 30; g.fillStyle = CHARS[((i % NC) + NC) % NC].body; ell(g, sx, 286 + (((i % 3) + 3) % 3) * 36 + Math.sin(t * 0.15 + i) * (ph === 2 ? 6 : 2), 14, 14); g.fill(); }
        g.fillStyle = '#3FA76A'; g.fillRect(0, 400, W, 40); g.fillStyle = OL; g.fillRect(0, 398, W, 4);
        g.fillStyle = '#7ACC5A'; g.fillRect(0, 440, W, H - 440);
        // 달리는 길
        const lx = LINE - cam;
        g.fillStyle = '#D9735B'; g.fillRect(-10, GYj - 40, Math.max(0, lx + 10), 64);
        g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(-10, GYj - 40, Math.max(0, lx + 10), 3); g.fillRect(-10, GYj + 21, Math.max(0, lx + 10), 3);
        // 던지는 곳
        const zx = ZONE - cam;
        g.fillStyle = 'rgba(255,240,170,.35)'; g.fillRect(zx, GYj - 40, LINE - ZONE, 64);
        txt(g, '던지는 곳', zx + (LINE - ZONE) / 2, GYj + 44, 20, '#fff', 'center', OL, 5);
        // 파울 라인
        g.fillStyle = '#fff'; g.fillRect(lx - 4, GYj - 46, 8, 76); g.lineWidth = 2; g.strokeStyle = OL; g.strokeRect(lx - 4, GYj - 46, 8, 76);
        // 거리 선
        for (let m = 10; m <= 140; m += 10) {
          const X = LINE + m * M - cam; if (X < -40 || X > W + 40) continue;
          g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(X - 2, GYj - 50, 4, 80);
          txt(g, m + 'm', X, GYj + 50, 22, '#fff', 'center', OL, 5);
        }
        // 지난 창
        res.forEach((d, i) => {
          if (d <= 0) return;
          const X = LINE + d * M - cam; if (X < -40 || X > W + 40) return;
          g.save(); g.translate(X, GYj); g.rotate(0.7); g.fillStyle = ['#FF8FB1', '#FFD93B', '#7FD1FF'][i]; g.lineWidth = 3; g.strokeStyle = OL; rr(g, -60, -4, 64, 8, 4); g.fill(); g.stroke(); g.restore();
        });
        others.forEach((o, k) => ghostChar(g, o, 44 + (k % 6) * 34, 706 - Math.floor(k / 6) * 18, { s: 0.55, noTag: true }));
        // 선수
        const px = x - cam, running = ph <= 1 && v > 0.4;
        drawChar(g, px, GYj, E.ci, { run: running ? run * 0.09 : null, face: ph === 3 ? (res[res.length - 1] > 0 ? 'h' : 'd') : (ph === 1 ? 'o' : 'n'), rot: ph === 1 ? -0.12 : (running ? 0.1 : 0) });
        // 창
        const spear = (sx, sy, a) => { g.save(); g.translate(sx, sy); g.rotate(a); g.lineWidth = 3; g.strokeStyle = OL; g.fillStyle = '#E9ECEF'; rr(g, -56, -3.5, 100, 7, 3); g.fill(); g.stroke(); g.fillStyle = '#868E96'; tri(g, 44, -6, 62, 0, 44, 6); g.fill(); g.stroke(); g.fillStyle = '#FF8FB1'; rr(g, -10, -4.5, 18, 9, 3); g.fill(); g.stroke(); g.restore(); };
        if (ph <= 1) {
          const a = ph === 1 ? -ang * Math.PI / 180 : -0.15;
          spear(px + 6, GYj - 74, a);
          if (ph === 1) {
            g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 5; g.beginPath(); g.arc(px + 6, GYj - 74, 92, -ang * Math.PI / 180, 0); g.stroke();
            txt(g, Math.round(ang) + '°', px + 110, GYj - 120, 28, '#FFD93B', 'left', OL, 6);
          }
        } else if (ph === 2 || (ph === 3 && res[res.length - 1] > 0)) spear(jx - cam, jy, ph === 2 ? Math.atan2(jvy, jvx) : 0.7);
        // 속도 막대
        if (ph <= 1) {
          g.fillStyle = 'rgba(59,42,74,.75)'; rr(g, 440, 650, 400, 34, 16); g.fill();
          g.fillStyle = v > 10 ? '#FFD93B' : '#69DB7C'; rr(g, 446, 656, 388 * clamp(v / VMAX, 0, 1), 22, 11); g.fill();
          txt(g, '속도', 430, 667, 22, '#fff', 'right', OL, 5);
        }
        txt(g, (n + 1) + ' / ' + N, 640, 60, 40, '#fff', 'center', OL);
        if (ph === 0) txt(g, x < ZONE ? '연타! 연타!' : '길게 눌러 각도를 올려요!', 640, 150, 44, '#fff', 'center', OL);
        else if (ph === 1) txt(g, '손을 떼면 던져요!', 640, 150, 44, '#FFD93B', 'center', OL);
        else if (ph === 3) txt(g, msg, 640, 150, 56, msgCol, 'center', OL);
        res.forEach((d, i) => txt(g, (i + 1) + '번째  ' + (d > 0 ? d + 'm' : '✕'), W - 30, 150 + i * 38, 26, d >= 80 ? '#FFD93B' : d > 0 ? '#fff' : '#FFB3B3', 'right', OL));
      },
      ghost() { return [n, total]; },
      dbg() { return { ph, pt, x, v, ang, jx, jy, n, total, ZONE, LINE }; },
    };
  },
});
