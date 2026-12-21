'use strict';
// ───────── 미니게임 1탄: 10종 (2탄 10종은 games2.js) ─────────
// make(E) → { score, dead, fin, update(inp), draw(g, others), ghost() }
//   E = { rng, ci }   others = [{ slot, ci, name, a, b, dead, score }]  (멀티의 다른 사람들)
// 모든 게임은 60fps 고정 스텝 + 시드 난수라서, 같은 시드면 모두에게 같은 판이 나온다.
const GAMES = [];

// 1 ─ 줄넘기 ─────────────────────────────────────────────
GAMES.push({
  id: 'rope', name: '줄넘기', icon: '🪢', color: '#7CC8FF', unit: '번', stars: [10, 25, 45], cap: 60,
  how: '줄이 발밑에 올 때 맞춰 점프! 줄 빠르기가 자꾸 바뀌고, 10번마다 한 단계씩 빨라져요.', ctl: '누르기 = 점프',
  make(E) {
    const R = E.rng, GY = 560, SLOT = [0, -56, 56, -112, 112, -168, 168, -224, 224, -280, 280, -336];
    let th = Math.PI * 0.9, w = TAU / 84, wT = w, y = 0, vy = 0, buf = 0, t = 0, deadT = 0;
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; return; }
        if (inp.pressed) buf = 6;
        if (buf > 0) { buf--; if (y === 0) { vy = 13.5; y = 0.01; buf = 0; S.jump(); } }
        if (y > 0) { y += vy; vy -= 0.95; if (y <= 0) { y = 0; vy = 0; } }
        w += (wT - w) * 0.1; th += w;
        if (th >= TAU) {
          th -= TAU;
          if (y < 16) { this.dead = true; S.hit(); FX.burst(640, GY - 30, '#FF6B6B', 14); }
          else {
            this.score++; S.coin(); FX.text(640, GY - 200, String(this.score), '#FFD93B', 46);
            const tier = Math.floor(this.score / 10);   // 10번마다 한 단계 더 빨라진다
            if (this.score % 10 === 0) { FX.text(640, GY - 280, '속도 UP!', '#FF6B8B', 44); S.good(); }
            const base = TAU / Math.max(34, 84 - this.score * 1.5 - tier * 6);
            wT = this.score >= 6 ? clamp(base * (0.62 + R() * 0.56), TAU / 120, TAU / 34) : base;
          }
        }
      },
      draw(g, others) {
        sky(g, '#7FD4FF', '#DFF6FF'); clouds(g, t * 0.3, 70); hills(g, 0, 470, '#A9E88C', 40, 210);
        ground(g, GY, '#7ACC5A', '#5DB83F');
        const hy = 450, cy = hy + 220 * Math.cos(th), back = Math.sin(th) > 0;
        const rope = () => {
          g.lineCap = 'round'; g.strokeStyle = OL; g.lineWidth = 12;
          g.beginPath(); g.moveTo(238, hy); g.quadraticCurveTo(640, cy, 1042, hy); g.stroke();
          g.strokeStyle = back ? '#E8899A' : '#FF5D73'; g.lineWidth = 6; g.stroke();
        };
        if (back) rope();
        for (const bx of [206, 1074]) {
          g.fillStyle = '#D9A066'; rr(g, bx - 46, GY - 62, 92, 62, 10); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
          g.lineWidth = 3; g.beginPath(); g.moveTo(bx - 46, GY - 31); g.lineTo(bx + 46, GY - 31); g.stroke();
        }
        drawChar(g, 206, GY - 62, (E.ci + 5) % NC, { s: 1.15, face: 'h' });
        drawChar(g, 1074, GY - 62, (E.ci + 9) % NC, { s: 1.15, face: 'h', flip: true });
        others.forEach((o, k) => ghostChar(g, o, 640 + SLOT[(k + 1) % 12], GY - (o.dead ? 0 : Math.max(0, o.a))));
        g.fillStyle = 'rgba(59,42,74,.18)'; ell(g, 640, GY + 4, 30 - y * 0.12, 7); g.fill();
        drawChar(g, 640, GY - y, E.ci, { face: this.dead ? 'd' : (y > 0 ? 'h' : 'n'), rot: this.dead ? Math.min(1.45, deadT * 0.12) : 0 });
        if (!back) rope();
        txt(g, '속도 ' + (Math.floor(this.score / 10) + 1) + '단계', W - 30, 120, 28, '#fff', 'right', OL);
      },
      ghost() { return [Math.round(y), 0]; },
      dbg() { return { th, w, y }; },
    };
  },
});

// 2 ─ 달려라 폴짝 ─────────────────────────────────────────
GAMES.push({
  id: 'run', name: '달려라 폴짝', icon: '🏃', color: '#8BE04E', unit: '점', stars: [200, 500, 1000], cap: 60,
  how: '바위와 낮게 나는 벌은 뛰어넘고, 높이 나는 벌은 그냥 밑으로 지나가요.', ctl: '누르기 = 점프 (길게 누르면 높이, 공중에서 한 번 더)',
  make(E) {
    const R = E.rng, GY = 570, PX = 260;
    let y = 0, vy = 0, jumps = 0, dist = 0, sp = 8.5, obs = [], stars = [], nextX = 1500, t = 0, bonus = 0, deadT = 0;
    function spawn() {
      const d = Math.min(1, dist / 15000), r = R(), x = nextX;
      let wide = 60;
      if (r < 0.5) { const big = R() < 0.25 + d * 0.3; wide = big ? 84 : 50; obs.push({ x, w: wide, h: big ? 70 : 54, y: 0, k: 0 }); }
      else if (r < 0.72) obs.push({ x, w: 60, h: 44, y: 86, k: 1 });
      else if (r < 0.86) obs.push({ x, w: 60, h: 44, y: 10, k: 1 });
      else { const x2 = x + 50 + sp * 26; obs.push({ x, w: 50, h: 54, y: 0, k: 0 }); obs.push({ x: x2, w: 50, h: 54, y: 0, k: 0 }); wide = x2 - x + 50; }
      if (R() < 0.55) { const sx = x + wide + 150 + R() * 120; for (let i = 0; i < 3; i++) stars.push({ x: sx + i * 60, y: 150 + Math.sin(i / 2 * Math.PI) * 50 }); }
      nextX = x + wide + (330 + R() * 330) * Math.pow(sp / 8.5, 0.9) + (R() < 0.15 ? 250 : 0);
    }
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; y += vy; vy -= 0.9; return; }
        sp = 8.5 + Math.min(7, dist / 4000); dist += sp;
        if (inp.pressed && jumps < 2) { vy = jumps ? 13 : 15.5; jumps++; if (y <= 0) y = 0.01; S.jump(); }
        if (y > 0) { y += vy; vy -= (inp.down && vy > 0) ? 0.55 : 0.95; if (y <= 0) { y = 0; vy = 0; jumps = 0; } }
        while (nextX < dist + W + 200) spawn();
        const cl = PX - 19, cr = PX + 19, cb = y + 4, ct = y + 54;
        for (const o of obs) {
          const sx = o.x - dist, l = sx - o.w / 2 + 7, r = sx + o.w / 2 - 7;
          if (cr > l && cl < r && ct > o.y && cb < o.y + o.h - 8) { this.dead = true; vy = 10; S.hit(); FX.burst(PX, GY - y - 30, '#FF6B6B', 16); break; }
        }
        for (const s of stars) {
          if (s.got) continue;
          if (Math.abs(s.x - dist - PX) < 42 && Math.abs(s.y - (y + 30)) < 48) { s.got = true; bonus += 5; S.coin(); FX.text(PX + 30, GY - s.y, '+5', '#FFD93B', 30); }
        }
        while (obs.length && obs[0].x - dist < -300) obs.shift();
        while (stars.length && stars[0].x - dist < -300) stars.shift();
        this.score = Math.floor(dist / 20) + bonus;
      },
      draw(g, others) {
        sky(g, '#8ED8FF', '#E8F9FF'); clouds(g, dist * 0.08, 60);
        hills(g, dist * 0.2, 480, '#BFECAC', 46, 260); hills(g, dist * 0.45, 525, '#98DB7C', 30, 170);
        ground(g, GY, '#E7BC8A', '#7ACC5A');
        g.fillStyle = 'rgba(59,42,74,.13)';
        for (let x = -(dist % 140); x < W; x += 140) { rr(g, x, GY + 46, 54, 10, 5); g.fill(); rr(g, x + 70, GY + 96, 54, 10, 5); g.fill(); }
        for (const s of stars) if (!s.got) star(g, s.x - dist, GY - s.y, 17, '#FFD93B', Math.sin(t * 0.1) * 0.3);
        for (const o of obs) {
          const sx = o.x - dist; if (sx < -100 || sx > W + 100) continue;
          g.lineWidth = 4; g.strokeStyle = OL;
          if (o.k === 0) {
            g.fillStyle = '#9A9CB8'; rr(g, sx - o.w / 2, GY - o.h, o.w, o.h, 18); g.fill(); g.stroke();
            g.fillStyle = '#C3C5DB'; ell(g, sx - o.w * 0.16, GY - o.h * 0.74, o.w * 0.17, o.h * 0.1); g.fill();
            g.fillStyle = OL; ell(g, sx - 9, GY - o.h * 0.42, 3.6, 3.6); g.fill(); ell(g, sx + 9, GY - o.h * 0.42, 3.6, 3.6); g.fill();
            g.lineWidth = 3; g.beginPath(); g.moveTo(sx - 15, GY - o.h * 0.42 - 9); g.lineTo(sx - 5, GY - o.h * 0.42 - 5); g.moveTo(sx + 15, GY - o.h * 0.42 - 9); g.lineTo(sx + 5, GY - o.h * 0.42 - 5); g.stroke();
          } else {
            const by = GY - o.y - o.h / 2 + Math.sin(t * 0.25 + o.x) * 3, fl = Math.sin(t * 0.9) * 8;
            g.fillStyle = 'rgba(255,255,255,.9)'; ell(g, sx - 4, by - 20, 12, 15 + fl * 0.3, -0.4); g.fill(); g.stroke(); ell(g, sx + 12, by - 20, 12, 15 - fl * 0.3, 0.4); g.fill(); g.stroke();
            g.fillStyle = '#FFD93B'; ell(g, sx, by, 29, 21); g.fill(); g.stroke();
            g.fillStyle = OL; g.fillRect(sx - 3, by - 20, 7, 40); g.fillRect(sx + 12, by - 16, 6, 32);
            tri(g, sx + 28, by - 5, sx + 40, by, sx + 28, by + 5); g.fill();
            ell(g, sx - 16, by - 4, 3.6, 3.6); g.fill();
          }
        }
        others.forEach((o, k) => ghostChar(g, o, PX - 22 - (k % 4) * 17, GY - Math.max(0, o.a), { run: t * 0.5 + k }));
        g.fillStyle = 'rgba(59,42,74,.18)'; ell(g, PX, GY + 4, 28, 7); g.fill();
        drawChar(g, PX, GY - Math.max(-260, y), E.ci, { run: (y > 0 || this.dead) ? null : t * 0.5, face: this.dead ? 'd' : 'n', rot: this.dead ? deadT * 0.2 : (y > 0 ? -0.14 : 0) });
      },
      ghost() { return [Math.round(y), 0]; },
      dbg() { return { y, dist, sp, obs, jumps }; },
    };
  },
});

// 3 ─ 둥실 풍선 ───────────────────────────────────────────
GAMES.push({
  id: 'balloon', name: '둥실 풍선', icon: '🎈', color: '#FF9BB5', unit: '점', stars: [150, 350, 600], cap: 60,
  how: '먹구름과 가시덤불 사이를 풍선 타고 날아가요. 가시 성게도 조심!', ctl: '누르고 있기 = 위로 / 떼기 = 아래로',
  make(E) {
    const R = E.rng, PX = 300, ph = [R() * 6.28, R() * 6.28, R() * 6.28];
    let y = 360, vy = 0, dist = 0, sp = 6, stars = [], mines = [], nextS = 1100, nextM = 3600, bonus = 0, t = 0, deadT = 0, free = false;
    const amp = x => Math.min(1, Math.max(0, (x - 600) / 2600));
    const center = x => 360 + (Math.sin(x / 430 + ph[0]) * 120 + Math.sin(x / 181 + ph[1]) * 52 + Math.sin(x / 97 + ph[2]) * 16) * amp(x);
    const gap = x => Math.max(225, 440 - Math.max(0, x - 600) / 75);
    const top = x => Math.max(36, center(x) - gap(x) / 2), bot = x => Math.min(H - 36, center(x) + gap(x) / 2);
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; vy += 0.6; y += vy; return; }
        sp = 6 + Math.min(6, dist / 3200); dist += sp;
        if (inp.down || t > 100) free = true; // 처음엔 누를 때까지 둥실 떠 있는다
        if (free) { vy = clamp(vy + (inp.down ? -0.5 : 0.4), -7.5, 7.5); y += vy; }
        const wx = dist + PX;
        let hit = y - 72 < top(wx) || y + 20 > bot(wx);
        for (const m of mines) {
          const mx = m.x - dist, my = m.y + Math.sin(t * 0.05 + m.p) * m.r;
          if (Math.hypot(mx - PX, my - y) < 38 || Math.hypot(mx - PX, my - (y - 58)) < 36) hit = true;
        }
        if (hit) { this.dead = true; vy = -4; S.hit(); FX.burst(PX, y - 58, charOf(E.ci).col, 16); return; }
        for (const s of stars) {
          if (!s.got && Math.abs(s.x - dist - PX) < 42 && Math.abs(s.y - (y - 16)) < 56) { s.got = true; bonus += 5; S.coin(); FX.text(PX + 30, s.y, '+5', '#FFD93B', 30); }
        }
        while (nextS < dist + W + 100) { stars.push({ x: nextS, y: center(nextS) + (R() - 0.5) * gap(nextS) * 0.5 }); nextS += 420 + R() * 500; }
        while (nextM < dist + W + 100) { mines.push({ x: nextM, y: center(nextM) + (R() < 0.5 ? -1 : 1) * gap(nextM) * (0.27 + R() * 0.13), p: R() * 6, r: 8 + R() * 12 }); nextM += Math.max(560, 1300 - dist / 25) + R() * 500; }
        while (stars.length && stars[0].x - dist < -200) stars.shift();
        while (mines.length && mines[0].x - dist < -200) mines.shift();
        this.score = Math.floor(dist / 20) + bonus;
      },
      draw(g, others) {
        sky(g, '#FFC9A0', '#FFF3DA'); clouds(g, dist * 0.1, 260, 0.6);
        const x0 = -(dist % 40);
        // 먹구름(위)
        g.fillStyle = '#6F74B0'; g.beginPath(); g.moveTo(0, 0);
        for (let x = x0 - 40; x <= W + 40; x += 20) g.lineTo(x, top(dist + x) - 14);
        g.lineTo(W, 0); g.closePath(); g.fill();
        for (let x = x0 - 40; x <= W + 40; x += 40) { ell(g, x, top(dist + x) - 14, 27, 22); g.fill(); }
        g.fillStyle = '#8A8FCB'; for (let x = x0 - 40; x <= W + 40; x += 80) { ell(g, x - 6, top(dist + x) - 22, 13, 8); g.fill(); }
        // 가시덤불(아래)
        g.fillStyle = '#2F9A57';
        for (let x = x0 - 40; x <= W + 40; x += 20) { const by = bot(dist + x); tri(g, x - 9, by + 16, x, by - 4, x + 9, by + 16); g.fill(); }
        g.fillStyle = '#4FB96E'; g.beginPath(); g.moveTo(0, H);
        for (let x = x0 - 40; x <= W + 40; x += 20) g.lineTo(x, bot(dist + x) + 16);
        g.lineTo(W, H); g.closePath(); g.fill();
        g.fillStyle = '#6DCB86'; for (let x = x0 - 40; x <= W + 40; x += 80) { ell(g, x, bot(dist + x) + 40, 16, 9); g.fill(); }
        for (const s of stars) if (!s.got) star(g, s.x - dist, s.y, 17, '#FFD93B', Math.sin(t * 0.1) * 0.3);
        for (const m of mines) {
          const mx = m.x - dist, my = m.y + Math.sin(t * 0.05 + m.p) * m.r;
          if (mx < -60 || mx > W + 60) continue;
          g.fillStyle = '#7A4FB5'; g.strokeStyle = OL; g.lineWidth = 3;
          for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + t * 0.02; tri(g, mx + Math.cos(a - 0.3) * 17, my + Math.sin(a - 0.3) * 17, mx + Math.cos(a) * 32, my + Math.sin(a) * 32, mx + Math.cos(a + 0.3) * 17, my + Math.sin(a + 0.3) * 17); g.fill(); g.stroke(); }
          ell(g, mx, my, 20, 20); g.fill(); g.lineWidth = 4; g.stroke();
          g.fillStyle = '#fff'; ell(g, mx - 7, my - 2, 5, 5); g.fill(); ell(g, mx + 7, my - 2, 5, 5); g.fill();
          g.fillStyle = OL; ell(g, mx - 6, my - 1, 2.4, 2.4); g.fill(); ell(g, mx + 8, my - 1, 2.4, 2.4); g.fill();
        }
        const one = (cx, cy, ci, a, dead, face) => {
          g.save(); g.globalAlpha *= a;
          if (!dead) {
            g.strokeStyle = OL; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx, cy - 26); g.lineTo(cx, cy - 40); g.stroke();
            g.fillStyle = charOf(ci).col; ell(g, cx, cy - 58, 19, 22); g.fill(); g.lineWidth = 4; g.stroke();
            g.fillStyle = 'rgba(255,255,255,.6)'; ell(g, cx - 6, cy - 66, 5, 7, -0.4); g.fill();
          }
          g.restore();
          drawChar(g, cx, cy + 24, ci, { s: 0.8, alpha: a, face, rot: dead ? deadT * 0.15 : clamp(vy * 0.02, -0.2, 0.2) });
        };
        others.forEach((o, k) => { if (!o.dead) { one(PX - 30 - (k % 3) * 20, o.a, o.ci, 0.5, false, 'n'); } });
        one(PX, y, E.ci, 1, this.dead, this.dead ? 'd' : 'n');
      },
      ghost() { return [Math.round(y), 0]; },
      dbg() { return { y, vy, dist, top: top(dist + PX + 40), bot: bot(dist + PX + 40), mines: mines.map(m => ({ dx: m.x - dist - PX, y: m.y, r: m.r })) }; },
    };
  },
});

// 4 ─ 떡 쌓기 ─────────────────────────────────────────────
GAMES.push({
  id: 'stack', name: '떡 쌓기', icon: '🍡', color: '#FFD93B', unit: '점', stars: [12, 25, 40], cap: 60,
  how: '움직이는 떡을 딱 맞춰 떨어뜨려요. 삐져나온 만큼 잘려 나가고, 딱 맞추면 2점! 10층마다 떡이 한 단계씩 빨라져요.', ctl: '누르기 = 떨어뜨리기',
  make(E) {
    const R = E.rng, BH = 46, BASE = 620, COL = ['#FF9BB5', '#FFD93B', '#8BE04E', '#7CC8FF', '#C9A7FF', '#FFB067'];
    let layers = [{ x: 490, w: 300, c: 0 }], cur = null, cam = 0, t = 0, deadT = 0, cuts = [], combo = 0, hop = 0;
    function next() {
      const top = layers[layers.length - 1], left = R() < 0.5;
      const tier = Math.floor((layers.length - 1) / 10);   // 10층마다 한 단계 더 빨라진다
      const v = Math.min(24, 6.5 + layers.length * 0.3 + tier * 2) * (0.85 + R() * 0.3);
      cur = { x: left ? -top.w + 20 : W - 20, w: top.w, v: left ? v : -v, c: layers.length % COL.length };
    }
    next();
    const block = (g, x, y, w, c) => {
      g.fillStyle = COL[c]; rr(g, x, y, w, BH, 15); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
      if (w > 30) { g.fillStyle = 'rgba(255,255,255,.45)'; rr(g, x + 10, y + 8, w - 20, 8, 4); g.fill(); }
    };
    return {
      score: 0, dead: false,
      update(inp) {
        t++; if (hop > 0) hop--;
        for (const c of cuts) { c.vy += 0.8; c.y += c.vy; c.x += c.vx; }
        cuts = cuts.filter(c => c.y < H + 200);
        cam += (Math.max(0, (layers.length - 6) * BH) - cam) * 0.12;
        if (this.dead) { deadT++; return; }
        cur.x += cur.v;
        if (cur.x < 30 && cur.v < 0) cur.v = -cur.v;
        if (cur.x + cur.w > W - 30 && cur.v > 0) cur.v = -cur.v;
        if (inp.pressed) {
          const top = layers[layers.length - 1], yy = BASE - (layers.length + 1) * BH;
          const l = Math.max(cur.x, top.x), r = Math.min(cur.x + cur.w, top.x + top.w);
          if (r - l <= 4) {
            this.dead = true; cuts.push({ x: cur.x, w: cur.w, y: yy, vy: 0, vx: cur.v * 0.3, c: cur.c, me: true }); cur = null; S.hit();
          } else if (Math.abs(cur.x - top.x) < 9) {
            combo++; const grow = combo >= 3 ? Math.min(14, 300 - top.w) : 0;
            layers.push({ x: top.x - grow / 2, w: top.w + grow, c: cur.c }); this.score += 2; S.perfect();
            FX.text(top.x + top.w / 2, yy + cam - 60, combo >= 3 ? '딱! 딱! 딱!' : '딱!', '#FFD93B', 40); FX.burst(top.x + top.w / 2, yy + cam, '#fff', 10);
          } else {
            combo = 0;
            if (cur.x < top.x) cuts.push({ x: cur.x, w: l - cur.x, y: yy, vy: 0, vx: -2, c: cur.c });
            else cuts.push({ x: r, w: cur.x + cur.w - r, y: yy, vy: 0, vx: 2, c: cur.c });
            layers.push({ x: l, w: r - l, c: cur.c }); this.score += 1; S.good();
          }
          if (!this.dead) {
            hop = 10; next();
            if ((layers.length - 1) % 10 === 0) { FX.text(640, 200, '속도 UP!', '#FF6B8B', 46); S.tick(); }
          }
        }
      },
      draw(g, others) {
        sky(g, '#FFD9E6', '#FFF6D6'); clouds(g, t * 0.2 - cam, 90 + cam * 0.3, 0.8);
        g.fillStyle = '#C98B5E'; rr(g, 240, BASE + cam, 800, 60, 14); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
        g.fillStyle = '#A9744A'; g.fillRect(300, BASE + 60 + cam, 40, 200); g.fillRect(940, BASE + 60 + cam, 40, 200);
        layers.forEach((L, i) => { const yy = BASE - (i + 1) * BH + cam; if (yy < H + 10) block(g, L.x, yy, L.w, L.c); });
        for (const c of cuts) { block(g, c.x, c.y + cam, c.w, c.c); if (c.me) drawChar(g, c.x + c.w / 2, c.y + cam, E.ci, { s: 0.75, face: 'd', rot: deadT * 0.1 }); }
        others.forEach((o, k) => {
          const yy = clamp(BASE - (o.a + 1) * BH + cam, 120, H - 10), x = 66 + (k % 3) * 62;
          ghostChar(g, o, x, yy, { s: 0.6, tagUp: 100 });
        });
        if (cur) {
          const yy = BASE - (layers.length + 1) * BH + cam;
          block(g, cur.x, yy, cur.w, cur.c);
          drawChar(g, cur.x + cur.w / 2, yy - (hop > 0 ? Math.sin(hop / 10 * Math.PI) * 26 : 0), E.ci, { s: 0.75, face: hop > 0 ? 'h' : 'n' });
        }
        txt(g, (layers.length - 1) + '층', 36, 160, 34, '#fff', 'left', OL);
        txt(g, '속도 ' + (Math.floor((layers.length - 1) / 10) + 1) + '단계', 36, 204, 24, '#fff', 'left', OL);
      },
      ghost() { return [layers.length, 0]; },
      dbg() { return { cur, top: layers[layers.length - 1], n: layers.length }; },
    };
  },
});

// 5 ─ 벽 타기 ─────────────────────────────────────────────
GAMES.push({
  id: 'wall', name: '벽 타기', icon: '🧗', color: '#C9A7FF', unit: '점', stars: [150, 350, 600], cap: 60,
  how: '가시가 나오면 반대쪽 벽으로 폴짝! 건너뛰면서 가운데 별도 챙겨요.', ctl: '누르기 = 반대쪽 벽으로 점프',
  make(E) {
    const R = E.rng, LX = 455, RX = 825, PY = 480, FL = 13;
    let side = 0, fly = 0, h = 0, sp = 4.2, spikes = [], stars = [], nextY = 560, bonus = 0, t = 0, deadT = 0, buf = 0;
    let cx = LX + 28, yo = 0, dvx = 0, dvy = 0, last = -1, rep = 0;
    const ax = s => s ? RX - 28 : LX + 28;
    function gen() {
      const len = 70 + R() * 110; let s = R() < 0.5 ? 0 : 1;
      if (s === last) { if (++rep >= 2) { s = 1 - s; rep = 0; } } else rep = 0;
      last = s;
      const gp = Math.max(180, 340 - h / 55) + R() * 150;
      spikes.push({ y: nextY, len, s });
      if (R() < 0.5) stars.push({ y: nextY + len + gp * 0.5 });
      nextY += len + gp;
    }
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; dvy += 0.7; cx += dvx; yo += dvy; return; }
        sp = 4.2 + Math.min(5.3, h / 2600); h += sp;
        if (inp.pressed) buf = 8;
        if (fly > 0 && ++fly > FL) { fly = 0; side = 1 - side; S.step(); }
        if (buf > 0) { buf--; if (fly === 0) { fly = 1; buf = 0; S.jump(); } }
        while (nextY < h + 900) gen();
        if (fly > 0) { const f = fly / FL, e = f * f * (3 - 2 * f); cx = lerp(ax(side), ax(1 - side), e); yo = -Math.sin(f * Math.PI) * 26; }
        else { cx = ax(side); yo = 0; }
        if (fly === 0) for (const s of spikes) {
          if (s.s === side && h + 22 > s.y && h - 22 < s.y + s.len) { this.dead = true; dvx = side ? -4 : 4; dvy = -9; S.hit(); FX.burst(cx, PY - 30, '#FF6B6B', 16); break; }
        }
        if (fly >= 3 && fly <= FL - 2) for (const s of stars) {
          if (!s.got && Math.abs(s.y - h) < 64) { s.got = true; bonus += 5; S.coin(); FX.text(640, PY - 70, '+5', '#FFD93B', 30); }
        }
        while (spikes.length && spikes[0].y + spikes[0].len < h - 400) spikes.shift();
        while (stars.length && stars[0].y < h - 400) stars.shift();
        this.score = Math.floor(h / 20) + bonus;
      },
      draw(g, others) {
        sky(g, '#9EDCFF', '#EAF9FF'); clouds(g, 100, 80 + (h * 0.15) % 700 - 200, 0.9);
        for (const [x0, x1] of [[LX - 170, LX], [RX, RX + 170]]) {
          g.fillStyle = '#D99A6C'; g.fillRect(x0, 0, x1 - x0, H);
          g.fillStyle = '#C2834F';
          for (let k = -1; k < 13; k++) { const yy = k * 64 + (h % 64); g.fillRect(x0, yy, x1 - x0, 5); g.fillRect(x0 + ((k + Math.floor(h / 64)) % 2 ? 56 : 112), yy - 64, 5, 64); }
          g.fillStyle = OL; g.fillRect(x0 - 2, 0, 4, H); g.fillRect(x1 - 2, 0, 4, H);
        }
        g.lineWidth = 3.5; g.strokeStyle = OL;
        for (const s of spikes) {
          const yT = PY - (s.y + s.len - h), wx = s.s ? RX : LX, d = s.s ? -1 : 1;
          g.fillStyle = '#FF5D5D';
          for (let yy = 0; yy < s.len - 6; yy += 24) { const hh = Math.min(24, s.len - yy); tri(g, wx, yT + yy, wx + d * 28, yT + yy + hh / 2, wx, yT + yy + hh); g.fill(); g.stroke(); }
        }
        for (const s of stars) if (!s.got) star(g, 640, PY - (s.y - h), 18, '#FFD93B', Math.sin(t * 0.1) * 0.3);
        others.forEach((o, k) => ghostChar(g, o, o.a, PY + 46 + (k % 4) * 24, { s: 0.7, noTag: k > 5 }));
        const lean = fly > 0 ? (side ? -1 : 1) * 0.5 * Math.sin(fly / FL * Math.PI) : (side ? 0.22 : -0.22);
        drawChar(g, cx, PY + yo, E.ci, { face: this.dead ? 'd' : (fly > 0 ? 'h' : 'n'), rot: this.dead ? deadT * 0.25 : lean, flip: !!side, run: fly > 0 ? null : t * 0.5 });
      },
      ghost() { return [Math.round(cx), 0]; },
      dbg() { return { h, side, fly, spikes, sp, FL }; },
    };
  },
});

// 6 ─ 멀리 폴짝 ───────────────────────────────────────────
GAMES.push({
  id: 'leap', name: '멀리 폴짝', icon: '🐸', color: '#4FD1A5', unit: '점', stars: [7, 16, 30], cap: 60,
  how: '꾹 눌러 힘을 모았다가 떼면 점프! 연잎 한가운데(꽃)에 내리면 3점. 너무 오래 서 있으면 가라앉아요.', ctl: '누르고 있기 = 힘 모으기 / 떼기 = 점프',
  make(E) {
    const R = E.rng, GY = 500, NF = 34;
    const plats = [{ x: 300, w: 170 }];
    let idx = 0, px = 300, py = 0, chg = false, p = 0, pd = 1, air = null, cam = 0, sink = 0, t = 0, deadT = 0, vyD = 0;
    function gen() {
      while (plats.length < idx + 8) {
        const n = plats.length, L = plats[n - 1];
        plats.push({ x: L.x + 200 + R() * Math.min(420, 230 + n * 9), w: Math.max(72, 165 - n * 3.2) * (0.8 + R() * 0.4) });
      }
    }
    gen();
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        cam += ((px - 300) - cam) * 0.12;
        if (this.dead) { deadT++; vyD += 0.8; py -= vyD; return; }
        if (air) {
          air.f++; const f = air.f / NF; px = air.x0 + air.d * f; py = 4 * air.hh * f * (1 - f);
          if (air.f >= NF) {
            air = null; py = 0;
            let hit = -1;
            for (let i = idx; i < Math.min(plats.length, idx + 8); i++) if (Math.abs(px - plats[i].x) <= plats[i].w / 2 + 10) { hit = i; break; }
            if (hit < 0) { this.dead = true; S.hit(); FX.burst(px - cam, GY + 40, '#BFE9FF', 20, 8); }
            else {
              const gain = hit - idx;
              if (gain > 0) {
                if (Math.abs(px - plats[hit].x) <= 14) { this.score += gain + 2; S.perfect(); FX.text(px - cam, GY - 110, '한가운데! +' + (gain + 2), '#FFD93B', 34); FX.burst(px - cam, GY, '#FF9BB5', 10); }
                else { this.score += gain; S.good(); FX.text(px - cam, GY - 110, '+' + gain, '#fff', 34); }
                idx = hit; sink = 0; gen();
              }
            }
          }
        } else {
          if (inp.pressed && !chg) { chg = true; p = 0; pd = 1; }
          if (chg) {
            p += pd / 50; if (p >= 1) { p = 1; pd = -1; } else if (p <= 0.04 && pd < 0) pd = 1;
            if (!inp.down) { air = { x0: px, d: 150 + p * 540, hh: 110 + p * 110, f: 0 }; chg = false; S.jump(); }
          }
          if (++sink > 270) { this.dead = true; S.hit(); FX.burst(px - cam, GY + 40, '#BFE9FF', 20, 8); }
        }
      },
      draw(g, others) {
        sky(g, '#A6E3FF', '#E9FBFF'); clouds(g, cam * 0.1, 60); hills(g, cam * 0.25, 430, '#B5E8A0', 40, 240);
        g.fillStyle = '#5BC0F0'; g.fillRect(0, GY + 30, W, H);
        g.fillStyle = 'rgba(255,255,255,.35)';
        for (let i = 0; i < 9; i++) { const x = (((i * 170 - cam * 0.6) % (W + 200)) + W + 200) % (W + 200) - 100; rr(g, x, GY + 70 + (i * 37) % 130, 70, 7, 4); g.fill(); }
        plats.forEach((P, i) => {
          const sx = P.x - cam; if (sx < -200 || sx > W + 200) return;
          const so = i === idx && !air ? Math.max(0, sink - 150) * 0.28 + (sink > 150 ? Math.sin(t * 0.9) * 2 : 0) : 0;
          g.fillStyle = '#3FA34D'; rr(g, sx - P.w / 2, GY + so, P.w, 38, 16); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
          g.fillStyle = '#6CCB5F'; rr(g, sx - P.w / 2 + 6, GY + 5 + so, P.w - 12, 12, 6); g.fill();
          g.fillStyle = '#FF9BB5'; ell(g, sx, GY + 2 + so, 9, 6); g.fill(); g.lineWidth = 2.5; g.stroke();
        });
        others.forEach(o => { const sx = o.a - cam; if (sx > -60 && sx < W + 60) ghostChar(g, o, sx, GY - Math.max(0, o.b), { s: 0.75 }); });
        const sx = px - cam, so = !air && !this.dead ? Math.max(0, sink - 150) * 0.28 : 0;
        drawChar(g, sx, GY - Math.max(-400, py) + so, E.ci, { sx: chg ? 1 + p * 0.25 : 1, sy: chg ? 1 - p * 0.3 : 1, face: this.dead ? 'd' : (air ? 'h' : (sink > 150 ? 'o' : 'n')) });
        g.fillStyle = 'rgba(91,192,240,.55)'; g.fillRect(0, GY + 30, W, 14);
        if (chg) {
          g.fillStyle = OL; rr(g, sx - 62, GY - 124, 124, 24, 12); g.fill();
          g.fillStyle = p > 0.8 ? '#FF6B6B' : p > 0.45 ? '#FFD93B' : '#8BE04E'; rr(g, sx - 57, GY - 119, Math.max(10, 114 * p), 14, 7); g.fill();
        }
        if (chg && (idx < 3 || E.assist) && !this.dead) {   // 처음 세 번: 지금 떼면 떨어질 자리 (연잎 위면 금색)
          const lx = px + 150 + p * 540, mx = lx - cam; let on = false;
          for (let i = idx + 1; i < Math.min(plats.length, idx + 8); i++) if (Math.abs(lx - plats[i].x) <= plats[i].w / 2 + 10) { on = true; break; }
          g.lineWidth = 4; g.strokeStyle = on ? '#FFD93B' : 'rgba(255,255,255,.85)'; ell(g, mx, GY + 12, 34, 12); g.stroke();
          g.fillStyle = on ? '#FFD93B' : '#fff'; tri(g, mx - 12, GY - 42, mx + 12, GY - 42, mx, GY - 20); g.fill(); g.lineWidth = 3; g.strokeStyle = OL; g.stroke();
          if (on) txt(g, '지금 떼기!', mx, GY - 68, 28, '#FFD93B', 'center', OL);
        }
        if (sink > 150 && !air && !this.dead) txt(g, '가라앉는다!', sx, GY - 150, 28, '#FF6B6B', 'center', '#fff');
      },
      ghost() { return [Math.round(px), Math.round(py)]; },
      dbg() { return { px, p, pd, chg, air: !!air, next: plats[idx + 1], cur: plats[idx] }; },
    };
  },
});

// 7 ─ 과일 받기 ───────────────────────────────────────────
GAMES.push({
  id: 'catch', name: '과일 받기', icon: '🍎', color: '#FF8A65', unit: '점', stars: [15, 30, 50], cap: 48,
  how: '45초 동안 떨어지는 과일을 바구니로 받아요. 5개 연속이면 점수 두 배, 폭탄은 -3점!', ctl: '누르기 = 방향 바꾸기',
  make(E) {
    const R = E.rng, GY = 600, DUR = 45 * 60, FR = ['#FF5D5D', '#FFA94D', '#B57BFF', '#8BE04E'];
    let x = 640, dir = 1, items = [], t = 0, next = 50, stun = 0, combo = 0;
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) return;
        if (++t >= DUR) { this.fin = true; return; }
        const k = t / DUR, sp = 7 + k * 3.5;
        if (stun > 0) stun--;
        else {
          if (inp.pressed) { dir = -dir; S.step(); }
          x += dir * sp;
          if (x < 50) { x = 50; dir = 1; } if (x > W - 50) { x = W - 50; dir = -1; }
        }
        if (--next <= 0) {
          const r = R(), kind = r < 0.17 + k * 0.15 ? 'b' : (r > 0.94 ? 'g' : 'f');
          items.push({ x: 70 + R() * (W - 140), y: -40, vy: 4.2 + k * 4 + R() * 1.6, k: kind, c: Math.floor(R() * 4), rot: R() * 6 });
          next = Math.max(13, 42 - k * 26) + R() * 10;
        }
        for (const it of items) {
          it.y += it.vy; it.rot += 0.05;
          if (stun === 0 && it.y > GY - 96 && it.y < GY - 30 && Math.abs(it.x - x) < 48) {
            it.gone = true;
            if (it.k === 'b') { stun = 65; combo = 0; this.score = Math.max(0, this.score - 3); S.hit(); FX.text(x, GY - 130, '-3', '#FF6B6B', 38); FX.burst(x, GY - 80, '#555', 14); }
            else { combo++; const v = (it.k === 'g' ? 5 : 1) * (combo >= 5 ? 2 : 1); this.score += v; S.coin(); FX.text(x, GY - 130, '+' + v, '#FFD93B', 32); }
          } else if (it.y > GY - 6) {
            it.gone = true; if (it.k !== 'b') combo = 0;
            FX.burst(it.x, GY - 6, it.k === 'b' ? '#555' : it.k === 'g' ? '#FFD93B' : FR[it.c], 6, 3);
          }
        }
        items = items.filter(it => !it.gone);
      },
      draw(g, others) {
        sky(g, '#9BE0FF', '#F1FCE3');
        for (let i = 0; i < 5; i++) { g.fillStyle = '#B9814F'; g.fillRect(100 + i * 270 - 16, 120, 32, GY - 120); }
        g.fillStyle = '#5DB83F'; for (let i = 0; i < 16; i++) { ell(g, i * 86, 30 + (i % 3) * 22, 84, 66); g.fill(); }
        g.fillStyle = '#7ACC5A'; for (let i = 0; i < 16; i++) { ell(g, i * 86 + 30, 10 + (i % 2) * 20, 60, 44); g.fill(); }
        ground(g, GY, '#C9A06B', '#7ACC5A');
        others.forEach(o => ghostChar(g, o, o.a, GY, { s: 0.75 }));
        for (const it of items) {
          g.lineWidth = 4; g.strokeStyle = OL;
          if (it.k === 'g') star(g, it.x, it.y, 22, '#FFD93B', it.rot);
          else if (it.k === 'b') {
            g.fillStyle = '#3A3A4A'; ell(g, it.x, it.y, 21, 21); g.fill(); g.stroke();
            g.beginPath(); g.moveTo(it.x + 10, it.y - 19); g.quadraticCurveTo(it.x + 20, it.y - 34, it.x + 26, it.y - 28); g.stroke();
            g.fillStyle = t % 8 < 4 ? '#FFD93B' : '#FF6B6B'; ell(g, it.x + 27, it.y - 29, 5.5, 5.5); g.fill();
            g.fillStyle = '#fff'; ell(g, it.x - 7, it.y - 3, 5, 6); g.fill(); ell(g, it.x + 7, it.y - 3, 5, 6); g.fill();
          } else {
            g.fillStyle = FR[it.c]; ell(g, it.x, it.y, 20, 19); g.fill(); g.stroke();
            g.fillStyle = 'rgba(255,255,255,.5)'; ell(g, it.x - 7, it.y - 7, 5, 4); g.fill();
            g.fillStyle = '#4FBF26'; ell(g, it.x + 6, it.y - 22, 9, 4.5, -0.6); g.fill(); g.lineWidth = 3; g.stroke();
          }
        }
        drawChar(g, x, GY, E.ci, { face: stun > 0 ? 'd' : 'n', flip: dir < 0, run: stun > 0 ? null : t * 0.5, rot: stun > 0 ? Math.sin(t * 0.5) * 0.15 : 0 });
        g.fillStyle = '#D9A066'; g.lineWidth = 4; g.strokeStyle = OL;
        g.beginPath(); g.moveTo(x - 44, GY - 96); g.lineTo(x + 44, GY - 96); g.lineTo(x + 32, GY - 62); g.lineTo(x - 32, GY - 62); g.closePath(); g.fill(); g.stroke();
        g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - 38, GY - 84); g.lineTo(x + 38, GY - 84); g.moveTo(x - 34, GY - 73); g.lineTo(x + 34, GY - 73); g.stroke();
        if (stun > 0) for (let i = 0; i < 3; i++) star(g, x + Math.cos(t * 0.2 + i * 2.1) * 34, GY - 112 + Math.sin(t * 0.2 + i * 2.1) * 8, 8, '#FFD93B');
        const left = 1 - t / DUR;
        g.fillStyle = OL; rr(g, 390, 22, 500, 26, 13); g.fill();
        g.fillStyle = left < 0.2 ? '#FF6B6B' : '#8BE04E'; rr(g, 395, 27, Math.max(12, 490 * left), 16, 8); g.fill();
        if (combo >= 5) txt(g, '연속 ' + combo + '개! 점수 두 배', 640, 78, 28, '#FFD93B', 'center', OL);
      },
      ghost() { return [Math.round(x), 0]; },
      dbg() { return { x, dir, stun, GY, sp: 7 + (t / DUR) * 3.5, items: items.map(it => ({ x: it.x, y: it.y, vy: it.vy, k: it.k })) }; },
    };
  },
});

// 8 ─ 무궁화 꽃이 ─────────────────────────────────────────
GAMES.push({
  id: 'mugung', name: '무궁화 꽃이', icon: '🌺', color: '#FF7FA8', unit: '점', stars: [70, 160, 300], cap: 60,
  how: '술래가 뒤돌아 있을 때만 달려요. 돌아봤을 때 움직이면 탈락! 술래를 터치하면 +50점.', ctl: '누르고 있기 = 달리기 / 떼기 = 멈춤',
  make(E) {
    const R = E.rng, GY = 570, LAP = 2600, PXS = 320, MSG = '무궁화꽃이피었습니다', TG = (E.ci + 6) % NC, TURN = 18;   // 술래가 돌아보는 시간 (멈출 틈)
    let x = 0, lap = 0, v = 0, ph = 0, pt = 0, plen = 0, pk = 1, wl = 0, t = 0, deadT = 0, safe = 0;
    function chant() { ph = 0; pt = 0; plen = Math.floor((75 + R() * 120) * Math.max(0.5, 1 - t / 7200)); pk = 0.6 + R() * 1.3; wl = 45 + Math.floor(R() * 60); }
    chant();
    return {
      score: 0, dead: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; return; }
        pt++; if (safe > 0) safe--;
        if (ph === 0 && pt >= plen) { ph = 1; pt = 0; S.tick(); }
        else if (ph === 1 && pt >= TURN) { ph = 2; pt = 0; }
        else if (ph === 2 && pt >= wl) chant();
        if (inp.down) { v = Math.min(7.6, v + 0.5); if (t % 9 === 0) S.step(); } else { v *= 0.75; if (v < 0.3) v = 0; }
        x += v;
        if (ph === 2 && pt > 3 && v > 0.8 && safe === 0) { this.dead = true; S.hit(); FX.text(PXS, GY - 130, '움직였다!', '#FF6B6B', 40); return; }
        if (x >= LAP) { x = 0; lap++; safe = 50; S.win(); FX.text(PXS + 60, GY - 150, '터치! +50', '#FFD93B', 44); FX.burst(PXS + 60, GY - 60, '#FF9BB5', 20); }
        this.score = Math.floor((lap * LAP + x) / 20) + lap * 50;
      },
      draw(g, others) {
        const tot = lap * LAP + x, watching = ph === 2;
        sky(g, watching ? '#FFC2C2' : '#8ED8FF', watching ? '#FFF0E6' : '#E8F9FF'); clouds(g, tot * 0.08, 150);
        hills(g, tot * 0.2, 490, '#BFECAC', 40, 250);
        ground(g, GY, '#E7CFA0', '#9AD97A');
        g.fillStyle = 'rgba(59,42,74,.12)'; for (let sx = -(tot % 160); sx < W; sx += 160) { rr(g, sx, GY + 50, 60, 10, 5); g.fill(); }
        // 술래와 나무
        const tx = PXS + (LAP + 90 - x);
        if (tx < W + 200) {
          g.fillStyle = '#A9744A'; rr(g, tx + 40, GY - 230, 46, 232, 10); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
          g.fillStyle = '#FF9BB5'; for (const [dx, dy, r] of [[60, -260, 70], [10, -230, 50], [112, -232, 52]]) { ell(g, tx + dx, GY + dy, r, r * 0.85); g.fill(); g.stroke(); }
          drawChar(g, tx, GY, TG, { s: 1.2, face: watching ? 'o' : 'b', flip: true });
        }
        const sxLine = PXS - x - 40; if (sxLine > -20) { g.fillStyle = '#fff'; g.fillRect(sxLine, GY, 10, H - GY); }
        others.forEach((o, k) => { const sx = PXS + (o.a - tot); if (sx > -60 && sx < W + 60) ghostChar(g, o, sx, GY + 8 + (k % 3) * 9, { s: 0.75, run: o.dead ? null : t * 0.4 + k }); });
        drawChar(g, PXS, GY, E.ci, { run: v > 0.5 ? t * 0.6 : null, face: this.dead ? 'o' : (safe > 0 ? 'h' : 'n'), rot: v > 0.5 ? 0.12 : 0 });
        // 술래 상황판
        g.fillStyle = watching ? '#FFE3E3' : '#fff'; rr(g, 330, 18, 620, 112, 26); g.fill(); g.lineWidth = 5; g.strokeStyle = watching ? '#E03131' : OL; g.stroke();
        const turn = ph === 1 ? Math.cos(pt / TURN * Math.PI) : 1;
        drawChar(g, 400, 116, TG, { s: 1.1, face: ph === 2 ? 'o' : 'b', sx: ph === 1 ? Math.max(0.12, Math.abs(turn)) : 1 });
        if (ph === 0) { const n = Math.floor(10 * Math.pow(pt / plen, pk)); txt(g, MSG.slice(0, n), 470, 62, 44, OL, 'left'); }
        else if (ph === 1) txt(g, MSG, 470, 62, 44, '#E03131', 'left');
        else txt(g, '멈춰!!', 470, 62, 50, '#E03131', 'left');
        g.fillStyle = '#E5DDF0'; rr(g, 470, 100, 440, 12, 6); g.fill();
        g.fillStyle = '#FF7FA8'; rr(g, 470, 100, Math.max(12, 440 * x / LAP), 12, 6); g.fill();
        txt(g, '🌺', 918, 104, 22, OL, 'center');
      },
      ghost() { return [Math.round(lap * LAP + x), 0]; },
      dbg() { return { ph, pt, plen, x, lap, v }; },
    };
  },
});

// 9 ─ 다다다 달리기 ───────────────────────────────────────
GAMES.push({
  id: 'dash', name: '다다다 달리기', icon: '👟', color: '#FF6B6B', unit: '점', stars: [1200, 1500, 1800], cap: 30, soloCap: 30,
  how: '버튼을 최대한 빨리 연타해서 100m를 달려요! 빨리 들어올수록 높은 점수.', ctl: '연타 = 달리기',
  make(E) {
    const GY = 560, PXM = 60, PXS = 320;
    let d = 0, v = 0, t = 0, endT = 0;
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) { endT++; v *= 0.94; d += v / 60; return; }
        t++;
        if (inp.pressed) { v = Math.min(13, v + 1.5); S.step(); }
        v *= 0.975; d += v / 60;
        if (d >= 100) { this.fin = true; this.score = 1000 + Math.max(0, Math.round((20 - t / 60) * 100)); FX.text(PXS, GY - 160, '골인!', '#FFD93B', 56); FX.burst(PXS, GY - 60, '#FFD93B', 24, 9); }
        else this.score = Math.round(d * 10);
      },
      draw(g, others) {
        sky(g, '#8ED8FF', '#DDF5FF'); clouds(g, d * 6, 50);
        g.fillStyle = '#B9A7FF'; g.fillRect(0, 300, W, 150); g.fillStyle = OL; g.fillRect(0, 298, W, 4);
        for (let i = 0; i < 40; i++) {
          const sx = (((i * 70 - d * 20) % (W + 140)) + W + 140) % (W + 140) - 70;
          g.fillStyle = CHARS[i % NC].body; ell(g, sx, 340 + (i % 3) * 34 + Math.sin(t * 0.2 + i) * 4, 16, 16); g.fill();
        }
        g.fillStyle = '#7ACC5A'; g.fillRect(0, 450, W, 60);
        g.fillStyle = '#E8674A'; g.fillRect(0, 500, W, 220); g.fillStyle = OL; g.fillRect(0, 498, W, 4);
        g.fillStyle = 'rgba(255,255,255,.75)'; for (const yy of [520, 600, 680]) g.fillRect(0, yy, W, 5);
        for (let m = 0; m <= 100; m += 10) {
          const sx = PXS + (m - d) * PXM; if (sx < -100 || sx > W + 100) continue;
          if (m === 100) { for (let i = 0; i < 11; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : OL; g.fillRect(sx + j * 20, 500 + i * 20, 20, 20); } }
          else { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(sx, 500, 5, 220); txt(g, m + 'm', sx + 12, 700, 24, '#fff', 'left'); }
        }
        others.forEach((o, k) => { const sx = PXS + (o.a / 10 - d) * PXM; if (sx > -60 && sx < W + 60) ghostChar(g, o, sx, GY - 16 + (k % 5) * 30 - 30, { s: 0.75, run: t * 0.6 + k }); });
        drawChar(g, PXS, GY + 30, E.ci, { run: d * 5, rot: Math.min(0.25, v * 0.02), face: this.fin ? 'h' : 'n' });
        // 진행 막대
        g.fillStyle = OL; rr(g, 340, 26, 600, 20, 10); g.fill();
        g.fillStyle = '#fff'; rr(g, 344, 30, 592, 12, 6); g.fill();
        others.forEach(o => { g.fillStyle = charOf(o.ci).col; ell(g, 350 + 580 * clamp(o.a / 1000, 0, 1), 36, 7, 7); g.fill(); });
        g.fillStyle = charOf(E.ci).col; ell(g, 350 + 580 * clamp(d / 100, 0, 1), 36, 11, 11); g.fill(); g.lineWidth = 3; g.strokeStyle = OL; g.stroke();
        txt(g, (t / 60).toFixed(2) + '초', 640, 82, 40, '#fff', 'center', OL);
        txt(g, Math.min(100, Math.floor(d)) + 'm', 640, 124, 28, '#FFD93B', 'center', OL);
      },
      ghost() { return [Math.round(d * 10), 0]; },
    };
  },
});

// 10 ─ 번쩍 반응 ──────────────────────────────────────────
GAMES.push({
  id: 'react', name: '번쩍 반응', icon: '⚡', color: '#9B7BFF', unit: '점', stars: [1000, 1500, 1850], cap: 50,
  how: '상자에서 친구가 튀어나오면 바로 누르기! 가시 고슴도치(가짜)에 속으면 -150점. 6번 합산.', ctl: '누르기 = 잡기',
  make(E) {
    const R = E.rng, N = 6, FRIEND = (E.ci + 3) % NC;
    let rd = 0, ph = 0, pt = 0, waitLen = 0, decoyAt = -1, t = 0, res = [], msg = '', msgCol = '#fff';
    function setup() { waitLen = 80 + Math.floor(R() * 150); decoyAt = (rd >= 1 && R() < 0.6) ? 35 + Math.floor(R() * Math.max(1, waitLen - 80)) : -1; ph = 0; pt = 0; }
    setup();
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) return;
        t++; pt++;
        if (ph === 0) {
          if (decoyAt >= 0 && pt === decoyAt) S.tick();
          if (inp.pressed) { res.push(-150); msg = '너무 빨랐어요! -150'; msgCol = '#FF6B6B'; S.bad(); ph = 2; pt = 0; }
          else if (pt >= waitLen) { ph = 1; pt = 0; S.pop(); }
        } else if (ph === 1) {
          if (inp.pressed) { const ms = Math.round(pt * 16.67), v = Math.max(20, 600 - ms); res.push(v); msg = (ms / 1000).toFixed(2) + '초!  +' + v; msgCol = '#FFD93B'; S.coin(); FX.burst(640, 330, '#FFD93B', 16); ph = 2; pt = 0; }
          else if (pt > 90) { res.push(0); msg = '놓쳤다!'; msgCol = '#FF6B6B'; S.bad(); ph = 2; pt = 0; }
        } else if (pt >= 55) { rd++; if (rd >= N) this.fin = true; else setup(); }
        this.score = Math.max(0, res.reduce((a, b) => a + b, 0));
      },
      draw(g) {
        sky(g, '#6C4FC9', '#B79CFF');
        g.fillStyle = '#8E6FE8'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 160 - 40, 0); g.lineTo(i * 160 + 40, 0); g.lineTo(i * 160 + 10, H); g.lineTo(i * 160 - 70, H); g.fill(); }
        g.fillStyle = '#E8674A'; g.fillRect(0, 0, W, 60); for (let i = 0; i < 9; i++) { ell(g, i * 160 + 40, 60, 82, 44); g.fill(); }
        g.fillStyle = '#C98B5E'; g.fillRect(0, 580, W, 140); g.fillStyle = OL; g.fillRect(0, 578, W, 4);
        const decoy = ph === 0 && decoyAt >= 0 && pt >= decoyAt && pt < decoyAt + 32;
        const up = ph === 1 ? Math.min(1, pt / 4) : (ph === 2 && res[res.length - 1] > 0 ? 1 : 0);
        if (up > 0) drawChar(g, 640, 440 - up * 60, FRIEND, { s: 2, face: ph === 2 ? 'h' : 'o' });
        if (decoy) {
          const u = Math.min(1, (pt - decoyAt) / 4), cy = 420 - u * 70;
          g.fillStyle = '#8D5A36'; g.strokeStyle = OL; g.lineWidth = 4;
          for (let i = 0; i < 9; i++) { const a = Math.PI + i * Math.PI / 8; tri(g, 640 + Math.cos(a - 0.2) * 60, cy + Math.sin(a - 0.2) * 60, 640 + Math.cos(a) * 92, cy + Math.sin(a) * 92, 640 + Math.cos(a + 0.2) * 60, cy + Math.sin(a + 0.2) * 60); g.fill(); g.stroke(); }
          ell(g, 640, cy, 64, 60); g.fill(); g.stroke();
          g.fillStyle = '#F1D9B7'; ell(g, 640, cy + 14, 44, 36); g.fill();
          g.fillStyle = OL; ell(g, 622, cy + 4, 6, 6); g.fill(); ell(g, 658, cy + 4, 6, 6); g.fill(); ell(g, 640, cy + 22, 7, 5); g.fill();
        }
        // 상자
        g.fillStyle = '#FF7FA8'; rr(g, 520, 410, 240, 180, 20); g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
        g.fillStyle = '#FFD93B'; g.fillRect(622, 412, 36, 176); g.fillRect(522, 480, 236, 30);
        g.fillStyle = '#FF5D8F'; rr(g, 506, 396, 268, 36, 14); g.fill(); g.stroke();
        txt(g, Math.min(rd + 1, N) + ' / ' + N, 640, 110, 40, '#fff', 'center', OL);
        if (ph === 0) txt(g, decoy ? '…어?' : '기다려…', 640, 200, 60, '#fff', 'center', OL);
        else if (ph === 1) txt(g, '지금!', 640, 200, 96, '#FFD93B', 'center', OL, 16);
        else txt(g, msg, 640, 200, 56, msgCol, 'center', OL);
        res.forEach((v, i) => txt(g, (i + 1) + '회  ' + (v > 0 ? '+' + v : v), 60, 200 + i * 44, 30, v > 0 ? '#fff' : '#FFB3B3', 'left', OL));
      },
      ghost() { return [0, 0]; },
      dbg() { return { ph, pt }; },
    };
  },
});

const GAME_BY_ID = {};
GAMES.forEach(m => { GAME_BY_ID[m.id] = m; });
