'use strict';
// ───────── 캐릭터 그림 도구 (게임의 "이미지 올리기"와 crew-maker.html 이 함께 쓴다) ─────────
// 그림 한 장 → 배경 지우기 · 여백 자르기 · 크기 맞추기 · webp 로 만들기
// 여러 명이 그려진 시트 → 이름표(크림색 띠)를 찾아 그 위의 캐릭터를 한 명씩 자르기
const SkinKit = (() => {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  const ctx = c => c.getContext('2d', { willReadFrequently: true });
  // File · Blob · 주소 → 그림
  function load(src) {
    return new Promise((ok, no) => {
      const im = new Image(), url = typeof src === 'string' ? src : URL.createObjectURL(src);
      im.onload = () => { if (typeof src !== 'string') setTimeout(() => URL.revokeObjectURL(url), 1000); ok(im); };
      im.onerror = () => no(new Error('그림을 읽을 수 없어요'));
      im.src = url;
    });
  }
  // 그림 → 캔버스 (긴 쪽이 max 보다 크면 줄인다)
  function toCanvas(im, max) {
    const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = max ? Math.min(1, max / Math.max(w, h)) : 1;
    const c = mk(Math.round(w * k), Math.round(h * k)), g = ctx(c);
    g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
    return c;
  }
  // 거의 투명한 점(알파 cut 미만)을 완전히 지운다 — 배경 지우기 뒤에 남은 색 잡티
  function clean(d, cut) { for (let i = 0; i < d.length; i += 4) if (d[i + 3] < cut) d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; }
  function hasAlpha(d) { let t = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 250 && ++t > d.length / 400) return true; return false; }
  // 가장자리와 같은 색(배경)을 지운다: 테두리에서 시작해 비슷한 색으로만 번진다
  function removeBg(d, W, H, tol) {
    tol = tol || 42;
    const px = [];
    for (let x = 0; x < W; x += 2) px.push(x, (H - 1) * W + x);
    for (let y = 0; y < H; y += 2) px.push(y * W, y * W + W - 1);
    const ch = k => px.map(i => d[i * 4 + k]).sort((a, b) => a - b)[px.length >> 1];
    const br = ch(0), bg = ch(1), bb = ch(2), T2 = tol * tol;
    const near = i => { const r = d[i * 4] - br, g = d[i * 4 + 1] - bg, b = d[i * 4 + 2] - bb; return r * r + g * g + b * b <= T2; };
    const seen = new Uint8Array(W * H), st = new Int32Array(W * H); let sp = 0;
    for (const i of px) if (!seen[i] && near(i)) { seen[i] = 1; st[sp++] = i; }
    while (sp) {
      const i = st[--sp], x = i % W; d[i * 4 + 3] = 0;
      if (x > 0 && !seen[i - 1] && near(i - 1)) { seen[i - 1] = 1; st[sp++] = i - 1; }
      if (x < W - 1 && !seen[i + 1] && near(i + 1)) { seen[i + 1] = 1; st[sp++] = i + 1; }
      if (i >= W && !seen[i - W] && near(i - W)) { seen[i - W] = 1; st[sp++] = i - W; }
      if (i < W * (H - 1) && !seen[i + W] && near(i + W)) { seen[i + W] = 1; st[sp++] = i + W; }
    }
    // 지운 곳 바로 옆은 반쯤 투명하게 (톱니 줄이기)
    for (let i = W; i < W * (H - 1); i++) if (d[i * 4 + 3] && (!d[(i - 1) * 4 + 3] || !d[(i + 1) * 4 + 3] || !d[(i - W) * 4 + 3] || !d[(i + W) * 4 + 3])) d[i * 4 + 3] = Math.min(d[i * 4 + 3], 150);
  }
  // 이어진 덩어리 나누기. mask 는 0/1, eight = 대각선도 이어진 것으로
  function comps(mask, W, H, eight) {
    const lab = new Int32Array(W * H).fill(-1), list = [], st = new Int32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (!mask[i] || lab[i] >= 0) continue;
      const id = list.length; let sp = 0, x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0;
      st[sp++] = i; lab[i] = id;
      while (sp) {
        const j = st[--sp], x = j % W, y = (j / W) | 0; n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if ((!dx && !dy) || (!eight && dx && dy)) continue;
            const xx = x + dx; if (xx < 0 || xx >= W) continue;
            const k = yy * W + xx; if (mask[k] && lab[k] < 0) { lab[k] = id; st[sp++] = k; }
          }
        }
      }
      list.push({ x0, y0, x1, y1, n });
    }
    return { lab, list };
  }
  // 알파가 있는 곳만 남기고 자르기
  function trim(c, pad) {
    pad = pad == null ? 2 : pad;
    const W = c.width, H = c.height, d = ctx(c).getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const o = mk(x1 - x0 + 1, y1 - y0 + 1); ctx(o).drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return o;
  }
  // 높이 maxH · 너비 maxW 안으로 줄이기 (키우지는 않는다). 한 번에 많이 줄이면 흐려지므로 반씩 줄인다
  function fit(c, maxH, maxW) {
    let k = Math.min(1, maxH / c.height, (maxW || 1e9) / c.width);
    if (k >= 1) return c;
    let cur = c;
    while (k < 0.5) { const h = mk(Math.round(cur.width / 2), Math.round(cur.height / 2)), g = ctx(h); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, h.width, h.height); cur = h; k *= 2; }
    const o = mk(Math.round(cur.width * k), Math.round(cur.height * k)), g = ctx(o); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, o.width, o.height);
    return o;
  }
  const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  // 대표 색: 아래쪽(옷) 진한 색의 평균 → body, 조금 어둡게 → 이름표 색 col
  function colors(c) {
    const W = c.width, H = c.height, d = ctx(c).getImageData(0, 0, W, H).data;
    let r = 0, g = 0, b = 0, n = 0, R = 0, G = 0, B = 0, N = 0;
    for (let y = Math.floor(H * 0.45); y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4; if (d[i + 3] < 200) continue;
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
      R += d[i]; G += d[i + 1]; B += d[i + 2]; N++;
      if (mx > 70 && mx < 250 && (mx - mn) / mx > 0.28) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    }
    if (n < 60) { r = R; g = G; b = B; n = Math.max(1, N); }
    const body = [r / n, g / n, b / n], col = body.map(v => v * 0.72);
    return { body: hex(body), col: hex(col) };
  }
  // ── 시트 자르기 ──
  // 이름표: 크림색으로 꽉 찬 가로로 긴 띠 + 안에 진한 글자
  function findLabels(d, W, H) {
    const N = W * H, cream = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; cream[i] = d[i * 4 + 3] > 200 && r > 228 && g > 212 && b > 160 && b < 242 && r - b > 10 && r - g < 34 ? 1 : 0; }
    const { list } = comps(cream, W, H, false);
    let L = list.filter(c => { const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1; return h >= 14 && h <= H * 0.16 && w >= 2.6 * h && w <= W * 0.45 && c.n > 250 && c.n / (w * h) > 0.55; });
    L = L.filter(c => { // 안에 글자(진한 점)가 있어야 한다
      let dark = 0, all = 0;
      for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) { const i = (y * W + x) * 4; all++; if (d[i + 3] > 200 && d[i] + d[i + 1] + d[i + 2] < 240) dark++; }
      if (dark / all <= 0.03) return false;
      // 위아래 바로 바깥이 진한 테두리여야 한다 (얼굴 같은 크림색 덩어리는 여기서 걸러진다)
      const edge = y => { let e = 0, t = 0; if (y < 0 || y >= H) return 0; for (let x = Math.round(c.x0 + (c.x1 - c.x0) * 0.2); x <= c.x1 - (c.x1 - c.x0) * 0.2; x += 2) { const i = (y * W + x) * 4; t++; if (d[i + 3] > 180 && d[i] + d[i + 1] + d[i + 2] < 330) e++; } return t ? e / t : 0; };
      return Math.max(edge(c.y0 - 2), edge(c.y0 - 3)) > 0.8 && Math.max(edge(c.y1 + 2), edge(c.y1 + 3)) > 0.8;
    });
    if (L.length < 2) return [];
    const hs = L.map(c => c.y1 - c.y0 + 1).sort((a, b) => a - b), mh = hs[hs.length >> 1];
    L = L.filter(c => { const h = c.y1 - c.y0 + 1; return h > mh * 0.65 && h < mh * 1.5; });
    return L.map(c => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, cx: (c.x0 + c.x1) / 2, cy: (c.y0 + c.y1) / 2, h: c.y1 - c.y0 + 1 }));
  }
  function rowsOf(items, tolK) { // 가운데 높이가 비슷한 것끼리 한 줄
    const s = [...items].sort((a, b) => a.cy - b.cy), rows = [];
    for (const it of s) { const r = rows[rows.length - 1]; if (r && Math.abs(it.cy - r.cy) < (r.h || it.h) * tolK) { r.items.push(it); r.cy = r.items.reduce((a, b) => a + b.cy, 0) / r.items.length; } else rows.push({ cy: it.cy, h: it.h, items: [it] }); }
    rows.forEach(r => r.items.sort((a, b) => a.cx - b.cx));
    return rows;
  }
  // opt: { cut: 24, solid: 128, minArea: 30 } → { mode, chars: [{ c, x, y, w, h }] } (시트에서 읽는 차례: 줄마다 왼쪽부터)
  function cutSheet(src, opt) {
    opt = Object.assign({ cut: 24, solid: 128, minArea: 30 }, opt);
    const W = src.width, H = src.height, im = ctx(src).getImageData(0, 0, W, H), d = im.data, N = W * H;
    clean(d, opt.cut);
    if (!hasAlpha(d)) { removeBg(d, W, H, opt.tol); clean(d, opt.cut); }
    const labels = opt.noLabel ? [] : findLabels(d, W, H);
    const solid = new Uint8Array(N);
    for (let i = 0; i < N; i++) solid[i] = d[i * 4 + 3] >= opt.solid ? 1 : 0;
    const own = new Int32Array(N).fill(-1), block = new Uint8Array(N);
    let cells = [], mode;
    if (labels.length >= 2) {
      mode = 'label';
      // 이름표(테두리까지) 자리는 캐릭터에서 뺀다
      for (const l of labels) {
        // 테두리 두께를 위 · 아래 따로 재서 이름표 모양(둥근 네모)만큼만 뺀다 — 이름표에 닿은 모자 · 신발이 깎이지 않게
        const thick = (y, dir) => {
          const v = [];
          for (let x = Math.round(l.x0 + (l.x1 - l.x0) * 0.15); x <= l.x1 - (l.x1 - l.x0) * 0.15; x += 2) {
            let k = 0; for (; k < 9; k++) { const yy = y + dir * (k + 1); if (yy < 0 || yy >= H) break; const i = (yy * W + x) * 4; if (k > 1 && (d[i + 3] < 180 || d[i] + d[i + 1] + d[i + 2] > 330)) break; }
            v.push(k);
          }
          v.sort((m, n) => m - n); return v[Math.floor(v.length * 0.15)] + 1;   // 신발 · 모자가 닿은 곳은 두껍게 재지므로 얇은 쪽을 쓴다
        };
        const pt = l.pt = thick(l.y0, -1), pb = l.pb = thick(l.y1, 1), ps = Math.max(pt, pb);
        // 줄마다 크림색이 있는 왼쪽 · 오른쪽 끝 = 이름표의 실제 모양. 그 모양을 테두리 두께만큼 넓혀서 뺀다
        const isCream = i => d[i + 3] > 200 && d[i] > 228 && d[i + 1] > 212 && d[i + 2] > 160 && d[i + 2] < 246 && d[i] - d[i + 2] > 6;
        const ex = [];
        for (let y = l.y0; y <= l.y1; y++) {
          let a = -1, b = -1;
          for (let x = l.x0; x <= l.x1; x++) if (isCream((y * W + x) * 4)) { if (a < 0) a = x; b = x; }
          ex.push([a, b]);
        }
        for (let y = Math.max(0, l.y0 - pt); y <= Math.min(H - 1, l.y1 + pb); y++) {
          let a = W, b = -1;
          for (let k = 0; k < ex.length; k++) {
            if (ex[k][0] < 0) continue;
            const dy = y - (l.y0 + k), v = dy < 0 ? pt : pb; if (Math.abs(dy) > v) continue;
            const r = Math.round(ps * Math.sqrt(1 - (dy / v) * (dy / v)));
            a = Math.min(a, ex[k][0] - r); b = Math.max(b, ex[k][1] + r);
          }
          for (let x = Math.max(0, a); x <= Math.min(W - 1, b); x++) { solid[y * W + x] = 0; block[y * W + x] = 1; }
        }
        // 이름표 바로 위 · 아래에 남은 실처럼 얇은 테두리 조각(3px 이하)도 지운다
        for (let x = Math.max(0, l.x0 - ps); x <= Math.min(W - 1, l.x1 + ps); x++) for (const dir of [-1, 1]) {
          let y = dir < 0 ? l.y0 : l.y1;
          while (y >= 0 && y < H && block[y * W + x]) y += dir;
          const from = y; let k = 0;
          while (k < 5 && y >= 0 && y < H && d[(y * W + x) * 4 + 3] > 0) { k++; y += dir; }
          if (k && k <= 3) for (let q = 0; q < k; q++) { const i = (from + dir * q) * W + x; solid[i] = 0; block[i] = 1; }
        }
      }
      const rows = rowsOf(labels, 0.6);
      rows.forEach((r, i) => { r.bottom = Math.max(...r.items.map(l => l.y1 + l.pb)); r.top = i ? rows[i - 1].bottom + 1 : 0; r.bounds = r.items.slice(1).map((l, k) => (r.items[k].cx + l.cx) / 2); });
      const rowY = new Int16Array(H).fill(-1);
      for (let y = 0, r = 0; y < H; y++) { while (r < rows.length && y > rows[r].bottom) r++; rowY[y] = r < rows.length ? r : -1; }
      const base = []; let k = 0; rows.forEach(r => { base.push(k); k += r.items.length; });
      const cellOf = (x, y) => { const r = rowY[y]; if (r < 0) return -1; const b = rows[r].bounds; let j = 0; while (j < b.length && x > b[j]) j++; return base[r] + j; };
      cells = rows.flatMap(r => r.items);
      // 덩어리마다: 거의 한 칸(80% 넘게)에 있으면 통째로 그 칸에, 아니면 점마다 칸을 나눈다 (붙어 있는 이웃 머리카락 등)
      const sc = comps(solid, W, H, true), tally = sc.list.map(() => new Map());
      for (let i = 0; i < N; i++) { const c = sc.lab[i]; if (c < 0) continue; const k2 = cellOf(i % W, (i / W) | 0); if (k2 >= 0) tally[c].set(k2, (tally[c].get(k2) || 0) + 1); }
      const best = tally.map((m, c) => { let bk = -1, bn = 0; for (const [k2, n] of m) if (n > bn) { bn = n; bk = k2; } return { k: bk, share: bn / Math.max(1, sc.list[c].n) }; });
      for (let i = 0; i < N; i++) {
        const c = sc.lab[i]; if (c < 0 || sc.list[c].n < opt.minArea) continue;
        own[i] = best[c].share >= 0.8 ? best[c].k : cellOf(i % W, (i / W) | 0);
      }
    } else {
      mode = 'blob';
      // 이름표가 없으면: 가까이 붙은 덩어리끼리 묶어 한 명으로
      const sc = comps(solid, W, H, true), big = sc.list.map((c, i) => ({ ...c, i })).filter(c => c.n >= opt.minArea);
      const par = big.map((_, i) => i), f = i => par[i] === i ? i : (par[i] = f(par[i])), G = Math.max(6, Math.round(Math.min(W, H) * 0.012));
      for (let a = 0; a < big.length; a++) for (let b = a + 1; b < big.length; b++) { const A = big[a], B = big[b]; if (A.x0 - G <= B.x1 && B.x0 - G <= A.x1 && A.y0 - G <= B.y1 && B.y0 - G <= A.y1) par[f(a)] = f(b); }
      const grp = new Map(); big.forEach((c, i) => { const r = f(i); const g = grp.get(r) || { x0: W, y0: H, x1: 0, y1: 0, n: 0, ids: [] }; g.x0 = Math.min(g.x0, c.x0); g.y0 = Math.min(g.y0, c.y0); g.x1 = Math.max(g.x1, c.x1); g.y1 = Math.max(g.y1, c.y1); g.n += c.n; g.ids.push(c.i); grp.set(r, g); });
      let gs = [...grp.values()].filter(g => g.n > N * 0.002);
      const mx = Math.max(0, ...gs.map(g => g.n)); gs = gs.filter(g => g.n > mx * 0.08);   // 큰 것에 비해 아주 작은 조각은 버린다
      gs.forEach(g => { g.cx = (g.x0 + g.x1) / 2; g.cy = (g.y0 + g.y1) / 2; g.h = g.y1 - g.y0 + 1; });
      cells = rowsOf(gs, 0.5).flatMap(r => r.items);
      const idOf = new Map(); cells.forEach((g, k) => g.ids.forEach(i => idOf.set(i, k)));
      for (let i = 0; i < N; i++) { const c = sc.lab[i]; if (c >= 0 && idOf.has(c)) own[i] = idOf.get(c); }
    }
    // 칸마다 가장 큰 덩어리에서 멀리 떨어진 작은 조각(잡티)은 버린다
    {
      const sc = comps(own.map(v => v >= 0 ? 1 : 0), W, H, true), per = new Map();
      for (let i = 0; i < N; i++) { const c = sc.lab[i]; if (c >= 0 && !per.has(c)) per.set(c, own[i]); }
      const main = new Map(), tot = new Map();
      for (const [c, k] of per) { const L = sc.list[c]; tot.set(k, (tot.get(k) || 0) + L.n); if (!main.has(k) || sc.list[main.get(k)].n < L.n) main.set(k, c); }
      const drop = new Uint8Array(sc.list.length);
      for (const [c, k] of per) {
        const L = sc.list[c], M = sc.list[main.get(k)]; if (c === main.get(k)) continue;
        const gap = Math.max(M.x0 - L.x1, L.x0 - M.x1, M.y0 - L.y1, L.y0 - M.y1), mh = M.y1 - M.y0 + 1;
        if ((L.n < tot.get(k) * 0.02 && gap > mh * 0.06) || gap > mh * 0.35) drop[c] = 1;
      }
      for (let i = 0; i < N; i++) { const c = sc.lab[i]; if (c >= 0 && drop[c]) own[i] = -1; }
    }
    // 반투명 가장자리(알파 cut~solid)는 옆 점의 주인을 따라간다 (두 번 번지기)
    for (let pass = 0; pass < 2; pass++) {
      const add = [];
      for (let i = W; i < N - W; i++) {
        if (own[i] >= 0 || block[i] || !d[i * 4 + 3]) continue;
        const o = own[i - 1] >= 0 ? own[i - 1] : own[i + 1] >= 0 ? own[i + 1] : own[i - W] >= 0 ? own[i - W] : own[i + W];
        if (o >= 0) add.push(i, o);
      }
      for (let j = 0; j < add.length; j += 2) own[add[j]] = add[j + 1];
    }
    // 한 명씩 캔버스로
    const box = cells.map(() => ({ x0: W, y0: H, x1: -1, y1: -1 }));
    for (let i = 0; i < N; i++) { const k = own[i]; if (k < 0) continue; const b = box[k], x = i % W, y = (i / W) | 0; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; }
    const chars = box.map((b, k) => {
      if (b.x1 < 0) return null;
      const P = 2, w = b.x1 - b.x0 + 1 + P * 2, h = b.y1 - b.y0 + 1 + P * 2, c = mk(w, h), g = ctx(c), o = g.createImageData(w, h);
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
        const i = y * W + x; if (own[i] !== k) continue;
        const j = ((y - b.y0 + P) * w + (x - b.x0 + P)) * 4; o.data[j] = d[i * 4]; o.data[j + 1] = d[i * 4 + 1]; o.data[j + 2] = d[i * 4 + 2]; o.data[j + 3] = d[i * 4 + 3];
      }
      g.putImageData(o, 0, 0);
      return { c, x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 };
    }).filter(Boolean);
    return { mode, labels: labels.length, chars };
  }
  // 그림 한 장(한 명) 손질: 배경 지우기(투명한 곳이 없을 때) → 여백 자르기
  function prepSingle(src, opt) {
    opt = Object.assign({ cut: 24, bg: 'auto', tol: 42 }, opt);
    const c = mk(src.width, src.height), g = ctx(c); g.drawImage(src, 0, 0);
    const im = g.getImageData(0, 0, c.width, c.height);
    clean(im.data, opt.cut);
    if (opt.bg === 'on' || (opt.bg === 'auto' && !hasAlpha(im.data))) { removeBg(im.data, c.width, c.height, opt.tol); clean(im.data, opt.cut); }
    g.putImageData(im, 0, 0);
    return trim(c, 2);
  }
  // webp 글자로 (브라우저가 webp 를 못 만들면 png). maxLen 을 넘으면 품질 → 크기를 줄여 다시
  function encode(c, maxLen, q) {
    let cur = c, qq = q || 0.9;
    for (let t = 0; t < 12; t++) {
      const s = cur.toDataURL('image/webp', qq);
      if (!maxLen || s.length <= maxLen) return s;
      if (qq > 0.62 && s.startsWith('data:image/webp')) qq -= 0.1; else cur = fit(cur, Math.round(cur.height * 0.85));
    }
    return cur.toDataURL('image/webp', 0.6);
  }
  // 압축 없는 zip (파일 이름은 UTF-8)
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = f.data, crc = crc32(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + data.length;
    }
    const cl = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/zip' });
  }
  const bytesOf = dataUrl => { const b = atob(dataUrl.split(',')[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  return { load, toCanvas, clean, hasAlpha, removeBg, comps, trim, fit, colors, cutSheet, prepSingle, encode, zip, bytesOf, mk };
})();
