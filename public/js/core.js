'use strict';
// ───────── 공통 엔진: 상수 · 난수 · 캐릭터 · 소리 · 이펙트 · 그리기 도우미 ─────────
const W = 1280, H = 720, TAU = Math.PI * 2, OL = '#3b2a4a';
const FONT = 'Jua, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;

// ───────── 캐릭터 22종 (멀티에서는 한 명당 하나씩) ─────────
const CHARS = [
  { name: '콩이', body: '#8BE04E', belly: '#F0FFD9', ear: 'sprout', col: '#6CC62E' },
  { name: '삐약', body: '#FFD93B', belly: '#FFF3B0', ear: 'tuft', beak: 1, col: '#F5B800' },
  { name: '냥냥', body: '#FFA94D', belly: '#FFE8CC', ear: 'cat', nose: 1, col: '#FF922B' },
  { name: '멍뭉', body: '#D9B48A', belly: '#FFF4E0', ear: 'droop', nose: 1, col: '#B98C5A' },
  { name: '토토', body: '#FFFFFF', belly: '#FFE3EC', ear: 'rabbit', nose: 1, col: '#FF8FB1' },
  { name: '곰곰', body: '#B07A52', belly: '#F1D9B7', ear: 'bear', nose: 1, col: '#8D5A36' },
  { name: '개굴', body: '#4FD1A5', belly: '#D8FFF0', ear: 'frog', col: '#20B486' },
  { name: '펭펭', body: '#51628A', belly: '#FFFFFF', ear: 'none', beak: 1, big: 1, col: '#3E4C70' },
  { name: '꿀꿀', body: '#FFA8C5', belly: '#FFD6E4', ear: 'pig', snout: 1, col: '#F06595' },
  { name: '여울', body: '#FF7A3D', belly: '#FFFFFF', ear: 'fox', nose: 1, col: '#E8590C' },
  { name: '몽글', body: '#B9A7FF', belly: '#EDE7FF', ear: 'antenna', col: '#845EF7' },
  { name: '뿔이', body: '#FF6B6B', belly: '#FFD8D8', ear: 'horn', col: '#E03131' },
  // v2.5 새 친구들
  { name: '다람', body: '#B8683A', belly: '#FBE3C4', ear: 'squirrel', tail: 'bushy', nose: 1, col: '#9A4E22' },
  { name: '부엉', body: '#9C5BC0', belly: '#EBDDF5', ear: 'owl', beak: 1, big: 1, rings: 1, col: '#862E9C' },
  { name: '찍찍', body: '#C5CCD6', belly: '#F1F3F5', ear: 'mouse', tail: 'thin', nose: 1, col: '#868E96' },
  { name: '판다', body: '#FFFFFF', belly: '#F1F3F5', ear: 'panda', patch: 1, nose: 1, feet: '#343A40', col: '#343A40' },
  { name: '복슬', body: '#FFF6DE', belly: '#FFFFFF', ear: 'sheep', wool: 1, col: '#C9A227' },
  { name: '꽃순', body: '#E0A05C', belly: '#FFF1DE', ear: 'antler', spots: 1, nose: 1, col: '#B86B1E' },
  { name: '용용', body: '#22B8CF', belly: '#FFF3BF', ear: 'dragon', tail: 'spike', wing: 1, col: '#0C8599' },
  { name: '고롱', body: '#4C6EF5', belly: '#E7F0FF', ear: 'spout', tail: 'fin', col: '#3B5BDB' },
  { name: '반짝', body: '#E6FCF5', belly: '#FFFFFF', ear: 'unicorn', col: '#20C997' },
  { name: '로보', body: '#7C8A9C', belly: '#D5DCE6', ear: 'robot', bolts: 1, col: '#495057' },
];
const NC = CHARS.length;
const charOf = ci => { if (ci >= 1000) { const e = SKINS.get(ci); return e ? e.meta : CHARS[0]; } return CHARS[(((ci | 0) % NC) + NC) % NC]; };

// ───────── 그림 캐릭터 (크루 · 내가 올린 그림) ─────────
// 그리기 번호 0~21 = 그려진 동물, 1000 이상 = 그림 캐릭터 (SKINS 에 등록, app.js 가 번호를 나눠 준다)
// 그림이 아직 안 왔거나 못 읽으면 base 동물로 그린다
const SKINS = new Map(), SKIN_WAIT = new Map();
function skinSet(id, src, meta) {
  meta = meta || {};
  const old = SKINS.get(id);
  if (old && old.src === src) { Object.assign(old.meta, meta); return old; }
  const base = (((meta.base | 0) % NC) + NC) % NC;
  const e = { src, img: null, ok: false, bad: false, base, meta: Object.assign({}, CHARS[base], { ear: 'none', skin: 1 }, meta) };
  SKINS.set(id, e);
  return e;
}
function skinDel(id) { SKINS.delete(id); SKIN_WAIT.delete(id); }
// 그림이 준비됐으면 true. 아니면 불러오기를 시작하고, 다 되면 cb 를 부른다
function skinReady(id, cb) {
  const e = SKINS.get(id); if (!e || e.bad) return false;
  if (e.ok) return true;
  if (cb) { const l = SKIN_WAIT.get(id) || []; l.push(cb); SKIN_WAIT.set(id, l); }
  if (!e.img && e.src && typeof Image !== 'undefined') {
    const im = new Image(); e.img = im; im.decoding = 'async';
    im.onload = () => { if (SKINS.get(id) !== e) return; if (im.naturalWidth > 1024 || im.naturalHeight > 1024) { e.bad = true; SKIN_WAIT.delete(id); return; } e.ok = true; const l = SKIN_WAIT.get(id) || []; SKIN_WAIT.delete(id); l.forEach(f => { try { f(); } catch (er) { } }); };
    im.onerror = () => { // 파일이면 인터넷이 잠깐 끊긴 것일 수 있으니 조금 뒤(5초 → 최대 1분) 다시 받는다
      e.bad = true; if (e.src.startsWith('data:')) { SKIN_WAIT.delete(id); return; }
      e.tries = (e.tries || 0) + 1;
      setTimeout(() => { if (SKINS.get(id) !== e) return; e.bad = false; e.img = null; if (SKIN_WAIT.has(id)) skinReady(id); }, Math.min(60000, 5000 * e.tries));
    };
    im.src = e.src;
  }
  return false;
}
// ───────── 함께 나오는 친구들 ─────────
// 게임 속 상대 · 술래 · 관중을 고른 캐릭터들로 채운다. app.js 가 판을 시작할 때 정한다 (없으면 기본 동물)
// all: 이 판에 나오는 그리기 번호 (대결에서는 모두 같은 순서), fr: 그중 나를 뺀 목록
let CAST = null;
function castSet(all, me) { CAST = all && all.length >= 5 ? { all, fr: all.filter(c => c !== me) } : null; if (CAST) for (const c of all) if (c >= 1000) skinReady(c); }
// i 번째 친구. alt: 정해 둔 친구가 없을 때 쓰는 기본 동물 번호
const friend = (i, alt) => CAST ? CAST.fr[i % CAST.fr.length] : ((alt % NC) + NC) % NC;
// 서로 색이 가장 다른 친구 n 명 (구별해야 하는 게임용)
function castFar(n) {
  if (!CAST) return null;
  const rgb = c => { const h = charOf(c).body, v = parseInt(String(h).slice(1), 16) || 0; return [v >> 16, v >> 8 & 255, v & 255]; };
  const out = [CAST.all[0]], left = CAST.all.slice(1), d = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  while (out.length < n && left.length) { let bi = 0, bd = -1; left.forEach((c, i) => { const m = Math.min(...out.map(o => d(c, o))); if (m > bd) { bd = m; bi = i; } }); out.push(left.splice(bi, 1)[0]); }
  return out;
}
// 관중석의 한 명: (x, y) 가운데, r 반지름
function crowd(g, x, y, i, r) {
  i = Math.abs(i);
  if (CAST) return drawChar(g, x, y + r * 1.3, CAST.all[i % CAST.all.length], { s: r / 27 });
  g.fillStyle = CHARS[i % NC].body; ell(g, x, y, r, r); g.fill();
}

// 크게 줄여 그리면 거칠어지므로 16px 단위로 줄인 그림을 만들어 둔다
function skinBmp(e, h) {
  const im = e.img, b = Math.min(im.height, Math.max(16, Math.ceil(h / 16) * 16));
  if (b >= im.height || typeof document === 'undefined') return im;
  const m = e.bm || (e.bm = new Map());
  let c = m.get(b);
  if (!c) {
    c = document.createElement('canvas'); c.height = b; c.width = Math.max(1, Math.round(im.width * b / im.height));
    const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
    if (m.size > 8) m.clear();
    m.set(b, c);
  }
  return c;
}
// (x, y) = 발밑 가운데. 동물 캐릭터와 같은 크기(키 약 84)로, 표정 대신 작은 표시를 더한다
function drawSkin(g, x, y, e, o) {
  const s = o.s || 1, im = e.img, k = Math.min(84 * s / im.height, 104 * s / im.width), w = im.width * k, h = im.height * k, f = o.face;
  g.save();
  if (o.alpha != null) g.globalAlpha *= o.alpha;
  g.translate(x, y);
  if (o.rot) { g.translate(0, -30 * s); g.rotate(o.rot); g.translate(0, 30 * s); }
  if (o.run != null) { g.translate(0, -Math.abs(Math.sin(o.run)) * 4 * s); g.rotate(Math.sin(o.run) * 0.07); }
  const sx = (o.flip ? -1 : 1) * (o.sx || 1), sy = o.sy || 1;
  g.scale(sx, sy);
  const fl = 'filter' in g && (f === 'd' || f === 'b');
  if (fl) g.filter = f === 'd' ? 'grayscale(.75)' : 'brightness(.45) saturate(.5)';
  g.drawImage(skinBmp(e, h * Math.max(Math.abs(sx), Math.abs(sy))), -w / 2, -h, w, h);
  if (fl) g.filter = 'none';
  if (f === 'd') { star(g, -12 * s, -h - 4 * s, 6 * s, '#FFD93B', 0.3); star(g, 13 * s, -h - 8 * s, 5 * s, '#FFD93B', -0.4); }
  else if (f === 'o') { g.fillStyle = '#74C0FC'; g.strokeStyle = OL; g.lineWidth = 2.5; g.beginPath(); const dx = w * 0.42, dy = -h * 0.78; g.moveTo(dx, dy - 9 * s); g.quadraticCurveTo(dx + 6 * s, dy, dx, dy + 3 * s); g.quadraticCurveTo(dx - 6 * s, dy, dx, dy - 9 * s); g.fill(); g.stroke(); }
  g.restore();
}


function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function tri(g, x1, y1, x2, y2, x3, y3) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineTo(x3, y3); g.closePath(); }

// (x, y) = 발밑 가운데. o: {s 크기, sx/sy 찌그러짐, face 'n'|'h'|'d'|'o', flip, alpha, rot, run 달리기 위상}
function drawChar(g, x, y, ci, o) {
  o = o || {};
  if (ci >= 1000) { const e = SKINS.get(ci); if (e && skinReady(ci)) return drawSkin(g, x, y, e, o); ci = e ? e.base : 0; }
  const c = charOf(ci), s = o.s || 1;
  g.save();
  if (o.alpha != null) g.globalAlpha *= o.alpha;
  g.translate(x, y);
  if (o.rot) { g.translate(0, -30 * s); g.rotate(o.rot); g.translate(0, 30 * s); }
  g.scale(s * (o.flip ? -1 : 1) * (o.sx || 1), s * (o.sy || 1));
  g.lineWidth = 4; g.strokeStyle = OL; g.lineJoin = 'round'; g.lineCap = 'round';
  // 꼬리 · 날개 (몸 뒤)
  if (c.tail) {
    g.fillStyle = c.body;
    if (c.tail === 'bushy') {
      ell(g, 33, -36, 15, 27, 0.45); g.fill(); g.stroke();
      ell(g, 42, -62, 12, 11); g.fill(); g.stroke();
      g.fillStyle = c.belly; ell(g, 36, -40, 6, 15, 0.45); g.fill();
    } else if (c.tail === 'thin') {
      g.beginPath(); g.moveTo(24, -10); g.quadraticCurveTo(54, -12, 46, -38); g.lineWidth = 7; g.stroke();
      g.strokeStyle = '#FFB3C8'; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = OL; g.lineWidth = 4;
    } else if (c.tail === 'spike') {
      ell(g, 32, -14, 18, 8, -0.55); g.fill(); g.stroke();
      g.fillStyle = '#FFE066'; tri(g, 42, -26, 56, -34, 50, -18); g.fill(); g.stroke();
    } else if (c.tail === 'fin') {
      ell(g, 30, -16, 14, 7, -0.6); g.fill(); g.stroke();
      ell(g, 40, -34, 11, 5.5, -1.25); g.fill(); g.stroke();
      ell(g, 47, -24, 11, 5.5, -0.1); g.fill(); g.stroke();
    }
  }
  if (c.wing) {
    g.fillStyle = '#99E9F2';
    for (const m of [-1, 1]) {
      g.beginPath(); g.moveTo(m * 22, -46); g.lineTo(m * 50, -66); g.lineTo(m * 45, -50); g.lineTo(m * 52, -42); g.lineTo(m * 26, -30); g.closePath(); g.fill(); g.stroke();
    }
  }
  // 발
  const fo = o.run != null ? Math.sin(o.run) * 6 : 0;
  g.fillStyle = c.feet || (c.beak ? '#FF9A3D' : c.body);
  ell(g, -13, -3 - Math.max(0, fo), 10, 6); g.fill(); g.stroke();
  ell(g, 13, -3 - Math.max(0, -fo), 10, 6); g.fill(); g.stroke();
  // 귀
  g.fillStyle = c.body;
  switch (c.ear) {
    case 'cat': case 'pig':
      for (const m of [-1, 1]) {
        tri(g, m * 27, -46, m * 23, -74, m * 5, -58); g.fill(); g.stroke();
        g.fillStyle = '#FF9BB5'; tri(g, m * 22, -52, m * 20.5, -65, m * 11, -57); g.fill(); g.fillStyle = c.body;
      } break;
    case 'fox':
      for (const m of [-1, 1]) {
        tri(g, m * 29, -44, m * 25, -82, m * 3, -58); g.fill(); g.stroke();
        g.fillStyle = OL; tri(g, m * 25.5, -69, m * 25, -80, m * 18, -72); g.fill(); g.fillStyle = c.body;
      } break;
    case 'bear':
      for (const m of [-1, 1]) {
        ell(g, m * 23, -58, 11, 11); g.fill(); g.stroke();
        g.fillStyle = c.belly; ell(g, m * 23, -58, 5, 5); g.fill(); g.fillStyle = c.body;
      } break;
    case 'rabbit':
      for (const m of [-1, 1]) {
        ell(g, m * 13, -78, 8.5, 23, m * 0.14); g.fill(); g.stroke();
        g.fillStyle = '#FFB3C8'; ell(g, m * 13, -78, 3.5, 15, m * 0.14); g.fill(); g.fillStyle = c.body;
      } break;
    case 'droop':
      g.fillStyle = '#A9784A';
      for (const m of [-1, 1]) { ell(g, m * 30, -40, 9, 19, m * -0.2); g.fill(); g.stroke(); }
      break;
    case 'sprout':
      g.beginPath(); g.moveTo(0, -60); g.lineTo(0, -74); g.stroke();
      g.fillStyle = '#4FBF26';
      for (const m of [-1, 1]) { ell(g, m * 10, -78, 11, 6, m * -0.5); g.fill(); g.stroke(); }
      break;
    case 'horn':
      g.fillStyle = '#FFF3C4';
      for (const m of [-1, 1]) { tri(g, m * 22, -56, m * 21, -78, m * 7, -60); g.fill(); g.stroke(); }
      break;
    case 'frog':
      for (const m of [-1, 1]) { ell(g, m * 15, -60, 12.5, 12.5); g.fill(); g.stroke(); }
      break;
    case 'tuft':
      g.fillStyle = '#FFB020';
      for (const m of [-1, 0, 1]) { ell(g, m * 7, -67, 4.5, 9, m * 0.5); g.fill(); g.stroke(); }
      break;
    case 'antenna':
      g.beginPath(); g.moveTo(0, -60); g.quadraticCurveTo(8, -72, 2, -80); g.stroke();
      g.fillStyle = '#FFE066'; ell(g, 2, -82, 6, 6); g.fill(); g.stroke();
      break;
    case 'squirrel':
      for (const m of [-1, 1]) {
        tri(g, m * 25, -50, m * 22, -76, m * 7, -58); g.fill(); g.stroke();
        g.fillStyle = '#6E3414'; tri(g, m * 22.5, -68, m * 22, -82, m * 15, -71); g.fill(); g.stroke(); g.fillStyle = c.body;
      } break;
    case 'owl':
      for (const m of [-1, 1]) {
        tri(g, m * 29, -46, m * 37, -76, m * 11, -58); g.fill(); g.stroke();
        g.fillStyle = c.belly; tri(g, m * 26, -52, m * 32, -68, m * 18, -58); g.fill(); g.fillStyle = c.body;
      } break;
    case 'mouse':
      for (const m of [-1, 1]) {
        ell(g, m * 26, -58, 16, 16); g.fill(); g.stroke();
        g.fillStyle = '#FFB3C8'; ell(g, m * 26, -58, 9, 9); g.fill(); g.fillStyle = c.body;
      } break;
    case 'panda':
      g.fillStyle = '#343A40';
      for (const m of [-1, 1]) { ell(g, m * 23, -58, 11, 11); g.fill(); g.stroke(); }
      break;
    case 'sheep':
      g.fillStyle = '#E8D3A2';
      for (const m of [-1, 1]) { ell(g, m * 34, -44, 11, 6, m * 0.5); g.fill(); g.stroke(); }
      break;
    case 'antler':
      for (const m of [-1, 1]) {
        g.beginPath(); g.moveTo(m * 11, -56); g.lineTo(m * 15, -84); g.moveTo(m * 14, -76); g.lineTo(m * 25, -86); g.moveTo(m * 13, -66); g.lineTo(m * 5, -76);
        g.lineWidth = 9; g.stroke(); g.strokeStyle = '#8B5A2B'; g.lineWidth = 4.5; g.stroke(); g.strokeStyle = OL; g.lineWidth = 4;
        ell(g, m * 28, -55, 10, 5.5, m * -0.6); g.fill(); g.stroke();
      } break;
    case 'dragon':
      g.fillStyle = '#FFE066';
      for (const m of [-1, 1]) { ell(g, m * 15, -66, 6, 11, m * 0.35); g.fill(); g.stroke(); }
      break;
    case 'spout':
      g.beginPath(); g.moveTo(0, -58); g.lineTo(0, -78); g.lineWidth = 9; g.stroke();
      g.strokeStyle = '#A5D8FF'; g.lineWidth = 4.5; g.stroke(); g.strokeStyle = OL; g.lineWidth = 3;
      g.fillStyle = '#A5D8FF';
      ell(g, -10, -82, 6, 5); g.fill(); g.stroke(); ell(g, 10, -82, 6, 5); g.fill(); g.stroke(); ell(g, 0, -88, 6, 6); g.fill(); g.stroke();
      g.lineWidth = 4;
      break;
    case 'unicorn':
      for (const m of [-1, 1]) { tri(g, m * 23, -52, m * 21, -72, m * 8, -58); g.fill(); g.stroke(); }
      g.fillStyle = '#FFD43B'; tri(g, -7, -58, 7, -58, 0, -94); g.fill(); g.stroke();
      g.lineWidth = 2.5; g.beginPath(); g.moveTo(-4, -70); g.lineTo(4, -74); g.moveTo(-2, -81); g.lineTo(3, -83); g.stroke(); g.lineWidth = 4;
      break;
    case 'robot':
      g.beginPath(); g.moveTo(0, -60); g.lineTo(0, -78); g.stroke();
      g.fillStyle = '#FF6B6B'; ell(g, 0, -82, 6, 6); g.fill(); g.stroke();
      g.fillStyle = '#ADB5BD';
      for (const m of [-1, 1]) { rr(g, m > 0 ? 22 : -36, -48, 14, 22, 5); g.fill(); g.stroke(); }
      break;
  }
  // 몸
  g.fillStyle = c.body; rr(g, -30, -62, 60, 60, 25); g.fill(); g.stroke();
  if (c.wool) {
    g.fillStyle = '#FFFDF5';
    for (const wx of [-22, -11, 0, 11, 22]) { ell(g, wx, -60 + (Math.abs(wx) > 15 ? 5 : 0), 10, 9); g.fill(); g.stroke(); }
  }
  if (c.ear === 'unicorn') {
    const mane = ['#FF8FB1', '#B197FC', '#74C0FC', '#8CE99A'];
    [[-14, -63], [-24, -56], [-31, -44], [-33, -31]].forEach((p, k) => { g.fillStyle = mane[k]; ell(g, p[0], p[1], 9, 8); g.fill(); g.stroke(); });
  }
  if (c.spots) {
    g.fillStyle = '#FFF4E0';
    ell(g, -22, -50, 3.6, 3); g.fill(); ell(g, 23, -47, 3.2, 2.6); g.fill(); ell(g, -25, -14, 3, 2.5); g.fill(); ell(g, 18, -56, 2.6, 2.2); g.fill();
  }
  if (o.face === 'b') { g.restore(); return; } // 뒷모습
  g.fillStyle = c.belly;
  if (c.big) ell(g, 0, -27, 21, 25); else ell(g, 0, -20, 19, 16);
  g.fill();
  if (c.bolts) {
    g.lineWidth = 2.5;
    [['#FF6B6B', -7], ['#FFD43B', 0], ['#51CF66', 7]].forEach(b => { g.fillStyle = b[0]; ell(g, b[1], -13, 3, 3); g.fill(); g.stroke(); });
    g.lineWidth = 4;
  }
  // 볼
  g.fillStyle = 'rgba(255,110,150,.55)';
  ell(g, -20, -27, 5.5, 4); g.fill(); ell(g, 20, -27, 5.5, 4); g.fill();
  // 눈
  const frog = c.ear === 'frog', ex = frog ? 15 : 11, ey = frog ? -61 : -38, f = o.face || 'n';
  if (c.patch) { g.fillStyle = '#343A40'; for (const m of [-1, 1]) { ell(g, m * 11, -37, 8.5, 10, m * -0.5); g.fill(); } }
  if (c.rings) { g.fillStyle = '#fff'; g.lineWidth = 3; for (const m of [-1, 1]) { ell(g, m * ex, ey, 9.5, 9.5); g.fill(); g.stroke(); } }
  g.lineWidth = 3;
  if (c.patch) g.strokeStyle = '#fff';
  for (const m of [-1, 1]) {
    const px = m * ex;
    if (f === 'd') {
      g.beginPath(); g.moveTo(px - 4, ey - 4); g.lineTo(px + 4, ey + 4); g.moveTo(px + 4, ey - 4); g.lineTo(px - 4, ey + 4); g.stroke();
    } else if (f === 'h') {
      g.beginPath(); g.arc(px, ey + 2, 5, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    } else if (c.patch) {
      const r = f === 'o' ? 5.5 : 4.4;
      g.fillStyle = '#fff'; ell(g, px, ey, r, r); g.fill();
      g.fillStyle = OL; ell(g, px + 0.6, ey + 0.6, r * 0.55, r * 0.55); g.fill();
    } else {
      const r = f === 'o' ? 6 : 4.8;
      g.fillStyle = OL; ell(g, px, ey, r, r); g.fill();
      g.fillStyle = '#fff'; ell(g, px - 1.6, ey - 1.8, r * 0.36, r * 0.36); g.fill();
    }
  }
  g.strokeStyle = OL;
  // 입
  if (c.beak) {
    g.fillStyle = '#FF9A3D'; tri(g, -7, -31, 7, -31, 0, -22); g.fill(); g.stroke();
  } else if (c.snout) {
    g.fillStyle = '#FF7FA8'; ell(g, 0, -28, 9.5, 6.5); g.fill(); g.stroke();
    g.fillStyle = OL; ell(g, -3.5, -28, 1.6, 2.2); g.fill(); ell(g, 3.5, -28, 1.6, 2.2); g.fill();
  } else {
    let my = -30;
    if (c.nose) { g.fillStyle = OL; ell(g, 0, -32, 3.4, 2.6); g.fill(); my = -29; }
    g.lineWidth = 2.6;
    if (f === 'o' || f === 'd') { g.fillStyle = OL; ell(g, 0, my + 5, 4, 5); g.fill(); }
    else if (f === 'h') { g.fillStyle = '#E8456B'; g.beginPath(); g.arc(0, my + 1, 6, 0, Math.PI); g.closePath(); g.fill(); g.stroke(); }
    else { g.beginPath(); g.arc(-3.2, my, 3.2, 0.1, Math.PI - 0.1); g.stroke(); g.beginPath(); g.arc(3.2, my, 3.2, 0.1, Math.PI - 0.1); g.stroke(); }
  }
  g.restore();
}

// ───────── 그리기 도우미 ─────────
function txt(g, s, x, y, size, fill, align, stroke, sw) {
  g.font = size + 'px ' + FONT; g.textAlign = align || 'left'; g.textBaseline = 'middle';
  if (stroke) { g.lineWidth = sw || Math.max(5, size * 0.22); g.strokeStyle = stroke; g.lineJoin = 'round'; g.strokeText(s, x, y); }
  g.fillStyle = fill; g.fillText(s, x, y);
}
function sky(g, c1, c2) {
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}
function cloud(g, x, y, s, a) {
  g.fillStyle = 'rgba(255,255,255,' + (a == null ? 0.9 : a) + ')';
  ell(g, x, y, 46 * s, 26 * s); g.fill(); ell(g, x - 38 * s, y + 8 * s, 30 * s, 20 * s); g.fill();
  ell(g, x + 40 * s, y + 8 * s, 32 * s, 21 * s); g.fill(); ell(g, x + 8 * s, y - 16 * s, 30 * s, 22 * s); g.fill();
}
function clouds(g, off, y0, a) {
  const span = W + 320;
  for (let i = 0; i < 5; i++) {
    const x = (((i * 330 - off) % span) + span) % span - 160;
    cloud(g, x, y0 + (i * 57) % 110, 0.8 + (i % 3) * 0.28, a);
  }
}
function hills(g, off, baseY, col, amp, wl) {
  g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) g.lineTo(x, baseY - Math.sin((x + off) / wl) * amp - Math.sin((x + off) / (wl * 0.37) + 1.3) * amp * 0.35);
  g.lineTo(W, H); g.closePath(); g.fill();
}
function ground(g, y, col, top) {
  g.fillStyle = col; g.fillRect(0, y, W, H - y);
  g.fillStyle = top; g.fillRect(0, y, W, 16);
  g.fillStyle = OL; g.fillRect(0, y - 2, W, 4);
}
function star(g, x, y, r, col, rot) {
  g.save(); g.translate(x, y); g.rotate(rot || 0);
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  g.closePath(); g.fillStyle = col || '#FFD93B'; g.fill(); g.lineWidth = 3.5; g.strokeStyle = OL; g.lineJoin = 'round'; g.stroke();
  g.restore();
}
function nameTag(g, x, y, name, col) {
  g.font = '17px ' + FONT;
  const w = g.measureText(name).width + 14;
  g.fillStyle = col || 'rgba(59,42,74,.8)'; rr(g, x - w / 2, y - 11, w, 22, 9); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(name, x, y + 1);
}
// 다른 플레이어(유령) 한 명 그리기
function ghostChar(g, o, x, y, opt) {
  opt = opt || {};
  drawChar(g, x, y, o.ci, { s: opt.s || 0.82, alpha: o.dead ? 0.35 : 0.62, face: o.dead ? 'd' : 'n', rot: o.dead ? 0.5 : (opt.rot || 0), run: opt.run, flip: opt.flip });
  if (!opt.noTag) { g.save(); g.globalAlpha = 0.85; nameTag(g, x, y - (opt.tagUp || 86) * (opt.s || 0.82), o.name, charOf(o.ci).col); g.restore(); }
}

// ───────── 설정 (app.js 가 저장된 값으로 채운다) ─────────
//   vib: 진동 · shake: 화면 흔들림 · cb: 색약 모드(초록 신호를 파랑으로, 구분 표시 더하기)
const OPT = { vib: true, shake: true, cb: false };
const cbG = c => OPT.cb ? '#4DABF7' : c;   // 켜짐 · 안전 · 정답처럼 '좋음'을 뜻하는 초록 → 색약 모드에서는 파랑
function buzz(ms) { if (OPT.vib && typeof navigator !== 'undefined' && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { } }

// ───────── 소리 ─────────
const AU = {
  ctx: null, on: true, bgmOn: true, master: null, sfxG: null, bgmG: null, sfxV: 1, bgmV: 1,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
      this.sfxG = this.ctx.createGain(); this.sfxG.connect(this.master);
      this.bgmG = this.ctx.createGain(); this.bgmG.connect(this.master);
      this.setVol();
    } catch (e) { this.ctx = null; }
  },
  setVol() { // 크기 0~1 (귀에 고르게 들리게 제곱으로)
    if (this.sfxG) this.sfxG.gain.value = this.sfxV * this.sfxV;
    if (this.bgmG) this.bgmG.gain.value = this.bgmV * this.bgmV;
  },
  tone(f, d, type, v, f2, delay, isBgm) {
    if (!this.ctx || (isBgm ? !this.bgmOn : !this.on)) return;
    const t = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator(), gn = this.ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    gn.gain.setValueAtTime(v || 0.1, t); gn.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(gn); gn.connect(isBgm ? this.bgmG : this.sfxG); o.start(t); o.stop(t + d + 0.03);
  },
  noise(d, v, delay, isBgm) {
    if (!this.ctx || (isBgm ? !this.bgmOn : !this.on)) return;
    const t = this.ctx.currentTime + (delay || 0), n = Math.floor(this.ctx.sampleRate * d);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource(), gn = this.ctx.createGain();
    src.buffer = buf; gn.gain.value = v || 0.1; src.connect(gn); gn.connect(isBgm ? this.bgmG : this.sfxG); src.start(t);
  },
};
const S = {
  jump() { AU.tone(420, 0.14, 'square', 0.07, 780); },
  coin() { AU.tone(988, 0.07, 'square', 0.07); AU.tone(1319, 0.16, 'square', 0.07, 0, 0.07); },
  good() { AU.tone(660, 0.08, 'triangle', 0.14); AU.tone(880, 0.12, 'triangle', 0.14, 0, 0.07); },
  perfect() { [784, 988, 1175, 1568].forEach((f, i) => AU.tone(f, 0.12, 'square', 0.06, 0, i * 0.06)); },
  hit() { AU.tone(240, 0.35, 'sawtooth', 0.12, 50); AU.noise(0.22, 0.16); buzz(70); },
  tick() { AU.tone(700, 0.06, 'square', 0.06); },
  step() { AU.tone(300, 0.04, 'triangle', 0.1, 200); },
  go() { AU.tone(1047, 0.35, 'square', 0.08); },
  click() { AU.tone(620, 0.06, 'triangle', 0.16, 900); },
  bad() { AU.tone(200, 0.2, 'square', 0.08, 120); },
  pop() { AU.tone(520, 0.1, 'sine', 0.2, 1200); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => AU.tone(f, 0.16, 'square', 0.07, 0, i * 0.1)); },
  fanfare() { [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => AU.tone(f, i === 7 ? 0.6 : 0.14, 'square', 0.08, 0, i * 0.13)); },
};
const BGM = {
  name: null, step: 0, next: 0, timer: null,
  tunes: {
    menu: {
      bpm: 126,
      lead: [0, null, 4, 7, 9, 7, 4, null, 2, null, 5, 9, 7, null, null, null, 0, null, 4, 7, 12, 9, 7, null, 5, 7, 9, 5, 4, 2, 0, null],
      bass: [0, null, 7, null, 0, null, 7, null, 5, null, 12, null, 7, null, 14, null, 0, null, 7, null, 9, null, 16, null, 5, null, 12, null, 7, null, 2, null],
    },
    game: {
      bpm: 158,
      lead: [7, 7, null, 4, 7, null, 12, null, 9, 9, null, 5, 9, null, 14, null, 12, 12, null, 9, 7, null, 4, null, 5, 7, 9, 11, 12, null, null, null,
        4, 4, null, 0, 4, null, 7, null, 5, 5, null, 2, 5, null, 9, null, 7, 9, 7, 5, 4, null, 2, null, 0, null, 4, null, 0, null, null, null],
      bass: [0, 0, 7, 0, 0, 0, 7, 0, 5, 5, 12, 5, 5, 5, 12, 5, 9, 9, 16, 9, 9, 9, 16, 9, 7, 7, 14, 7, 7, 11, 14, 7],
    },
  },
  play(name) {
    if (this.name === name) return;
    this.name = name; this.step = 0; this.next = 0;
    if (!this.timer) this.timer = setInterval(() => this.pump(), 50);
  },
  stop() { this.name = null; },
  pump() {
    if (!AU.ctx || !AU.bgmOn || !this.name || AU.ctx.state !== 'running') return;
    const tn = this.tunes[this.name], sp = 60 / tn.bpm / 2, now = AU.ctx.currentTime;
    if (this.next < now) this.next = now + 0.03;
    while (this.next < now + 0.22) {
      const i = this.step % tn.lead.length, d = this.next - now;
      const n = tn.lead[i], b = tn.bass[i % tn.bass.length];
      if (n != null) AU.tone(523.25 * Math.pow(2, n / 12), sp * 0.9, 'square', 0.028, 0, d, true);
      if (b != null) AU.tone(130.81 * Math.pow(2, b / 12), sp * 0.95, 'triangle', 0.075, 0, d, true);
      if (i % 2 === 0) AU.noise(0.03, i % 4 === 0 ? 0.035 : 0.018, d, true);
      this.next += sp; this.step++;
    }
  },
};

// ───────── 이펙트 ─────────
const FX = {
  p: [],
  burst(x, y, col, n, sp) {
    for (let i = 0; i < (n || 10); i++) {
      const a = Math.random() * TAU, v = (sp || 6) * (0.4 + Math.random() * 0.8);
      this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 30 + Math.random() * 16, max: 46, col, r: 4 + Math.random() * 6 });
    }
  },
  text(x, y, s, col, size) { this.p.push({ x, y, vx: 0, vy: -1.6, life: 50, max: 50, col: col || '#fff', txt: s, size: size || 34 }); },
  update() {
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.x += q.vx; q.y += q.vy; if (!q.txt) q.vy += 0.32;
      if (--q.life <= 0) this.p.splice(i, 1);
    }
  },
  draw(g) {
    for (const q of this.p) {
      g.globalAlpha = clamp(q.life / 18, 0, 1);
      if (q.txt) txt(g, q.txt, q.x, q.y, q.size, q.col, 'center', OL);
      else { g.fillStyle = q.col; ell(g, q.x, q.y, q.r, q.r); g.fill(); }
    }
    g.globalAlpha = 1;
  },
  clear() { this.p.length = 0; },
};

// ───────── 입력: 버튼 하나 (+ 직접 치는 게임용 터치 위치 · 숫자 키) ─────────
const Input = {
  down: false, _p: false, _r: false, enabled: false, _t: [], _k: [],
  press() { if (!this.enabled || this.down) return; this.down = true; this._p = true; },
  release() { if (!this.down) return; this.down = false; this._r = true; },
  tap(x, y) { if (this.enabled && this._t.length < 8) this._t.push({ x, y }); },   // 화면 좌표 (1280×720 기준)
  key(n) { if (this.enabled && this._k.length < 8) this._k.push(n); },             // 숫자 키 → 칸 번호 0~8
  take() { const o = { down: this.down, pressed: this._p, released: this._r, taps: this._t, keys: this._k }; this._p = this._r = false; this._t = []; this._k = []; return o; },
  reset() { this.down = this._p = this._r = false; this._t = []; this._k = []; },
};
const NOINP = { down: false, pressed: false, released: false, taps: [], keys: [] };
