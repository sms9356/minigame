'use strict';
// ───────── 미니게임 갈래 · 끝나는 방식 (설계 기준: docs/미니게임 설계 기준.md) ─────────
// kind  : 어떤 솜씨를 겨루는지   end : 한 판이 어떻게 끝나는지
// 새 게임을 만들면 여기에 한 줄을 꼭 넣는다 (tools/audit.js 가 빠진 게임을 잡아낸다).
const KIND_INFO = {
  timing: { icon: '⏱', name: '타이밍', tip: '딱 맞는 순간에 누르기' },
  control: { icon: '🎮', name: '조종', tip: '누르고 떼며 계속 움직이기' },
  power: { icon: '🎯', name: '힘 · 겨냥', tip: '힘을 모으고 겨눠서 날리기' },
  quick: { icon: '⚡', name: '순발력', tip: '보자마자 빠르게' },
  brain: { icon: '🧠', name: '판단', tip: '잘 보고 맞게 고르기' },
};
const END_INFO = {
  life: '한 번 실수하면 끝',
  heart: '하트를 다 잃으면 끝',
  time: '시간이 다 되면 끝',
  count: '정해진 횟수를 다 하면 끝',
};
// [갈래, 끝나는 방식, 화면에 보일 끝 문구(없으면 END_INFO), 혼자 하기에서 누르면 시작하는지]
//   누르면 시작: 한 번 실수하면 끝나는 게임 중, 가만히 있으면 3초 안에 쓰러지는 게임 (규칙 G1 · tools/audit.js)
const GAME_KIND = {
  rope: ['timing', 'life', '', 1], run: ['timing', 'life', '', 1], stack: ['timing', 'life', '떡이 다 잘려 나가면 끝'], wall: ['timing', 'life', '', 1],
  homer: ['timing', 'count', '10번 친 거리를 더해요'], vine: ['timing', 'life'], orbit: ['timing', 'life', '별을 놓치거나 폭풍에 잡히면 끝'],
  beat: ['timing', 'time', '노래 한 곡 동안'], dart: ['timing', 'life'],
  balloon: ['control', 'life', '', 1], catch: ['control', 'time', '45초 동안'], mugung: ['control', 'life', '움직이다 들키면 끝'],
  down: ['control', 'life', '천장 가시에 닿으면 끝'], cloud: ['control', 'life', '떨어지면 끝 · 옆으로 나가면 반대쪽에서 나와요'],
  zigzag: ['control', 'life', '', 1], tight: ['control', 'life', '', 1],
  leap: ['power', 'life', '물에 빠지면 끝'], stone: ['power', 'life', '물에 빠지거나 물고기에게 잡히면 끝'], cannon: ['power', 'time', '40초 동안'],
  plane: ['power', 'count', '3번 날린 거리를 더해요'], ddakji: ['power', 'heart', '3번 실패하면 끝'], javelin: ['power', 'count', '3번 던진 거리를 더해요'],
  fish: ['power', 'time', '45초 동안 · 하트 3개'], bubble: ['power', 'time', '45초 동안 · 하트 3개'],
  dash: ['quick', 'count', '100m 들어오면 끝'], react: ['quick', 'count', '6번 합산'], mole: ['quick', 'time', '40초 동안 · 하트 3개'],
  stick: ['quick', 'count', '8번 잡은 점수를 더해요'], slap: ['quick', 'time', '45초 동안 · 하트 3개'], potato: ['quick', 'time', '45초 동안 · 하트 3개'],
  rps: ['brain', 'heart', '하트 3개를 다 잃으면 끝'], shape: ['brain', 'life', '', 1], order: ['brain', 'time', '50초 동안 · 하트 3개'],
  stroop: ['brain', 'time', '50초 동안 · 하트 3개'], odd: ['brain', 'time', '45초 동안 · 하트 3개'], nback: ['brain', 'time', '50초 동안 · 하트 3개'],
};
// 처음 도우미가 있는 게임 (규칙 A1: 처음 판 1★ 비율이 낮은 게임). 캐주얼에서는 판 내내 켜진다 (E.assist)
const ASSIST_GAMES = ['leap', 'vine', 'stone', 'orbit', 'rps', 'tight'];
for (const m of GAMES) { const k = GAME_KIND[m.id]; if (k) { m.kind = k[0]; m.end = k[1]; m.endTxt = k[2] || END_INFO[k[1]]; m.tapStart = !!k[3]; } m.assist = ASSIST_GAMES.includes(m.id); }
