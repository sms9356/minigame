'use strict';
// ───────── 미니게임 4탄: 두더지 잡기 · 가위바위보 (v3.0) ─────────
// games.js 와 같은 규칙: make(E) → { score, dead, fin, update(inp), draw(g, others), ghost() }
// 난수는 E.rng 만 쓰고, 플레이어의 조작과 상관없이 같은 순서로 뽑는다 (모두에게 같은 판).

// 24 ─ 두더지 잡기 ──────────────────────────────────────────
function toyHammer(g, hx, hy, s, dim) {   // s: 0 = 들고 있음, 1 = 내려침 (hy = 구멍 높이)
  const headX = hx, headY = hy - lerp(152, 58, s), ex = hx + lerp(96, 128, s), ey = hy - lerp(274, 98, s);
  const a = Math.atan2(ey - headY, ex - headX);
  g.save(); if (dim) g.globalAlpha *= 0.55;
  g.lineCap = 'round'; g.strokeStyle = OL; g.lineWidth = 15; g.beginPath(); g.moveTo(headX, headY); g.lineTo(ex, ey); g.stroke();
  g.strokeStyle = '#E0A458'; g.lineWidth = 9; g.stroke();
  g.translate(headX, headY); g.rotate(a + Math.PI / 2);
  g.lineWidth = 4; g.strokeStyle = OL;
  g.fillStyle = '#FF6B6B'; rr(g, -44, -24, 88, 48, 18); g.fill(); g.stroke();
  g.fillStyle = '#FFD43B'; rr(g, -50, -27, 16, 54, 7); g.fill(); g.stroke(); rr(g, 34, -27, 16, 54, 7); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.45)'; rr(g, -30, -17, 56, 9, 4); g.fill();
  g.restore();
}
function moleBody(g, x, cy, kind, face, t) {
  g.lineWidth = 4; g.strokeStyle = OL;
  if (kind === 'b') {   // 폭탄
    g.fillStyle = '#3A3A4A'; ell(g, x, cy + 6, 36, 36); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x + 14, cy - 26); g.quadraticCurveTo(x + 28, cy - 50, x + 38, cy - 42); g.stroke();
    g.fillStyle = t % 8 < 4 ? '#FFD93B' : '#FF6B6B'; ell(g, x + 40, cy - 43, 7, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; ell(g, x - 12, cy - 8, 9, 6, -0.5); g.fill();
    g.fillStyle = '#fff'; ell(g, x - 10, cy + 2, 5, 6); g.fill(); ell(g, x + 10, cy + 2, 5, 6); g.fill();
    return;
  }
  const gold = kind === 'g';
  g.fillStyle = gold ? '#FFD43B' : '#A9734B'; ell(g, x, cy, 38, 46); g.fill(); g.stroke();
  g.fillStyle = gold ? '#FFF3BF' : '#E8C9A0'; ell(g, x, cy + 16, 24, 26); g.fill();
  g.fillStyle = 'rgba(255,110,150,.55)'; ell(g, x - 22, cy - 2, 6, 4); g.fill(); ell(g, x + 22, cy - 2, 6, 4); g.fill();
  g.lineWidth = 3;
  for (const m of [-1, 1]) {
    const ex = x + m * 13, ey = cy - 14;
    if (face === 'd') { g.beginPath(); g.moveTo(ex - 5, ey - 5); g.lineTo(ex + 5, ey + 5); g.moveTo(ex + 5, ey - 5); g.lineTo(ex - 5, ey + 5); g.stroke(); }
    else { g.fillStyle = OL; ell(g, ex, ey, 4.6, 5.4); g.fill(); g.fillStyle = '#fff'; ell(g, ex - 1.4, ey - 1.8, 1.7, 1.7); g.fill(); }
  }
  g.fillStyle = '#FF8FB1'; ell(g, x, cy - 3, 9, 6.5); g.fill(); g.stroke();
  g.fillStyle = '#fff'; rr(g, x - 6, cy + 4, 12, 9, 2); g.fill(); g.lineWidth = 2; g.stroke();
  if (gold) { star(g, x + 30, cy - 40, 9, '#fff', t * 0.1); star(g, x - 32, cy - 28, 6, '#fff', -t * 0.1); }
}
GAMES.push({
  id: 'mole', name: '두더지 잡기', icon: '🔨', color: '#C98F5F', unit: '점', stars: [55, 100, 130], cap: 44, isNew: true,
  how: '9개 구멍에서 올라온 두더지를 직접 콩! 황금 두더지 3점, 10마리 연속 +3점. 폭탄은 하트가 줄고 빈 구멍은 잠깐 멈춰요.',
  ctl: '두더지를 터치 · 클릭 (키보드는 숫자 1~9)',
  make(E) {
    const R = E.rng, DUR = 40 * 60, N = 9, RISE = 7;
    const HX = [420, 640, 860, 420, 640, 860, 420, 640, 860], HY = [300, 300, 300, 455, 455, 455, 610, 610, 610];
    let t = 0, cool = 0, hearts = 3, combo = 0, next = 30, shake = 0, face = 'n', faceT = 0, missAt = -1, missT = 0;
    const holes = HX.map(() => null), swing = HX.map(() => 0);   // holes[i] = { k, st, stay, end, hit }
    const upOf = h => { const a = t - h.st; if (a < 0) return 0; if (a < RISE) return a / RISE; if (a < RISE + h.stay) return 1; return Math.max(0, 1 - (a - RISE - h.stay) / RISE); };
    const holeAt = (x, y) => { let best = -1, bd = 1e9; for (let i = 0; i < N; i++) { if (Math.abs(x - HX[i]) > 100 || y < HY[i] - 135 || y > HY[i] + 45) continue; const d = Math.hypot(x - HX[i], y - (HY[i] - 40)); if (d < bd) { bd = d; best = i; } } return best; };
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin || this.dead) return;
        if (++t >= DUR) { this.fin = true; S.win(); return; }
        const k = t / DUR;
        if (cool > 0) cool--; if (missT > 0) missT--; if (shake > 0) shake *= 0.85; if (faceT > 0 && --faceT === 0) face = 'n';
        for (let i = 0; i < N; i++) { if (swing[i] > 0) swing[i]--; if (holes[i] && t >= holes[i].end) holes[i] = null; }
        // 두더지 나오기 (조작과 상관없이 같은 순서)
        if (--next <= 0) {
          const hi = Math.floor(R() * N), r = R(), sr = R(), nr = R();
          const kind = r < 0.12 + k * 0.1 ? 'b' : r > 0.92 ? 'g' : 'm';
          const stay = Math.round((38 - k * 18 + sr * 12) * (kind === 'g' ? 0.6 : 1));
          for (let j = 0; j < N; j++) { const i = (hi + j * 4) % N; if (!holes[i]) { holes[i] = { k: kind, st: t, stay, end: t + RISE * 2 + stay, hit: 0 }; break; } }
          next = Math.round(Math.max(8, 24 - k * 14) + nr * 10);
        }
        const picks = [];
        for (const p of inp.taps || []) { const i = holeAt(p.x, p.y); picks.push(i >= 0 ? i : { x: p.x, y: p.y }); }
        for (const i of inp.keys || []) if (i >= 0 && i < N) picks.push(i);
        for (const pk of picks) {
          if (cool > 0 || this.dead) break;
          if (typeof pk === 'number') swing[pk] = 12;
          const h = typeof pk === 'number' ? holes[pk] : null;
          if (h && !h.hit && upOf(h) >= 0.3) {
            h.hit = t; const x = HX[pk], y = HY[pk];
            if (h.k === 'b') {
              hearts--; combo = 0; cool = 40; shake = 16; face = 'd'; faceT = 50; S.hit();
              FX.burst(x, y - 40, '#555', 20, 8); FX.text(x, y - 120, '펑!', '#FF6B6B', 44);
              if (hearts <= 0) { this.dead = true; return; }
            } else {
              let v = h.k === 'g' ? 3 : 1; combo++;
              const bonus = combo % 10 === 0; if (bonus) v += 3;
              this.score += v; face = 'h'; faceT = 24;
              h.k === 'g' || bonus ? S.perfect() : S.coin();
              FX.burst(x, y - 50, h.k === 'g' ? '#FFD93B' : '#fff', h.k === 'g' ? 18 : 10, 6);
              FX.text(x, y - 130, '+' + v, '#FFD93B', h.k === 'g' || bonus ? 44 : 34);
              if (bonus) FX.text(640, 200, combo + '마리 연속! +3', '#FFD93B', 44);
            }
          } else {   // 헛손질: 빈 구멍(또는 구멍 밖)을 치면 잠깐 손이 멈춘다
            cool = 18; missT = 30; combo = 0; S.bad();
            if (typeof pk === 'number') { missAt = pk; FX.burst(HX[pk], HY[pk], '#C8A574', 8, 4); } else missAt = -1;
          }
        }
      },
      draw(g, others) {
        g.save();
        if (shake > 0.5 && OPT.shake) g.translate(Math.sin(t * 1.9) * shake, Math.cos(t * 2.3) * shake * 0.6);
        sky(g, '#9BE0FF', '#E8FAD8'); clouds(g, t * 0.3, 40); hills(g, t * 0.1, 200, '#9ADB6E', 26, 260);
        g.fillStyle = '#7ACC5A'; g.fillRect(-20, 205, W + 40, H - 185);
        g.fillStyle = '#86D766'; for (let i = 0; i < 12; i++) g.fillRect(i * 120 - 20, 205, 60, H - 185);
        for (let i = 0; i < 15; i++) { g.fillStyle = '#F4E3C3'; g.strokeStyle = OL; g.lineWidth = 3; rr(g, i * 92 - 10, 160, 24, 56, 8); g.fill(); g.stroke(); }
        g.fillStyle = '#F4E3C3'; g.fillRect(-20, 176, W + 40, 11); g.strokeRect(-20, 176, W + 40, 11);
        // 흙 마당
        g.fillStyle = 'rgba(160,112,63,.35)'; rr(g, 300, 215, 680, 470, 60); g.fill();
        for (let i = 0; i < N; i++) {
          const x = HX[i], y = HY[i], h = holes[i];
          g.fillStyle = '#6B4A2E'; ell(g, x, y + 6, 76, 28); g.fill();
          g.fillStyle = '#2B1E14'; ell(g, x, y, 62, 21); g.fill();
          if (h) {
            let u = upOf(h); if (h.hit) u = Math.min(u, Math.max(0, 1 - (t - h.hit) / 14));
            if (u > 0) {
              g.save(); g.beginPath(); g.rect(x - 90, y - 200, 180, 200); g.clip();
              g.translate(x, y + 48 - u * 96); g.scale(0.9, 0.9);
              moleBody(g, 0, 0, h.k, h.hit ? 'd' : 'n', t);
              g.restore();
              if (h.hit && h.k !== 'b' && t - h.hit < 30) for (let s2 = 0; s2 < 3; s2++) star(g, x + Math.cos(t * 0.25 + s2 * 2.1) * 32, y - 84 + Math.sin(t * 0.25 + s2 * 2.1) * 8, 8, '#FFD93B');
            }
          }
          g.fillStyle = '#A0703F'; g.strokeStyle = OL; g.lineWidth = 4;
          g.beginPath(); g.ellipse(x, y + 4, 76, 28, 0, 0.05, Math.PI - 0.05); g.lineTo(x - 62, y + 2); g.ellipse(x, y, 62, 21, 0, Math.PI, 0, true); g.closePath(); g.fill(); g.stroke();
          if (missT > 0 && missAt === i) { g.strokeStyle = 'rgba(255,107,107,' + (missT / 30) + ')'; g.lineWidth = 6; ell(g, x, y + 2, 82, 32); g.stroke(); }
        }
        for (let i = 0; i < N; i++) if (swing[i] > 0) toyHammer(g, HX[i], HY[i], swing[i] / 12);
        others.forEach((o, i) => ghostChar(g, o, 60 + (i % 4) * 58, 340 + Math.floor(i / 4) * 95, { s: 0.55 }));
        drawChar(g, 1130, 520, E.ci, { face, s: 1.3, rot: face === 'd' ? Math.sin(t * 0.5) * 0.15 : 0 });
        if (missT > 0) txt(g, '헛손질!', 1130, 370, 30, '#fff', 'center', OL);
        g.restore();
        const left = 1 - t / DUR;
        g.fillStyle = OL; rr(g, 390, 22, 500, 26, 13); g.fill();
        g.fillStyle = left < 0.2 ? '#FF6B6B' : '#8BE04E'; rr(g, 395, 27, Math.max(12, 490 * left), 16, 8); g.fill();
        txt(g, '♥'.repeat(Math.max(0, hearts)) + '♡'.repeat(3 - Math.max(0, hearts)), W - 30, 60, 40, '#FF6B8B', 'right', OL);
        if (combo >= 3) txt(g, combo + '마리 연속', W - 30, 110, 28, '#FFD93B', 'right', OL);
        if (t < 150) txt(g, '두더지를 직접 콕!', 640, 110, 40, '#fff', 'center', OL);
      },
      ghost() { return [this.score, hearts]; },
      dbg() { return { t, cool, hearts, combo, HX, HY, holes: holes.map(h => h && { k: h.k, up: upOf(h), hit: h.hit, st: h.st, stay: h.stay, end: h.end }) }; },
    };
  },
});

// 25 ─ 가위바위보 ──────────────────────────────────────────
// 손: 0 바위, 1 가위, 2 보.  a 가 b 를 이긴다 ⇔ b === (a + 1) % 3
const RPS_NAME = ['바위', '가위', '보'];
function rpsHand(g, x, y, k, s, flip, col) {
  g.save(); g.translate(x, y); g.scale(s * (flip ? -1 : 1), s);
  g.lineWidth = 4 / s; g.lineJoin = 'round'; g.strokeStyle = OL; g.fillStyle = col || '#FFE0BD';
  const finger = (fx, fy, w, h, a) => { g.save(); g.translate(fx, fy); g.rotate(a); rr(g, -w / 2, -h, w, h + 8, w / 2); g.fill(); g.stroke(); g.restore(); };
  if (k === 1) { finger(-10, -18, 17, 52, -0.28); finger(11, -18, 17, 52, 0.28); }
  if (k === 2) { finger(-24, -14, 15, 40, -0.32); finger(-8, -20, 15, 48, -0.1); finger(8, -20, 15, 48, 0.1); finger(24, -14, 15, 40, 0.32); }
  rr(g, -32, -26, 64, 58, 22); g.fill(); g.stroke();
  if (k === 0) { g.lineWidth = 3 / s; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-18 + i * 16, -26); g.lineTo(-18 + i * 16, -8); g.stroke(); } }
  if (k === 1) { g.lineWidth = 3 / s; g.beginPath(); g.moveTo(-8, -6); g.lineTo(18, -6); g.stroke(); }
  // 엄지
  g.lineWidth = 4 / s;
  if (k === 2) finger(-34, 6, 15, 34, -1.0); else { g.save(); g.translate(-6, 6); rr(g, -24, -9, 40, 18, 9); g.fill(); g.stroke(); g.restore(); }
  g.restore();
}
GAMES.push({
  id: 'rps', name: '가위바위보', icon: '✌️', color: '#B197FC', unit: '점', stars: [6, 15, 25], cap: 60, isNew: true,
  how: '내 손이 바위 → 가위 → 보로 바뀌어요. "이겨라 · 져라 · 비겨라" 문제에 맞는 손이 됐을 때 눌러요. 틀리면 하트가 줄어요.',
  ctl: '누르기 = 손 내기',
  make(E) {
    const R = E.rng, GY = 610;
    let started = false, round = 0, ph = 0, pt = 0, t = 0, hearts = 3, opp = 0, mis = 0, cur = 0, cyc = 0, mine = -1, ok = false, why = '', bt = 22, sp = 15, lim = 100, lastLv = 0;
    const seen = [false, false, false];   // 문제 종류(이겨라 · 져라 · 비겨라)가 처음 나올 때 한 번 뜻과 정답 손을 알려 준다 (설계 기준 B2)
    const MEAN = ['상대를 이기는 손!', '상대에게 지는 손!', '상대와 같은 손!'];
    const MIS = [['이겨라!', '#69DB7C'], ['져라!', '#FF8FB1'], ['비겨라!', '#74C0FC']];
    const answer = () => mis === 0 ? (opp + 2) % 3 : mis === 1 ? (opp + 1) % 3 : opp;
    const oppCi = () => friend(Math.floor(round / 5), E.ci + 1 + Math.floor(round / 5));
    function newRound(self) {
      const a = R(), b = R(), c = R();   // 한 판에 꼭 세 번만 뽑는다
      opp = Math.floor(a * 3); cur = Math.floor(c * 3);
      const s = self.score;
      mis = s < 4 ? 0 : s < 10 ? (b < 0.3 ? 1 : 0) : (b < 0.3 ? 1 : b < 0.5 ? 2 : 0);
      bt = Math.max(12, 22 - s * 0.5); sp = s >= 45 ? 2 : s < 4 ? 24 - s * 2 : Math.max(3, 15 - s * 0.33);   // 처음 네 판은 손이 천천히 바뀐다
      lim = Math.round(Math.max(60, 100 - s * 1.5));   // 생각할 시간: 점점 줄지만 1초 밑으로는 안 줄인다 (설계 기준 B1 · v4.4에서 이 줄이 주석에 묻혀 있던 것을 되살림)
      ph = 0; pt = 0; cyc = 0; mine = -1;
    }
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        t++; pt++;
        if (!started) { started = true; newRound(this); pt = 1; }
        if (ph === 0) {                       // 가위! 바위! 보!
          if (pt % Math.round(bt) === 1 && pt < bt * 3) S.tick();
          if (pt >= bt * 3) { ph = 1; pt = 0; cyc = 0; S.pop(); }
        } else if (ph === 1) {                // 손 고르기
          cyc++; if (cyc >= sp) { cyc = 0; cur = (cur + 1) % 3; S.step(); }
          if (inp.pressed && pt > 2) {
            mine = cur; ok = mine === answer(); why = ok ? '정답!' : '땡!'; seen[mis] = true;
            ph = 2; pt = 0;
          } else if (pt >= lim) { mine = -1; ok = false; why = '시간 초과!'; ph = 2; pt = 0; seen[mis] = true; }
          if (ph === 2) {
            if (ok) {
              this.score++; S.good(); FX.burst(640, 300, '#FFD93B', 16, 7);
              const lv = Math.floor(this.score / 5); if (lv > lastLv) { lastLv = lv; FX.text(640, 318, '속도 UP!', '#FFD93B', 34); }
            } else { hearts--; S.hit(); if (hearts <= 0) { this.dead = true; } }
          }
        } else if (pt >= 46) { round++; newRound(this); }
      },
      draw(g, others) {
        sky(g, '#FFE3EC', '#FFF8E6');
        g.fillStyle = '#FFD1DC'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 160 - 40, 0); g.lineTo(i * 160 + 40, 0); g.lineTo(i * 160 + 120, 330); g.lineTo(i * 160 + 40, 330); g.closePath(); g.fill(); }
        g.fillStyle = '#F7C59F'; g.fillRect(0, 470, W, H - 470); g.fillStyle = OL; g.fillRect(0, 468, W, 4);
        g.fillStyle = '#EDB487'; for (let i = 0; i < 14; i++) g.fillRect(i * 100, 472, 4, H - 472);
        txt(g, 'VS', 640, 420, 70, '#FF6B8B', 'center', OL, 10);
        others.forEach((o, i) => ghostChar(g, o, 60 + (i % 6) * 40, 712 - Math.floor(i / 6) * 16, { s: 0.5, noTag: true }));
        const beat = ph === 0 ? Math.floor(pt / bt) : 3, bob = ph === 0 ? -Math.abs(Math.sin((pt % bt) / bt * Math.PI)) * 30 : 0;
        const won = ph === 2 && ok, lost = ph === 2 && !ok;
        drawChar(g, 300, GY, E.ci, { s: 1.7, face: won ? 'h' : lost ? 'd' : 'o' });
        drawChar(g, 980, GY, oppCi(), { s: 1.7, flip: true, face: won ? 'd' : lost ? 'h' : 'n' });
        // 손
        const myK = ph === 0 ? 0 : ph === 1 ? cur : mine < 0 ? cur : mine;
        rpsHand(g, 470, 400 + bob, myK, 1.25, false, mine < 0 && ph === 2 ? '#DDD' : '#FFE0BD');
        rpsHand(g, 810, 400 + bob, ph === 0 ? 0 : opp, 1.25, true, '#FFE0BD');
        if (ph === 0) txt(g, ['가위!', '바위!', '보!'][Math.min(2, beat)], 640, 170, 70, '#fff', 'center', OL);
        if (ph >= 1) {
          const m = MIS[mis];
          txt(g, m[0], 640, 150, ph === 1 ? 76 : 60, m[1], 'center', OL, 10);
          if (ph === 1 && (!seen[mis] || E.assist)) txt(g, MEAN[mis], 640, 272, 30, '#fff', 'center', OL, 7);
          if (ph === 1) {
            const left = 1 - pt / lim;
            g.fillStyle = OL; rr(g, 440, 210, 400, 22, 11); g.fill();
            g.fillStyle = left < 0.3 ? '#FF6B6B' : '#FFD43B'; rr(g, 444, 214, Math.max(10, 392 * left), 14, 7); g.fill();
          }
          // 차례로 바뀌는 손 (바위 → 가위 → 보)
          for (let i = 0; i < 3; i++) {
            const bx = 520 + i * 120, on = ph === 1 ? i === cur : i === mine;
            g.fillStyle = on ? '#FFF3BF' : 'rgba(255,255,255,.75)'; g.strokeStyle = on ? '#FF922B' : OL; g.lineWidth = on ? 7 : 3;
            rr(g, bx - 48, 590, 96, 104, 18); g.fill(); g.stroke();
            rpsHand(g, bx, 650, i, 0.62, false);
            txt(g, RPS_NAME[i], bx, 680, 20, OL, 'center');
          }
          if (ph === 1) for (let i = 0; i < 2; i++) txt(g, '›', 580 + i * 120, 642, 34, OL, 'center');
          if (ph === 1 && (this.score < 3 || !seen[mis] || E.assist)) txt(g, '이 손일 때!', 520 + answer() * 120, 568, 24, '#FF922B', 'center', OL, 6);   // 처음 세 판: 정답 손 알려 주기
        }
        if (ph === 2) txt(g, why, 640, 250, 56, ok ? '#69DB7C' : '#FF6B6B', 'center', OL, 9);
        txt(g, '♥'.repeat(Math.max(0, hearts)) + '♡'.repeat(3 - Math.max(0, hearts)), W - 30, 60, 40, '#FF6B8B', 'right', OL);
        txt(g, '속도 ' + (lastLv + 1) + '단계', W - 30, 110, 26, '#fff', 'right', OL);
      },
      ghost() { return [this.score, hearts]; },
      dbg() { return { ph, pt, round, opp, mis, cur, cyc, sp, lim, bt, hearts, answer: answer(), mine, ok, seen: seen.slice() }; },
    };
  },
});
