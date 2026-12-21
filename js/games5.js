'use strict';
// ───────── 미니게임 5탄: 뽀글 낚시 · 비눗방울 불기 · 꿀벌 지그재그 · 외줄 타기 · 순서대로 콕콕 (v4.2) ─────────
// games.js 와 같은 규칙: make(E) → { score, dead, fin, update(inp), draw(g, others), ghost() }
// 난수는 E.rng 만 쓰고, 플레이어의 조작과 상관없이 같은 순서로 뽑는다 (모두에게 같은 판).

const hearts3 = (g, h) => txt(g, '♥'.repeat(Math.max(0, h)) + '♡'.repeat(3 - Math.max(0, h)), 904, 36, 34, '#FF6B8B', 'left', OL);   // 시간 막대 오른쪽 (대결 점수판과 안 겹치게)
function timeBar(g, left) {
  g.fillStyle = OL; rr(g, 390, 22, 500, 26, 13); g.fill();
  g.fillStyle = left < 0.2 ? '#FF6B6B' : '#8BE04E'; rr(g, 395, 27, Math.max(12, 490 * left), 16, 8); g.fill();
}

// 26 ─ 뽀글 낚시 ──────────────────────────────────────────
const FISH = {   // r 크기 · v 속도 · p 점수 · bk 감아올리는 속도 · y 깊이 · c 색
  s: { r: 22, v: [2.2, 3.2], p: 1, bk: 14, y: [290, 460], c: ['#74C0FC', '#FFA94D', '#B197FC'] },
  m: { r: 32, v: [1.6, 2.4], p: 3, bk: 10, y: [340, 560], c: ['#FF8787', '#63E6BE', '#FFD43B'] },
  b: { r: 46, v: [1.0, 1.5], p: 6, bk: 6, y: [500, 640], c: ['#5C7CFA', '#F783AC'] },
  g: { r: 24, v: [3.8, 4.6], p: 10, bk: 12, y: [560, 660], c: ['#FFD43B'] },
  j: { r: 30, v: [0.6, 1.0], p: 0, bk: 18, y: [300, 640], c: ['#FFC9E3'] },
  o: { r: 28, v: [0.7, 0.9], p: 0, bk: 5, y: [450, 650], c: ['#A9734B'] },
};
function drawFish(g, f, t) {
  const k = FISH[f.k], r = k.r, d = f.vx >= 0 ? 1 : -1;
  g.save(); g.translate(f.x, f.y + (f.k === 'j' ? Math.sin(t * 0.08 + f.ph) * 8 : 0)); g.lineWidth = 4; g.strokeStyle = OL; g.lineJoin = 'round';
  if (f.k === 'j') {   // 해파리
    g.globalAlpha *= 0.92; g.fillStyle = f.c;
    g.beginPath(); g.ellipse(0, 0, r, r * 0.8, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
    g.lineWidth = 3;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 10, 2); for (let s = 1; s <= 4; s++) g.lineTo(i * 10 + Math.sin(t * 0.15 + s + i) * 5, 2 + s * 10); g.stroke(); }
    g.fillStyle = OL; ell(g, -9, -8, 3, 4); g.fill(); ell(g, 9, -8, 3, 4); g.fill();
    g.restore(); return;
  }
  if (f.k === 'o') {   // 장화
    g.rotate(Math.sin(t * 0.05 + f.ph) * 0.2); g.fillStyle = f.c;
    g.beginPath(); g.moveTo(-14, -30); g.lineTo(10, -30); g.lineTo(10, 8); g.lineTo(28, 12); g.lineTo(28, 26); g.lineTo(-14, 26); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#7A4F2E'; g.fillRect(-14, 18, 42, 8); g.strokeRect(-14, 18, 42, 8);
    g.restore(); return;
  }
  g.scale(d, 1);
  const wag = Math.sin(t * 0.25 + f.ph) * 0.25;
  g.fillStyle = f.c;
  g.save(); g.translate(-r * 1.1, 0); g.rotate(wag); tri(g, 4, 0, -r * 0.75, -r * 0.6, -r * 0.75, r * 0.6); g.fill(); g.stroke(); g.restore();
  ell(g, 0, 0, r * 1.25, r * 0.8); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.4)'; ell(g, r * 0.1, -r * 0.35, r * 0.6, r * 0.18); g.fill();
  g.lineWidth = 3; g.beginPath(); g.moveTo(-r * 0.2, -r * 0.6); g.lineTo(r * 0.1, -r * 1.05); g.lineTo(r * 0.4, -r * 0.65); g.stroke();
  g.fillStyle = '#fff'; ell(g, r * 0.62, -r * 0.12, r * 0.22, r * 0.22); g.fill(); g.stroke();
  g.fillStyle = OL; ell(g, r * 0.68, -r * 0.12, r * 0.1, r * 0.11); g.fill();
  if (f.k === 'g') { star(g, -r * 0.3, -r * 1.2, 8, '#fff', t * 0.1); star(g, r * 0.4, r * 0.9, 6, '#fff', -t * 0.1); }
  g.restore();
}
GAMES.push({
  id: 'fish', name: '뽀글 낚시', icon: '🎣', color: '#4DABF7', unit: '점', stars: [30, 60, 95], cap: 48, isNew: true,
  how: '흔들리는 낚싯바늘이 물고기를 향할 때 던져요! 큰 물고기일수록 점수는 높지만 천천히 올라와요. 황금 물고기 10점, 장화는 0점. 해파리를 건드리면 하트가 줄어요. 45초 동안 몇 점?',
  ctl: '누르기 = 낚싯바늘 던지기',
  make(E) {
    const R = E.rng, DUR = 45 * 60, PX = 640, PY = 118, L0 = 112, SEA = 206;
    let t = 0, ta = 0, st = 0, len = L0, ang = 0, got = null, hearts = 3, shock = 0, face = 'n', faceT = 0, next = 20, combo = 0;
    const fs = [];
    const spawn = pre => {   // 한 마리에 난수 5번 (조작과 상관없이 같은 순서)
      const a = R(), b = R(), c = R(), d = R(), e = R(), k = t / DUR;
      const kind = a < 0.3 ? 's' : a < 0.54 ? 'm' : a < 0.68 ? 'b' : a < 0.74 ? 'g' : a < 0.88 + k * 0.04 ? 'j' : 'o';
      const K = FISH[kind], left = b < 0.5, v = lerp(K.v[0], K.v[1], c) * (1 + k * 0.25);
      fs.push({ k: kind, x: pre ? 120 + d * 1040 : left ? -60 : W + 60, y: lerp(K.y[0], K.y[1], e), vx: left ? v : -v, c: K.c[Math.floor(d * K.c.length) % K.c.length], ph: e * 6 });
    };
    for (let i = 0; i < 7; i++) spawn(true);
    const hook = () => [PX + Math.sin(ang) * len, PY + Math.cos(ang) * len];
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        if (++t >= DUR) { this.fin = true; return; }
        if (faceT > 0 && --faceT === 0) face = 'n'; if (shock > 0) shock--;
        if (--next <= 0) { spawn(false); next = Math.round(30 + R() * 34); }
        for (let i = fs.length - 1; i >= 0; i--) { const f = fs[i]; if (f === got) continue; f.x += f.vx; if (f.x < -90 || f.x > W + 90) fs.splice(i, 1); }
        if (st === 0) {                       // 흔들흔들
          ta++; ang = Math.sin(ta * 0.042) * 1.2;
          if (inp.pressed) { st = 1; S.jump(); }
        } else if (st === 1) {                // 던지는 중
          len += 12;
          const [hx, hy] = hook();
          if (hy > SEA) for (const f of fs) {
            const r = FISH[f.k].r + 10, fy = f.y + (f.k === 'j' ? Math.sin(t * 0.08 + f.ph) * 8 : 0);
            if (Math.abs(hx - f.x) < r * 1.2 && Math.abs(hy - fy) < r) {
              if (f.k === 'j') { hearts--; shock = 40; face = 'd'; faceT = 50; combo = 0; S.hit(); FX.burst(hx, hy, '#FFE066', 16, 7); FX.text(hx, hy - 50, '찌릿!', '#FFE066', 40); if (hearts <= 0) { this.dead = true; return; } st = 2; }
              else { got = f; st = 2; S.pop(); }
              break;
            }
          }
          if (st === 1 && (hx < 14 || hx > W - 14 || hy > 700)) st = 2;
        } else {                              // 감아올리기
          len -= got ? FISH[got.k].bk : 18;
          if (got) { const [hx, hy] = hook(); got.x = hx; got.y = hy + FISH[got.k].r * 0.6; }
          if (len <= L0) {
            len = L0; st = 0;
            if (got) {
              const v = FISH[got.k].p;
              if (v > 0) { combo++; const b = combo >= 3 ? 1 : 0; this.score += v + b; face = 'h'; faceT = 30; v >= 6 ? S.perfect() : S.coin(); FX.text(PX + 150, PY + 20, '+' + (v + b), '#FFD93B', v >= 6 ? 50 : 38); FX.burst(PX, PY + 40, got.k === 'g' ? '#FFD93B' : '#fff', 12, 6); }
              else { combo = 0; S.bad(); FX.text(PX + 150, PY + 20, '장화…', '#fff', 34); }
              fs.splice(fs.indexOf(got), 1); got = null;
            }
          }
        }
      },
      draw(g, others) {
        sky(g, '#9ADFFF', '#FFF2D6'); clouds(g, t * 0.25, 40);
        g.fillStyle = '#6FC4E8'; g.fillRect(0, SEA, W, H - SEA);
        const wg = g.createLinearGradient(0, SEA, 0, H); wg.addColorStop(0, '#5BC0EB'); wg.addColorStop(1, '#1F5F99'); g.fillStyle = wg; g.fillRect(0, SEA, W, H - SEA);
        g.fillStyle = '#E9C98F'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 40) g.lineTo(x, 688 + Math.sin(x * 0.02) * 8); g.lineTo(W, H); g.fill();
        for (let i = 0; i < 9; i++) { const x = 70 + i * 150, sw = Math.sin(t * 0.03 + i) * 10; g.strokeStyle = '#37B24D'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, 700); g.quadraticCurveTo(x + sw, 650, x - sw * 0.5, 610 + (i % 3) * 14); g.stroke(); }
        g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 14; i++) { const by = ((i * 97 - t * 0.8) % 480 + 480) % 480 + 220; ell(g, (i * 211) % W + Math.sin(t * 0.05 + i) * 6, by, 5, 5); g.fill(); }
        for (const f of fs) if (f !== got) drawFish(g, f, t);
        // 물결
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 4; g.beginPath(); for (let x = 0; x <= W; x += 20) g.lineTo(x, SEA + Math.sin(x * 0.03 + t * 0.08) * 4); g.stroke();
        // 배 · 낚시꾼
        others.forEach((o, i) => ghostChar(g, o, i < 5 ? 170 + i * 56 : 730 + (i - 5) * 56, 196, { s: 0.6 }));
        drawChar(g, 566, 186, E.ci, { s: 1.05, face: shock > 0 ? 'd' : face, rot: shock > 0 ? Math.sin(t * 1.3) * 0.12 : 0 });
        g.lineWidth = 4; g.strokeStyle = OL; g.fillStyle = '#E8590C';
        g.beginPath(); g.moveTo(450, 178); g.lineTo(690, 178); g.lineTo(660, 224); g.lineTo(480, 224); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#FFF'; g.fillRect(470, 190, 200, 7);
        g.strokeStyle = OL; g.lineWidth = 7; g.beginPath(); g.moveTo(590, 160); g.lineTo(PX, PY); g.stroke(); g.strokeStyle = '#C08552'; g.lineWidth = 4; g.stroke();
        const [hx, hy] = hook();
        g.strokeStyle = shock > 0 && t % 6 < 3 ? '#FFE066' : 'rgba(59,42,74,.8)'; g.lineWidth = 2; g.beginPath(); g.moveTo(PX, PY); g.lineTo(hx, hy); g.stroke();
        if (st === 0) { g.strokeStyle = 'rgba(255,255,255,.45)'; g.setLineDash([8, 10]); g.beginPath(); g.moveTo(hx, hy); g.lineTo(PX + Math.sin(ang) * 640, PY + Math.cos(ang) * 640); g.stroke(); g.setLineDash([]); }
        g.strokeStyle = OL; g.lineWidth = 4; g.beginPath(); g.arc(hx, hy + 8, 9, 0, Math.PI); g.stroke(); g.beginPath(); g.moveTo(hx - 9, hy + 8); g.lineTo(hx - 9, hy - 2); g.stroke();
        g.fillStyle = '#FF6B6B'; ell(g, hx, hy - 8, 7, 7); g.fill(); g.stroke();
        if (got) drawFish(g, got, t);
        timeBar(g, 1 - t / DUR); hearts3(g, hearts);
        if (combo >= 3) txt(g, combo + '마리 연속 +1', 904, 76, 24, '#FFD93B', 'left', OL);
        if (t < 150) txt(g, '바늘이 물고기를 향할 때 던져요!', 640, 280, 36, '#fff', 'center', OL);
      },
      ghost() { return [Math.round(ang * 100), hearts]; },
      dbg() { return { t, ta, st, ang, len, hearts, PX, PY, L0, SEA, fs: fs.map(f => ({ k: f.k, x: f.x, y: f.y, vx: f.vx, r: FISH[f.k].r, ph: f.ph })) }; },
    };
  },
});

// 27 ─ 비눗방울 불기 ──────────────────────────────────────────
function soapBubble(g, x, y, r, warn, t, wob) {
  g.save(); g.translate(x, y);
  const n = 56;
  g.beginPath();
  for (let i = 0; i <= n; i++) { const a = i / n * TAU, rr2 = r + Math.sin(a * 5 + t * 0.6) * wob + Math.sin(a * 3 - t * 0.4) * wob * 0.6; i ? g.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2) : g.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
  g.closePath();
  const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(0.75, 'rgba(190,230,255,.22)');
  gr.addColorStop(0.92, warn > 0 ? 'rgba(255,' + Math.round(200 - warn * 140) + ',' + Math.round(230 - warn * 170) + ',.55)' : 'rgba(200,170,255,.45)');
  gr.addColorStop(1, 'rgba(255,255,255,.75)');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(59,42,74,.55)'; g.lineWidth = 3; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(3, r * 0.06); g.beginPath(); g.arc(0, 0, r * 0.72, Math.PI * 1.1, Math.PI * 1.45); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; ell(g, -r * 0.42, -r * 0.5, r * 0.09, r * 0.06, -0.6); g.fill();
  g.restore();
}
GAMES.push({
  id: 'bubble', name: '비눗방울 불기', icon: '🫧', color: '#9FD8F5', unit: '점', stars: [120, 210, 280], cap: 48, isNew: true,
  how: '꾹 누르고 있으면 비눗방울이 커지고, 떼면 날아가요. 클수록 점수가 높지만 너무 크면 펑! 터질 때가 다가오면 방울이 떨리고 붉어져요. 아슬아슬하게 떼면 +3점. 45초 동안 몇 점?',
  ctl: '누르고 있기 = 불기 · 떼기 = 날리기',
  make(E) {
    const R = E.rng, DUR = 45 * 60, WX = 420, WY = 452;
    const LIM = []; for (let i = 0; i < 80; i++) { const a = R(); LIM.push(i < 3 ? 120 + a * 70 : 64 + a * 146); }
    let t = 0, k = 0, st = 0, sT = 24, r = 0, hearts = 3, face = 'n', faceT = 0, popT = 0;
    const fly = [];
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        if (++t >= DUR) { this.fin = true; return; }
        if (faceT > 0 && --faceT === 0) face = 'n'; if (popT > 0) popT--;
        for (let i = fly.length - 1; i >= 0; i--) { const b = fly[i]; b.y -= b.vy; b.x += Math.sin(t * 0.03 + b.p) * 0.8 + 0.6; if (b.y < -b.r - 20) { fly.splice(i, 1); } }
        if (st === 0) {                       // 비눗물 묻히는 중
          if (--sT <= 0) st = 1;
        } else if (st === 1) {                // 기다림 (누르면 불기 시작)
          if (inp.down) { st = 2; r = 22; }
        } else {                              // 부는 중
          if (inp.down) {
            r += 0.55 + r * 0.0055;
            if (t % 9 === 0) AU.tone(300 + r * 3, 0.05, 'sine', 0.05);
            if (r >= LIM[k]) {
              hearts--; face = 'd'; faceT = 50; popT = 30; S.hit();
              FX.burst(WX + r * 0.95, WY - r * 0.2, '#BDE7FF', 22, 9); FX.text(WX + r, WY - r - 30, '펑!', '#FF6B8B', 50);
              k++; st = 0; sT = 40; r = 0;
              if (hearts <= 0) this.dead = true;
              return;
            }
          } else {
            const close = r >= LIM[k] * 0.85, v = Math.round(r / 10) + (close ? 3 : 0);
            this.score += v; face = 'h'; faceT = 30; close ? S.perfect() : S.pop();
            FX.text(WX + r * 0.95, WY - r - 30, (close ? '아슬아슬! ' : '') + '+' + v, close ? '#FFD93B' : '#fff', close ? 44 : 36);
            fly.push({ x: WX + r * 0.95, y: WY - r * 0.2, r, vy: 1.4 + 60 / r, p: t * 0.1 });
            k++; st = 0; sT = 24; r = 0;
          }
        }
      },
      draw(g, others) {
        sky(g, '#A5E3FF', '#FFF1F7'); clouds(g, t * 0.3, 60); hills(g, t * 0.15, 560, '#B5E48C', 40, 300);
        ground(g, 620, '#8CD867', '#76C94E');
        for (let i = 0; i < 7; i++) { const fx = 80 + i * 190, fy = 650 + (i % 2) * 22; g.fillStyle = ['#FF8FB1', '#FFD43B', '#B197FC'][i % 3]; for (let p = 0; p < 5; p++) { ell(g, fx + Math.cos(p * 1.26) * 9, fy + Math.sin(p * 1.26) * 9, 7, 7); g.fill(); } g.fillStyle = '#FFF3BF'; ell(g, fx, fy, 6, 6); g.fill(); }
        for (const b of fly) soapBubble(g, b.x, b.y, b.r, 0, t, 1.5);
        others.forEach((o, i) => ghostChar(g, o, 900 + (i % 6) * 62, 620 - Math.floor(i / 6) * 70, { s: 0.6 }));
        drawChar(g, 300, 620, E.ci, { s: 1.4, face: st === 2 ? 'o' : face });
        // 비눗방울 막대
        const bob = st === 0 ? Math.sin((24 - sT) / 24 * Math.PI) * 30 : 0;
        g.strokeStyle = OL; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(330, 560 + bob); g.lineTo(WX - 22, WY + 22 + bob); g.stroke();
        g.strokeStyle = '#FF8FB1'; g.lineWidth = 5; g.stroke();
        g.strokeStyle = OL; g.lineWidth = 7; ell(g, WX, WY + bob, 20, 24, 0.5); g.stroke(); g.strokeStyle = '#FFD43B'; g.lineWidth = 4; g.stroke();
        if (st === 2) {
          const q = r / LIM[k], warn = clamp((q - 0.62) / 0.38, 0, 1), wob = 1 + Math.pow(warn, 2) * 9;
          soapBubble(g, WX + r * 0.95, WY - r * 0.2, r, warn, t, wob);
        }
        if (st === 1 && t > 30 && k < 2) txt(g, '꾹 눌러서 불어요!', WX + 120, WY - 140, 34, '#fff', 'center', OL);
        if (popT > 0) txt(g, '터졌다!', 640, 200, 52, '#FF6B8B', 'center', OL);
        timeBar(g, 1 - t / DUR); hearts3(g, hearts);
      },
      ghost() { return [Math.round(r), hearts]; },
      dbg() { return { t, st, r, k, lim: LIM[k], hearts, warn: st === 2 ? clamp((r / LIM[k] - 0.62) / 0.38, 0, 1) : 0 }; },
    };
  },
});

// 28 ─ 꿀벌 지그재그 ──────────────────────────────────────────
GAMES.push({
  id: 'zigzag', name: '꿀벌 지그재그', icon: '🐝', color: '#FFD43B', unit: '점', stars: [50, 140, 300], cap: 60, isNew: true,
  how: '꿀벌이 비스듬히 날아요. 누를 때마다 왼쪽 ↔ 오른쪽으로 방향이 바뀌어요. 꽃밭 길을 벗어나지 않게 모퉁이에서 딱 맞춰 꺾고, 길 위의 꽃을 먹으면 +5점!',
  ctl: '누르기 = 방향 바꾸기',
  make(E) {
    const R = E.rng, BY = 560;
    // 길: 기울기가 ±1인 마디들 (조작과 상관없이 미리 만든다)
    const NY = [0], NX = [640], FL = [];
    let y = 0, x = 640, d = 1;
    { const L = 220; y += L; x += d * L; NY.push(y); NX.push(x); d = -d; }
    while (NY.length < 900) {
      let L = 130 + R() * 300; const fa = R(), fb = R();
      const room = d > 0 ? 1040 - x : x - 240;
      L = Math.max(90, Math.min(L, room));
      if (fa < 0.75) FL.push({ y: y + L * (0.3 + fb * 0.5), got: false });
      y += L; x += d * L; NY.push(y); NX.push(x); d = -d;
    }
    for (const f of FL) f.x = 0;
    let seg = 0;
    const cxAt = wy => { let i = Math.max(0, seg - 2); while (i < NY.length - 2 && NY[i + 1] < wy) i++; const u = (wy - NY[i]) / (NY[i + 1] - NY[i]); return NX[i] + (NX[i + 1] - NX[i]) * u; };
    for (const f of FL) { let i = 0; while (NY[i + 1] < f.y) i++; f.x = NX[i] + (NX[i + 1] - NX[i]) * (f.y - NY[i]) / (NY[i + 1] - NY[i]); }
    let t = 0, s = 0, bx = 640, dir = 1, deadT = 0, flow = 0;
    // 처음 몇 초는 길이 넓고 느리다 (s 2400 까지 점점 원래대로)
    const width = () => Math.max(124, 230 - s / 190) + Math.max(0, 110 * (1 - s / 2400)), speed = () => Math.min(8.2, 4.3 + s / 5200) - Math.max(0, 0.9 * (1 - s / 2400));
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; return; }
        if (inp.pressed) { dir = -dir; S.step(); }
        const v = speed(); s += v; bx += dir * v;
        while (seg < NY.length - 2 && NY[seg + 1] < s) seg++;
        const cx = cxAt(s);
        if (Math.abs(bx - cx) > width() / 2 - 14) { this.dead = true; S.hit(); FX.burst(bx, BY - 20, '#FFD43B', 16, 7); return; }
        for (const f of FL) {
          if (f.got || f.y < s - 60) continue; if (f.y > s + 60) break;
          if (Math.abs(f.y - s) < 34 && Math.abs(f.x - bx) < 40) { f.got = true; flow++; S.coin(); FX.text(bx, BY - 90, '+5', '#FFD93B', 36); FX.burst(bx, BY - 30, '#FF8FB1', 10, 5); }
        }
        this.score = Math.floor(s / 50) + flow * 5;
      },
      draw(g, others) {
        g.fillStyle = '#5DBB63'; g.fillRect(0, 0, W, H);
        // 덤불 무늬 (세상 좌표에 붙어 내려온다)
        const off = s % 120;
        for (let row = -1; row < 8; row++) for (let i = 0; i < 12; i++) {
          const wy = Math.floor(s / 120) * 120 + (7 - row) * 120, h = ((wy * 7 + i * 131) % 97) / 97;
          const px = i * 112 + h * 60, py = row * 120 + off - 20 + h * 40;
          g.fillStyle = '#4FA956'; ell(g, px, py, 46, 34); g.fill();
          if (h > 0.55) { g.fillStyle = ['#FF8FB1', '#FFFFFF', '#FFD43B'][i % 3]; ell(g, px + 10, py - 6, 7, 7); g.fill(); }
        }
        // 길
        const w = width(), L = [], Rt = [];
        for (let sy = -20; sy <= H + 20; sy += 10) { const wy = s + (BY - sy), cx = cxAt(Math.max(0, wy)); L.push([cx - w / 2, sy]); Rt.push([cx + w / 2, sy]); }
        g.beginPath(); L.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); for (let i = Rt.length - 1; i >= 0; i--) g.lineTo(Rt[i][0], Rt[i][1]); g.closePath();
        g.fillStyle = '#FFF4C2'; g.fill(); g.strokeStyle = OL; g.lineWidth = 5; g.stroke();
        g.strokeStyle = 'rgba(255,200,80,.5)'; g.lineWidth = 3; g.setLineDash([12, 16]); g.beginPath(); L.forEach((p, i) => { const x2 = p[0] + w / 2; i ? g.lineTo(x2, p[1]) : g.moveTo(x2, p[1]); }); g.stroke(); g.setLineDash([]);
        // 꽃
        for (const f of FL) {
          const sy = BY - (f.y - s); if (sy < -40 || sy > H + 40 || f.got) continue;
          for (let p = 0; p < 5; p++) { g.fillStyle = '#FF8FB1'; ell(g, f.x + Math.cos(p * 1.26 + t * 0.03) * 13, sy + Math.sin(p * 1.26 + t * 0.03) * 13, 10, 10); g.fill(); }
          g.fillStyle = '#FFD43B'; ell(g, f.x, sy, 9, 9); g.fill(); g.strokeStyle = OL; g.lineWidth = 2; g.stroke();
        }
        others.forEach(o => ghostChar(g, o, o.a, BY, { s: 0.6 }));
        // 꿀벌
        const flap = Math.sin(t * 0.9) * 0.5;
        g.save(); g.globalAlpha = 0.85; g.fillStyle = '#E7F5FF'; g.strokeStyle = OL; g.lineWidth = 3;
        ell(g, bx - 24, BY - 70, 22, 13, -0.5 - flap); g.fill(); g.stroke(); ell(g, bx + 24, BY - 70, 22, 13, 0.5 + flap); g.fill(); g.stroke(); g.restore();
        drawChar(g, bx, BY, E.ci, { s: 0.8, face: this.dead ? 'd' : 'h', rot: this.dead ? Math.min(1.4, deadT * 0.1) : dir * 0.22 });
        g.fillStyle = '#FFD43B'; g.strokeStyle = OL; g.lineWidth = 3; rr(g, bx - 26, BY - 16, 52, 14, 7); g.fill(); g.stroke(); g.fillStyle = OL; g.fillRect(bx - 6, BY - 16, 8, 14);
        txt(g, '🌸 ' + flow, 640, 50, 32, '#FFD93B', 'center', OL);
        if (t < 150) txt(g, '누르면 방향이 바뀌어요!', 640, 200, 40, '#fff', 'center', OL);
      },
      ghost() { return [Math.round(bx), 0]; },
      dbg() { return { s, bx, dir, v: speed(), w: width(), BY, cx: cxAt(s), seg, NY, NX, FL }; },
    };
  },
});

// 29 ─ 외줄 타기 ──────────────────────────────────────────
GAMES.push({
  id: 'tight', name: '외줄 타기', icon: '🤸', color: '#FF922B', unit: 'm', stars: [20, 60, 120], cap: 60, isNew: true,
  how: '줄 위를 걸어가요. 누르고 있으면 오른쪽으로, 떼면 왼쪽으로 몸이 기울어요. 가운데를 지키며 최대한 멀리! 깃발이 펄럭이면 곧 바람이 불어요.',
  ctl: '누르고 있기 = 오른쪽 · 떼기 = 왼쪽',
  make(E) {
    const R = E.rng, RY = 470, K = 0.0006, P = 0.00038, LIM = 0.95;
    const GU = [];   // 바람: { at, dur, f }
    { let at = 300; for (let i = 0; i < 200; i++) { const a = R(), b = R(), c = R(); at += Math.round(200 + a * 260); GU.push({ at, dur: Math.round(70 + b * 80), sg: c < 0.5 ? -1 : 1 }); } }
    let t = 0, th = 0.02, om = 0, dist = 0, deadT = 0, gi = 0;
    const gust = () => { while (gi < GU.length && GU[gi].at + GU[gi].dur < t) gi++; const q = GU[gi]; return q && t >= q.at && t < q.at + q.dur ? q : null; };
    const warnOf = () => { const q = GU[gi]; return q && t < q.at && t >= q.at - 60 ? q : null; };
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        t++;
        if (this.dead) { deadT++; return; }
        const k = t / 3600, q = gust();
        om += K * (0.45 + 0.55 * Math.min(1, t / 900)) * Math.sin(th) + (inp.down ? P : -P) + (q ? q.sg * (0.0001 + k * 0.00022) : 0) + Math.sin(t * 0.037) * 0.00005;
        om *= 0.968; th += om;
        dist += 1.9 + Math.min(1, k) * 1.3;
        if (Math.abs(th) > LIM) { this.dead = true; S.hit(); FX.burst(640, RY - 60, '#FF922B', 14, 6); }
        this.score = Math.floor(dist / 40);
      },
      draw(g, others) {
        sky(g, '#FFB37A', '#FFE8C2');
        g.fillStyle = '#FFF4D6'; ell(g, 1040, 170, 70, 70); g.fill();
        hills(g, dist * 0.1, 600, '#C77D5A', 60, 300); hills(g, dist * 0.25, 650, '#A35D45', 40, 220);
        g.fillStyle = '#7A3E2E'; g.fillRect(0, 680, W, 40);
        // 기둥 (1200px마다)
        const pole = 1200, pp = ((-dist % pole) + pole) % pole;
        for (let x = pp - pole; x < W + pole; x += pole) { g.fillStyle = '#8D5524'; g.strokeStyle = OL; g.lineWidth = 4; rr(g, x - 14, RY - 20, 28, H - RY + 30, 6); g.fill(); g.stroke(); txt(g, Math.round((dist + x - 640) / 40) + 'm', x, RY - 40, 22, '#fff', 'center', OL); }
        g.strokeStyle = OL; g.lineWidth = 7; g.beginPath(); g.moveTo(0, RY); g.lineTo(W, RY); g.stroke(); g.strokeStyle = '#F4E3C3'; g.lineWidth = 3; g.stroke();
        // 바람
        const q = gust(), wq = warnOf(), wd = q || wq;
        g.save(); g.translate(160, 140);
        g.strokeStyle = OL; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 110); g.stroke();
        const flap = wd ? (q ? 1 : 0.5) : 0.1, sg = wd ? wd.sg : 1;
        g.fillStyle = '#FF6B6B'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(sg * 30, -6 + Math.sin(t * 0.5) * 10 * flap, sg * 70 * (0.4 + flap * 0.6), 8 + (1 - flap) * 40); g.lineTo(0, 34); g.closePath(); g.fill(); g.lineWidth = 3; g.stroke();
        g.restore();
        if (q) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; for (let i = 0; i < 8; i++) { const yy = 120 + i * 60, xx = ((q.sg * t * 14 + i * 300) % (W + 200) + W + 200) % (W + 200) - 100; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx - q.sg * 80, yy); g.stroke(); } txt(g, q.sg > 0 ? '바람 →' : '← 바람', 640, 120, 40, '#fff', 'center', OL); }
        else if (wq) txt(g, '바람이 불 거예요 ' + (wq.sg > 0 ? '→' : '←'), 640, 120, 32, '#FFE066', 'center', OL);
        others.forEach(o => { const ox = 640 + (o.b - dist); if (ox > -60 && ox < W + 60) ghostChar(g, o, ox, RY, { s: 0.85, rot: (o.a || 0) / 100 }); });
        // 나
        const fall = this.dead ? Math.min(200, deadT * deadT * 0.4) : 0, rot = this.dead ? th + Math.sign(th) * deadT * 0.05 : th;
        g.save(); g.translate(640, RY + fall); g.rotate(rot);
        g.strokeStyle = OL; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(-170, -52); g.lineTo(170, -52); g.stroke();
        g.strokeStyle = '#FFD43B'; g.lineWidth = 4; g.stroke();
        g.fillStyle = '#FF6B6B'; for (const sx of [-1, 1]) { ell(g, sx * 172, -52, 12, 12); g.fill(); g.strokeStyle = OL; g.lineWidth = 3; g.stroke(); }
        g.restore();
        drawChar(g, 640, RY + fall, E.ci, { s: 1.1, face: this.dead ? 'd' : Math.abs(th) > 0.55 ? 'o' : 'n', rot, run: this.dead ? 0 : dist * 0.04 });
        // 기울기 막대
        const mw = 420;
        g.fillStyle = OL; rr(g, 640 - mw / 2 - 6, 630, mw + 12, 34, 17); g.fill();
        g.fillStyle = '#FF8787'; rr(g, 640 - mw / 2, 636, mw, 22, 11); g.fill();
        g.fillStyle = '#FFE066'; rr(g, 640 - mw * 0.33, 636, mw * 0.66, 22, 11); g.fill();
        g.fillStyle = cbG('#8CE99A'); rr(g, 640 - mw * 0.15, 636, mw * 0.3, 22, 11); g.fill();
        const mx = 640 + clamp(th / LIM, -1, 1) * mw / 2;
        g.fillStyle = '#fff'; g.strokeStyle = OL; g.lineWidth = 4; tri(g, mx, 634, mx - 12, 612, mx + 12, 612); g.fill(); g.stroke();
        if ((t < 1500 || E.assist) && !this.dead && Math.abs(th) > 0.2) txt(g, th < 0 ? '꾹 누르기! →' : '← 손 떼기!', 640, 250, 38, '#FFE066', 'center', OL);   // 처음 25초: 어느 쪽으로 할지
        else if (t < 180) txt(g, '누르면 오른쪽 · 떼면 왼쪽', 640, 250, 40, '#fff', 'center', OL);
      },
      ghost() { return [Math.round(th * 100), Math.round(dist)]; },
      dbg() { return { t, th, om, dist, K, P, LIM, gust: gust(), warn: warnOf() }; },
    };
  },
});

// 30 ─ 순서대로 콕콕 ──────────────────────────────────────────
GAMES.push({
  id: 'order', name: '순서대로 콕콕', icon: '🔢', color: '#69DB7C', unit: '점', stars: [30, 55, 80], cap: 52, isNew: true,
  how: '카드에 적힌 숫자를 1부터 차례로 터치해요. 세 번째 판부터는 첫 카드를 누르면 숫자가 뒤집혀 숨어요! 자리를 기억해 두세요. 틀리면 하트가 줄어요. 50초 동안 몇 점?',
  ctl: '카드를 터치 · 클릭 (키보드는 숫자 1~9)',
  make(E) {
    const R = E.rng, DUR = 50 * 60, N = 9;
    const CX = [450, 640, 830, 450, 640, 830, 450, 640, 830], CY = [230, 230, 230, 395, 395, 395, 560, 560, 560], CW = 160, CH = 140;
    const BD = [];   // 판: 칸마다 숫자 (0 = 빈칸)
    for (let b = 0; b < 60; b++) {
      const p = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      for (let i = 8; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
      const n = Math.min(9, 4 + Math.floor(b / 2)), cell = Array(N).fill(0);
      for (let i = 0; i < n; i++) cell[p[i]] = i + 1;
      BD.push({ n, cell });
    }
    let t = 0, b = 0, nx = 1, hide = false, showT = 0, hearts = 3, cool = 0, shake = 0, face = 'n', faceT = 0, clr = 0, hint = -1, hintT = 0, wrong = -1, wrongT = 0;
    const done = Array(N).fill(false), flip = Array(N).fill(0);
    const mem = () => b >= 2;
    const cellAt = (x, y) => { for (let i = 0; i < N; i++) if (Math.abs(x - CX[i]) <= CW / 2 + 6 && Math.abs(y - CY[i]) <= CH / 2 + 6) return i; return -1; };
    const newBoard = () => { nx = 1; hide = false; showT = 0; done.fill(false); flip.fill(0); hint = -1; };
    return {
      score: 0, dead: false, fin: false,
      update(inp) {
        if (this.dead || this.fin) return;
        if (++t >= DUR) { this.fin = true; return; }
        if (cool > 0) cool--; if (shake > 0) shake *= 0.85; if (faceT > 0 && --faceT === 0) face = 'n'; if (hintT > 0 && --hintT === 0) hint = -1; if (wrongT > 0) wrongT--;
        for (let i = 0; i < N; i++) flip[i] = Math.max(0, Math.min(1, flip[i] + (hide && BD[b].cell[i] && !done[i] ? 0.12 : -0.12)));
        if (clr > 0) { if (--clr === 0) { b = Math.min(BD.length - 1, b + 1); newBoard(); } return; }
        showT++;
        const D = BD[b];
        const picks = [];
        for (const p of inp.taps || []) { const i = cellAt(p.x, p.y); if (i >= 0) picks.push(i); }
        for (const i of inp.keys || []) if (i >= 0 && i < N) picks.push(i);
        for (const i of picks) {
          if (cool > 0 || done[i]) continue;
          if (D.cell[i] === nx) {
            done[i] = true; nx++; this.score++; S.coin(); FX.burst(CX[i], CY[i], '#8CE99A', 8, 5);
            if (mem() && !hide) hide = true;
            if (nx > D.n) {
              const v = Math.max(0, D.n - 3); this.score += v; clr = 40; face = 'h'; faceT = 40; S.perfect();
              FX.text(640, 120, '다 맞혔다! +' + v, '#FFD93B', 46);
              return;
            }
          } else {
            hearts--; cool = 30; shake = 14; face = 'd'; faceT = 40; wrong = i; wrongT = 30; S.hit();
            hint = D.cell.indexOf(nx); hintT = 45;
            if (hearts <= 0) { this.dead = true; return; }
          }
        }
      },
      draw(g, others) {
        g.save();
        if (shake > 0.5 && OPT.shake) g.translate(Math.sin(t * 1.9) * shake, 0);
        sky(g, '#D3F9D8', '#FFF9DB');
        g.fillStyle = '#2F9E44'; rr(g, 330, 140, 620, 510, 30); g.fill(); g.strokeStyle = '#8D5524'; g.lineWidth = 16; g.stroke();
        g.strokeStyle = OL; g.lineWidth = 4; rr(g, 322, 132, 636, 526, 34); g.stroke();
        const D = BD[b];
        for (let i = 0; i < N; i++) {
          const x = CX[i], y = CY[i], v = D.cell[i];
          if (!v) { g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 3; g.setLineDash([10, 10]); rr(g, x - CW / 2 + 8, y - CH / 2 + 8, CW - 16, CH - 16, 16); g.stroke(); g.setLineDash([]); }
          else {
            const f = flip[i], sx = Math.abs(Math.cos(f * Math.PI)), back = f > 0.5;
            g.save(); g.translate(x, y); g.scale(Math.max(0.04, sx), 1);
            g.fillStyle = done[i] ? '#B2F2BB' : back ? '#7048E8' : '#fff'; g.strokeStyle = OL; g.lineWidth = 5;
            rr(g, -CW / 2 + 6, -CH / 2 + 6, CW - 12, CH - 12, 18); g.fill(); g.stroke();
            if (back) { g.fillStyle = 'rgba(255,255,255,.25)'; for (let k2 = 0; k2 < 3; k2++) { ell(g, -40 + k2 * 40, 0, 10, 10); g.fill(); } txt(g, '?', 0, 4, 64, '#fff', 'center', OL); }
            else txt(g, String(v), 0, 6, done[i] ? 52 : 78, done[i] ? '#2B8A3E' : OL, 'center');
            g.restore();
            if (hint === i && hintT % 12 < 7) { g.strokeStyle = '#FFD43B'; g.lineWidth = 8; rr(g, x - CW / 2 + 2, y - CH / 2 + 2, CW - 4, CH - 4, 20); g.stroke(); }
          }
          if (wrongT > 0 && wrong === i) { g.strokeStyle = 'rgba(255,107,107,' + wrongT / 30 + ')'; g.lineWidth = 8; rr(g, x - CW / 2, y - CH / 2, CW, CH, 22); g.stroke(); }
        }
        others.forEach((o, i) => ghostChar(g, o, 70 + (i % 4) * 58, 380 + Math.floor(i / 4) * 95, { s: 0.55 }));
        drawChar(g, 1120, 560, E.ci, { face, s: 1.3 });
        g.restore();
        txt(g, (b + 1) + '번째 판 · ' + (clr ? '완성!' : '다음 ' + nx), 640, 100, 34, '#fff', 'center', OL);
        if (mem() && !hide && !clr) txt(g, '숫자 자리를 기억해요!', 1120, 380, 26, '#7048E8', 'center', '#fff', 6);
        if (cool > 0) txt(g, '땡!', 1120, 430, 40, '#FF6B6B', 'center', OL);
        timeBar(g, 1 - t / DUR); hearts3(g, hearts);
      },
      ghost() { return [this.score, hearts]; },
      dbg() { return { t, b, nx, hide, cool, clr, hearts, cell: BD[b].cell, done: done.slice(), CX, CY, showT }; },
    };
  },
});
GAMES.forEach(m => { GAME_BY_ID[m.id] = m; });
