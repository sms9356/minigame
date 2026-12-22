// 게임 파일(core.js · games*.js)을 브라우저 없이 node 에서 불러온다 (그리기는 하지 않고 update 만 돌린다)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const JS = path.join(__dirname, '..', 'public', 'js');
const FILES = ['core.js', 'games.js', 'games2.js', 'games3.js', 'games4.js', 'games5.js', 'games6.js', 'kinds.js'];
function loadGames() {
  const noop = () => { };
  const stub = new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : stub, apply: () => stub, construct: () => stub, set: () => true });
  const ctx = {
    console, Math, Date, JSON, performance: { now: () => 0 }, setTimeout: noop, setInterval: noop, clearTimeout: noop, clearInterval: noop,
    requestAnimationFrame: noop, addEventListener: noop, localStorage: { getItem: () => null, setItem: noop },
    navigator: { userAgent: 'node', maxTouchPoints: 0 }, document: stub, Image: function () { return stub; }, AudioContext: undefined, webkitAudioContext: undefined,
    matchMedia: () => ({ matches: false, addEventListener: noop }),
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  // const 선언은 vm 전역 객체에 안 붙으므로 끝에 꺼내 준다
  const src = FILES.map(f => fs.readFileSync(path.join(JS, f), 'utf8')).join('\n;\n') + '\n;globalThis.__out = { GAMES, mulberry32, NOINP, KIND_INFO, END_INFO };';
  vm.runInContext(src, ctx, { filename: 'games-bundle.js' });
  return ctx.__out;
}
module.exports = { loadGames };
