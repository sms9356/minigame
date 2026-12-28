'use strict';
// ───────── 미니게임 6탄 (v5.0): ⚡ 순발력 3종 · 🧠 판단 3종 ─────────
// 설계 기준(docs/미니게임 설계 기준.md)을 따른다.
//   순발력: 가짜 동작을 섞고, 미리 누르면 손해 — 막대 잡기 · 손바닥 피하기 · 뜨거운 감자
//   판단  : 빠르기보다 규칙 종류로 어려워지고, 볼 시간은 1초 넘게, 새 규칙은 처음 나올 때 알림판으로 설명
//           — 색깔 글자 · 다른 하나 찾기 · 방금 그거!
// 무작위 값은 조작과 상관없이 같은 차례로 뽑는다 (같은 씨앗 = 같은 판).

// 동그란 앞발. (x, y) = 손바닥 가운데, down = 손가락이 아래로, grip 0(펼침)~1(쥠), rot = 돌리기, sy = 납작하게
function paw6(g, x, y, s, col, down, grip, rot, sy) {
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s, (down ? -s : s) * (sy || 1));
  g.fillStyle = col; g.strokeStyle = OL; g.lineWidth = 4 / s; g.lineJoin = 'round';
  const k = grip || 0, sp = 1 - k * 0.5;
  for (let i = 0; i < 4; i++) { const a = (-0.78 + i * 0.52) * sp; ell(g, Math.sin(a) * 42, -28 - Math.cos(a) * 18 + k * 16, 13, 18, a); g.fill(); g.stroke(); }
  ell(g, 0, 0, 46, 38); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.38)'; ell(g, 0, 8, 20, 14); g.fill();
  g.restore();
}
function hearts6(g, n) { txt(g, '♥'.repeat(Math.max(0, n)) + '♡'.repeat(3 - Math.max(0, n)), 1046, 38, 40, '#FF6B8B', 'right', OL); }
function bar6(g, left) {
  g.fillStyle = OL; rr(g, 390, 22, 500, 26, 13); g.fill();
  g.fillStyle = left < 0.2 ? '#FF6B6B' : '#8BE04E'; rr(g, 395, 27, Math.max(12, 490 * left), 16, 8); g.fill();
}
// 새 규칙 알림판 (판단 게임: 규칙이 처음 나올 때). a = 지난 프레임, len = 보여 줄 길이
function rule6(g, a, len, head, lines, col, extra) {
  const k = Math.min(1, a / 8, (len - a) / 12);
  if (k <= 0) return;
  g.save(); g.globalAlpha = k;
  g.fillStyle = 'rgba(30,24,50,0.5)'; g.fillRect(0, 0, W, H);
  const y0 = 170 + (1 - k) * 30;
  g.fillStyle = '#FFFDF5'; rr(g, 240, y0, 800, 340, 30); g.fill(); g.lineWidth = 6; g.strokeStyle = OL; g.stroke();
  txt(g, head, 640, y0 + 60, 48, col || '#FF7A3D', 'center', OL);
  lines.forEach((s, i) => txt(g, s, 640, y0 + 140 + i * 56, 38, OL, 'center'));
  if (extra) extra(g, y0);
  if (a > 45) txt(g, '누르면 바로 시작', 640, y0 + 310, 22, '#8C7BA8', 'center');
  g.restore();
}
function others6(g, others, x0, y0) { others.forEach((o, i) => ghostChar(g, o, x0 + (i % 4) * 58, y0 + Math.floor(i / 4) * 95, { s: 0.55 })); }

// ───────── ⚡ 막대 잡기 ─────────
GAMES.push({
  id: 'stick', name: '막대 잡기', icon: '🪵', color: '#E0A867', unit: '점', stars: [140, 195, 230], cap: 44, isNew: true,
  how: '친구가 막대를 놓으면 바로 꽉! 덜 떨어졌을 때 잡을수록 점수가 커요. 흔들기만 할 때 누르면 반칙.',
  ctl: '누르기 = 막대 잡기',
  make(E) {
    const R = E.rng, N = 8, LEN = 40, FALL = 36, PXC = 8.5, LP = LEN * PXC, TOP = 150, HY = TOP + LP;
    const FR = friend(0, E.ci + 5), HE = charOf(FR).body, MY = charOf(E.ci).body;
    let rd = 0, ph = 0, pt = 0, wait = 0, fakeAt = -1, cm = 0, t = 0, msg = '', msgCol = '#fff', got = 0, face = 'n', grip = 0;
    const res = [], why = [];
    function setup() {
      const w = R(), f = R(), p = R();
      wait = 60 + Math.floor(w * 150);
      fakeAt = rd >= 2 && f < 0.6 ? 26 + Math.floor(p * Math.max(1, wait - 50)) : -1;   // 세 번째부터 흔들기(가짜)
      ph = 0; pt = 0; cm = 0; got = 0; face = 'n'; grip = 0;
    }
    setup();
    const shaking = () => ph === 0 && fakeAt >= 0 && pt >= fakeAt && pt < fakeAt + 26;
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.fin) return;
        t++; pt++;
        if (ph === 0) {
          if (pt === fakeAt) S.tick();
          if (inp.pressed) {
            res.push(0); why.push('반칙'); msg = shaking() ? '흔들기에 속았다! 반칙' : '너무 빨랐어요! 반칙'; msgCol = '#FF6B6B';
            S.bad(); ph = 2; pt = 0; face = 'd'; got = -1; grip = 1;
          } else if (pt >= wait) { ph = 1; pt = 0; }
        } else if (ph === 1) {
          cm = LEN * Math.min(1, (pt / FALL) ** 2);
          if (inp.pressed) {
            const v = Math.max(1, Math.round(LEN - cm)); res.push(v); why.push(''); got = 1; face = 'h';
            msg = (cm < 6 ? '번개 손! ' : '') + Math.round(cm) + 'cm에서 꽉! +' + v; msgCol = '#FFD93B';
            S.coin(); FX.burst(640, HY, '#FFD93B', 14); ph = 2; pt = 0;
          } else if (pt >= FALL) { res.push(0); why.push('놓침'); msg = '놓쳤다!'; msgCol = '#FF6B6B'; S.bad(); ph = 2; pt = 0; face = 'd'; got = 0; cm = LEN; }
        } else {
          if (got === 1) grip = Math.min(1, grip + 0.3);
          if (got === 0) cm = LEN * ((FALL + pt) / FALL) ** 2;   // 놓친 막대는 끝까지 떨어진다
          if (pt >= 62) { rd++; if (rd >= N) { this.fin = true; S.win(); } else setup(); }
        }
        this.score = res.reduce((a, b) => a + b, 0);
      },
      draw(g, others) {
        sky(g, '#8FD3FF', '#E6F6FF'); clouds(g, t * 0.3, 60); hills(g, 0, 560, '#BDE6A8', 30, 240);
        ground(g, 610, '#E9D2A6', '#9ADB7E');
        drawChar(g, 300, 680, FR, { s: 1.5, face: got === -1 ? 'h' : ph === 1 ? 'o' : 'n' });
        drawChar(g, 990, 680, E.ci, { s: 1.5, face });
        const sk = shaking(), sh = sk ? Math.sin(pt * 1.7) * 4 : 0;
        const top = TOP + (ph === 0 || got === -1 ? (sk ? 7 : 0) : cm * PXC);
        // 막대 (아래 끝이 0cm, 내 손 높이에서 읽는다)
        if (top < H) {
          g.save(); g.translate(640 + sh, top);
          g.fillStyle = '#F2C27B'; rr(g, -18, 0, 36, LP, 8); g.fill(); g.lineWidth = 4; g.strokeStyle = OL; g.stroke();
          g.fillStyle = '#E0A55A'; g.fillRect(-12, 6, 5, LP - 12);
          for (let k = 1; k <= LEN; k++) { const y = LP - k * PXC; g.fillStyle = OL; g.fillRect(-18, y - 1, k % 5 ? 8 : 15, 2); if (k % 10 === 0) txt(g, String(k), 8, y + 1, 15, OL, 'center'); }
          g.restore();
        }
        // 친구 손 (위) — 쥐고 있다가 놓는다
        const fg = ph === 0 || got === -1 ? (sk ? 0.45 + Math.sin(pt * 1.7) * 0.2 : 1) : 0;
        paw6(g, 640 + sh, TOP - 22, 0.9, HE, true, fg);
        // 내 손 (아래) — 양쪽에서 막대를 콱
        const gap = 78 - grip * 38;
        paw6(g, 640 - gap, HY, 0.82, MY, false, 0, Math.PI / 2);
        paw6(g, 640 + gap, HY, 0.82, MY, false, 0, -Math.PI / 2);
        if (got === 1) { txt(g, Math.round(cm) + 'cm', 640 + 130, HY - 40, 34, '#FFD93B', 'left', OL); }
        others6(g, others, W - 250, 250);
        txt(g, Math.min(rd + 1, N) + ' / ' + N, W - 30, 60, 38, '#fff', 'right', OL);
        if (ph === 0) txt(g, sk ? '…어?' : '기다려…', 640, 600, 50, '#fff', 'center', OL);
        else if (ph === 2) txt(g, msg, 640, 600, 44, msgCol, 'center', OL);
        res.forEach((v, i) => txt(g, (i + 1) + '번  ' + (v > 0 ? '+' + v : why[i]), 36, 170 + i * 40, 26, v > 0 ? '#fff' : '#FFB3B3', 'left', OL));
      },
      ghost() { return [this.score, 0]; },
      dbg() { return { ph, pt, rd, cm, wait, fakeAt, shaking: shaking() }; },
    };
  },
});

// ───────── ⚡ 손바닥 피하기 ─────────
GAMES.push({
  id: 'slap', name: '손바닥 피하기', icon: '🖐️', color: '#FF9F6B', unit: '번', stars: [7, 12, 15], cap: 49, isNew: true,
  how: '친구 손이 내려오면 재빨리 손을 빼요! 번쩍 들기만 하는 가짜에 손을 빼면 하트가 줄어요.',
  ctl: '누르기 = 손 빼기',
  make(E) {
    const R = E.rng, DUR = 45 * 60, OPP = friend(0, E.ci + 7), HE = charOf(OPP).body, MY = charOf(E.ci).body;
    const REST = 385, UP = 270, HIT = 530, WU = 10;   // 친구 손: 쉬는 높이 · 치켜든 높이 · 내 손 높이, 치켜드는 데 10프레임
    let t = 0, hearts = 3, n = 0, st = 'wait', pt = 0, len = 80, P = null, pull = 0, po = 0, oy = REST, face = 'n', oface = 'n';
    let shake = 0, msg = '', msgT = 0, msgCol = '#fff', squish = 0;
    // 한 차례 계획: 기다림 · 가짜 횟수 · 치켜든 채 멈춤 · 가짜 뒤 기다림 · 내려치는 빠르기(프레임) · 연달아 치기
    function plan() {
      const a = R(), b = R(), c = R(), d = R(), e = R(), f = R();
      const p = { wait: Math.round(50 + a * 95 - Math.min(20, n * 1.5)), fakes: n < 2 ? 0 : (b < 0.45 ? 0 : c < 0.65 ? 1 : 2), hold: Math.round(d * 14), fw: 18 + Math.round(e * 28), sp: Math.max(24, 34 - n) };
      if (n >= 8 && f < 0.25) { p.wait = 14; p.fakes = 0; }   // 연달아 한 번 더
      return p;
    }
    P = plan();
    const say = (s, c) => { msg = s; msgCol = c; msgT = 50; };
    const toImpact = () => st === 'wup' ? WU - pt + P.hold + P.sp : st === 'slam' ? P.sp - pt : 0;
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        if (++t >= DUR) { this.fin = true; S.win(); return; }
        pt++; if (msgT > 0) msgT--; if (shake > 0) shake *= 0.85; if (squish > 0) squish--; if (pull > 0) pull--;
        po += ((pull > 0 ? 165 : 0) - po) * 0.45;
        // 상태 진행
        if (st === 'wait') { oy = REST + Math.sin(t * 0.08) * 6; if (pt >= len) { st = P.fakes > 0 ? 'fup' : 'wup'; pt = 0; } }
        else if (st === 'fup') {   // 가짜: 똑같이 치켜들었다가 그냥 내린다
          const L = WU + P.hold;
          oy = pt <= WU ? REST - (REST - UP) * (pt / WU) : pt <= L ? UP : UP + (REST - UP) * Math.min(1, (pt - L) / 12);
          if (pt === WU) S.tick();
          if (pt >= L + 12) { P.fakes--; st = 'wait'; pt = 0; len = P.fw; }
        } else if (st === 'wup') {
          oy = pt <= WU ? REST - (REST - UP) * (pt / WU) : UP;
          if (pt === WU) S.tick();
          if (pt >= WU + P.hold) { st = 'slam'; pt = 0; }
        } else if (st === 'slam') {
          oy = UP + (HIT - UP) * (pt / P.sp) ** 1.6;
          if (pt >= P.sp) {
            if (pull > 0) { this.score++; say('휙! 피했다', '#FFD93B'); S.good(); oface = 'o'; FX.text(640, HIT - 70, '+1', '#FFD93B', 34); }
            else {
              hearts--; squish = 22; shake = 14; face = 'd'; oface = 'h'; S.hit(); say('앗 따가워!', '#FF6B6B'); FX.burst(640, HIT, '#FF8A8A', 14);
              if (hearts <= 0) { this.dead = true; return; }
            }
            st = 'back'; pt = 0;
          }
        } else if (st === 'back') {
          oy = HIT - (HIT - REST) * Math.min(1, pt / 24);
          if (pt >= 24) { n++; P = plan(); st = 'wait'; pt = 0; len = P.wait; face = 'n'; oface = 'n'; }
        }
        // 누르기 = 손 빼기
        if (inp.pressed && pull <= 0 && st !== 'back') {
          if (st === 'wup' || st === 'slam') { pull = toImpact() + 14; S.step(); }
          else {
            hearts--; pull = 22; shake = 8; face = 'd'; S.bad(); say(st === 'fup' ? '움찔! 가짜였어요' : '아직 안 쳤어요!', '#FF6B6B');
            if (hearts <= 0) { this.dead = true; }
          }
        }
      },
      draw(g, others) {
        g.save(); if (shake > 0.5 && OPT.shake) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        sky(g, '#FFE3C2', '#FFF4E6');
        g.fillStyle = 'rgba(255,190,140,0.25)'; for (let i = 0; i < 12; i++) g.fillRect(i * 120 + 20, 0, 50, 470);
        g.fillStyle = '#BFE3FF'; rr(g, 120, 90, 170, 150, 12); g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
        g.fillStyle = OL; g.fillRect(203, 90, 4, 150); g.fillRect(120, 163, 170, 4);
        drawChar(g, 640, 452, OPP, { s: 1.9, face: oface });
        // 탁자
        g.fillStyle = '#C98B5E'; g.beginPath(); g.moveTo(150, 430); g.lineTo(1130, 430); g.lineTo(1280, 720); g.lineTo(0, 720); g.closePath(); g.fill();
        g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
        g.strokeStyle = 'rgba(120,70,30,0.35)'; g.lineWidth = 3; for (let i = 1; i < 5; i++) { const y = 430 + i * 58; g.beginPath(); g.moveTo(150 - i * 30, y); g.lineTo(1130 + i * 30, y); g.stroke(); }
        // 친구 손 그림자 (높이를 알려 준다)
        const sk = 1 - (HIT - oy) / (HIT - UP) * 0.6;
        g.fillStyle = 'rgba(60,30,10,0.22)'; ell(g, 520, HIT + 26, 46 * sk, 14 * sk); g.fill(); ell(g, 760, HIT + 26, 46 * sk, 14 * sk); g.fill();
        // 내 손 (아래, 누르면 뒤로 쏙)
        const sq = squish > 0 ? 0.7 : 1;
        paw6(g, 520, HIT + 40 + po, 1.25, MY, false, 0, 0, sq);
        paw6(g, 760, HIT + 40 + po, 1.25, MY, false, 0, 0, sq);
        // 친구 손 (위에서 내려친다)
        paw6(g, 520, oy, 1.05, HE, true, 0);
        paw6(g, 760, oy, 1.05, HE, true, 0);
        if (squish > 0) for (let s2 = 0; s2 < 3; s2++) star(g, 640 + Math.cos(t * 0.3 + s2 * 2.1) * 120, HIT - 10 + Math.sin(t * 0.3 + s2 * 2.1) * 20, 12, '#FFD93B');
        g.restore();
        others6(g, others, 40, 300);
        bar6(g, 1 - t / DUR); hearts6(g, hearts);
        if (msgT > 0) txt(g, msg, 640, 120, 48, msgCol, 'center', OL);
        else if (t < 150) txt(g, '진짜로 내려칠 때만 손을 빼요!', 640, 120, 36, '#fff', 'center', OL);
      },
      ghost() { return [this.score, hearts]; },
      dbg() { return { st, pt, n, hearts, pull, sp: P.sp, fakes: P.fakes, impactIn: toImpact() }; },
    };
  },
});

// ───────── ⚡ 뜨거운 감자 ─────────
function potato6(g, x, y, s, heat, rot, tt) {
  g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(s, s);
  g.fillStyle = heat > 0.66 ? '#F0743B' : heat > 0.33 ? '#DE8E48' : '#C99A5B'; g.strokeStyle = OL; g.lineWidth = 4 / s;
  ell(g, 0, 0, 34, 26, 0.2); g.fill(); g.stroke();
  g.fillStyle = 'rgba(90,50,20,0.45)'; for (const [a, b] of [[-14, -6], [8, 5], [17, -9], [-4, 12]]) { ell(g, a, b, 3.5, 2.5); g.fill(); }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,' + (0.45 + 0.5 * heat) + ')'; g.lineWidth = 4; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const ox = x - 16 + i * 16, ph = (tt * 0.12 + i * 1.7) % TAU; g.beginPath(); g.moveTo(ox, y - 30 * s); g.quadraticCurveTo(ox + Math.sin(ph) * 10, y - 48 * s, ox, y - (62 + heat * 16) * s); g.stroke(); }
}
GAMES.push({
  id: 'potato', name: '뜨거운 감자', icon: '🥔', color: '#E8A04A', unit: '점', stars: [22, 31, 38], cap: 49, isNew: true,
  how: '감자가 손에 떨어지면 바로 눌러 넘겨요! 빠를수록 3점. 오래 들거나 감자 없이 누르면 하트가 줄어요.',
  ctl: '누르기 = 감자 넘기기',
  make(E) {
    const R = E.rng, DUR = 45 * 60, HOT = 54, PX = 640, PY = 525;
    const FX6 = [190, 410, 640, 870, 1090], FY6 = [430, 345, 315, 345, 430];
    const FR = [0, 1, 2, 3, 4].map(i => friend(i, E.ci + 2 + i * 3)), MY = charOf(E.ci).body;
    let t = 0, hearts = 3, n = 0, st = 'hold', pt = 0, who = 2, to = 0, P = null, len = 70, lock = 0, msg = '', msgT = 0, msgCol = '#fff', shake = 0, lastPts = 0;
    // 한 차례 계획: 들고 있기 · 던지는 척 횟수 · 날아오는 시간 · 다음 친구
    function plan() {
      const a = R(), b = R(), c = R(), d = R(), e = R();
      return { wait: 20 + Math.floor(a * 40), fakes: n < 2 ? 0 : (b < 0.5 ? 0 : c < 0.6 ? 1 : 2), fl: Math.round(Math.max(18, 36 - n * 0.7) + d * 14), to: Math.floor(e * 4) };
    }
    P = plan(); len = 70;
    const say = (s, c) => { msg = s; msgCol = c; msgT = 46; };
    const pass = () => { to = (who + 1 + P.to) % 5; st = 'back'; pt = 0; };
    const fromXY = () => [FX6[who], FY6[who] - 105];
    const burn = function (self) { hearts--; shake = 12; S.hit(); if (hearts <= 0) { self.dead = true; } };
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        if (++t >= DUR) { this.fin = true; S.win(); return; }
        pt++; if (msgT > 0) msgT--; if (lock > 0) lock--; if (shake > 0) shake *= 0.85;
        if (st === 'hold') { if (pt >= len) { st = P.fakes > 0 ? 'fake' : 'wind'; pt = 0; } }
        else if (st === 'fake') { if (pt === 10) S.tick(); if (pt >= 24) { P.fakes--; st = 'hold'; pt = 0; len = 22; } }
        else if (st === 'wind') { if (pt === 10) S.tick(); if (pt >= 12) { st = 'fly'; pt = 0; } }
        else if (st === 'fly') { if (pt >= P.fl) { st = 'mine'; pt = 0; S.step(); } }
        else if (st === 'mine') {
          if (pt >= HOT) { say('앗 뜨거!', '#FF6B6B'); FX.burst(PX, PY, '#FF8A5B', 16); burn(this); if (this.dead) return; pass(); }
        } else if (st === 'back') { if (pt >= 22) { who = to; n++; P = plan(); st = 'hold'; pt = 0; len = P.wait; } }
        if (inp.pressed && lock <= 0) {
          const near = st === 'fly' && P.fl - pt <= 4;
          if (st === 'mine' || near) {
            const r = near ? 0 : pt, v = r <= 14 ? 3 : r <= 26 ? 2 : 1; lastPts = v;
            this.score += v; S.coin(); FX.burst(PX, PY - 20, v === 3 ? '#FFD93B' : '#FFE8A8', v * 5);
            say(v === 3 ? (near ? '받자마자 휙! +3' : '번개! +3') : v === 2 ? '좋아! +2' : '휴~ +1', v === 3 ? '#FFD93B' : '#fff'); pass();
          } else {
            say(st === 'fake' ? '속았다! 던지는 척이었어요' : st === 'fly' ? '아직 안 왔어요!' : '감자가 없어요!', '#FF6B6B'); lock = 20; S.bad(); burn(this);
          }
        }
      },
      draw(g, others) {
        g.save(); if (shake > 0.5 && OPT.shake) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        sky(g, '#FFB36B', '#FFE6BA'); g.fillStyle = '#FFD36B'; ell(g, 1000, 150, 60, 60); g.fill();
        hills(g, 40, 300, '#F2B36F', 26, 200); ground(g, 300, '#9ADB7E', '#B8EC97');
        g.fillStyle = 'rgba(80,140,60,0.25)'; ell(g, 640, 470, 560, 150); g.fill();
        // 친구들 (둥글게)
        for (let i = 0; i < 5; i++) {
          let rot = 0;
          if (i === who && (st === 'fake' || st === 'wind')) { const k = Math.min(1, pt / 12); rot = st === 'fake' ? -Math.sin(Math.min(1, pt / 24) * Math.PI) * 0.35 : -0.35 + k * 0.6; }
          const face = i === who && st === 'fake' ? 'h' : i === who && (st === 'hold' || st === 'wind') ? 'o' : 'n';
          drawChar(g, FX6[i], FY6[i], FR[i], { s: 1.1, face, rot });
        }
        // 감자
        const heat = st === 'mine' ? Math.min(1, pt / HOT) : 0.25;
        if (st === 'hold' || st === 'fake' || st === 'wind') {
          const [x, y] = fromXY(); const sw = st === 'fake' ? -Math.sin(Math.min(1, pt / 24) * Math.PI) * 40 : st === 'wind' ? -40 + Math.min(1, pt / 12) * 60 : Math.sin(t * 0.15) * 3;
          potato6(g, x + sw * 0.6, y + Math.abs(sw) * 0.3, 0.9, heat, sw * 0.02, t);
        } else if (st === 'fly' || st === 'back') {
          const k = Math.min(1, pt / (st === 'fly' ? P.fl : 22)), a = st === 'fly' ? fromXY() : [PX, PY - 10], b = st === 'fly' ? [PX, PY - 10] : [FX6[to], FY6[to] - 105];
          const hgt = st === 'fly' ? 50 + P.fl * 2 : 110;
          potato6(g, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * hgt, 0.95, heat, k * 6, t);
        }
        // 나 (뒷모습) + 손
        drawChar(g, PX, 775, E.ci, { s: 2.0, face: 'b' });
        const up = st === 'mine' ? 1 : 0, wob = st === 'mine' ? Math.sin(t * 0.9) * pt * 0.12 : 0;
        paw6(g, PX - 70 + wob, PY + 30 - up * 8, 0.85, MY, false, 0, 0.35);
        paw6(g, PX + 70 - wob, PY + 30 - up * 8, 0.85, MY, false, 0, -0.35);
        if (st === 'mine') potato6(g, PX + wob, PY - 10, 1.05, heat, Math.sin(t * 0.7) * 0.2, t);
        g.restore();
        others6(g, others, 40, 560);
        bar6(g, 1 - t / DUR); hearts6(g, hearts);
        if (msgT > 0) txt(g, msg, 640, 120, 46, msgCol, 'center', OL);
        else if (st === 'mine') txt(g, '지금!', 640, 120, 60, '#FFD93B', 'center', OL);
        else if (t < 160) txt(g, '감자가 내 손에 오면 바로 콕!', 640, 120, 36, '#fff', 'center', OL);
      },
      ghost() { return [this.score, hearts]; },
      dbg() { return { st, pt, n, hearts, fl: P.fl, fakes: P.fakes, lastPts }; },
    };
  },
});

// ───────── 🧠 색깔 글자 ─────────
GAMES.push({
  id: 'stroop', name: '색깔 글자', icon: '🎨', color: '#FF8FB1', unit: '개', stars: [15, 22, 26], cap: 54, isNew: true,
  how: '글자의 뜻과 색이 같으면 콕, 다르면 꾹 참아요. 규칙이 바뀌면 알림판이 알려 줘요. 틀리면 하트가 줄어요.',
  ctl: '누르기 = 콕 (아니면 참기)',
  make(E) {
    const R = E.rng, DUR = 50 * 60, WIN = 105, GAP = 30;
    const CN = OPT.cb ? ['빨강', '파랑', '노랑', '검정'] : ['빨강', '파랑', '노랑', '초록'];
    const CC = OPT.cb ? ['#F03E3E', '#1C7ED6', '#FAB005', '#343A40'] : ['#F03E3E', '#1C7ED6', '#FAB005', '#2FB344'];
    const NOTE = [
      ['규칙', ['글자의 뜻과 색이 같으면 콕!', '다르면 꾹 참아요'], 110],
      ['규칙이 바뀌어요!', ['이제는 반대로', '뜻과 색이 다르면 콕!'], 170],
      ['표지판을 보세요!', ['카드 위 표지판이 규칙이에요', '표지판대로 콕 · 아니면 참기'], 190],
    ];
    let t = 0, hearts = 3, n = 0, st = 'note', nk = 0, pt = 0, card = null, face = 'n', shake = 0, msg = '', msgT = 0, msgCol = '#fff', last = 0;
    const phase = () => n < 8 ? 0 : n < 16 ? 1 : 2;
    function newCard() {
      const a = R(), b = R(), c = R(), d = R();
      const p = phase(), rule = p === 0 ? 0 : p === 1 ? 1 : (d < 0.5 ? 0 : 1);   // 0 = 같으면 콕, 1 = 다르면 콕
      const go = a < 0.45, same = (rule === 0) === go, w = Math.floor(b * 4);
      card = { w, ink: same ? w : (w + 1 + Math.floor(c * 3)) % 4, rule, go };
    }
    const say = (s, c) => { msg = s; msgCol = c; msgT = 40; };
    function ok(self, s) { self.score++; last = 1; face = 'h'; S.coin(); say(s, '#FFD93B'); FX.burst(640, 380, '#FFD93B', 10); }
    function ng(self, s) { hearts--; last = -1; face = 'd'; shake = 12; S.bad(); say(s, '#FF6B6B'); if (hearts <= 0) { self.dead = true; S.hit(); } }
    const badge = (g, x, y, rule) => {
      g.lineWidth = 5; g.strokeStyle = OL;
      if (rule === 0) { g.fillStyle = cbG('#69DB7C'); ell(g, x, y, 112, 34); g.fill(); g.stroke(); txt(g, '같으면 콕!', x, y + 1, 30, '#fff', 'center', OL, 6); }
      else { g.fillStyle = '#FF922B'; rr(g, x - 112, y - 32, 224, 64, 8); g.fill(); g.stroke(); txt(g, '다르면 콕!', x, y + 1, 30, '#fff', 'center', OL, 6); }
    };
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        if (++t >= DUR) { this.fin = true; S.win(); return; }
        pt++; if (msgT > 0) msgT--; if (shake > 0) shake *= 0.85;
        if (st === 'note') { if (pt >= NOTE[nk][2] || (inp.pressed && pt > 45)) { newCard(); st = 'card'; pt = 0; S.pop(); } return; }
        if (st === 'card') {
          if (inp.pressed) { if (card.go) ok(this, '정답!'); else ng(this, '참아야 했어요!'); st = 'gap'; pt = 0; }
          else if (pt >= WIN) { if (card.go) ng(this, '놓쳤어요!'); else ok(this, '잘 참았어요'); st = 'gap'; pt = 0; }
        } else if (st === 'gap' && pt >= GAP) {
          n++; face = 'n';
          if (n === 8 || n === 16) { st = 'note'; nk = n === 8 ? 1 : 2; pt = 0; S.go(); }
          else { newCard(); st = 'card'; pt = 0; }
        }
      },
      draw(g, others) {
        g.save(); if (shake > 0.5 && OPT.shake) g.translate((Math.random() - 0.5) * shake, 0);
        sky(g, '#FFE3EE', '#FFF8E7');
        g.fillStyle = 'rgba(255,170,200,0.25)'; for (let i = 0; i < 14; i++) { ell(g, (i * 173) % W, 120 + (i * 97) % 560, 26, 26); g.fill(); }
        // 규칙 줄
        const p = phase();
        if (st !== 'note' && p < 2) { g.fillStyle = 'rgba(59,42,74,.85)'; rr(g, 410, 98, 460, 56, 28); g.fill(); txt(g, p === 0 ? '뜻과 색이 같으면 콕!' : '뜻과 색이 다르면 콕!', 640, 127, 32, p === 0 ? '#B2F2BB' : '#FFD8A8', 'center'); }
        // 카드
        if (card && (st === 'card' || st === 'gap')) {
          const k = st === 'card' ? Math.min(1, pt / 6) : 1 - Math.min(1, pt / GAP), dy = st === 'gap' ? -pt * 2 * last : 0;
          g.save(); g.globalAlpha = Math.max(0, k); g.translate(640, 400 + dy); g.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k);
          g.fillStyle = '#fff'; rr(g, -230, -130, 460, 260, 28); g.fill(); g.lineWidth = 6; g.strokeStyle = OL; g.stroke();
          txt(g, CN[card.w], 0, 6, 132, CC[card.ink], 'center', OL, 7);
          if (st === 'card') { const left = 1 - pt / WIN; g.fillStyle = '#E9E3F5'; rr(g, -180, 100, 360, 14, 7); g.fill(); g.fillStyle = left < 0.3 ? '#FF8A8A' : '#B197FC'; rr(g, -180, 100, Math.max(10, 360 * left), 14, 7); g.fill(); }
          g.restore();
          if (p === 2) badge(g, 640, 222, card.rule);
          if (E.assist && st === 'card') txt(g, '뜻: ' + CN[card.w] + ' · 색: ' + CN[card.ink], 640, 575, 28, '#6B5B95', 'center');
        }
        drawChar(g, 1150, 615, E.ci, { s: 1.15, face });
        g.restore();
        others6(g, others, 40, 330);
        bar6(g, 1 - t / DUR); hearts6(g, hearts);
        if (st === 'gap') txt(g, msg, 640, 640, 44, msgCol, 'center', OL);
        if (st === 'note') {
          const N = NOTE[nk];
          rule6(g, pt, N[2], N[0], N[1], nk ? '#FF7A3D' : '#7048E8', nk === 2 ? (gg, y0) => { badge(gg, 470, y0 + 262, 0); badge(gg, 810, y0 + 262, 1); } : null);
        }
      },
      ghost() { return [this.score, hearts]; },
      dbg() { return { st, pt, n, hearts, go: !!(card && card.go), show: st === 'card', rule: card && card.rule }; },
    };
  },
});

// ───────── 🧠 다른 하나 찾기 ─────────
const JELLY6 = ['#FF8FB1', '#FFD93B', '#7CC8FF', '#8BE04E', '#B58CFF', '#FFA94D'];
function jelly6(g, x, y, o, s) {
  const r = 50 * s * o.sz;
  let col = JELLY6[o.c];
  if (o.tone) { const v = parseInt(col.slice(1), 16), mix = c => Math.round(c + (255 - c) * 0.45); col = 'rgb(' + mix(v >> 16) + ',' + mix((v >> 8) & 255) + ',' + mix(v & 255) + ')'; }
  g.save(); g.translate(x, y);
  g.fillStyle = col; g.strokeStyle = OL; g.lineWidth = 4; g.lineJoin = 'round';
  let fy = 0;
  if (o.sh === 0) { ell(g, 0, 0, r, r * 0.92); g.fill(); g.stroke(); }
  else if (o.sh === 1) { rr(g, -r * 0.92, -r * 0.85, r * 1.84, r * 1.7, r * 0.32); g.fill(); g.stroke(); }
  else if (o.sh === 2) { tri(g, 0, -r * 1.05, r * 1.05, r * 0.8, -r * 1.05, r * 0.8); g.fill(); g.stroke(); fy = r * 0.3; }
  else { star(g, 0, 0, r * 1.15, col, 0); fy = r * 0.05; }
  // 머리 장식
  const ty = o.sh === 2 ? -r * 1.05 : o.sh === 3 ? -r * 1.1 : -r * 0.9;
  if (o.acc === 1) { g.fillStyle = cbG('#51CF66'); ell(g, -9, ty - 12, 11, 6, -0.6); g.fill(); g.stroke(); ell(g, 9, ty - 12, 11, 6, 0.6); g.fill(); g.stroke(); }
  else if (o.acc === 2) { g.fillStyle = '#FF6B8B'; tri(g, 0, ty - 4, -20, ty - 16, -20, ty + 8); g.fill(); g.stroke(); tri(g, 0, ty - 4, 20, ty - 16, 20, ty + 8); g.fill(); g.stroke(); ell(g, 0, ty - 4, 6, 6); g.fill(); g.stroke(); }
  // 얼굴
  const es = Math.max(0.7, s * o.sz);
  g.fillStyle = OL; g.strokeStyle = OL; g.lineWidth = 3.5; g.lineCap = 'round';
  const eye = (ex, kind) => {
    if (kind === 0) { ell(g, ex, fy - 6 * es, 5 * es, 6 * es); g.fill(); }
    else { g.beginPath(); g.arc(ex, fy - 3 * es, 6 * es, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  };
  eye(-15 * es, o.eye === 1 ? 1 : 0); eye(15 * es, o.eye >= 1 ? 1 : 0);
  if (o.mouth === 0) { g.beginPath(); g.arc(0, fy + 6 * es, 8 * es, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
  else { ell(g, 0, fy + 11 * es, 5 * es, 6 * es); g.fill(); }
  g.fillStyle = 'rgba(255,120,150,0.45)'; ell(g, -27 * es, fy + 6 * es, 7 * es, 4.5 * es); g.fill(); ell(g, 27 * es, fy + 6 * es, 7 * es, 4.5 * es); g.fill();
  g.restore();
}
GAMES.push({
  id: 'odd', name: '다른 하나 찾기', icon: '🔍', color: '#74C0FC', unit: '개', stars: [9, 16, 22], cap: 48, isNew: true,
  how: '아홉 친구 중 하나만 달라요. 다른 하나를 콕! 색 → 모양 → 장식 → 눈 → 크기 순서로 점점 알쏭달쏭해져요.',
  ctl: '다른 하나를 터치 · 클릭 (키보드는 숫자 1~9)',
  make(E) {
    const R = E.rng, DUR = 45 * 60, CX = [420, 640, 860], CY = [300, 455, 610];
    const CAT = ['c', 'c', 'c', 'sh', 'sh', 'sh', 'acc', 'acc', 'acc', 'eye', 'eye', 'eye', 'sz', 'sz', 'sz'];
    const MIX = ['mouth', 'tone', 'sz', 'eye', 'acc', 'sh'];
    const HINT = { c: '색', sh: '모양', acc: '머리 장식', eye: '눈', sz: '크기', mouth: '입', tone: '색깔' };
    const HINT2 = { c: '색을', sh: '모양을', acc: '머리 장식을', eye: '눈을', sz: '크기를', mouth: '입 모양을', tone: '색깔을 살짝' };
    let t = 0, hearts = 3, n = 0, st = 'play', pt = 0, B = null, wrongAt = -1, wrongT = 0, lock = 0, face = 'n', shake = 0;
    const seen = {};
    function newBoard() {
      const r = []; for (let i = 0; i < 8; i++) r.push(R());
      const base = { sh: Math.floor(r[0] * 4), c: Math.floor(r[1] * 6), eye: Math.floor(r[2] * 3), mouth: r[3] < 0.5 ? 0 : 1, acc: Math.floor(r[4] * 3), sz: 1, tone: 0 };
      const cat = n < CAT.length ? CAT[n] : MIX[Math.floor(r[5] * MIX.length)], sub = n >= CAT.length, odd = Object.assign({}, base);
      if (cat === 'c') odd.c = (base.c + 2 + Math.floor(r[6] * 3)) % 6;
      else if (cat === 'sh') odd.sh = (base.sh + 1 + Math.floor(r[6] * 3)) % 4;
      else if (cat === 'acc') odd.acc = (base.acc + 1 + Math.floor(r[6] * 2)) % 3;
      else if (cat === 'eye') odd.eye = (base.eye + 1 + Math.floor(r[6] * 2)) % 3;
      else if (cat === 'sz') odd.sz = sub ? 0.86 : 0.76;
      else if (cat === 'mouth') odd.mouth = 1 - base.mouth;
      else odd.tone = 1;
      B = { base, odd, cat, ans: Math.floor(r[7] * 9), t0: t, first: !seen[cat] };
      seen[cat] = 1; st = 'play'; pt = 0;
    }
    newBoard();
    const cellAt = (x, y) => { for (let i = 0; i < 9; i++) if (Math.abs(x - CX[i % 3]) < 100 && Math.abs(y - CY[(i / 3) | 0]) < 76) return i; return -1; };
    const hintAt = () => E.assist ? 60 : B.first ? 100 : 300;
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        if (++t >= DUR) { this.fin = true; S.win(); return; }
        pt++; if (wrongT > 0) wrongT--; if (lock > 0) lock--; if (shake > 0) shake *= 0.85;
        if (st === 'win') { if (pt >= 26) { n++; face = 'n'; newBoard(); } return; }
        const picks = [];
        for (const p of inp.taps || []) { const i = cellAt(p.x, p.y); if (i >= 0) picks.push(i); }
        for (const k of inp.keys || []) if (k >= 0 && k < 9) picks.push(k);
        for (const i of picks) {
          if (lock > 0 || this.dead) break;
          if (i === B.ans) { this.score++; face = 'h'; S.coin(); FX.burst(CX[i % 3], CY[(i / 3) | 0], '#FFD93B', 16); FX.text(CX[i % 3], CY[(i / 3) | 0] - 80, HINT[B.cat] + '!', '#FFD93B', 30); st = 'win'; pt = 0; break; }
          hearts--; wrongAt = i; wrongT = 30; lock = 30; face = 'd'; shake = 10; S.bad();
          if (hearts <= 0) { this.dead = true; S.hit(); }
        }
      },
      draw(g, others) {
        g.save(); if (shake > 0.5 && OPT.shake) g.translate((Math.random() - 0.5) * shake, 0);
        sky(g, '#D0EBFF', '#F3FAFF');
        g.fillStyle = '#FFFFFF'; rr(g, 300, 214, 680, 474, 30); g.fill(); g.lineWidth = 6; g.strokeStyle = OL; g.stroke();
        for (let i = 0; i < 9; i++) {
          const x = CX[i % 3], y = CY[(i / 3) | 0];
          g.fillStyle = wrongT > 0 && wrongAt === i ? '#FFE3E3' : st === 'win' && i === B.ans ? '#FFF3BF' : '#F1F3F5'; rr(g, x - 98, y - 72, 196, 144, 20); g.fill();
          const o = i === B.ans ? B.odd : B.base, bob = Math.sin(t * 0.07 + i * 0.9) * 3;
          const pop = st === 'win' && i === B.ans ? 1 + Math.sin(pt * 0.5) * 0.12 : 1;
          g.save(); g.globalAlpha = st === 'win' && i !== B.ans ? 0.35 : 1;
          jelly6(g, x, y + 8 + bob, o, 0.95 * pop);
          g.restore();
          if (wrongT > 0 && wrongAt === i) { g.strokeStyle = '#FF6B6B'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 40, y - 40); g.lineTo(x + 40, y + 40); g.moveTo(x + 40, y - 40); g.lineTo(x - 40, y + 40); g.stroke(); }
        }
        drawChar(g, 1150, 615, E.ci, { s: 1.15, face });
        g.restore();
        others6(g, others, 40, 330);
        bar6(g, 1 - t / DUR); hearts6(g, hearts);
        txt(g, n < 3 && t < 200 ? '다른 하나는 어디?' : (n + 1) + '번째', 640, 120, 38, '#fff', 'center', OL);
        if (st === 'play' && t - B.t0 > hintAt()) txt(g, '힌트: ' + HINT2[B.cat] + ' 잘 봐요', 640, 172, 28, '#1C7ED6', 'center', '#fff', 6);
      },
      ghost() { return [this.score, hearts]; },
      dbg() { return { st, n, hearts, ans: B.ans, cat: B.cat, lock, CX, CY }; },
    };
  },
});

// ───────── 🧠 방금 그거! ─────────
GAMES.push({
  id: 'nback', name: '방금 그거!', icon: '🧠', color: '#B197FC', unit: '개', stars: [15, 23, 28], cap: 54, isNew: true,
  how: '바로 앞에 나온 친구와 같으면 콕, 다르면 참아요. 중간부터는 두 번 앞 친구와 비교! 틀리면 하트가 줄어요.',
  ctl: '누르기 = 콕 (아니면 참기)',
  make(E) {
    const R = E.rng, DUR = 50 * 60, WIN = 90, GAP = 24, SWITCH = 12;
    const LOOK = [0, 1, 2, 6, 7, 8, 10, 11, 15, 19];   // 서로 잘 구별되는 친구들
    const POOL = []; while (POOL.length < 4) { const c = LOOK[Math.floor(R() * LOOK.length)]; if (!POOL.includes(c)) POOL.push(c); }
    const FAR = castFar(4), who = c => FAR ? FAR[POOL.indexOf(c)] : c;   // 고른 캐릭터들로 바꿔 그린다 (문제는 그대로)
    const NOTE = [
      ['규칙', ['바로 앞 친구와 같으면 콕!', '다르면 꾹 참아요'], 110],
      ['규칙이 바뀌어요!', ['이제는 두 번 앞 친구와 비교!', '두 번 앞과 같으면 콕'], 200],
    ];
    const seq = [];
    let t = 0, hearts = 3, n = 0, st = 'note', nk = 0, pt = 0, go = false, face = 'n', shake = 0, msg = '', msgT = 0, msgCol = '#fff', last = 0;
    const kBack = () => n < SWITCH ? 1 : 2;
    function gen() {
      const a = R(), b = R(), c = R();
      const k = kBack(), from = n < SWITCH ? 0 : SWITCH, back = n - k >= 0 ? seq[n - k] : -1, can = n - from >= k;
      let ci;
      if (can && a < 0.36) ci = back;
      else if (k === 2 && n - from >= 1 && b < 0.35 && seq[n - 1] !== back) ci = seq[n - 1];   // 헷갈리게: 바로 앞 친구
      else { const opts = POOL.filter(x => x !== back); ci = opts[Math.floor(c * opts.length)]; }
      seq[n] = ci; go = can && ci === back;
    }
    const say = (s, c) => { msg = s; msgCol = c; msgT = 40; };
    function ok(self, s) { self.score++; last = 1; face = 'h'; S.coin(); say(s, '#FFD93B'); FX.burst(640, 420, '#FFD93B', 10); }
    function ng(self, s) { hearts--; last = -1; face = 'd'; shake = 12; S.bad(); say(s, '#FF6B6B'); if (hearts <= 0) { self.dead = true; S.hit(); } }
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        if (++t >= DUR) { this.fin = true; S.win(); return; }
        pt++; if (msgT > 0) msgT--; if (shake > 0) shake *= 0.85;
        if (st === 'note') { if (pt >= NOTE[nk][2] || (inp.pressed && pt > 45)) { gen(); st = 'card'; pt = 0; S.pop(); } return; }
        if (st === 'card') {
          if (inp.pressed) { if (go) ok(this, '맞아요, 같은 친구!'); else ng(this, '다른 친구였어요!'); st = 'gap'; pt = 0; }
          else if (pt >= WIN) { if (go) ng(this, '같은 친구였어요!'); else ok(this, '잘 참았어요'); st = 'gap'; pt = 0; }
        } else if (st === 'gap' && pt >= GAP) {
          n++; face = 'n';
          if (n === SWITCH) { st = 'note'; nk = 1; pt = 0; S.go(); } else { gen(); st = 'card'; pt = 0; }
        }
      },
      draw(g, others) {
        g.save(); if (shake > 0.5 && OPT.shake) g.translate((Math.random() - 0.5) * shake, 0);
        sky(g, '#3B2A6B', '#7B5FC9');
        for (let i = 0; i < 18; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.25 * Math.sin(t * 0.05 + i)) + ')'; ell(g, (i * 211) % W, 40 + (i * 89) % 260, 2.5, 2.5); g.fill(); }
        // 무대
        g.fillStyle = '#C2255C'; g.fillRect(0, 0, 160, H); g.fillRect(W - 160, 0, 160, H);
        g.fillStyle = 'rgba(0,0,0,0.15)'; for (let i = 0; i < 4; i++) { g.fillRect(20 + i * 36, 0, 10, H); g.fillRect(W - 150 + i * 36, 0, 10, H); }
        g.fillStyle = '#F2C27B'; g.beginPath(); ell(g, 640, 600, 300, 70); g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke();
        g.fillStyle = 'rgba(255,240,180,0.18)'; g.beginPath(); g.moveTo(560, 0); g.lineTo(720, 0); g.lineTo(920, 600); g.lineTo(360, 600); g.closePath(); g.fill();
        if (st !== 'note') { g.fillStyle = 'rgba(20,12,40,.75)'; rr(g, 390, 98, 500, 56, 28); g.fill(); txt(g, kBack() === 1 ? '바로 앞 친구와 같으면 콕!' : '두 번 앞 친구와 같으면 콕!', 640, 127, 30, kBack() === 1 ? '#D0BFFF' : '#FFD8A8', 'center'); }
        if (seq[n] != null && (st === 'card' || st === 'gap')) {
          const k = st === 'card' ? Math.min(1, pt / 7) : 1 - Math.min(1, pt / GAP);
          const y = 600 - (st === 'gap' ? 0 : (1 - k) * -40);
          g.save(); g.globalAlpha = Math.max(0, k);
          drawChar(g, 640, y, who(seq[n]), { s: 2.4 * (0.8 + 0.2 * k), face: st === 'gap' && last > 0 ? 'h' : 'n' });
          nameTag(g, 640, 392, charOf(who(seq[n])).name, charOf(who(seq[n])).col);
          g.restore();
          if (st === 'card') { const left = 1 - pt / WIN; g.fillStyle = 'rgba(255,255,255,.25)'; rr(g, 460, 660, 360, 14, 7); g.fill(); g.fillStyle = left < 0.3 ? '#FF8A8A' : '#D0BFFF'; rr(g, 460, 660, Math.max(10, 360 * left), 14, 7); g.fill(); }
        }
        // 캐주얼 도우미: 앞에 나온 친구를 작게 보여 준다
        if (E.assist && st === 'card') {
          txt(g, '앞에 나온 친구', 1180, 210, 20, '#fff', 'center', OL, 5);
          for (let j = 1; j <= kBack(); j++) if (n - j >= 0) { drawChar(g, 1180, 230 + j * 120, who(seq[n - j]), { s: 0.7, alpha: 0.85 }); txt(g, j === 1 ? '바로 앞' : '두 번 앞', 1180, 250 + j * 120, 18, '#fff', 'center', OL, 4); }
        }
        drawChar(g, 1200, 615, E.ci, { s: 0.95, face });
        g.restore();
        others6(g, others, 30, 330);
        bar6(g, 1 - t / DUR); hearts6(g, hearts);
        if (st === 'gap') txt(g, msg, 640, 200, 40, msgCol, 'center', OL);
        if (st === 'note') {
          const N = NOTE[nk];
          rule6(g, pt, N[2], N[0], N[1], nk ? '#FF7A3D' : '#7048E8', nk === 1 ? (gg, y0) => {
            const P = [POOL[0], POOL[1], POOL[0]];
            P.forEach((c, i) => drawChar(gg, 520 + i * 120, y0 + 290, who(c), { s: 0.62 }));
            txt(gg, '← 콕!', 800, y0 + 262, 30, '#FF7A3D', 'left', OL, 5);
          } : null);
        }
      },
      ghost() { return [this.score, hearts]; },
      dbg() { return { st, pt, n, hearts, go, show: st === 'card' }; },
    };
  },
});
GAMES.forEach(m => { GAME_BY_ID[m.id] = m; });
