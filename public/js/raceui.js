'use strict';
// ───────── 모험 대결 화면: 두 팀이 같은 협동 맵을 동시에 달린다 ─────────
// 세계 그리기는 app.js 의 협동 화면(drawCoop)을 그대로 쓴다. 여기서는 세트 소개 · 두 팀 진행도 · 퍼즈 · 관전 화면(두 팀 나눠 보기) · 맵 고르기 · 결과를 맡는다.
// d: app.js 가 넘겨 주는 도구 (Net, me, pci, tnm, tch, isCrew, send, show, esc, fmtTime, charCanvas, faceDot, toast, mkCV, openWorld, useCV, drawCoop, coopSnap, setInp, sendInp, mstate)
const RACE_AW = { door: ['🚪', '문 앞의 번개', n => '문에 가장 먼저 ' + n + '번'], key: ['🔑', '열쇠 담당', n => '열쇠를 ' + n + '번 챙겼어요'], oops: ['💥', '아이쿠왕', n => '아이쿠 ' + n + '번'] };
const raceSet = of => of > 1 ? of + '판 ' + ((of + 1) >> 1) + '선승' : '단판 승부';
function makeRace(d) {
  const $ = s => document.querySelector(s), { Net } = d;
  const R = { on: false, set: null, cv: [null, null], spec: false, my: 0, view: 0, eye: 0, goAt: 0, lastC: 0, hold: null, tk: 0, tkAt: 0, pr: new Map(), at: new Map(), ds: [0, 0], rev: [null, null], res: null, resAt: 0, msg: '', msgT: 0, pick: null, pickT: 0, resT: 0, end: null };
  const mem = k => (Net.room ? Net.room.players : []).filter(p => (p.tm | 0) === k).sort((a, b) => a.slot - b.slot);
  const WD = () => Coop.WORLDS[Coop.worldOf(R.set.stage).w];
  const team = k => d.tnm(k) + (d.isCrew(Net.room) ? ' 팀' : '');   // 뒤에 '이'가 붙는 자리
  const inGame = () => d.mstate() === 'race';
  const host = () => !!Net.room && Net.room.host === Net.id;

  // ── 세트 시작 ──
  function onSet(m) {
    const I = d.me(), back = R.on && !R.res && R.set && R.set.n === m.n && R.set.stage === m.stage;
    d.clear(); if (!back) d.closeChat(); clearTimeout(R.resT); clearInterval(R.pickT);   // 결과 화면에서 열어 둔 채팅 칸이 키를 가로채지 않게
    R.set = m; R.on = true; R.spec = !I || !I.playing; R.my = I ? I.tm | 0 : 0; R.eye = 0; R.res = null; R.hold = null; R.msg = '';
    R.goAt = performance.now() + m.cd; R.lastC = 0; R.tk = m.tk; R.tkAt = performance.now(); R.pr = new Map(); R.at = new Map(); R.ds = [0, 0]; R.rev = [null, null];
    if (!R.spec) R.view = 0;
    TCOL[1] = d.isCrew(Net.room) ? '#F06595' : '#A79ABF';
    for (const k of [0, 1]) R.cv[k] = R.spec || k === R.my ? d.openWorld(m.stage, m.nn[k], m.name, m.hint) : null;
    d.useCV(R.cv[R.spec ? 0 : R.my]);
    d.mstate('race'); BGM.play('game'); if (!back) S.go();
    d.show('coop'); d.sendInp(true); syncBar(); syncHold();
  }
  function onSnap(m) {
    if (!R.on) return false; const cv = R.cv[m.k]; if (!cv) return true;
    cv.mute = R.spec && R.view === 0; cv.quiet = R.spec && R.view > 0 && R.view - 1 !== m.k;
    d.useCV(cv); d.coopSnap(m);
    cv.gh = m.o || null; if (!m.o) cv.gv = {};
    if (m.tk > R.tk) { R.tk = m.tk; R.tkAt = performance.now(); }
    d.useCV(R.cv[R.spec ? Math.max(0, R.view - 1) : R.my]);
    return true;
  }
  function onProgress(m) { for (const [id, v, k, st] of m.p) R.pr.set(id, { v, k, st }); const live = new Set(m.p.map(q => q[0])); for (const id of [...R.pr.keys()]) if (!live.has(id)) R.pr.delete(id); R.ds = m.d; if (m.tk >= R.tk) { R.tk = m.tk; R.tkAt = performance.now(); } }
  function onReset(m) { // 한 팀이 자기 팀만 처음부터
    if (!R.on || !R.set) return; R.set.nn[m.k] = m.n;
    if (R.cv[m.k]) { R.cv[m.k] = d.openWorld(R.set.stage, m.n, R.set.name, R.set.hint); d.useCV(R.cv[R.spec ? Math.max(0, R.view - 1) : R.my]); }
    say('🔄 ' + d.tnm(m.k) + ' 처음부터 다시!'); S.go();
  }
  function onRev(m) { R.rev[m.k] = m; syncBar(); }
  function onHold(m) {
    if (m.on) { R.hold = m; S.tick(); } else { R.hold = null; R.goAt = performance.now() + m.cd; R.lastC = 0; R.tkAt = performance.now() + m.cd; }
    syncHold();
  }
  const say = s => { R.msg = s; R.msgT = performance.now(); };

  // ── 결과 · 맵 고르기 · 최종 ──
  function onRes(m) {
    R.res = m; R.resAt = performance.now(); R.hold = null; syncHold(); clearTimeout(R.resT);
    const mine = !R.spec && m.win === R.my, first = d.mstate() !== 'race';
    if (m.win < 0) S.pop(); else if (mine || R.spec) S.fanfare(); else S.win();
    if (R.on && m.win >= 0) for (let i = 0; i < 4; i++) FX.burst(260 + i * 250, 220, [TCOL[m.win], '#FFD93B'][i & 1], 16, 9);
    d.setInp(0, 0, 0); d.mstate('raceres'); syncBar();
    R.resT = setTimeout(() => { if (d.mstate() === 'raceres') { drawRes(m); d.show('rres'); } }, first ? 0 : 1800);
  }
  const pips = (n, need, k) => '<span class="pips t' + k + '">' + Array.from({ length: need }, (_, i) => '<i class="' + (i < n ? 'on' : '') + '"></i>').join('') + '</span>';
  function scoreRow(w, need) { return '<div class="sbig"><div class="s0"><b>' + d.esc(d.tnm(0)) + '</b>' + pips(w[0], need, 0) + '</div><div class="sn">' + w[0] + ' : ' + w[1] + '</div><div class="s1"><b>' + d.esc(d.tnm(1)) + '</b>' + pips(w[1], need, 1) + '</div></div>'; }
  function stageNm(s) { const w = Coop.WORLDS[Coop.worldOf(s).w]; return w.icon + ' ' + (nameOf[s] || (nameOf[s] = Coop.build(s, 2).name)); }
  const nameOf = {};
  function drawRes(m) {
    $('#rr-title').textContent = 'SET ' + m.n + ' · ' + (m.win < 0 ? '🤝 비겼어요!' : d.tnm(m.win) + ' 승리!');
    $('#rr-why').textContent = stageNm(m.stage) + ' · ' + (m.win < 0 ? (m.last ? '이번 세트는 승부가 나지 않았어요' : '승부가 나지 않아서 다른 맵으로 한 번 더 해요') : m.why === 'clear' ? '모두 문에 도착! ' + d.fmtTime(m.ms) : m.pr[0] !== m.pr[1] ? '시간 끝! 더 멀리 간 팀이 이겼어요' : '시간 끝! 아이쿠가 적은 팀이 이겼어요');
    $('#rr-score').innerHTML = scoreRow(m.w, m.need);
    $('#rr-cards').innerHTML = [0, 1].map(k => { const p = Net.room.players.find(q => q.id === (m.first || [])[k]); return '<div class="tcard t' + k + (m.win === k ? ' win' : '') + '"><div class="h"><b>' + d.esc(d.tnm(k)) + '</b><span>' + (m.win === k ? '👑 세트 승리' : '') + '</span></div><div class="big">' + m.pr[k] + '% <small>팀이 간 거리</small></div><div class="sm">💥 아이쿠 ' + m.d[k] + '번' + (p ? ' · 🚪 먼저 도착 ' + d.esc(p.name) : '') + '</div></div>'; }).join('');
    $('#rr-next').textContent = m.last ? '잠시 후 최종 결과!' : m.lose >= 0 ? '다음 맵은 ' + team(m.lose) + '이 골라요' : '잠시 후 다음 세트가 시작돼요';
    $('#rr-undo').style.display = host() ? 'block' : 'none';
  }
  function onPick(m) {
    d.clear(); R.on = false; R.pick = m; R.pick.end = performance.now() + m.ms; d.mstate('rpick'); d.show('rpick'); drawPick(); clearInterval(R.pickT);
    R.pickT = setInterval(() => { if (d.mstate() !== 'rpick') return clearInterval(R.pickT); $('#rk-t').textContent = Math.max(0, Math.ceil((R.pick.end - performance.now()) / 1000)) + '초'; }, 200);
  }
  function onVotes(m) { if (R.pick) { R.pick.v = m.v; drawPick(); } }
  function drawPick() {
    const m = R.pick, I = d.me(); if (!m || d.mstate() !== 'rpick') return; const mine = !!I && (I.tm | 0) === m.k, v = new Map(m.v);
    $('#rk-round').textContent = 'SET ' + m.n + ' · ' + raceSet(m.of) + ' · ' + m.w[0] + ' : ' + m.w[1];
    $('#rk-title').textContent = mine ? '🗺️ 우리 팀이 다음 맵을 골라요!' : '🗺️ ' + team(m.k) + '이 다음 맵을 고르는 중…';
    const box = $('#rk-box'); box.innerHTML = '';
    m.c.forEach((s, i) => {
      const w = Coop.worldOf(s), W0 = Coop.WORLDS[w.w], b = document.createElement('button'); b.className = 'rkc' + (v.get(Net.id) === i ? ' on' : ''); b.disabled = !mine; b.type = 'button';
      b.innerHTML = '<span class="ic">' + W0.icon + '</span><b>' + W0.name + ' ' + (w.w + 1) + '-' + (w.no + 1) + '</b><span class="nm">' + d.esc(stageNm(s).slice(W0.icon.length + 1)) + '</span><span class="df">난이도 ' + '★'.repeat(w.no + 1) + '☆'.repeat(4 - w.no) + '</span><span class="vs2"></span>';
      const vs = b.querySelector('.vs2'); for (const [id, j] of v) if (j === i) { const p = Net.room.players.find(q => q.id === id); if (p) vs.appendChild(d.charCanvas(d.pci(p), 44, 'h')); }
      b.onclick = () => { S.click(); d.send({ t: 'rvote', i }); }; box.appendChild(b);
    });
  }
  function onEnd(m) {
    d.clear(); clearTimeout(R.resT); clearInterval(R.pickT); R.on = false; R.end = m; R.hold = null; syncHold(); d.closeWorld(); d.setInp(0, 0, 0); d.mstate('raceend'); BGM.play('menu'); S.fanfare();
    $('#re-title').textContent = m.win < 0 ? '🤝 비겼어요! 🤝' : '🏆 ' + d.tnm(m.win) + ' 승리! 🏆';
    $('#re-why').textContent = (m.off ? (m.win < 0 ? '인원이 모자라서 여기서 끝났어요' : '상대 팀 인원이 모자라서 이겼어요') + ' · ' : '') + '🏁 모험 대결 · ' + raceSet(m.of);
    $('#re-score').innerHTML = '<div class="sbig"><div class="sn">' + m.w[0] + ' : ' + m.w[1] + '</div></div>';
    const tf = $('#re-teams'); tf.innerHTML = '';
    for (const k of [0, 1]) {
      const ms = mem(k), b = document.createElement('div'); b.className = 'tfb t' + k + (m.win === k ? ' win' : ''); b.innerHTML = '<div class="nm">' + d.esc(d.tnm(k)) + (m.win === k ? ' 👑' : '') + '</div>';
      const ch = document.createElement('div'); ch.className = 'chars'; for (const p of ms) { const c = document.createElement('div'); c.className = 'rc1'; c.appendChild(d.charCanvas(d.pci(p), 66, m.win === k || m.win < 0 ? 'h' : 'n')); const n = document.createElement('span'); n.textContent = p.name; c.appendChild(n); ch.appendChild(c); } b.appendChild(ch); tf.appendChild(b);
    }
    $('#re-sets').innerHTML = m.sets.map((s, i) => '<span class="t' + s.win + '">' + (i + 1) + '세트 ' + d.esc(stageNm(s.stage)) + ' <b>' + (s.win < 0 ? '비김' : d.tch(s.win) + '팀' + ' 승') + '</b>' + (s.why === 'clear' && s.win >= 0 ? ' ' + d.fmtTime(s.ms) : '') + '</span>').join('');
    $('#re-aw').innerHTML = m.aw.map(a => { const p = Net.room.players.find(q => q.id === a.id), w = RACE_AW[a.k]; return p && w ? '<div><b>' + w[0] + ' ' + w[1] + '</b> ' + d.esc(p.name) + '<small>' + w[2](a.n) + '</small></div>' : ''; }).join('');
    syncEnd(); d.show('rend');
    for (let i = 0; i < 5; i++) FX.burst(200 + i * 220, 200, ['#FFD93B', '#FF7FA8', '#6EC6FF', '#8BE04E', '#C9A7FF'][i], 18, 10);
  }
  function syncEnd() { const h = host(); $('#re-again').style.display = $('#re-lobby').style.display = h ? 'block' : 'none'; $('#re-wait').style.display = h ? 'none' : 'block'; $('#re-undo').style.display = h && R.end && !R.end.off && R.end.sets.length ? 'block' : 'none'; }
  const setsDone = () => d.mstate() === 'raceend' ? R.end.sets.length : R.res ? R.res.n : 0;   // 무를 세트의 번호

  // ── 버튼 줄 · 퍼즈 창 ──
  function syncBar() {
    const race = inGame(), sp = race && R.spec, bar = $('#cbar'); bar.classList.toggle('low', sp); $('#comm').classList.toggle('rs', sp); $('#chatlog').classList.toggle('rs', sp);
    const v = R.rev[R.my], b = $('#c-redo'); b.style.display = race && !R.spec ? 'block' : 'none'; b.textContent = v && v.v ? '↻ 다시 ' + v.v + '/' + v.need : '↻ 우리 팀 다시'; b.classList.toggle('on', !!(v && v.ids && v.ids.includes(Net.id)));
    if (race) $('#c-restart').style.display = 'none';
    const sz = race && R.set && R.set.sz; $('#c-sit').style.display = sp && !d.me() && sz && [0, 1].some(k => mem(k).length < sz[k]) ? 'block' : 'none';
    $('#c-hold').style.display = race && host() ? 'block' : 'none';
    [0, 1, 2].forEach(i => { const e = $('#c-v' + i); e.style.display = sp ? 'block' : 'none'; e.classList.toggle('on', R.view === i); if (i) e.textContent = (i + 1) + ' ' + (d.isCrew(Net.room) ? 'AB'[i - 1] + '팀' : i > 1 ? '백팀' : '청팀'); });
  }
  function syncHold() {
    const h = R.hold, on = !!h && inGame(); $('#rpause').classList.toggle('on', on); if (!on) return;
    $('#rh-title').textContent = h.why === 'away' ? '📡 잠깐 기다려요' : h.why === 'left' ? '📡 아직 돌아오지 못했어요' : '⏸ 퍼즈';
    $('#rh-msg').textContent = h.why === 'away' ? h.by + ' 님의 연결이 끊겨서 두 팀 모두 멈췄어요. 돌아오면 바로 이어져요.' : h.why === 'left' ? h.by + ' 님 없이 계속할지, 돌아오면 이 세트를 처음부터 할지 방장이 정해요. 1분 30초 뒤에는 저절로 이어져요.' : h.by + ' 님(방장)이 두 팀을 모두 멈췄어요.';
    const a = host(); $('#rh-host').style.display = a ? 'flex' : 'none'; $('#rh-wait').style.display = a ? 'none' : 'block'; $('#rh-go').textContent = h.why === 'away' ? '▶ 기다리지 않고 계속' : h.why === 'left' ? '▶ 이대로 계속' : '▶ 계속하기'; $('#rh-more').style.display = h.why === 'host' ? 'none' : 'block';
  }
  function onRoom() { // 방장이 바뀌거나 사람이 드나들 때
    if (inGame()) { syncBar(); syncHold(); } else if (d.mstate() === 'rpick') drawPick(); else if (d.mstate() === 'raceend') syncEnd(); else if (d.mstate() === 'raceres') $('#rr-undo').style.display = host() ? 'block' : 'none';
  }
  function setView(v) { if (!R.on || !R.spec) return; R.view = v; R.eye = 0; for (const c of R.cv) if (c) c.mute = v === 0; d.useCV(R.cv[Math.max(0, v - 1)]); FX.clear(); syncBar(); }
  function key(code) { // 관전: 1 둘 다 · 2 · 3 한 팀 크게 · ← → 따라갈 사람
    if (!R.on || !R.spec) return false; const n = { Digit1: 0, Numpad1: 0, Digit2: 1, Numpad2: 1, Digit3: 2, Numpad3: 2 }[code];
    if (n !== undefined) { S.click(); setView(n); return true; }
    if (R.view && (code === 'ArrowLeft' || code === 'ArrowRight')) { const l = [0, ...mem(R.view - 1).filter(p => p.playing).map(p => p.id)], i = l.indexOf(R.eye); R.eye = l[((i < 0 ? 0 : i) + (code === 'ArrowRight' ? 1 : l.length - 1)) % l.length]; S.click(); return true; }
    return false;
  }

  // ── 그리기 ──
  const left = () => Math.max(0, R.set.lim * 1000 - R.tk * 1000 / 60 - (R.hold || R.res || performance.now() < R.goAt ? 0 : Math.min(600, Math.max(0, performance.now() - R.tkAt))));
  const teamPr = k => { const l = [...R.pr.values()].filter(q => q.k === k); return l.length ? l.reduce((a, q) => a + q.v, 0) / l.length : 0; };
  const ease = (id, v) => { const a = R.at.get(id), n = a === undefined ? v : a + (v - a) * 0.12; R.at.set(id, n); return n; };
  function clock(g, x, y, size, align) { const ms = left(), hot = ms < 30000, s = d.fmtTime(ms); txt(g, hot ? s : s.slice(0, -2), x, y, hot ? size * (1 + 0.05 * Math.sin(performance.now() / 90)) : size, hot ? '#FF8A8A' : '#fff', align, OL, hot ? 7 : 0); }
  function dots(g, x, y, n, need, k, r) { for (let i = 0; i < need; i++) { g.fillStyle = i < n ? '#FFD93B' : 'rgba(255,255,255,.22)'; g.strokeStyle = OL; g.lineWidth = 2.5; ell(g, x + i * (r * 2 + 4), y, r, r); g.fill(); g.stroke(); } }
  function fitTxt(g, s, x, y, size, col, align, w, st, sw) { g.font = size + 'px ' + FONT; const m = g.measureText(s).width; txt(g, s, x, y, m > w ? Math.max(11, size * w / m) : size, col, align, st, sw); }
  // 달리는 사람 화면 위: 두 팀의 진행 줄 (얼굴이 문까지 간 만큼 앞으로)
  function strip(g) {
    const x = 326, w = 570, m = R.set, tx = x + 196, tw = w - 196 - 44, lead = teamPr(0) - teamPr(1);
    g.fillStyle = 'rgba(59,42,74,.86)'; rr(g, x, 14, w, 82, 20); g.fill();
    for (const k of [0, 1]) {
      const y = 36 + k * 38, my = !R.spec && k === R.my; if (my) { g.fillStyle = 'rgba(255,217,59,.16)'; rr(g, x + 5, y - 18, w - 10, 36, 13); g.fill(); }
      g.fillStyle = TCOL[k]; g.strokeStyle = '#fff'; g.lineWidth = 2; rr(g, x + 10, y - 13, 112, 26, 11); g.fill(); g.stroke(); fitTxt(g, d.tnm(k), x + 66, y + 1, 18, '#fff', 'center', 100, OL, 4);
      dots(g, x + 136, y, m.w[k], m.need, k, m.need > 3 ? 5 : 6);
      g.fillStyle = 'rgba(255,255,255,.2)'; rr(g, tx, y + 7, tw, 7, 3.5); g.fill(); g.fillStyle = TCOL[k]; const v = ease('t' + k, teamPr(k)); if (v > 1) { rr(g, tx, y + 7, tw * v / 100, 7, 3.5); g.fill(); }
      const inn = [...R.pr.values()].filter(q => q.k === k && q.st === 1).length, all = [...R.pr.values()].filter(q => q.k === k).length;
      for (const p of mem(k).sort((a, b) => (a.id === Net.id) - (b.id === Net.id))) { const q = R.pr.get(p.id); if (!q) continue; drawChar(g, tx + tw * ease(p.id, q.v) / 100, y + 11, d.pci(p), { s: p.id === Net.id ? 0.4 : 0.34, face: q.st === 2 ? 'd' : q.st === 1 ? 'h' : 'n' }); }
      txt(g, all && inn ? '🚪' + inn + '/' + all : '🚪', x + w - 25, y, inn ? 16 : 20, '#fff', 'center', OL, 4);
      if (Math.abs(lead) > 6 && (lead > 0 ? 0 : 1) === k) txt(g, '앞서요!', tx + 4, y - 9, 13, '#FFD93B', 'left', OL, 4);
    }
  }
  function box(g) { // 왼쪽 위: 세트 · 맵 · 남은 시간
    g.fillStyle = 'rgba(59,42,74,.86)'; rr(g, 16, 14, 300, 82, 20); g.fill();
    fitTxt(g, 'SET ' + R.set.n + ' · ' + WD().icon + ' ' + R.set.name, 32, 36, 20, '#FFE9A8', 'left', 268); clock(g, 32, 70, 36, 'left');
    txt(g, '💥 ' + (R.ds[R.spec ? Math.max(0, R.view - 1) : R.my] | 0), 300, 72, 20, '#C9B8E8', 'right');
  }
  function lineup(g, k, cx, y, gap, s) { const l = mem(k).filter(p => p.playing), w = Math.min(gap, 430 / Math.max(1, l.length)); l.forEach((p, i) => { const x = cx + (i - (l.length - 1) / 2) * w; drawChar(g, x, y - Math.abs(Math.sin(performance.now() / 260 + i * 0.7)) * 12, d.pci(p), { s, face: 'h', flip: k === 1 }); fitTxt(g, p.name, x, y + 20, 18, p.id === Net.id ? '#FFD93B' : '#fff', 'center', w - 4, OL, 5); }); }
  // 세트 소개 → 3 · 2 · 1
  function intro(g, ms) {
    const c = Math.ceil(ms / 1000), m = R.set; if (c !== R.lastC && c <= 3) { R.lastC = c; S.tick(); }
    if (ms > 3000 && !R.tk) {
      const a = Math.min(1, (ms - 3000) / 300); g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(43,28,64,.86)'; g.fillRect(0, 0, W, H);
      for (const k of [0, 1]) { g.fillStyle = TCOL[k]; g.globalAlpha = a * 0.55; g.beginPath(); if (k) { g.moveTo(700, 226); g.lineTo(W, 226); g.lineTo(W, 516); g.lineTo(610, 516); } else { g.moveTo(0, 226); g.lineTo(670, 226); g.lineTo(580, 516); g.lineTo(0, 516); } g.closePath(); g.fill(); g.globalAlpha = a; }
      txt(g, 'SET ' + m.n, 640, 74, 76, '#FFD93B', 'center', OL, 16); txt(g, raceSet(m.of) + (m.of > 1 ? '  ·  ' + m.w[0] + ' : ' + m.w[1] : ''), 640, 138, 32, '#fff', 'center', OL, 8);
      txt(g, WD().icon + ' ' + WD().name + ' · ' + m.name, 640, 188, 34, '#FFE9A8', 'center', OL, 8);
      for (const k of [0, 1]) { const cx = k ? 960 : 320; fitTxt(g, d.tnm(k), cx, 270, 42, '#fff', 'center', 420, OL, 10); lineup(g, k, cx, 432, 100, 1.05); }
      txt(g, 'VS', 640, 372, 84, '#FFD93B', 'center', OL, 18);
      fitTxt(g, '💡 ' + m.hint, 640, 566, 26, '#fff', 'center', 1160, OL, 6); txt(g, '팀원 모두 먼저 문에 들어가면 승리! · 제한 시간 ' + Math.round(m.lim / 60) + '분', 640, 616, 26, '#FFE9A8', 'center', OL, 6);
      g.restore();
    } else if (c >= 1) { const f = ms / 1000 - (c - 1); txt(g, String(Math.min(3, c)), 640, 330, 150 + 60 * f, '#FFD93B', 'center', OL, 26); if (R.tk) txt(g, '다시 시작해요!', 640, 450, 36, '#fff', 'center', OL, 9); }
  }
  // 관전: 따라갈 사람 (고르지 않았으면 앞서가는 사람. 자주 바뀌지 않게 조금 앞서야 넘어간다)
  function follow(k) {
    const cv = R.cv[k], s = cv && cv.snap; if (!s) return; const run = s.p.filter(q => !(q[3] & 12)), pick = R.view && R.eye && s.p.some(q => q[0] === R.eye) ? R.eye : 0; if (pick) { cv.eye = pick; return; }
    const top = run.slice().sort((a, b) => b[1] - a[1])[0], now = run.find(q => q[0] === cv.eye); if (top && (!now || top[1] - now[1] > 140)) cv.eye = top[0]; else if (!top && s.p.length) cv.eye = cv.eye || s.p[0][0];
  }
  function split(g) { // 관전: 두 팀을 나란히
    const m = R.set, now = performance.now(); g.fillStyle = '#3B2A4A'; g.fillRect(0, 0, W, H);
    const pw = 630, ph = pw * H / W, py = 108;
    for (const k of [0, 1]) {
      const px = k ? 646 : 4; follow(k); d.useCV(R.cv[k]);
      g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip(); g.translate(px, py); g.scale(pw / W, ph / H); d.drawCoop(g); g.restore();
      g.lineWidth = 5; g.strokeStyle = TCOL[k]; g.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
    }
    // 위: 팀 이름 · 세트 점수 · 시간
    for (const k of [0, 1]) {
      const cx = k ? 1010 : 270; g.fillStyle = TCOL[k]; g.strokeStyle = '#fff'; g.lineWidth = 3; rr(g, cx - 216, 14, 432, 56, 18); g.fill(); g.stroke(); fitTxt(g, d.tnm(k), cx, 43, 34, '#fff', 'center', 400, OL, 8);
      const need = m.need, r = 9, lead = teamPr(0) - teamPr(1); dots(g, cx - 200, 89, m.w[k], need, k, r);
      txt(g, '팀 ' + Math.round(teamPr(k)) + '%  ·  💥 ' + R.ds[k], cx + 212, 89, 22, Math.abs(lead) > 3 && (lead > 0 ? 0 : 1) === k ? '#FFD93B' : '#fff', 'right', OL, 5);
    }
    txt(g, m.w[0] + ' : ' + m.w[1], 640, 34, 46, '#FFD93B', 'center', OL, 11); txt(g, 'SET ' + m.n + ' · ' + raceSet(m.of), 640, 70, 19, '#fff', 'center', OL, 5); fitTxt(g, WD().icon + ' ' + m.name, 640, 93, 19, '#FFE9A8', 'center', 290, OL, 5);
    // 아래: 한 사람씩 진행도
    const y0 = py + ph + 6;
    for (const k of [0, 1]) {
      const x = k ? 646 : 4, l = mem(k).filter(p => R.pr.has(p.id) || p.playing), rh = Math.min(38, 186 / Math.max(1, l.length));
      l.forEach((p, i) => {
        const q = R.pr.get(p.id) || { v: 0, st: 0 }, y = y0 + rh * i + rh / 2, v = ease(p.id, q.v); g.fillStyle = 'rgba(255,255,255,.08)'; rr(g, x, y - rh / 2 + 1, pw, rh - 2, 9); g.fill();
        drawChar(g, x + 22, y + rh / 2 - 3, d.pci(p), { s: rh / 100, face: q.st === 2 ? 'd' : q.st === 1 ? 'h' : 'n' }); fitTxt(g, p.name, x + 44, y, 19, '#fff', 'left', 126);
        g.fillStyle = 'rgba(255,255,255,.18)'; rr(g, x + 178, y - 6, 366, 12, 6); g.fill(); if (v > 2) { g.fillStyle = q.st === 1 ? '#FFD93B' : TCOL[k]; rr(g, x + 178, y - 6, 366 * v / 100, 12, 6); g.fill(); }
        txt(g, p.away ? '📡' : q.st === 1 ? '🚪 도착' : q.st === 2 ? '💥' : Math.round(q.v) + '%', x + pw - 10, y, 18, q.st === 1 ? '#FFD93B' : '#fff', 'right');
      });
    }
    g.fillStyle = 'rgba(43,28,64,.92)'; rr(g, 540, py + 6, 200, 50, 16); g.fill(); clock(g, 640, py + 32, 34, 'center');
  }
  function draw(g) {
    const now = performance.now(), sp = R.spec, k = sp ? R.view - 1 : R.my;
    if (sp && R.view === 0) split(g);
    else { if (sp) follow(k); d.useCV(R.cv[k]); d.drawCoop(g); box(g); strip(g); if (sp) { const p = Net.room && Net.room.players.find(q => q.id === R.cv[k].eye); if (p) txt(g, '👁 ' + p.name + (R.eye ? '' : ' (앞서가는 사람)') + ' · ← → 로 바꾸기', 640, 648, 24, '#fff', 'center', OL, 6); } }
    const cd = R.goAt - now; if (!R.res && !R.hold && cd > 0) intro(g, cd); else if (!R.res && !R.hold && cd > -900 && R.tk < 60) txt(g, '출발!', 640, 330, 110, '#FFD93B', 'center', OL, 22);
    if (R.msg && now - R.msgT < 2400) txt(g, R.msg, 640, 230, 44, '#FFD93B', 'center', OL, 11);
    if (R.res && d.mstate() === 'raceres' && now - R.resAt < 1900) { const a = Math.min(1, (now - R.resAt) / 250); g.fillStyle = 'rgba(59,42,74,.45)'; g.fillRect(0, 0, W, H); txt(g, R.res.win < 0 ? '비겼어요!' : '🏁 ' + d.tnm(R.res.win) + ' 승리!', 640, 330, 60 + 30 * a, '#FFD93B', 'center', OL, 20); txt(g, R.res.why === 'clear' ? '모두 문에 도착!' : '시간 끝!', 640, 420, 38, '#fff', 'center', OL, 9); if (R.res.win >= 0) lineup(g, R.res.win, 640, 560, 96, 1); }
  }
  function off() { R.on = false; R.set = null; R.cv = [null, null]; R.hold = null; R.res = null; R.pick = null; clearTimeout(R.resT); clearInterval(R.pickT); syncHold(); syncBar(); }
  const MSG = { rset: onSet, rv: onProgress, rreset: onReset, rrev: onRev, hold: onHold, rres: onRes, rpick: onPick, rvotes: onVotes, rend: onEnd };
  return { R, on: m => { const f = MSG[m.t]; if (f && Net.room) f(m); return !!f; }, onSnap, draw, key, setView, off, onRoom, syncBar, setsDone };
}
