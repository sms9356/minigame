'use strict';
// ───────── 미니게임 2탄: 새 미니게임 10종 (v2.0) ─────────
// games.js 와 같은 규칙: make(E) → { score, dead, fin, update(inp), draw(g, others), ghost() }
// 난수는 E.rng 만 쓰고, 플레이어의 조작과 상관없이 같은 순서로 뽑는다 (모두에게 같은 판).

// 11 ─ 덩굴 그네 ──────────────────────────────────────────
GAMES.push({
  id: 'vine', name: '덩굴 그네', icon: '🌿', color: '#5FCB7B', unit: '점', stars: [5, 13, 25], cap: 60, isNew: true,
  how: '덩굴에 매달려 흔들리다가 손을 놓아 다음 덩굴로 날아가요. 덩굴 하나를 건너뛰면 3점! 한 덩굴에 너무 오래 매달리면 끊어져요.',
  ctl: '누르기 = 손 놓기',
  make(E) {
    const R = E.rng, G = 0.5, WATER = 640, A0 = 1.15, AMAX = 1.3, BOOST = 1.18, HOLD = 420;
    const vs = [{ x: 300, y: 110, L: 300 }];
    let idx = 0, th = -A0, om = 0, hang = true, px = 0, py = 0, vx = 0, vy = 0, cam = 0, t = 0, held = 0, deadT = 0, snap = false;
    function gen() {
      while (vs.length < idx + 7) {
        const n = vs.length, p = vs[n - 1], d = Math.min(1, n / 30);
        vs.push({ x: p.x + 350 + d * 80 + R() * (60 + d * 50), y: 90 + R() * 70, L: 255 + R() * 65 });
      }
    }
    gen();
    const pos = () => { const v = vs[idx]; px = v.x + v.L * Math.sin(th); py = v.y + v.L * Math.cos(th); };
    pos(); cam = px - 380;
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        cam += ((px - 380) - cam) * 0.1;
        if (this.dead) { deadT++; vy += G; px += vx; py += vy; return; }
        if (hang) {
          const v = vs[idx], k = G / v.L;
          om -= k * Math.sin(th); th += om;
          if (0.5 * om * om + k * (1 - Math.cos(th)) < k * (1 - Math.cos(A0))) om += (om >= 0 ? 1 : -1) * 0.0012; // 스스로 굴러 진폭 유지
          pos();
          if (++held > HOLD) { hang = false; snap = true; vx = v.L * om * Math.cos(th); vy = -v.L * om * Math.sin(th); S.bad(); FX.text(px - cam, py - 40, '뚝!', '#FF6B6B', 44); }
          else if (inp.pressed) { hang = false; vx = v.L * om * Math.cos(th) * BOOST; vy = -v.L * om * Math.sin(th) * BOOST; S.jump(); }
        } else {
          vy += G; px += vx; py += vy;
          if (!snap) for (let i = idx + 1; i <= idx + 3 && i < vs.length; i++) {
            const v = vs[i];
            if (Math.abs(px - v.x) <= 30 && py > v.y + 50 && py < v.y + v.L + 34) {
              const gain = i - idx, pts = gain * 2 - 1;
              this.score += pts;
              if (gain > 1) { S.perfect(); FX.text(px - cam, py - 60, '건너뛰기! +' + pts, '#FFD93B', 36); } else { S.good(); FX.text(px - cam, py - 60, '+1', '#fff', 32); }
              v.L = clamp(Math.hypot(px - v.x, py - v.y), 120, v.L + 34);
              th = Math.atan2(px - v.x, py - v.y);
              const om1 = Math.sqrt(Math.max(0, 2 * (G / v.L) * (Math.cos(th) - Math.cos(AMAX))));
              om = clamp((vx * Math.cos(th) - vy * Math.sin(th)) / v.L, -om1, om1);
              idx = i; hang = true; held = 0; gen(); pos();
              break;
            }
          }
          if (!hang && py > WATER) { this.dead = true; vy = -3; vx *= 0.3; S.hit(); FX.burst(px - cam, WATER, '#BFE9FF', 22, 8); }
        }
      },
      draw(g, others) {
        sky(g, '#BFF0C9', '#F1FFE0'); hills(g, cam * 0.15, 520, '#9ADB9A', 50, 300); hills(g, cam * 0.3, 580, '#6FC47A', 34, 190);
        // 나무 기둥(멀리)
        for (let i = 0; i < 7; i++) {
          const sx = (((i * 260 - cam * 0.5) % (W + 300)) + W + 300) % (W + 300) - 150;
          g.fillStyle = '#8C6A48'; g.fillRect(sx - 22, 0, 44, H); g.fillStyle = '#7A5A3C'; g.fillRect(sx + 6, 0, 10, H);
        }
        // 강
        g.fillStyle = '#4FB6E8'; g.fillRect(0, WATER, W, H - WATER);
        g.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 8; i++) { const sx = (((i * 190 - cam * 0.8 + t * 0.6) % (W + 200)) + W + 200) % (W + 200) - 100; rr(g, sx, WATER + 22 + (i % 3) * 18, 70, 6, 3); g.fill(); }
        // 덩굴
        g.lineCap = 'round';
        vs.forEach((v, i) => {
          const sx = v.x - cam; if (sx < -400 || sx > W + 400) return;
          let ex = sx, ey = v.y + v.L;
          const mine = i === idx && hang;
          if (mine) { ex = px - cam; ey = py; }
          if (i === idx && snap) { ey = v.y + 90; }
          const shake = mine && held > HOLD - 150 ? Math.sin(t * 1.3) * 3 : 0;
          g.strokeStyle = OL; g.lineWidth = 11; g.beginPath(); g.moveTo(sx, -10); g.lineTo(sx, v.y); g.lineTo(ex + shake, ey); g.stroke();
          g.strokeStyle = mine && held > HOLD - 150 ? '#C98B5E' : '#4FAE4A'; g.lineWidth = 6; g.stroke();
          g.fillStyle = '#6FD45F'; g.strokeStyle = OL; g.lineWidth = 3;
          for (let k = 1; k <= 3; k++) { const f = k / 4, lx = lerp(sx, ex, f), ly = lerp(v.y, ey, f); ell(g, lx + (k % 2 ? 11 : -11), ly, 11, 6, k % 2 ? -0.5 : 0.5); g.fill(); g.stroke(); }
          if (!mine && !(i === idx && snap)) { g.fillStyle = '#FF9BB5'; ell(g, ex, ey + 6, 12, 12); g.fill(); g.stroke(); }
        });
        // 잎 지붕
        g.fillStyle = '#3FA34D'; for (let i = 0; i < 12; i++) { const sx = (((i * 130 - cam * 0.9) % (W + 260)) + W + 260) % (W + 260) - 130; ell(g, sx, 18 + (i % 3) * 14, 96, 54); g.fill(); }
        g.fillStyle = '#58BE5E'; for (let i = 0; i < 12; i++) { const sx = (((i * 130 + 60 - cam * 0.9) % (W + 260)) + W + 260) % (W + 260) - 130; ell(g, sx, 4 + (i % 2) * 12, 70, 36); g.fill(); }
        others.forEach(o => { const sx = o.a - cam; if (sx > -60 && sx < W + 60) ghostChar(g, o, sx, Math.min(o.b + 66, WATER + 30), { s: 0.72 }); });
        const sx = px - cam;
        if (hang) { g.strokeStyle = OL; g.lineWidth = 5; g.beginPath(); g.moveTo(sx - 12, py + 20); g.lineTo(sx, py); g.lineTo(sx + 12, py + 20); g.stroke(); }
        drawChar(g, sx, py + 78, E.ci, { face: this.dead ? 'd' : (hang ? (held > HOLD - 150 ? 'o' : 'n') : 'h'), rot: this.dead ? deadT * 0.2 : (hang ? -th * 0.7 : clamp(vx * 0.03, -0.5, 0.5)) });
        if (hang && (idx < 2 || E.assist) && !this.dead) {   // 처음 두 덩굴: 지금 놓으면 날아갈 길 (다음 덩굴에 닿으면 금색)
          const v0 = vs[idx], dots = [];
          let qx = px, qy = py, qvx = v0.L * om * Math.cos(th) * BOOST, qvy = -v0.L * om * Math.sin(th) * BOOST, hit = false;
          for (let f = 1; f <= 80 && !hit && qy <= WATER; f++) {
            qvy += G; qx += qvx; qy += qvy;
            for (let i = idx + 1; i <= idx + 3 && i < vs.length; i++) { const w = vs[i]; if (Math.abs(qx - w.x) <= 30 && qy > w.y + 50 && qy < w.y + w.L + 34) { hit = true; break; } }
            if ((f % 4 === 0 && f > 8) || hit) dots.push(qx, qy);
          }
          g.fillStyle = hit ? '#FFD93B' : 'rgba(255,255,255,.75)'; g.strokeStyle = OL; g.lineWidth = 2;
          for (let k = 0; k < dots.length; k += 2) { ell(g, dots[k] - cam, dots[k + 1], hit ? 7 : 5, hit ? 7 : 5); g.fill(); if (hit) g.stroke(); }
          if (hit && held <= HOLD - 150) txt(g, '지금!', sx, py - 40, 30, '#FFD93B', 'center', OL);
        }
        if (hang && held > HOLD - 150 && !this.dead) txt(g, '끊어진다!', sx, py - 34, 28, '#FF6B6B', 'center', '#fff');
      },
      ghost() { return [Math.round(px), Math.round(py)]; },
      dbg() { return { hang, th, om, px, py, idx, held, G, BOOST, WATER, vs: vs.slice(idx, idx + 4) }; },
    };
  },
});

// 12 ─ 쿵쿵 내려가기 ──────────────────────────────────────
GAMES.push({
  id: 'down', name: '쿵쿵 내려가기', icon: '🕳️', color: '#C9A06B', unit: '층', stars: [15, 35, 60], cap: 60, isNew: true,
  how: '바닥이 자꾸 올라와요! 구멍을 찾아 아래로, 또 아래로. 천장 가시에 닿으면 끝이에요.',
  ctl: '누르기 = 방향 바꾸기',
  make(E) {
    const R = E.rng, FH = 150, Y0 = 430, X0 = 64, X1 = W - 64, VX = 6.2, TH = 28;
    const fl = [];
    let x = 520, y = Y0, vy = 0, dir = 1, on = 0, scroll = 0, sp = 1.5, depth = 0, t = 0, deadT = 0, land = 0;
    const fy = i => Y0 + i * FH;
    function gen() {
      while (fl.length < depth + 14) {
        const n = fl.length, d = Math.min(1, n / 70), gw = 200 - d * 76;
        const f = { gx: n === 0 ? 860 : 100 + gw / 2 + R() * (W - 200 - gw), gw, gx2: null };
        const r2 = R(), p2 = R();
        if (n > 10 && r2 < 0.3) { const o = f.gx < W / 2 ? W / 2 + 80 + p2 * (W / 2 - 180 - gw / 2) : 100 + gw / 2 + p2 * (W / 2 - 180 - gw / 2); f.gx2 = o; }
        fl.push(f);
      }
    }
    gen();
    const inGap = (f, px) => Math.abs(px - f.gx) < f.gw / 2 - 14 || (f.gx2 != null && Math.abs(px - f.gx2) < f.gw / 2 - 14);
    return {
      score: 0, dead: false,
      update(inp) {
        t++; if (land > 0) land--;
        if (this.dead) { deadT++; return; }
        sp = 1.5 + Math.min(3.3, t / 1100); scroll += sp;
        if (inp.pressed) { dir = -dir; S.tick(); }
        x += dir * VX;
        if (x < X0) { x = X0; dir = 1; } if (x > X1) { x = X1; dir = -1; }
        if (on >= 0) { y = fy(on); if (inGap(fl[on], x)) { on = -1; vy = 2; } }
        if (on < 0) {
          vy = Math.min(15, vy + 0.9);
          const ny = y + vy, i = Math.max(0, Math.ceil((y - Y0 + 0.001) / FH));
          if (ny >= fy(i) && !inGap(fl[i], x)) { y = fy(i); on = i; vy = 0; land = 8; S.step(); }
          else y = ny;
        }
        const dn = Math.max(0, Math.floor((y - Y0) / FH));
        if (dn > depth) { depth = dn; this.score = depth; gen(); if (depth % 10 === 0) { S.coin(); FX.text(x, y - scroll - 110, '지하 ' + depth + '층!', '#FFD93B', 36); } }
        if (y - scroll > H - 96) scroll = y - (H - 96);
        if (y - scroll < 150) { this.dead = true; S.hit(); FX.burst(x, 90, '#FF6B6B', 18); }
      },
      draw(g, others) {
        sky(g, '#6B4A3A', '#3F2A2A');
        g.fillStyle = 'rgba(255,255,255,.06)';
        for (let i = 0; i < 26; i++) { const yy = (((i * 97 - scroll * 0.5) % (H + 80)) + H + 80) % (H + 80) - 40; ell(g, (i * 211) % W, yy, 26 + (i % 4) * 8, 16 + (i % 3) * 6); g.fill(); }
        const i0 = Math.max(0, Math.floor((scroll - Y0) / FH) - 1);
        for (let i = i0; i < i0 + 8 && i < fl.length; i++) {
          const f = fl[i], sy = fy(i) - scroll; if (sy > H + 10) break;
          const gaps = [[f.gx - f.gw / 2, f.gx + f.gw / 2]]; if (f.gx2 != null) gaps.push([f.gx2 - f.gw / 2, f.gx2 + f.gw / 2]);
          gaps.sort((a, b) => a[0] - b[0]);
          let cx = 0;
          const slab = (a, b) => {
            if (b - a < 4) return;
            g.fillStyle = '#B9814F'; rr(g, a, sy, b - a, TH, 9); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
            g.fillStyle = '#8BD46A'; rr(g, a + 3, sy + 3, b - a - 6, 8, 4); g.fill();
          };
          for (const [a, b] of gaps) { slab(cx - 12, a); cx = b; }
          slab(cx, W + 12);
          txt(g, 'B' + (i + 1), W - 20, sy + TH + 20, 20, 'rgba(255,255,255,.5)', 'right');
        }
        others.forEach(o => { const sy = fy(o.b) - scroll; if (sy > 120 && sy < H + 40) ghostChar(g, o, o.a, sy, { s: 0.7 }); });
        drawChar(g, x, y - scroll, E.ci, { face: this.dead ? 'd' : (on < 0 ? 'o' : 'n'), flip: dir < 0, run: on >= 0 && !this.dead ? t * 0.55 : null, sy: land > 0 ? 1 - land * 0.03 : 1, sx: land > 0 ? 1 + land * 0.03 : 1, rot: this.dead ? Math.min(1.4, deadT * 0.12) : 0 });
        // 천장 가시
        g.fillStyle = '#2E2030'; g.fillRect(0, 0, W, 34);
        g.fillStyle = '#C9CBDD'; g.strokeStyle = OL; g.lineWidth = 3;
        for (let sx = 0; sx < W; sx += 40) { tri(g, sx, 32, sx + 20, 78, sx + 40, 32); g.fill(); g.stroke(); }
        if (y - scroll < 260 && !this.dead && t % 20 < 12) txt(g, '위험!', x, y - scroll - 96, 26, '#FF6B6B', 'center', '#fff');
      },
      ghost() { return [Math.round(x), on >= 0 ? on : depth]; },
      dbg() { return { x, y, dir, on, scroll, depth, VX, f: fl[on >= 0 ? on : Math.max(0, Math.ceil((y - Y0 + 0.001) / FH))] }; },
    };
  },
});

// 13 ─ 펑펑 대포 ──────────────────────────────────────────
GAMES.push({
  id: 'cannon', name: '펑펑 대포', icon: '💥', color: '#FFB067', unit: '점', stars: [12, 25, 40], cap: 44, isNew: true,
  how: '40초 동안 위아래로 움직이는 대포로 풍선을 맞혀요. 황금 풍선 3점, 3번 연속이면 +1점. 까마귀를 맞히면 -2점!',
  ctl: '누르기 = 발사',
  make(E) {
    const R = E.rng, DUR = 40 * 60, CX = 150, CY = 592, GR = 0.36, V0 = 21, BC = ['#FF7FA8', '#7CC8FF', '#8BE04E', '#C9A7FF'];
    let t = 0, ph = 0, ang = 0.78, balls = [], tg = [], next = 30, cool = 0, combo = 0, recoil = 0;
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) return;
        if (++t >= DUR) { this.fin = true; return; }
        const k = t / DUR;
        ph += 0.042 + k * 0.03; ang = 0.78 + 0.56 * Math.sin(ph);
        if (cool > 0) cool--; if (recoil > 0) recoil--;
        if (inp.pressed && cool === 0 && balls.length < 3) {
          balls.push({ x: CX + Math.cos(ang) * 74, y: CY - Math.sin(ang) * 74, vx: Math.cos(ang) * V0, vy: -Math.sin(ang) * V0 });
          cool = 12; recoil = 8; S.pop(); FX.burst(CX + Math.cos(ang) * 84, CY - Math.sin(ang) * 84, '#fff', 6, 4);
        }
        if (--next <= 0) {
          const r = R(), kind = r < 0.13 + k * 0.1 ? 'c' : (r > 0.88 ? 'g' : 'b');
          tg.push({ x: W + 50, y: 120 + R() * 370, vx: -(2.2 + k * 2.4 + R() * 1.6), r: kind === 'g' ? 23 : 34, k: kind, p: R() * 6, c: Math.floor(R() * 4) });
          next = Math.max(24, 58 - k * 30) + R() * 20;
        }
        for (const o of tg) { o.x += o.vx; o.yy = o.y + Math.sin(t * 0.05 + o.p) * 14; }
        for (const b of balls) {
          b.vy += GR; b.x += b.vx; b.y += b.vy;
          for (const o of tg) {
            if (o.gone || Math.hypot(b.x - o.x, b.y - o.yy) > o.r + 13) continue;
            o.gone = true; b.gone = true;
            if (o.k === 'c') { combo = 0; this.score = Math.max(0, this.score - 2); S.bad(); FX.text(o.x, o.yy - 30, '-2', '#FF6B6B', 38); FX.burst(o.x, o.yy, '#444', 12); }
            else { combo++; const v = (o.k === 'g' ? 3 : 1) + (combo >= 3 ? 1 : 0); this.score += v; S.coin(); FX.text(o.x, o.yy - 30, '+' + v, '#FFD93B', 34); FX.burst(o.x, o.yy, o.k === 'g' ? '#FFD93B' : BC[o.c], 12); }
            break;
          }
          if (!b.gone && (b.x > W + 40 || b.y > H + 40)) { b.gone = true; combo = 0; }
        }
        balls = balls.filter(b => !b.gone); tg = tg.filter(o => !o.gone && o.x > -70);
      },
      draw(g, others) {
        sky(g, '#8ED8FF', '#FFF3DA'); clouds(g, t * 0.3, 60); hills(g, 0, 520, '#BFECAC', 44, 250); hills(g, 300, 566, '#98DB7C', 28, 170);
        ground(g, 620, '#E7BC8A', '#7ACC5A');
        for (const o of tg) {
          g.lineWidth = 4; g.strokeStyle = OL;
          if (o.k === 'c') {
            const fl = Math.sin(t * 0.5 + o.p) * 12;
            g.fillStyle = '#3A3A4A'; ell(g, o.x - 6, o.yy - 20, 13, 17 + fl * 0.4, -0.5); g.fill(); g.stroke(); ell(g, o.x + 14, o.yy - 18, 13, 17 - fl * 0.4, 0.5); g.fill(); g.stroke();
            ell(g, o.x, o.yy, 32, 24); g.fill(); g.stroke();
            g.fillStyle = '#FFB020'; tri(g, o.x - 30, o.yy - 6, o.x - 48, o.yy, o.x - 30, o.yy + 6); g.fill(); g.stroke();
            g.fillStyle = '#fff'; ell(g, o.x - 14, o.yy - 6, 6, 6); g.fill(); g.fillStyle = OL; ell(g, o.x - 15, o.yy - 5, 2.6, 2.6); g.fill();
          } else {
            g.lineWidth = 2.5; g.beginPath(); g.moveTo(o.x, o.yy + o.r); g.quadraticCurveTo(o.x + 8, o.yy + o.r + 22, o.x - 2, o.yy + o.r + 40); g.stroke();
            g.lineWidth = 4; g.fillStyle = o.k === 'g' ? '#FFD93B' : BC[o.c]; ell(g, o.x, o.yy, o.r * 0.88, o.r); g.fill(); g.stroke();
            g.fillStyle = 'rgba(255,255,255,.6)'; ell(g, o.x - o.r * 0.3, o.yy - o.r * 0.38, o.r * 0.2, o.r * 0.3, -0.4); g.fill();
            if (o.k === 'g') star(g, o.x, o.yy + 2, 10, '#fff', 0);
          }
        }
        // 조준 점선
        g.fillStyle = 'rgba(59,42,74,.35)';
        let ax = CX + Math.cos(ang) * 74, ay = CY - Math.sin(ang) * 74, avx = Math.cos(ang) * V0, avy = -Math.sin(ang) * V0;
        for (let i = 0; i < 16; i++) { avy += GR; ax += avx; ay += avy; if (i % 2 === 1) { ell(g, ax, ay, 5 - i * 0.18, 5 - i * 0.18); g.fill(); } }
        for (const b of balls) { g.fillStyle = '#4A4A5E'; ell(g, b.x, b.y, 13, 13); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke(); g.fillStyle = 'rgba(255,255,255,.5)'; ell(g, b.x - 4, b.y - 4, 4, 4); g.fill(); }
        others.forEach((o, k) => ghostChar(g, o, 44 + (k % 6) * 30, 706 - Math.floor(k / 6) * 18, { s: 0.55, noTag: true }));
        drawChar(g, CX - 78, 620, E.ci, { face: recoil > 0 ? 'o' : 'n', sx: recoil > 0 ? 1.08 : 1 });
        // 대포
        g.save(); g.translate(CX, CY); g.rotate(-ang);
        g.fillStyle = '#5B6B8C'; rr(g, -18 - recoil * 1.5, -24, 104, 48, 16); g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
        g.fillStyle = '#7F90B5'; rr(g, 70 - recoil * 1.5, -28, 20, 56, 8); g.fill(); g.stroke();
        g.restore();
        g.fillStyle = '#C98B5E'; ell(g, CX, CY + 8, 30, 30); g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
        g.fillStyle = '#8D5A36'; ell(g, CX, CY + 8, 9, 9); g.fill();
        const left = 1 - t / DUR;
        g.fillStyle = OL; rr(g, 390, 22, 500, 26, 13); g.fill();
        g.fillStyle = left < 0.2 ? '#FF6B6B' : '#8BE04E'; rr(g, 395, 27, Math.max(12, 490 * left), 16, 8); g.fill();
        if (combo >= 3) txt(g, '연속 ' + combo + '번! +1점씩', 640, 78, 28, '#FFD93B', 'center', OL);
      },
      ghost() { return [this.score, 0]; },
      dbg() { return { ang, CX, CY, GR, V0, cool, n: balls.length, tg: tg.map(o => ({ x: o.x, y: o.yy, vx: o.vx, r: o.r, k: o.k, p: o.p, y0: o.y })), t }; },
    };
  },
});

// 14 ─ 깡! 홈런 ───────────────────────────────────────────
GAMES.push({
  id: 'homer', name: '깡! 홈런', icon: '⚾', color: '#7CC8FF', unit: 'm', stars: [450, 800, 1100], cap: 60, isNew: true,
  how: '공이 홈플레이트에 올 때 딱 맞춰 휘둘러요. 빠른 공, 느린 공, 뚝 떨어지는 공에 속지 마세요. 10번 친 거리를 모두 더해요.',
  ctl: '누르기 = 휘두르기',
  make(E) {
    const R = E.rng, N = 10, PLATE = 330, MOUND = 1010, BY = 478, GY = 600, SPD = [15, 22, 9.5, 20], PIT = (E.ci + 4) % NC;
    const pit = [];
    for (let i = 0; i < N; i++) { const r = R(); pit.push({ wind: 45 + Math.floor(R() * 70), kind: i < 2 ? 0 : r < 0.36 ? 0 : r < 0.62 ? 1 : r < 0.82 ? 2 : 3 }); }
    let n = 0, ph = 0, pt = 0, bx = MOUND, bv = 0, swung = -99, res = [], hit = null, msg = '', msgCol = '#fff', t = 0, total = 0;
    function setup() { ph = 0; pt = 0; bx = MOUND; hit = null; swung = -99; }
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) return;
        t++; pt++;
        const P = pit[n];
        if (ph === 0) {
          if (inp.pressed && swung < 0) { swung = t; S.step(); }
          if (pt >= P.wind) { ph = 1; pt = 0; bv = SPD[P.kind]; S.tick(); }
        } else if (ph === 1) {
          if (P.kind === 3 && bx < 740) bv = Math.max(8, bv - 0.9);
          bx -= bv;
          if (inp.pressed && swung < 0) {
            swung = t;
            const f = Math.abs((bx - PLATE) / bv);
            let m = 0;
            if (f <= 1.2) { m = 120 + Math.round((1.2 - f) / 1.2 * 15); msg = '깡!! 홈런 ' + m + 'm'; msgCol = '#FFD93B'; S.perfect(); FX.burst(PLATE, BY, '#FFD93B', 22, 9); }
            else if (f <= 3) { m = Math.round(70 + (3 - f) / 1.8 * 45); msg = '딱! ' + m + 'm'; msgCol = '#fff'; S.good(); FX.burst(PLATE, BY, '#fff', 12); }
            else if (f <= 5.5) { m = Math.round(20 + (5.5 - f) / 2.5 * 40); msg = '빗맞았다… ' + m + 'm'; msgCol = '#FFD9B0'; S.step(); }
            else S.step();
            if (m > 0) { total += m; res.push(m); hit = { x: bx, y: BY, vx: 8 + m * 0.1, vy: -(5 + m * 0.075) }; ph = 2; pt = 0; }
          }
          if (ph === 1 && bx < PLATE - 120) { res.push(0); msg = swung >= 0 ? '헛스윙!' : '스트라이크!'; msgCol = '#FF8A8A'; S.bad(); ph = 2; pt = 0; }
        } else {
          if (hit) { hit.vy += 0.25; hit.x += hit.vx; hit.y += hit.vy; }
          if (pt >= 72) { n++; if (n >= N) { n = N - 1; this.fin = true; } else setup(); }
        }
        this.score = total;
      },
      draw(g, others) {
        sky(g, '#7FCBFF', '#DDF5FF'); clouds(g, t * 0.2, 40);
        g.fillStyle = '#8E7BD6'; g.fillRect(0, 250, W, 150); g.fillStyle = OL; g.fillRect(0, 248, W, 4);
        for (let i = 0; i < 44; i++) { g.fillStyle = CHARS[i % NC].body; ell(g, 16 + i * 29, 286 + (i % 3) * 36 + Math.sin(t * 0.15 + i) * (ph === 2 && hit ? 7 : 2), 14, 14); g.fill(); }
        g.fillStyle = '#3FA76A'; g.fillRect(0, 400, W, 40); g.fillStyle = OL; g.fillRect(0, 398, W, 4);
        g.fillStyle = '#7ACC5A'; g.fillRect(0, 440, W, H - 440);
        g.fillStyle = '#8FD96C'; for (let i = 0; i < 7; i++) g.fillRect(i * 200 - 40, 440, 100, H - 440);
        g.fillStyle = '#E7BC8A'; ell(g, MOUND, GY + 14, 120, 30); g.fill(); ell(g, PLATE - 30, GY + 14, 170, 34); g.fill();
        g.fillStyle = '#fff'; g.strokeStyle = OL; g.lineWidth = 3; g.beginPath(); g.moveTo(PLATE - 22, GY + 2); g.lineTo(PLATE + 22, GY + 2); g.lineTo(PLATE + 22, GY + 14); g.lineTo(PLATE, GY + 26); g.lineTo(PLATE - 22, GY + 14); g.closePath(); g.fill(); g.stroke();
        others.forEach((o, k) => ghostChar(g, o, 44 + (k % 6) * 34, 706 - Math.floor(k / 6) * 18, { s: 0.55, noTag: true }));
        // 투수
        const P = pit[n], wu = ph === 0 ? Math.min(1, pt / P.wind) : 0;
        drawChar(g, MOUND, GY, PIT, { flip: true, sx: 1 + wu * 0.12, sy: 1 - wu * 0.16, face: ph === 1 && pt < 12 ? 'o' : 'n', rot: ph === 1 && pt < 10 ? -0.25 : 0 });
        // 공
        const ball = (x, y) => { g.fillStyle = '#fff'; ell(g, x, y, 13, 13); g.fill(); g.lineWidth = 3.5; g.strokeStyle = OL; g.stroke(); g.strokeStyle = '#FF5D5D'; g.lineWidth = 2; g.beginPath(); g.arc(x - 9, y, 9, -0.9, 0.9); g.stroke(); g.beginPath(); g.arc(x + 9, y, 9, Math.PI - 0.9, Math.PI + 0.9); g.stroke(); };
        if (ph === 0) ball(MOUND - 34, BY + 16 - wu * 46);
        else if (ph === 1) ball(bx, BY + (P.kind === 3 && bx < 740 ? (740 - bx) * 0.05 : 0));
        else if (hit) { if (hit.y < H + 40) ball(hit.x, hit.y); } else ball(bx - pt * 3, BY + pt * 2);
        // 타자와 방망이
        const sw = clamp((t - swung) / 9, 0, 1), ba = swung < 0 ? -2.2 : lerp(-2.2, 0.9, sw);
        drawChar(g, PLATE - 86, GY, E.ci, { face: ph === 2 ? (hit ? 'h' : 'd') : 'n', rot: swung >= 0 && sw < 1 ? 0.15 : 0 });
        g.save(); g.translate(PLATE - 60, GY - 46); g.rotate(ba);
        g.fillStyle = '#D9A066'; rr(g, 0, -7, 92, 14, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
        g.fillStyle = '#8D5A36'; rr(g, -4, -6, 22, 12, 5); g.fill(); g.stroke();
        g.restore();
        txt(g, (n + 1) + ' / ' + N, 640, 60, 40, '#fff', 'center', OL);
        if (ph === 2) txt(g, msg, 640, 150, 58, msgCol, 'center', OL);
        else if (ph === 0) txt(g, '준비…', 640, 150, 44, '#fff', 'center', OL);
        res.forEach((v, i) => txt(g, (i + 1) + '구  ' + (v > 0 ? v + 'm' : '✕'), W - 30, 150 + i * 38, 26, v >= 120 ? '#FFD93B' : v > 0 ? '#fff' : '#FFB3B3', 'right', OL));
      },
      ghost() { return [n, 0]; },
      dbg() { return { ph, pt, bx, bv, PLATE, n, kind: pit[n].kind, swung }; },
    };
  },
});

// 15 ─ 통통 구름 ──────────────────────────────────────────
GAMES.push({
  id: 'cloud', name: '통통 구름', icon: '☁️', color: '#A9D8FF', unit: '점', stars: [150, 400, 800], cap: 60, isNew: true,
  how: '구름을 밟고 통통 튀어 하늘 끝까지! 옅은 구름은 한 번 밟으면 사라지고, 별 구름은 높이 튕겨 줘요. 화면 옆으로 나가면 반대쪽에서 나와요.',
  ctl: '누르고 있기 = 오른쪽 / 떼기 = 왼쪽',
  make(E) {
    const R = E.rng, GRV = 0.55, JV = 17, MAXV = 6.8, Y0 = 610;
    const cs = [{ x: 640, y: Y0, w: 420, k: 0, hx: 640, p: 0 }];
    let x = 640, y = Y0, vy = -JV, vx = 0, cam = 0, topY = Y0, minY = Y0, t = 0, deadT = 0, sq = 0, moved = false;
    let lastX = 640;
    function gen() { // 다음 구름은 언제나 바로 아래 구름에서 닿는 거리 안에 둔다 (+ 덤 구름)
      while (topY > cam - 260) {
        const h = Y0 - topY, d = Math.min(1, h / 9000), r = R(), sp = 84 + d * 66 + R() * 70, w = 142 - d * 42;
        const tf = (JV + Math.sqrt(Math.max(0, JV * JV - 2 * GRV * sp))) / GRV;
        const k = r < 0.1 + d * 0.18 ? 1 : r < 0.2 + d * 0.33 ? 2 : r > 0.93 ? 3 : 0;
        let nx = lastX + (R() * 2 - 1) * (Math.min(300, 4.6 * tf) - (k === 1 ? 90 : 0));
        if (nx < 100) nx = 200 - nx; if (nx > W - 100) nx = 2 * (W - 100) - nx;
        const ex = R(), exx = R();
        if (ex < 0.45 && h > 200) cs.push({ x: 90 + exx * (W - 180), y: topY - sp * 0.5, w: w * 0.9, k: ex < 0.12 ? 2 : 0, hx: 0, p: 0 });
        topY -= sp;
        cs.push({ x: nx, y: topY, w, k, hx: nx, p: R() * 6 });
        lastX = nx;
      }
    }
    gen();
    return {
      score: 0, dead: false,
      update(inp) {
        t++; if (sq > 0) sq--;
        if (this.dead) { deadT++; return; }
        if (inp.down || t > 240) moved = true;
        if (t === 420) { cs[0].k === 0 && cs[0].w === 420 && (cs[0].gone = true); } // 바닥 구름은 7초 뒤에 사라진다
        const tv = moved ? (inp.down ? MAXV : -MAXV) : 0;
        vx += (tv - vx) * 0.2; x += vx;
        if (x < -30) x += W + 60; if (x > W + 30) x -= W + 60;
        const py = y; vy += GRV; y += vy;
        for (const c of cs) {
          if (c.k === 1) c.x = c.hx + Math.sin(t * 0.03 + c.p) * 90;
          if (!c.gone && vy > 0 && py <= c.y && y >= c.y && Math.abs(x - c.x) < c.w / 2 + 18) {
            y = c.y; vy = c.k === 3 ? -26 : -JV; sq = 8;
            if (c.k === 3) { S.perfect(); FX.burst(x, c.y - cam, '#FFD93B', 14); } else S.jump();
            if (c.k === 2) { c.gone = true; FX.burst(c.x, c.y - cam, '#fff', 10, 4); }
          }
        }
        if (y < minY) { minY = y; this.score = Math.floor((Y0 - minY) / 10); }
        const tc = y - 300; if (tc < cam) cam += (tc - cam) * 0.2;
        gen();
        while (cs.length && cs[0].y - cam > H + 200) cs.shift();
        if (y - cam > H + 70) { this.dead = true; S.hit(); }
      },
      draw(g, others) {
        const hgt = Y0 - cam, k = clamp(hgt / 9000, 0, 1);
        const mix = (a, b) => { const p = [1, 3, 5].map(i => Math.round(lerp(parseInt(a.substr(i, 2), 16), parseInt(b.substr(i, 2), 16), k))); return 'rgb(' + p.join(',') + ')'; };
        sky(g, mix('#7FD4FF', '#4B3C8C'), mix('#E6F8FF', '#B79CFF'));
        if (k > 0.25) { g.fillStyle = 'rgba(255,255,255,' + (k - 0.25) + ')'; for (let i = 0; i < 40; i++) { ell(g, (i * 173) % W, (((i * 97 - cam * 0.1) % H) + H) % H, 2 + (i % 3), 2 + (i % 3)); g.fill(); } }
        clouds(g, 200, 120 + ((-cam * 0.15) % 500), 0.35);
        if (cam > -200) { hills(g, 0, 640 - cam * 0.6, '#BFECAC', 44, 260); g.fillStyle = '#7ACC5A'; g.fillRect(0, 690 - cam, W, 300); }
        const lv = Math.floor((Y0 - cam - H) / 1000) + 1;
        for (let m = Math.max(1, lv); m < lv + 2; m++) { const sy = Y0 - m * 1000 - cam; g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, sy, W, 3); txt(g, m * 100 + '점', 640, sy - 16, 22, 'rgba(255,255,255,.85)', 'center'); }
        for (const c of cs) {
          if (c.gone) continue;
          const sy = c.y - cam; if (sy < -60 || sy > H + 60) continue;
          g.save(); if (c.k === 2 || (c.w === 420 && t > 300 && t % 16 < 8)) g.globalAlpha = 0.55;
          g.fillStyle = c.k === 1 ? '#D6ECFF' : '#fff'; g.strokeStyle = OL; g.lineWidth = 4;
          rr(g, c.x - c.w / 2, sy, c.w, 34, 17); g.fill(); g.stroke();
          ell(g, c.x - c.w * 0.2, sy + 4, c.w * 0.2, 16); g.fill(); ell(g, c.x + c.w * 0.16, sy + 2, c.w * 0.24, 19); g.fill();
          g.restore();
          if (c.k === 1) { g.fillStyle = '#7CC8FF'; tri(g, c.x - c.w / 2 - 16, sy + 17, c.x - c.w / 2 - 4, sy + 9, c.x - c.w / 2 - 4, sy + 25); g.fill(); tri(g, c.x + c.w / 2 + 16, sy + 17, c.x + c.w / 2 + 4, sy + 9, c.x + c.w / 2 + 4, sy + 25); g.fill(); }
          if (c.k === 3) star(g, c.x, sy - 6, 17, '#FFD93B', Math.sin(t * 0.1) * 0.3);
        }
        others.forEach(o => { const sy = Y0 - o.b - cam; if (sy > -40 && sy < H + 60) ghostChar(g, o, o.a, sy, { s: 0.72 }); });
        const st = sq > 0 ? sq / 8 : 0;
        drawChar(g, x, y - cam, E.ci, { face: this.dead ? 'd' : (vy < 0 ? 'h' : 'n'), flip: vx < -0.5, sx: 1 + st * 0.2, sy: 1 - st * 0.22, rot: clamp(vx * 0.02, -0.15, 0.15) });
        if (x < 40) drawChar(g, x + W + 60, y - cam, E.ci, { face: 'n', flip: vx < -0.5 });
        if (x > W - 40) drawChar(g, x - W - 60, y - cam, E.ci, { face: 'n', flip: vx < -0.5 });
        if (!moved && t < 240) txt(g, '꾹 누르면 오른쪽, 떼면 왼쪽!', 640, 250, 34, '#fff', 'center', OL);
      },
      ghost() { return [Math.round(x), Math.round(Y0 - y)]; },
      dbg() { return { x, y, vy, vx, cam, GRV, MAXV, cs: cs.filter(c => !c.gone && c.y < y + 600 && c.y > y - 330).map(c => ({ x: c.x, y: c.y, w: c.w, k: c.k })) }; },
    };
  },
});

// 16 ─ 징검다리 ───────────────────────────────────────────
GAMES.push({
  id: 'stone', name: '징검다리', icon: '🪨', color: '#8FD3E8', unit: '칸', stars: [25, 60, 120], cap: 60, isNew: true,
  how: '짧게 누르면 한 칸, 길게 누르면 두 칸! 빈 곳을 건너뛰며 달아나요. 뒤에서 덥석 물고기가 쫓아와요.',
  ctl: '짧게 누르기 = 한 칸 / 길게 누르기 = 두 칸',
  make(E) {
    const R = E.rng, SP = 118, PXS = 400, GY = 500, NF = 9, LONG = 11;
    const st = [1, 1, 1, 1, 1];
    let pos = 0, hop = null, hold = -1, want = 0, chase = -6, vis = 0, t = 0, deadT = 0, why = '';
    function gen() { while (st.length < pos + 18) { const n = st.length, d = Math.min(1, n / 120); st.push(st[n - 1] === 0 ? 1 : (R() < 0.24 + d * 0.2 ? 0 : 1)); } }
    gen();
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; if (why === 'fish' && chase < pos + 0.6) chase += 0.08; return; }
        if (inp.pressed) hold = 0;
        if (hold >= 0) { hold++; if (hold >= LONG) { want = 2; hold = -1; } else if (!inp.down) { want = 1; hold = -1; } }
        if (!hop && want) { hop = { from: pos, to: pos + want, f: 0 }; want = 0; S.jump(); }
        if (hop) {
          hop.f++; vis = lerp(hop.from, hop.to, hop.f / NF);
          if (hop.f >= NF) {
            pos = hop.to; vis = pos; hop = null; gen();
            if (!st[pos]) { this.dead = true; why = 'fall'; S.hit(); FX.burst(PXS, GY + 30, '#BFE9FF', 22, 8); return; }
            this.score = pos; S.step();
            if (pos % 25 === 0) { S.coin(); FX.text(PXS, GY - 150, pos + '칸!', '#FFD93B', 40); }
          }
        }
        chase += (1.3 + Math.min(3.2, t / 900)) / 60;
        if (chase < pos - 7) chase = pos - 7;
        if (chase >= pos - 0.35 && !hop) { this.dead = true; why = 'fish'; S.hit(); FX.text(PXS, GY - 140, '덥석!', '#FF6B6B', 46); }
      },
      draw(g, others) {
        sky(g, '#9BE0FF', '#E9FBFF'); clouds(g, vis * 12, 60); hills(g, vis * 30, 400, '#B5E8A0', 40, 240);
        g.fillStyle = '#5BC0F0'; g.fillRect(0, GY + 6, W, H);
        g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 10; i++) { const sx = (((i * 160 - vis * SP * 0.7 + t * 0.5) % (W + 200)) + W + 200) % (W + 200) - 100; rr(g, sx, GY + 50 + (i * 41) % 150, 70, 7, 4); g.fill(); }
        const i0 = Math.max(0, Math.floor(vis) - 4);
        for (let i = i0; i < i0 + 13 && i < st.length; i++) {
          const sx = PXS + (i - vis) * SP;
          if (!st[i]) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; ell(g, sx, GY + 26, 26 + Math.sin(t * 0.08 + i) * 4, 8); g.stroke(); continue; }
          g.fillStyle = '#9A9CB8'; rr(g, sx - 46, GY, 92, 46, 20); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
          g.fillStyle = '#C3C5DB'; rr(g, sx - 34, GY + 6, 46, 10, 5); g.fill();
          if (i % 25 === 0 && i > 0) txt(g, String(i), sx, GY + 30, 20, '#fff', 'center', OL, 5);
        }
        // 덥석 물고기
        const fx = PXS + (chase - vis) * SP, bite = this.dead && why === 'fish' ? 1 : Math.abs(Math.sin(t * 0.18));
        if (fx > -260) {
          g.fillStyle = '#7A5FD0'; g.strokeStyle = OL; g.lineWidth = 5;
          tri(g, fx - 150, GY - 40, fx - 205, GY - 96, fx - 195, GY + 30); g.fill(); g.stroke();
          ell(g, fx - 70, GY + 4, 96, 62); g.fill(); g.stroke();
          tri(g, fx - 90, GY - 52, fx - 60, GY - 104, fx - 30, GY - 50); g.fill(); g.stroke();
          g.fillStyle = '#F4EEFF'; ell(g, fx - 54, GY + 26, 60, 26); g.fill();
          g.fillStyle = '#3B2A4A'; g.beginPath(); g.moveTo(fx + 24, GY + 6); g.lineTo(fx - 40, GY + 6 - bite * 22); g.lineTo(fx - 40, GY + 12 + bite * 22); g.closePath(); g.fill();
          g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { tri(g, fx + 10 - k * 13, GY + 4 - bite * (4 + k * 4), fx + 4 - k * 13, GY + 14 - bite * k * 3, fx - 2 - k * 13, GY + 3 - bite * (6 + k * 4)); g.fill(); }
          g.fillStyle = '#fff'; ell(g, fx - 40, GY - 26, 14, 14); g.fill(); g.lineWidth = 3; g.stroke(); g.fillStyle = OL; ell(g, fx - 36, GY - 25, 6, 6); g.fill();
        }
        g.fillStyle = 'rgba(91,192,240,.6)'; g.fillRect(0, GY + 34, W, 16);
        others.forEach((o, k) => { const sx = PXS + (o.a - vis) * SP; if (sx > -60 && sx < W + 60) ghostChar(g, o, sx, GY - 2, { s: 0.72 }); });
        const f = hop ? hop.f / NF : 0, hy = hop ? Math.sin(f * Math.PI) * (hop.to - hop.from === 2 ? 96 : 56) : 0;
        const fall = this.dead && why === 'fall' ? Math.min(140, deadT * 7) : 0;
        if (!(this.dead && why === 'fish' && deadT > 14)) drawChar(g, PXS, GY - hy + fall, E.ci, { face: this.dead ? 'd' : (hop ? 'h' : 'n'), sy: hold >= 0 ? 1 - hold * 0.018 : 1, sx: hold >= 0 ? 1 + hold * 0.012 : 1, rot: fall ? deadT * 0.1 : 0 });
        if (hold >= 0) { g.fillStyle = OL; rr(g, PXS - 50, GY - 118, 100, 20, 10); g.fill(); g.fillStyle = hold >= LONG - 3 ? '#FFD93B' : '#8BE04E'; rr(g, PXS - 46, GY - 114, Math.max(8, 92 * hold / LONG), 12, 6); g.fill(); }
        if (fx > PXS - 3.2 * SP && !this.dead && t % 20 < 12) txt(g, '빨리!', PXS, GY - 150, 28, '#FF6B6B', 'center', '#fff');
        if (t < 200) txt(g, '톡 = 한 칸     꾸욱 = 두 칸', 640, 200, 36, '#fff', 'center', OL);
        if (!this.dead && !hop && hold < 0 && (pos < 10 || E.assist)) { const two = !st[pos + 1], hx = PXS + (two ? 2 : 1) * SP; txt(g, two ? '꾸욱!' : '톡!', hx, GY - 34, 28, two ? '#FFD93B' : '#fff', 'center', OL); }   // 처음 열 칸: 어떻게 누를지
      },
      ghost() { return [pos, 0]; },
      dbg() { return { pos, hop: !!hop, hold, want, chase, LONG, st: st.slice(pos, pos + 4) }; },
    };
  },
});

// 17 ─ 별 건너기 ──────────────────────────────────────────
GAMES.push({
  id: 'orbit', name: '별 건너기', icon: '🪐', color: '#8E7BE8', unit: '점', stars: [5, 13, 24], cap: 60, isNew: true,
  how: '빙글빙글 도는 별 위에서 때를 맞춰 폴짝! 머리가 향한 쪽으로 곧장 날아가 다음 별에 내려요. 뒤에서 우주 폭풍이 다가와요.',
  ctl: '누르기 = 점프',
  make(E) {
    const R = E.rng, FV = 13, PC = ['#FFB067', '#7CC8FF', '#8BE04E', '#FF9BB5', '#FFD93B'];
    const ps = [{ x: 0, y: 0, r: 66, w: 0.04, c: 0 }];
    let idx = 0, a = -1.2, fly = null, cx = 0, cy = 0, camx = -420, camy = 0, best = 0, storm = -760, t = 0, deadT = 0;
    function gen() {
      while (ps.length < best + 7) {
        const n = ps.length, p = ps[n - 1], d = Math.min(1, n / 40);
        const dist = 255 + R() * 105 + d * 40, an = (R() - 0.5) * 1.5;
        ps.push({ x: p.x + Math.max(235, Math.cos(an) * dist), y: clamp(p.y + Math.sin(an) * dist, -215, 215), r: 62 - d * 16 + R() * 12, w: (R() < 0.5 ? -1 : 1) * (0.034 + d * 0.028 + R() * 0.012), c: n % 5 });
      }
    }
    gen();
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; if (fly) { fly.x += fly.vx; fly.y += fly.vy; cx = fly.x; cy = fly.y; } return; }
        storm += 1.2 + Math.min(2.6, t / 1300);
        if (storm < ps[idx].x - 900) storm = ps[idx].x - 900;
        if (!fly) {
          const p = ps[idx]; a += p.w;
          cx = p.x + Math.cos(a) * p.r; cy = p.y + Math.sin(a) * p.r;
          if (inp.pressed) { fly = { x: p.x + Math.cos(a) * (p.r + 24), y: p.y + Math.sin(a) * (p.r + 24), vx: Math.cos(a) * FV, vy: Math.sin(a) * FV, f: 0 }; S.jump(); }
          else if (storm > p.x - p.r) { this.dead = true; S.hit(); FX.text(cx - camx, 360 + cy - camy - 60, '폭풍에 휩쓸렸다!', '#FF8A8A', 36); }
        } else {
          fly.x += fly.vx; fly.y += fly.vy; fly.f++; cx = fly.x; cy = fly.y;
          for (let i = Math.max(0, idx - 2); i <= idx + 4 && i < ps.length; i++) {
            if (i === idx) continue;
            const p = ps[i];
            if (Math.hypot(fly.x - p.x, fly.y - p.y) <= p.r + 24) {
              a = Math.atan2(fly.y - p.y, fly.x - p.x); idx = i; fly = null;
              if (i > best) { const gain = i - best, pts = gain + (gain > 1 ? 1 : 0); this.score += pts; best = i; gen(); if (gain > 1) { S.perfect(); FX.text(p.x - camx, 360 + p.y - camy - p.r - 70, '건너뛰기! +' + pts, '#FFD93B', 34); } else { S.good(); FX.text(p.x - camx, 360 + p.y - camy - p.r - 70, '+1', '#fff', 30); } }
              else S.step();
              break;
            }
          }
          if (fly && fly.f > 70) { this.dead = true; S.hit(); FX.text(640, 300, '우주 미아…', '#FF8A8A', 44); }
        }
        const p = ps[idx];
        camx += (((fly ? fly.x : p.x) - 420) - camx) * 0.08; camy += (((fly ? fly.y : p.y) * 0.7) - camy) * 0.08;
      },
      draw(g, others) {
        sky(g, '#1D1A45', '#4A3A8C');
        for (let i = 0; i < 70; i++) { const sx = (((i * 149 - camx * (0.1 + (i % 3) * 0.08)) % W) + W) % W, sy = (((i * 83 - camy * 0.1) % H) + H) % H; g.fillStyle = 'rgba(255,255,255,' + (0.35 + (i % 4) * 0.15) + ')'; ell(g, sx, sy, 1.5 + (i % 3), 1.5 + (i % 3)); g.fill(); }
        const X = x => x - camx, Y = y => 360 + y - camy;
        for (let i = Math.max(0, idx - 4); i < ps.length; i++) {
          const p = ps[i], sx = X(p.x), sy = Y(p.y); if (sx < -150 || sx > W + 150) continue;
          const ra = i === idx && !fly ? a : t * p.w + i;
          g.fillStyle = PC[p.c]; ell(g, sx, sy, p.r, p.r); g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
          g.fillStyle = 'rgba(59,42,74,.16)';
          for (let k = 0; k < 3; k++) { const ca = ra + k * 2.1; ell(g, sx + Math.cos(ca) * p.r * 0.5, sy + Math.sin(ca) * p.r * 0.5, p.r * 0.17, p.r * 0.17); g.fill(); }
          g.fillStyle = 'rgba(255,255,255,.35)'; ell(g, sx - p.r * 0.34, sy - p.r * 0.4, p.r * 0.26, p.r * 0.16, -0.6); g.fill();
          if (i > best) txt(g, String(i), sx, sy, 26, 'rgba(255,255,255,.75)', 'center');
        }
        others.forEach(o => { const sx = X(o.a), sy = Y(o.b); if (sx > -60 && sx < W + 60) ghostChar(g, o, sx, sy + 26, { s: 0.6 }); });
        if (!fly && !this.dead && (best < 3 || E.assist)) {   // 처음 세 별: 지금 뛰면 날아갈 방향 (다음 별에 닿으면 금색)
          const p = ps[idx], ca = Math.cos(a), sa = Math.sin(a), x0 = p.x + ca * (p.r + 24), y0 = p.y + sa * (p.r + 24);
          let qx = x0, qy = y0, hit = -1, f = 0;
          for (; f < 70 && hit < 0; f++) { qx += ca * FV; qy += sa * FV; for (let i = Math.max(0, idx - 2); i <= idx + 4 && i < ps.length; i++) { if (i === idx) continue; const q = ps[i]; if (Math.hypot(qx - q.x, qy - q.y) <= q.r + 24) { hit = i; break; } } }
          const good = hit > idx, len = hit >= 0 ? f * FV : Math.min(f * FV, 420);
          g.save(); g.setLineDash([14, 12]); g.lineWidth = good ? 6 : 4; g.strokeStyle = good ? '#FFD93B' : 'rgba(255,255,255,.55)'; g.lineCap = 'round';
          g.beginPath(); g.moveTo(X(x0), Y(y0)); g.lineTo(X(x0 + ca * len), Y(y0 + sa * len)); g.stroke(); g.restore();
          if (good) txt(g, '지금!', X(p.x), Y(p.y) - p.r - 90, 30, '#FFD93B', 'center', OL);
        }
        // 나
        g.save();
        if (!fly) { g.translate(X(cx), Y(cy)); g.rotate(a + Math.PI / 2); drawChar(g, 0, 0, E.ci, { s: 0.85, face: 'n' }); g.translate(0, -78); g.fillStyle = '#FFD93B'; tri(g, -9, 0, 9, 0, 0, -16); g.fill(); g.lineWidth = 3; g.strokeStyle = OL; g.stroke(); }
        else { g.translate(X(cx), Y(cy)); g.rotate(Math.atan2(fly.vy, fly.vx) + Math.PI / 2 + (this.dead ? deadT * 0.2 : 0)); drawChar(g, 0, 26, E.ci, { s: 0.85, face: this.dead ? 'd' : 'h' }); }
        g.restore();
        // 우주 폭풍
        const sx = X(storm);
        if (sx > -40) {
          const gr = g.createLinearGradient(sx - 260, 0, sx, 0); gr.addColorStop(0, 'rgba(255,90,160,.95)'); gr.addColorStop(1, 'rgba(255,90,160,0)');
          g.fillStyle = '#FF5AA0'; g.fillRect(0, 0, Math.max(0, sx - 258), H); g.fillStyle = gr; g.fillRect(sx - 260, 0, 260, H);
          g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 9; i++) { const yy = (i * 97 + t * 5) % H; ell(g, sx - 60 - (i % 3) * 50 + Math.sin(t * 0.1 + i) * 14, yy, 5, 12); g.fill(); }
        }
        if (sx > 60 && !this.dead && t % 20 < 12) txt(g, '폭풍이 온다!', Math.max(150, sx + 20), 150, 28, '#fff', 'left', '#E03177');
      },
      ghost() { return [Math.round(cx), Math.round(cy)]; },
      dbg() { return { a, idx, best, fly: !!fly, FV, storm, p: ps[idx], next: ps.slice(idx + 1, idx + 4) }; },
    };
  },
});

// 18 ─ 쿵짝 박자 ──────────────────────────────────────────
GAMES.push({
  id: 'beat', name: '쿵짝 박자', icon: '🥁', color: '#FF8FB1', unit: '점', stars: [110, 200, 280], cap: 46, isNew: true, noBgm: true,
  how: '북이 동그라미에 겹칠 때 딱 맞춰 쳐요. 딱 맞으면 3점, 10번 연속부터 +1점. 아무 때나 치면 -1점!',
  ctl: '누르기 = 북 치기',
  make(E) {
    const R = E.rng, BEAT = 30, LEAD = 150, BARS = 18, HX = 300, LY = 380, NV = 9;
    const PAT = [
      [[1, 0, 1, 0, 1, 0, 1, 0], [1, 0, 1, 0, 1, 0, 0, 0], [1, 0, 0, 0, 1, 0, 1, 0]],
      [[1, 0, 1, 1, 1, 0, 1, 0], [1, 1, 1, 0, 1, 0, 1, 0], [1, 0, 0, 1, 1, 0, 1, 0], [1, 0, 1, 0, 1, 1, 1, 0]],
      [[1, 1, 1, 1, 1, 0, 1, 0], [1, 0, 1, 1, 0, 1, 1, 0], [1, 1, 0, 1, 1, 0, 1, 1], [1, 1, 1, 0, 1, 1, 1, 0]],
      [[1, 1, 1, 1, 1, 1, 1, 0], [1, 0, 1, 1, 1, 1, 0, 1], [1, 1, 0, 1, 1, 1, 1, 0]],
    ];
    const notes = [];
    for (let b = 0; b < BARS; b++) {
      const lv = b < 3 ? 0 : b < 8 ? 1 : b < 13 ? 2 : 3, pick = R() < 0.7 ? lv : Math.max(0, lv - 1), ps = PAT[pick], p = ps[Math.floor(R() * ps.length)];
      p.forEach((v, i) => { if (v) notes.push({ T: LEAD + b * 4 * BEAT + i * BEAT / 2, st: 0 }); });
    }
    const END = LEAD + BARS * 4 * BEAT + 50;
    let t = 0, combo = 0, maxc = 0, jt = 0, jmsg = '', jcol = '#fff', hitA = 0, head = 0;
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) return;
        t++; if (jt > 0) jt--; if (hitA > 0) hitA--;
        if (t >= END) { this.fin = true; return; }
        if (t >= LEAD - 4 * BEAT && (t - LEAD) % BEAT === 0) AU.tone((t - LEAD) % (4 * BEAT) === 0 ? 165 : 124, 0.07, 'sine', 0.2);
        while (head < notes.length && (notes[head].st || notes[head].T < t - 7)) { if (!notes[head].st) { notes[head].st = 2; combo = 0; jmsg = '놓쳤다'; jcol = '#FF8A8A'; jt = 26; } head++; }
        if (inp.pressed) {
          hitA = 8;
          let bi = -1, bd = 99;
          for (let i = head; i < notes.length && notes[i].T - t <= 7; i++) { const d = Math.abs(notes[i].T - t); if (!notes[i].st && d < bd) { bd = d; bi = i; } }
          if (bi < 0) { combo = 0; this.score = Math.max(0, this.score - 1); jmsg = '헛손질 -1'; jcol = '#FF8A8A'; jt = 26; S.bad(); }
          else {
            notes[bi].st = 1; combo++; maxc = Math.max(maxc, combo);
            const v = (bd <= 3 ? 3 : bd <= 5 ? 2 : 1) + (combo >= 10 ? 1 : 0);
            this.score += v; jt = 26;
            if (bd <= 3) { jmsg = '딱! +' + v; jcol = '#FFD93B'; AU.tone(880, 0.08, 'triangle', 0.2); FX.burst(HX, LY, '#FFD93B', 10); }
            else if (bd <= 5) { jmsg = '좋아 +' + v; jcol = '#fff'; AU.tone(660, 0.08, 'triangle', 0.18); FX.burst(HX, LY, '#fff', 6, 4); }
            else { jmsg = '아슬 +' + v; jcol = '#C9E8FF'; AU.tone(520, 0.08, 'triangle', 0.16); }
          }
        }
      },
      draw(g, others) {
        sky(g, '#3B2A6E', '#7A4FB5');
        const bp = t >= LEAD - 4 * BEAT ? 1 - (((t - LEAD) % BEAT) + BEAT) % BEAT / BEAT : 0;
        g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(110 + i * 212, 0); g.lineTo(60 + i * 212 - 90, H); g.lineTo(160 + i * 212 + 90, H); g.closePath(); g.fill(); }
        g.fillStyle = '#2A1E52'; g.fillRect(0, 560, W, 160); g.fillStyle = OL; g.fillRect(0, 558, W, 4);
        // 길
        g.fillStyle = 'rgba(0,0,0,.28)'; rr(g, 40, LY - 62, W - 80, 124, 62); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(HX, LY); g.lineTo(W - 70, LY); g.stroke();
        g.lineWidth = 7; g.strokeStyle = '#fff'; ell(g, HX, LY, 46 + bp * 6, 46 + bp * 6); g.stroke();
        g.fillStyle = hitA > 0 ? 'rgba(255,217,59,.55)' : 'rgba(255,255,255,.12)'; ell(g, HX, LY, 40, 40); g.fill();
        for (let i = head; i < notes.length; i++) {
          const n = notes[i], sx = HX + (n.T - t) * NV; if (sx > W + 60) break; if (n.st === 1) continue;
          g.fillStyle = n.st === 2 ? '#7A6A9C' : (i % 8 < 4 ? '#FF7FA8' : '#7CC8FF'); ell(g, sx, LY, 34, 34); g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
          g.fillStyle = '#FFF3DA'; ell(g, sx, LY, 21, 21); g.fill(); g.lineWidth = 3; g.stroke();
        }
        others.forEach((o, k) => ghostChar(g, o, 560 + k * 62, 660 - Math.abs(Math.sin(t * Math.PI / BEAT + k)) * 16, { s: 0.7, noTag: k > 7 }));
        // 북과 나
        drawChar(g, HX - 96, 660, E.ci, { face: combo >= 10 ? 'h' : 'n', sy: hitA > 0 ? 0.9 : 1 - bp * 0.04, rot: hitA > 0 ? 0.2 : 0 });
        g.fillStyle = '#E8674A'; rr(g, HX - 52, 590, 104, 70, 16); g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
        g.fillStyle = '#FFF3DA'; ell(g, HX, 592, 52, 16 + (hitA > 0 ? 3 : 0)); g.fill(); g.stroke();
        g.strokeStyle = OL; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(HX - 62, 610 - (hitA > 0 ? 0 : 34)); g.lineTo(HX - 16, 592 - (hitA > 0 ? 0 : 26)); g.stroke();
        if (jt > 0) txt(g, jmsg, HX, LY - 100 - (26 - jt) * 0.8, 40, jcol, 'center', OL);
        if (combo >= 3) { txt(g, String(combo), 1040, 190, 84, combo >= 10 ? '#FFD93B' : '#fff', 'center', OL, 16); txt(g, combo >= 10 ? '연속! +1점씩' : '연속', 1040, 250, 28, '#fff', 'center', OL); }
        if (t < LEAD - 20) txt(g, t < LEAD - 4 * BEAT ? '박자를 들어 봐요' : String(Math.ceil((LEAD - t) / BEAT)), 640, 200, t < LEAD - 4 * BEAT ? 44 : 90, '#fff', 'center', OL);
        const left = 1 - t / END;
        g.fillStyle = OL; rr(g, 390, 22, 500, 26, 13); g.fill();
        g.fillStyle = '#FF8FB1'; rr(g, 395, 27, Math.max(12, 490 * left), 16, 8); g.fill();
      },
      ghost() { return [combo, 0]; },
      dbg() { return { t, next: head < notes.length ? notes[head].T : -1, n: notes.length, combo, maxc, pending: notes.filter(n => !n.st).map(n => n.T).slice(0, 4) }; },
    };
  },
});

// 19 ─ 빙글 다트 ──────────────────────────────────────────
GAMES.push({
  id: 'dart', name: '빙글 다트', icon: '🎯', color: '#FF7A7A', unit: '점', stars: [12, 28, 48], cap: 60, isNew: true,
  how: '빙글빙글 도는 과녁에 다트를 꽂아요. 이미 꽂힌 다트에 부딪히면 끝! 다 꽂으면 +3점과 함께 더 어려운 과녁이 나와요. 4초 안에 던지지 않으면 끝나요.',
  ctl: '누르기 = 던지기',
  make(E) {
    const R = E.rng, CX = 640, CY = 285, RAD = 122, TY = 628, NEAR = 0.2, LIM = 240, WC = ['#FFD93B', '#FF9BB5', '#7CC8FF', '#8BE04E'];
    let stage = 0, rot = 0, w = 0, base = 0.03, sgn = 1, kind = 0, phs = 0, stuck = [], left = 0, need = 0, fly = -1, cool = 0, timer = LIM, t = 0, deadT = 0, burst = 0, drop = null;
    const nrm = x => ((x % TAU) + TAU) % TAU;
    const adiff = (p, q) => { const d = Math.abs(nrm(p) - nrm(q)); return Math.min(d, TAU - d); };
    function setup() {
      stuck = []; const pre = Math.min(4, Math.floor(stage / 2));
      for (let i = 0; i < pre; i++) stuck.push({ a: nrm(i * TAU / pre + (R() - 0.5) * 0.5), pre: true });
      need = left = 5 + Math.min(5, stage); base = 0.028 + Math.min(0.03, stage * 0.004); kind = stage % 4; sgn = R() < 0.5 ? 1 : -1; phs = 0; timer = LIM; w = sgn * base;
    }
    setup();
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; if (drop) { drop.vy += 0.9; drop.x += drop.vx; drop.y += drop.vy; drop.r += 0.3; } rot += w * Math.max(0, 1 - deadT / 30); return; }
        phs++;
        let tw = sgn * base;
        if (kind === 1) tw *= Math.sin(phs * 0.02) >= 0 ? 1 : -1;
        else if (kind === 2) tw *= 1 + 0.8 * Math.sin(phs * 0.05);
        else if (kind === 3) tw *= Math.sin(phs * 0.04) > -0.25 ? 1.6 : 0;
        w += (tw - w) * 0.08; rot += w;
        if (burst > 0) { if (--burst === 0) setup(); return; }
        if (cool > 0) cool--;
        if (fly < 0) {
          timer--;
          if (timer <= 0) { this.dead = true; drop = { x: CX, y: TY, vx: 0, vy: -4, r: 0 }; S.hit(); FX.text(CX, TY - 90, '시간 초과!', '#FF8A8A', 40); return; }
          if (inp.pressed && cool === 0) { fly = TY; timer = LIM; S.jump(); }
        } else {
          fly -= 42;
          if (fly <= CY + RAD) {
            const rel = nrm(Math.PI / 2 - rot);
            fly = -1; cool = 6;
            if (stuck.some(s => adiff(s.a, rel) < NEAR)) { this.dead = true; drop = { x: CX, y: CY + RAD + 30, vx: 5, vy: -8, r: 0 }; S.hit(); FX.burst(CX, CY + RAD, '#FF6B6B', 16); return; }
            stuck.push({ a: rel }); this.score++; left--; S.step(); FX.burst(CX, CY + RAD, '#fff', 6, 4);
            if (left === 0) { this.score += 3; stage++; burst = 44; S.perfect(); FX.text(CX, CY - RAD - 50, '과녁 완성! +3', '#FFD93B', 42); FX.burst(CX, CY, '#FFD93B', 26, 10); }
          }
        }
      },
      draw(g, others) {
        sky(g, '#FFE0B8', '#FFF6E3');
        g.fillStyle = '#FFB3B3'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 160 - 40, 0); g.lineTo(i * 160 + 40, 0); g.lineTo(i * 160 + 26, 470); g.lineTo(i * 160 - 54, 470); g.fill(); }
        g.fillStyle = '#E8674A'; g.fillRect(0, 0, W, 50); for (let i = 0; i < 9; i++) { ell(g, i * 160 + 40, 50, 82, 40); g.fill(); }
        g.fillStyle = '#C98B5E'; g.fillRect(0, 470, W, 250); g.fillStyle = OL; g.fillRect(0, 468, W, 4);
        const sc = burst > 0 ? 1 + (44 - burst) * 0.012 : 1, al = burst > 0 ? burst / 44 : 1;
        const dart = (x, y, ang, col) => {
          g.save(); g.translate(x, y); g.rotate(ang);
          g.strokeStyle = OL; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 64); g.stroke();
          g.strokeStyle = '#E9ECF2'; g.lineWidth = 4; g.stroke();
          g.fillStyle = col; g.strokeStyle = OL; g.lineWidth = 3.5; tri(g, -15, 84, 0, 50, 15, 84); g.fill(); g.stroke();
          g.restore();
        };
        g.save(); g.globalAlpha = al; g.translate(CX, CY); g.scale(sc, sc);
        for (const s of stuck) { const wa = s.a + rot; dart(Math.cos(wa) * (RAD - 8), Math.sin(wa) * (RAD - 8), wa - Math.PI / 2, s.pre ? '#9A9CB8' : charOf(E.ci).col); }
        g.rotate(rot);
        for (let i = 0; i < 8; i++) { g.fillStyle = WC[(i + stage) % 4]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, RAD, i * TAU / 8, (i + 1) * TAU / 8); g.closePath(); g.fill(); }
        g.lineWidth = 6; g.strokeStyle = OL; ell(g, 0, 0, RAD, RAD); g.stroke();
        g.fillStyle = '#fff'; ell(g, 0, 0, RAD * 0.42, RAD * 0.42); g.fill(); g.lineWidth = 4; g.stroke();
        g.fillStyle = '#FF5D5D'; ell(g, 0, 0, RAD * 0.2, RAD * 0.2); g.fill(); g.stroke();
        g.restore();
        others.forEach((o, k) => ghostChar(g, o, 60 + (k % 6) * 34, 706 - Math.floor(k / 6) * 18, { s: 0.55, noTag: true }));
        drawChar(g, CX - 120, 690, E.ci, { face: this.dead ? 'd' : (fly >= 0 ? 'o' : 'n'), s: 1.1 });
        if (fly >= 0) dart(CX, fly, 0, charOf(E.ci).col);
        else if (!this.dead && burst === 0) dart(CX, TY, 0, charOf(E.ci).col);
        if (drop) dart(drop.x, drop.y, drop.r, charOf(E.ci).col);
        for (let i = 0; i < left - (fly >= 0 || this.dead ? 0 : 1); i++) dart(CX + 110 + i * 26, 640, 0, '#C9B8E8');
        txt(g, '과녁 ' + (stage + 1), 1040, 150, 40, '#fff', 'center', OL);
        txt(g, '남은 다트 ' + left, 1040, 200, 28, '#fff', 'center', OL);
        if (fly < 0 && !this.dead && burst === 0) { g.fillStyle = OL; rr(g, CX - 64, 700, 128, 14, 7); g.fill(); g.fillStyle = timer < 70 ? '#FF6B6B' : '#8BE04E'; rr(g, CX - 61, 703, Math.max(6, 122 * timer / LIM), 8, 4); g.fill(); }
      },
      ghost() { return [stage, this.score]; },
      dbg() { return { rot, w, stuck: stuck.map(s => s.a), NEAR, fly, cool, burst, timer, left, lead: Math.ceil((TY - (CY + RAD)) / 42) }; },
    };
  },
});

// 20 ─ 모양 맞추기 ────────────────────────────────────────
GAMES.push({
  id: 'shape', name: '모양 맞추기', icon: '🔷', color: '#7FE0D0', unit: '점', stars: [15, 35, 60], cap: 60, isNew: true,
  how: '다가오는 문과 같은 모양을 들고 있어야 통과! 누를 때마다 들고 있는 모양이 바뀌어요. 뒤로 갈수록 모양이 늘고, 문이 중간에 바뀌기도 해요.',
  ctl: '누르기 = 모양 바꾸기',
  make(E) {
    const R = E.rng, PX = 300, GY = 580, SC = ['#FF7FA8', '#FFD93B', '#7CC8FF', '#B58CFF'];
    let shape = 0, walls = [], dist = 0, sp = 7, nextX = 980, made = 0, passed = 0, ns = 3, t = 0, deadT = 0, pop = 0, note = 0;
    const shp = (g, k, x, y, r, col) => {
      g.fillStyle = col || SC[k]; g.strokeStyle = OL; g.lineWidth = 4; g.lineJoin = 'round';
      if (k === 0) { ell(g, x, y, r, r); g.fill(); g.stroke(); }
      else if (k === 1) { tri(g, x, y - r * 1.1, x + r * 1.05, y + r * 0.8, x - r * 1.05, y + r * 0.8); g.fill(); g.stroke(); }
      else if (k === 2) { rr(g, x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, 6); g.fill(); g.stroke(); }
      else star(g, x, y, r * 1.15, col || SC[k], 0);
    };
    function spawn() {
      const kinds = made < 12 ? 3 : 4, s = Math.floor(R() * kinds), fr = R(), fs = Math.floor(R() * kinds), gp = R();
      walls.push({ x: nextX, s, flip: made > 20 && fr < 0.25 && fs !== s ? fs : -1, n: made });
      if (made === 12) { ns = 4; note = 150; }
      nextX += (Math.max(38, 72 - made * 0.8) + gp * 28) * sp; made++;
    }
    return {
      score: 0, dead: false,
      update(inp) {
        t++; if (pop > 0) pop--; if (note > 0) note--;
        if (this.dead) { deadT++; return; }
        sp = 7 + Math.min(6.5, dist / 5200); dist += sp;
        while (nextX < dist + W + 100) spawn();
        if (inp.pressed) { shape = (shape + 1) % ns; pop = 6; S.tick(); }
        for (const w of walls) {
          const dx = w.x - dist;
          if (w.flip >= 0 && !w.fl && dx < 430) { w.fl = true; w.s = w.flip; w.ft = t; S.pop(); }
          if (!w.done && dx <= 0) {
            if (w.s === shape) { w.done = true; passed++; this.score = passed; S.coin(); FX.text(PX + 40, GY - 190, '통과!', '#FFD93B', 30); }
            else { this.dead = true; S.hit(); FX.burst(PX + 20, GY - 60, '#FF6B6B', 18); }
            break;
          }
        }
        while (walls.length && walls[0].x - dist < -300) walls.shift();
      },
      draw(g, others) {
        sky(g, '#BFF3EA', '#F4FFF6'); clouds(g, dist * 0.08, 70); hills(g, dist * 0.2, 500, '#C9F0C0', 40, 260); hills(g, dist * 0.4, 545, '#A3E0A0', 28, 170);
        ground(g, GY, '#E9D2A6', '#8FDDB0');
        g.fillStyle = 'rgba(59,42,74,.12)'; for (let x = -(dist % 140); x < W; x += 140) { rr(g, x, GY + 46, 54, 10, 5); g.fill(); }
        for (const w of walls) {
          const sx = PX + (w.x - dist); if (sx < -120 || sx > W + 120) continue;
          const open = w.done ? Math.min(1, (dist - w.x) / 60) : 0, warn = w.flip >= 0 && !w.fl && sx - PX < 640, blink = w.fl && t - w.ft < 16;
          g.fillStyle = w.done ? '#CFEFE2' : '#F4F0FA'; g.strokeStyle = OL; g.lineWidth = 5;
          rr(g, sx - 26, 96 - open * 240, 52, GY - 96 - 150, 14); g.fill(); g.stroke();
          if (open < 0.95) { rr(g, sx - 26, GY - 150 * (1 - open), 52, 150 * (1 - open), 14); g.fill(); g.stroke(); }
          const cy = 250 - open * 240;
          g.fillStyle = blink || (warn && t % 12 < 6) ? '#FFE27A' : '#fff'; ell(g, sx, cy, 60, 60); g.fill(); g.stroke();
          shp(g, w.s, sx, cy, 32);
          if (warn) txt(g, '?!', sx + 50, cy - 56, 34, '#FF6B6B', 'center', '#fff');
        }
        others.forEach((o, k) => ghostChar(g, o, PX - 60 - (k % 4) * 40, GY, { s: 0.72, run: t * 0.5 + k, noTag: k > 3 }));
        drawChar(g, PX, GY, E.ci, { run: this.dead ? null : t * 0.5, face: this.dead ? 'd' : 'n', rot: this.dead ? Math.min(1.4, deadT * 0.14) : 0.08 });
        // 내가 든 모양
        const by = GY - 150 - (pop > 0 ? pop * 2 : 0);
        g.strokeStyle = OL; g.lineWidth = 5; g.beginPath(); g.moveTo(PX, GY - 70); g.lineTo(PX, by + 30); g.stroke();
        g.fillStyle = '#fff'; g.lineWidth = 5; ell(g, PX, by, 50, 50); g.fill(); g.stroke();
        shp(g, shape, PX, by, 27 + (pop > 0 ? 4 : 0));
        for (let i = 0; i < ns; i++) { const cx = 640 + (i - (ns - 1) / 2) * 62; g.globalAlpha = i === shape ? 1 : 0.4; shp(g, i, cx, 40, i === shape ? 20 : 15); } g.globalAlpha = 1;
        if (note > 0) txt(g, '새 모양 ★ 등장!', 640, 110, 38, '#B58CFF', 'center', OL);
      },
      ghost() { return [shape, passed]; },
      dbg() { return { shape, ns, sp, dist, next: walls.filter(w => !w.done).slice(0, 2).map(w => ({ dx: w.x - dist, s: w.s, flip: w.flip, fl: !!w.fl })) }; },
    };
  },
});

GAMES.forEach(m => { GAME_BY_ID[m.id] = m; });
