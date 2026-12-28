'use strict';
// ───────── 대결 파티: 장난 아이템 · 깜짝 카드 · 시상 (이름과 화면 효과) ─────────
// 누가 무엇을 받고 누구에게 걸리는지는 서버(server.js)가 정한다. 여기서는 보여 주기만 한다.
// 장난은 화면만 어지럽힌다: 게임 속 움직임 · 판정 · 빠르기는 건드리지 않아서 모두 같은 판을 한다.
const ITEMS = {
  ink: { icon: '🐙', name: '먹물', say: '먹물이 날아와요!' },
  shrink: { icon: '🔬', name: '작아져라', say: '화면이 작아져요!' },
  sway: { icon: '🌀', name: '어질어질', say: '화면이 빙글빙글!' },
  parade: { icon: '📣', name: '응원단', say: '응원단이 지나가요!' },
  shield: { icon: '🛡️', name: '방패', say: '' },
};
const CARDS = {
  x2: { icon: '💰', name: '승점 2배', how: '이번 판은 모두의 승점이 2배!' },
  fast: { icon: '⚡', name: '빨리 감기', how: '게임이 1.25배 빨라져요!' },
  mini: { icon: '🔬', name: '꼬마 화면', how: '게임 화면이 작아졌어요. 눈을 크게!' },
  mirror: { icon: '🪞', name: '거울 나라', how: '게임 화면의 왼쪽과 오른쪽이 바뀌어요!' },
  blind: { icon: '🙈', name: '깜깜이', how: '점수판이 안 보여요. 누가 1등일까?' },
  chance: { icon: '🚀', name: '역전 찬스', how: '지금 꼴찌인 친구는 승점이 2배!' },
};
const AWARDS = {
  up: { icon: '🚀', name: '역전왕', how: '순위를 가장 많이 올렸어요' },
  prank: { icon: '😈', name: '장난왕', how: '장난을 가장 많이 맞혔어요' },
  second: { icon: '🥈', name: '아깝상', how: '2등을 가장 많이 했어요' },
  steady: { icon: '🎯', name: '꾸준왕', how: '모든 판에서 3등 안에 들었어요' },
  star: { icon: '🌟', name: '인기왕', how: '장난을 가장 많이 받았어요' },
};
const Prank = {
  WARN: 700, DUR: 3500, list: [], card: '', feed: null,
  clear(card) { this.list = []; this.card = card || ''; this.feed = null; },
  // k 장난, ci 건 사람의 그리기 번호. 화면 흔들림을 끈 사람에게는 어질어질 대신 작아져라
  add(k, ci, now) { this.list.push({ k: k === 'sway' && !OPT.shake ? 'shrink' : k, ci, at: now + this.WARN, sd: (Math.random() * 1e9) | 0 }); },
  say(s, now) { this.feed = { s, at: now }; },
  // 효과의 세기 0~1 (부드럽게 나타났다 사라진다)
  amt(e, now) { const t = now - e.at; return t < 0 || t > this.DUR ? 0 : Math.min(1, t / 250, (this.DUR - t) / 350); },
  // 게임 화면을 어떻게 비틀지: 크기 k · 옮기기 · 기울기 · 좌우 바꾸기
  view(now) {
    const v = { k: this.card === 'mini' ? 0.62 : 1, dx: 0, rot: 0, m: this.card === 'mirror' ? -1 : 1 };
    for (const e of this.list) {
      const a = this.amt(e, now); if (!a) continue;
      if (e.k === 'shrink') v.k *= 1 - 0.45 * a;
      if (e.k === 'sway') { const t = (now - e.at) / 1000; v.dx += Math.sin(t * 5) * 60 * a; v.rot += Math.sin(t * 3.7) * 0.09 * a; }
    }
    v.k = Math.max(0.45, v.k);
    v.on = v.k !== 1 || v.dx !== 0 || v.rot !== 0 || v.m !== 1;
    return v;
  },
  // 화면에서 누른 자리 → 게임 속 자리 (직접 콕 찍는 게임이 비틀린 화면에서도 맞게 눌리도록)
  unview(x, y, now) {
    const v = this.view(now); if (!v.on) return { x, y };
    const c = Math.cos(-v.rot), s = Math.sin(-v.rot), a = x - W / 2 - v.dx, b = y - H / 2;
    return { x: (a * c - b * s) / v.k * v.m + W / 2, y: (a * s + b * c) / v.k + H / 2 };
  },
  begin(g, now) {
    const v = this.view(now); g.save(); if (!v.on) return;
    if (v.k !== 1 || v.dx || v.rot) {
      g.fillStyle = '#4A3A66'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.07)';
      for (let y = 30; y < H; y += 60) for (let x = (y / 60 | 0) % 2 ? 30 : 60; x < W; x += 60) { ell(g, x, y, 8, 8); g.fill(); }
    }
    g.translate(W / 2 + v.dx, H / 2); g.rotate(v.rot); g.scale(v.k * v.m, v.k); g.translate(-W / 2, -H / 2);
    g.beginPath(); g.rect(0, 0, W, H); g.clip();
  },
  end(g) { g.restore(); },
  // 게임 위에 덮어 그리는 장난과 알림
  over(g, now) {
    this.list = this.list.filter(e => now < e.at + this.DUR);
    for (const e of this.list) {
      const t = now - e.at, it = ITEMS[e.k];
      if (t < 0) {   // 날아오는 중: 건 사람이 보이고, 무슨 장난인지 먼저 알려 준다
        const f = 1 + t / this.WARN;
        g.font = '70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(it.icon, W / 2 + (1 - f) * 420, 230 - Math.sin(f * Math.PI) * 90);
        drawChar(g, W / 2 + (1 - f) * 420 + 78, 262 - Math.sin(f * Math.PI) * 90, e.ci, { s: 1, face: 'h', flip: true });   // 장난을 건 친구가 함께 날아온다
        txt(g, it.say, W / 2, 150, 40, '#FFD93B', 'center', OL, 12);
        continue;
      }
      const a = this.amt(e, now); if (!a) continue;
      if (e.k === 'ink') {
        const r = mulberry32(e.sd); g.save(); g.globalAlpha = a; g.fillStyle = '#2B1C40';
        for (let i = 0; i < 6; i++) {   // 여섯 칸에 하나씩: 한곳에 몰려 화면을 다 가리지 않게
          const x = 230 + (i % 3) * 410 + (r() - 0.5) * 190, y = 200 + (i / 3 | 0) * 290 + (r() - 0.5) * 130, R = 70 + r() * 45, dr = Math.min(1, t / 2600);
          ell(g, x, y, R * a, R * 0.88 * a); g.fill();
          for (let j = 0; j < 7; j++) { const q = r() * TAU, d = R * (0.85 + r() * 0.5), z = 9 + r() * 20; ell(g, x + Math.cos(q) * d, y + Math.sin(q) * d, z * a, z * a); g.fill(); }
          for (const o of [-0.45, 0.2]) { const L = (50 + r() * 70) * dr; rr(g, x + R * o - 8, y, 16, R * 0.8 + L, 8); g.fill(); }
        }
        g.restore();
      } else if (e.k === 'parade') {
        const dir = e.sd & 1 ? 1 : -1, p = t / this.DUR;
        // 셋이 사이를 넉넉히 두고, 비쳐 보이게 지나간다: 장애물과 나란히 움직여도 가리지 않게
        g.save(); g.globalAlpha = 0.6;
        for (let i = 0; i < 3; i++) { const x = W / 2 + dir * (-W * 0.95 + p * W * 1.9 - (i - 1) * 470); drawChar(g, x, 716 - Math.abs(Math.sin(t / 130 + i)) * 26, e.ci, { s: 2.6, face: 'h', run: t / 90 + i, flip: dir < 0 }); }
        g.restore();
      }
    }
    const f = this.feed;   // 지금 누가 누구에게 장난을 걸었는지 한 줄 (이름표 바로 아래: 게임 화면 아래쪽 게이지를 가리지 않게)
    if (f && now - f.at < 2200) {
      g.save(); g.globalAlpha = Math.min(1, (2200 - (now - f.at)) / 400); g.font = '18px Jua, sans-serif';
      const w = g.measureText(f.s).width + 30; g.fillStyle = 'rgba(59,42,74,.86)'; rr(g, 16, 94, w, 30, 15); g.fill();
      txt(g, f.s, 31, 110, 18, '#fff', 'left'); g.restore();
    }
  },
};
