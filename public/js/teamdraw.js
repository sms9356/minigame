'use strict';
// ───────── 팀 대 팀 게임 · 1:1 대표전 응원석: 화면 ─────────
// 승부는 서버(teamplay.js)가 정한다. 여기서는 내 누름을 보내고, 서버가 알려 준 모습을 그린다.
// 미니게임과 같은 모양(make → update · draw)이라 Play 가 그대로 돌린다.
// TPX: app.js 가 라운드를 시작할 때 채운다. teams [[{id, ci, name}]] · me 내 id · nm 팀 이름 · send · sts 점수표 · reps · item
let TPX = { teams: [[], []], me: 0, nm: ['', ''], send() { }, sts: {}, reps: null, item: false };
const TCOL = ['#4C8DFF', '#F06595'];   // B 크루는 분홍, 백팀은 은빛 (app.js 가 라운드마다 바꾼다)
const tpFind = id => { for (const k of [0, 1]) { const i = TPX.teams[k].findIndex(p => p.id === id); if (i >= 0) return { k, i, p: TPX.teams[k][i] }; } return null; };
// 이름표는 우리 팀 · 나를 알아보기 쉽게: 나는 노란 화살표
function tpName(g, x, y, p, k) { if (p.id === TPX.me) txt(g, '▼', x, y - 4 + Math.sin(performance.now() / 160) * 3, 24, '#FFD93B', 'center', OL, 5); else nameTag(g, x, y, p.name, TCOL[k]); }
// 화면 위 가운데: 두 팀 이름
function tpHead(g, l, r) {
  for (const k of [0, 1]) {
    const x = k ? 860 : 420; g.fillStyle = TCOL[k]; g.strokeStyle = OL; g.lineWidth = 4; rr(g, x - 125, 18, 250, 42, 18); g.fill(); g.stroke();
    txt(g, TPX.nm[k], x, 40, TPX.nm[k].length > 9 ? 19 : 24, '#fff', 'center', OL, 5);
    const v = k ? r : l; if (v) txt(g, v, x, 80, 24, '#fff', 'center', OL, 6);
  }
  txt(g, 'VS', 640, 40, 30, '#FFD93B', 'center', OL, 8);
}
const TEAMG = {
  tug: {
    id: 'tug', name: '줄다리기', icon: '🪢', color: '#FFB06B', unit: '점', cap: TeamPlay.LIST.tug.cap,
    how: '북소리에 맞춰 다 같이 영차! 박자가 잘 맞을수록 세게 당겨요.', ctl: '누르기 = 박자에 맞춰 당기기',
    make() {
      const B = TeamPlay.BEATS; let t = 0, nb = 0, last = -1, pos = 0, tgt = 0, pl = [0, 0], big = [0, 0], msg = '', msgT = 0, msgC = '#fff', sum = 0, cnt = 0; const pop = {};
      return {
        dead: false, fin: false, get score() { return cnt ? Math.round(sum / cnt) : 0; },
        update(inp) {
          t++; const s = t / 60;
          while (nb < B.length && s >= B[nb]) { nb++; S.step(); cnt++; }
          if (inp.pressed) {
            let n = -1, d = 9; for (let i = Math.max(0, nb - 1); i < Math.min(B.length, nb + 2); i++) if (Math.abs(B[i] - s) < Math.abs(d)) { d = s - B[i]; n = i; }
            if (n > last && Math.abs(d) < 0.34) {   // 한 박자에 한 번만: 마구 누르면 처음 누른 것만 센다
              last = n; const q = TeamPlay.judge(d); sum += q; TPX.send({ t: 'tp', n, q });
              msg = q >= 100 ? '영차!!' : q >= 80 ? '좋아!' : d < 0 ? '조금 빨라요' : '조금 늦어요'; msgC = q >= 100 ? '#FFD93B' : q >= 80 ? '#8BE04E' : '#FFC9C9'; msgT = 32; if (q >= 100) S.good(); else if (q >= 80) S.pop(); else S.bad();
            }
          }
          pos += (tgt - pos) * 0.12; pl = pl.map(v => v * 0.9); big = big.map(v => Math.max(0, v - 1)); if (msgT) msgT--;
          for (const id in pop) if (--pop[id].t <= 0) delete pop[id];
        },
        on(m) {
          if (t / 60 < B[m.n] - 0.05) t = Math.round(B[m.n] * 60);   // 화면이 밀렸으면 서버 박자를 따라잡는다
          tgt = m.p; pl = m.f.map(v => Math.min(1.3, v / 100)); for (const [id, q] of m.q) pop[id] = { q, t: 34 };
          m.c.forEach((c, k) => { if (c) { big[k] = 40; if (tpFind(TPX.me) && tpFind(TPX.me).k === k) S.coin(); } });
          if (m.w != null) this.fin = true;
        },
        draw(g) {
          sky(g, '#8ED8FF', '#EAF9FF'); clouds(g, t * 0.3, 60); hills(g, 0, 420, '#BFECAC', 40, 280);
          g.fillStyle = '#B9A7FF'; g.fillRect(0, 300, W, 92); g.fillStyle = OL; g.fillRect(0, 297, W, 4);
          for (let i = 0; i < 40; i++) crowd(g, 16 + i * 33, 330 + (i % 2) * 34 + Math.sin(t * 0.18 + i) * 4, i, 15);
          ground(g, 392, '#E9C48E', '#7ACC5A');
          const off = pos * 1.5, Y = 560, Z = Math.max(...TPX.teams.map(l => l.length)) <= 3 ? 1.35 : 1;
          g.strokeStyle = '#fff'; g.lineWidth = 6; g.setLineDash([14, 10]); for (const x of [490, 640, 790]) { g.globalAlpha = x === 640 ? 1 : 0.7; g.beginPath(); g.moveTo(x, 500); g.lineTo(x, 575); g.stroke(); } g.globalAlpha = 1; g.setLineDash([]);
          const n = TPX.teams.map(l => l.length), xOf = (k, i) => 640 + off + (k ? 1 : -1) * (120 + i * 66 * Z), xl = xOf(0, Math.max(0, n[0] - 1)) - 44, xr = xOf(1, Math.max(0, n[1] - 1)) + 44, RY = Y - 25 * Z;
          const rope = () => { g.lineCap = 'round'; g.beginPath(); g.moveTo(xl, RY + 8); g.quadraticCurveTo(640 + off, RY - 3, xr, RY + 8); };
          TPX.teams.forEach((l, k) => l.forEach((p, i) => { const d = k ? 1 : -1, x = xOf(k, i) + d * pl[k] * 9; drawChar(g, x, Y, p.ci, { s: 0.98 * Z, flip: !!k, rot: d * (0.13 + pl[k] * 0.2), face: big[k] ? 'h' : 'n' }); }));
          rope(); g.strokeStyle = OL; g.lineWidth = 15; g.stroke(); rope(); g.strokeStyle = '#D9A066'; g.lineWidth = 9; g.stroke();
          g.fillStyle = '#FF5C5C'; g.strokeStyle = OL; g.lineWidth = 3; rr(g, 640 + off - 9, RY - 14, 18, 46, 5); g.fill(); g.stroke();
          TPX.teams.forEach((l, k) => l.forEach((p, i) => { const x = xOf(k, i); tpName(g, x, Y - 92 * Z - (i % 2) * 22, p, k); const q = pop[p.id]; if (q && q.q >= 80) txt(g, q.q >= 100 ? '💪' : '👍', x, Y - 30 - 92 * Z - (34 - q.t), 26, '#fff', 'center'); }));
          for (const k of [0, 1]) if (big[k]) txt(g, '영차!!', k ? 960 : 320, 250 - big[k] * 0.4, 60, '#FFD93B', 'center', OL, 14);
          tpHead(g, Math.round(Math.max(0, -pos)) + '%', Math.round(Math.max(0, pos)) + '%');
          // 박자 줄: 북이 왼쪽 동그라미에 겹칠 때 누른다
          const cx = 470, cy = 652, s = t / 60; g.fillStyle = 'rgba(59,42,74,.86)'; rr(g, 380, 612, 520, 80, 34); g.fill();
          g.save(); rr(g, 384, 614, 512, 76, 32); g.clip();
          for (let i = Math.max(0, nb - 1); i < B.length; i++) { const x = cx + (B[i] - s) * 300; if (x > 940) break; if (i <= last || x < 390) continue; g.fillStyle = '#FF8A65'; g.strokeStyle = OL; g.lineWidth = 4; ell(g, x, cy, 24, 24); g.fill(); g.stroke(); g.fillStyle = '#FFE8CC'; ell(g, x, cy, 14, 14); g.fill(); }
          g.restore();
          const near = nb < B.length ? Math.abs(B[nb] - s) : 9; g.strokeStyle = near < 0.1 ? '#FFD93B' : '#fff'; g.lineWidth = 6; ell(g, cx, cy, 31, 31); g.stroke();
          if (msgT) txt(g, msg, cx + 0, 588 - (32 - msgT) * 0.3, 34, msgC, 'center', OL, 8);
        },
        ghost() { return [0, 0]; }, dbg() { return { t, nb, last, pos, B }; },
      };
    },
  },
  relay: {
    id: 'relay', name: '이어달리기', icon: '🏃', color: '#8BE04E', unit: 'km/h', cap: TeamPlay.LIST.relay.cap,
    how: '내 차례에는 마구 눌러 달려요! 바통은 앞 친구가 딱 왔을 때 눌러서 받아요.', ctl: '달릴 때 = 연타 / 바통 = 딱 맞춰 한 번',
    make() {
      const LEG = TeamPlay.LEG, N = TeamPlay.legs(Math.max(1, ...TPX.teams.map(l => l.length))), L = N * LEG, my = (tpFind(TPX.me) || { k: 0 }).k; let t = 0, sent = -1, msg = '', msgT = 0, was = 0, hop = 0;
      const s = { p: [0, 0], v: [0, 0], r: TPX.teams.map(l => (l[0] || {}).id || 0), nx: TPX.teams.map(l => (l[1 % Math.max(1, l.length)] || {}).id || 0) }, vp = [0, 0], fx = [0, 0];
      return {
        dead: false, fin: false, score: 0,
        update(inp) {
          t++; for (const k of [0, 1]) { vp[k] = Math.min(L, vp[k] + s.v[k] / 60); vp[k] += (s.p[k] - vp[k]) * 0.07; if (fx[k]) fx[k]--; }
          if (msgT) msgT--; if (hop) hop--;
          const run = s.r[my] === TPX.me, leg = Math.floor(s.p[my] / LEG), d = (leg + 1) * LEG - vp[my], nx = s.nx[my] === TPX.me && !run;
          if (run && was !== TPX.me) { msg = '내 차례! 마구 눌러요!'; msgT = 60; S.go(); } was = s.r[my];
          if (run) this.score = Math.round(s.v[my] * 3.6);
          if (!inp.pressed) return;
          if (run) { TPX.send({ t: 'tp' }); s.v[my] = Math.min(13.6, s.v[my] + 0.6); if (t % 2) S.step(); }
          else if ((nx || (s.nx[my] === TPX.me)) && d < TeamPlay.ZONE && sent !== leg) { sent = leg; const q = TeamPlay.baton(Math.max(0, d)); TPX.send({ t: 'tp', b: q }); msg = q >= 100 ? '완벽한 바통!!' : q >= 70 ? '좋은 바통!' : '조금 빨랐어요'; msgT = 50; if (q >= 70) S.perfect(); else S.bad(); }
          else if (!hop) { hop = 24; S.pop(); }
        },
        on(m) { s.p = m.p; s.v = m.v; s.r = m.r; s.nx = m.nx; for (const [k, q] of m.b || []) if (q >= 70) fx[k] = 50; if (m.w != null) this.fin = true; },
        draw(g) {
          const cam = clamp(vp[my], 12, L - 6), PX = 24, X = p => 470 + (p - cam) * PX;
          sky(g, '#8ED8FF', '#EAF9FF'); clouds(g, cam * 4, 90);
          g.fillStyle = '#B9A7FF'; g.fillRect(0, 210, W, 110); g.fillStyle = OL; g.fillRect(0, 207, W, 4);
          const so = cam * 9; for (let i = 0; i < 44; i++) { const x = ((i * 34 - so) % (44 * 34) + 44 * 34) % (44 * 34) - 40; crowd(g, x, 244 + (i % 2) * 38 - Math.abs(Math.sin(t * 0.14 + i)) * 7, i, 17); }
          g.fillStyle = '#7ACC5A'; g.fillRect(0, 320, W, 400);
          for (const k of [0, 1]) {
            const Y = k ? 625 : 455; g.fillStyle = k === my ? '#E8835A' : '#D9774F'; g.fillRect(0, Y - 78, W, 104); g.fillStyle = '#fff'; g.fillRect(0, Y - 80, W, 5); g.fillRect(0, Y + 24, W, 5);
            for (let i = 0; i <= N; i++) { const x = X(i * LEG); if (x < -40 || x > W + 40) continue; if (i === N) { for (let a = 0; a < 8; a++) for (let b = 0; b < 2; b++) { g.fillStyle = (a + b) % 2 ? '#fff' : OL; g.fillRect(x + b * 13, Y - 76 + a * 12.6, 13, 12.6); } } else { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x - 3, Y - 76, 6, 100); txt(g, i ? i * LEG + 'm' : '출발', x + 30, Y + 12, 17, '#fff', 'left', OL, 4); } }
            const leg = Math.min(N - 1, Math.floor(s.p[k] / LEG)), nx = tpFind(s.nx[k]), r = tpFind(s.r[k]);
            if (nx && leg + 1 < N && nx.p.id !== s.r[k]) {
              const x = X((leg + 1) * LEG) + 34; drawChar(g, x, Y - (nx.p.id === TPX.me && hop ? Math.sin(hop / 24 * Math.PI) * 26 : 0), nx.p.ci, { s: 0.98, face: 'h' }); tpName(g, x, Y - 96, nx.p, k);
              const d = (leg + 1) * LEG - vp[k]; if (nx.p.id === TPX.me && d < TeamPlay.ZONE && sent !== leg) { g.strokeStyle = d < 3.6 ? '#FFD93B' : '#fff'; g.lineWidth = 6; ell(g, x, Y - 40, 44 + d * 6, 44 + d * 6); g.stroke(); g.globalAlpha = 0.5; ell(g, x, Y - 40, 44, 44); g.stroke(); g.globalAlpha = 1; }
            }
            if (r) {
              const x = X(vp[k]), sp = s.v[k]; if (sp > 7) for (let i = 0; i < 3; i++) { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 52 - i * 12, Y - 20 - i * 22); g.lineTo(x - 80 - i * 12 - sp * 3, Y - 20 - i * 22); g.stroke(); }
              drawChar(g, x, Y, r.p.ci, { s: 1.08, run: t * (0.12 + sp * 0.045), rot: Math.min(0.2, sp * 0.014), face: sp > 8 ? 'h' : 'n' });
              g.save(); g.translate(x + 36, Y - 42); g.rotate(-0.5); g.fillStyle = TCOL[k]; g.strokeStyle = OL; g.lineWidth = 3; rr(g, -5, -17, 10, 34, 4); g.fill(); g.stroke(); g.restore();
              tpName(g, x, Y - 104, r.p, k); if (fx[k]) txt(g, '바통 터치!', x, Y - 132, 26, '#FFD93B', 'center', OL, 7);
              if (x > W + 30 || x < -30) txt(g, (x < 0 ? '◀ ' : '') + Math.abs(Math.round(vp[k] - vp[my])) + 'm ' + (x < 0 ? '뒤' : '앞 ▶'), x < 0 ? 90 : W - 90, Y - 30, 26, '#fff', 'center', OL, 7);
            }
          }
          tpHead(g); for (const k of [0, 1]) {   // 전체 길이에서 두 팀의 자리
            const y = 82 + k * 30; g.fillStyle = 'rgba(59,42,74,.8)'; rr(g, 330, y - 7, 620, 14, 7); g.fill(); g.fillStyle = TCOL[k]; rr(g, 330, y - 7, Math.max(14, 620 * vp[k] / L), 14, 7); g.fill();
            for (let i = 1; i < N; i++) { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(330 + 620 * i / N - 1, y - 7, 2, 14); } const r = tpFind(s.r[k]); if (r) drawChar(g, 330 + 620 * vp[k] / L, y + 13, r.p.ci, { s: 0.4 });
          }
          const mine = s.r[my] === TPX.me, wait = s.nx[my] === TPX.me; txt(g, msgT ? msg : mine ? '연타! 연타!' : wait ? '곧 내 차례! 앞 친구가 오면 눌러요' : '우리 팀을 응원해요!', 640, 176, msgT ? 46 : 32, mine || msgT ? '#FFD93B' : '#fff', 'center', OL, 10);
        },
        ghost() { return [0, 0]; }, dbg() { return { t, s, vp, my, LEG, sent }; },
      };
    },
  },
  bak: {
    id: 'bak', name: '박 터트리기', icon: '🎊', color: '#FF9BB5', unit: '점', cap: TeamPlay.LIST.bak.cap,
    how: '흔들리는 우리 팀 박에 콩주머니를 던져요! 먼저 터트리는 팀이 이겨요.', ctl: '누르기 = 콩주머니 던지기 (한가운데 2점)',
    make() {
      const CX = [320, 960], GY = 215, FLY = 26, me = tpFind(TPX.me), my = me ? me.k : 0; let t = 0, ph = [0.4, 0.4], d = [0, 0], cool = 0, score = 0, msg = '', msgT = 0, msgC = '#fff', shake = [0, 0], dizzy = 0; const bags = [];
      const gx = (k, f) => { const w = TAU / 144 * (1 + d[k] / 100 * 0.3); return CX[k] + 150 * Math.asin(0.97 * Math.sin(ph[k] + w * (f || 0))) / 1.326; };
      const xOf = (k, i) => { const n = TPX.teams[k].length; return CX[k] + (i - (n - 1) / 2) * (n > 1 ? Math.min(62, 250 / (n - 1)) : 0); };
      return {
        dead: false, fin: false, get score() { return score; },
        update(inp) {
          t++; for (const k of [0, 1]) { ph[k] += TAU / 144 * (1 + d[k] / 100 * 0.3); shake[k] *= 0.85; } if (cool) cool--; if (msgT) msgT--; if (dizzy) dizzy--;
          if (inp.pressed && !cool && me) { cool = 24; bags.push({ k: my, x: xOf(my, me.i), t: 0, mine: true }); S.jump(); }
          for (let i = bags.length - 1; i >= 0; i--) {
            const b = bags[i]; b.t++;
            if (b.t === FLY) {
              if (b.mine) { const e = Math.abs(gx(b.k) - b.x); b.q = e < 20 ? 2 : e < 48 ? 1 : 0; score += b.q; TPX.send({ t: 'tp', q: b.q }); msg = b.q === 2 ? '정통! +2' : b.q ? '맞았다! +1' : '빗나감…'; msgC = b.q === 2 ? '#FFD93B' : b.q ? '#fff' : '#FFC9C9'; msgT = 34; if (b.q === 2) S.perfect(); else if (b.q) S.good(); else { S.bad(); cool = 46; dizzy = 46; } }
              if (b.q) { shake[b.k] = 10; FX.burst(gx(b.k), GY + 50, '#FFD93B', b.mine ? 10 : 4, 5); bags.splice(i, 1); }
            } else if (b.t > FLY * 2 + 8) bags.splice(i, 1);
          }
        },
        on(m) {
          d = m.d; for (const [id, q] of m.e) { const f = tpFind(id); if (f && id !== TPX.me && bags.length < 40) bags.push({ k: f.k, x: xOf(f.k, f.i), t: 8, q }); }
          if (m.w != null) { this.fin = true; for (const k of [0, 1]) if (d[k] >= 100) for (let i = 0; i < 4; i++) FX.burst(gx(k) - 60 + i * 40, GY, ['#FFD93B', '#FF7FA8', '#6EC6FF', '#8BE04E'][i], 18, 9); }
        },
        draw(g) {
          sky(g, '#A5E1FF', '#F1FBFF'); clouds(g, t * 0.25, 120); hills(g, 0, 520, '#BFECAC', 40, 280);
          for (let i = 0; i < 38; i++) crowd(g, 18 + i * 34, 520 + (i % 2) * 26 + Math.sin(t * 0.16 + i) * 4, i, 14);
          ground(g, 572, '#E9C48E', '#7ACC5A'); g.fillStyle = 'rgba(59,42,74,.25)'; g.fillRect(638, 100, 4, 620);
          for (const k of [0, 1]) {
            const x = gx(k) + (Math.random() - 0.5) * shake[k], y = GY, open = d[k] >= 100; g.strokeStyle = OL; g.lineCap = 'round'; g.lineWidth = 12; g.beginPath(); g.moveTo(CX[k] - 235, 660); g.lineTo(CX[k] - 235, 112); g.lineTo(CX[k] + 235, 112); g.lineTo(CX[k] + 235, 660); g.stroke(); g.strokeStyle = '#C98B5E'; g.lineWidth = 6; g.stroke();
            g.strokeStyle = OL; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 114); g.lineTo(x, y - 52); g.stroke();
            const half = s => { g.save(); g.translate(x, y - 54); g.rotate(open ? s * 0.75 : 0); g.beginPath(); g.arc(0, 56, 62, Math.PI / 2, Math.PI * 1.5, s < 0); g.closePath(); g.fillStyle = TCOL[k]; g.fill(); g.lineWidth = 5; g.strokeStyle = OL; g.stroke(); g.fillStyle = 'rgba(255,255,255,.35)'; ell(g, s * 28, 32, 10, 18, s * 0.5); g.fill(); g.restore(); };
            half(-1); half(1);   // 두 쪽: 다 맞으면 양쪽으로 벌어진다
            if (open) { g.fillStyle = '#fff'; g.strokeStyle = OL; g.lineWidth = 4; rr(g, x - 34, y - 40, 68, 150, 8); g.fill(); g.stroke(); txt(g, '만', x, y - 4, 38, '#E64980', 'center'); txt(g, '세!', x, y + 52, 38, '#E64980', 'center'); }
            else { g.strokeStyle = OL; g.lineWidth = 4; const n = Math.floor(d[k] / 16), r = mulberry32(7 + k); for (let i = 0; i < n; i++) { const a = r() * TAU, q = 8 + r() * 14; let px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; g.beginPath(); g.moveTo(px, py); for (let j = 0; j < 3; j++) { px += Math.cos(a) * 11 + (r() - 0.5) * 14; py += Math.sin(a) * 11 + (r() - 0.5) * 14; g.lineTo(px, py); } g.stroke(); } }
            TPX.teams[k].forEach((p, i) => { const px = xOf(k, i), mine = p.id === TPX.me, up = mine && cool > 14 && !dizzy ? 14 : 0; drawChar(g, px, 662 - up, p.ci, { s: 0.88, flip: k === 1, face: mine && dizzy ? 'd' : 'n' }); tpName(g, px, 662 - 88 - (i % 2) * 20 - up, p, k); });
          }
          for (const b of bags) { const f = b.t / FLY, y = f <= 1 ? 590 - (590 - GY - 40) * (1 - (1 - f) ** 1.6) : GY + 40 + (f - 1) ** 2 * 420, x = b.x; g.fillStyle = b.mine ? '#FFD93B' : '#FF8A65'; g.strokeStyle = OL; g.lineWidth = 3; g.save(); g.translate(x, y); g.rotate(b.t * 0.25); rr(g, -12, -10, 24, 20, 7); g.fill(); g.stroke(); g.restore(); }
          if (me) { const x = xOf(my, me.i); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; g.setLineDash([6, 12]); g.beginPath(); g.moveTo(x, 545); g.lineTo(x, GY + 70); g.stroke(); g.setLineDash([]); }   // 내가 던지는 길
          tpHead(g); for (const k of [0, 1]) { g.fillStyle = 'rgba(59,42,74,.8)'; rr(g, CX[k] - 110, 350, 220, 22, 11); g.fill(); g.fillStyle = '#FFD93B'; if (d[k] > 0) { rr(g, CX[k] - 107, 353, Math.max(16, 214 * d[k] / 100), 16, 8); g.fill(); } txt(g, Math.floor(d[k]) + '%', CX[k], 362, 17, '#fff', 'center', OL, 5); }
          if (msgT && me) txt(g, msg, CX[my], 420 - (34 - msgT) * 0.6, 40, msgC, 'center', OL, 9);
        },
        ghost() { return [0, 0]; }, dbg() { return { t, d, cool, gx: gx(my, FLY), x: me ? xOf(my, me.i) : 0 }; },
      };
    },
  },
};
// ── 1:1 대표전 응원석: 두 대표의 점수를 크게 보여 주고, 누르면 응원한다 ──
// 관전석: 각자 하기 판에서 모두의 점수를 막대로 (순위가 바뀌면 줄이 오르내린다)
const SPECB = {
  make() {
    let t = 0; const ys = {}, vs = {}, tm = !!TPX.nm[0];
    return {
      dead: false, fin: false, score: 0, update() { t++; },
      draw(g) {
        g.fillStyle = '#4A3A78'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(i * 170 - 60, 0); g.lineTo(i * 170 + 20, 0); g.lineTo(i * 170 - 120, H); g.lineTo(i * 170 - 200, H); g.closePath(); g.fill(); }
        const l = [0, 1].flatMap(k => TPX.teams[k].map(p => ({ p, k, s: TPX.sts[p.id] }))).filter(q => q.s).sort((a, b) => b.s.s - a.s.s), top = Math.max(1, ...l.map(q => q.s.s)), rh = Math.min(74, 560 / Math.max(1, l.length)), y0 = 106;
        if (!l.length) txt(g, '곧 시작해요!', 640, 360, 50, '#fff', 'center', OL, 12);
        if (tm) { const sum = [0, 1].map(k => l.filter(q => q.k === k).reduce((a, q) => a + q.s.s, 0)); tpHead(g, sum[0] + '점', sum[1] + '점'); }
        l.forEach((q, i) => {
          const id = q.p.id, y = ys[id] = ys[id] === undefined ? i * rh : ys[id] + (i * rh - ys[id]) * 0.14, v = vs[id] = vs[id] === undefined ? 0 : vs[id] + (q.s.s - vs[id]) * 0.2, cy = y0 + y + rh / 2, first = q.s.s === l[0].s.s && q.s.s > 0;
          g.fillStyle = 'rgba(43,28,64,.55)'; rr(g, 150, cy - rh / 2 + 3, 980, rh - 6, 16); g.fill();
          g.fillStyle = tm ? TCOL[q.k] : charOf(q.p.ci).col; if (v / top > 0.01) { rr(g, 420, cy - rh * 0.2, 560 * v / top, rh * 0.4, rh * 0.2); g.fill(); }
          txt(g, (1 + l.filter(o => o.s.s > q.s.s).length) + '', 180, cy, Math.min(34, rh * 0.6), first ? '#FFD93B' : '#fff', 'center', OL, 6);
          drawChar(g, 236, cy + rh * 0.42 - (q.s.d ? 0 : Math.abs(Math.sin(t * 0.12 + i)) * rh * 0.08), q.p.ci, { s: rh / 100, face: q.s.d ? 'd' : first ? 'h' : 'n' });
          txt(g, q.p.name, 280, cy, Math.min(26, rh * 0.5), '#fff', 'left', OL, 5); txt(g, String(q.s.s), 1108, cy, Math.min(40, rh * 0.7), first ? '#FFD93B' : '#fff', 'right', OL, 7); if (q.s.d) txt(g, '끝', 994, cy, Math.min(24, rh * 0.45), '#FF8A8A', 'left', OL, 5);
        });
      },
      ghost() { return [0, 0]; }, dbg() { return { t }; },
    };
  },
};
const WATCH = {
  make() {
    let t = 0, sent = 0, hop = 0, c = [0, 0], jump = [0, 0], old = [0, 0], boost = [0, 0]; const me = tpFind(TPX.me), my = me ? me.k : 0, fl = [];
    const R = () => TPX.reps.map(r => { const s = TPX.sts[r.id]; return { r, s: s ? s.s : 0, dead: !!(s && s.d) }; });
    return {
      dead: false, fin: false, get score() { return R()[my].s; },
      update(inp) {
        t++; if (hop) hop--; if (me && inp.pressed) { hop = 16; S.pop(); fl.push({ x: (my ? 920 : 360) + (Math.random() - 0.5) * 240, t: 0, s: ['📣', '💖', '⭐', '🔥'][fl.length % 4] }); if (fl.length > 24) fl.shift(); if (t - sent >= 8) { sent = t; TPX.send({ t: 'cheer' }); } }
        for (const f of fl) f.t++; while (fl.length && fl[0].t > 60) fl.shift();
        R().forEach((q, k) => { if (q.s > old[k]) jump[k] = 18; old[k] = q.s; if (jump[k]) jump[k]--; if (boost[k]) boost[k]--; });
      },
      on(m) { if (m.t === 'ch') { c = m.c; if (m.b != null) { boost[m.b] = 90; S.coin(); FX.burst(m.b ? 920 : 360, 360, '#FFD93B', 20, 8); } } },
      draw(g) {
        g.fillStyle = '#4A3A78'; g.fillRect(0, 0, W, H);
        for (const k of [0, 1]) { const x = k ? 920 : 360; g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(x - 30, 0); g.lineTo(x + 30, 0); g.lineTo(x + 210, 520); g.lineTo(x - 210, 520); g.closePath(); g.fill(); }
        g.fillStyle = '#7A5BC0'; g.strokeStyle = OL; g.lineWidth = 5; g.fillRect(0, 500, W, 220); g.beginPath(); g.moveTo(0, 500); g.lineTo(W, 500); g.stroke();
        const q = R(), lead = q[0].s === q[1].s ? -1 : q[0].s > q[1].s ? 0 : 1;
        for (const k of [0, 1]) {
          const x = k ? 920 : 360, e = q[k]; g.fillStyle = TCOL[k]; g.lineWidth = 5; ell(g, x, 512, 170, 30); g.fill(); g.stroke();
          drawChar(g, x, 508 - Math.sin(jump[k] / 18 * Math.PI) * 34, e.r.ci, { s: 2.3, flip: !!k, face: e.dead ? 'd' : lead === k ? 'h' : 'n', run: e.dead ? null : t * 0.16 });
          nameTag(g, x, 572, e.r.name, TCOL[k]); txt(g, String(e.s), x, 176, 96, lead === k ? '#FFD93B' : '#fff', 'center', OL, 18); if (lead === k) txt(g, '👑', x, 262, 40, '#fff', 'center'); if (e.dead) txt(g, '끝!', x, 262, 34, '#FF8A8A', 'center', OL, 8);
          g.fillStyle = 'rgba(43,28,64,.9)'; rr(g, x - 150, 600, 300, 26, 13); g.fill(); g.fillStyle = c[k] >= 100 ? '#FFD93B' : TCOL[k]; if (c[k] > 0) { rr(g, x - 147, 603, Math.max(20, 294 * Math.min(1, c[k] / 100)), 20, 10); g.fill(); } txt(g, '📣 응원 ' + Math.min(100, c[k]) + '%', x, 614, 19, '#fff', 'center', OL, 5);
          if (boost[k]) txt(g, TPX.item ? '🎁 아이템 선물!' : '🎉 응원 폭발!', x, 330, 38, '#FFD93B', 'center', OL, 9);
          const ms = TPX.teams[k].filter(p => p.id !== e.r.id); ms.forEach((p, i) => { const px = x + (i - (ms.length - 1) / 2) * 74, mine = p.id === TPX.me; drawChar(g, px, 712 - (mine ? Math.sin(hop / 16 * Math.PI) * 24 : Math.abs(Math.sin(t * 0.11 + i)) * 8), p.ci, { s: 0.72, face: 'h' }); if (mine) txt(g, '▼', px, 640, 20, '#FFD93B', 'center', OL, 5); });
        }
        for (const f of fl) { g.save(); g.globalAlpha = 1 - f.t / 60; g.font = '34px sans-serif'; g.textAlign = 'center'; g.fillText(f.s, f.x + Math.sin(f.t * 0.15) * 12, 600 - f.t * 4.4); g.restore(); }
        tpHead(g); txt(g, 'VS', 640, 380, 72, '#FFD93B', 'center', OL, 16); if (me) txt(g, '눌러서 응원!', 640, 460, 34, '#fff', 'center', OL, 9);
      },
      ghost() { return [0, 0]; }, dbg() { return { t, c }; },
    };
  },
};
