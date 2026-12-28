'use strict';
// 뿅뿅 미니게임 파티 — 정적 파일 + 실시간 랭킹 + 멀티(초대 코드 방, 최대 12명: 협동 모험 / 대결 파티)
const http = require('http');
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const Coop = require('./public/js/coop.js');
const TeamPlay = require('./public/js/teamplay.js');

const PORT = +process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const DATA = process.env.PYONG_DATA || path.join(__dirname, 'data');
const RANK_FILE = path.join(DATA, 'rank.json');
const MAX = 12;
const NCHAR = 22;                                               // 캐릭터 수 (public/js/core.js CHARS)
const MAX_GAME_TABLES = 80;                                      // 실시간 랭킹판(게임별) 최대 개수 — 게임 수보다 넉넉하게
// 커스텀 캐릭터 sk: '' 기본 동물 · 'c:<크루>:<번호>' 기본 크루(public/js/crews.js) · 'u:<번호>' 내 기기에 있는 그림
// 내 그림은 만들 때부터 줄곧 친구 전용인 방에서만 나눈다(skimg · room.ep = 한 번이라도 공개였던 방: 모르는 사람이 남아 있을 수 있다). 랭킹에는 기본 크루만 남는다 (내 그림은 다른 사람에게 보이지 않으므로)
const CREW_N = new Map();   // 크루 → 캐릭터 수
const CREW_KEYS = (() => {
  try {
    const t = fs.readFileSync(path.join(__dirname, 'public', 'js', 'crews.js'), 'utf8'), a = t.indexOf('= /*CREWS*/'), b = t.indexOf('/*END*/', a), set = new Set();
    for (const c of JSON.parse(t.slice(a + 11, b))) { CREW_N.set(c.id, c.chars.length); c.chars.forEach((_, i) => set.add('c:' + c.id + ':' + (i + 1))); }
    return set;
  } catch (e) { console.log('crews.js 를 읽지 못함:', e.message); return new Set(); }
})();
const cleanSk = v => { v = typeof v === 'string' ? v : ''; return CREW_KEYS.has(v) || /^u:[a-z0-9]{1,16}$/.test(v) ? v : ''; };
const rankSk = v => (typeof v === 'string' && CREW_KEYS.has(v)) ? v : undefined;
const SKIMG_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/, SKIMG_MAX = 16000;
const MAX_CONN = 400, MAX_ROOMS = 100, MAX_MSG_PER_SEC = 60;   // 서버 안전 한도: 방은 공개·친구 전용 합쳐 100개까지
const PTS = [12, 10, 8, 7, 6, 5, 4, 3, 2, 1, 1, 1];           // 대결 파티: 라운드 순위별 승점
const SOLO_PTS = [100, 80, 65, 55, 50, 45, 40, 35, 30, 25];    // 종합 랭킹: 게임별 순위 점수
const INTRO_MS = 6500, RESULT_MS = 8000, CLEAR_MS = 3800;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';        // 헷갈리는 0/O, 1/I 제외
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
  '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function lanIPs() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const n of list || []) if (n.family === 'IPv4' && !n.internal) out.push(n.address);
  return out;
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end(); }
  if (url.pathname === '/healthz') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
  // 이 서버가 띄운 사이트는 항상 자기 자신에게 연결한다 (config.js 에 다른 서버가 적혀 있어도)
  if (url.pathname === '/js/config.js') { res.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'no-cache' }); return res.end("window.PYONG_SERVER = '';\n"); }
  if (url.pathname === '/api/info') {
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '');
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ips: local ? lanIPs() : [], port: server.address().port, max: MAX }));
  }
  if (url.pathname === '/api/stats') { // 난이도 점검용 플레이 통계 (이름·uid 없이 점수만 모은 것)
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    return res.end(JSON.stringify(statsOut()));
  }
  let p;
  try { p = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404); return res.end('not found'); }
    const ext = path.extname(file), tag = '"' + stat.size.toString(36) + '-' + Math.floor(stat.mtimeMs).toString(36) + '"';
    const head = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': ext === '.ttf' || ext === '.woff2' ? 'public, max-age=2592000' : ext === '.webp' ? 'public, max-age=86400' : 'no-cache', etag: tag, vary: 'Accept-Encoding' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); }
    getFile(file, tag, ext, (err2, f) => {
      if (err2) { res.writeHead(404); return res.end('not found'); }
      const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      if (gz) head['content-encoding'] = 'gzip';
      head['content-length'] = (gz ? f.gz : f.raw).length;
      res.writeHead(200, head);
      res.end(req.method === 'HEAD' ? undefined : gz ? f.gz : f.raw);
    });
  });
});
const fileCache = new Map();   // 파일 → { tag, raw, gz } (글자 파일은 한 번만 압축해 둔다)
function getFile(file, tag, ext, cb) {
  const c = fileCache.get(file);
  if (c && c.tag === tag) return cb(null, c);
  fs.readFile(file, (err, raw) => {
    if (err) return cb(err);
    const text = /^\.(html|js|css|json|svg|txt|webmanifest)$/.test(ext);
    const f = { tag, raw, gz: text && raw.length > 512 ? zlib.gzipSync(raw, { level: 9 }) : null };
    if (raw.length < 8e6) fileCache.set(file, f);
    cb(null, f);
  });
}

const wss = new WebSocketServer({ server, maxPayload: 24000 }); // 음성 연결 정보(SDP) · 친구 방 캐릭터 그림(16KB까지)이 몇 KB 된다
wss.on('error', () => {}); // 포트 충돌 같은 서버 오류는 아래 server.on('error')에서 처리
function send(ws, o) { if (ws.readyState === 1) ws.send(JSON.stringify(o)); }
function castAll(o) { const s = JSON.stringify(o); for (const ws of wss.clients) if (ws.readyState === 1) ws.send(s); }
// 공개 방에서 모르는 사람과도 만나므로 닉네임·채팅의 욕설은 ＊로 가린다
const BAD = ['씨발', '시발', '씨바ㄹ', 'ㅅㅂ', 'ㅆㅂ', '병신', '븅신', 'ㅂㅅ', '개새끼', '개새기', '개색기', '새끼', '좆', '존나', '졸라', '지랄', 'ㅈㄹ', '미친놈', '미친년', '닥쳐', '꺼져', '엿먹', '니미', '느금', '애미', '애비', 'fuck', 'shit', 'bitch', 'asshole'];
const BAD_RE = new RegExp(BAD.join('|'), 'gi');
const clean = s => String(s).replace(BAD_RE, w => '＊'.repeat(w.length));
function cleanName(s) {
  s = clean(String(s || '').replace(/[\u0000-\u001f<>&"']/g, '').trim().slice(0, 8));
  return s || '손님';
}

// ───────── 기록 보관 ─────────
// 개인 기록(players)과 실시간 랭킹(rank)을 따로 보관한다. 한쪽이 지워져도 다른 쪽에서 되살린다.
//   pyong:rank              실시간 랭킹판 (게임별 순위 + 협동 팀 기록)
//   pyong:players           개인 기록 (사람마다 게임별 최고 점수·협동 최고 기록) — 해시, 사람 한 명이 한 칸
//   pyong:rank:bk:날짜, pyong:players:bk:날짜   날짜별 백업 사본 (45일 보관)
// 저장소는 셋까지 쓴다: 주 저장소(UPSTASH_REDIS_REST_*), 예비 저장소(PYONG_MIRROR_REST_*), 구글 저장소(PYONG_FIREBASE_URL · PYONG_FIREBASE_SECRET).
// 모두에 똑같이 쓰고, 켜질 때 모두를 합친다. 하나가 죽거나 비어도 나머지에서 되살린다.
let rank = { solo: {}, coop: [], cth: {} };   // cth[테마 id] = 테마 하나(5스테이지) 기록, 빠른 순
let players = {};   // uid → { name, ci, best: {게임: 점수}, bat: {게임: 세운 때}, coop: {names, uids, n, ms, deaths, at} | null, first, at }
const PLAYERS_FILE = path.join(DATA, 'players.json'), UID_RE = /^[a-z0-9]{8,32}$/, GAME_RE = /^[a-z]{2,12}$/, MAX_PLAYERS = 50000;
const okGame = g => GAME_RE.test(g) && g !== 'total' && g !== 'coop' && g !== 'daily' && (!GAME_LIST.length || GAME_LIST.includes(g));
// 미니게임 목록(오늘의 도전 고르기용): 게임 파일에 적힌 id 를 순서대로 읽는다 (화면 쪽 GAMES 와 같은 순서)
const GAME_LIST = (() => { try { return ['games.js', 'games2.js', 'games3.js', 'games4.js', 'games5.js', 'games6.js'].flatMap(f => [...fs.readFileSync(path.join(PUB, 'js', f), 'utf8').matchAll(/\bid: '([a-z]{2,12})'/g)].map(m => m[1])); } catch (e) { return []; } })();
const kday = (t = Date.now()) => new Date(t + 9 * 3600000).toISOString().slice(0, 10);   // 한국 날짜
function dailyGame(day) { // 날짜로 정해지는 오늘의 게임 (화면 쪽 app.js 의 같은 함수와 똑같이 계산)
  let h = 2166136261;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 16777619) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 1540483477) >>> 0; h ^= h >>> 15;
  const L = day < '2026-12-14' ? GAME_LIST.slice(0, 20) : day < '2026-12-16' ? GAME_LIST.slice(0, 25) : day < '2026-12-23' ? GAME_LIST.slice(0, 30) : GAME_LIST;   // 3탄·4탄은 12/14부터, 5탄은 12/16부터, 6탄은 12/23부터 (게임 수가 바뀌는 날 당일 게임이 바뀌지 않게)
  return L.length ? L[(h >>> 0) % L.length] : '';
}
function daily() {
  const day = kday();
  if (!rank.daily || rank.daily.day !== day) rank.daily = { day, game: dailyGame(day), tbl: {} };
  return rank.daily;
}
function dailyAll() { return Object.entries(daily().tbl).map(([uid, e]) => ({ uid, name: e.name, ci: e.ci, sk: e.sk, score: e.score, at: e.at })).sort((a, b) => b.score - a.score || a.at - b.at); }

const K_RANK = process.env.PYONG_KV_KEY || 'pyong:rank', K_PLAYERS = process.env.PYONG_KV_PLAYERS || 'pyong:players', K_STATS = process.env.PYONG_KV_STATS || 'pyong:stats';
const BK_EVERY = (+process.env.PYONG_BK_MIN || 30) * 60000, BK_KEEP = 45 * 86400, BK_LOOKBACK = 14;   // 백업: 30분에 한 번 갱신, 45일 보관, 복구할 때 최근 14일을 찾는다
const VERIFY_MS = (+process.env.PYONG_VERIFY_SEC || 600) * 1000;                                       // 10분마다 저장소에 기록이 그대로 있는지 확인
// 저장소 종류 1: Upstash Redis (REST)
function redisStore(name, url, token) {
  url = String(url).replace(/\/+$/, '');
  const call = async cmd => {
    const r = await fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return (await r.json()).result;
  };
  return {
    name,
    async read() {
      const [rv, pv] = await Promise.all([call(['GET', K_RANK]), call(['HGETALL', K_PLAYERS])]);
      const pl = {}; let n = 0;
      if (Array.isArray(pv)) for (let i = 0; i + 1 < pv.length; i += 2) { try { pl[pv[i]] = JSON.parse(pv[i + 1]); n++; } catch (e) { } }
      return { rank: rv ? JSON.parse(rv) : null, players: n ? pl : null };
    },
    async readBackup(day) {
      const [r, p] = await Promise.all([call(['GET', K_RANK + ':bk:' + day]), call(['GET', K_PLAYERS + ':bk:' + day])]);
      return { rank: r ? JSON.parse(r) : null, players: p ? JSON.parse(p) : null };
    },
    async writeRank() { await call(['SET', K_RANK, JSON.stringify(rank)]); },
    async writePlayers(uids) {
      for (let i = 0; i < uids.length; i += 200) {
        const args = ['HSET', K_PLAYERS];
        for (const u of uids.slice(i, i + 200)) if (players[u]) args.push(u, JSON.stringify(players[u]));
        if (args.length > 2) await call(args);
      }
    },
    async writeBackup(day) {
      await call(['SET', K_RANK + ':bk:' + day, JSON.stringify(rank), 'EX', BK_KEEP]);
      await call(['SET', K_PLAYERS + ':bk:' + day, JSON.stringify(players), 'EX', BK_KEEP]);
    },
    async check() { const [ex, n] = await Promise.all([call(['EXISTS', K_RANK]), call(['HLEN', K_PLAYERS])]); return { rank: !!ex, players: n | 0 }; },
    async readStats() { const v = await call(['GET', K_STATS]); return v ? JSON.parse(v) : null; },
    async writeStats() { await call(['SET', K_STATS, JSON.stringify(stats)]); },
  };
}
// 저장소 종류 2: 구글 Firebase 실시간 데이터베이스 (REST). 값은 JSON 글자로 넣는다 — Firebase 는 빈 객체·배열을 지워서 모양이 바뀌기 때문.
//   /pyong/rank = { v, at }   /pyong/players/<uid> = 글자   /pyong/bk/<날짜> = { rank, players, at }
function firebaseStore(name, url, secret) {
  const base = String(url).replace(/\/+$/, '') + '/pyong', q = '?auth=' + encodeURIComponent(secret);
  const call = async (method, p, body, extra) => {
    const r = await fetch(base + p + '.json' + q + (extra || ''), { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  };
  return {
    name,
    async read() {
      const [rv, pv] = await Promise.all([call('GET', '/rank'), call('GET', '/players')]);
      const pl = {}; let n = 0;
      if (pv && typeof pv === 'object') for (const [u, v] of Object.entries(pv)) { try { pl[u] = JSON.parse(v); n++; } catch (e) { } }
      return { rank: rv && typeof rv.v === 'string' ? JSON.parse(rv.v) : null, players: n ? pl : null };
    },
    async readBackup(day) {
      const v = await call('GET', '/bk/' + day);
      return { rank: v && v.rank ? JSON.parse(v.rank) : null, players: v && v.players ? JSON.parse(v.players) : null };
    },
    async writeRank() { await call('PUT', '/rank', { v: JSON.stringify(rank), at: Date.now() }); },
    async writePlayers(uids) {
      for (let i = 0; i < uids.length; i += 200) {
        const o = {}; let n = 0;
        for (const u of uids.slice(i, i + 200)) if (players[u]) { o[u] = JSON.stringify(players[u]); n++; }
        if (n) await call('PATCH', '/players', o);
      }
    },
    async writeBackup(day) {
      await call('PUT', '/bk/' + day, { rank: JSON.stringify(rank), players: JSON.stringify(players), at: Date.now() });
      const all = await call('GET', '/bk', undefined, '&shallow=true'), old = dayKey(BK_KEEP / 86400);   // 오래된 백업은 지운다
      for (const d of Object.keys(all || {})) if (/^\d{4}-\d\d-\d\d$/.test(d) && d < old) await call('DELETE', '/bk/' + d);
    },
    async check() {
      const [at, p] = await Promise.all([call('GET', '/rank/at'), call('GET', '/players', undefined, '&shallow=true')]);
      return { rank: at != null, players: p && typeof p === 'object' ? Object.keys(p).length : 0 };
    },
    async readStats() { const v = await call('GET', '/stats'); return v && typeof v.v === 'string' ? JSON.parse(v.v) : null; },
    async writeStats() { await call('PUT', '/stats', { v: JSON.stringify(stats), at: Date.now() }); },
  };
}
const E = process.env;
const STORES = [
  E.UPSTASH_REDIS_REST_URL && E.UPSTASH_REDIS_REST_TOKEN && redisStore('랭킹 저장소', E.UPSTASH_REDIS_REST_URL, E.UPSTASH_REDIS_REST_TOKEN),
  E.PYONG_MIRROR_REST_URL && E.PYONG_MIRROR_REST_TOKEN && redisStore('예비 저장소', E.PYONG_MIRROR_REST_URL, E.PYONG_MIRROR_REST_TOKEN),
  E.PYONG_FIREBASE_URL && E.PYONG_FIREBASE_SECRET && firebaseStore('구글 저장소', E.PYONG_FIREBASE_URL, E.PYONG_FIREBASE_SECRET),
].filter(Boolean).map(x => Object.assign(x, { ready: false, busy: false, dirtyRank: false, allP: false, dirtyP: new Set(), bkAt: 0, t: null }));
const dayKey = back => new Date(Date.now() + 9 * 3600000 - back * 86400000).toISOString().slice(0, 10);   // 한국 날짜
const hasData = () => Object.keys(rank.solo).length > 0 || rank.coop.length > 0 || Object.keys(players).length > 0;
const coopRow = r => ({ names: r.names.map(String).slice(0, 12), uids: (r.uids || []).filter(u => UID_RE.test(u)).slice(0, 12), n: r.n | 0, ms: r.ms | 0, deaths: r.deaths | 0, at: +r.at || 0, st: stOf(r) });
// 협동 기록은 스테이지 수가 같은 것끼리만 겨룬다 (5스테이지 시절 기록은 남겨 두되 지금 랭킹에는 올리지 않는다)
const stOf = r => (r && r.st | 0) || 5;
const coopCmp = (a, b) => stOf(b) - stOf(a) || a.ms - b.ms || a.at - b.at;
const coopBetter = (a, b) => stOf(a) > stOf(b) || (stOf(a) === stOf(b) && a.ms < b.ms);
const coopNow = () => rank.coop.filter(r => stOf(r) === Coop.COUNT);
// 테마 골라 하기: ct = 0 이면 처음부터 끝까지, 1~10 이면 그 테마 5스테이지만
const CW_FROM = []; { let a = 0; for (const w of Coop.WORLDS) { CW_FROM.push(a); a += w.n; } }
const coopRange = ct => ct ? [CW_FROM[ct - 1], CW_FROM[ct - 1] + Coop.WORLDS[ct - 1].n] : [0, Coop.COUNT];
const CTH_KEEP = 50, cthCmp = (a, b) => a.ms - b.ms || a.at - b.at;
function cthList(wid) { if (!rank.cth || typeof rank.cth !== 'object') rank.cth = {}; return rank.cth[wid] || (rank.cth[wid] = []); }
function mergeRank(o) { // 양쪽 기록을 합친다: 사람마다 더 높은 점수, 협동 기록은 겹치지 않게
  if (!o || typeof o.solo !== 'object' || !o.solo || !Array.isArray(o.coop)) return;
  const D = daily();
  if (o.daily && o.daily.day === D.day && o.daily.game === D.game && o.daily.tbl && typeof o.daily.tbl === 'object')
    for (const [uid, e] of Object.entries(o.daily.tbl)) if (UID_RE.test(uid) && e && typeof e.score === 'number' && (!D.tbl[uid] || D.tbl[uid].score < e.score)) D.tbl[uid] = e;
  for (const [game, tbl] of Object.entries(o.solo)) {
    if (!GAME_RE.test(game) || !tbl || typeof tbl !== 'object') continue;
    const mine = rank.solo[game] || (rank.solo[game] = {});
    for (const [uid, e] of Object.entries(tbl)) if (e && typeof e.score === 'number' && (!mine[uid] || mine[uid].score < e.score)) mine[uid] = e;
  }
  const seen = new Set(rank.coop.map(r => r.at + ':' + r.ms));
  for (const r of o.coop) if (r && Array.isArray(r.names) && !seen.has(r.at + ':' + r.ms)) rank.coop.push(r);
  rank.coop.sort(coopCmp);
  if (rank.coop.length > 200) rank.coop.length = 200;
  if (o.cth && typeof o.cth === 'object') for (const w of Coop.WORLDS) {
    const src = o.cth[w.id]; if (!Array.isArray(src)) continue;
    const list = cthList(w.id), seen = new Set(list.map(r => r.at + ':' + r.ms));
    for (const r of src) if (r && Array.isArray(r.names) && !seen.has(r.at + ':' + r.ms)) list.push(coopRow(r));
    list.sort(cthCmp); if (list.length > CTH_KEEP) list.length = CTH_KEEP;
  }
}
function person(uid) { // 개인 기록 칸 (없으면 만든다)
  if (!players[uid]) { if (Object.keys(players).length >= MAX_PLAYERS) return null; players[uid] = { name: '', ci: 0, sk: '', best: {}, bat: {}, coop: null, first: Date.now(), at: 0 }; }
  return players[uid];
}
function mergePlayers(o) { // 개인 기록을 합친다: 게임마다 더 높은 점수, 협동은 더 빠른 기록, 이름은 더 최근 것
  if (!o || typeof o !== 'object') return;
  for (const [uid, q] of Object.entries(o)) {
    if (!UID_RE.test(uid) || !q || typeof q !== 'object') continue;
    const p = person(uid); if (!p) break;
    if ((+q.at || 0) >= p.at || !p.name) { if (q.name) p.name = cleanName(q.name); p.ci = ((q.ci | 0) % NCHAR + NCHAR) % NCHAR; p.sk = rankSk(q.sk) || ''; }
    p.at = Math.max(p.at, +q.at || 0); p.first = Math.min(p.first, +q.first || p.first);
    for (const [g, v] of Object.entries(q.best || {})) { const sc = v | 0; if (okGame(g) && sc > 0 && sc <= 1e7 && sc > (p.best[g] | 0)) { p.best[g] = sc; p.bat[g] = +(q.bat && q.bat[g]) || +q.at || Date.now(); } }
    if (q.coop && Array.isArray(q.coop.names) && q.coop.ms > 0 && (!p.coop || coopBetter(q.coop, p.coop))) p.coop = coopRow(q.coop);
    mergeAch(p, q.ach, q.st);
  }
}
// 업적: { 업적id: 달성 시각 } + 누적 기록 { 이름: 숫자, dlast: 'YYYY-MM-DD' } — 기기를 바꿔도 이어지게 서버에도 보관
const ACH_RE = /^[a-z0-9]{1,16}$/, ST_RE = /^[a-z]{1,10}$/;
function mergeAch(p, ach, st) { // 합치기: 업적은 합집합(더 이른 시각), 누적 기록은 더 큰 값. 바뀌면 true
  let ch = false;
  if (ach && typeof ach === 'object') {
    p.ach = p.ach || {};
    for (const [k, v] of Object.entries(ach).slice(0, 80)) {
      const t = +v; if (!ACH_RE.test(k) || !(t > 0) || t > Date.now() + 86400000) continue;
      if (!p.ach[k] && Object.keys(p.ach).length >= 80) continue;
      if (!p.ach[k] || t < p.ach[k]) { p.ach[k] = t; ch = true; }
    }
  }
  if (st && typeof st === 'object') {
    p.st = p.st || {};
    for (const [k, v] of Object.entries(st).slice(0, 40)) {
      if (!ST_RE.test(k)) continue;
      if (k === 'dlast') { if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && v > (p.st.dlast || '')) { p.st.dlast = v; ch = true; } continue; }
      const n = Math.floor(+v); if (!(n >= 0 && n <= 1e9)) continue;
      if (!(k in p.st) && Object.keys(p.st).length >= 40) continue;
      if (n > (p.st[k] | 0)) { p.st[k] = n; ch = true; }
    }
  }
  return ch;
}
function trimSolo(game) { const all = soloAll(game); if (all.length > 500) for (const r of all.slice(500)) delete rank.solo[game][r.uid]; }
function reconcile() { // 개인 기록 ↔ 실시간 랭킹을 서로 맞춘다. 고친 개수를 돌려준다.
  let toRank = 0, toP = 0;
  for (const [uid, p] of Object.entries(players)) {
    for (const [g, sc] of Object.entries(p.best)) {
      if (!rank.solo[g] && Object.keys(rank.solo).length >= MAX_GAME_TABLES) continue;
      const tbl = rank.solo[g] || (rank.solo[g] = {});
      if (!tbl[uid] || tbl[uid].score < sc) { tbl[uid] = { name: p.name || '손님', ci: p.ci, sk: rankSk(p.sk), score: sc, at: p.bat[g] || p.at || Date.now() }; toRank++; }
    }
    if (p.coop && !rank.coop.some(r => r.at === p.coop.at && r.ms === p.coop.ms)) { rank.coop.push(coopRow(p.coop)); toRank++; }
  }
  if (toRank) { for (const g of Object.keys(rank.solo)) trimSolo(g); rank.coop.sort(coopCmp); if (rank.coop.length > 200) rank.coop.length = 200; }
  for (const [g, tbl] of Object.entries(rank.solo)) for (const [uid, e] of Object.entries(tbl)) {
    if (!UID_RE.test(uid) || !okGame(g)) continue;
    const p = person(uid); if (!p) continue;
    if ((p.best[g] | 0) < e.score) { p.best[g] = e.score; p.bat[g] = e.at; if (!p.name || e.at >= p.at) { p.name = e.name; p.ci = e.ci; p.sk = rankSk(e.sk) || ''; } p.at = Math.max(p.at, e.at); markP(uid); toP++; }
  }
  for (const r of rank.coop) for (const uid of r.uids || []) {
    if (!UID_RE.test(uid)) continue;
    const p = person(uid); if (!p) continue;
    if (!p.coop || coopBetter(r, p.coop)) { p.coop = coopRow(r); if (!p.name) p.name = r.names[(r.uids || []).indexOf(uid)] || ''; markP(uid); toP++; }
  }
  return { toRank, toP };
}
// 개인 기록 적기
function markP(uid) { for (const st of STORES) st.dirtyP.add(uid); }
function notePersonal(u, game, sc) { // 개인 최고 기록 갱신 (랭킹판 500등 밖이어도 개인 기록은 남는다)
  const p = person(u.uid); if (!p) return;
  p.name = u.name; p.ci = u.ci; p.sk = rankSk(u.sk) || ''; p.at = Date.now();
  if (sc > (p.best[game] | 0)) { p.best[game] = sc; p.bat[game] = p.at; }
  markP(u.uid);
}
function noteCoop(entry) {
  entry.uids.forEach(uid => { const p = person(uid); if (!p) return; if (!p.coop || coopBetter(entry, p.coop)) p.coop = coopRow(entry); p.at = Date.now(); markP(uid); });
}

async function storeLoad(st) {
  try {
    const cur = await st.read();
    let gotRank = !!cur.rank, gotP = !!cur.players, bk = '';
    if (gotRank) mergeRank(cur.rank);
    if (gotP) mergePlayers(cur.players);
    for (let d = 0; d < BK_LOOKBACK && !(gotRank && gotP); d++) { // 지워져 있으면 날짜별 백업에서 되살린다
      const day = dayKey(d), v = await st.readBackup(day);
      if (!gotRank && v.rank) { mergeRank(v.rank); gotRank = true; bk = bk || day; }
      if (!gotP && v.players) { mergePlayers(v.players); gotP = true; bk = bk || day; }
    }
    st.ready = true;
    const fx = reconcile(), np = Object.keys(players).length;
    console.log('  ' + st.name + ' 연결됨 (' + (hasData() ? '기존 기록을 불러왔어요: 개인 기록 ' + np + '명' : '아직 비어 있어요') + (bk ? ', ' + bk + ' 백업에서 복구' : '') + (fx.toRank || fx.toP ? ', 서로 맞춰 ' + (fx.toRank + fx.toP) + '건 복구' : '') + ')');
    // 이 저장소에 빠진 것이 있을 수 있고, 다른 저장소도 새로 합쳐진 내용을 받아야 한다 → 전부 다시 써서 맞춘다
    if (hasData()) for (const x of STORES) { x.dirtyRank = true; x.allP = true; storeSoon(x, 500); }
    saveFiles();
    pushBoards(['total', 'coop', ...Object.keys(rank.solo)]);
  } catch (e) { console.error('  ' + st.name + '를 읽지 못했어요. 30초 뒤 다시 시도합니다: ' + e.message); setTimeout(() => storeLoad(st), 30000).unref(); }
}
function storeSoon(st, ms) { clearTimeout(st.t); st.t = setTimeout(() => storeSave(st), ms); }
async function storeSave(st) { // 불러오기에 성공하기 전에는 덮어쓰지 않는다 (기존 기록 보호)
  if (!st.ready || st.busy || !(st.dirtyRank || st.allP || st.dirtyP.size)) return;
  st.busy = true;
  const doRank = st.dirtyRank, all = st.allP, uids = all ? Object.keys(players) : [...st.dirtyP];
  st.dirtyRank = false; st.allP = false; st.dirtyP = new Set();
  try {
    if (doRank) await st.writeRank();
    if (uids.length) await st.writePlayers(uids);
  } catch (e) {
    if (doRank) st.dirtyRank = true; if (all) st.allP = true; else for (const u of uids) st.dirtyP.add(u);
    console.error('  ' + st.name + ' 저장 실패(다시 시도합니다): ' + e.message);
  }
  if (Date.now() - st.bkAt >= BK_EVERY && hasData() && !st.dirtyRank && !st.allP) { // 날짜별 백업 사본
    st.bkAt = Date.now();
    try { await st.writeBackup(dayKey(0)); } catch (e) { st.bkAt = 0; console.error('  ' + st.name + ' 백업 실패: ' + e.message); }
  }
  st.busy = false;
  if (st.dirtyRank || st.allP || st.dirtyP.size) storeSoon(st, 15000);
}
async function storeVerify(st) { // 저장소에서 기록이 지워졌는지 확인하고, 지워졌으면 서버가 가진 기록으로 되살린다
  if (!st.ready || st.busy || st.dirtyRank || st.allP || st.dirtyP.size) return;
  try {
    const c = await st.check();
    const needRank = (Object.keys(rank.solo).length > 0 || rank.coop.length > 0) && !c.rank, needP = c.players < Object.keys(players).length;
    if (!needRank && !needP) return;
    console.log('  ' + st.name + '에서 기록이 지워진 것을 발견해 복구합니다 (' + [needRank ? '실시간 랭킹' : '', needP ? '개인 기록' : ''].filter(Boolean).join(' · ') + ')');
    if (needRank) st.dirtyRank = true; if (needP) st.allP = true;
    st.bkAt = Date.now();   // 방금 지워진 직후에는 백업을 덮어쓰지 않는다
    storeSave(st);
  } catch (e) { }
}
if (STORES.length) setInterval(() => STORES.forEach(storeVerify), VERIFY_MS).unref();

let saveT = null;
function saveFiles() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const put = (file, obj) => fs.writeFile(file + '.tmp', JSON.stringify(obj), err => { if (!err) fs.rename(file + '.tmp', file, () => {}); });
    fs.mkdir(DATA, { recursive: true }, () => { put(RANK_FILE, rank); put(PLAYERS_FILE, players); });
  }, 400);
}
function saveRank() { // 랭킹이나 개인 기록이 바뀔 때마다: 파일 + 저장소(둘 다)에 반영
  saveFiles();
  for (const st of STORES) { st.dirtyRank = true; storeSoon(st, 2500); }
}
// 이 컴퓨터에 저장해 둔 파일부터 읽는다 (무료 호스팅에서는 켜질 때마다 비어 있다)
try {
  const o = JSON.parse(fs.readFileSync(RANK_FILE, 'utf8'));
  if (o && typeof o.solo === 'object' && Array.isArray(o.coop)) { rank = o; if (!rank.cth || typeof rank.cth !== 'object') rank.cth = {}; for (const k of Object.keys(rank.cth)) { if (Array.isArray(rank.cth[k]) && Coop.WORLDS.some(w => w.id === k)) rank.cth[k].sort(cthCmp); else delete rank.cth[k]; } }
} catch (e) { }
try { const o = JSON.parse(fs.readFileSync(PLAYERS_FILE, 'utf8')); if (o && typeof o === 'object') mergePlayers(o); } catch (e) { }
reconcile();
STORES.forEach(st => storeLoad(st));
process.on('SIGTERM', async () => { // 호스팅이 서버를 내릴 때: 아직 못 보낸 기록을 마저 저장
  try { clearTimeout(statsT); await Promise.all([...STORES.map(st => { clearTimeout(st.t); return storeSave(st); }), statsSave()]); } catch (e) { }
  process.exit(0);
});
// ───────── 플레이 통계 (난이도 점검용) ─────────
// 혼자 하기 한 판이 끝날 때마다 점수만 모은다 (누가 했는지는 남기지 않는다).
//   games[게임] = { c: 챌린지, z: 캐주얼, f: 그 게임을 처음 해 본 판(챌린지) } — 각각 { n: 판 수, sc: 최근 점수 STAT_KEEP개 }
//                 q / qz: 판 도중 멈춤 → 그만두기 · 처음부터 다시 한 횟수 (챌린지 / 캐주얼)
//   days[날짜] = { c, z } 날마다 판 수 (STAT_DAYS일 보관)
const STATS_FILE = path.join(DATA, 'stats.json'), STAT_KEEP = 600, STAT_DAYS = 60, STAT_SAVE = (+process.env.PYONG_STAT_SEC || 300) * 1000;   // 저장소 사용량을 아끼려고 5분에 한 번만 저장
// party.o = { sv: 서바이벌, tm: 팀전, cr: 그중 크루전, it: 장난 아이템, cd: 깜짝 카드 } — 그 설정으로 시작한 파티 수 (v5.2부터)
// party = { s: 파티 시작, f: 끝까지, q: 중간에 그만둠, g: { 게임: { n: 라운드, p: 인원 합, to: 시간이 다 돼서 끝난 라운드, t: 최근 라운드 길이(ms) } } }
const partyRow = () => ({ s: 0, f: 0, q: 0, g: {}, o: { sv: 0, tm: 0, cr: 0, it: 0, cd: 0, tg: 0, dl: 0, rc: 0 } });
let stats = { games: {}, days: {}, coop: {}, party: partyRow(), since: Date.now() };
// coop[스테이지 번호] = { s: 시작(다시 하기 포함), c: 클리어, r: 다시 하기, q: 하던 중 그만둠, d: 클리어까지 아이쿠 합, p: 클리어 인원 합, t: 최근 클리어 시간(ms) }
const COOP_T_KEEP = 200, coopStatRow = () => ({ s: 0, c: 0, r: 0, q: 0, d: 0, p: 0, t: [] });
const statRow = () => ({ n: 0, sc: [] });
function statsClean(o) { // 저장소·파일에서 읽은 통계를 검사해서 쓸 수 있는 것만 남긴다
  const out = { games: {}, days: {}, coop: {}, party: partyRow(), since: +(o && o.since) || Date.now() };
  if (!o || typeof o !== 'object') return out;
  for (const [g, v] of Object.entries(o.games || {})) {
    if (!GAME_RE.test(g) || !v || typeof v !== 'object') continue;
    const r = out.games[g] = {};
    for (const k of ['c', 'z', 'f']) { const q = v[k] || {}; r[k] = { n: Math.max(0, q.n | 0), sc: Array.isArray(q.sc) ? q.sc.map(x => x | 0).filter(x => x >= 0 && x <= 1e7).slice(-STAT_KEEP) : [] }; }
    for (const k of ['q', 'qz']) if (v[k] > 0) r[k] = v[k] | 0;
  }
  for (const [d, v] of Object.entries(o.days || {})) if (/^\d{4}-\d\d-\d\d$/.test(d) && v) out.days[d] = { c: Math.max(0, v.c | 0), z: Math.max(0, v.z | 0) };
  for (const [k, v] of Object.entries(o.coop || {})) {
    const i = +k; if (!Number.isInteger(i) || i < 0 || i >= Coop.COUNT || !v || typeof v !== 'object') continue;
    const r = out.coop[i] = coopStatRow(); for (const f of ['s', 'c', 'r', 'q', 'd', 'p']) r[f] = Math.max(0, v[f] | 0);
    r.t = Array.isArray(v.t) ? v.t.map(x => x | 0).filter(x => x > 0 && x < 36e5).slice(-COOP_T_KEEP) : [];
  }
  const pa = o.party && typeof o.party === 'object' ? o.party : {};
  for (const f of ['s', 'f', 'q']) out.party[f] = Math.max(0, pa[f] | 0);
  for (const f in out.party.o) out.party.o[f] = Math.max(0, (pa.o && pa.o[f]) | 0);
  for (const [g, v] of Object.entries(pa.g || {})) {
    if (!GAME_RE.test(g) || !v || typeof v !== 'object') continue;
    out.party.g[g] = { n: Math.max(0, v.n | 0), p: Math.max(0, v.p | 0), to: Math.max(0, v.to | 0), t: Array.isArray(v.t) ? v.t.map(x => x | 0).filter(x => x > 0 && x < 6e5).slice(-COOP_T_KEEP) : [] };
  }
  return out;
}
function statsMerge(o) { // 두 통계 중 판 수가 더 많은 쪽을 게임·모드마다 고른다 (같은 기록을 두 번 더하지 않게)
  o = statsClean(o);
  for (const [g, v] of Object.entries(o.games)) {
    const r = stats.games[g] || (stats.games[g] = { c: statRow(), z: statRow(), f: statRow() });
    for (const k of ['c', 'z', 'f']) if (v[k].n > r[k].n) r[k] = v[k];
    for (const k of ['q', 'qz']) if ((v[k] | 0) > (r[k] | 0)) r[k] = v[k];
  }
  for (const [d, v] of Object.entries(o.days)) { const m = stats.days[d] || (stats.days[d] = { c: 0, z: 0 }); m.c = Math.max(m.c, v.c); m.z = Math.max(m.z, v.z); }
  if (!stats.coop) stats.coop = {};
  for (const [k, v] of Object.entries(o.coop)) if (!stats.coop[k] || v.s > stats.coop[k].s) stats.coop[k] = v;
  if (!stats.party) stats.party = partyRow();
  if (o.party.s > stats.party.s) { stats.party.s = o.party.s; stats.party.f = o.party.f; stats.party.q = o.party.q; stats.party.o = o.party.o; }
  for (const [g, v] of Object.entries(o.party.g)) if (!stats.party.g[g] || v.n > stats.party.g[g].n) stats.party.g[g] = v;
  stats.since = Math.min(stats.since, o.since);
}
let statsDirty = false, statsT = null, statsReady = !STORES.length;
function notePlay(game, sc, casual, first) {
  const r = stats.games[game] || (stats.games[game] = { c: statRow(), z: statRow(), f: statRow() });
  const put = q => { q.n++; q.sc.push(sc); if (q.sc.length > STAT_KEEP) q.sc.splice(0, q.sc.length - STAT_KEEP); };
  put(casual ? r.z : r.c); if (first && !casual) put(r.f);
  const d = kday(), m = stats.days[d] || (stats.days[d] = { c: 0, z: 0 }); m[casual ? 'z' : 'c']++;
  const keys = Object.keys(stats.days).sort(); for (const k of keys.slice(0, Math.max(0, keys.length - STAT_DAYS))) delete stats.days[k];
  statsDirty = true; if (!statsT) statsT = setTimeout(statsSave, STAT_SAVE);
}
function noteQuit(game, casual) { // 혼자 하기 판 도중 그만두기 · 처음부터 다시 (너무 어려워 포기하는 게임 찾기)
  const r = stats.games[game] || (stats.games[game] = { c: statRow(), z: statRow(), f: statRow() }), k = casual ? 'qz' : 'q';
  r[k] = (r[k] | 0) + 1;
  statsDirty = true; if (!statsT) statsT = setTimeout(statsSave, STAT_SAVE);
}
function noteCoopStat(stage, f, sim, n) { // 협동 스테이지 통계 (누가 했는지는 남기지 않는다)
  if (!(stage >= 0 && stage < Coop.COUNT)) return;
  if (!stats.coop) stats.coop = {};
  const r = stats.coop[stage] || (stats.coop[stage] = coopStatRow());
  r[f]++;
  if (f === 'c' && sim) { r.d += sim.deaths | 0; r.p += n | 0; r.t.push(Math.round(sim.tick * 1000 / 60)); if (r.t.length > COOP_T_KEEP) r.t.splice(0, r.t.length - COOP_T_KEEP); }
  statsDirty = true; if (!statsT) statsT = setTimeout(statsSave, STAT_SAVE);
}
function notePartyStat(f, game, n, timedOut, ms) { // 대결 파티 통계 (누가 했는지는 남기지 않는다)
  if (!stats.party) stats.party = partyRow();
  const P = stats.party;
  if (game) {
    const r = P.g[game] || (P.g[game] = { n: 0, p: 0, to: 0, t: [] });
    r.n++; r.p += n | 0; if (timedOut) r.to++;
    if (ms > 0) { r.t.push(Math.round(ms)); if (r.t.length > COOP_T_KEEP) r.t.splice(0, r.t.length - COOP_T_KEEP); }
  } else P[f]++;
  statsDirty = true; if (!statsT) statsT = setTimeout(statsSave, STAT_SAVE);
}
async function statsSave() {
  statsT = null; if (!statsDirty) return;
  statsDirty = false;
  fs.mkdir(DATA, { recursive: true }, () => fs.writeFile(STATS_FILE + '.tmp', JSON.stringify(stats), err => { if (!err) fs.rename(STATS_FILE + '.tmp', STATS_FILE, () => {}); }));
  if (!statsReady) { statsDirty = true; statsT = setTimeout(statsSave, 30000); return; }   // 저장소에서 먼저 불러온 뒤에만 덮어쓴다
  for (const st of STORES) if (st.ready) { try { await st.writeStats(); } catch (e) { statsDirty = true; } }
  if (statsDirty && !statsT) statsT = setTimeout(statsSave, STAT_SAVE);
}
async function statsLoad(st) {
  try { const o = await st.readStats(); if (o) statsMerge(o); statsReady = true; if (o) statsDirty = true; }
  catch (e) { setTimeout(() => statsLoad(st), 30000).unref(); }
}
function statsOut() {
  return { at: Date.now(), since: stats.since, games: GAME_LIST.filter(g => stats.games[g]).reduce((o, g) => (o[g] = stats.games[g], o), {}), days: stats.days, coop: stats.coop || {}, party: stats.party || partyRow() };
}
try { statsMerge(JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'))); } catch (e) { }
STORES.forEach(st => statsLoad(st));
function soloAll(game) {
  return Object.entries(rank.solo[game] || {}).map(([uid, e]) => ({ uid, name: e.name, ci: e.ci, sk: e.sk, score: e.score, at: e.at }))
    .sort((a, b) => b.score - a.score || a.at - b.at);
}
function totalAll() {
  const tot = {};
  for (const game of Object.keys(rank.solo)) soloAll(game).forEach((r, i) => {
    const t = tot[r.uid] || (tot[r.uid] = { uid: r.uid, name: r.name, ci: r.ci, sk: r.sk, score: 0, n: 0, at: 0 });
    t.score += i < 10 ? SOLO_PTS[i] : i < 20 ? 20 : 10; t.n++; t.at = Math.max(t.at, r.at);
  });
  return Object.values(tot).sort((a, b) => b.score - a.score || a.at - b.at);
}
function boardFor(board, uid) {
  if (board === 'daily') {
    const all = dailyAll(), mine = all.findIndex(r => r.uid === uid);
    return { rows: all.slice(0, 50).map(r => ({ name: r.name, ci: r.ci, sk: r.sk, score: r.score, me: r.uid === uid })), mine: mine + 1, of: all.length, game: daily().game, day: daily().day };
  }
  if (board === 'coop') {
    const row = r => ({ names: r.names, n: r.n, ms: r.ms, deaths: r.deaths, me: !!uid && (r.uids || []).includes(uid) });
    return { rows: coopNow().slice(0, 50).map(row), th: Coop.WORLDS.map(w => cthList(w.id).slice(0, 3).map(row)) };
  }
  const all = board === 'total' ? totalAll() : soloAll(board);
  const rows = all.slice(0, 50).map(r => ({ name: r.name, ci: r.ci, sk: r.sk, score: r.score, n: r.n, me: r.uid === uid }));
  const mine = all.findIndex(r => r.uid === uid);
  return { rows, mine: mine + 1, of: all.length };
}
function sendBoard(ws) {
  if (!ws.sub) return;
  const b = boardFor(ws.sub, ws.user && ws.user.uid);
  send(ws, ws.sub === 'coop' ? { t: 'board', board: 'coop', rows: b.rows, th: b.th } : { t: 'board', board: ws.sub, rows: b.rows, mine: b.mine, of: b.of, game: b.game, day: b.day });
}
const boardDirty = new Set(); let boardT = null;
function pushBoards(list) {
  for (const b of list) boardDirty.add(b);
  if (boardT) return;
  boardT = setTimeout(() => { boardT = null; const l = [...boardDirty]; boardDirty.clear(); for (const ws of wss.clients) if (ws.sub && l.includes(ws.sub)) sendBoard(ws); }, 500);
}
let onlineT = null;
function pushOnline() { if (!onlineT) onlineT = setTimeout(() => { onlineT = null; castAll({ t: 'online', n: wss.clients.size }); }, 2000); }

// ───────── 방 ─────────
const rooms = new Map();
let nextId = 1;
function mkCode() {
  let c;
  do { c = ''; for (let i = 0; i < 6; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; } while (rooms.has(c));
  return c;
}
// 관전석(specs): 게임에는 끼지 않고 보기만 한다 (중계 · 진행 맡은 사람). 방장도 할 수 있다. 팀 · 인원 · 점수 계산은 모두 players 만 본다
const SPEC_MAX = 4, SPEC_PV = 5, everyone = room => [...room.players, ...room.specs];
function cast(room, o) {
  const s = JSON.stringify(o);
  for (const p of everyone(room)) if (p.ws.readyState === 1) p.ws.send(s);
}
function roomInfo(room) {
  return {
    t: 'room', code: room.code, state: room.state, host: room.host, mode: room.mode, ct: room.ct | 0, pool: room.pool || null, rounds: room.rounds, pub: !!room.pub, pw: !!room.pw, ep: !!room.ep, title: room.title, team: room.mode === 'race' || !!room.team, sv: !!room.sv, item: !!room.item, card: !!room.card, ts: room.ts | 0, tk: room.tk || 'color', tc: room.tc || null, tw: room.tw || [0, 0], tt: room.tt || [0, 0], kd: room.kd || 7, rep: room.rep || 'turn', ro: room.ro || 3, rl: room.rl || 5, rm: room.rm || 'rand', rw: room.rw | 0,
    specs: room.specs.map(p => ({ id: p.id, name: p.name, ci: p.ci, sk: p.sk || '', away: !!p.away })),
    n: room.n, of: room.order.length,
    players: room.players.map(p => ({ id: p.id, name: p.name, ci: p.ci, sk: crewMode(room) && p.csk || p.sk || '', want: p.want ? 1 : 0, slot: p.slot, tm: p.tm, total: p.total, rp: p.rp | 0, hp: p.hp | 0, oa: p.oa | 0, bk: p.back ? 1 : 0, playing: p.playing, voice: !!p.voice, away: !!p.away })),
  };
}
// 방 상태가 바뀌면 방 사람들에게 알리고, 공개 방 목록을 보고 있는 사람들에게도 (1초에 한 번 묶어서) 알린다
function castRoom(room) { crewFit(room); cast(room, roomInfo(room)); markList(); }
let listT = null;
function markList() { if (!listT) listT = setTimeout(() => { listT = null; const o = roomList(); for (const ws of wss.clients) if (ws.listing && !ws.room) send(ws, o); }, 1000); }
function roomList() {
  const list = [];
  for (const r of rooms.values()) if (r.pub && (r.players.length || r.specs.length)) list.push({ code: r.code, title: r.title, pw: !!r.pw, mode: r.mode, n: r.players.length, max: roomMax(r), tag: teamMode(r) ? (r.tk === 'crew' ? '크루전' : '팀전') + (r.ts ? ' ' + r.ts + ':' + r.ts : '') : r.mode === 'party' && r.sv ? '서바이벌' : '', play: r.state !== 'lobby' });
  list.sort((a, b) => a.play - b.play || (a.n >= a.max) - (b.n >= b.max) || b.n - a.n);
  return { t: 'rooms', list, all: rooms.size, max: MAX_ROOMS };
}
// ── 팀전: 인원 맞대결(ts = 2~6 → 2:2~6:6, 0 = 자유) · 일반 팀전(tk 'color': 청팀 · 백팀) · 크루전(tk 'crew': tc = [A, B] 크루) ──
// tc 의 값: 기본 크루 id, 또는 '~이름'(목록에 없는 크루. 캐릭터는 각자 쓰던 그대로)
const teamMode = room => room.mode === 'race' || room.mode === 'party' && !!room.team, crewMode = room => teamMode(room) && room.tk === 'crew' && !!room.tc;
const freeTs = room => room.players.length < 4 ? 0 : Math.ceil(room.players.length / 2);   // 처음 정하는 인원: 아직 덜 모였으면 자유
const sideCap = room => room.ts || 6, roomMax = room => teamMode(room) && room.ts ? room.ts * 2 : MAX;
const sideN = (room, k) => room.players.filter(p => p.tm === k).length;
const skCrew = sk => { const m = /^c:([^:]+):/.exec(sk || ''); return m ? m[1] : ''; };
// 크루전: 팀원은 자기 팀 크루의 캐릭터로 나온다. 원래 그 크루 캐릭터를 쓰면 그대로, 아니면 안 겹치게 하나 골라 준다
function crewFit(room) {
  if (!crewMode(room)) return;
  for (const k of [0, 1]) {
    const id = room.tc[k], n = CREW_N.get(id) | 0, ms = room.players.filter(p => p.tm === k), used = new Set();
    if (!n) { for (const p of ms) p.csk = ''; continue; }
    const take = (p, sk) => { if (skCrew(sk) !== id || used.has(sk)) return false; p.csk = sk; used.add(sk); return true; };
    const left = ms.filter(p => !take(p, p.csk)).filter(p => !take(p, p.sk));
    for (const p of left) { const free = []; for (let i = 1; i <= n; i++) if (!used.has('c:' + id + ':' + i)) free.push(i); take(p, 'c:' + id + ':' + (free.length ? free[Math.floor(Math.random() * free.length)] : 1)); }
  }
}
// 한쪽이 정한 인원을 넘지 않게 (넘친 사람은 늦게 들어온 순서로 반대편에)
function fitTeam(room) {
  if (!teamMode(room)) return;
  if (room.ts && room.players.length > room.ts * 2) room.ts = Math.min(6, Math.ceil(room.players.length / 2));
  for (const k of [0, 1]) while (sideN(room, k) > sideCap(room)) { const ms = room.players.filter(p => p.tm === k); ms[ms.length - 1].tm = 1 - k; }
}
// 크루전에서 크루를 고르면 그 크루 캐릭터를 쓰던 사람은 자기 크루 쪽으로 간다
function crewSides(room) {
  if (!crewMode(room)) return;
  const side = p => room.tc.indexOf(skCrew(p.sk)), ps = room.players, sure = ps.filter(p => side(p) >= 0), n = [0, 0];
  for (const p of [...sure, ...ps.filter(p => side(p) < 0)]) {
    const w = side(p) >= 0 ? side(p) : n[0] === n[1] ? p.tm : n[0] < n[1] ? 0 : 1;
    p.tm = n[w] < sideCap(room) ? w : 1 - w; n[p.tm]++;
  }
}
function crewDefault(room) { // 방 사람들이 많이 쓰는 크루 둘
  const n = new Map(); for (const p of room.players) { const c = skCrew(p.sk); if (c) n.set(c, (n.get(c) | 0) + 1); }
  return [...[...n].sort((a, b) => b[1] - a[1]).map(x => x[0]), ...CREW_N.keys()].filter((c, i, l) => l.indexOf(c) === i).slice(0, 2);
}
const cleanCrew = v => { v = typeof v === 'string' ? v : ''; if (CREW_N.has(v)) return v; if (v[0] !== '~' || !v.slice(1).replace(/[\u0000-\u001f<>&"']/g, '').trim()) return ''; return '~' + cleanName(v.slice(1)); };
function freeSlot(room) {
  for (let i = 0; i < MAX; i++) if (!room.players.some(p => p.slot === i)) return i;
  return -1;
}
function freeChar(room, want, selfId) {
  const used = new Set(room.players.filter(p => p.id !== selfId).map(p => p.ci));
  want = ((want | 0) % NCHAR + NCHAR) % NCHAR;
  for (let k = 0; k < NCHAR; k++) { const c = (want + k) % NCHAR; if (!used.has(c)) return c; }
  return want;
}
const newKey = () => Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
// 자리가 없어서 관전석에 앉은 친구를 게임 자리로 (제가 고른 관전석은 그대로)
function autoSeat(room, kind) {
  for (const p of room.specs.filter(q => q.auto && !q.away && (!kind || q.auto === kind))) if (room.players.length < roomMax(room)) {
    room.specs = room.specs.filter(q => q !== p); p.auto = 0; seat(room, p, p.ci); send(p.ws, { t: 'spec', back: 1 });
  }
}
function addPlayer(room, ws, spec) {
  const u = ws.user || { uid: '', name: '손님', ci: 0, sk: '' };
  const p = {
    id: nextId++, ws, uid: u.uid, name: u.name, ci: 0, sk: u.sk || '', skimg: '', slot: -1, total: 0,
    playing: false, done: false, score: 0, a: 0, b: 0, dead: false, voice: false, chatAt: 0,
  };
  if (spec) { p.spec = true; p.ci = u.ci; p.tm = -1; room.specs.push(p); } else seat(room, p, u.ci);
  ws.room = room; ws.player = p;
  if (!room.host || p.uid && room.hostU === p.uid) { room.host = p.id; room.hostU = ''; }   // 연결이 끊겨 나갔던 방장이 돌아오면 다시 방장
  p.key = newKey();   // 다시 연결할 때 본인 확인용
  send(ws, { t: 'joined', id: p.id, code: room.code, key: p.key });
  castRoom(room);
  sendSkins(ws, room);
}
// 자리에 앉히기: 빈 칸 · 안 겹치는 동물 · 사람이 적은 팀
function seat(room, p, ci) {
  p.spec = false; p.slot = freeSlot(room); p.ci = freeChar(room, ci, p.id);
  p.tm = sideN(room, 0) <= sideN(room, 1) ? 0 : 1;   // 팀전: 사람이 적은 팀으로 (청팀 0 · 백팀 1)
  if (crewMode(room) && room.state === 'lobby') { const w = room.tc.indexOf(skCrew(p.sk)); if (w >= 0 && sideN(room, w) < sideCap(room)) p.tm = w; }   // 크루전: 자기 크루 쪽으로
  if (room.rc && room.rc.size) { const was = room.rc.old && room.rc.old.get(p.uid), w = [was, 0, 1].find(k => k !== undefined && sideN(room, k) < room.rc.size[k]); if (w !== undefined) p.tm = w; }   // 모험 대결 도중: 빈자리가 난 팀으로 (뛰던 사람은 원래 팀 먼저)
  room.players.push(p);
}
// 친구 전용 방: 다른 사람들이 올린 캐릭터 그림을 새로 온 사람에게
function sendSkins(ws, room) { if (room.ep) return; for (const q of everyone(room)) if (q.skimg && q.ws !== ws) send(ws, { t: 'skimg', id: q.id, d: q.skimg }); }
function dropSkins(room) { for (const q of everyone(room)) if (q.skimg) { q.skimg = ''; cast(room, { t: 'skimg', id: q.id, d: '' }); } }
function stopTimers(room) { clearTimeout(room.timer); clearTimeout(room.ghostT); clearInterval(room.tick); room.timer = room.tick = room.ghostT = null; }

// ── 대결 파티 ──
// 깜짝 카드: 첫 판은 그냥, 가운데 판은 60% 확률로 하나, 마지막 판은 승점 2배. 판단 게임에는 빨리 감기 · 거울을 쓰지 않는다 (생각할 시간 · 글자)
const BRAIN = new Set(['mole', 'rps', 'shape', 'order', 'stroop', 'odd', 'nback']);
const NOMIRROR = new Set([...BRAIN, 'stick', 'slap', 'potato', 'ddakji']);   // 오른쪽 위의 하트 · 횟수가 거울에서는 이름표에 가린다
const PROTO = 2;   // 화면(app.js)과 맞춘 대결 규칙 번호. 예전 화면이 섞인 방에서는 아이템 · 카드를 쉰다 (그 화면에는 안 보여서 불공평하다)
const PROTO_K = 4;   // 팀 대 팀 · 1:1 대표전을 아는 화면
const kindsOk = room => room.players.every(p => p.ws.user && p.ws.user.pv >= PROTO_K);
// 팀전 라운드의 종류: solo 각자 하기 · team 팀 대 팀 · duel 1:1 대표전 (room.kd = 1 | 2 | 4 를 더한 값). 골고루 섞고, 여러 판이면 마지막은 다 함께
function dealKinds(room) {
  const N = room.order.length, kd = room.kd || 7; if (!teamMode(room)) return room.order.map(() => 'solo');
  if (!kindsOk(room)) { if (kd !== 1) cast(room, { t: 'chat', sys: 1, msg: '예전 화면을 쓰는 친구가 있어서 이번에는 모두 "각자 하기"로 해요. 새로고침하면 줄다리기와 대표전도 나와요!' }); return room.order.map(() => 'solo'); }
  const on = ['solo', 'team', 'duel'].filter((k, i) => kd & (1 << i) && !(k === 'duel' && room.players.length <= 2)); if (!on.length) on.push('solo');   // 1:1 이면 대표전과 각자 하기가 같다
  const out = room.order.map((_, i) => on[i % on.length]);
  if (N > 1 && on.includes('team') && out[N - 1] !== 'team') { const j = out.lastIndexOf('team'); if (j >= 0) [out[j], out[N - 1]] = [out[N - 1], out[j]]; else out[N - 1] = 'team'; }
  return out;
}
const sideOf = (room, k) => room.players.filter(p => p.tm === k && !p.away);
// 대표 한 명: 투표면 표가 많은 사람, 돌아가며면 덜 나온 사람, 무작위면 아무나 (같으면 덜 나온 사람 → 아무나)
function pickRep(room, k) {
  const ms = sideOf(room, k), v = room.votes, w = p => room.rep === 'rand' ? 0 : (v && room.rep === 'vote' ? -1000 * [...v].filter(([a, b]) => b === p.id && ms.some(q => q.id === a)).length : 0) + (p.dn | 0);
  return ms.map(p => [p, w(p), Math.random()]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0])[0];
}
const PICK_MS = 9000;
function startPick(room) {
  stopTimers(room); room.state = 'pick'; room.votes = new Map(); room.pickEnd = Date.now() + PICK_MS; room.pickFast = false;
  castRoom(room); cast(room, pickMsg(room));
  room.timer = setTimeout(() => { room.picked = true; startRound(room); }, PICK_MS);
}
const pickMsg = room => ({ t: 'pick', ms: Math.max(0, room.pickEnd - Date.now()), n: room.n + 1, of: room.order.length, v: [...room.votes] });
// 응원 게이지: 응원하는 친구들이 누르면 찬다. 가득 차면 우리 대표에게 장난 아이템 (응원할 사람이 없는 팀은 저절로 찬다)
function cheerTick(room) {
  const t = Date.now() - room.rAt - INTRO_MS; if (t < 0 || t > room.rCap * 1000) return;
  let b;
  for (const k of [0, 1]) {
    if (!room.players.some(p => p.watch && p.tm === k && !p.away)) room.ch[k] += 1.25;
    if (room.ch[k] < 100) continue;
    const p = room.players.find(q => q.id === room.duel[k]), q = room.players.find(x => x.id === room.duel[1 - k]);
    if (!room.rItem) { room.ch[k] = 0; b = k; }
    else if (p && !p.done && !p.item && t > 3000 && t < room.rCap * 1000 - 4000 && q && !q.done) {
      const atk = BRAIN.has(room.rGame) ? ATTACKS.filter(a => a !== 'ink') : ATTACKS;
      p.item = !p.sh && Math.random() < 0.25 ? 'shield' : atk[Math.floor(Math.random() * atk.length)]; send(p.ws, { t: 'item', k: p.item }); room.ch[k] = 0; b = k;
    } else room.ch[k] = 100;
  }
  const c = room.ch.map(x => Math.floor(Math.min(100, x))), s = c.join(); if (s === room.chS && b === undefined) return;
  room.chS = s; cast(room, { t: 'ch', c, b });
}
const modern = room => room.players.every(p => p.ws.user && p.ws.user.pv >= PROTO);
function dealCards(room) {
  const N = room.order.length, out = room.order.map(() => ''); if (!room.card) return out;
  let bag = [];
  for (let i = 1; i < N; i++) {
    if (room.kinds && room.kinds[i] === 'team') { if (i === N - 1 && N >= 3 || Math.random() < 0.3) out[i] = 'x2'; continue; }   // 팀 대 팀에는 승점 2배만
    if (!room.sv && N >= 3 && i === N - 1) { out[i] = 'x2'; continue; }
    if (Math.random() > 0.6) continue;
    if (!bag.length) { bag = room.sv ? ['fast', 'mini', 'mirror', 'blind'] : ['x2', 'fast', 'mini', 'mirror', 'blind', 'chance']; for (let k = bag.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [bag[k], bag[j]] = [bag[j], bag[k]]; } }
    const g = room.order[i][0], at = bag.findIndex(c => !(c === 'fast' && BRAIN.has(g)) && !(c === 'mirror' && NOMIRROR.has(g)) && !(c === 'chance' && room.team));
    if (at >= 0) out[i] = bag.splice(at, 1)[0];
  }
  return out;
}
const lowTotal = room => Math.min(...room.players.filter(p => p.rp).map(p => p.total));   // 역전 찬스: 지금까지의 합계 꼴찌
// 장난 아이템: 시작 6초 뒤부터, 쓰고 10초가 지나면 또 하나. 먼저 끝난 사람도 받는다. 맞은 사람은 잠깐(8.5초) 다시 맞지 않는다
const ITEM_FIRST = 6000, ITEM_NEXT = 10000, ITEM_REST = 8500, ATTACKS = ['ink', 'shrink', 'sway', 'parade'];
const itemTargets = (room, p) => room.players.filter(q => q !== p && q.playing && !q.done && !q.away && !(room.team && q.tm === p.tm) && !(room.sv && !q.hp));
function itemTick(room) {
  if (room.duel) return cheerTick(room);
  if (!room.rItem || room.tp) return;
  const t = Date.now() - room.rAt - INTRO_MS; if (t < ITEM_FIRST || t > room.rCap * 1000 - 4000) return;
  const aim = p => p.playing && !p.done && !(room.sv && !p.hp);   // 장난을 맞을 수 있는 사람만 방패를 받는다 (유령 · 먼저 끝난 사람은 공격만)
  let top = null; for (const p of room.players) if (aim(p) && (!top || p.score > top.score)) top = p;
  const atk = BRAIN.has(room.rGame) ? ATTACKS.filter(k => k !== 'ink') : ATTACKS;   // 판단 게임: 먹물이 문제를 가리면 찍을 수밖에 없다
  for (const p of room.players) {
    if (!p.playing || p.away || p.item || t < p.itAt || !itemTargets(room, p).length) continue;
    p.item = aim(p) && !p.sh && Math.random() < (p === top ? 0.5 : 0.12) ? 'shield' : atk[Math.floor(Math.random() * atk.length)];   // 1등은 방패가 잘 나온다
    send(p.ws, { t: 'item', k: p.item });
  }
}
function startRound(room) {
  if (!rooms.has(room.code) || !room.players.length) return;
  if (room.sv && room.n > 0 && room.players.filter(p => p.hp > 0).length < 2) return endParty(room);   // 결과를 보는 사이 나가서 한 명만 남았다
  let [game, cap] = room.order[room.n], kind = (room.kinds && room.kinds[room.n]) || 'solo';
  if (kind !== 'solo' && (!teamMode(room) || !kindsOk(room) || [0, 1].some(k => !sideOf(room, k).length))) kind = 'solo';   // 한 팀이 비었으면 평소처럼
  if (kind === 'duel' && room.rep === 'vote' && !room.picked && [0, 1].some(k => sideOf(room, k).length > 1)) return startPick(room);
  room.picked = false; room.tp = null; room.duel = null; room.rKind = kind;
  if (kind === 'duel') { room.duel = [0, 1].map(k => { const p = pickRep(room, k); p.dn = (p.dn | 0) + 1; return p.id; }); cap = Math.min(cap, 40); room.ch = [0, 0]; room.chS = ''; }
  if (kind === 'team') {
    game = room.tgs[room.n % room.tgs.length]; cap = TeamPlay.LIST[game].cap;
    room.tp = TeamPlay.create(game, [0, 1].map(k => sideOf(room, k).sort((a, b) => a.slot - b.slot).map(p => p.id)));
  }
  room.votes = null;
  room.n++;
  room.state = 'play';
  room.seed = (Math.random() * 2147483647) | 0;
  for (const p of room.players) { p.playing = !room.duel || room.duel.includes(p.id); p.watch = !p.playing; p.done = false; p.score = 0; p.a = 0; p.b = 0; p.dead = false; p.item = ''; p.sh = false; p.imm = 0; p.itAt = ITEM_FIRST; }
  let card = (room.cards && room.cards[room.n - 1]) || '';
  if (card === 'chance') { const low = lowTotal(room); if (room.players.length < 3 || room.players.every(p => !p.rp || p.total === low)) card = 'x2'; }   // 모두 같은 점수면 뜻이 없다
  const ok = modern(room); if (!ok && card !== 'x2') card = '';
  room.rCard = card; room.rLow = card === 'chance' ? lowTotal(room) : null; room.rCap = cap; room.rItem = room.item && ok && room.players.length > 1 && !room.tp; room.rCut = room.sv ? svCut(room) : 0;
  castRoom(room);
  room.lastRound = { t: 'round', n: room.n, of: room.order.length, game, seed: room.seed, kind, duel: room.duel || undefined, lu: room.tp ? room.tp.teams : undefined, delay: INTRO_MS, cap, card, item: !!room.rItem, cut: room.rCut || undefined, low: card === 'chance' ? room.players.filter(p => p.rp && p.total === room.rLow).map(p => p.id) : undefined, wait: INTRO_MS + cap * 1000 + 2500 };
  cast(room, room.lastRound);
  stopTimers(room);
  room.rAt = Date.now(); room.rGame = game;
  room.timer = setTimeout(() => endRound(room, true), INTRO_MS + cap * 1000 + 2500);
  room.lastSts = '';
  room.tick = setInterval(() => {
    itemTick(room);
    if (room.tp) {
      const tp = room.tp, on = id => room.players.some(p => p.id === id && p.playing && !p.away), m = TeamPlay.step(tp, (Date.now() - room.rAt - INTRO_MS) / 1000, on);
      if (m) { if (tp.win !== null) m.w = tp.win; cast(room, m); }
      if (tp.win !== null && !room.ghostT) room.ghostT = setTimeout(() => endRound(room), 2200);
      return;
    }
    const s = JSON.stringify({ t: 'sts', p: room.players.filter(p => p.playing).map(p => [p.id, p.score, p.a, p.b, p.dead ? 1 : 0]) });
    if (s === room.lastSts) return;
    room.lastSts = s;
    for (const p of everyone(room)) if (p.ws.readyState === 1) p.ws.send(s);
  }, 100);
}
function checkAllDone(room) {
  if (room.state !== 'play') return;
  if (room.tp) return;
  const ps = room.players.filter(p => p.playing);
  if (room.duel && !ps.length) return endRound(room);   // 두 대표가 다 나갔다
  if (ps.length && ps.every(p => p.done)) return endRound(room);
  // 서바이벌: 살아 있는 사람이 다 끝나면 유령은 4초만 더 기다린다 (시간제 게임은 유령도 거의 같이 끝난다)
  const live = room.sv ? ps.filter(p => p.hp > 0) : [];
  if (live.length && live.every(p => p.done) && !room.ghostT) room.ghostT = setTimeout(() => endRound(room), 4000);
}
function endRound(room, timedOut) {
  if (room.state !== 'play') return;
  stopTimers(room);
  if (room.rKind && room.rKind !== 'solo') return endSide(room);
  room.sn = (room.sn | 0) + 1;
  const ps = room.players.filter(p => p.playing).sort((x, y) => y.score - x.score);
  for (const p of ps) p.rp = (p.rp | 0) + 1;
  notePartyStat('', room.rGame, ps.length, !!timedOut, Date.now() - (room.rAt || Date.now()) - INTRO_MS);
  let rk = 0, prev = null;
  const rows = ps.map((p, i) => {
    if (p.score !== prev) { rk = i; prev = p.score; }
    const pts = (PTS[rk] || 1) * (room.rCard === 'x2' || (room.rCard === 'chance' && p.rp > 1 && p.total === room.rLow) ? 2 : 1);
    p.total += pts; (p.rks || (p.rks = [])).push(rk + 1);
    return { id: p.id, score: p.score, rank: rk + 1, pts, total: p.total, tm: p.tm };
  });
  for (const p of ps) (p.pl || (p.pl = [])).push(1 + ps.filter(q => q.total > p.total).length);   // 이 판까지의 종합 순위 (역전왕)
  if (room.sv) survive(room, ps, rows);
  // 팀전 (청팀 · 백팀): 팀원 승점을 더한다. 인원이 다르면 적은 팀의 합을 큰 팀 인원에 맞춰 늘린다. 팀마다 가장 잘한 친구도 알려 준다
  let teams = null;
  if (room.team) {
    const big = Math.max(1, ...[0, 1].map(k => ps.filter(p => p.tm === k).length));
    teams = [0, 1].map(k => {
      const ms = ps.filter(p => p.tm === k), raw = rows.filter(r => r.tm === k).reduce((a, r) => a + r.pts, 0);
      const pts = ms.length ? Math.round(raw * big / ms.length) : 0;
      room.tt[k] += pts;
      return { n: ms.length, raw, pts, total: room.tt[k], sum: ms.reduce((a, p) => a + p.score, 0), best: ms.length ? { id: ms[0].id, score: ms[0].score } : null };
    });
  }
  closeRound(room, rows, teams, teams && teams[0].pts !== teams[1].pts ? (teams[0].pts > teams[1].pts ? 0 : 1) : -1);
}
// 라운드 마무리: 이긴 팀의 승수 · 결과 알리기 · 다음 라운드로
function closeRound(room, rows, teams, win) {
  if (teams) { if (win >= 0) room.tw[win]++; teams.forEach((t, k) => { t.w = room.tw[k]; }); }
  if (room.sv && room.players.filter(p => p.hp > 0).length <= 1) room.order.length = room.n;   // 한 명만 남으면 바로 끝
  const last = room.n >= room.order.length;
  room.state = last ? 'final' : 'result';
  if (last) notePartyStat('f');
  room.lastResult = { t: 'result', n: room.n, of: room.order.length, rows, last, next: RESULT_MS, teams, game: room.rGame, kind: room.rKind || 'solo', win: teams ? win : undefined, card: room.rCard || '', sv: !!room.sv, aw: last ? awards(room) : undefined };
  cast(room, room.lastResult);
  castRoom(room);
  if (!last) room.timer = setTimeout(() => startRound(room), RESULT_MS);
}

// 팀 대 팀 · 1:1 대표전의 결과: 이긴 팀은 한 사람에 9점, 진 팀은 6점(비기면 7점)씩. 인원이 다르면 큰 팀에 맞춘다. 가장 활약한 사람은 자기 승점에 +3
function endSide(room) {
  const tp = room.tp, all = room.players.filter(p => p.playing || p.watch), n = [0, 1].map(k => all.filter(p => p.tm === k).length), big = Math.max(1, ...n), dbl = room.rCard === 'x2' ? 2 : 1;
  let win, ms = all;
  if (tp) { win = TeamPlay.finish(tp); for (const p of all) p.score = TeamPlay.score(tp, p.id); }
  else { const s = room.duel.map(id => { const p = all.find(q => q.id === id); return p ? p.score : -1; }); win = s[0] === s[1] ? -1 : s[0] > s[1] ? 0 : 1; ms = all.filter(p => room.duel.includes(p.id)); }
  const pts = k => (win < 0 ? 7 : win === k ? 9 : 6) * dbl, best = [0, 1].map(k => ms.filter(p => p.tm === k).sort((a, b) => b.score - a.score)[0]);
  const star = p => p === best[p.tm] && p.score > 0 && (tp ? true : win === p.tm);
  const gain = new Map(all.map(p => [p, pts(p.tm) + (star(p) ? 3 * dbl : 0)]));
  for (const p of all) { p.total += gain.get(p); p.rp = (p.rp | 0) + 1; }
  for (const p of all) (p.pl || (p.pl = [])).push(1 + all.filter(q => q.total > p.total).length);
  const rows = ms.sort((a, b) => b.score - a.score).map((p, i, l) => ({ id: p.id, score: p.score, rank: 1 + l.filter(q => q.score > p.score).length, pts: gain.get(p), total: p.total, tm: p.tm }));
  const teams = [0, 1].map(k => { const v = n[k] ? pts(k) * big : 0; room.tt[k] += v; return { n: n[k], raw: v, pts: v, total: room.tt[k], sum: 0, sub: tp ? TeamPlay.sub(tp, k) : '', best: best[k] ? { id: best[k].id, score: best[k].score } : null }; });
  if (!stats.party) stats.party = partyRow(); stats.party.o[tp ? 'tg' : 'dl'] = (stats.party.o[tp ? 'tg' : 'dl'] | 0) + 1;
  closeRound(room, rows, teams, win);
}

// 라운드 사이에 파티가 끝났을 때 (서바이벌에서 한 명만 남음): 새 라운드 없이 바로 최종 순위로
function endParty(room) {
  stopTimers(room); room.order.length = room.n; room.state = 'final'; notePartyStat('f');
  room.lastResult = Object.assign({}, room.lastResult, { of: room.n, last: true, aw: awards(room) });
  castRoom(room); cast(room, { t: 'final', aw: room.lastResult.aw });
}
// 서바이벌 하트: 정한 라운드 안에 한 명이 남을 수 있게 사람 · 라운드 수로 정한다
const svHearts = (n, r) => n <= 2 ? Math.min(3, Math.ceil(r / 2)) : n === 3 ? (r <= 5 ? 2 : 3) : Math.max(1, Math.min(3, Math.round(r * n / 3 / (n - 1))));
// 이번 판에 하트를 잃는 사람 수: 남은 라운드에 맞춰 1명 ~ 살아 있는 사람의 절반. 마지막 판은 1등만 하트를 지킨다
function svCut(room) {
  const hs = room.players.filter(p => p.hp > 0).map(p => p.hp), need = hs.reduce((a, b) => a + b, 0) - Math.max(0, ...hs);
  if (room.n >= room.order.length) return Math.max(1, hs.length - 1);
  return Math.max(1, Math.min(hs.length >> 1, Math.ceil(need / Math.max(1, room.order.length - room.n + 1))));
}
// 서바이벌: 뒤에서 rCut명이 하트를 잃는다. 꼴찌와 같은 점수는 함께 잃고, 그 위의 동점은 정한 수를 넘기면 봐준다. 가장 높은 점수는 잃지 않는다
// 하트가 없으면 유령이 되어 함께 하고, 유령이 혼자 1등을 하면 한 번 부활한다 (마지막 판 빼고)
function survive(room, ps, rows) {
  const live = ps.filter(p => p.hp > 0), row = p => rows.find(r => r.id === p.id);
  if (live.length >= 2) {
    const k = room.rCut || 1, top = live[0].score, g = ps[0], ghost = !g.hp && !g.back && g.score > ps[1].score ? g : null, hit = [];
    for (let i = live.length; i > 0 && hit.length < k;) {
      const s = live[i - 1].score, same = live.filter(p => p.score === s);
      if (s === top || (hit.length && hit.length + same.length > k)) break;
      hit.push(...same); i -= same.length;
    }
    for (const p of hit) { p.hp--; row(p).ev = p.hp ? 'lose' : 'out'; if (!p.hp) p.oa = room.n; }
    if (ghost && room.n < room.order.length && room.players.filter(p => p.hp > 0).length >= 2) { ghost.hp = 1; ghost.oa = 0; ghost.back = true; row(ghost).ev = 'back'; }
  }
  for (const r of rows) { const p = room.players.find(q => q.id === r.id); r.hp = p ? p.hp : 0; }
}
// 마지막 시상: 한 사람에 하나씩, 많아야 네 개 (1등은 이미 축하받으므로 다른 사람을 먼저 본다)
function awards(room) {
  const ps = room.players.filter(p => p.rp), out = [], has = new Set(); if (ps.length < 2) return out;
  const place = p => 1 + ps.filter(q => q.total > p.total).length;
  const give = (k, val, min) => {
    const mx = Math.max(...ps.map(val)); if (mx < min) return;
    const c = ps.filter(p => !has.has(p.id) && val(p) === mx).sort((a, b) => place(b) - place(a))[0];   // 정말 가장 많이 한 사람만. 그 사람이 이미 다른 상을 받았으면 건너뛴다
    if (c && out.length < 4) { has.add(c.id); out.push({ k, id: c.id, n: val(c) }); }
  };
  if (!room.sv) give('up', p => p.pl && p.pl.length >= 3 ? Math.max(...p.pl.slice(0, -1)) - p.pl[p.pl.length - 1] : 0, 2);
  give('prank', p => p.hits | 0, 2);
  give('second', p => (p.rks || []).filter(r => r === 2).length, 2);
  if (ps.length >= 5) give('steady', p => p.rks && p.rks.length >= 3 && p.rks.length === room.sn && p.rks.every(r => r <= 3) ? 1 : 0, 1);
  give('star', p => p.got | 0, 2);
  return out;
}

// ── 협동 모험 (서버가 물리를 돌리고 30Hz로 상태를 보낸다) ──
function coopStage(room, stage) {
  if (!rooms.has(room.code) || !room.players.length) return;
  stopTimers(room);
  room.state = 'coop'; room.stage = stage;
  for (const p of room.players) p.playing = true;
  room.sim = Coop.createSim(stage, room.players.map(p => p.id));
  room.acc = 0; room.last = Date.now(); room.snapKey = ''; room.snapAt = 0;
  noteCoopStat(stage, 's');
  castRoom(room);
  cast(room, cstageMsg(room));
}
function cstageMsg(room) {
  const [a, b] = coopRange(room.crun | 0);
  return { t: 'cstage', stage: room.stage, from: a, of: b - a, ct: room.crun | 0, n: room.sim.n || room.players.length, name: room.sim.L.name, hint: room.sim.L.hint, total: Math.round(room.cticks * 1000 / 60) };
}
function coopTick() {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.state === 'race') { try { Race.tick(room, now); } catch (e) { console.error(e); toLobby(room); } continue; }
    if (room.state !== 'coop' || !room.sim) continue;
    room.acc += Math.min(250, now - room.last); room.last = now;
    let n = 0;
    while (room.acc >= 1000 / 60 && n < 8) {
      room.acc -= 1000 / 60; n++;
      Coop.step(room.sim);
      if (room.sim.tick % 3 === 0 || room.sim.cleared || room.sim.ev.length) sendSnap(room);
      if (room.sim.cleared) { coopClear(room); break; }
    }
  }
}
setInterval(coopTick, 8);
function sendSnap(room) {
  const sim = room.sim, now = Date.now(), s = Coop.snapshot(sim);
  const key = JSON.stringify([s.p, s.e, s.d]);
  if (key === room.snapKey && !s.ev.length && !sim.cleared && now - room.snapAt < 500) return;   // 그대로면 건너뛴다
  room.snapKey = key; room.snapAt = now;
  s.t = 'cs'; cast(room, s);
}
function coopClear(room) {
  const sim = room.sim, ms = Math.round(sim.tick * 1000 / 60);
  room.cticks += sim.tick; room.cdeaths += sim.deaths; room.sim = null;
  noteCoopStat(room.stage, 'c', sim, room.players.length);
  const ct = room.crun | 0, [a, b] = coopRange(ct), last = room.stage + 1 >= b, total = Math.round(room.cticks * 1000 / 60);
  room.state = last ? 'coopend' : 'coopclear';
  cast(room, { t: 'cclear', stage: room.stage, from: a, of: b - a, ct, ms, total, last });
  if (!last) { room.timer = setTimeout(() => coopStage(room, room.stage + 1), CLEAR_MS); castRoom(room); return; }
  if (ct) { // 테마 하나만 한 판: 테마별 기록에만 올린다 (50스테이지 랭킹과 따로)
    const w = Coop.WORLDS[ct - 1], list = cthList(w.id);
    const e = { names: room.players.map(p => p.name), uids: room.players.map(p => p.uid).filter(Boolean), n: room.players.length, ms: total, deaths: room.cdeaths, at: Date.now(), st: b - a };
    list.push(e); list.sort(cthCmp); if (list.length > CTH_KEEP) list.length = CTH_KEEP;
    saveRank();
    castRoom(room);
    room.lastCend = { t: 'cend', ct, wid: w.id, ms: total, deaths: room.cdeaths, place: list.indexOf(e) + 1, of: list.length, n: e.n };
    cast(room, room.lastCend);
    pushBoards(['coop']);
    return;
  }
  const entry = { names: room.players.map(p => p.name), uids: room.players.map(p => p.uid).filter(Boolean), n: room.players.length, ms: total, deaths: room.cdeaths, at: Date.now(), st: Coop.COUNT };
  rank.coop.push(entry);
  rank.coop.sort(coopCmp);
  if (rank.coop.length > 200) rank.coop.length = 200;
  const now = coopNow(), place = now.indexOf(entry) + 1;
  noteCoop(entry);
  saveRank();
  castRoom(room);
  room.lastCend = { t: 'cend', ms: total, deaths: room.cdeaths, place, of: now.length, n: entry.n };
  cast(room, room.lastCend);
  pushBoards(['coop']);
  if (place >= 1 && place <= 10) castAll({ t: 'news', kind: 'coop', name: entry.names.slice(0, 3).join('·') + (entry.n > 3 ? ' 외 ' + (entry.n - 3) + '명' : ''), ms: total, place });
}

function toLobby(room) {
  stopTimers(room);
  if (room.state === 'coop' && room.sim) noteCoopStat(room.stage, 'q');
  if (room.state === 'play' || room.state === 'result' || room.state === 'pick') notePartyStat('q');
  room.state = 'lobby'; room.tp = room.duel = room.votes = null; room.rKind = 'solo'; room.picked = false; room.n = 0; room.order = []; room.sim = null; room.rc = null; room.tt = [0, 0];
  for (const p of room.players) { p.total = 0; p.playing = p.watch = false; p.done = false; }
  autoSeat(room, 2);
  castRoom(room);
}
// 연결이 끊기면 바로 내보내지 않고 15초 기다린다 (휴대폰 신호가 잠깐 끊기는 경우). 그 안에 다시 연결하면 그대로 복귀.
const AWAY_MS = +process.env.PYONG_AWAY_MS || 15000;
// 모험 대결: 두 팀이 같은 맵을 동시에 (race.js)
const Race = require('./race.js')({
  cast, castRoom, send, stopTimers, awayMs: AWAY_MS, alive: room => rooms.has(room.code),
  note: k => { if (!stats.party) stats.party = partyRow(); stats.party.o[k] = (stats.party.o[k] | 0) + 1; statsDirty = true; if (!statsT) statsT = setTimeout(statsSave, STAT_SAVE); },
});
const heir = room => room.players.find(q => !q.away) || room.specs.find(q => !q.away) || room.players[0] || room.specs[0];   // 다음 방장
function goAway(ws) {
  const room = ws.room, p = ws.player;
  if (!room || !p || !rooms.has(room.code)) return leave(ws);
  p.away = Date.now();
  if (room.sim) Coop.setInput(room.sim, p.id, {});
  if (room.host === p.id) { const n = heir(room); if (!room.hostBack) room.hostBack = p.id; if (n && !n.away) room.host = n.id; }   // 방장이 끊기면 바로 다음 사람에게 (돌아오면 되돌려 준다)
  if (room.rc && !p.spec) Race.onAway(room, p);
  clearTimeout(p.awayT);
  p.awayT = setTimeout(() => { if (p.away && p.ws === ws) leave(ws); }, AWAY_MS);
  castRoom(room);
}
function leave(ws) {
  const room = ws.room, p = ws.player;
  if (!room || !p) return;
  ws.room = ws.player = null;
  clearTimeout(p.awayT); p.away = 0;
  room.players = room.players.filter(q => q !== p); room.specs = room.specs.filter(q => q !== p);
  if (!everyone(room).length) { if (room.state === 'coop' && room.sim) noteCoopStat(room.stage, 'q'); if (room.state === 'play' || room.state === 'result' || room.state === 'pick') notePartyStat('q'); stopTimers(room); rooms.delete(room.code); markList(); return; }
  if (room.host === p.id) room.host = heir(room).id;
  if (room.hostBack === p.id) { room.hostBack = 0; room.hostU = p.uid; }
  if (p.spec) return castRoom(room);
  if (!room.players.length) return toLobby(room);   // 관전석만 남았다
  if (room.sim) Coop.removePlayer(room.sim, p.id);
  if (room.rc) Race.onLeave(room, p);
  castRoom(room);
  checkAllDone(room);
}

function catchUp(room, ws) {
  if (room.state === 'coop' && room.sim) send(ws, cstageMsg(room));
  else if (room.state === 'pick') send(ws, pickMsg(room));
  else if (room.state === 'play' && room.lastRound) { const el = Date.now() - room.rAt; send(ws, Object.assign({}, room.lastRound, { delay: Math.max(600, INTRO_MS - el), wait: Math.max(1000, room.lastRound.wait - el), late: 1, el: Math.max(0, el - INTRO_MS) })); room.lastSts = ''; }
  else if ((room.state === 'result' || room.state === 'final') && room.lastResult) send(ws, room.lastResult);
  else if (room.state === 'coopend' && room.lastCend) send(ws, room.lastCend);
}

const HANDLERS = {
  hello(ws, m) {
    const uid = /^[a-z0-9]{8,32}$/.test(String(m.uid)) ? String(m.uid) : '';
    ws.user = { uid, name: cleanName(m.name), ci: ((m.ci | 0) % NCHAR + NCHAR) % NCHAR, sk: cleanSk(m.sk), pv: m.pv | 0 };
    const rsk = rankSk(ws.user.sk);
    if (uid) { // 닉네임·캐릭터를 바꾸면 랭킹에도 반영
      let changed = false;
      for (const tbl of Object.values(rank.solo)) { const e = tbl[uid]; if (e && (e.name !== ws.user.name || e.ci !== ws.user.ci || e.sk !== rsk)) { e.name = ws.user.name; e.ci = ws.user.ci; e.sk = rsk; changed = true; } }
      const p = players[uid];
      if (p && (p.name !== ws.user.name || p.ci !== ws.user.ci || (p.sk || '') !== (rsk || ''))) { p.name = ws.user.name; p.ci = ws.user.ci; p.sk = rsk || ''; markP(uid); changed = true; }
      if (changed) { saveRank(); pushBoards(['total', ...Object.keys(rank.solo)]); }
      // 서버에 보관된 내 개인 기록을 돌려준다 (기기 쪽 기록이 지워졌거나 낮아졌을 때 되살리려고)
      if (p && (Object.keys(p.best).length || p.ach || p.st)) send(ws, { t: 'mine', best: p.best, ach: p.ach || {}, st: p.st || {} });
    }
    if (ws.player && ws.room && ws.room.state === 'lobby') {
      const p = ws.player; p.name = ws.user.name;
      if (p.sk !== ws.user.sk) { p.sk = ws.user.sk; if (p.skimg) { p.skimg = ''; cast(ws.room, { t: 'skimg', id: p.id, d: '' }); } }
      castRoom(ws.room);
    }
    send(ws, { t: 'online', n: wss.clients.size });
    send(ws, { t: 'daily', day: daily().day, game: daily().game });
  },
  sub(ws, m) {
    const b = String(m.board || '');
    ws.sub = /^[a-z]{2,12}$/.test(b) ? b : null;
    sendBoard(ws);
  },
  unsub(ws) { ws.sub = null; },
  // 업적·누적 기록 보관 (기기를 바꾸거나 기록이 지워져도 이어지게)
  ach(ws, m) {
    const u = ws.user, now = Date.now();
    if (!u || !u.uid || now - (ws.achAt || 0) < 1500) return;
    ws.achAt = now;
    const p = person(u.uid); if (!p) return;
    if (mergeAch(p, m.ach, m.st)) { if (!p.name) p.name = u.name; markP(u.uid); saveFiles(); for (const st of STORES) storeSoon(st, 5000); }
  },
  // 기록 되살리기: 서버 기록이 지워졌을 때 각자 기기에 남아 있는 최고 기록을 받아 랭킹을 다시 채운다 (조용히, 알림 없이)
  sync(ws, m) {
    const u = ws.user, best = m.best;
    if (!u || !u.uid || !best || typeof best !== 'object' || (ws.syncN = (ws.syncN | 0) + 1) > 3) return;
    const touched = []; let pTouched = false;
    for (const [game, v] of Object.entries(best).slice(0, 40)) {
      const sc = v | 0;
      if (!okGame(game) || sc <= 0 || sc > 1e7) continue;
      if ((players[u.uid] ? players[u.uid].best[game] | 0 : 0) < sc) { notePersonal(u, game, sc); pTouched = true; }
      let tbl = rank.solo[game];
      if (!tbl) { if (Object.keys(rank.solo).length >= MAX_GAME_TABLES) continue; tbl = rank.solo[game] = {}; }
      const prev = tbl[u.uid];
      if (prev && prev.score >= sc) continue;
      tbl[u.uid] = { name: u.name, ci: u.ci, sk: rankSk(u.sk), score: sc, at: Date.now() };
      trimSolo(game);
      touched.push(game);
    }
    if (touched.length || pTouched) saveRank();
    if (touched.length) { pushBoards([...touched, 'total']); send(ws, { t: 'synced', n: touched.length }); }
  },
  // 혼자 하기 한 판 끝 → 난이도 점검용 통계 (점수만, 누구인지는 남기지 않는다)
  play(ws, m) {
    const now = Date.now(), game = String(m.game), sc = m.score | 0;
    if (now - (ws.playAt || 0) < 2000 || !okGame(game) || sc < 0 || sc > 1e7) return;
    ws.playAt = now;
    if (m.quit) return noteQuit(game, !!m.casual);
    notePlay(game, sc, !!m.casual, m.k === 1);
  },
  score(ws, m) {
    const u = ws.user; if (!u || !u.uid) return;
    const game = String(m.game), sc = m.score | 0;
    if (!okGame(game) || sc <= 0 || sc > 1e7) return;
    if ((players[u.uid] ? players[u.uid].best[game] | 0 : 0) < sc) { notePersonal(u, game, sc); saveRank(); }
    let dplace = 0;
    const D = daily();
    if (game === D.game) { // 오늘의 게임이면 오늘의 도전 랭킹에도
      const e = D.tbl[u.uid];
      if (!e || e.score < sc) {
        D.tbl[u.uid] = { name: u.name, ci: u.ci, sk: rankSk(u.sk), score: sc, at: Date.now() };
        const all = dailyAll();
        if (all.length > 1000) for (const r of all.slice(1000)) delete D.tbl[r.uid];
        dplace = all.findIndex(r => r.uid === u.uid) + 1;
        saveRank(); pushBoards(['daily']);
        if (dplace === 1) castAll({ t: 'news', kind: 'daily', name: u.name, game, score: sc, place: 1 });
      } else dplace = dailyAll().findIndex(r => r.uid === u.uid) + 1;
    }
    let tbl = rank.solo[game];
    if (!tbl) { if (Object.keys(rank.solo).length >= MAX_GAME_TABLES) return; tbl = rank.solo[game] = {}; }
    const prev = tbl[u.uid];
    if (prev && prev.score >= sc) return send(ws, { t: 'myrank', game, place: soloAll(game).findIndex(r => r.uid === u.uid) + 1, best: prev.score, daily: dplace });
    tbl[u.uid] = { name: u.name, ci: u.ci, sk: rankSk(u.sk), score: sc, at: Date.now() };
    const all = soloAll(game);
    if (all.length > 500) for (const r of all.slice(500)) delete tbl[r.uid];
    const place = all.findIndex(r => r.uid === u.uid) + 1;
    saveRank();
    send(ws, { t: 'myrank', game, place, best: sc, fresh: true, daily: dplace });
    pushBoards([game, 'total']);
    if (place <= 10) castAll({ t: 'news', kind: 'solo', name: u.name, game, score: sc, place });
  },
  create(ws, m) {
    if (ws.room) leave(ws);
    if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'err', msg: '방이 꽉 찼어요 (최대 ' + MAX_ROOMS + '개). 공개 방에 참가하거나 잠시 뒤에 다시 만들어 주세요.' });
    const code = mkCode(), u = ws.user || { name: '손님' };
    const room = { code, pub: !!(m && m.pub), ep: !!(m && m.pub), title: u.name + ' 님의 방', state: 'lobby', host: 0, mode: 'coop', rounds: 5, team: false, sv: false, item: true, card: true, tt: [0, 0], players: [], specs: [], order: [], n: 0, seed: 0, timer: null, tick: null, sim: null, stage: 0, cticks: 0, cdeaths: 0, acc: 0, last: 0 };
    room.pw = room.pub ? cleanPw(m && m.pw) : '';
    rooms.set(code, room);
    ws.listing = false;
    addPlayer(room, ws);
  },
  // 공개 방 목록 보기 / 그만 보기
  rooms(ws, m) { ws.listing = !!m.on; if (ws.listing) send(ws, roomList()); },
  // 빠른 참가: 사람이 가장 많은(가득 차지 않은) 공개 대기실로, 없으면 공개 방을 새로 만든다
  quick(ws) {
    let best = null;
    const uid = (ws.user && ws.user.uid) || 'none';
    for (const r of rooms.values()) if (r.pub && !r.pw && r.state === 'lobby' && (r.players.length || r.specs.length) && r.players.length < roomMax(r) && !(r.ban && r.ban.has(uid)) && (!best || r.players.length > best.players.length)) best = r;
    if (best) return HANDLERS.join(ws, { code: best.code });
    HANDLERS.create(ws, { pub: true });
  },
  join(ws, m) {
    const room = rooms.get(String(m.code || '').trim().toUpperCase()); if (room && ws.room === room) return;
    if (ws.room) leave(ws);
    if (!room) return send(ws, { t: 'err', msg: '그런 방이 없어요. 초대 코드를 확인해 주세요.' });
    if (room.ban && ws.user && room.ban.has(ws.user.uid || 'none')) return send(ws, { t: 'err', msg: '방장이 내보낸 방이라 다시 들어갈 수 없어요.' });
    // 새로고침하고 다시 들어온 친구: 방금 끊긴 자기 자리가 아직 있으면 그 자리로
    const uid = ws.user && ws.user.uid, back = uid && everyone(room).find(q => q.away && q.uid === uid);
    if (back) { back.key = newKey(); back.voice = false; return HANDLERS.rejoin(ws, { code: room.code, id: back.id, key: back.key, rn: 0 }); }   // 새 열쇠: 옛 탭이 살아나도 자리를 다시 뺏지 않는다
    const nu = !!(ws.user && ws.user.pv >= SPEC_PV), mid = !!room.rc, busy = mid && [0, 1].every(k => sideN(room, k) >= room.rc.size[k]), full = room.players.length >= roomMax(room) || busy;
    if (room.rc && !nu) return send(ws, { t: 'err', msg: '모험 대결을 하고 있는 방이에요. 화면을 새로고침한 뒤 다시 들어와 주세요!' });
    if (full && (!nu || room.specs.length >= SPEC_MAX)) return send(ws, { t: 'err', msg: busy ? '지금 대결 중이고 관전석도 다 찼어요. 조금 뒤에 다시 와 주세요!' : roomMax(room) < MAX ? '이 방은 ' + room.ts + ':' + room.ts + ' 팀전이라 ' + roomMax(room) + '명이 다 찼어요.' : '방이 가득 찼어요. (최대 12명)' });
    if (room.pw) {
      const now = Date.now(), pw = cleanPw(m.pw), ask = bad => send(ws, ws.user && ws.user.pv >= 3 ? { t: 'needpw', code: room.code, bad } : { t: 'err', msg: '비밀번호 방이에요. 화면을 새로고침한 뒤 다시 들어와 주세요.' });
      if (!pw) return ask(0);
      if (!room.pwT || now - room.pwT > 60000) { room.pwT = now; room.pwN = 0; }
      if (ws.pwN >= 5 && now - ws.pwAt < 30000 || room.pwN >= 40) return ask(2);   // 마구 넣어 보기 막기: 한 사람 5번 틀리면 30초, 방 전체 1분에 40번
      if (pw !== room.pw) { if (now - (ws.pwAt || 0) > 30000) ws.pwN = 0; ws.pwN = (ws.pwN | 0) + 1; ws.pwAt = now; room.pwN++; return ask(1); }
      ws.pwN = 0;
    }
    ws.listing = false;
    addPlayer(room, ws, full); ws.player.auto = !full ? 0 : room.state === 'lobby' ? 1 : room.state === 'raceend' ? 2 : 0;   // 1 자리가 늘면 · 2 다음 경기부터 게임 자리로
    if (full) send(ws, { t: 'spec', full: busy ? 0 : 1 });
    if (room.rc) return Race.sync(room, ws);
    if (full) return catchUp(room, ws);
    if (room.state === 'coop' && room.sim) { // 협동 중에 들어오면 바로 합류
      ws.player.playing = true; Coop.addPlayer(room.sim, ws.player.id);
      castRoom(room);
      send(ws, cstageMsg(room));
    }
  },
  // 친구 전용 방에서 내 캐릭터 그림 나누기 (빈 글자 = 지우기)
  skimg(ws, m) {
    const room = ws.room, p = ws.player; if (!room || !p) return;
    const d = typeof m.d === 'string' ? m.d : '';
    if (d && (room.ep || !String(p.sk).startsWith('u:') || d.length > SKIMG_MAX || !SKIMG_RE.test(d))) return;
    if (d === p.skimg || (p.skimgN = (p.skimgN || 0) + 1) > 40) return;   // 너무 자주 바꾸지 않게
    p.skimg = d;
    cast(room, { t: 'skimg', id: p.id, d });
  },
  char(ws, m) {
    const room = ws.room; if (!room || room.state !== 'lobby') return;
    ws.player.ci = freeChar(room, m.ci, ws.player.id);
    castRoom(room);
  },
  cfg(ws, m) {
    const room = ws.room; if (!room || room.host !== ws.player.id || room.state !== 'lobby') return;
    const r = m.rounds | 0, cap0 = roomMax(room);
    if (r >= 1 && r <= 20) room.rounds = r;
    if (m.mode === 'coop' || m.mode === 'party' || m.mode === 'race') { room.mode = m.mode; if (m.mode === 'race' && room.ts === undefined) room.ts = freeTs(room); }
    if ([1, 3, 5, 7].includes(m.ro)) room.ro = m.ro;           // 모험 대결: 몇 판(1 · 3판 2선승 · 5판 3선승 · 7판 4선승)
    if ([3, 5, 8].includes(m.rl)) room.rl = m.rl;              // 한 세트 제한 시간(분)
    if (m.rm === 'rand' || m.rm === 'loser') room.rm = m.rm;   // 다음 맵: 무작위 · 진 팀이 고르기
    if (Number.isInteger(m.rw) && m.rw >= 0 && m.rw <= Race.ALL_W) room.rw = m.rw === Race.ALL_W ? 0 : m.rw;   // 나올 테마 (0 = 전부)
    if (typeof m.pub === 'boolean') { room.pub = m.pub; if (!m.pub) room.pw = ''; if (room.pub) { room.ep = true; dropSkins(room); } }
    if (typeof m.pw === 'string') { room.pw = cleanPw(m.pw); if (room.pw) { room.pub = room.ep = true; dropSkins(room); } }   // 비밀번호 방은 목록에 보인다
    if (typeof m.team === 'boolean') { room.team = m.team; if (m.team) { room.sv = false; if (room.ts === undefined) room.ts = freeTs(room); } }
    if (typeof m.sv === 'boolean') { room.sv = m.sv; if (m.sv) room.team = false; }
    if (Number.isInteger(m.kd) && m.kd >= 1 && m.kd <= 7) room.kd = m.kd;
    if (['turn', 'vote', 'rand'].includes(m.rep)) room.rep = m.rep;
    if (typeof m.item === 'boolean') room.item = m.item;
    if (typeof m.card === 'boolean') room.card = m.card;
    if (Number.isInteger(m.ct) && m.ct >= 0 && m.ct <= Coop.WORLDS.length) room.ct = m.ct;
    if (Number.isInteger(m.ts) && (m.ts === 0 || (m.ts >= 2 && m.ts <= 6))) {
      if (m.ts && room.players.length > m.ts * 2) return send(ws, { t: 'err', msg: '지금 ' + room.players.length + '명이라 ' + m.ts + ':' + m.ts + '는 고를 수 없어요.' });
      room.ts = m.ts;
    }
    if (m.tk === 'color') room.tk = 'color';
    if (m.tk === 'crew') { room.tk = 'crew'; if (!room.tc) room.tc = crewDefault(room); if (room.tc.length < 2) { room.tk = 'color'; room.tc = null; } crewSides(room); }
    if (Array.isArray(m.tc) && room.tc && (m.tc[0] === 0 || m.tc[0] === 1)) { // [자리, 크루]: 반대편 크루를 고르면 서로 바꾼다
      const k = m.tc[0], c = cleanCrew(m.tc[1]);
      if (c) { if (room.tc[1 - k] === c) room.tc[1 - k] = room.tc[k]; room.tc[k] = c; crewSides(room); }
    }
    fitTeam(room);
    if (roomMax(room) > cap0) autoSeat(room);   // 자리가 늘었다
    if (m.pool === null) room.pool = null;
    else if (Array.isArray(m.pool)) { const l = [...new Set(m.pool.map(String))].filter(g => GAME_LIST.includes(g)); if (l.length >= 2) room.pool = l.length >= GAME_LIST.length ? null : l; }
    castRoom(room);
  },
  start(ws, m) {
    const room = ws.room; if (!room || room.host !== ws.player.id) return;
    if (room.state !== 'lobby' && !(room.state === 'final' && room.mode === 'party') && !(room.state === 'raceend' && room.mode === 'race')) return;   // 대결 파티는 최종 순위 화면에서 바로 "한 판 더"
    if (room.mode === 'race') { if (room.state === 'raceend') autoSeat(room, 2); const no = Race.cannot(room); return no ? send(ws, { t: 'err', msg: no }) : Race.start(room); }
    if (!room.players.length) return send(ws, { t: 'err', msg: '모두 관전석에 있어요. 게임을 할 친구가 자리에 앉아야 시작할 수 있어요!' });
    if (room.mode === 'coop') {
      if (room.players.length < 2) return send(ws, { t: 'err', msg: '협동 모험은 2명부터 할 수 있어요. 초대 코드를 친구에게 보내 주세요!' });
      room.cticks = 0; room.cdeaths = 0; room.crun = room.ct | 0;
      return coopStage(room, coopRange(room.crun)[0]);
    }
    if (!Array.isArray(m.order) || !m.order.length || m.order.length > 20) return;
    const order = [];
    for (const it of m.order) {
      if (!Array.isArray(it) || typeof it[0] !== 'string' || !GAME_LIST.includes(it[0])) return;
      order.push([it[0].slice(0, 20), Math.max(10, Math.min(120, it[1] | 0))]);
    }
    if (room.team && room.ts && [0, 1].some(k => sideN(room, k) !== room.ts)) return send(ws, { t: 'err', msg: room.ts + ':' + room.ts + '는 양쪽에 ' + room.ts + '명씩 있어야 해요 (지금 ' + sideN(room, 0) + ':' + sideN(room, 1) + '). 인원이 안 맞으면 대기실에서 "자유"를 골라 주세요!' });
    if (room.team && [0, 1].some(k => !sideN(room, k))) return send(ws, { t: 'err', msg: '팀전은 양쪽에 한 명 이상씩 있어야 해요. 빈자리를 눌러 팀을 옮겨 주세요!' });
    if (room.sv && room.players.length < 2) return send(ws, { t: 'err', msg: '서바이벌은 2명부터 할 수 있어요. 초대 코드를 친구에게 보내 주세요!' });
    if (room.sv && !modern(room)) return send(ws, { t: 'err', msg: '예전 화면을 쓰는 친구가 있어요: ' + room.players.filter(p => !(p.ws.user && p.ws.user.pv >= PROTO)).map(p => p.name).join(', ') + '. 새로고침한 뒤에 서바이벌을 시작해 주세요!' });
    room.order = order; room.n = 0; room.tt = [0, 0]; room.tw = [0, 0];
    const hp = room.sv ? svHearts(room.players.length, order.length) : 0;
    if (!modern(room) && (room.item || room.card)) cast(room, { t: 'chat', sys: 1, msg: '예전 화면을 쓰는 친구가 있어서 장난 아이템과 깜짝 카드는 쉬어요. 새로고침하면 다시 나와요!' });
    for (const p of room.players) { p.total = 0; p.rp = 0; p.hp = hp; p.oa = 0; p.back = false; p.hits = p.got = 0; p.rks = []; p.pl = []; }
    room.kinds = dealKinds(room); room.sn = 0; room.picked = false; for (const p of room.players) p.dn = 0;
    room.tgs = TeamPlay.IDS.map(g => [g, Math.random()]).sort((a, b) => a[1] - b[1]).map(x => x[0]); { const at = room.kinds.map((k, i) => k === 'team' ? i : -1).filter(i => i >= 0), l = []; at.forEach((i, j) => { l[i] = room.tgs[j % room.tgs.length]; }); room.tgs = room.kinds.map((_, i) => l[i] || 'tug'); }   // 세 가지가 고루 나오게
    room.cards = dealCards(room);
    notePartyStat('s');
    for (const [k, on] of [['sv', room.sv], ['tm', room.team], ['cr', crewMode(room)], ['it', room.item], ['cd', room.card]]) if (on) stats.party.o[k]++;
    startRound(room);
  },
  // 관전석: 대기실에서 앉거나(on) 다시 자리로 돌아온다
  spec(ws, m) {
    const room = ws.room, p = ws.player, on = !!m.on, gap = !on && room.rc && [0, 1].some(k => sideN(room, k) < room.rc.size[k]);   // 모험 대결 도중에도 빈자리가 나면 앉을 수 있다 (다음 세트부터)
    if (room.state !== 'lobby' && !gap || on === !!p.spec || !(ws.user && ws.user.pv >= SPEC_PV)) return; p.auto = 0;
    if (on) {
      if (room.specs.length >= SPEC_MAX) return send(ws, { t: 'err', msg: '관전석이 다 찼어요 (최대 ' + SPEC_MAX + '명).' });
      room.players = room.players.filter(q => q !== p); room.specs.push(p); p.spec = true; p.slot = -1; p.tm = -1; p.want = p.voice = p.playing = p.watch = false; p.csk = '';
    } else {
      if (room.players.length >= roomMax(room)) return send(ws, { t: 'err', msg: '자리가 다 찼어요. 자리가 나면 다시 눌러 주세요!' });
      room.specs = room.specs.filter(q => q !== p); seat(room, p, p.ci);
    }
    castRoom(room);
  },
  // 모험 대결: 다음 맵 투표 · 우리 팀 다시 · (방장) 퍼즈 · 이 세트 다시
  rvote(ws, m) { if (ws.room.rc) Race.vote(ws.room, ws.player, m.i | 0); },
  redo(ws) { if (ws.room.rc && !ws.player.spec) Race.redo(ws.room, ws.player); },
  rpause(ws, m) { if (ws.room.rc && ws.room.host === ws.player.id) Race.pause(ws.room, ws.player, !!m.on); },
  ragain(ws, m) { if (!ws.room.rc || ws.room.host !== ws.player.id) return; const no = Race.again(ws.room, m.n); if (no) send(ws, { t: 'err', msg: no }); },
  // 팀전: 대기실에서 내 팀 고르기 (0 = 청팀, 1 = 백팀)
  team(ws, m) {
    const room = ws.room; if (!room || room.state !== 'lobby') return;
    const me = ws.player, k = m.tm === 1 ? 1 : 0, host = room.host === me.id;
    const p = Number.isInteger(m.id) && host ? room.players.find(q => q.id === m.id) : me; if (!p || p.spec) return;
    if (host && Number.isInteger(m.sw)) { // 방장: 두 사람의 자리를 맞바꾼다
      const q = room.players.find(x => x.id === m.sw); if (q && q.tm !== p.tm) { [p.tm, q.tm] = [q.tm, p.tm]; p.want = q.want = false; }
      return castRoom(room);
    }
    if (p.tm === k) p.want = false;
    else if (sideN(room, k) < sideCap(room)) { p.tm = k; p.want = false; }
    else { // 반대편이 꽉 찼다: 저쪽에도 옮기고 싶은 사람이 있으면 맞바꾸고, 없으면 신호를 켜 둔다
      const q = room.players.find(x => x.tm === k && x.want);
      if (q) { q.tm = p.tm; p.tm = k; p.want = q.want = false; } else p.want = !p.want;
    }
    castRoom(room);
  },
  // 크루전: 내 팀 크루 안에서 다음 캐릭터로 (다른 팀원과 겹치지 않게)
  cchar(ws) {
    const room = ws.room, p = ws.player; if (!room || room.state !== 'lobby' || !crewMode(room) || !p.csk) return;
    const id = room.tc[p.tm], n = CREW_N.get(id) | 0, at = +p.csk.split(':')[2] || 1;
    for (let i = 1; i < n; i++) { const sk = 'c:' + id + ':' + ((at - 1 + i) % n + 1); if (!room.players.some(q => q !== p && q.tm === p.tm && q.csk === sk)) { p.csk = sk; break; } }
    castRoom(room);
  },
  // 방장: 팀 고루 섞기
  shuffle(ws) {
    const room = ws.room; if (!room || room.host !== ws.player.id || room.state !== 'lobby') return;
    const ps = room.players.slice();
    for (let i = ps.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ps[i], ps[j]] = [ps[j], ps[i]]; }
    const k0 = Math.random() < 0.5 ? 0 : 1;
    ps.forEach((p, i) => { p.tm = i % 2 ? 1 - k0 : k0; p.want = false; });
    castRoom(room);
  },
  // 팀 대 팀: 당기기 · 달리기 · 던지기
  tp(ws, m) {
    const room = ws.room, p = ws.player; if (!room || room.state !== 'play' || !room.tp || !p.playing) return;
    TeamPlay.input(room.tp, p.id, m, (Date.now() - room.rAt - INTRO_MS) / 1000);
  },
  // 1:1 대표전: 응원 (한 사람 1초에 네 번까지)
  cheer(ws) {
    const room = ws.room, p = ws.player, now = Date.now(); if (!room || room.state !== 'play' || !room.duel || !p.watch || now - (p.chAt || 0) < 120) return;
    p.chAt = now; const n = room.players.filter(q => q.watch && q.tm === p.tm && !q.away).length; room.ch[p.tm] = Math.min(100, room.ch[p.tm] + 100 / (28 * Math.max(1, n)));
  },
  // 대표 투표: 자기 팀 사람에게 한 표 (바꿀 수 있다). 모두 고르면 바로 시작
  vote(ws, m) {
    const room = ws.room, p = ws.player; if (!room || room.state !== 'pick') return;
    const q = room.players.find(x => x.id === (m.id | 0)); if (!q || q.tm !== p.tm || q.away) return;
    room.votes.set(p.id, q.id); cast(room, { t: 'votes', v: [...room.votes] });
    if (!room.pickFast && room.players.every(x => x.away || room.votes.has(x.id)) && room.pickEnd - Date.now() > 1500) { room.pickFast = true; clearTimeout(room.timer); room.timer = setTimeout(() => { room.picked = true; startRound(room); }, 1500); }
  },
  st(ws, m) {
    const room = ws.room, p = ws.player; if (!room || room.tp || room.state !== 'play' || !p.playing || p.done) return;
    p.score = Math.max(0, m.s | 0); p.a = +m.a || 0; p.b = +m.b || 0; p.dead = !!m.d;
  },
  done(ws, m) {
    const room = ws.room, p = ws.player; if (!room || room.tp || room.state !== 'play' || !p.playing || p.done) return;
    p.score = Math.max(0, m.s | 0); p.dead = !!m.d; p.done = true;
    if (p.item === 'shield') { p.item = ''; send(ws, { t: 'item', k: '' }); }   // 끝나면 방패는 쓸모가 없다: 곧 다른 장난으로 바꿔 준다
    checkAllDone(room);
  },
  // 장난 아이템 쓰기: 방패는 나에게, 나머지는 지금 가장 점수가 높은 다른 사람에게 (팀전은 상대 팀)
  use(ws) {
    const room = ws.room, p = ws.player, now = Date.now(); if (!room || room.state !== 'play' || !p.playing || !p.item) return;
    const k = p.item, t = now - room.rAt - INTRO_MS;
    if (k === 'shield') p.sh = true;
    else {
      const all = itemTargets(room, p), q = all.filter(x => !(x.imm > now)).map(x => [x, Math.random()]).sort(([a, i], [b, j]) => b.score - a.score || (a.got | 0) - (b.got | 0) || i - j).map(x => x[0])[0];   // 점수가 같으면 덜 맞은 사람, 그다음은 아무나
      if (!q) { if (!all.length) p.item = ''; return send(ws, { t: 'item', k: p.item, no: 1 }); }   // 방금 다 맞았으면 조금 뒤에 다시
      const b = q.sh ? 1 : 0;
      if (b) q.sh = false; else { q.imm = now + ITEM_REST; q.got = (q.got | 0) + 1; p.hits = (p.hits | 0) + 1; }
      cast(room, { t: 'hit', from: p.id, to: q.id, k, b });
    }
    p.item = ''; p.itAt = t + ITEM_NEXT;
    send(ws, { t: 'item', k: '' });
    if (k === 'shield') cast(room, { t: 'shield', id: p.id });
  },
  in(ws, m) {
    const room = ws.room; if (room.rc) return Race.input(room, ws.player, m);
    if (!room.sim) return;
    Coop.setInput(room.sim, ws.player.id, m);
  },
  crestart(ws) { // 방장: 막혔을 때 이 스테이지 처음부터 (시간은 계속 흐른다)
    const room = ws.room; if (!room || room.host !== ws.player.id || room.state !== 'coop' || !room.sim) return;
    room.cticks += room.sim.tick; room.cdeaths += room.sim.deaths;
    noteCoopStat(room.stage, 'r');
    coopStage(room, room.stage);
  },
  lobby(ws) {
    const room = ws.room; if (!room || room.host !== ws.player.id) return;
    toLobby(room);
  },
  leave(ws) { leave(ws); },
  // 다시 연결: 끊긴 지 15초 안이면 같은 자리로 복귀
  rejoin(ws, m) {
    const room = rooms.get(String(m.code || '')), p = room && everyone(room).find(x => x.id === (m.id | 0));
    if (!p || !m.key || p.key !== String(m.key)) return send(ws, { t: 'rejoinfail' });
    if (p.ws === ws) return;
    if (!p.away) { if (room.sim) Coop.setInput(room.sim, p.id, {}); if (room.rc) Race.input(room, p, {}); }   // 서버가 아직 끊긴 줄 모를 때 (와이파이 → LTE): 열쇠가 맞으면 새 연결로 바꾼다
    if (ws.room) leave(ws);
    clearTimeout(p.awayT); p.away = 0;
    const old = p.ws; old.room = old.player = null; if (old.terminate) old.terminate();
    p.ws = ws; ws.room = room; ws.player = p; ws.listing = false;
    if (room.hostBack === p.id) { room.host = p.id; room.hostBack = 0; }
    send(ws, { t: 'joined', id: p.id, code: room.code, key: p.key, re: 1 });
    castRoom(room);
    sendSkins(ws, room);
    if (room.rc) { Race.sync(room, ws); return Race.onBack(room); }
    if (p.spec) return catchUp(room, ws);
    if (room.state === 'pick') send(ws, pickMsg(room));
    if (room.state === 'play' && (p.playing && !p.done || p.watch) && Number.isInteger(m.rn) && m.rn !== room.seed) {
      const el = Date.now() - room.rAt;
      if (el < INTRO_MS - 1000) send(ws, Object.assign({}, room.lastRound, { delay: INTRO_MS - el, wait: room.lastRound.wait - el }));   // 아직 소개 화면이면 함께 시작
      else { p.playing = p.watch = false; p.item = ''; castRoom(room); send(ws, { t: 'skip' }); return checkAllDone(room); }   // 이미 시작했으면 이번 판은 쉰다 (기다리게 하지도, 하트를 잃지도 않는다)
    }
    if (room.state === 'play') send(ws, { t: 'item', k: p.item || '' });
    if (room.state === 'coop' && room.sim) send(ws, cstageMsg(room));
    else if ((room.state === 'result' || room.state === 'final') && room.lastResult) send(ws, room.lastResult);
    else if (room.state === 'coopend' && room.lastCend) send(ws, room.lastCend);
  },
  // 방장: 내보내기 (내보낸 사람은 이 방에 다시 못 들어온다)
  kick(ws, m) {
    const room = ws.room; if (room.host !== ws.player.id) return;
    const q = everyone(room).find(x => x.id === (m.id | 0));
    if (!q || q === ws.player) return; q.kick = true;
    (room.ban || (room.ban = new Set())).add(q.uid || 'none');
    send(q.ws, { t: 'kicked' });
    if (q.ws.player === q) leave(q.ws);
    else { q.ws = { readyState: 3, room, player: q }; leave(q.ws); }
    cast(room, { t: 'chat', sys: 1, msg: q.name + ' 님을 방장이 내보냈어요' });
  },
  // 방 채팅(관전석도 함께): 한 줄 80자, 0.6초에 한 번
  chat(ws, m) {
    const room = ws.room, p = ws.player, now = Date.now();
    if (now - p.chatAt < 600) return;
    const msg = String(m.msg == null ? '' : m.msg).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').trim().slice(0, 80);
    if (!msg) return;
    p.chatAt = now;
    cast(room, { t: 'chat', id: p.id, name: p.name, ci: p.ci, msg: clean(msg) });
  },
  // 음성 채팅: 서버는 누가 참여 중인지와 연결 정보만 전달한다 (소리는 브라우저끼리 직접 주고받는다)
  voice(ws, m) {
    const room = ws.room, p = ws.player, on = !!m.on;
    if (p.voice === on) return;
    p.voice = on; castRoom(room);
  },
  rtc(ws, m) {
    const room = ws.room, p = ws.player, d = m.d;
    if (!p.voice || !d || typeof d !== 'object') return;
    const q = room.players.find(x => x.id === (m.to | 0));
    if (!q || q === p || !q.voice) return;
    const type = String(d.type || ''), sdp = String(d.sdp || '');
    if (!/^(offer|answer)$/.test(type) || !sdp || sdp.length > 14000) return;
    send(q.ws, { t: 'rtc', from: p.id, d: { type, sdp } });
  },
};
// 비밀번호: 방 기억 속에만 두고 누구에게도 보내지 않는다 (roomInfo 에는 있는지만)
const cleanPw = v => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 12);
const NO_SPEC = new Set(['char', 'cchar', 'st', 'done', 'in', 'use', 'tp', 'cheer', 'vote', 'rvote', 'redo', 'voice', 'rtc']);   // 관전석에서는 못 하는 것
const NEED_ROOM = new Set(['spec', 'rvote', 'redo', 'rpause', 'ragain', 'team', 'cchar', 'shuffle', 'char', 'cfg', 'start', 'st', 'done', 'in', 'crestart', 'use', 'tp', 'cheer', 'vote', 'lobby', 'leave', 'chat', 'voice', 'rtc', 'kick']);
// 날짜가 바뀌면 접속 중인 모두에게 새 오늘의 도전을 알린다
let dayNow = kday();
setInterval(() => { const d = kday(); if (d !== dayNow) { dayNow = d; const D = daily(); saveRank(); castAll({ t: 'daily', day: D.day, game: D.game }); } }, 60000).unref();

wss.on('connection', ws => {
  if (wss.clients.size > MAX_CONN) { ws.close(1013, 'busy'); return; }
  ws.alive = true; ws.msgN = 0; ws.msgAt = Date.now();
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', data => {
    const now = Date.now();
    if (now - ws.msgAt >= 1000) { ws.msgAt = now; ws.msgN = 0; }
    if (++ws.msgN > MAX_MSG_PER_SEC) { if (ws.msgN > MAX_MSG_PER_SEC * 5) ws.terminate(); return; }
    let m;
    try { m = JSON.parse(data.toString()); } catch (e) { return; }
    const h = m && HANDLERS[m.t];
    if (!h) return;
    if (NEED_ROOM.has(m.t) && !ws.room) return;
    if (ws.player && ws.player.spec && NO_SPEC.has(m.t)) return;
    try { h(ws, m); } catch (e) { console.error(e); }
  });
  ws.on('close', () => { goAway(ws); pushOnline(); });
  ws.on('error', () => {});
  pushOnline();
});
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    try { ws.ping(); } catch (e) {}
  }
}, 20000);

// 무료 호스팅은 15분 동안 바깥 요청이 없으면 서버를 재운다 → 공개 주소로 10분마다 스스로 신호를 보내 깨어 있게 한다.
// (Render 는 RENDER_EXTERNAL_URL 을 알아서 넣어 준다. 다른 곳에 올릴 때는 PYONG_KEEPALIVE_URL 로 공개 주소를 준다.)
const KEEP_URL = String(process.env.PYONG_KEEPALIVE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, '');
if (KEEP_URL) {
  const KEEP_MIN = Math.max(1, +process.env.PYONG_KEEPALIVE_MIN || 10);
  const ping = () => fetch(KEEP_URL + '/healthz', { signal: AbortSignal.timeout(20000) }).catch(e => console.error('  깨어 있기 신호 실패(다음에 다시 보냅니다): ' + e.message));
  setInterval(ping, KEEP_MIN * 60000).unref();
  setTimeout(ping, 30000).unref();
  console.log(`  깨어 있기 신호: ${KEEP_MIN}분마다 보내요`);
}

let port = PORT, tries = 0;
server.on('error', e => {
  if (e.code === 'EADDRINUSE' && tries++ < 10) { console.log(`  ${port}번 포트는 이미 쓰는 중이라 ${port + 1}번으로 다시 시도해요.`); port++; server.listen(port); }
  else { console.error(e.message); process.exit(1); }
});
server.listen(port, () => {
  if (process.argv.includes('--open') && process.platform === 'win32') require('child_process').exec(`start "" http://localhost:${port}`);
  console.log('');
  console.log('  뿅뿅 미니게임 파티 서버가 켜졌어요!');
  console.log('');
  console.log(`  이 컴퓨터에서:      http://localhost:${port}`);
  for (const ip of lanIPs()) console.log(`  같은 와이파이 친구: http://${ip}:${port}`);
  console.log('');
  console.log('  끄려면 이 창을 닫거나 Ctrl+C 를 누르세요.');
});
