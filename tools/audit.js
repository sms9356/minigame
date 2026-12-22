// 미니게임 설계 기준 점검 도구 — docs/미니게임 설계 기준.md 의 규칙을 30종 모두에 같은 방법으로 잰다.
//   node tools/audit.js            표로 보기
//   node tools/audit.js --json     숫자만 (다른 도구에서 쓰기)
// 봇 두 가지로 돌린다 (그리기 없이 update 만, 60fps 고정 스텝):
//   가만히  : 아무것도 안 누름 → 처음 누르기 전에 몇 초 버티는지 (규칙 G1)
//   막 누름 : 0.3~1.2초마다 아무 때나 누르고 떼기 (터치 게임은 아무 칸이나) → 대충 해도 판이 얼마나 가는지 (규칙 L1 · L2)
'use strict';
const { loadGames } = require('./load-games');
const { GAMES, mulberry32, KIND_INFO, END_INFO } = loadGames();

const SEEDS = 12, MAX_S = 180;            // 제한 시간이 없는 게임은 3분에서 끊는다
const inp0 = () => ({ down: false, pressed: false, released: false, taps: [], keys: [] });

function run(m, seed, bot) {
  const g = m.make({ rng: mulberry32(seed), ci: 0 });
  const R = mulberry32(seed * 7 + 3), capF = (m.cap || MAX_S) * 60;
  let f = 0, down = false, next = 20 + R() * 40, hold = 0, firstPress = -1;
  while (f < capF && !g.dead && !g.fin) {
    const inp = inp0();
    if (bot === 'mash') {
      if (!down && f >= next) { down = true; inp.pressed = true; hold = 4 + R() * 26; if (firstPress < 0) firstPress = f; inp.taps.push({ x: [420, 640, 860][(R() * 3) | 0], y: [300, 455, 610][(R() * 3) | 0] }); inp.keys.push((R() * 9) | 0); }
      else if (down && --hold <= 0) { down = false; inp.released = true; next = f + 18 + R() * 54; }
      inp.down = down;
    }
    g.update(inp); f++;
  }
  return { s: f / 60, score: g.score | 0, why: g.dead ? 'dead' : g.fin ? 'fin' : 'time' };
}
const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

const rows = GAMES.map(m => {
  const idle = [], mash = [];
  for (let s = 1; s <= SEEDS; s++) { idle.push(run(m, s, 'idle')); mash.push(run(m, s, 'mash')); }
  const k = { kind: m.kind, end: m.end };
  const r = {
    id: m.id, name: m.name, kind: k.kind || '?', end: k.end || '?', cap: m.cap || 0, stars: m.stars,
    idleS: +med(idle.map(x => x.s)).toFixed(1), idleWhy: idle[0].why,
    mashS: +med(mash.map(x => x.s)).toFixed(1), mashScore: med(mash.map(x => x.score)), mashWhy: med(mash.map(x => x.why === 'dead' ? 0 : 1)) ? 'live' : 'dead',
    mashStar: m.stars.filter(v => med(mash.map(x => x.score)) >= v).length,
    howLen: m.how.length,
  };
  // 규칙 검사 (설계 기준 문서의 번호)
  const v = [];
  if (!k.kind || !k.end) v.push('K1 갈래 · 끝나는 방식 없음 (public/js/kinds.js)');
  if (r.idleS < 3 && !m.tapStart) v.push('G1 안 눌러도 ' + r.idleS + '초 만에 끝남 → 누르면 시작(tapStart) 필요');
  if (m.tapStart && r.end !== 'life') v.push('G2 누르면 시작은 한 번 실수하면 끝나는 게임만');
  if (!(m.cap >= 20 && m.cap <= 60)) v.push('L1 제한 시간 ' + m.cap + '초 (20~60초)');
  if (r.mashStar >= 2) v.push('S1 막 눌러도 ★' + r.mashStar);
  if (!(m.stars[0] < m.stars[1] && m.stars[1] < m.stars[2])) v.push('S2 별 기준 순서');
  if (m.how.length > 90) v.push('H1 설명 ' + m.how.length + '자 (90자 안)');
  r.tap = !!m.tapStart; r.issues = v;
  return r;
});

if (process.argv.includes('--json')) { console.log(JSON.stringify(rows, null, 1)); process.exit(0); }
if (process.argv.includes('--md')) {   // 설계 기준 문서의 "지금 게임 표"
  console.log('| 게임 | 갈래 | 끝나는 방식 | 누르면 시작 | 도우미 | 멀티 제한 | 별 기준 | 가만히 | 막 누름 |');
  console.log('|---|---|---|:-:|:-:|--:|---|--:|--:|');
  for (const k of Object.keys(KIND_INFO)) for (const r of rows.filter(r => r.kind === k)) {
    const m = GAMES.find(g => g.id === r.id);
    console.log('| ' + m.icon + ' ' + r.name + ' | ' + KIND_INFO[k].icon + ' ' + KIND_INFO[k].name + ' | ' + m.endTxt + ' | ' + (m.tapStart ? '✓' : '') + ' | ' + (m.assist ? '✓' : '') + ' | ' + r.cap + '초 | ' + m.stars.join(' · ') + m.unit + ' | ' + r.idleS + '초 | ★' + r.mashStar + ' |');
  }
  process.exit(0);
}
const pad = (s, n) => { s = String(s); let w = 0; for (const c of s) w += c.charCodeAt(0) > 0x2e80 ? 2 : 1; return s + ' '.repeat(Math.max(0, n - w)); };
console.log(pad('게임', 16) + pad('갈래', 10) + pad('끝', 6) + pad('제한', 6) + pad('가만히', 16) + pad('막 누름', 22) + '걸린 규칙');
for (const r of rows) console.log(pad(r.name, 16) + pad(KIND_INFO[r.kind] ? KIND_INFO[r.kind].name : '?', 10) + pad(r.end, 6) + pad(r.cap + '초', 6) + pad(r.idleS + '초 ' + r.idleWhy + (r.tap ? ' 탭' : ''), 16) +
  pad(r.mashS + '초 ' + r.mashScore + '점 ★' + r.mashStar, 22) + (r.issues.join(' · ') || '✓'));
const bad = rows.filter(r => r.issues.length);
console.log('\n규칙에 걸린 게임 ' + bad.length + ' / ' + rows.length);
