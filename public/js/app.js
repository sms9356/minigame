'use strict';
// ───────── 화면 흐름 · 혼자 하기 · 실시간 랭킹 · 멀티(협동 모험 / 대결 파티) 클라이언트 ─────────
(function () {
  // 업데이트 직후 예전 화면(index.html)과 새 파일이 섞여 열렸으면 잠시 뒤 다시 연다 (세 번까지)
  if (typeof Skin === 'undefined' || typeof Prank === 'undefined' || typeof makeRace === 'undefined') {
    let n = 9; try { n = +sessionStorage.getItem('pyong_reload') || 0; sessionStorage.setItem('pyong_reload', n + 1); } catch (e) { }
    if (n < 3) setTimeout(() => location.reload(), 800 + n * 2000);
    return;
  }
  try { sessionStorage.removeItem('pyong_reload'); } catch (e) { }
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const board = $('#board'), cv = $('#cv'), g = cv.getContext('2d');
  const NEED = [0, 0, 0, 2, 4, 6, 8, 10, 13, 16, 20, 24, 27, 30, 33, 36, 39, 42, 45, 48, 52, 56]; // 캐릭터를 여는 데 필요한 별 (최대 60)
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtTime = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + (Math.floor(ms / 100) % 10);
  // 서버 주소: server.js 가 띄운 사이트면 자기 자신, 파일만 올린 사이트(GitHub Pages·단일 HTML)면 config.js 에 적힌 서버
  const REMOTE = String(window.PYONG_SERVER || '').trim().replace(/\/+$/, '');
  const HTTP = /^https?:$/.test(location.protocol);
  const WS_URL = REMOTE ? REMOTE.replace(/^http/i, 'ws') : HTTP ? (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host : '';
  // 인터넷 사이트(Render·GitHub Pages)면 서버는 늘 켜져 있다: 화면에 연결 안내를 띄우지 않고 뒤에서 조용히 계속 다시 잇는다.
  // 연결 안내는 이 PC·같은 와이파이에서 직접 서버를 켜는 경우에만 보인다.
  const LAN = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/.test(location.hostname);
  const ONLINE = !!REMOTE || (HTTP && !LAN);
  const PING_URL = REMOTE || (ONLINE ? location.origin : '');
  const MAX_FAILS = ONLINE ? Infinity : 3;
  const NOSERVER = '멀티·랭킹 서버에 연결할 수 없어요. PC에서 "게임 시작.bat"으로 서버를 켠 뒤, 그 주소로 들어와 주세요.';

  // ── 버전·패치노트 ──
  const VERSION = '5.5';
  // 오늘의 도전: 날짜(한국 시간)로 정해지는 게임 하나. 서버가 알려 주는 값이 우선, 서버가 없으면 같은 방식으로 계산
  const kday = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  function dailyGameOf(day) {
    let h = 2166136261;
    for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 16777619) >>> 0;
    h ^= h >>> 13; h = Math.imul(h, 1540483477) >>> 0; h ^= h >>> 15;
    const L = day < '2026-12-14' ? GAMES.slice(0, 20) : day < '2026-12-16' ? GAMES.slice(0, 25) : day < '2026-12-23' ? GAMES.slice(0, 30) : GAMES;   // server.js 와 같은 규칙
    return L[(h >>> 0) % L.length];
  }
  let dailyFromServer = null;
  const dailyGame = () => (dailyFromServer && dailyFromServer.day === kday() && GAME_BY_ID[dailyFromServer.game]) || dailyGameOf(kday());
  const seenNow = () => (parseFloat(Save.d.seen) || 0) >= parseFloat(VERSION);   // 이미 본 버전이 더 높아도(예전 2.2) 본 것으로
  const NOTES = [
    { v: '5.5', date: '2026.12.28', title: '모험 대결 · 관전석', secs: [
      ["🏁 모험 대결", ["협동 모험을 팀 대 팀으로 겨뤄요. 두 팀이 같은 맵을 동시에 달리고, 팀원이 모두 먼저 문에 들어가면 세트를 따요. 상대 팀은 흐린 그림자로 보이고, 화면 위에서 두 팀이 어디까지 갔는지 볼 수 있어요.","단판 · 3판 2선승 · 5판 3선승 · 7판 4선승, 2:2부터 6:6까지, 크루전도 돼요. 다음 맵은 무작위로 나오거나 진 팀이 셋 중에 골라요.","막히면 \"우리 팀 다시\"를 눌러요. 팀의 절반이 넘게 누르면 우리 팀만 처음부터 해요."]],
      ["📺 방송 · 대회용 기능", ["방장은 ⏸ 퍼즈로 두 팀을 함께 멈추고, 그 세트를 처음부터 다시 시킬 수 있어요. 결과가 잘못됐으면 ↩ 버튼으로 그 세트를 무르고 다시 할 수 있어요. 누군가 연결이 끊기면 저절로 멈추고 기다려요. 새로고침해도 자기 자리로 돌아오고, 오래 못 돌아오면 어떻게 할지 방장이 정해요.","👀 관전석이 생겼어요 (4명까지). 방장이 진행만 맡을 수도 있어요. 모험 대결은 두 팀 화면을 나란히 보여 주고, 숫자 1 · 2 · 3 으로 한 팀만 크게 볼 수 있어요."]],
    ] },
    { v: '5.4', date: '2026.12.28', title: '줄다리기 · 이어달리기 · 박 터트리기 · 1:1 대표전', secs: [
      ["🪢 팀이 함께 겨루는 판", ["팀전에 두 팀이 한 화면에서 겨루는 판이 생겼어요: 🪢 줄다리기 · 🏃 이어달리기 · 🎊 박 터트리기. 인원이 달라도 한 사람 평균으로 셈해서 공평해요.","이긴 팀은 팀원 모두 승점을 받고, 팀에서 가장 활약한 친구는 자기 승점을 3점 더 받아요."]],
      ["🥊 1:1 대표전", ["팀마다 대표 한 명이 나와 미니게임으로 겨뤄요. 대표는 돌아가며 · 투표 · 무작위 중에서 방장이 정해요.","나머지 친구들은 응원석에서 화면을 눌러 응원해요. 응원 게이지가 가득 차면 우리 대표가 장난 아이템을 받아요."]],
      ["🎪 판 종류 고르기", ["팀전 대기실의 \"판 종류\"에서 각자 하기 · 팀 대 팀 · 1:1 대표전을 켜고 끌 수 있어요."]],
    ] },
    { v: '5.3', date: '2026.12.28', title: '비밀번호 방 · 대기실 채팅 · 캐릭터 활용', secs: [
      ["🔑 비밀번호 방", ["비밀번호 방을 만들 수 있어요. 공개 방 목록에 🔑로 보이고, 비밀번호를 아는 친구만 들어와요. 방장은 대기실에서 공개 · 친구 전용 · 비밀번호를 언제든 바꿀 수 있어요."]],
      ["🏠 대기실", ["초대 코드는 가려져 있고 👁 를 누르면 보여요. 주소는 더 이상 화면에 나오지 않고, QR은 버튼을 눌렀을 때만 만들어요.","초대 코드를 넣을 때도 ••••••로 가려져요. 👁 를 누르면 확인할 수 있고, 초대 링크로 들어오면 주소창에서도 코드가 사라져요.","대기실 왼쪽 한 칸이 통째로 채팅창이에요. 따로 열지 않아도 바로 이야기할 수 있어요."]],
      ["🎭 캐릭터가 더 많이 나와요", ["커스텀 캐릭터를 쓰면 게임 속 상대 · 술래 · 친구 · 관중도 같은 크루로 나와요. 대결에서는 함께 하는 친구들이 직접 등장해요.","대결 라운드 시작 화면과 점수판 · 결과표 · 채팅에 캐릭터 얼굴이 나오고, 협동에서는 스테이지 시작 · 클리어 때 모두가 함께 나와요."]],
    ] },
    { v: '5.2', date: '2026.12.28', title: '크루전 · 대결 파티 새 놀이 · 새 크루 5곳', secs: [
      ['🚩 크루전 · 팀전 인원 맞대결', ["팀전을 2:2 · 3:3 · 4:4 · 5:5 · 6:6 맞대결로 할 수 있어요. 대기실이 양쪽으로 나뉘고, 빈자리를 누르면 팀을 옮겨요. 인원이 안 맞으면 \"자유\"를 골라요.","일반 팀전은 청팀과 백팀, 🚩 크루전은 A 크루와 B 크루로 겨뤄요. 크루전에서는 팀원이 자기 크루 캐릭터로 나오고, 목록에 없는 크루는 이름을 직접 적을 수 있어요."]],
      ['😈 장난 아이템', ["게임 중에 아이템이 와요. 오른쪽 아래 버튼이나 C 키로 쓰면 지금 1등(팀전은 상대 팀 1등)에게 🐙 먹물 · 🔬 작아져라 · 🌀 어질어질 · 📣 응원단을 보내요. 🛡️ 방패는 장난을 한 번 막아 줘요.","먼저 탈락해도 기다리는 동안 계속 장난을 걸 수 있어요. 장난은 화면만 어지럽히고 게임 규칙은 그대로예요."]],
      ['👑 서바이벌', ["새 대결 방식! 라운드마다 점수가 낮은 친구들이 하트를 잃고, 마지막까지 남으면 우승이에요. 몇 명이 잃는지는 라운드 시작 전에 알려 줘요.","하트가 없어지면 유령 👻이 되어 함께 해요. 유령이 혼자 1등을 하면 한 번 부활해요 (마지막 판 빼고). 끝까지 여럿이 남으면 하트, 승점 순서로 순위를 정해요."]],
      ['🃏 깜짝 카드 · 시상', ["라운드마다 특별 규칙이 나올 수 있어요: 승점 2배 · 빨리 감기 · 꼬마 화면 · 거울 나라 · 깜깜이 · 역전 찬스. 개인전 · 팀전은 3라운드 이상이면 마지막 판이 늘 승점 2배예요.","마지막에 역전왕 · 장난왕 · 아깝상 · 꾸준왕 · 인기왕을 뽑아요. 아이템과 카드는 방장이 대기실에서 끌 수 있어요."]],
      ['✨ 새 크루', ["새 크루 5곳 60명이 들어왔어요: 조적단 · 버블란 · 진드기 · 장지수용소 · 강씨세가. 이제 크루는 15곳, 캐릭터는 175명이에요."]],
    ] },
    { v: '5.1', date: '2026.12.27', title: '커스텀 캐릭터 · 크루 10곳', secs: [
      ['✨ 커스텀 캐릭터', ["캐릭터 고르기가 🐾 기본 동물 · ✨ 커스텀으로 나뉘었어요. 커스텀에는 크루 10곳의 캐릭터 115명이 있고, 별 없이 바로 고를 수 있어요. 게임 · 협동 · 대결 · 랭킹에 모두 나와요.","📷 이미지 올리기: 내 그림이 바로 캐릭터가 돼요. 배경은 자동으로 지워요. 그림은 내 기기에만 저장되고, 친구 전용 방에서만 친구에게 보여요. 공개 방(공개였던 방 포함)에서는 기본 동물로 보여요.","🛠 크루 파일 만들기: 여러 명이 그려진 그림을 넣으면 한 명씩 잘라 크루 파일로 만들어 줘요. 친구에게 파일을 주면 📦 불러오기로 함께 쓸 수 있어요."]],
      ['🔧 고친 점', ["새 게임 6종(막대 잡기 · 손바닥 피하기 · 뜨거운 감자 · 색깔 글자 · 다른 하나 찾기 · 방금 그거!)의 기록이 랭킹에 오르지 않던 문제를 고쳤어요. 이미 낸 최고 기록도 랭킹에 올라가요.","대결 파티에서 점수판이 하트를 가리던 문제를 고쳤어요.","유기동 캐릭터를 발끝까지 온전한 그림으로 바꿨어요."]],
    ] },
    { v: '5.0', date: '2026.12.22', title: '순발력 · 판단 새 게임 6종', secs: [
      ['⚡🧠 새 미니게임 6종', ["⚡ 순발력: 🪵 막대 잡기(떨어지는 막대를 바로 꽉) · 🖐️ 손바닥 피하기(진짜로 내려칠 때만 손 빼기) · 🥔 뜨거운 감자(손에 오자마자 넘기기). 가짜 동작에 속으면 손해예요!","🧠 판단: 🎨 색깔 글자(뜻과 색이 같을 때만 콕) · 🔍 다른 하나 찾기(아홉 중 하나만 달라요) · 🧠 방금 그거!(앞에 나온 친구 기억하기). 규칙이 바뀔 때마다 알림판이 알려 줘요."]],
      ['🔧 함께 바뀐 점', ["모두 36종, 별은 108개까지! 게임 고르기를 한 줄에 6칸으로 바꿨어요. 대결 파티에도 나오고, 오늘의 도전에는 12월 23일부터 들어가요.","캐주얼에서는 색깔 글자에 뜻 · 색 힌트, 방금 그거!에 앞 친구 그림이 나오고, 다른 하나 찾기 힌트가 빨리 나와요."]],
    ] },
    { v: '4.9', date: '2026.12.21', title: '미니게임 갈래 · 누르면 시작', secs: [
      ['🧭 다섯 갈래', ["게임을 ⏱ 타이밍 · 🎮 조종 · 🎯 힘 · 겨냥 · ⚡ 순발력 · 🧠 판단 다섯 갈래로 나눴어요. 게임 고르기에서 갈래별로 골라 보고, 시작 화면에서 갈래와 끝나는 방식을 알 수 있어요.","가만히 있으면 금방 쓰러지는 7종(줄넘기 · 달려라 폴짝 · 벽 타기 · 둥실 풍선 · 꿀벌 지그재그 · 외줄 타기 · 모양 맞추기)은 혼자 할 때 카운트다운 대신 내가 누르면 시작해요."]],
      ['🔧 다듬은 점', ["가위바위보: \"져라 · 비겨라\"가 처음 나올 때 뜻과 정답 손을 알려 줘요. 점수가 오를수록 생각할 시간이 줄어드는 규칙이 빠져 있던 것을 고쳤어요 (1초 밑으로는 안 줄어요).","게임 설명을 짧게 다듬었어요. 통계 페이지에 갈래별 표가 생겼어요."]],
    ] },
    { v: '4.8', date: '2026.12.21', title: '캐주얼 새싹 도장 · 도우미 계속 켜기', secs: [
      ['🌱 새싹 도장', ['캐주얼에서 그 게임의 챌린지 ★1 기준을 넘기면 🌱 새싹 도장을 받아요. 게임 고르기에 목표와 도장이 보이고, 게임 중에도 목표를 알려 줘요.','캐주얼 결과 화면의 🔥 챌린지로 도전 버튼으로 연습한 게임을 바로 챌린지로 해요. 새싹 도장 10개 업적도 생겼어요.']],
      ['🧭 연습 도우미', ['캐주얼에서는 멀리 폴짝 · 덩굴 그네 · 징검다리 · 별 건너기 · 가위바위보 · 외줄 타기의 도우미가 처음 몇 번이 아니라 판 내내 켜져 있어요.','처음 해 보는 게임의 시작 화면에서 캐주얼로 먼저 연습해 보기를 권해요.']],
    ] },
    { v: '4.7', date: '2026.12.21', title: '혼자 하기 잠깐 멈춤 · 결과 화면 보강', secs: [
      ['⏸ 잠깐 멈춤', ['게임 중 ⏸ 버튼이나 Esc · P 키로 잠깐 멈추고, 계속하기 · 처음부터 다시 · 목록으로 중에서 골라요. 멈춘 동안은 남은 시간도 그대로예요.','다른 탭이나 앱으로 넘어가면 저절로 멈춰요. 예전에는 뒤에서 판이 계속 흘러가 쓰러졌어요.']],
      ['🎯 내 기록 한눈에', ['결과 화면에 다음 ★까지 남은 점수, 지난 판과 비교, 몇 번째 판인지가 나오고, ▶ 다음 게임으로 바로 넘어갈 수 있어요.','시작 화면에 내 최고 기록과 별이 보이고, 게임 고르기에서는 화살표 키 · 스페이스바로 고를 수 있어요.']],
    ] },
    { v: '4.6', date: '2026.12.21', title: '대결 파티 게임 고르기 · 한 판 더', secs: [
      ['🎮 대결 파티', ['대기실의 🎮 게임 버튼으로 방장이 나올 게임을 골라요. 라운드마다 고른 게임 중에서 무작위로 나오고, 같은 게임은 두 판 연달아 나오지 않아요.','최종 순위 화면에서 방장이 🔁 한 판 더를 누르면 대기실에 가지 않고 같은 설정으로 바로 다시 해요. 중간에 들어온 친구는 몇 판 했는지 함께 보여요.','먼저 탈락하면 늦어도 몇 초 뒤에 결과가 나오는지 알려 줘요.']],
      ['🔧 고친 점', ['협동 모험 테마 판에서 연결이 끊겼다 다시 들어오면 스테이지 번호가 틀리게 나오던 것을 고쳤어요.']],
    ] },
    { v: '4.5', date: '2026.12.21', title: '협동 모험 테마 골라 하기', secs: [
      ['🗺️ 테마 골라 하기', ['대기실에서 방장이 숲 · 도시 · 설산 … 사막 중 테마 하나를 고르면 그 테마 5스테이지만 해요. 50스테이지를 한 번에 하지 않아도 돼요.','테마 기록은 랭킹 🤝 협동 모험 탭의 "테마별 최고 기록"에 올라가고, 깬 테마에는 ✓ 표시가 붙어요. 처음부터 50스테이지 랭킹은 그대로예요.']],
      ['📊 막히는 곳 찾기', ['스테이지마다 시작 · 클리어 · 다시 하기 · 그만둠을 이름 없이 모아, 막히는 스테이지를 찾아 고치는 데 써요.']],
    ] },
    { v: '4.4', date: '2026.12.21', title: '미니게임 점검 · 어려운 게임 손보기', secs: [
      ['🧭 처음 도우미', ['덩굴 그네 · 별 건너기 · 멀리 폴짝은 처음 몇 번 동안 날아갈 길과 떨어질 자리를 보여 줘요. 금색이 되면 지금!','징검다리는 "톡 / 꾸욱", 가위바위보는 정답 손, 외줄 타기는 누를지 뗄지 알려 줘요. 꿀벌 지그재그는 처음 길이 넓고 느려요.']],
      ['⭐ 별 기준 낮춤', ['실제 플레이 기록을 보고 어려웠던 9종의 별 기준을 낮췄어요. 무궁화 꽃이는 술래가 돌아볼 때 멈출 틈이 더 생겼어요.','같은 게임에서 두 번 연속 별을 못 받으면 🌱 캐주얼로 연습하기를 권해요.']],
    ] },
    { v: '4.3', date: '2026.12.16', title: '설정 · 앱으로 설치 · 색약 모드', secs: [
      ['⚙️ 설정', ['오른쪽 아래 ⚙️ 버튼: 효과음 · 배경 음악 크기를 따로 맞추고, 진동 · 화면 흔들림을 켜고 끌 수 있어요.','🎨 색약 모드: 초록 신호를 파랑으로 바꾸고, 색으로만 알려 주던 곳에 무늬를 더해요.']],
      ['📲 앱으로 설치', ['첫 화면의 📲 버튼으로 홈 화면에 설치하면 전체 화면으로 열리고, 인터넷이 없어도 혼자 하기를 할 수 있어요.','혼자 하기 점수를 이름 없이 모아 너무 어려운 게임의 별 기준을 낮추는 데 써요.']],
    ] },
    { v: '4.2', date: '2026.12.15', title: '캐주얼 · 챌린지 모드 · 새 미니게임 5종', secs: [
      ['🌱🔥 두 가지 모드', ['게임 고르기에서 캐주얼 모드와 챌린지 모드를 고를 수 있어요.','캐주얼: 0.8배 속도 · 목숨 3개(쓰러져도 점수를 이어서 더해요) · 별과 랭킹 없이 편하게. 챌린지: 지금처럼 별 · 실시간 랭킹 · 오늘의 도전.']],
      ['🎮 새 미니게임 5종', ['🎣 뽀글 낚시 · 🫧 비눗방울 불기 · 🐝 꿀벌 지그재그 · 🤸 외줄 타기 · 🔢 순서대로 콕콕. 모두 30종, 별은 90개까지!','대결 파티에도 나오고, 오늘의 도전에는 12월 16일부터 들어가요.']]] },
    { v: '4.1', date: '2026.12.15', title: '대결 파티 팀전 · 청팀 백팀', secs: [
      ['🔵⚪ 팀전', ['대결 파티에서 방장이 개인전과 팀전을 고를 수 있어요. 팀전은 청팀과 백팀으로 나눠 겨뤄요.','대기실에서 내 팀을 옮길 수 있고, 방장은 🔀 팀 섞기로 고르게 나눌 수 있어요.']],
      ['팀 점수', ['게임 중 오른쪽 점수판 맨 위에 두 팀의 점수 합이 보여요.','라운드가 끝나면 팀별 승점 합과 누적 합계, 팀마다 가장 잘한 에이스를 보여 줘요. 인원이 다르면 적은 팀 점수를 인원에 맞춰 보정해요.']]] },
    { v: '4.0', date: '2026.12.15', title: '협동 모험 10테마 · 사막', secs: [
      ['🏜️ 10테마 사막', ['협동 모험에 사막 5개(10-1 ~ 10-5)가 생겨서 모두 50스테이지가 됐어요.','새 장치: 톡톡 튀어 건너는 모래늪, 바위나 친구 뒤에 숨는 모래바람, 굴러오는 바위, 선인장. 2~12명 모두 즐길 수 있어요.']],
      ['바뀐 점', ['협동 랭킹은 이제 50스테이지 기록으로 겨뤄요. 45스테이지 기록은 보관해요.']]] },
    { v: '3.9', date: '2026.12.15', title: '협동 모험 9테마 · 바닷가', secs: [
      ['🏖️ 9테마 바닷가', ['협동 모험에 바닷가 5개(9-1 ~ 9-5)가 생겨서 모두 45스테이지가 됐어요.','새 장치: 헤엄치기, 밀물 수문, 거센 물살, 게와 해파리. 2~12명 모두 즐길 수 있어요.']],
      ['바뀐 점', ['협동 랭킹은 이제 45스테이지 기록으로 겨뤄요. 40스테이지 기록은 보관해요.']]] },
    { v: '3.8', date: '2026.12.15', title: '협동 모험 8테마 · 유령 저택', secs: [
      ['👻 8테마 유령 저택', ['협동 모험에 유령 저택 5개(8-1 ~ 8-5)가 생겨서 모두 40스테이지가 됐어요.','새 장치: 둥실둥실 유령, 밟으면 유령이 숨는 등불 받침대, 불을 켜고 끄는 전등 줄 스위치와 유령 계단, 흔들리는 샹들리에.','2~12명 모두 즐길 수 있게 맞췄어요.']],
      ['바뀐 점', ['협동 랭킹은 이제 40스테이지 기록으로 겨뤄요. 35스테이지 기록은 지우지 않고 보관해요.']],
    ] },
    { v: '3.7', date: '2026.12.15', title: '협동 모험 7테마 · 사탕 나라', secs: [
      ['🍭 7테마 사탕 나라', ['협동 모험에 7테마 사탕 나라 5개(7-1 ~ 7-5)가 생겨서 모두 35스테이지가 됐어요. 숲 → 도시 → 설산 → 화산 → 하늘 → 우주 → 사탕 나라 순서로 이어져요.','분홍 아이싱을 바른 카스텔라 땅에 막대사탕 나무, 솜사탕 구름, 초콜릿 산, 지팡이 사탕으로 꾸몄어요.','새 장치 젤리: 밟으면 퐁 튀어 올라요. 점프를 누르고 있으면 훨씬 더 높이 튀어요.','새 장치 초콜릿 컨베이어: 너무 빨라서 거꾸로는 못 가요. 받침대 발판을 밟고 있는 동안에는 반대로 돌고, 타고 달리다 뛰면 아주 멀리 날아가요.','새 바닥 캐러멜 늪: 끈적해서 느려지고 점프도 낮아져요. 친구 머리를 밟으면 빠져나올 수 있어요.','새 발판 받침대: 블록 위에 놓인 발판이라 한 명이 올라가 지키는 동안 다른 친구들은 밑으로 지나갈 수 있어요.']],
      ['사탕 나라 스테이지', ['7-1 말랑말랑 젤리: 젤리를 밟고 높은 벽과 언덕을 넘어요. 열쇠는 친구 머리를 밟고 닿아요.','7-2 초콜릿 컨베이어: 받침대 발판으로 컨베이어를 돌려 건너고, 마지막 컨베이어를 타고 달려 넓은 구덩이를 뛰어넘어요.','7-3 캐러멜 늪: 캐러멜 속에서 친구 머리를 밟고 올라가 발판을 밟아 주면 젤리를 막은 사탕 울타리가 열려요.','7-4 사탕 공장: 두 받침대 발판을 함께 밟아 컨베이어 위 사탕 상자를 아래 버튼에 떨어뜨리면 울타리가 열려요.','7-5 사탕 성 꼭대기: 젤리 · 탑 쌓기 · 캐러멜 · 컨베이어까지, 배운 걸 모두 써서 사탕 성 꼭대기 문으로!']],
      ['2~12명 모두 즐겁게', ['3명부터는 7-5의 열쇠가 한 칸 더 높아져서 세 명이 탑을 쌓아야 닿아요.','받침대 발판은 모두 블록 위에 있어서, 발판을 지키는 친구가 다른 친구의 길을 막지 않아요.','젤리는 벽에 딱 붙어 있어서 튀어 오르다 좁은 틈에 끼지 않아요.','문 너머 자리를 넉넉하게 만들어서 12명이 함께 와도 먼저 도착한 친구들이 뒤에 오는 친구 길을 막지 않아요.']],
      ['바뀐 점', ['협동 랭킹은 이제 35스테이지를 모두 깬 기록으로 겨뤄요. 30스테이지 때의 기록은 지우지 않고 보관하지만 새 랭킹에는 나오지 않아요.']],
    ] },
    { v: '3.6', date: '2026.12.14', title: '협동 모험 6테마 · 우주', secs: [
      ['🚀 6테마 우주', ['협동 모험에 6테마 우주 5개(6-1 ~ 6-5)가 생겨서 모두 30스테이지가 됐어요. 숲 → 도시 → 설산 → 화산 → 하늘 → 우주 순서로 이어져요.','별이 쏟아지는 우주에 고리 달린 행성, 달, 별똥별, 크레이터 가득한 달 바위 땅으로 꾸몄어요. 우주 아래로 떨어지면 아이쿠!','새 구역 저중력: 보라빛 구역 안에서는 몸이 가벼워져서 더 높이, 더 멀리 뛰고 천천히 떨어져요.','새 장치 순간이동 포탈: 포탈에 들어가면 반대쪽 출구로 슝! 발판을 밟아야 켜지는 포탈도 있고, 출구에 누가 서 있으면 비켜 줄 때까지 기다려요.','새 탈것 왕복 우주선: 혼자서 양쪽 끝을 오가고, 끝에 닿으면 잠깐 쉬었다가 다시 출발해요. 쉬는 동안 올라타요.']],
      ['우주 스테이지', ['6-1 둥실둥실 저중력: 저중력 구역에서 크게 뛰어 넓은 틈과 높은 벽을 넘어요. 열쇠는 친구 머리를 밟고 닿아요.','6-2 순간이동 포탈: 한 명이 발판을 밟아 포탈을 켜면 벽 너머로 이동! 건너간 친구는 반대쪽 발판으로 포탈을 계속 켜 줘요.','6-3 우주 왕복선: 왕복선 두 대를 갈아타며 우주를 건너요. 놓치면 다음 왕복선을 기다려요.','6-4 저중력 탑 쌓기: 저중력에서 탑을 쌓으면 아주 높이 닿아요. 벽 위 발판을 밟고 있으면 아래 문이 열려요.','6-5 우주 정거장: 저중력 · 포탈 · 탑 쌓기 · 왕복선까지, 배운 걸 모두 써서 우주 정거장 문으로!']],
      ['2~12명 모두 즐겁게', ['우주도 인원에 맞춰 커져요. 왕복 우주선은 2~4명이면 3칸, 5~8명이면 4칸, 9~12명이면 5칸이에요.','3명부터는 6-4와 6-5의 열쇠가 한 칸 더 높아져서 세 명이 탑을 쌓아야 닿아요.','6-4는 문 건너편에도 발판이 있어서, 둘이서 해도 먼저 건너간 친구가 문을 열어 줄 수 있어요.','문 너머 자리를 넉넉하게 만들어서 먼저 도착한 친구들이 뒤에 오는 친구 길을 막지 않아요.']],
      ['바뀐 점', ['협동 랭킹은 이제 30스테이지를 모두 깬 기록으로 겨뤄요. 25스테이지 때의 기록은 지우지 않고 보관하지만 새 랭킹에는 나오지 않아요.']],
    ] },
    { v: '3.5', date: '2026.12.14', title: '협동 모험 5테마 · 하늘', secs: [
      ['☁️ 5테마 하늘', ['협동 모험에 5테마 하늘 5개(5-1 ~ 5-5)가 생겨서 모두 25스테이지가 됐어요. 숲 → 도시 → 설산 → 화산 → 하늘 순서로 이어져요.','무지개가 뜬 하늘에 뭉게구름 섬, 별꽃, 저 아래 구름 바다로 꾸몄어요. 구름 바다로 떨어지면 아이쿠!','새 발판 사라지는 구름: 올라서면 구름이 흔들리다가 잠시 뒤 펑 사라져요. 아무도 없으면 조금 뒤 다시 생기니 한 명씩 차례로 건너요.','새 장치 바람 기둥: 바람 속에 들어가면 몸이 둥실 떠올라요. 바람개비 스위치 발판으로 바람을 켜고 끌 수 있어요.','새 탈것 열기구: 아직 못 건넌 친구가 모두 타면 하늘 위 섬까지 날아가요.']],
      ['하늘 스테이지', ['5-1 사라지는 구름: 구름이 사라지기 전에 건너요. 친구가 밟은 구름은 다시 생길 때까지 기다려요.','5-2 바람 타고 위로: 바람 기둥을 타고 높은 구름 언덕으로 올라가요. 열쇠는 친구 머리를 밟고 닿아요.','5-3 바람개비 스위치: 한 명이 발판을 밟아 바람을 켜면 다른 친구가 위로 올라가 다른 발판을 밟아 바람을 계속 켜 둬요.','5-4 열기구 여행: 다 같이 열기구를 타고 떠 있는 섬으로! 섬에서는 발판으로 바람을 켜 열쇠를 가져와요.','5-5 구름 성 꼭대기: 구름 · 바람개비 · 탑 쌓기 · 열기구까지, 배운 걸 모두 써서 구름 성 꼭대기 문으로!']],
      ['2~12명 모두 즐겁게', ['하늘도 인원에 맞춰 커져요. 열기구는 12명이면 11칸이 되고, 인원이 많으면 풍선도 더 많이 달려요.','3명부터는 5-5의 열쇠가 한 칸 더 높아져서 세 명이 탑을 쌓아야 닿아요.','구름 위 친구의 머리에 올라타 있어도 구름을 밟은 것으로 쳐요. 구름이 다시 생길 자리에 누가 있으면 비켜 줄 때까지 기다렸다가 생겨요.']],
      ['바뀐 점', ['협동 랭킹은 이제 25스테이지를 모두 깬 기록으로 겨뤄요. 20스테이지 때의 기록은 지우지 않고 보관하지만 새 랭킹에는 나오지 않아요.']],
    ] },
    { v: '3.4', date: '2026.12.14', title: '협동 모험 4테마 · 화산', secs: [
      ['🌋 4테마 화산', ['협동 모험에 4테마 화산 5개(4-1 ~ 4-5)가 생겨서 모두 20스테이지가 됐어요. 숲 → 도시 → 설산 → 화산 순서로 이어져요.', '해 질 녘 화산에 검은 바위 땅, 끓는 용암, 날리는 불티로 꾸몄어요. 용암에 빠지면 아이쿠!', '새 장애물 불기둥: 땅에서 불이 솟았다가 쉬었다가 해요. 연기만 날 때는 곧 뿜는다는 신호예요. 불이 쉴 때 달려서 지나가요.', '새 발판 돌다리: 용암 위에 뜬 돌에는 정원이 있어요. 정원보다 많이 올라타면 돌이 천천히 가라앉으니 차례로 건너요.']],
      ['화산 스테이지', ['4-1 불기둥이 쉴 때: 불기둥이 쉬는 틈에 지나가요. 나란한 두 불기둥은 번갈아 뿜으니 가운데에서 잠깐 기다려요.', '4-2 돌다리는 조심조심: 돌 위 숫자가 정원이에요. 숫자가 빨갛게 되면 가라앉는 중이니 얼른 내려요.', '4-3 바위로 불구멍 막기: 바위를 밀어 불구멍에 떨어뜨리면 그 위로 건널 수 있어요. 발판을 밟고 있는 동안에는 가운데 불기둥이 꺼져요.', '4-4 용암 강 건너기: 돌 뗏목을 타고 용암 강을 건넌 뒤 불기둥, 돌다리, 승강기를 지나 절벽 위 문으로!', '4-5 분화구 꼭대기: 바위 · 돌다리 · 승강기 · 발판 · 탑 쌓기 · 케이블카까지, 배운 걸 모두 써서 분화구 꼭대기 문으로!']],
      ['2~12명 모두 즐겁게', ['화산도 인원에 맞춰 커져요. 돌다리 정원은 2~3명일 때 1명, 4~6명일 때 2명, 7~9명일 때 3명, 10~12명일 때 4명이고 돌도 그만큼 넓어져요.', '돌 뗏목과 케이블카는 12명이면 11칸이 되고, 바위는 인원의 절반(2~6명)이 밀어야 움직여요.', '바위를 반대쪽으로 밀어 버려도 다시 밀어 올 수 있고, 바위가 지나간 불기둥은 잠깐 동안 연기만 나요.']],
      ['바뀐 점', ['협동 랭킹은 이제 20스테이지를 모두 깬 기록으로 겨뤄요. 15스테이지 때의 기록은 지우지 않고 보관하지만 새 랭킹에는 나오지 않아요.']],
    ] },
    { v: '3.3', date: '2026.12.14', title: '협동 모험 3테마 · 설산', secs: [
      ['❄️ 3테마 설산', ['협동 모험에 3테마 설산 5개(3-1 ~ 3-5)가 생겨서 모두 15스테이지가 됐어요. 숲 → 도시 → 설산 순서로 이어져요.', '눈 내리는 설산에 얼음 땅, 얼음물, 눈사람과 전나무로 꾸몄어요.', '새 장애물 고드름: 천장에 매달려 있어요. 밑을 걸어서 지나가면 괜찮지만, 뛰어서 머리가 닿으면 아이쿠!', '새 탈것 케이블카: 줄을 따라 비스듬히 오르내려요. 아직 못 건넌 친구가 모두 타야 움직여요.']],
      ['설산 스테이지', ['3-1 고드름 동굴: 낮은 동굴은 걸어서 지나가고, 열쇠는 고드름이 없는 쪽에서 친구 머리를 밟고 올라가요.', '3-2 얼음배를 타고: 얼음물 위를 얼음배로 건너요. 고드름 밑에서는 뛰지 말고, 섬에서는 고드름 사이로 뛰어 열쇠를 잡아요.', '3-3 얼음 블록 떨어뜨리기: 얼음 블록을 절벽 아래 버튼 위로 떨어뜨리면 얼음 벽이 열려요. 두 번째 블록은 물구덩이를 메워요.', '3-4 케이블카 타고 산 위로: 케이블카로 산에 올라 동굴에서 열쇠를 줍고, 발판으로 얼음 벽을 연 다음 반대쪽 케이블카로 내려가요.', '3-5 얼음 성 꼭대기: 동굴 · 승강기 · 발판 · 탑 쌓기 · 케이블카까지, 배운 걸 모두 써서 성 꼭대기 문으로!']],
      ['2~12명 모두 즐겁게', ['설산도 인원에 맞춰 커져요. 얼음배와 케이블카는 12명이면 11칸이 되고, 얼음 블록은 인원의 절반(2~6명)이 밀어야 움직여요.', '3명부터는 3-5의 열쇠가 한 칸 더 높아져서 세 명이 탑을 쌓아야 닿아요.', '3-3에서 블록을 밀기 전에 절벽 아래로 먼저 내려가도 얼음 발판을 밟고 다시 올라올 수 있어요.']],
      ['바뀐 점', ['협동 랭킹은 이제 15스테이지를 모두 깬 기록으로 겨뤄요. 10스테이지 때의 기록은 지우지 않고 보관하지만 새 랭킹에는 나오지 않아요.', '뗏목 · 얼음배 끝에 걸쳐 서 있다가 건너편 땅에 먼저 발이 닿아도 뗏목이 되돌아가지 않아요.']],
    ] },
    { v: '3.2', date: '2026.12.14', title: '협동 모험 10스테이지 · 숲과 도시', secs: [
      ['🤝 협동 모험', ['스테이지가 5개에서 10개로 늘었어요. 1테마 숲 5개(1-1 ~ 1-5)를 깨면 2테마 도시 5개(2-1 ~ 2-5)가 이어져요.', '🌲 숲 테마: 나무와 꽃이 있는 숲길, 강물 위 통나무 뗏목, 덩굴 승강기, 통나무 울타리로 새로 꾸몄어요.', '🏙️ 도시 테마: 해 질 녘 건물 옥상을 건너요. 건물 사이로 떨어지면 아이쿠!']],
      ['도시 스테이지', ['2-1 옥상 건너뛰기: 건물 사이를 폴짝 뛰고, 친구 머리를 밟아 전광판 위 열쇠를 잡아요.', '2-2 택배 상자 배달: 상자를 버튼 위에 밀어 두면 셔터가 계속 열려 있어요. 두 번째 상자는 왼쪽으로 밀어 계단으로!', '2-3 위층 아래층: 위층과 아래층으로 나뉘어 서로 셔터를 열어 줘요.', '2-4 곤돌라 환승: 곤돌라 → 승강기 → 높은 곤돌라로 갈아타고, 높이 뜬 열쇠는 뛰어서 잡아요.', '2-5 네온 타워 꼭대기: 상자로 구덩이를 메우고, 승강기를 타고, 탑을 쌓아 꼭대기까지! 배운 걸 모두 써요.']],
      ['2~12명 모두 즐겁게', ['협동 모험 권장 인원은 2~12명이에요. 인원이 많을수록 뗏목 · 곤돌라 · 승강기가 넓어져요 (12명이면 뗏목과 곤돌라가 11칸).', '같이 밀어야 하는 상자는 인원의 절반(2~6명), 승강기는 2~4명이 타야 움직여요. 8명부터는 숲 1-3의 발판이 3개가 돼요.', '승강기에 마지막 한두 명만 남아도 탈 수 있고, 도착한 뗏목 · 곤돌라 · 승강기는 모두 내릴 때까지 기다려 줘요.', '문 앞에 친구들이 몰려 있어도 열쇠를 든 친구가 문 근처(친구 머리 위 포함)에만 오면 문이 열려요.']],
      ['바뀐 점', ['협동 랭킹은 이제 10스테이지를 모두 깬 기록으로 겨뤄요. 5스테이지 때의 기록은 지우지 않고 보관하지만 새 랭킹에는 나오지 않아요.', '화면 왼쪽 위에 테마와 스테이지 번호(예: 도시 2-3)와 전체 진행(8 / 10)이 보여요.']],
    ] },
    { v: '3.1', date: '2026.12.13', title: '두더지 잡기 새 방식', secs: [
      ['🔨 두더지 잡기', ['이제 망치가 저절로 움직이지 않아요. 3×3 구멍 9개에서 올라오는 두더지를 직접 터치(클릭)해서 잡아요.', '키보드로는 숫자 1~9로 칠 수 있어요 (1 2 3이 윗줄, 숫자패드는 7 8 9가 윗줄).', '10마리를 연속으로 잡으면 보너스 +3점! 빈 구멍을 치면 잠깐 손이 멈춰요.', '별 기준이 55 · 100 · 130점으로 바뀌었어요.']],
    ] },
    { v: '3.0', date: '2026.12.13', title: '두더지 잡기 · 가위바위보', secs: [
      ['새 미니게임', ['🔨 두더지 잡기: 뿅망치가 구멍 위를 왔다 갔다 해요. 두더지가 올라온 구멍 위에서 눌러 콩! 구멍 한가운데를 맞히면 +1점, 황금 두더지는 3점. 폭탄은 치면 안 돼요! 40초 동안 몇 점까지?', '✌️ 가위바위보: "가위바위보!" 상대가 손을 내면 내 손이 바위 → 가위 → 보 차례로 바뀌어요. 이겨라 · 져라 · 비겨라 문제에 맞는 손이 됐을 때 눌러요. 맞힐수록 빨라져요.']],
      ['바뀐 점', ['미니게임이 25종이 되어 별을 75개까지 모을 수 있어요.', '게임 고르기 화면을 25종이 한눈에 보이게 다시 정리했어요.', '실시간 랭킹 · 대결 파티 · 오늘의 도전에도 새 게임이 들어가요.']],
      ['밸런스 점검', ['25종을 실력별로 모두 점검했어요. 너무 어려웠던 두 게임의 별 기준을 낮췄어요. 이미 받은 별은 그대로예요.', '👟 다다다 달리기: 별 기준 1300 · 1600 · 1800점 → 1200 · 1500 · 1800점', '⚡ 번쩍 반응: 별 기준 1100 · 1600 · 1900점 → 1000 · 1500 · 1850점']],
    ] },
    { v: '2.9', date: '2026.12.13', title: '창던지기 새 단장', secs: [
      ['🏹 창던지기', ['이제 던지는 곳에서 저절로 멈춰요. 선을 밟을 걱정 없이 조준에만 집중하세요!', '멈추면 각도 바늘이 흔들려요. 초록 칸(38~48°)에서 누르면 각도가 정해져요.', '다음엔 힘 게이지가 차올라요. 끝의 금색 칸에서 누르면 가장 세게 던져요. 각도와 힘을 모두 맞추면 PERFECT!', '빨리 달려올수록 더 멀리 날아가요. 잘 던지면 90m도 넘어가요.', '날아가는 창에 꼬리가 생기고, 떨어지면 흙먼지와 함께 줄자로 거리를 재 줘요. 최고 기록 자리도 노란 선으로 보여 줘요.']],
    ] },
    { v: '2.8', date: '2026.12.13', title: '갈수록 어렵게', secs: [
      ['✈️ 종이비행기', ['멀리 갈수록 장애물이 늘어나요: 150m부터 새가 많아지고, 250m부터 연(연줄에 걸리면 끝!), 400m부터 먹구름(아래로 쑥 가라앉아요), 550m부터 새 떼가 나타나요.', '새 구간에 들어가면 화면에 알려 줘요.', '별 기준이 350 · 700 · 1100m로 바뀌었어요.']],
      ['🪢 줄넘기 · 🍡 떡 쌓기', ['10번(10층)마다 속도가 한 단계씩 빨라지고, "속도 UP!"으로 알려 줘요. 화면에 지금 속도 단계가 보여요.', '떡 쌓기 별 3개 기준이 40점으로 바뀌었어요.']],
    ] },
    { v: '2.7', date: '2026.12.13', title: '새 미니게임 3종', secs: [
      ['새 미니게임', ['✈️ 종이비행기: 각도를 맞춰 날리고, 누르고 있으면 위로! 상승 기류를 타고 나무와 새를 피해 멀리 보내요.', '🟥 딱지치기: 칠 곳과 힘을 차례로 정해 상대 딱지를 넘겨요. 상대가 바뀔수록 딱지가 무거워져요.', '🏹 창던지기: 연타로 달리다가 길게 눌러 각도를 올리고, 선을 밟기 전에 던져요.']],
      ['바뀐 점', ['미니게임이 23종이 되어 별을 69개까지 모을 수 있어요.', '실시간 랭킹·대결 파티·오늘의 도전(12월 14일부터)에도 새 게임이 들어가요.', '게임 고르기 화면을 23종이 한눈에 보이게 바꿨어요.']],
    ] },
    { v: '2.6', date: '2026.12.13', title: '업적', secs: [
      ['새 기능', ['🏅 업적 31개: 첫 화면의 업적 버튼에서 모아 볼 수 있어요.', '혼자 하기 · 별 모으기 · 캐릭터 · 오늘의 도전 · 실시간 랭킹 · 대결 파티 · 협동 모험 · 채팅까지 여러 가지 도전이 있어요.', '업적을 이루면 화면 위에 바로 알려 줘요. 아직 못 이룬 업적은 얼마나 남았는지 보여 줘요.', '지금까지 모은 별과 기록으로 이미 이룬 업적은 바로 채워져요.', '업적도 내 기록과 함께 서버에 안전하게 보관돼요.']],
    ] },
    { v: '2.5', date: '2026.12.13', title: '새 친구 10명', secs: [
      ['새 캐릭터', ['🐿️ 다람 · 🦉 부엉 · 🐭 찍찍 · 🐼 판다 · 🐑 복슬', '🦌 꽃순 · 🐉 용용 · 🐳 고롱 · 🦄 반짝 · 🤖 로보', '별 27개부터 하나씩 열려요. 마지막 친구는 별 56개!', '이제 캐릭터가 모두 22종이에요. 멀티 방에서도 새 캐릭터로 함께 놀 수 있어요.']],
      ['바뀐 점', ['캐릭터 고르기 화면을 22종이 한눈에 보이게 바꿨어요.', '첫 화면에서 22명의 친구들이 줄지어 행진해요.']],
    ] },
    { v: '2.4', date: '2026.12.13', title: '오늘의 도전', secs: [
      ['새 기능', ['🔥 오늘의 도전: 매일 미니게임 하나가 오늘의 게임으로 정해져요. 첫 화면 아래 버튼으로 바로 도전!', '오늘의 도전 랭킹은 그날 기록만으로 겨루고, 밤 12시(한국 시간)에 새로 시작해요.', '오늘의 1등이 바뀌면 모두에게 소식이 떠요.', '👢 방장은 대기실에서 다른 사람 자리의 ✕ 를 눌러 내보낼 수 있어요. 내보낸 사람은 그 방에 다시 못 들어와요.']],
      ['바뀐 점', ['연결이 잠깐 끊겨도 15초 안에 다시 이어지면 방과 게임에 그대로 돌아와요. (휴대폰 신호가 약할 때)', '방장의 연결이 끊기면 바로 다음 사람이 방장이 돼요.', '닉네임과 채팅의 나쁜 말은 ＊ 로 가려져요.']],
    ] },
    { v: '2.3', date: '2026.12.13', title: '모두의 놀이터', secs: [
      ['새 기능', ['🌐 공개 방: 누구나 공개 방 목록에서 골라 들어올 수 있어요.', '🔒 친구 전용 방: 초대 코드를 아는 친구만 들어와요.', '⚡ 빠른 참가: 사람이 모여 있는 공개 방으로 바로 들어가요. 열린 방이 없으면 새 공개 방을 만들어요.', '방장은 대기실 왼쪽 위 표시를 눌러 공개 / 친구 전용을 바꿀 수 있어요.', '방은 공개·친구 전용을 합쳐 최대 100개까지 열려요.']],
      ['바뀐 점', ['대기실 채팅창이 초대 코드와 내 자리를 가리지 않게 오른쪽 위로 옮겼어요.', '게임 중 채팅창을 작게 줄여 캐릭터가 가려지지 않아요.', '통신량을 크게 줄여 더 가볍고 끊김 없이 즐길 수 있어요.', '서버가 항상 켜져 있어 기다리지 않고 바로 시작해요.']],
    ] },
    { v: '2.1', date: '2026.12.11', title: '수다 떨면서 놀자', secs: [
      ['새 기능', ['💬 방 채팅: 대기실과 게임 중에 글로 이야기해요. (Enter 키 또는 💬 버튼)', '자주 쓰는 말은 한 번에 보내는 빠른 말 버튼이 있어요.', '🎤 음성 채팅: 🎤 버튼을 누르면 같은 방 친구들과 목소리로 이야기해요. 한 번 더 누르면 음소거, ✕ 로 끄기.', '누가 들어오고 나갔는지, 누가 음성에 참여했는지 채팅창에 알려 줘요.']],
      ['랭킹', ['서버 기록이 지워져도, 게임에 다시 들어오면 내 기기에 남아 있는 최고 기록으로 랭킹이 자동으로 되살아나요.', '랭킹을 영구 저장소에 보관해서, 서버가 쉬었다 켜져도 기록이 사라지지 않아요.', '탭을 두 개 열어 놓고 놀아도 최고 기록이 서로 덮어써지지 않아요.']],
      ['알아 두기', ['음성 채팅은 인터넷 링크(https)로 들어왔을 때만 쓸 수 있고, 마이크 허용이 필요해요.', '회사·학교 통신망이나 일부 휴대폰 통신망에서는 목소리가 연결되지 않을 수 있어요.']],
    ] },
    { v: '2.0', date: '2026.12.11', title: '미니게임 2탄', secs: [
      ['새 미니게임 10종', ['🌿 덩굴 그네 — 덩굴에서 덩굴로 날아가요', '🕳️ 쿵쿵 내려가기 — 구멍을 찾아 지하로', '💥 펑펑 대포 — 풍선을 맞혀요', '⚾ 깡! 홈런 — 딱 맞춰 휘둘러요', '☁️ 통통 구름 — 구름을 밟고 하늘 끝까지', '🪨 징검다리 — 톡 한 칸, 꾸욱 두 칸', '🪐 별 건너기 — 별에서 별로 폴짝', '🥁 쿵짝 박자 — 박자에 맞춰 북 치기', '🎯 빙글 다트 — 도는 과녁에 다트 꽂기', '🔷 모양 맞추기 — 문과 같은 모양 들기'], true],
      ['바뀐 점', ['미니게임이 20종으로 늘어, 별을 60개까지 모을 수 있어요.', '실시간 랭킹에 새 게임 10종의 순위가 생겼어요. 종합 랭킹은 20종 순위 점수를 모두 더해요.', '대결 파티는 20종 가운데서 무작위로 골라요.', '게임 고르기 화면을 20종이 한눈에 보이게 바꿨어요.', '패치노트 화면이 생겼어요.']],
    ] },
    { v: '1.2', date: '2026.12.11', title: '어디서나 같이', secs: [
      ['온라인', ['인터넷 서버를 열었어요. 링크만 있으면 멀리 있는 친구와도 멀티와 랭킹을 즐길 수 있어요.']],
      ['고친 점', ['초대 링크 주소가 잘못 만들어지던 문제를 고쳤어요.']],
    ] },
    { v: '1.1', date: '2026.12.11', title: '같이 놀자', secs: [
      ['새 기능', ['처음 들어오면 닉네임을 만들어요.', '6자리 초대 코드 · 초대 링크 · QR 코드로 방에 들어와요 (최대 12명).', '협동 모험: 모두 힘을 합쳐 열쇠를 들고 문까지, 5개 스테이지.', '실시간 랭킹: 게임별 · 종합 · 협동 모험.']],
    ] },
    { v: '1.0', date: '2026.12.11', title: '첫 공개', secs: [
      ['', ['버튼 하나로 즐기는 미니게임 10종', '캐릭터 12종 (별을 모아 열어요)', '최대 12명 대결 파티']],
    ] },
  ];

  // ── 저장 ──
  const Save = {
    d: { best: {}, ci: 0, name: '', uid: '', snd: true, bgm: true },
    load() {
      try {
        const o = JSON.parse(localStorage.getItem('pyong_party_v1') || 'null');
        if (o && typeof o === 'object') Object.assign(this.d, o);
      } catch (e) { }
      if (!this.d.best || typeof this.d.best !== 'object') this.d.best = {};
      if (!this.d.cbest || typeof this.d.cbest !== 'object') this.d.cbest = {};
      if (!this.d.pc || typeof this.d.pc !== 'object') this.d.pc = {};
      for (const k of ['last', 'lastz', 'sprout']) if (!this.d[k] || typeof this.d[k] !== 'object') this.d[k] = {};   // 게임별 지난 판 점수 (챌린지 · 캐주얼)   // 게임별로 해 본 판 수 (처음 해 본 판인지 알려고)
      if (this.d.mode !== 'casual') this.d.mode = 'challenge';
      this.d.ci = (((this.d.ci | 0) % NC) + NC) % NC;
      if (typeof this.d.sk !== 'string' || (this.d.sk[0] === 'c' && !Skin.crewId(this.d.sk))) this.d.sk = '';   // 커스텀 캐릭터 (그림은 Skin.ready 뒤에 다시 확인)
      if (!/^[a-z0-9]{8,32}$/.test(this.d.uid || '')) {
        let u = ''; for (let i = 0; i < 16; i++) u += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)];
        this.d.uid = u; this.store();
      }
    },
    store() {
      try { // 다른 탭에서 세운 최고 기록을 덮어쓰지 않게, 저장된 것과 게임별로 더 높은 쪽을 남긴다
        const o = JSON.parse(localStorage.getItem('pyong_party_v1') || 'null');
        if (o && o.best && typeof o.best === 'object' && o.uid === this.d.uid) for (const k in o.best) if ((o.best[k] | 0) > (this.d.best[k] | 0)) this.d.best[k] = o.best[k] | 0;
      } catch (e) { }
      try { localStorage.setItem('pyong_party_v1', JSON.stringify(this.d)); } catch (e) { }
    },
  };
  Save.load();
  // 이 기기에 저장된 그림을 다 읽으면: 지워진 그림이면 기본으로, 고른 그림을 1999 번으로 올린다
  Skin.ready.then(() => {
    const v = Skin.valid(Save.d.sk); if (v !== Save.d.sk) { Save.d.sk = v; Save.store(); hello(); }
    Skin.useMine(Save.d.sk, Save.d.ci);
    if (screen === 'title') syncTitle(); else if (screen === 'chars') openChars();
    if (Net.room) { shareSkin(Net.room); if (screen === 'lobby') renderLobby(); }   // 초대 링크로 먼저 들어와 있었으면 이제 그림을 나눈다
  });
  if (!HTTP && REMOTE) $('#cu-mk').href = REMOTE + '/crew-maker.html';   // 단일 HTML 파일에는 만들기 화면이 없다
  AU.on = Save.d.snd !== false; AU.bgmOn = Save.d.bgm !== false;
  // 설정: 소리 크기(0~10) · 진동 · 화면 흔들림 · 색약 모드
  const lv = (v, d) => v == null || isNaN(v) ? d : Math.max(0, Math.min(10, v | 0));
  function applyOpt() {
    AU.sfxV = lv(Save.d.sfxV, 10) / 10; AU.bgmV = lv(Save.d.bgmV, 10) / 10; AU.setVol();
    OPT.vib = Save.d.vib !== false; OPT.shake = Save.d.shake !== false; OPT.cb = !!Save.d.cb;
  }
  applyOpt();
  const bestOf = m => Save.d.best[m.id] | 0;
  const cbestOf = m => Save.d.cbest[m.id] | 0;   // 캐주얼 모드 최고 기록 (랭킹·별 없음)
  const casual = () => Save.d.mode === 'casual';
  const starsOf = (m, sc) => m.stars.filter(v => (sc == null ? bestOf(m) : sc) >= v).length;
  const totalStars = () => GAMES.reduce((a, m) => a + starsOf(m), 0);
  // 🌱 새싹 도장: 캐주얼에서 그 게임의 챌린지 ★1 기준을 넘기면 받는다 (연습 → 챌린지로 넘어가는 길)
  const sproutOf = m => !!Save.d.sprout[m.id], sproutN = () => GAMES.filter(sproutOf).length;
  const ASSIST = new Set(ASSIST_GAMES);   // 캐주얼에서 도우미가 판 내내 켜지는 게임 (kinds.js)
  const starHtml = n => '<b>' + '★'.repeat(n) + '</b>' + '★'.repeat(3 - n);

  // ───────── 업적 ─────────
  // Save.d.ach = { 업적id: 달성 시각 }, Save.d.st = 누적 기록(숫자들, dlast = 마지막 오늘의 도전 날짜). 같은 uid로 서버에도 보관해, 이 기기 기록이 지워지거나 낮아지면 되살린다.
  const bits = n => { let c = 0; for (n >>>= 0; n; n &= n - 1) c++; return c; };
  const ST = k => (Save.d.st && Save.d.st[k]) | 0;
  const played = () => GAMES.filter(m => bestOf(m) > 0 || cbestOf(m) > 0).length;
  const threeStar = () => GAMES.filter(m => starsOf(m) === 3).length;
  // [id, 아이콘, 이름, 설명, 목표, 현재값()]
  const ACHS = [
    ['first', '🎈', '첫 걸음', '미니게임 한 판 하기', 1, () => ST('plays')],
    ['play50', '🎮', '단골손님', '미니게임 50판 하기', 50, () => ST('plays')],
    ['play300', '🕹️', '뿅뿅 박사', '미니게임 300판 하기', 300, () => ST('plays')],
    ['rec10', '📈', '쑥쑥 성장', '최고 기록 10번 갱신', 10, () => ST('recs')],
    ['rec50', '🚀', '한계 돌파', '최고 기록 50번 갱신', 50, () => ST('recs')],
    ['explore', '🗺️', '탐험가', GAMES.length + '종 모두 해 보기', GAMES.length, played],
    ['star10', '⭐', '반짝 별', '별 10개 모으기', 10, () => totalStars()],
    ['star30', '🌟', '별 수집가', '별 30개 모으기', 30, () => totalStars()],
    ['star60', '🌠', '밤하늘 주인', '별 60개 모으기', 60, () => totalStars()],
    ['three5', '🏅', '완벽주의', '별 3개 받은 게임 5종', 5, threeStar],
    ['three10', '💎', '빛나는 실력', '별 3개 받은 게임 10종', 10, threeStar],
    ['sprout10', '🌱', '새싹 키우기', '캐주얼 새싹 도장 10개', 10, () => sproutN()],
    ['friend', '🐾', '새 친구', '새 캐릭터 하나 열기', NEED[12], () => totalStars()],
    ['allchar', '🎉', '모두 모여라', '캐릭터 22종 모두 열기', NEED[NC - 1], () => totalStars()],
    ['dress', '👗', '변신 놀이', '캐릭터 5종으로 놀기', 5, () => bits(ST('used'))],
    ['daily1', '🔥', '오늘도 도전', '오늘의 도전 참가하기', 1, () => ST('dcount')],
    ['daily7', '📅', '개근상', '오늘의 도전 7일 참가', 7, () => ST('dcount')],
    ['streak3', '⚡', '3일 연속', '오늘의 도전 3일 연속', 3, () => ST('dbeststk')],
    ['top10', '🏆', '랭커', '랭킹 10등 안에 들기', 1, () => ST('top10')],
    ['top1', '🥇', '챔피언', '랭킹 1등 하기', 1, () => ST('top1')],
    ['dking', '👑', '오늘의 왕', '오늘의 도전 1등 하기', 1, () => ST('dtop1')],
    ['party1', '⚔️', '첫 대결', '대결 파티 끝까지 하기', 1, () => ST('parties')],
    ['win1', '🎊', '파티의 주인공', '대결 파티 최종 1등', 1, () => ST('wins')],
    ['win5', '💪', '무적의 챔피언', '대결 파티 최종 1등 5번', 5, () => ST('wins')],
    ['round10', '🥳', '라운드 사냥꾼', '대결 라운드 1등 10번', 10, () => ST('rwins')],
    ['coop1', '🤝', '함께라면', '협동 모험 끝까지 깨기', 1, () => ST('coops')],
    ['coop5', '🏰', '모험 단짝', '협동 모험 5번 깨기', 5, () => ST('coops')],
    ['safe', '😇', '무사고 모험', '아이쿠 0번으로 협동 클리어', 1, () => ST('safe')],
    ['crowd', '🎪', '왁자지껄', '6명 이상과 끝까지 놀기', 1, () => ST('crowd')],
    ['chat', '💬', '수다쟁이', '채팅 30번 보내기', 30, () => ST('chats')],
    ['host', '🏠', '방장님', '방 3번 만들기', 3, () => ST('hosts')],
    ['owl', '🌙', '올빼미', '밤 12시~새벽 4시에 놀기', 1, () => ST('night')],
  ];
  const Ach = {
    queue: [], showing: false, syncT: 0,
    done(id) { return !!(Save.d.ach && Save.d.ach[id]); },
    count() { return ACHS.filter(a => this.done(a[0])).length; },
    add(k, n) { Save.d.st = Save.d.st || {}; Save.d.st[k] = (Save.d.st[k] | 0) + (n == null ? 1 : n); },
    max(k, n) { Save.d.st = Save.d.st || {}; if (n > (Save.d.st[k] | 0)) Save.d.st[k] = n; },
    // 기록이 바뀔 때마다 부른다: 새로 이룬 업적을 알리고 저장·서버 보관
    check(quiet) {
      Save.d.ach = Save.d.ach || {};
      const fresh = [];
      for (const a of ACHS) if (!Save.d.ach[a[0]] && a[5]() >= a[4]) { Save.d.ach[a[0]] = Date.now(); fresh.push(a); }
      if (fresh.length) { Save.d.achNew = (Save.d.achNew | 0) + fresh.length; if (!quiet) for (const a of fresh) this.queue.push(a); this.pop(); }
      Save.store(); this.sync();
      if (screen === 'title') syncTitle();
      return fresh;
    },
    sync() { clearTimeout(this.syncT); this.syncT = setTimeout(() => send({ t: 'ach', ach: Save.d.ach || {}, st: Save.d.st || {} }), 1600); },
    // 서버에 보관된 업적·누적 기록과 합치기
    merge(ach, st) {
      let ch = 0; Save.d.ach = Save.d.ach || {}; Save.d.st = Save.d.st || {};
      for (const [k, v] of Object.entries(ach || {})) if (ACHS.some(a => a[0] === k) && +v > 0 && (!Save.d.ach[k] || +v < Save.d.ach[k])) { if (!Save.d.ach[k]) ch++; Save.d.ach[k] = +v; }
      for (const [k, v] of Object.entries(st || {})) {
        if (k === 'dlast') { if (typeof v === 'string' && v > (Save.d.st.dlast || '')) Save.d.st.dlast = v; }
        else if ((+v | 0) > (Save.d.st[k] | 0)) Save.d.st[k] = +v | 0;
      }
      this.check(true);
      return ch;
    },
    pop() {
      if (this.showing || !this.queue.length) return;
      const a = this.queue.shift(), el = $('#achpop');
      this.showing = true;
      el.innerHTML = '<span class="ai">' + a[1] + '</span><span class="at"><small>업적 달성!</small>' + esc(a[2]) + '</span>';
      el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); S.perfect();
      setTimeout(() => { el.classList.remove('on'); setTimeout(() => { this.showing = false; this.pop(); }, 350); }, 2600);
    },
    // 한 판 끝날 때 (혼자 하기·대결 라운드 공통)
    played(ci) {
      this.add('plays');
      this.max('used', (ST('used') | (1 << (((ci | 0) % NC + NC) % NC))) >>> 0);
      const h = new Date().getHours(); if (h < 4) this.max('night', 1);
    },
    // 오늘의 도전 참가 (날마다 한 번)
    daily() {
      const d = kday(), last = Save.d.st && Save.d.st.dlast; if (last === d) return;
      const y = new Date(Date.now() + 9 * 3600000 - 86400000).toISOString().slice(0, 10);
      this.add('dcount'); Save.d.st.dstk = last === y ? ST('dstk') + 1 : 1; Save.d.st.dlast = d;
      this.max('dbeststk', ST('dstk'));
    },
  };
  function openAch() {
    const n = Ach.count();
    $('#achsum').textContent = '🏅 ' + n + ' / ' + ACHS.length;
    $('#achgrid').innerHTML = ACHS.map(a => {
      const ok = Ach.done(a[0]), cur = Math.min(a[4], a[5]()), pct = Math.round(cur / a[4] * 100);
      const when = ok ? new Date(Save.d.ach[a[0]]) : null;
      return '<div class="ach' + (ok ? ' ok' : '') + '"><span class="ai">' + a[1] + '</span><span class="tx"><b>' + esc(a[2]) + '<em>' + (ok ? '✔ ' + (when.getMonth() + 1) + '/' + when.getDate() : cur + ' / ' + a[4]) + '</em></b><small>' + esc(a[3]) + '</small><i><u style="width:' + pct + '%"></u></i></span></div>';
    }).join('');
    Save.d.achNew = 0; Save.store();
    show('ach');
  }

  // ── 화면 ──
  let screen = 'title';
  const touchDev = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  function show(id) {
    if (screen === 'mp' && id !== 'mp') send({ t: 'rooms', on: false });
    screen = id;
    $$('.scr').forEach(e => e.classList.toggle('on', e.id === 's-' + id));
    $('#quit').classList.toggle('on', id === 'play' && !Play.multi);
    syncPause();
    $('#b-set').classList.toggle('hide', id === 'play'); if (id === 'play') closeSet();
    if (id === 'title') syncInstall();
    $('#snd').style.display = (id === 'play' && Play.multi) || id === 'coop' || id === 'ach' ? 'none' : 'flex';   // 업적 화면: 마지막 줄과 겹치지 않게
    $('#cbar').classList.toggle('on', id === 'coop'); syncItem();
    $('#pad').classList.toggle('on', id === 'coop' && touchDev && !watching());
    if (id === 'title') syncTitle();
    syncComm();
  }
  function fit() {
    const s = Math.min(innerWidth / W, innerHeight / H);
    board.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
  }
  addEventListener('resize', fit); fit();
  let toastT = 0, newsT = 0;
  function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
  function news(s) { const t = $('#news'); t.textContent = s; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on'); clearTimeout(newsT); newsT = setTimeout(() => t.classList.remove('on'), 4500); }
  function charCanvas(ci, size, face, wide) { // wide: 꼬리·날개가 잘리지 않게 가로를 넓힘
    const c = document.createElement('canvas'); c.height = size; c.width = Math.round(size * (wide || 1));
    const s = size / 100, draw = () => { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); drawChar(x, c.width / 2, size * 0.92, ci, { s: s * 1.05, face: face || 'n' }); };
    draw(); if (ci >= 1000) skinReady(ci, draw);   // 그림 캐릭터: 그림이 오면 다시 그린다
    return c;
  }
  // 그리기 번호 (그림 캐릭터면 1000 이상, 아니면 기본 동물 번호)
  const myCi = () => Skin.drawId(Save.d.ci, Save.d.sk, 'me');
  const pci = p => p ? Skin.drawId(p.ci, p.sk, p.id === Net.id ? 'me' : p.id) : 0;
  // 캐릭터 얼굴 아이콘: 한 번 그려 CSS 로 등록해 두고 이름표 · 점수판 · 결과표 · 채팅에서 함께 쓴다
  const FACES = new Map(); let faceCss = null, faceN = 0;
  function faceCls(ci) {
    const e = ci >= 1000 ? SKINS.get(ci) : null; if (ci >= 1000 && !skinReady(ci)) return '';
    const key = e ? e.src : 'a' + ci; if (FACES.has(key)) return FACES.get(key);
    let cls = '';
    try {
      const c = document.createElement('canvas'); c.width = c.height = 56; const x = c.getContext('2d');
      if (e) drawChar(x, 28, 97, ci, { s: 1.14 }); else drawChar(x, 28, 53, ci, { s: 0.56 });
      const url = c.toDataURL(); cls = 'fc fc' + (++faceN);
      if (!faceCss) { faceCss = document.createElement('style'); document.head.appendChild(faceCss); }
      faceCss.sheet.insertRule('.fc' + faceN + '{background-image:url(' + url + ')}', faceCss.sheet.cssRules.length);
    } catch (err) { cls = ''; }
    FACES.set(key, cls); return cls;
  }
  const faceDot = ci => { const c = faceCls(ci); return c ? '<i class="' + c + '"></i>' : '<i style="background:' + charOf(ci).body + '"></i>'; };
  // 이 판에 함께 나올 캐릭터들. 대결: 방 친구들 → 그 크루들, 혼자: 내 크루. 기본 동물만 쓰면 null (예전 그대로)
  function castFor(seed, my) {
    const r = Play.multi || mstate === 'coop' ? Net.room : null, R = mulberry32((seed ^ 0x5bd1e995) | 0), all = [], add = c => { if (!all.includes(c)) all.push(c); };
    const mix = l => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
    const crewIds = sk => { const c = Skin.crews().find(c => c.id === String(sk || '').split(':')[1]); return c && String(sk)[0] === 'c' ? c.chars.map(h => h.id) : []; };
    if (r) {
      const ps = r.players.slice().sort((a, b) => a.id - b.id); mix(ps).forEach(p => add(pci(p)));
      if (ps.length < 2 || !all.some(c => c >= 1000)) return ps.length >= 5 ? all : null;
      mix([...new Set(ps.flatMap(p => crewIds(p.sk)))]).slice(0, 12).forEach(add);
    } else {
      if (my < 1000) return null;
      let ids = crewIds(Save.d.sk); if (!ids.length) { const cs = Skin.crews(); if (cs.length) ids = cs[Math.floor(R() * cs.length)].chars.map(h => h.id); }   // 올린 그림: 크루 하나가 함께 나온다
      add(my); mix(ids).forEach(add);
    }
    for (let i = 0; all.length < 6; i++) add(i);
    return all;
  }
  function syncTitle() {
    const b = $('#me-pill'); b.innerHTML = '';
    b.appendChild(charCanvas(myCi(), 104, 'h'));
    const n = document.createElement('span'); n.textContent = Save.d.name || '닉네임 만들기'; b.appendChild(n);
    const e = document.createElement('small'); e.textContent = '✎ 바꾸기'; b.appendChild(e);
    $('#online').classList.toggle('on', Net.ok);
    $('#online-n').textContent = '지금 ' + Math.max(1, Net.online) + '명 접속 중';
    $('#ver').textContent = 'v' + VERSION;
    const nb = $('#b-notes'), dot = nb.querySelector('.dot');
    if (!seenNow() && !dot) { const d = document.createElement('span'); d.className = 'dot'; d.textContent = 'NEW'; nb.appendChild(d); }
    else if (seenNow() && dot) dot.remove();
    const ab = $('#b-ach'), an = Save.d.achNew | 0;
    ab.innerHTML = '🏅 업적 <small class="cnt">' + Ach.count() + '/' + ACHS.length + '</small>' + (an ? '<span class="dot">+' + an + '</span>' : '');
    const dg = dailyGame(), db = $('#b-daily');
    db.textContent = '🔥 오늘의 도전 · ' + dg.icon + ' ' + dg.name + (Save.d.dday === kday() && Save.d.dbest ? ' · 오늘 내 기록 ' + Save.d.dbest + dg.unit : '');
    db.classList.add('on');
  }

  // ── 게임 진행기 (원버튼 미니게임) ──
  const Play = {
    g: null, meta: null, frames: 0, capF: 0, over: false, overT: 0, why: '', startAt: 0, started: false, lastC: 0,
    multi: false, label: '', best: 0, ci: 0, others: null, onOver: null, onEnd: null,
    casual: false, speed: 1, acc: 0, lives: 1, bank: 0, rv: 0, reT: 0, seed: 0, paused: false, goF: 0, goTxt: '시작!', assist: false, goal: 0, tapStart: false, waitTap: false,
    total() { return this.bank + (this.g ? this.g.score : 0); },
    start(meta, seed, o) {
      FX.clear();
      this.meta = meta; this.ci = o.ci; this.multi = !!o.multi; this.label = o.label || ''; this.best = o.best || 0;
      this.others = o.others || null; this.onOver = o.onOver || null; this.onEnd = o.onEnd || null;
      this.casual = !!o.casual; this.assist = this.casual; this.goal = o.goal || 0;   // 캐주얼: 처음 도우미가 판 내내 켜져 있다
      castSet(castFor(seed, o.ci), o.ci);
      this.g = meta.make({ rng: mulberry32(seed), ci: o.ci, assist: this.assist });
      Prank.clear(o.card); this.item = !!o.item;
      this.speed = this.casual ? 0.8 : o.speed || 1; this.acc = 0; this.lives = this.casual ? 3 : 1; this.bank = 0; this.rv = 0; this.reT = 0; this.seed = seed;
      this.frames = 0; this.capF = (o.cap || 0) * 60; this.over = false; this.overT = 0; this.why = '';
      this.started = false; this.startAt = performance.now() + (o.delay || 1500); this.lastC = 0; this.paused = false; this.goF = 0; this.goTxt = '시작!';
      // 누르면 시작 (규칙 G1): 한 번 실수하면 끝나고 가만히 있으면 금방 쓰러지는 게임은, 혼자 할 때 카운트다운 대신 내가 처음 누를 때 시작한다
      this.tapStart = !!o.tapStart; this.waitTap = this.tapStart; if (this.tapStart) { this.startAt = performance.now() + 450; this.goTxt = ''; this.tapMsg = '누르면 시작!'; }
      Input.reset(); Input.enabled = false;
      if (meta.noBgm) BGM.stop(); else BGM.play('game');
    },
    stop() { this.g = null; this.paused = false; Input.reset(); Input.enabled = false; },
    // 혼자 하기 일시정지: 판이 멈추고(남은 시간도 그대로), 계속하면 2초 세고 다시 움직인다
    pause() {
      if (!this.g || this.multi || this.over || this.paused) return false;
      this.paused = true; Input.reset(); Input.enabled = false; BGM.stop();
      return true;
    },
    resume() {
      if (!this.paused) return;
      this.paused = false; this.started = false; this.startAt = performance.now() + 2000; this.lastC = 0; this.goTxt = this.frames ? '계속!' : '시작!';
      if (this.tapStart) { this.waitTap = true; this.startAt = performance.now() + 350; this.goTxt = ''; this.tapMsg = '누르면 계속!'; }   // 누르면 다시 움직인다
      Input.reset(); Input.enabled = false;
      if (!this.meta.noBgm) BGM.play('game');
    },
    freeze() { if (this.g && !this.over) { this.over = true; this.why = 'time'; this.overT = 999; Input.enabled = false; } },
    step() {
      if (!this.g || this.paused) return;
      if (!this.started && this.waitTap) {
        if (performance.now() < this.startAt) return;
        Input.enabled = true;
        if (Input._p || Input.down || Input._t.length || Input._k.length) {   // 짧게 톡 친 것(누르고 바로 뗌)도 잡는다   // 시작 누름은 게임에 넘기지 않는다 (누르고 있는 것만 이어서)
          this.started = true; this.waitTap = false; this.goF = this.frames; Input._p = false; Input._t = []; Input._k = []; S.go();
        }
        return;
      }
      if (!this.started) {
        const left = this.startAt - performance.now(), c = Math.ceil(left / 1000);
        if (c !== this.lastC && c >= 1 && c <= 3) S.tick();
        this.lastC = c;
        if (left <= 0) { this.started = true; this.goF = this.frames; Input.reset(); Input.enabled = this.rv === 0; S.go(); }
        return;
      }
      if (this.rv > 0) {   // 캐주얼: 쓰러진 모습을 잠깐 보여 주고 새 판으로 이어 한다
        this.g.update(NOINP);
        if (--this.rv === 0) { this.bank += this.g.score; this.g = this.meta.make({ rng: mulberry32((this.seed + this.lives * 7919) | 0), ci: this.ci, assist: this.assist }); Input.reset(); Input.enabled = true; this.reT = 60; S.go(); if (this.tapStart) { this.started = false; this.waitTap = true; this.startAt = performance.now() + 350; this.reT = 0; Input.enabled = false; this.tapMsg = '누르면 다시 시작!'; } }
        FX.update(); return;
      }
      if (this.reT > 0) this.reT--;
      if (!this.over) {
        this.acc += this.speed;
        if (this.acc < 1) { FX.update(); return; }   // 캐주얼 0.8배속: 다섯 번에 한 번은 쉰다 (누른 건 다음 칸으로 넘어간다)
        do {   // 빨리 감기 카드(1.25배): 네 번에 한 번은 두 칸을 간다
        this.acc -= 1;
        const inp = Input.take();
        this.g.update(inp); this.frames++;
        if (this.g.dead && this.casual && this.lives > 1) { this.lives--; this.rv = 80; Input.enabled = false; Input.reset(); FX.update(); return; }
        const end = this.g.dead || this.g.fin, timeUp = this.capF > 0 && this.frames >= this.capF;
        if (end || timeUp) {
          this.over = true; this.overT = 0; this.why = this.g.dead ? 'dead' : (this.g.fin ? 'fin' : 'time');
          Input.enabled = false; Input.reset();
          if (this.why !== 'dead') S.win();
          if (this.onOver) this.onOver(this.total(), this.why);
        }
        } while (!this.over && this.acc >= 1);
      } else {
        if (this.g.dead || this.g.fin) this.g.update(NOINP);
        if (++this.overT === 80 && this.onEnd) this.onEnd(this.total(), this.why);
      }
      FX.update();
    },
    draw(g) {
      const now = performance.now();
      if (this.multi) Prank.begin(g, now); else g.save();
      g.save(); this.g.draw(g, this.others ? this.others() : []); g.restore();
      FX.draw(g);
      g.restore(); if (this.multi) Prank.over(g, now);
      g.fillStyle = 'rgba(59,42,74,.84)'; rr(g, 16, 14, 262, 74, 22); g.fill();
      txt(g, this.meta.name, 34, 35, 20, '#FFE9A8', 'left');
      const tot = this.total();
      txt(g, String(tot), 34, 64, 36, '#fff', 'left');
      const sw = g.measureText(String(tot)).width;
      txt(g, this.meta.unit, 40 + sw, 68, 20, '#C9B8E8', 'left');
      txt(g, this.multi ? this.label : '최고 ' + this.best, 262, 35, 18, '#C9B8E8', 'right');
      if (this.capF && this.started && !this.over) {
        const left = Math.ceil((this.capF - this.frames) / 60 / this.speed);
        txt(g, '남은 시간 ' + left, 262, 66, 20, left <= 10 ? '#FF8A8A' : '#fff', 'right');
      }
      // 혼자 하기: 지금 점수가 전체 랭킹 몇 등인지 실시간으로
      if (this.casual) {   // 캐주얼: 남은 목숨
        const gs = this.goal ? (tot >= this.goal ? '  ·  목표 달성!' : '  ·  목표 ' + this.goal) : '';
        g.fillStyle = 'rgba(43,138,62,.9)'; rr(g, 16, 94, gs ? 340 : 222, 34, 15); g.fill();
        txt(g, '🌱 캐주얼  ' + '♥'.repeat(this.lives) + '♡'.repeat(3 - this.lives) + gs, 30, 112, 20, tot >= this.goal && this.goal ? '#FFE066' : '#fff', 'left');
        if (this.rv > 0) {
          g.fillStyle = 'rgba(59,42,74,.35)'; g.fillRect(0, 0, W, H);
          txt(g, '아이쿠!', 640, 290, 110, '#FF8A8A', 'center', OL, 22);
          txt(g, '남은 목숨 ' + '♥'.repeat(this.lives) + ' · 이어서 다시!', 640, 400, 40, '#fff', 'center', OL);
        } else if (this.reT > 0 && !this.over) txt(g, '다시 시작!', 640, 330, 90, '#fff', 'center', OL, 20);
      } else if (!this.multi && Net.ok) {
        const b = Net.boards[this.meta.id];
        if (b && b.rows && b.rows.length) {
          const sc = tot, above = b.rows.filter(r => !r.me && r.score > sc).length;
          const s = above >= 50 ? '50등 밖' : (above + 1) + '등';
          g.fillStyle = 'rgba(112,72,232,.9)'; rr(g, 16, 94, 190, 34, 15); g.fill();
          txt(g, '🏆 실시간 ' + s, 30, 112, 20, '#fff', 'left');
        }
      }
      if (!this.started && this.waitTap) {
        g.fillStyle = 'rgba(59,42,74,.3)'; g.fillRect(0, 0, W, H);
        if (performance.now() >= this.startAt && screen === 'play' && !this.paused) {
          const bob = Math.sin(performance.now() / 180) * 6;
          txt(g, this.tapMsg, 640, 310 + bob, 92, '#FFD93B', 'center', OL, 22);
          txt(g, this.meta.ctl, 640, 400, 32, '#fff', 'center', OL, 8);
        }
      } else if (!this.started) {
        g.fillStyle = 'rgba(59,42,74,.25)'; g.fillRect(0, 0, W, H);
        const left = this.startAt - performance.now();
        if (left <= 3000 && screen === 'play') {
          const c = Math.max(1, Math.ceil(left / 1000)), f = 1 - (left / 1000 - (c - 1));
          txt(g, String(c), 640, 330, 200 - f * 50, '#FFD93B', 'center', OL, 26);
        }
      } else if (this.goTxt && this.frames - this.goF < 45 && !this.over && this.rv === 0) {
        txt(g, this.goTxt, 640, 330, 120, '#fff', 'center', OL, 22);
      }
      if (this.over) {
        const s = this.why === 'dead' ? (this.multi ? '탈락!' : '아이쿠!') : this.why === 'fin' ? '끝!' : '타임 업!';
        const k = Math.min(1, this.overT / 8);
        txt(g, s, 640, 300, 60 + 70 * k, this.why === 'dead' ? '#FF8A8A' : '#FFD93B', 'center', OL, 22);
        if (this.multi && this.overT > 40 && screen === 'play') {
          const left = Net.rEnd ? Math.max(0, Math.ceil((Net.rEnd - performance.now()) / 1000)) : 0;
          txt(g, '다른 친구들을 기다리는 중…', 640, 400, 34, '#fff', 'center', OL);
          if (left > 0) txt(g, '늦어도 ' + left + '초 뒤에 결과가 나와요', 640, 450, 24, '#FFE9A8', 'center', OL, 6);
          if (this.item) txt(g, '😈 장난 아이템은 계속 쓸 수 있어요!', 640, 494, 24, '#fff', 'center', OL, 6);
        }
      }
    },
  };

  // ── 메뉴 배경 ──
  let menuT = 0;
  let march = null, marchSk = null;
  function marchList() {
    if (march && marchSk === Save.d.sk) return march;
    marchSk = Save.d.sk; const cs = Skin.crews(), mine = cs.find(c => c.id === String(Save.d.sk || '').split(':')[1]), pool = (mine ? mine.chars : cs.flatMap(c => c.chars)).slice(), my = myCi();
    march = CHARS.map((c, i) => { if (i === Save.d.ci) return my; if (i % 2 === Save.d.ci % 2 || !pool.length) return i; const h = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; return h.id === my ? i : h.id; });
    return march;
  }
  function drawMenu(g) {
    sky(g, '#7FD4FF', '#E6F8FF'); clouds(g, menuT * 0.4, 50);
    hills(g, menuT * 0.3, 500, '#BFECAC', 46, 260); hills(g, menuT * 0.6, 548, '#98DB7C', 30, 170);
    ground(g, 610, '#E7BC8A', '#7ACC5A');
    if (screen === 'title' || screen === 'nick') {
      const span = NC * 99; // 22명이 줄지어 지나가는 행진
      for (let i = 0; i < NC; i++) {
        const x = ((i * 99 + menuT * 0.6) % span) - 60;
        if (x < -60 || x > W + 60) continue;
        const hop = Math.abs(Math.sin(menuT * 0.07 + i * 0.9)) * 38;
        drawChar(g, x, 612 - hop, marchList()[i], { face: hop > 22 ? 'h' : 'n', run: menuT * 0.2 + i, s: i === Save.d.ci ? 1.25 : 1 });
      }
    }
    FX.draw(g);
  }

  // ───────── 서버 연결 (접속해 있는 동안 계속 유지: 랭킹·소식·방) ─────────
  const Net = { ws: null, ok: false, fails: 0, id: 0, room: null, sts: {}, gm: {}, boards: {}, online: 0, sub: null, item: '', fx: {}, sh: {}, card: '', aw: null };
  let mstate = '', introTimer = 0, finalTimer = 0, info = null, lastRows = null, pending = null, retryT = 0;
  function send(o) { if (Net.ws && Net.ws.readyState === 1) Net.ws.send(JSON.stringify(o)); }
  function hello() {
    send({ t: 'hello', pv: 5, uid: Save.d.uid, name: Save.d.name || '손님', ci: Save.d.ci, sk: Save.d.sk || '' });
    // 서버 기록이 지워졌더라도 이 기기에 남은 최고 기록으로 랭킹을 되살린다
    const best = {}; let n = 0;
    for (const m of GAMES) { const v = bestOf(m); if (v > 0) { best[m.id] = v; n++; } }
    if (Save.d.name && n) send({ t: 'sync', best });
    if (Save.d.ach && Object.keys(Save.d.ach).length) send({ t: 'ach', ach: Save.d.ach, st: Save.d.st || {} });
  }
  function connect() {
    if (Net.ws || !WS_URL) return false;
    clearTimeout(retryT);
    let ws;
    try { ws = new WebSocket(WS_URL); } catch (e) {
      Net.fails++;
      if (Net.fails < MAX_FAILS) retryT = setTimeout(connect, ONLINE ? Math.min(10000, 1500 * Net.fails) : 5000);   // 인터넷 사이트는 조용히 계속 다시 잇는다
      return Net.fails < MAX_FAILS;
    }
    if (PING_URL && Net.fails === 1) fetch(PING_URL + '/healthz', { mode: 'no-cors' }).catch(() => { });
    Net.ws = ws;
    ws.onopen = () => {
      Net.ok = true; Net.fails = 0; hello();
      if (Net.rejoin) send(Object.assign({ t: 'rejoin', rn: Net.rn | 0 }, Net.rejoin));
      if (Net.sub) send({ t: 'sub', board: Net.sub });
      if (screen === 'title') syncTitle();
      if (screen === 'rank') renderRank();
      if (screen === 'mp') send({ t: 'rooms', on: true });
      if (pending) { const f = pending; pending = null; mpErr(''); f(); }
    };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } onMsg(m); };
    ws.onclose = () => {
      if (Net.ws !== ws) return;
      const was = Net.ok; Net.ws = null; Net.ok = false;
      if (!was) Net.fails++;
      const again = Net.fails < MAX_FAILS;
      if (pending && !again) { pending = null; mpErr(NOSERVER); }   // 인터넷 사이트는 끝없이 조용히 다시 잇는다
      if (mstate && Net.room && Net.key && !Net.rejoin) {   // 바로 내보내지 않고 15초 동안 같은 자리로 다시 연결해 본다
        Net.rejoin = { code: Net.room.code, id: Net.id, key: Net.key };
        clearTimeout(Net.rejoinT);
        Net.rejoinT = setTimeout(() => { if (Net.rejoin) { Net.rejoin = null; toast('연결이 끊겨 방에서 나왔어요'); leaveMulti(true); } }, 16000);
      } else if (mstate && !Net.rejoin) { toast('서버와 연결이 끊겼어요'); leaveMulti(true); }
      if (screen === 'title') syncTitle();
      if (screen === 'rank') renderRank();
      clearTimeout(retryT);
      if (again) retryT = setTimeout(connect, was ? 1000 : ONLINE ? Math.min(10000, 1500 * Net.fails) : 5000);
    };
    return true;
  }
  function needNet(fn) {
    if (Net.ok) return fn();
    pending = fn; Net.fails = 0; mpErr('');
    if (!Net.ws && !connect()) { pending = null; mpErr(NOSERVER); }
  }
  function subscribe(board) { Net.sub = board; if (board) send({ t: 'sub', board }); else send({ t: 'unsub' }); }

  // ── 메인 루프 (60fps 고정 스텝) ──
  let lastT = performance.now(), acc = 0;
  function tick(now, hidden) {
    acc += Math.min(hidden ? 1500 : 100, now - lastT); lastT = now;
    let n = 0; const maxN = hidden ? 120 : 6;
    while (acc >= 1000 / 60 && n < maxN) { acc -= 1000 / 60; n++; if (Play.g) Play.step(); else { menuT++; FX.update(); } }
    if (acc > 200) acc = 0;
  }
  function frame(now) {
    tick(now, false);
    if (race.R.on) race.draw(g); else if (CV.on) drawCoop(g); else if (Play.g) Play.draw(g); else drawMenu(g);
    requestAnimationFrame(frame);
  }
  setInterval(() => { if (document.hidden) tick(performance.now(), true); }, 250); // 탭이 가려져도 판은 흘러간다

  // ───────── 닉네임 ─────────
  let afterNick = null;
  function openNick(first) {
    $('#n-title').textContent = first ? '반가워요! 닉네임을 정해 주세요' : '닉네임 바꾸기';
    $('#n-name').value = Save.d.name || '';
    $('#n-err').textContent = '';
    const c = $('#n-char'), x = c.getContext('2d'), mc = myCi(), dr = () => { x.clearRect(0, 0, 150, 150); drawChar(x, 75, 138, mc, { s: 1.6, face: 'h' }); }; dr(); if (mc >= 1000) skinReady(mc, dr);
    show('nick');
    setTimeout(() => { try { $('#n-name').focus(); } catch (e) { } }, 50);
  }
  function nickOk() {
    const v = $('#n-name').value.replace(/[<>&"']/g, '').trim().slice(0, 8);
    if (!v) { $('#n-err').textContent = '닉네임을 한 글자 이상 적어 주세요.'; return; }
    Save.d.name = v; Save.store(); hello();
    const f = afterNick; afterNick = null;
    show('title');
    if (f) f();
  }

  // ───────── 혼자 하기 ─────────
  let cur = GAMES[0], resultAt = 0;
  function openSelect() {
    Play.stop(); BGM.play('menu'); subscribe(null);
    $('#starsum').textContent = casual() ? '🌱 새싹 ' + sproutN() + ' / ' + GAMES.length : '⭐ ' + totalStars() + ' / ' + GAMES.length * 3;
    renderModes(); renderKinds();
    const ca = casual(), dg = ca ? null : dailyGame();
    $('#grid').innerHTML = GAMES.map((m, i) => kindF && m.kind !== kindF ? '' :
      '<div class="card' + (m === dg ? ' daily' : '') + (kbSel && i === selIdx ? ' kf' : '') + '" data-game="' + i + '"><div class="ic" style="background:' + m.color + '">' + m.icon + '</div>' + (KIND_INFO[m.kind] ? '<div class="kd">' + KIND_INFO[m.kind].icon + '</div>' : '') + '<div class="tx"><div class="nm">' + m.name +
      '</div><div class="bs">' + ((Save.d.pc[m.id] | 0) || bestOf(m) || cbestOf(m) ? (ca ? '캐주얼 최고 ' + cbestOf(m) : '최고 ' + bestOf(m)) + m.unit : '아직 안 해 봤어요') + '</div><div class="stars">' + (ca ? '<span class="sp' + (sproutOf(m) ? ' on' : '') + '">' + (sproutOf(m) ? '🌱 새싹 도장' : '🌱 목표 ' + m.stars[0] + m.unit) + '</span>' : starHtml(starsOf(m))) + '</div></div>' +
      (m.isNew && !bestOf(m) && !cbestOf(m) ? '<div class="nw">NEW</div>' : '') + (m === dg ? '<div class="dly">🔥 오늘의 도전</div>' : '') + '</div>').join('');
    show('select');
  }
  // 모드: 🌱 캐주얼 (0.8배속 · 목숨 3개 · 랭킹 없음) / 🔥 챌린지 (지금까지 그대로: 별 · 랭킹 · 오늘의 도전)
  function renderModes() {
    for (const id of ['#modetabs', '#i-modes']) {
      const box = $(id); if (!box) continue; box.innerHTML = '';
      for (const [k, label, sub] of [['casual', '🌱 캐주얼 모드', '느리게 · 목숨 3개 · 랭킹 없음'], ['challenge', '🔥 챌린지 모드', '별 · 실시간 랭킹 · 오늘의 도전']]) {
        const b = document.createElement('button'); b.className = 'btn sm mode ' + k + (Save.d.mode === k ? ' on' : '');
        b.innerHTML = label + '<small>' + sub + '</small>';
        b.onclick = () => { if (Save.d.mode === k) return; S.click(); Save.d.mode = k; Save.store(); if (screen === 'intro') openIntro(cur); else openSelect(); };
        box.appendChild(b);
      }
    }
  }
  // 갈래로 걸러 보기 (⏱ 타이밍 · 🎮 조종 · 🎯 힘 · 겨냥 · ⚡ 순발력 · 🧠 판단)
  let kindF = '';
  function renderKinds() {
    const box = $('#kindtabs'); box.innerHTML = '';
    for (const k of [''].concat(Object.keys(KIND_INFO))) {
      const n = k ? GAMES.filter(m => m.kind === k).length : GAMES.length, info = KIND_INFO[k];
      const b = document.createElement('button'); b.className = 'btn sm kt' + (kindF === k ? ' on' : '');
      b.textContent = (k ? info.icon + ' ' + info.name : '전체') + ' ' + n; if (info) b.title = info.tip;
      b.onclick = () => { if (kindF === k) return; S.click(); kindF = k; kbSel = false; openSelect(); };
      box.appendChild(b);
    }
  }
  function openIntro(m) {
    cur = m; renderModes();
    const ki = KIND_INFO[m.kind];
    $('#i-kind').textContent = (ki ? ki.icon + ' ' + ki.name + ' · ' : '') + (m.endTxt || '') + (m.tapStart ? ' · 누르면 시작' : '');
    $('#i-icon').textContent = m.icon; $('#i-icon').style.background = m.color;
    $('#i-name').textContent = m.name; $('#i-how').textContent = m.how; $('#i-ctl').textContent = m.ctl;
    $('#i-stars').innerHTML = casual() ? '🌱 느릿느릿 0.8배 속도 · 목숨 3개! 쓰러져도 점수를 이어서 더해요' + (ASSIST.has(m.id) ? ' · 🧭 도우미가 판 내내 켜져요' : '') +
        '<br>🌱 ' + m.stars[0] + m.unit + ' 이상이면 새싹 도장' + (sproutOf(m) ? ' (받았어요 ✓)' : '') + ' · 캐주얼 최고 ' + cbestOf(m) + m.unit + ' · 별 · 랭킹은 없어요'
      : (m === dailyGame() ? '🔥 오늘의 도전 게임! 오늘 기록은 오늘의 도전 랭킹에도 올라가요<br>' : '') + '★ ' + m.stars.map(v => v + m.unit).join(' · ') + ' 에서 별 획득';
    $('#i-stars').style.fontSize = '21px'; $('#i-stars').style.letterSpacing = '0'; $('#i-stars').style.color = '#8a7a9c';
    $('#i-me').innerHTML = casual() ? '' : meLine(m);
    selIdx = GAMES.indexOf(m);
    subscribe(m.id);
    show('intro');
  }
  // 내 기록 한 줄: 최고 기록 · 별 · 다음 별까지
  function nextStar(m) { const b = bestOf(m), v = m.stars.find(x => b < x); return v == null ? 0 : v - b; }
  function meLine(m) {
    const n = Save.d.pc[m.id] | 0, b = bestOf(m);
    if (!n && !b && !cbestOf(m)) return '처음 해 보는 게임이에요! 어려우면 🌱 캐주얼로 먼저 연습해 봐요';
    const ns = nextStar(m);
    return '내 최고 ' + b + m.unit + ' <span class="st">' + starHtml(starsOf(m)) + '</span>' + (ns ? ' · 다음 ★까지 <b>' + ns + m.unit + '</b>' : ' · 별을 다 모았어요!') + (n ? ' · ' + n + '판 했어요' : '');
  }
  // 중간에 그만둔 판 (난이도 점검용, 이름 없이): 1초 넘게 한 판만
  function noteQuit() {
    if (Play.g && !Play.multi && !Play.over && Play.frames >= 60 && Net.ok) send({ t: 'play', game: cur.id, quit: 1, casual: Play.casual });
  }
  function syncPause() {
    const on = screen === 'play' && !!Play.g && Play.paused;
    $('#pause').classList.toggle('on', on);
    if (on) { $('#p-name').textContent = cur.icon + ' ' + cur.name; $('#p-score').textContent = '지금 ' + Play.total() + cur.unit + (Play.capF ? ' · 남은 시간 ' + Math.ceil((Play.capF - Play.frames) / 60 / Play.speed) + '초' : ''); }
  }
  function pauseSolo() { if (screen === 'play' && Play.pause()) syncPause(); }
  function resumeSolo() { if (!Play.paused) return; Play.resume(); syncPause(); }
  function nextGame() { const i = GAMES.indexOf(cur); openIntro(GAMES[(i + 1) % GAMES.length]); }
  // 게임 고르기 키보드: 화살표로 고르고 스페이스 · 엔터로 시작 화면
  let selIdx = 0, kbSel = false;
  function moveSel(dx, dy) {   // 보이는 카드(갈래로 거른 것) 안에서만 움직인다
    const vis = GAMES.map((m, i) => i).filter(i => !kindF || GAMES[i].kind === kindF), cols = 6, n = vis.length;
    let p = vis.indexOf(selIdx); if (p < 0) p = 0;
    if (!kbSel) kbSel = true;
    else if (dx) p = (p + dx + n) % n;
    else { const j = p + dy * cols; if (j >= 0 && j < n) p = j; }
    selIdx = vis[p];
    $$('#grid .card').forEach(c => c.classList.toggle('kf', +c.dataset.game === selIdx));
  }
  function startSolo() {
    const ca = casual();
    Play.start(cur, (Math.random() * 2147483647) | 0, { ci: myCi(), cap: cur.soloCap || 0, delay: 1800, best: ca ? cbestOf(cur) : bestOf(cur), casual: ca, goal: ca ? cur.stars[0] : 0, tapStart: cur.tapStart, onEnd: ca ? casualResult : soloResult });
    show('play');
  }
  function playStat(score, ca) { // 난이도 점검용: 점수만 서버 통계로 (이름 없이). 처음 해 본 판인지도 함께.
    const n = Save.d.pc[cur.id] | 0, first = n === 0 && !bestOf(cur) && !cbestOf(cur);
    Save.d.pc[cur.id] = Math.min(9999, n + 1); Save.store();
    if (Net.ok) send({ t: 'play', game: cur.id, score: Math.max(0, score | 0), casual: !!ca, k: first ? 1 : n + 1 });
  }
  function lastLine(k, score) {   // 지난 판과 비교 · 몇 번째 판인지
    const lp = Save.d[k][cur.id], n = Save.d.pc[cur.id] | 0;
    let t = n > 1 ? n + '번째 판' : '첫 판';
    if (lp != null) { const d = score - lp; t += ' · 지난 판 ' + lp + cur.unit + (d > 0 ? ' → ▲ ' + d + cur.unit + ' 더!' : d < 0 ? ' → ▼ ' + -d + cur.unit : ' → 똑같아요'); }
    $('#r-diff').textContent = t;
    Save.d[k][cur.id] = score; Save.store();
  }
  function soloResult(score) {
    playStat(score, false);
    const prev = bestOf(cur), before = totalStars();
    if (score > prev) { Save.d.best[cur.id] = score; Save.store(); }
    const after = totalStars();
    $('#r-name').textContent = cur.icon + ' ' + cur.name; $('#r-stars').style.display = ''; $('#r-chal').style.display = 'none';
    $('#r-rec').style.display = score > prev && score > 0 ? 'block' : 'none';
    $('#r-score').textContent = score + cur.unit;
    const ns = nextStar(cur);
    $('#r-best').textContent = '최고 기록 ' + Math.max(prev, score) + cur.unit + (ns ? ' · 다음 ★까지 ' + ns + cur.unit : ' · ★ 다 모았어요!');
    $('#r-stars').innerHTML = starHtml(starsOf(cur, score));
    lastLine('last', score);
    const opened = CHARS.map((c, i) => i).filter(i => NEED[i] > before && NEED[i] <= after);
    $('#r-unlock').textContent = opened.length ? '새 캐릭터 ' + opened.map(i => CHARS[i].name).join(', ') + ' 등장!' : '';
    $('#r-rank').textContent = '';
    // 같은 게임에서 두 번 연속 별 0개 → 캐주얼(느리게 · 목숨 3개)로 연습해 보기를 권한다
    if (!Save.d.zs || typeof Save.d.zs !== 'object') Save.d.zs = {};
    const zero = starsOf(cur, score) === 0; Save.d.zs[cur.id] = zero ? Math.min(99, (Save.d.zs[cur.id] | 0) + 1) : 0; Save.store();
    $('#r-casual').style.display = zero && Save.d.zs[cur.id] >= 2 ? '' : 'none';
    if (cur === dailyGame() && score > 0) { if (Save.d.dday !== kday()) { Save.d.dday = kday(); Save.d.dbest = 0; } if (score > (Save.d.dbest | 0)) { Save.d.dbest = score; Save.store(); } }
    if (Net.ok && score > 0) send({ t: 'score', game: cur.id, score }); else if (Net.ok) $('#r-rank').textContent = '';
    if (score > prev && score > 0) S.fanfare();
    Ach.played(Save.d.ci); if (score > prev && score > 0) Ach.add('recs'); if (cur === dailyGame()) Ach.daily();
    Ach.check();
    resultAt = performance.now();
    show('result');
  }
  function casualResult(score) {   // 캐주얼: 별 · 랭킹 · 오늘의 도전 없이 내 기록만
    playStat(score, true);
    const prev = cbestOf(cur);
    if (score > prev) { Save.d.cbest[cur.id] = score; Save.store(); }
    $('#r-name').textContent = '🌱 ' + cur.icon + ' ' + cur.name;
    $('#r-rec').style.display = score > prev && score > 0 ? 'block' : 'none';
    $('#r-score').textContent = score + cur.unit;
    $('#r-best').textContent = '캐주얼 최고 기록 ' + Math.max(prev, score) + cur.unit;
    lastLine('lastz', score);
    $('#r-stars').innerHTML = ''; $('#r-stars').style.display = 'none';
    $('#r-casual').style.display = 'none'; $('#r-chal').style.display = '';
    const goal = cur.stars[0], fresh = score >= goal && !sproutOf(cur);
    if (fresh) { Save.d.sprout[cur.id] = Date.now(); Save.store(); }
    $('#r-stars').innerHTML = '<span class="sprout' + (sproutOf(cur) ? ' on' : '') + '">🌱</span>'; $('#r-stars').style.display = '';
    $('#r-unlock').textContent = fresh ? '🌱 새싹 도장을 받았어요! 목표 ' + goal + cur.unit + ' 달성 · 이제 🔥 챌린지에서 ★을 받아 봐요' : '';
    $('#r-rank').textContent = score >= goal ? (fresh ? '' : '목표 ' + goal + cur.unit + ' 달성! 새싹 도장 ' + sproutN() + ' / ' + GAMES.length) : '🌱 새싹 도장까지 ' + (goal - score) + cur.unit + ' 남았어요 (목표 ' + goal + cur.unit + ')';
    if ((score > prev && score > 0) || fresh) S.fanfare();
    Ach.played(Save.d.ci); Ach.check();
    resultAt = performance.now();
    show('result');
  }
  // ── 캐릭터 고르기: 🐾 기본(그려진 동물, 별로 열기) · ✨ 커스텀(크루 캐릭터 · 내가 올린 그림 · 불러온 크루 파일) ──
  let charTab = 'base', cuTab = null;
  function pickSkin(sk) { Save.d.sk = sk; Skin.useMine(sk, Save.d.ci); Save.store(); hello(); S.pop(); openChars(); }
  function openChars(tab) {
    if (tab) charTab = tab;
    const ts = totalStars();
    $('#starsum2').textContent = '⭐ ' + ts + ' / ' + GAMES.length * 3;
    document.querySelectorAll('#chartabs .kt').forEach(b => { b.classList.toggle('on', b.dataset.ct === charTab); b.onclick = () => { S.click(); openChars(b.dataset.ct); }; });
    const grid = $('#chargrid'); grid.innerHTML = '';
    grid.style.display = charTab === 'base' ? '' : 'none';
    $('#custombox').style.display = charTab === 'custom' ? '' : 'none';
    if (charTab === 'custom') { renderCustom(); show('chars'); return; }
    CHARS.forEach((c, i) => {
      const lock = ts < NEED[i], d = document.createElement('div'), sel = i === Save.d.ci && !Save.d.sk;
      d.className = 'cc' + (lock ? ' lock' : '') + (sel ? ' sel' : '');
      d.appendChild(charCanvas(i, 100, sel ? 'h' : 'n', 1.24));
      const n = document.createElement('div'); n.textContent = lock ? '???' : c.name; d.appendChild(n);
      if (i >= 12) { const b = document.createElement('span'); b.className = 'nw'; b.textContent = 'NEW'; d.appendChild(b); }
      if (lock) { const q = document.createElement('div'); q.className = 'need'; q.textContent = '⭐ ' + NEED[i] + '개 필요'; d.appendChild(q); }
      else d.onclick = () => { Save.d.ci = i; Save.d.sk = ''; Skin.useMine('', i); Save.store(); hello(); S.pop(); openChars(); };
      grid.appendChild(d);
    });
    show('chars');
  }
  // 커스텀 탭: 위에 묶음(내 그림 · 불러온 크루 · 기본 크루), 아래에 고른 묶음의 캐릭터들
  function renderCustom() {
    const groups = Skin.groups(), crews = Skin.crews(), chips = [];
    for (const [g, list] of groups) chips.push({ k: 'u:' + g, label: (g ? '📦 ' + g : '📷 내 캐릭터'), n: list.length, local: true, g });
    for (const c of crews) chips.push({ k: 'c:' + c.id, label: '👥 ' + c.name, n: c.chars.length, crew: c });
    // 처음 열면 지금 고른 캐릭터가 있는 묶음
    if (!cuTab || !chips.some(c => c.k === cuTab)) {
      const sk = Save.d.sk || '';
      if (sk[0] === 'c') cuTab = 'c:' + sk.split(':')[1];
      else if (sk[0] === 'u') { const r = Skin.local.get(sk.slice(2)); cuTab = 'u:' + (r ? r.grp || '' : ''); }
      if (!chips.some(c => c.k === cuTab)) cuTab = chips[0] ? chips[0].k : null;
    }
    const box = $('#cu-chips'); box.innerHTML = '';
    for (const c of chips) {
      const b = document.createElement('button'); b.className = 'btn chip' + (c.k === cuTab ? ' on' : '') + (c.local ? ' loc' : '');
      b.textContent = c.label + ' ' + c.n;
      b.onclick = () => { S.click(); cuTab = c.k; renderCustom(); };
      box.appendChild(b);
    }
    const grid = $('#cu-grid'); grid.innerHTML = '';
    const cur = chips.find(c => c.k === cuTab);
    const card = (src, name, sel, onPick, onDel) => {
      const d = document.createElement('div'); d.className = 'cc sk' + (sel ? ' sel' : '');
      const im = document.createElement('img'); im.loading = 'lazy'; im.decoding = 'async'; im.src = src; im.alt = ''; im.draggable = false; d.appendChild(im);
      const n = document.createElement('div'); n.className = 'nm'; n.textContent = name; d.appendChild(n);
      d.onclick = onPick;
      if (onDel) { const x = document.createElement('button'); x.className = 'del'; x.textContent = '✕'; x.title = '지우기'; x.onclick = e => { e.stopPropagation(); onDel(); }; d.appendChild(x); }
      grid.appendChild(d);
    };
    if (cur && cur.crew) cur.crew.chars.forEach(ch => card(ch.src, ch.n, Save.d.sk === ch.key, () => pickSkin(ch.key)));
    else if (cur && cur.local) {
      for (const r of groups.get(cur.g) || []) card(r.d, r.name, Save.d.sk === 'u:' + r.id, () => pickSkin('u:' + r.id), () => {
        if (!confirm('「' + r.name + '」 그림을 이 기기에서 지울까요?')) return;
        Skin.del(r.id).then(() => { if (Save.d.sk === 'u:' + r.id) { Save.d.sk = ''; Skin.useMine('', Save.d.ci); Save.store(); hello(); } renderCustom(); });
      });
      if (cur.g) { const x = document.createElement('button'); x.className = 'btn sm white grpdel'; x.textContent = '🗑 「' + cur.g + '」 크루 모두 지우기'; x.onclick = async () => {
        if (!confirm('불러온 「' + cur.g + '」 크루 ' + cur.n + '명을 이 기기에서 지울까요?')) return;
        for (const r of groups.get(cur.g) || []) { await Skin.del(r.id); if (Save.d.sk === 'u:' + r.id) { Save.d.sk = ''; Skin.useMine('', Save.d.ci); Save.store(); hello(); } }
        cuTab = null; renderCustom();
      }; const w = document.createElement('div'); w.className = 'grpwrap'; w.appendChild(x); grid.appendChild(w); }
    }
    const now = Save.d.sk ? (Save.d.sk[0] === 'c' ? '지금: ' + charOf(myCi()).name + ' (크루 캐릭터 · 어디서나 보여요)' : '지금: ' + (Skin.local.get(Save.d.sk.slice(2)) || {}).name + ' (내 그림 · 친구 전용 방에서만 친구에게 보이고, 공개 방 · 랭킹에선 ' + CHARS[Save.d.ci].name + '(으)로 보여요)') : '지금: 기본 동물 ' + CHARS[Save.d.ci].name;
    $('#cu-note').textContent = now + (Skin.saved() ? '' : ' · ⚠ 이 브라우저는 그림을 저장하지 못해서 다시 열면 사라져요');
  }
  // 📷 이미지 올리기 → 미리보기에서 배경 지우기 · 이름 → 저장하고 고르기
  const SU = { src: null, c: null, bg: 'auto' };
  function suDraw() {
    const c = SU.c = SKinPrep(SU.src, SU.bg), pv = $('#su-c'), x = pv.getContext('2d');
    x.clearRect(0, 0, pv.width, pv.height);
    if (!c) { $('#su-msg').textContent = '캐릭터를 찾지 못했어요. 다른 그림을 골라 주세요.'; $('#su-ok').disabled = true; return; }
    const k = Math.min(pv.width / c.width, pv.height / c.height, 2), w = c.width * k, h = c.height * k;
    x.imageSmoothingQuality = 'high'; x.drawImage(c, (pv.width - w) / 2, pv.height - h, w, h);
    $('#su-ok').disabled = false;
    document.querySelectorAll('#su-bg .btn').forEach(b => b.classList.toggle('on', b.dataset.bg === SU.bg));
  }
  function SKinPrep(src, bg) { try { return SkinKit.prepSingle(src, { bg }); } catch (e) { return null; } }
  async function suOpen(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) return toast('그림 파일(PNG · JPG · WEBP)을 골라 주세요');
    if (file.size > 15 * 1024 * 1024) return toast('그림이 너무 커요 (15MB까지)');
    try {
      const im = await SkinKit.load(file), src = SkinKit.toCanvas(im, 1400);
      const cut = SkinKit.cutSheet(src);
      if (cut.mode === 'label' && cut.chars.length >= 2) { toast('여러 명이 그려진 시트예요 · 🛠 크루 파일 만들기에서 잘라 주세요'); return; }
      SU.src = src; SU.bg = 'auto';
      $('#su-name').value = file.name.replace(/\.[^.]+$/, '').slice(0, 10) || '내 캐릭터';
      $('#su-msg').textContent = '배경이 남아 있으면 「지우기」, 너무 많이 지워지면 「그대로」를 눌러 보세요.';
      $('#skinup').classList.add('on');
      suDraw();
    } catch (e) { toast('그림을 읽지 못했어요'); }
  }
  function suClose() { $('#skinup').classList.remove('on'); SU.src = SU.c = null; }
  async function suSave() {
    if (!SU.c) return;
    $('#su-ok').disabled = true;
    try {
      const rec = Skin.makeRec(SU.c, $('#su-name').value.trim() || '내 캐릭터', '');
      await Skin.put(rec);
      suClose(); cuTab = 'u:'; pickSkin('u:' + rec.id);
      toast('✨ 내 캐릭터로 정했어요!');
    } catch (e) { $('#su-ok').disabled = false; toast('저장하지 못했어요'); }
  }
  // 📦 크루 파일(.json) 불러오기
  async function importCrewFile(file) {
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) return toast('크루 파일이 너무 커요');
    try {
      const o = JSON.parse(await file.text()), k = await Skin.importCrew(o);
      if (!k) return toast('불러올 캐릭터가 없어요');
      cuTab = 'u:' + (String(o.name || '불러온 크루').slice(0, 12) || '불러온 크루');
      toast('📦 「' + (o.name || '불러온 크루') + '」 ' + k + '명을 불러왔어요! 골라 보세요');
      openChars('custom');
    } catch (e) { toast('크루 파일을 읽지 못했어요 (🛠 크루 파일 만들기에서 만든 .json 파일)'); }
  }
  $('#cu-up').onclick = () => { S.click(); $('#cu-file').click(); };
  $('#cu-imp').onclick = () => { S.click(); $('#cu-json').click(); };
  $('#cu-file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; suOpen(f); };
  $('#cu-json').onchange = e => { const f = e.target.files[0]; e.target.value = ''; importCrewFile(f); };
  $('#su-no').onclick = () => { S.click(); suClose(); };
  $('#su-ok').onclick = () => { S.click(); suSave(); };
  document.querySelectorAll('#su-bg .btn').forEach(b => b.onclick = () => { S.click(); SU.bg = b.dataset.bg; suDraw(); });

  // ───────── 실시간 랭킹 ─────────
  let rankTab = 'total', rankSeen = {};
  const TABS = () => [['total', '🏆 종합'], ['daily', '🔥 오늘의 도전'], ['coop', '🤝 협동 모험']].concat(GAMES.map(m => [m.id, m.icon + ' ' + m.name]));
  function openRank(tab) {
    Play.stop(); rankTab = tab || 'total'; rankSeen = {};
    const box = $('#ranktabs'), keep = box.scrollTop; box.innerHTML = '';
    for (const [id, label] of TABS()) {
      if (id === GAMES[0].id || id === 'vine') { const h = document.createElement('div'); h.className = 'sep'; h.textContent = id === 'vine' ? '미니게임 2탄' : '미니게임 1탄'; box.appendChild(h); }
      const b = document.createElement('button'); b.className = 'btn' + (id === rankTab ? ' on' : ''); b.textContent = label;
      b.onclick = () => { S.click(); openRank(id); };
      box.appendChild(b);
    }
    show('rank');
    box.scrollTop = keep;
    const onb = box.querySelector('.btn.on'); if (onb) { const bt = onb.offsetTop, bh = onb.offsetHeight; if (bt < box.scrollTop || bt + bh > box.scrollTop + box.clientHeight) box.scrollTop = bt - box.clientHeight / 2; }
    renderRank();
    if (Net.ok) subscribe(rankTab); else { Net.sub = rankTab; Net.fails = 0; connect(); }
  }
  // 랭킹 줄 앞 표시: 기본 크루 캐릭터면 작은 그림, 아니면 캐릭터 색 동그라미
  function rankDot(r) { const src = r.sk ? Skin.srcOf(r.sk) : ''; return src ? '<img class="sk" src="' + src + '" alt="">' : '<i style="background:' + charOf(r.ci).body + '"></i>'; }
  function renderRank() {
    const label = TABS().find(t => t[0] === rankTab)[1], list = $('#ranklist'), b = Net.boards[rankTab];
    const dgb = rankTab === 'daily' ? ((b && GAME_BY_ID[b.game]) || dailyGame()) : null;
    $('#ranktitle').textContent = label + (dgb ? ' · ' + dgb.icon + ' ' + dgb.name : '') + ' 랭킹';
    $('#rank-online').style.display = Net.ok ? 'flex' : 'none';
    $('#rankmine').textContent = '';
    if (!Net.ok) {
      list.innerHTML = ONLINE ? '' : '<div class="empty">랭킹 서버에 연결되지 않았어요.<br>PC에서 "게임 시작.bat"으로 서버를 켜면<br>모두의 기록이 실시간으로 모여요.</div>'; return;
    }
    if (!b) { list.innerHTML = ''; return; }
    const first = !rankSeen[rankTab], seen = rankSeen[rankTab] || (rankSeen[rankTab] = new Set());
    const cls = (i, me, key) => 'r' + (i < 3 ? ' top' + (i + 1) : '') + (me ? ' me' : '') + (!first && !seen.has(key) ? ' flash' : '');
    let html = '';
    if (rankTab === 'coop') {
      b.rows.forEach((r, i) => {
        const key = r.names.join(',') + r.ms;
        html += '<div class="' + cls(i, r.me, key) + '"><span class="rk">' + (i + 1) + '등</span><span class="n">' + esc(r.names.join(' · ')) + '</span><span class="ex">' + r.n + '명 · 아이쿠 ' + r.deaths + '번</span><span class="sc">' + fmtTime(r.ms) + '</span></div>';
        seen.add(key);
      });
      if (!b.rows.length) html = '<div class="empty" style="margin:14px 0">아직 50스테이지를 처음부터 끝까지 깬 팀이 없어요.<br>대기실에서 테마 하나만 골라 짧게 도전할 수도 있어요!</div>';
      if (b.th) { // 테마별 최고 기록 (1~3등)
        html += '<div class="thh">테마별 최고 기록 (5스테이지)</div>';
        Coop.WORLDS.forEach((w, i) => {
          const t = b.th[i] || [];
          if (!t.length) { html += '<div class="r th"><span class="rk">' + w.icon + '</span><span class="n">' + esc(w.name) + '</span><span class="ex">아직 기록 없음</span></div>'; return; }
          t.forEach((r, j) => { html += '<div class="r th' + (j ? ' sub' : '') + (r.me ? ' me' : '') + '"><span class="rk">' + (j ? (j + 1) + '등' : w.icon) + '</span><span class="n">' + (j ? '' : '<b>' + esc(w.name) + '</b> ') + esc(r.names.join(' · ')) + '</span><span class="ex">' + r.n + '명 · 아이쿠 ' + r.deaths + '번</span><span class="sc">' + fmtTime(r.ms) + '</span></div>'; });
        });
      }
    } else {
      const unit = rankTab === 'total' ? '점' : dgb ? dgb.unit : GAME_BY_ID[rankTab].unit;
      b.rows.forEach((r, i) => {
        const key = r.name + '|' + r.score;
        html += '<div class="' + cls(i, r.me, key) + '"><span class="rk">' + (i + 1) + '등</span><span class="n">' + rankDot(r) + esc(r.name) + '</span>' +
          (rankTab === 'total' ? '<span class="ex">' + r.n + '개 게임 기록</span>' : '') + '<span class="sc">' + r.score + unit + '</span></div>';
        seen.add(key);
      });
      if (!b.rows.length) html = '<div class="empty">' + (dgb ? '오늘은 아직 기록이 없어요.<br>' + dgb.icon + ' ' + dgb.name + '에서 오늘의 1등이 되어 보세요!' : '아직 기록이 없어요.<br>' + (rankTab === 'total' ? '미니게임을 하면 순위 점수가 쌓여요!' : '첫 번째 기록의 주인공이 되어 보세요!')) + '</div>';
      $('#rankmine').textContent = b.mine ? '내 순위 ' + b.mine + '등 / ' + b.of + '명' : (b.of ? '참가 ' + b.of + '명' : '');
    }
    list.innerHTML = html;
  }

  // ───────── 멀티: 방 ─────────
  function mpErr(s) { $('#m-err').textContent = s || ''; if (s && screen !== 'mp') toast(s); }
  function openMp() {
    Play.stop(); mpErr(''); subscribe(null);
    $('#m-who').textContent = (Save.d.name || '손님') + ' 님으로 참가해요';
    show('mp');
    renderPub();
    if (!Net.ok) { Net.fails = 0; connect(); } else send({ t: 'rooms', on: true });
  }
  // 공개 방 목록
  function renderPub() {
    const box = $('#publist'), d = Net.pub;
    $('#pubcount').textContent = d ? '만들어진 방 ' + d.all + ' / ' + d.max + '개' : '';
    if (!d) { box.innerHTML = ''; return; }
    if (!d.list.length) { box.innerHTML = '<div class="e">아직 열린 공개 방이 없어요.<br>⚡ 빠른 참가를 누르면 공개 방이 바로 만들어져요!</div>'; return; }
    box.innerHTML = '';
    for (const r of d.list) {
      const full = r.n >= r.max, row = document.createElement('div'); row.className = 'pr';
      row.innerHTML = '<span class="t"></span><span class="m">' + (r.mode === 'coop' ? '🤝 협동 모험' : r.mode === 'race' ? '🏁 모험 대결' : r.tag ? '⚔ ' + esc(r.tag) : '⚔ 대결 파티') + '</span>' +
        '<span class="st' + (full ? ' full' : r.play ? ' play' : '') + '">' + (full ? '가득 참' : r.play ? '게임 중' : '대기 중') + '</span>' +
        '<span class="n">' + r.n + ' / ' + r.max + '</span><button class="btn sm sky">' + (full ? '👀 관전' : '참가') + '</button>';
      row.querySelector('.t').textContent = (r.pw ? '🔑 ' : '') + r.title;
      row.querySelector('button').onclick = () => { S.click(); needNet(() => send({ t: 'join', code: r.code })); };
      box.appendChild(row);
    }
  }
  function leaveMulti(silent) {
    clearTimeout(introTimer); clearTimeout(finalTimer);
    if (!silent) send({ t: 'leave' });
    clearTimeout(Net.rejoinT); Net.rejoin = null; Net.key = '';
    voiceLeave(true); chatHist = [];
    closeCPick(); closeQR(); closeRoomPop(); closeKPop(); closeWPop(); closeSPop(); moveId = 0; Net.room = null; Net.id = 0; mstate = ''; race.off(); closeWorld(); Net.skSent = ''; Skin.clearRemote();
    setInp(0, 0, 0);
    $('#mscore').classList.remove('on');
    Play.stop(); BGM.play('menu'); show('title');
  }
  const me = () => Net.room && Net.room.players.find(p => p.id === Net.id);
  // 관전석: 방에는 있지만 게임에는 끼지 않는다 (me() 는 없음)
  const specsOf = r => (r && r.specs) || [], isSpec = () => specsOf(Net.room).some(p => p.id === Net.id), allOf = r => r ? [...r.players, ...specsOf(r)] : [];
  const watching = () => isSpec() || race.R.on && race.R.spec;
  // 친구 전용 방이면 내가 올린 그림(작은 것)을 방 사람들에게 한 번 보낸다. 공개 방이나 공개였던 방(ep)에서는 보내지 않는다 (다른 사람에겐 기본 동물로 보임)
  function shareSkin(r) {
    const want = r && !r.pub && !r.ep && String(Save.d.sk).startsWith('u:') ? Save.d.sk : '';
    const rec = want && Skin.local.get(want.slice(2)), key = rec ? r.code + '|' + want + '|' + rec.at : '';
    if (key === (Net.skSent || '')) return;
    Net.skSent = key;
    if (rec && rec.share) send({ t: 'skimg', d: rec.share });
  }
  function onMsg(m) {
    switch (m.t) {
      case 'online': Net.online = m.n; if (screen === 'title') syncTitle(); break;
      case 'rooms': Net.pub = m; if (screen === 'mp') renderPub(); break;
      case 'daily': dailyFromServer = { day: m.day, game: m.game }; if (screen === 'title') syncTitle(); else if (screen === 'select') openSelect(); break;
      case 'board': Net.boards[m.board] = m; if (screen === 'rank' && m.board === rankTab) renderRank(); break;
      case 'myrank':
        if (m.place > 0 && m.place <= 10) Ach.max('top10', 1); if (m.place === 1) Ach.max('top1', 1); if (m.daily === 1) Ach.max('dtop1', 1); Ach.check();
        if (screen === 'result' && m.game === cur.id) $('#r-rank').textContent = '🏆 전체 랭킹 ' + m.place + '등' + (m.fresh ? ' (기록 갱신!)' : '') + (m.daily ? ' · 🔥 오늘의 도전 ' + m.daily + '등' : '');
        break;
      case 'news':
        if (m.kind === 'daily') { const gm = GAME_BY_ID[m.game]; if (gm) news('🔥 ' + m.name + ' 님이 오늘의 도전(' + gm.name + ') ' + m.score + gm.unit + '(으)로 1등!'); }
        else if (m.kind === 'coop') news('🤝 ' + m.name + ' 팀이 협동 모험 ' + fmtTime(m.ms) + ' 기록으로 ' + m.place + '등!');
        else { const gm = GAME_BY_ID[m.game]; if (gm) news('🏆 ' + m.name + ' 님이 ' + gm.name + ' ' + m.score + gm.unit + '(으)로 ' + m.place + '등!'); }
        break;
      case 'needpw': openRoomPop('join', m.code, m.bad); break;
      case 'joined':
        closeRoomPop();
        Net.id = m.id; Net.key = m.key;
        Skin.clearRemote(); Net.skSent = '';   // 다시 이어졌을 때도: 끊긴 사이 지워진 그림이 남지 않게. 서버가 지금 그림을 다시 보내 준다
        if (m.re) { clearTimeout(Net.rejoinT); Net.rejoin = null; break; }   // 같은 자리로 돌아옴: 채팅 기록 유지
        chatHist = []; $('#chatlog').innerHTML = ''; renderHist(); break;
      case 'rejoinfail': clearTimeout(Net.rejoinT); if (Net.rejoin) { Net.rejoin = null; toast('연결이 끊겨 방에서 나왔어요'); leaveMulti(true); } break;
      case 'kicked': clearTimeout(Net.rejoinT); Net.rejoin = null; leaveMulti(true); toast('방장이 방에서 내보냈어요'); break;
      case 'skimg': { // 친구 전용 방: 다른 사람이 올린 캐릭터 그림 (빈 글자 = 지움)
        if (m.id === Net.id) break;
        const p = Net.room && Net.room.players.find(q => q.id === m.id);
        Skin.setRemote(m.id | 0, typeof m.d === 'string' ? m.d : '', p ? p.ci : 0);
        if (screen === 'lobby') renderLobby();
        break;
      }
      case 'chat': addChat(m.sys ? { sys: true, msg: m.msg } : { name: (specsOf(Net.room).some(p => p.id === m.id) ? '👀 ' : '') + m.name, ci: pci(allOf(Net.room).find(p => p.id === m.id) || { id: 0, ci: m.ci, sk: '' }), msg: m.msg }); break;
      case 'rtc': onRtc(m); break;
      case 'mine': { // 서버에 보관된 내 개인 기록 → 이 기기 기록이 지워졌거나 낮으면 되살린다
        let ch = 0;
        for (const g of GAMES) { const v = m.best && m.best[g.id] | 0; if (v > bestOf(g)) { Save.d.best[g.id] = v; ch++; } }
        if (ch) { Save.store(); if (screen === 'select') openSelect(); else if (screen === 'title') syncTitle(); toast('💾 서버에 보관된 내 기록 ' + ch + '개를 불러왔어요'); }
        if (m.ach || m.st) Ach.merge(m.ach, m.st); else if (ch) Ach.check(true);
        break;
      }
      case 'synced': toast('🏆 내 기록 ' + (m.n | 0) + '개가 랭킹에 복구됐어요!'); break;
      case 'err': mpErr(m.msg); break;
      case 'room': {
        const old = Net.room;
        Net.room = m;
        const I = me(); if (!I && !isSpec()) break;
        if (!I && Voice.on) voiceLeave(true);
        shareSkin(m);
        if ((!old || old.code !== m.code) && m.host === Net.id && m.players.length === 1 && m.state === 'lobby') { Ach.add('hosts'); Ach.check(); }
        if (old && old.code === m.code) { // 들어오고 나간 사람, 음성 참여를 채팅창에 알린다
          const was = new Map(allOf(old).map(p => [p.id, p]));
          for (const p of allOf(m)) { const q = was.get(p.id); if (!q) addChat({ sys: true, msg: p.name + ' 님이 들어왔어요' }); else if (p.voice && !q.voice && p.id !== Net.id) addChat({ sys: true, msg: '🎤 ' + p.name + ' 님이 음성 채팅에 들어왔어요' }); was.delete(p.id); }
          for (const q of was.values()) addChat({ sys: true, msg: q.name + ' 님이 나갔어요' });
        }
        syncVoice();
        if (m.state === 'lobby') {
          if (mstate !== 'lobby') { clearTimeout(introTimer); clearTimeout(finalTimer); mstate = 'lobby'; race.off(); closeWorld(); Play.stop(); $('#mscore').classList.remove('on'); BGM.play('menu'); show('lobby'); }
          renderLobby();
        } else if (mstate === '' || mstate === 'lobby' && !(I && I.playing)) { mstate = 'wait'; show('mwait'); }
        race.onRoom();
        break;
      }
      case 'round': startRound(m); break;
      case 'sts': for (const r of m.p) Net.sts[r[0]] = { s: r[1], a: r[2], b: r[3], d: r[4] }; break;
      case 'item': gotItem(m); break;
      case 'tp': case 'ch': if (m.t === 'ch') Net.ch = m.c; if (mstate === 'play' && Play.g && Play.g.on) Play.g.on(m); break;
      case 'pick': openPick(m); break;
      case 'votes': Net.votes = m.v; renderPick(); break;
      case 'skip': clearTimeout(introTimer); clearTimeout(finalTimer); mstate = 'wait'; Play.stop(); $('#mscore').classList.remove('on'); show('mwait'); break;   // 끊긴 사이 시작한 라운드는 쉬고 다음 판부터
      case 'final': clearTimeout(finalTimer); Net.aw = m.aw || null; showFinal(); break;
      case 'hit': onHit(m); break;
      case 'shield': Net.sh[m.id] = 1; break;
      case 'result': showRoundResult(m); break;
      case 'cstage': coopStart(m); break;
      case 'cs': if (!race.onSnap(m)) coopSnap(m); break;
      case 'spec': toast(m.back ? '자리가 늘어서 게임 자리로 옮겼어요! 보기만 하려면 👀 관전을 눌러 주세요' : m.full ? '자리가 다 차서 👀 관전석으로 들어왔어요' : '대결 중이라 👀 관전석으로 들어왔어요'); break;
      case 'rset': case 'rv': case 'rreset': case 'rrev': case 'hold': case 'rres': case 'rpick': case 'rvotes': case 'rend': race.on(m); break;
      case 'cclear': CV.clear = m; CV.clearAt = performance.now(); S.fanfare(); break;
      case 'cend': coopEnd(m); break;
    }
  }
  function loadInfo() {
    if (info) return;
    info = { ips: [], port: location.port };
    if (REMOTE) return;
    fetch('api/info').then(r => r.json()).then(o => { info = o; if (mstate === 'lobby') renderLobby(); }).catch(() => { });
  }
  function shareUrl() {
    const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
    if (local && info && info.ips && info.ips.length) return 'http://' + info.ips[0] + ':' + info.port;
    if (!HTTP) return REMOTE;                                     // 단일 HTML 파일: 서버 사이트로 초대
    return location.origin + location.pathname.replace(/\/(index\.html)?$/i, '');   // /minigame/ 같은 하위 경로 유지
  }
  const inviteLink = () => Net.room ? shareUrl() + '/?room=' + Net.room.code : '';
  // QR 은 버튼을 눌렀을 때만 만든다 (화면을 보여 주며 방송하는 사람도 있으므로 평소에는 코드 · 주소가 보이지 않게)
  function openQR() {
    const full = inviteLink(); if (!full || typeof qrcode !== 'function') return toast('QR을 만들 수 없어요. 초대 링크를 복사해 주세요!');
    try { const q = qrcode(0, 'M'); q.addData(full); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); $('#qrpop').classList.add('on'); } catch (e) { toast('QR을 만들 수 없어요. 초대 링크를 복사해 주세요!'); }
  }
  function closeQR() { $('#qrpop').classList.remove('on'); $('#qr').innerHTML = ''; }
  // 초대 코드 · 비밀번호 칸은 가려서 보여 준다. 글자 가리기를 모르는 브라우저에서는 비밀번호 칸으로 바꾼다
  const TXTSEC = !!(window.CSS && CSS.supports && CSS.supports('-webkit-text-security', 'disc'));
  function maskCode(show) { const i = $('#m-code'); i.classList.toggle('show', show); if (!TXTSEC) i.type = show ? 'text' : 'password'; }
  if (!TXTSEC) { maskCode(false); $('#rp-in').type = 'password'; }
  // 방 공개 설정 창: make 비밀번호 방 만들기 · set 대기실에서 바꾸기 · join 비밀번호 넣고 들어가기
  let rpMode = '', rpCode = '';
  function openRoomPop(mode, code, bad) {
    rpMode = mode; rpCode = code || ''; const r = Net.room;
    $('#rp-title').textContent = mode === 'make' ? '🔑 비밀번호 방 만들기' : mode === 'join' ? '🔑 비밀번호 방이에요' : '🚪 누가 들어올 수 있나요?';
    $('#rp-kinds').style.display = mode === 'set' ? 'flex' : 'none';
    if (mode === 'set' && r) { $('#rp-pub').classList.toggle('on', !!r.pub && !r.pw); $('#rp-priv').classList.toggle('on', !r.pub); }
    $('#rp-msg').textContent = mode === 'join' ? (bad === 2 ? '여러 번 틀렸어요. 잠시 뒤에 다시 해 주세요!' : bad ? '비밀번호가 달라요. 다시 넣어 주세요!' : '방장에게 받은 비밀번호를 넣어 주세요.') : mode === 'make' ? '공개 방 목록에 🔑로 보이고, 비밀번호를 아는 친구만 들어와요.' : r && r.pw ? '지금은 비밀번호 방이에요. 새 비밀번호를 넣으면 바뀌어요.' : '또는 비밀번호를 정해요 (목록에 🔑로 보여요)';
    $('#rp-ok').textContent = mode === 'make' ? '만들기' : mode === 'join' ? '들어가기' : '비밀번호 방으로';
    const i = $('#rp-in'); i.value = ''; $('#roompop').classList.add('on'); setTimeout(() => i.focus(), 0);
  }
  function closeRoomPop() { $('#roompop').classList.remove('on'); $('#rp-in').value = ''; $('#rp-in').blur(); }
  function roomPopOk() {
    const pw = $('#rp-in').value.trim(); if (!pw) return toast('비밀번호를 적어 주세요!');
    const m = rpMode, code = rpCode; S.click(); closeRoomPop();
    if (m === 'make') needNet(() => send({ t: 'create', pub: true, pw })); else if (m === 'join') needNet(() => send({ t: 'join', code, pw })); else send({ t: 'cfg', pw });
  }
  // 대결 파티 팀전: 일반(청팀 · 백팀) / 크루전(A 크루 · B 크루). 크루 이름은 직접 적은 것일 수 있으니 화면에 넣을 때 esc() 를 거친다
  const TEAM = ['🔵 청팀', '⚪ 백팀'], isCrew = r => !!(r && r.team && r.mode !== 'coop' && r.tk === 'crew' && r.tc);
  const crewOf = v => Skin.crews().find(c => c.id === v), crewNm = v => String(v)[0] === '~' ? String(v).slice(1) : (crewOf(v) || { name: '크루' }).name;
  const tnm = k => { const r = Net.room; return isCrew(r) ? 'AB'[k] + ' ' + crewNm(r.tc[k]) : TEAM[k]; };
  const tch = k => isCrew(Net.room) ? 'AB'[k] : k ? '백' : '청';
  const roomMax = r => r.mode !== 'coop' && r.team && r.ts ? r.ts * 2 : 12;
  let moveId = 0, cpK = 0;   // 방장이 옮기려고 고른 사람 · 크루를 고르는 자리
  // 팀전 대기실의 한쪽: 팀 이름 · 인원 · 자리. 빈자리를 누르면 그쪽으로 옮긴다. 방장은 ↔ 로 다른 사람도 옮기거나 맞바꾼다
  function sideEl(r, k, host, slotEl) {
    const cap = r.ts || 6, ms = r.players.filter(p => (p.tm | 0) === k).sort((a, b) => a.slot - b.slot), I = me(), crew = isCrew(r);
    const box = document.createElement('div'); box.className = 'side t' + k + (cap <= 3 ? ' one' : '') + (cap === 2 || cap === 4 ? ' two' : '');
    const h = document.createElement(crew && host ? 'button' : 'div'); h.className = 'sh';
    if (crew) {
      const c = crewOf(r.tc[k]), l = document.createElement('b'); l.className = 'ab'; l.textContent = 'AB'[k]; h.appendChild(l);
      if (c) h.appendChild(charCanvas(c.chars[0].id, 38, 'h'));
      const n = document.createElement('span'); n.className = 'nm'; n.textContent = crewNm(r.tc[k]); h.appendChild(n);
      if (host) { const e = document.createElement('small'); e.textContent = '바꾸기'; h.appendChild(e); h.onclick = () => { S.click(); openCPick(k); }; }
    } else { const n = document.createElement('span'); n.className = 'nm'; n.textContent = TEAM[k]; h.appendChild(n); }
    const c = document.createElement('i'); c.textContent = r.ts ? ms.length + ' / ' + r.ts : ms.length + '명'; if (r.ts && ms.length === r.ts) c.className = 'ok'; h.appendChild(c);
    box.appendChild(h);
    const g = document.createElement('div'); g.className = 'sg'; box.appendChild(g);
    const mv = moveId && r.players.find(p => p.id === moveId);
    for (let i = 0; i < Math.max(cap, ms.length); i++) {
      const p = ms[i], d = slotEl(p);
      if (p && p.want) { const w = document.createElement('div'); w.className = 'want'; w.textContent = '↔ 바꿔요'; d.appendChild(w); }
      if (p && host && r.players.length > 1) {
        const b = document.createElement('button'); b.className = 'mv' + (moveId === p.id ? ' on' : ''); b.textContent = '↔'; b.title = '자리 옮기기';
        b.onclick = e => { e.stopPropagation(); S.click(); moveId = moveId === p.id ? 0 : p.id; renderLobby(); if (moveId) toast(p.name + ' 님을 옮길 자리(반대편 친구나 빈자리)를 눌러 주세요'); };
        d.appendChild(b);
      }
      if (mv && (mv.tm | 0) !== k) { // 옮길 곳 고르는 중
        d.classList.add('to'); d.onclick = () => { S.pop(); const id = moveId; moveId = 0; send(p ? { t: 'team', id, sw: p.id } : { t: 'team', id, tm: k }); renderLobby(); };
      } else if (!p && I && (I.tm | 0) !== k) { d.classList.add('go'); d.textContent = '이쪽으로 오기'; d.onclick = () => { S.click(); send({ t: 'team', tm: k }); }; }
      g.appendChild(d);
    }
    return box;
  }
  // 크루전: 크루 고르기 창 (목록에 없으면 이름을 직접 적는다)
  function openCPick(k) {
    const r = Net.room; if (!isCrew(r) || r.host !== Net.id) return; cpK = k;
    $('#cp-title').textContent = '🚩 ' + 'AB'[k] + '팀 크루 고르기';
    const box = $('#cp-grid'); box.innerHTML = '';
    for (const c of Skin.crews()) {
      const b = document.createElement('button'), at = r.tc.indexOf(c.id); b.className = 'btn sm' + (at === k ? ' on' : '');
      b.appendChild(charCanvas(c.chars[0].id, 54, 'h')); const n = document.createElement('span'); n.textContent = c.name + (at === 1 - k ? ' (' + 'AB'[1 - k] + '팀)' : ''); b.appendChild(n);
      b.onclick = () => { S.click(); send({ t: 'cfg', tc: [k, c.id] }); closeCPick(); };
      box.appendChild(b);
    }
    const v = r.tc[k]; $('#cp-in').value = v[0] === '~' ? v.slice(1) : '';
    $('#cpick').classList.add('on');
  }
  function closeCPick() { $('#cpick').classList.remove('on'); }
  function cpickOwn() { const v = $('#cp-in').value.trim(); if (!v) return toast('크루 이름을 적어 주세요!'); send({ t: 'cfg', tc: [cpK, '~' + v] }); closeCPick(); }
  function renderLobby() {
    const r = Net.room; if (!r) return;
    loadInfo();
    const host = r.host === Net.id, coop = r.mode === 'coop', rc = r.mode === 'race', team = rc || !coop && !!r.team, spn = specsOf(r).length;
    const shown = Save.d.codeShow === 1; $('#code').textContent = shown ? r.code : '••••••'; $('#code').classList.toggle('hid', !shown); $('#b-eye').textContent = shown ? '🙈 가리기' : '👁 보기';
    const kind = $('#l-kind');
    kind.textContent = (r.pw ? '🔑 비밀번호 방' : r.pub ? '🌐 공개 방' : '🔒 친구 전용') + (host ? ' · 바꾸기' : '');
    kind.className = (r.pub ? '' : 'priv') + (host ? ' host' : '');
    kind.onclick = host ? () => { S.click(); openRoomPop('set'); } : null;
    $('#l-count').textContent = r.players.length + ' / ' + roomMax(r) + '명' + (spn ? ' · 👀' + spn : '');
    const slots = $('#slots'); slots.innerHTML = '';
    const slotEl = p => {
      const d = document.createElement('div');
      if (p) {
        d.className = 'slot in' + (p.id === Net.id ? ' me' : '') + (p.away ? ' away' : '') + (team ? ' t' + (p.tm | 0) : '');
        if (p.away) { const a = document.createElement('div'); a.className = 'aw'; a.textContent = '연결 끊김…'; d.appendChild(a); }
        if (host && p.id !== Net.id) {
          const k = document.createElement('button'); k.className = 'kick'; k.textContent = '✕'; k.title = '내보내기';
          k.onclick = e => { e.stopPropagation(); if (confirm(p.name + ' 님을 방에서 내보낼까요?\n내보낸 사람은 이 방에 다시 들어올 수 없어요.')) send({ t: 'kick', id: p.id }); };
          d.appendChild(k);
        }
        if (p.id === r.host) { const c = document.createElement('div'); c.className = 'crown'; c.textContent = '👑'; d.appendChild(c); }
        d.appendChild(charCanvas(pci(p), 100, p.id === Net.id ? 'h' : 'n', 1.16));
        const n = document.createElement('div'); n.className = 'pn'; n.textContent = p.name; d.appendChild(n);
        if (p.voice) { const v = document.createElement('div'); v.className = 'mic'; v.textContent = '🎤'; d.appendChild(v); }
        if (p.id === Net.id) { const t = document.createElement('div'); t.className = 'tap'; t.textContent = '눌러서 바꾸기'; d.appendChild(t); d.onclick = () => { S.pop(); if (isCrew(r) && crewOf(r.tc[p.tm | 0])) send({ t: 'cchar' }); else if (Save.d.sk) toast('✨ 커스텀 캐릭터를 쓰는 중이에요 · 처음 화면 → 캐릭터에서 바꿀 수 있어요'); else send({ t: 'char', ci: p.ci + 1 }); }; }
      } else { d.className = 'slot'; d.textContent = '빈자리'; }
      return d;
    };
    if (!team || !r.players.some(p => p.id === moveId)) moveId = 0;
    slots.classList.toggle('duo', team);
    if (!team) for (let i = 0; i < 12; i++) slots.appendChild(slotEl(r.players.find(q => q.slot === i)));
    else [0, 1].forEach(k => slots.appendChild(sideEl(r, k, host, slotEl)));
    if (team) { const v = document.createElement('div'); v.className = 'vs'; v.textContent = 'VS'; slots.insertBefore(v, slots.lastChild); }
    slots.classList.toggle('tm', !coop); slots.classList.toggle('ct', coop);
    const lt = $('#l-teams'); lt.classList.toggle('on', true); lt.classList.toggle('ct', coop); lt.innerHTML = '';
    const ct = r.ct | 0, cth = Save.d.cth || {};
    if (coop) { // 협동: 처음부터 전부, 또는 테마 하나(5스테이지)만 골라 하기
      const btn = (label, v, tip) => { const b = document.createElement('button'); b.className = 'btn sm' + (ct === v ? ' on' : ''); b.textContent = label; b.title = tip; b.disabled = !host && ct !== v; if (host) b.onclick = () => { S.click(); send({ t: 'cfg', ct: v }); }; lt.appendChild(b); };
      btn('🏁 처음부터 50스테이지', 0, '숲부터 사막까지 전부 (협동 랭킹)');
      Coop.WORLDS.forEach((w, i) => btn(w.icon + ' ' + w.name + (cth[w.id] ? ' ✓' : ''), i + 1, w.name + ' 테마 5스테이지만' + (cth[w.id] ? ' · 우리 최고 ' + fmtTime(cth[w.id]) : '')));
      const b = document.createElement('button'); b.className = 'btn sm' + (isSpec() ? ' on' : ''); b.textContent = specLbl(); b.onclick = () => { S.click(); openSPop(); }; lt.appendChild(b);
    } else {
      const btn = (label, on, fn, dis) => { const b = document.createElement('button'); b.className = 'btn sm' + (on ? ' on' : ''); b.textContent = label; b.disabled = !!dis; if (fn) b.onclick = () => { S.click(); fn(); }; lt.appendChild(b); };
      if (rc) {   // 모험 대결: 맵 테마 · 제한 시간 · 다음 맵 정하는 방법
        const n = r.rw ? Coop.WORLDS.filter((w, i) => r.rw >> i & 1).length : 0, lims = [3, 5, 8];
        btn('🗺️ 맵 ' + (n ? n + '테마' : '전체'), !!r.rw, openWPop);
        btn('⏱ 세트 ' + (r.rl || 5) + '분', false, host ? () => send({ t: 'cfg', rl: lims[(lims.indexOf(r.rl || 5) + 1) % 3] }) : null, !host);
        for (const [k, l] of [['rand', '🎲 맵 무작위'], ['loser', '😤 진 팀이 고르기']]) if (host || (r.rm || 'rand') === k) btn(l, (r.rm || 'rand') === k, host ? () => send({ t: 'cfg', rm: k }) : null, false);
      } else {
      const kindNow = r.sv ? 'sv' : team ? 'team' : 'solo';
      for (const [k, label, cfg] of [['solo', '👤 개인전', { team: false, sv: false }], ['team', '🔵⚪ 팀전', { team: true }], ['sv', '👑 서바이벌', { sv: true }]]) btn(label, kindNow === k, host ? () => send(Object.assign({ t: 'cfg' }, cfg)) : null, !host && kindNow !== k);
      const pn = r.pool ? r.pool.length : GAMES.length;
      btn((team ? '🎮 ' : '🎮 게임 ') + pn + '종' + (host && !team ? ' · 고르기' : ''), !!r.pool, host ? openGPick : null, !host);
      if (team) btn('🎪 판 종류', (r.kd || 7) !== 7, openKPop);
      btn('😈 ' + (team ? '' : '장난 ') + '아이템 ' + (r.item ? '켜짐' : '꺼짐'), !!r.item, host ? () => send({ t: 'cfg', item: !r.item }) : null, !host && !r.item);
      btn('🃏 ' + (team ? '' : '깜짝 ') + '카드 ' + (r.card ? '켜짐' : '꺼짐'), !!r.card, host ? () => send({ t: 'cfg', card: !r.card }) : null, !host && !r.card);
      if (host && !r.pool && Array.isArray(Save.d.ppool) && Save.d.ppool.length >= 2 && poolSent !== r.code) { poolSent = r.code; send({ t: 'cfg', pool: Save.d.ppool }); }
      }
      if (!team) btn(specLbl(), isSpec(), openSPop);
      if (team) {
        const br = document.createElement('div'); br.className = 'br'; lt.appendChild(br);
        const I = me(), cr = isCrew(r), ts = r.ts | 0;
        for (const [k, label] of [['color', '🔵⚪ 일반 팀전'], ['crew', '🚩 크루전']]) if (host || cr === (k === 'crew')) btn(label, cr === (k === 'crew'), host ? () => send({ t: 'cfg', tk: k }) : null, false);
        for (const n of [2, 3, 4, 5, 6, 0]) if (host || ts === n) btn(n ? n + ':' + n : '자유', ts === n, host ? () => send({ t: 'cfg', ts: n }) : null, host && n > 0 && r.players.length > n * 2);
        if (I && !host && ts && r.players.filter(p => (p.tm | 0) !== (I.tm | 0)).length >= ts) btn(I.want ? '↔ 바꾸기 취소' : '↔ 팀 바꾸고 싶어요', !!I.want, () => send({ t: 'team', tm: I.tm ? 0 : 1 }));
        if (host) btn('🔀 팀 섞기', false, () => send({ t: 'shuffle' }));
        btn('👀 관전' + (spn ? ' ' + spn : ''), isSpec(), openSPop);
      }
    }
    const who = r.pw ? '비밀번호를 아는 친구만 들어올 수 있어요.' : r.pub ? '공개 방이라 누구나 목록에서 들어올 수 있어요.' : '초대 코드나 링크를 친구에게 보내 주세요.';
    $('#l-hint').textContent = r.ep && !r.pub && String(Save.d.sk).startsWith('u:') ? '📷 공개였던 방이라 올린 그림은 친구에게 안 보여요 · 새 친구 전용 방을 만들면 보여요'
      : coop
      ? (ct ? '🤝 ' + Coop.WORLDS[ct - 1].icon + ' ' + Coop.WORLDS[ct - 1].name + ' 테마 5스테이지만 해요 · 기록은 랭킹의 테마별 최고 기록에 올라가요' : '🤝 50스테이지를 처음부터 다 깨면 협동 랭킹에 올라가요 · 짧게 하려면 테마를 골라요 (2~12명)')
      : rc ? '🏁 두 팀이 같은 맵을 동시에 달려요. 팀원이 모두 먼저 문에 들어가면 세트 승리! · ' + raceSet(r.ro || 3) + (r.ts && r.players.length < r.ts * 2 ? ' (' + (r.ts * 2 - r.players.length) + '명 더 필요해요)' : '')
      : r.sv ? '👑 서바이벌: 점수가 낮은 친구들이 하트를 잃어요. 하트가 없으면 유령 👻, 유령이 혼자 1등 하면 한 번 부활! (2명부터)'
      : team ? (isCrew(r) ? '🚩 크루전: 팀원이 자기 크루 캐릭터로 나와요. 내 캐릭터를 누르면 바뀌어요. ' : '⚔ 팀전: 팀원 승점을 더해 겨뤄요. 빈자리를 누르면 팀을 옮겨요. ') + (r.ts && r.players.length < r.ts * 2 ? '(' + (r.ts * 2 - r.players.length) + '명 더 필요해요)' : '')
      : '⚔ 대결 파티: 같은 미니게임을 동시에 하고 순위로 승점을 겨뤄요. ' + who;
    renderKPop(); renderWPop(); renderSPop();
    const mode = $('#l-mode'); mode.innerHTML = '';
    for (const [id, label] of [['coop', '🤝 협동 모험'], ['race', '🏁 모험 대결'], ['party', '⚔ 대결 파티']]) {
      if (!host && r.mode !== id) continue;   // 방장이 아니면 지금 방식만 보여 준다
      const b = document.createElement('button'); b.className = 'btn sm' + (r.mode === id ? ' on' : ''); b.textContent = label; b.disabled = !host && r.mode !== id;
      if (host) b.onclick = () => { S.click(); send({ t: 'cfg', mode: id }); };
      mode.appendChild(b);
    }
    const seg = $('#l-rounds'); seg.innerHTML = '';
    if (!coop) {
      seg.innerHTML = '<span>' + (rc ? '세트' : r.sv ? '최대 라운드' : '라운드') + '</span>'; const now = rc ? r.ro || 3 : r.rounds;
      for (const n of rc ? [1, 3, 5, 7] : [3, 5, 7, 10]) {
        if (!host && now !== n) continue;
        const b = document.createElement('button'); b.className = 'btn sm' + (now === n ? ' on' : ''); b.textContent = rc ? (n === 1 ? '단판' : n + '판') : n; b.disabled = !host && now !== n; if (rc) b.title = raceSet(n);
        if (host) b.onclick = () => { S.click(); send({ t: 'cfg', [rc ? 'ro' : 'rounds']: n }); };
        seg.appendChild(b);
      }
    }
    $('#l-start').style.display = host ? 'block' : 'none';
    $('#l-start').textContent = coop ? (ct ? Coop.WORLDS[ct - 1].icon + ' 테마 시작!' : '모험 시작!') : rc ? '대결 시작!' : '게임 시작!';
    $('#l-wait').textContent = host ? '' : '방장이 시작하기를 기다리는 중…';
  }
  // 모험 대결에 나올 테마 창 (방장만 바꾼다. rw: 테마마다 한 자리, 0 = 전부)
  function openWPop() { $('#wpop').classList.add('on'); renderWPop(); }
  function closeWPop() { $('#wpop').classList.remove('on'); }
  function renderWPop() {
    const r = Net.room; if (!r || !$('#wpop').classList.contains('on')) return; if (r.mode !== 'race') return closeWPop();
    const host = r.host === Net.id, all = (1 << Coop.WORLDS.length) - 1, now = r.rw || all, box = $('#wp-grid'); box.innerHTML = '';
    Coop.WORLDS.forEach((w, i) => {
      const b = document.createElement('button'), on = !!(now >> i & 1); b.className = 'btn sm' + (on ? ' on' : ''); b.textContent = w.icon + ' ' + w.name; b.disabled = !host;
      b.onclick = () => { S.click(); const v = r.rw ? now ^ (1 << i) : 1 << i; if (!v) return toast('테마를 하나는 골라야 해요!'); send({ t: 'cfg', rw: v }); }; box.appendChild(b);   // 전체에서 하나를 누르면 그 테마만
    });
    $('#wp-all').disabled = !host || !r.rw;
  }
  // 관전석 창: 누가 보고 있는지 · 앉기 / 자리로 돌아가기
  const specLbl = () => '👀 관전석' + (specsOf(Net.room).length ? ' ' + specsOf(Net.room).length : '');
  function openSPop() { $('#spop').classList.add('on'); renderSPop(); }
  function closeSPop() { $('#spop').classList.remove('on'); }
  function renderSPop() {
    const r = Net.room; if (!r || !$('#spop').classList.contains('on')) return;
    const l = specsOf(r), mine = isSpec(), box = $('#sp-list'); box.innerHTML = l.length ? '' : '<p class="lbl">아직 아무도 없어요</p>';
    for (const p of l) {
      const e = document.createElement('div'); e.className = 'spc' + (p.id === Net.id ? ' me' : ''); e.appendChild(charCanvas(pci(p), 64, 'n')); const n = document.createElement('span'); n.textContent = (p.id === r.host ? '👑 ' : '') + p.name + (p.id === Net.id ? ' (나)' : ''); e.appendChild(n);
      if (r.host === Net.id && p.id !== Net.id) { const k = document.createElement('button'); k.className = 'x'; k.textContent = '✕'; k.title = '내보내기'; k.onclick = () => { if (confirm(p.name + ' 님을 방에서 내보낼까요?\n내보낸 사람은 이 방에 다시 들어올 수 없어요.')) send({ t: 'kick', id: p.id }); }; e.appendChild(k); }
      box.appendChild(e);
    }
    const b = $('#sp-go'); b.textContent = mine ? '🙋 자리로 돌아가기' : '👀 관전석에 앉기'; b.disabled = !mine && l.length >= 4;
  }
  // 팀전 판 종류 창: 각자 하기 1 · 팀 대 팀 2 · 1:1 대표전 4 (방장만 바꾼다)
  const KINDS = [['🎮 각자 하기', '모두 같은 미니게임을 하고 팀원 점수를 더해요'], ['🪢 팀 대 팀', '줄다리기 · 이어달리기 · 박 터트리기를 두 팀이 한 화면에서!'], ['🥊 1:1 대표전', '대표 한 명씩 나와 겨루고, 나머지는 응원해요']];
  const REPS = [['turn', '🔁 돌아가며'], ['vote', '🗳️ 팀 투표'], ['rand', '🎲 무작위']];
  function openKPop() { $('#kpop').classList.add('on'); renderKPop(); }
  function closeKPop() { $('#kpop').classList.remove('on'); }
  function renderKPop() {
    const r = Net.room; if (!r || !$('#kpop').classList.contains('on')) return; if (!r.team || r.mode !== 'party') return closeKPop();
    const host = r.host === Net.id, kd = r.kd || 7, box = $('#kp-list'); box.innerHTML = '';
    KINDS.forEach(([n, how], i) => {
      const b = document.createElement('button'), on = !!(kd & (1 << i)); b.className = 'kp' + (on ? ' on' : ''); b.disabled = !host; b.innerHTML = '<b>' + n + '</b><small>' + how + '</small><i>' + (on ? '✔ 나와요' : '안 나와요') + '</i>';
      b.onclick = () => { const v = kd ^ (1 << i); if (!v) return toast('판 종류를 하나는 켜 두어야 해요!'); S.click(); send({ t: 'cfg', kd: v }); }; box.appendChild(b);
    });
    const s = $('#kp-rep'); s.innerHTML = ''; s.classList.toggle('off', !(kd & 4));
    for (const [k, n] of REPS) { const b = document.createElement('button'); b.className = 'btn sm' + ((r.rep || 'turn') === k ? ' on' : ''); b.textContent = n; b.disabled = !host || !(kd & 4); b.onclick = () => { S.click(); send({ t: 'cfg', rep: k }); }; s.appendChild(b); }
  }
  // 1:1 대표전: 우리 팀 대표 뽑기 (한 사람 한 표, 바꿀 수 있다)
  let pickT = null;
  function openPick(m) {
    const r = Net.room; if (!r) return; clearTimeout(introTimer); clearTimeout(finalTimer); clearInterval(pickT);
    mstate = 'pick'; Net.votes = m.v || []; Net.pickEnd = performance.now() + m.ms; Play.stop(); $('#mscore').classList.remove('on'); closeGPick(); closeCPick(); closeKPop(); closeWPop(); closeSPop();
    $('#pk-round').textContent = 'ROUND ' + m.n + ' / ' + m.of + ' · 1:1 대표전'; show('pick'); renderPick();
    pickT = setInterval(() => { if (mstate !== 'pick') return clearInterval(pickT); $('#pk-t').textContent = Math.max(0, Math.ceil((Net.pickEnd - performance.now()) / 1000)) + '초'; }, 200);
  }
  function renderPick() {
    const r = Net.room, I = me(); if (!r || mstate !== 'pick') return;
    const v = new Map(Net.votes || []), box = $('#pk-box'); box.innerHTML = '';
    for (const k of [0, 1]) {
      const mine = !!I && (I.tm | 0) === k, d = document.createElement('div'); d.className = 'pks t' + k + (mine ? ' mine' : ''); const h = document.createElement('div'); h.className = 'h'; h.textContent = tnm(k) + (mine ? ' · 우리 팀' : ''); d.appendChild(h);
      const g = document.createElement('div'); g.className = 'g'; d.appendChild(g);
      for (const p of r.players.filter(p => (p.tm | 0) === k)) {
        const b = document.createElement('button'), n = [...v].filter(([a, c]) => c === p.id && r.players.some(q => q.id === a && (q.tm | 0) === k)).length; b.className = 'pkc' + (v.get(Net.id) === p.id ? ' on' : ''); b.disabled = !mine || !!p.away;
        b.appendChild(charCanvas(pci(p), 74, n ? 'h' : 'n')); const s = document.createElement('span'); s.textContent = p.name + (p.id === Net.id ? ' (나)' : ''); b.appendChild(s);
        if (n) { const c = document.createElement('i'); c.textContent = n + '표'; b.appendChild(c); }
        b.onclick = () => { S.click(); send({ t: 'vote', id: p.id }); }; g.appendChild(b);
      }
      box.appendChild(d);
    }
  }
  function copyInvite() {
    const link = inviteLink(), msg = '뿅뿅 미니게임 파티에서 같이 놀자! 초대 코드 ' + (Net.room ? Net.room.code : '') + ' → ' + link;
    const ok = () => toast('초대 링크를 복사했어요! 친구에게 붙여 넣어 보내세요.' + (Net.room && Net.room.pw ? ' 비밀번호도 함께 알려 주세요.' : ''));
    const fail = () => toast('복사가 막혀 있어요. 👁 보기를 눌러 초대 코드를 알려 주세요.');
    try { navigator.clipboard.writeText(msg).then(ok, fail); } catch (e) { fail(); }
  }
  function hostStart() {
    const r = Net.room; if (!r || r.host !== Net.id) return;
    closeWPop(); closeSPop(); if (r.mode !== 'party') return send({ t: 'start' });
    if (r.team) {
      const n = [0, 1].map(k => r.players.filter(p => (p.tm | 0) === k).length);
      if (r.ts && (n[0] !== r.ts || n[1] !== r.ts)) return toast(r.ts + ':' + r.ts + '는 양쪽에 ' + r.ts + '명씩 있어야 해요 (지금 ' + n[0] + ':' + n[1] + '). ' + (mstate === 'lobby' ? '인원이 안 맞으면 "자유"를 골라 주세요!' : '대기실로 돌아가 인원을 바꿔 주세요!'));
      if (!n[0] || !n[1]) return toast('팀전은 양쪽에 한 명 이상씩 있어야 해요. 빈자리를 눌러 팀을 옮겨 주세요!');
    }
    if (r.sv && r.players.length < 2) return toast('서바이벌은 2명부터 할 수 있어요. 친구를 초대해 주세요!');
    closeGPick(); closeCPick();
    const src = r.pool ? GAMES.filter(m => r.pool.includes(m.id)) : GAMES;
    if (src.length < 2) return toast('게임을 2종 이상 골라 주세요!');
    const order = []; let pool = [];
    while (order.length < r.rounds) {
      if (!pool.length) { pool = src.slice(); for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[pool[i], pool[j]] = [pool[j], pool[i]]; } }
      let m = pool.pop();
      if (order.length && order[order.length - 1][0] === m.id && pool.length) { pool.unshift(m); m = pool.pop(); }   // 같은 게임 두 판 연달아는 피한다
      order.push([m.id, m.cap]);
    }
    send({ t: 'start', order });
  }

  // ───────── 멀티: 대결 파티 ─────────
  function getOthers() {
    const r = Net.room, out = []; if (!r) return out;
    for (const p of r.players) {
      if (p.id === Net.id) continue;
      const s = Net.sts[p.id]; if (!s) continue;
      const gm = Net.gm[p.id] || (Net.gm[p.id] = { a: s.a, b: s.b });
      gm.a += (s.a - gm.a) * 0.35; gm.b += (s.b - gm.b) * 0.35;
      out.push({ slot: p.slot, ci: pci(p), name: p.name, a: gm.a, b: gm.b, dead: !!s.d, score: s.s });
    }
    return out.sort((x, y) => x.slot - y.slot);
  }
  // 장난 아이템: 받기 · 쓰기 · 맞기 (누구에게 걸리는지는 서버가 정한다)
  function syncItem() {
    const b = $('#itembtn'), it = ITEMS[Net.item], on = screen === 'play' && Play.multi && Play.item && mstate === 'play';
    b.classList.toggle('on', on); b.classList.toggle('has', !!it);
    b.innerHTML = it ? '<span>' + it.icon + '</span><small>' + it.name + (touchDev ? '' : ' · C') + '</small>' : '<span>😈</span><small>기다려요</small>';
  }
  function gotItem(m) {
    const fresh = m.k && m.k !== Net.item; Net.item = ITEMS[m.k] ? m.k : ''; syncItem();
    if (fresh) { S.coin(); const b = $('#itembtn'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    else if (m.no && m.k) toast('지금은 장난을 걸 친구가 없어요. 조금 뒤에 다시!');
  }
  function useItem() { if (Net.item && mstate === 'play') send({ t: 'use' }); }
  function onHit(m) {
    const r = Net.room, now = performance.now(); if (!r || mstate !== 'play' || !ITEMS[m.k]) return;
    const a = r.players.find(p => p.id === m.from), b = r.players.find(p => p.id === m.to), it = ITEMS[m.k]; if (!a || !b) return;
    if (m.b) { Net.sh[b.id] = 0; Prank.say('🛡️ ' + b.name + ' 님이 ' + a.name + ' 님의 ' + it.name + ' 장난을 막았어요!', now); if (b.id === Net.id || a.id === Net.id) S.good(); return; }
    Net.fx[b.id] = { k: m.k, until: now + Prank.WARN + Prank.DUR };
    Prank.say('😈 ' + a.name + ' → ' + b.name + '  ' + it.icon + ' ' + it.name + '!', now);
    if (b.id === Net.id) { if (!Play.over) Prank.add(m.k, pci(a), now); S.bad(); buzz(60); } else if (a.id === Net.id) S.pop();
  }
  function startRound(m) {
    Net.lastSt = ''; Net.rn = m.seed;
    const I = me(), spec = isSpec(), kind = m.kind || 'solo', G0 = kind === 'team' ? TEAMG[m.game] : GAME_BY_ID[m.game]; if (!G0 || !I && !spec) return;
    const mem = id => { const p = Net.room.players.find(q => q.id === id); return p && { id: p.id, ci: pci(p), name: p.name }; }, watch = spec || kind === 'duel' && !m.duel.includes(Net.id);
    const meta = spec && kind === 'team' ? Object.assign({}, G0, { ctl: '👀 관전 중', make(o) { const x = G0.make(o), up = x.update; x.update = () => up.call(x, NOINP); return x; } }) : spec && kind === 'solo' ? Object.assign({}, SPECB, { id: G0.id, name: G0.name, icon: G0.icon, color: G0.color, unit: G0.unit, how: G0.how, ctl: '👀 모두의 점수를 한눈에 봐요', cap: m.cap }) : watch ? Object.assign({}, WATCH, { id: G0.id, name: G0.name, icon: G0.icon, color: G0.color, unit: G0.unit, how: G0.how, ctl: spec ? '👀 관전 중' : '누르기 = 우리 대표 응원하기', cap: m.cap }) : G0;
    Net.kind = kind; Net.watch = watch; Net.ch = [0, 0];
    TPX = { teams: kind === 'team' ? m.lu.map(l => l.map(mem).filter(Boolean)) : [0, 1].map(k => Net.room.players.filter(p => (p.tm | 0) === k).map(p => mem(p.id))), me: Net.id, nm: Net.room.team ? [tnm(0), tnm(1)] : ['', ''], send, sts: {}, reps: kind === 'duel' ? m.duel.map(mem) : null, item: !!m.item };
    if (kind === 'duel' && TPX.reps.some(p => !p)) return;
    clearTimeout(introTimer); clearTimeout(finalTimer);
    mstate = 'play'; Net.sts = TPX.sts = {}; TCOL[1] = isCrew(Net.room) ? '#F06595' : '#A79ABF'; Net.gm = {}; Net.item = ''; Net.fx = {}; Net.sh = {}; Net.card = CARDS[m.card] ? m.card : ''; CV.on = false; closeGPick(); closeCPick(); closeKPop(); closeSPop();
    Net.rEnd = performance.now() + (m.wait || m.delay + m.cap * 1000 + 2500);
    $('#mr-icon').textContent = meta.icon; $('#mr-icon').style.background = meta.color;
    $('#mr-round').textContent = 'ROUND ' + m.n + ' / ' + m.of + (kind === 'team' ? ' · 팀 대 팀' : kind === 'duel' ? ' · 🥊 1:1 대표전' : '') + (Net.room.team ? ' · ' + tnm(0) + ' vs ' + tnm(1) : '');
    $('#mr-name').textContent = meta.name; $('#mr-how').textContent = meta.how; $('#mr-ctl').textContent = meta.ctl;
    const cd = CARDS[Net.card], cb = $('#mr-card'); cb.classList.toggle('on', !!cd);
    if (cd) {
      const low = Array.isArray(m.low) ? m.low.map(id => (Net.room.players.find(p => p.id === id) || {}).name).filter(Boolean) : [];
      cb.innerHTML = '<span>' + cd.icon + '</span><div><b>깜짝 카드 · ' + cd.name + '</b><small>' + cd.how + (low.length ? ' (' + esc(low.slice(0, 3).join(' · ')) + (low.length > 3 ? ' 외 ' + (low.length - 3) + '명' : '') + ')' : '') + '</small></div>';
    }
    const ghost = !spec && Net.room.sv && !(I.hp | 0);
    $('#mr-item').textContent = spec ? '👀 관전석에서 보고 있어요' : watch ? (m.item ? '📣 응원 게이지가 가득 차면 우리 대표가 장난 아이템을 받아요!' : '📣 화면을 눌러 우리 대표를 응원해요!') : kind === 'duel' ? '🥊 우리 팀 대표예요! 이기면 팀원 모두 승점을 받아요' + (m.item ? ' · 아이템은 ' + (touchDev ? '오른쪽 아래 버튼' : 'C 키') : '') : kind === 'team' ? '👥 이긴 팀은 팀원 모두 승점을 받아요!' : ghost ? (!I.bk && m.n < m.of ? '👻 유령이에요. 이번 판에서 혼자 1등을 하면 부활할 수 있어요!' : '👻 유령이에요. ' + (m.item ? '장난을 걸면서 끝까지 함께 놀아요!' : '끝까지 함께 놀아요!')) : m.cut ? '👑 이번 판은 뒤에서 ' + m.cut + '명이 하트를 잃어요!' : m.item ? '😈 장난 아이템이 오면 ' + (touchDev ? '오른쪽 아래 버튼을 눌러요' : 'C 키나 오른쪽 아래 버튼을 눌러요') : '';
    Play.start(meta, m.seed, {
      card: watch ? '' : Net.card, item: !!m.item && !watch, speed: Net.card === 'fast' && !watch ? 1.25 : 1,
      ci: pci(I), cap: m.cap, delay: m.delay, multi: true, label: m.n + ' / ' + m.of + ' 라운드', others: getOthers,
      onOver: (score, why) => Net.kind !== 'team' && !Net.watch && send({ t: 'done', s: score, d: why === 'dead' ? 1 : 0 }),
    });
    if (m.late && m.el) Play.frames = Math.min(Play.capF - 60, Math.round((m.el + m.delay) * 60 / 1000));   // 도중에 온 관전석: 남은 시간을 맞춘다
    const ln = $('#mr-line'), rr0 = Net.room, tm = rr0.team, ps = rr0.players.filter(p => p.playing); ln.innerHTML = '';
    const col = l => l.forEach(p => { const d = document.createElement('div'); d.className = 'lp' + (p.id === Net.id ? ' me' : '') + (rr0.sv && !(p.hp | 0) ? ' gh' : ''); d.appendChild(charCanvas(pci(p), 62, 'h')); const n = document.createElement('span'); n.textContent = p.name; d.appendChild(n); ln.appendChild(d); });
    if (tm) { col(ps.filter(p => !p.tm)); const v = document.createElement('b'); v.textContent = 'VS'; ln.appendChild(v); col(ps.filter(p => p.tm)); } else col(ps);
    show('mround');
    introTimer = setTimeout(() => { if (screen === 'mround') show('play'); }, Math.max(500, m.delay - 3200));
    $('#mscore').classList.toggle('on', kind !== 'team' && !watch); renderScore();
  }
  function renderScore() {
    const r = Net.room; if (!r || mstate !== 'play' || Net.kind === 'team' || Net.watch) return;
    if (Net.card === 'blind') { const h = '<div class="r me"><b>🙈 점수판은 비밀!</b></div>'; if ($('#mscore').innerHTML !== h) $('#mscore').innerHTML = h; return; }
    const rows = [], now = performance.now();
    for (const p of r.players) {
      const mine = p.id === Net.id, s = Net.sts[p.id], fx = Net.fx[p.id];
      if (!mine && !s) continue;
      rows.push({ tag: (Net.kind === 'duel' ? '📣' + Math.min(100, (Net.ch || [])[p.tm | 0] | 0) + '% ' : '') + (r.sv ? ((p.hp | 0) ? '♥'.repeat(p.hp) : '👻') : '') + (Net.sh[p.id] ? '🛡️' : '') + (fx && now < fx.until ? ITEMS[fx.k].icon : ''), name: p.name, ci: pci(p), mine, tm: p.tm | 0, sc: mine && Play.g ? Play.g.score : (s ? s.s : 0), out: mine ? Play.over && Play.why === 'dead' : !!(s && s.d) });
    }
    rows.sort((a, b) => b.sc - a.sc);
    let head = '';
    if (r.team) {   // 팀전: 맨 위에 팀별 점수 합 (앞선 팀에 왕관)
      const sum = [0, 0]; for (const q of rows) sum[q.tm] += q.sc;
      const lead = sum[0] === sum[1] ? -1 : sum[0] > sum[1] ? 0 : 1;
      head = [0, 1].map(k => '<div class="tr t' + k + (lead === k ? ' lead' : '') + '"><b>' + esc(tnm(k)) + (lead === k ? ' 👑' : '') + '</b><span>' + sum[k] + '</span></div>').join('');
    }
    $('#mscore').innerHTML = head + rows.map((q, i) => '<div class="r' + (q.mine ? ' me' : '') + (q.out ? ' out' : '') + (r.team ? ' t' + q.tm : '') + '">' + faceDot(q.ci) + '<b>' + (i + 1) + '. ' + esc(q.name) + '</b>' + (q.tag ? '<em>' + q.tag + '</em>' : '') + '<span>' + q.sc + '</span></div>').join('');
  }
  setInterval(() => {
    const now = performance.now();
    if (mstate === 'coop' || mstate === 'race') { if (now - INP.at > 2000) sendInp(true); return; }
    if (mstate !== 'play') return;
    if (Play.g && Play.started && !Play.over && Net.kind !== 'team' && !Net.watch) {
      const gh = Play.g.ghost(), k = Play.g.score + ',' + gh[0] + ',' + gh[1];
      if (k !== Net.lastSt) { Net.lastSt = k; send({ t: 'st', s: Play.g.score, a: gh[0], b: gh[1], d: 0 }); }
    }
    renderScore();
  }, 100);
  function showRoundResult(m) {
    const r = Net.room; if (!r) return;
    clearTimeout(introTimer);
    mstate = 'result'; Play.freeze(); $('#mscore').classList.remove('on');
    lastRows = m.rows; Net.aw = m.aw || null; Net.item = ''; syncItem();
    const sv = !!m.sv, cd = CARDS[m.card];
    const meta = GAME_BY_ID[m.game] || TEAMG[m.game] || Play.meta || GAMES[0];
    $('#mres-title').textContent = 'ROUND ' + m.n + ' / ' + m.of + ' · ' + (m.kind === 'duel' ? '🥊 대표전 ' : m.kind === 'team' ? meta.icon + ' ' : '') + meta.name + ' 결과' + (cd ? ' · ' + cd.icon + ' ' + cd.name : '');
    const by = id => r.players.find(p => p.id === id), tms = m.teams;
    const tb = $('#mres-teams'); tb.classList.toggle('on', !!tms); tb.innerHTML = '';
    $('#mres-tab').classList.toggle('cmp', !!tms && m.rows.length > 8);
    let tw = -1;
    if (tms) {   // 팀전: 이번 판 팀 승점 합 · 누적 합계 · 팀마다 가장 잘한 친구
      tw = m.win != null ? m.win : tms[0].pts === tms[1].pts ? -1 : tms[0].pts > tms[1].pts ? 0 : 1;
      tb.innerHTML = [0, 1].map(k => { const t = tms[k], b = t.best && by(t.best.id);
        return '<div class="tcard t' + k + (tw === k ? ' win' : '') + '"><div class="h"><b>' + esc(tnm(k)) + '</b><span>' + (tw === k ? '👑 이번 판 승리' : tw < 0 ? '🤝 비김' : '') + '</span></div>' +
          '<div class="big">+' + t.pts + '점 <small>· 합계 ' + t.total + '점 · ' + (t.w | 0) + '승</small></div>' +
          '<div class="sm">' + (m.kind === 'duel' ? '팀원 모두 승점 ' + (m.win < 0 ? 7 : m.win === k ? 9 : 6) * (m.card === 'x2' ? 2 : 1) + '점' : t.sub ? esc(t.sub) : '게임 점수 합 ' + t.sum + meta.unit) + ' · ' + t.n + '명' + (t.pts !== t.raw ? ' (인원 보정)' : '') + '</div>' +
          '<div>' + (m.kind === 'duel' ? '🥊 대표 ' : '⭐ 에이스 ') + (b ? esc(b.name) + ' ' + t.best.score + meta.unit : '-') + '</div></div>'; }).join('');
    }
    $('#mres-tab').innerHTML = '<div class="hd"><span>순위</span><span>이름</span><span>기록</span>' + (sv ? '<span class="hv">서바이벌</span>' : '<span>승점</span><span>합계</span>') + '</div>' +
      m.rows.map(q => { const p = by(q.id); if (!p) return ''; return '<div class="r' + (q.id === Net.id ? ' me' : '') + '"><span class="rk">' + q.rank + '등</span><span class="n">' + faceDot(pci(p)) + (tms ? '<span class="tg t' + (q.tm | 0) + '">' + tch(q.tm | 0) + '</span>' : '') + esc(p.name) + '</span><span class="sc">' + q.score + meta.unit + '</span>' + (sv ? '<span class="hv ' + (q.ev || '') + '">' + ({ lose: '하트 -1 ', out: '탈락! ', back: '부활! ' }[q.ev] || '') + (q.hp ? '♥'.repeat(q.hp) : '👻') + '</span>' : '<span class="pt">+' + q.pts + '</span><span class="tt">' + q.total + '점</span>') + '</div>'; }).join('');
    const wn = $('#mres-win'); wn.innerHTML = ''; m.rows.filter(q => q.rank === 1 && (m.kind !== 'duel' || m.win >= 0)).slice(0, m.kind === 'team' ? 1 : 2).forEach(q => { const p = by(q.id); if (p) wn.appendChild(charCanvas(pci(p), 84, 'h')); });
    $('#mres-next').textContent = m.last ? '잠시 후 최종 순위 발표!' : '잠시 후 다음 라운드가 시작돼요';
    const mine = m.rows.find(q => q.id === Net.id);
    const my0 = me(); if (tms ? my0 && (my0.tm | 0) === tw : mine && mine.rank === 1) S.fanfare(); else S.win();
    if (mine) { const I = me(); Ach.played(I ? I.ci : Save.d.ci); if (mine.rank === 1 && (!m.kind || m.kind === 'solo')) Ach.add('rwins'); Ach.check(); }
    show('mresult');
    if (m.last) finalTimer = setTimeout(showFinal, 6000);
  }
  function showFinal() {
    const r = Net.room; if (!r || !lastRows) return;
    mstate = 'final'; Play.stop(); BGM.play('menu'); S.fanfare();
    const sv = !!r.sv, ord = (a, b) => (sv ? (b.hp | 0) - (a.hp | 0) || (b.oa | 0) - (a.oa | 0) : 0) || b.total - a.total, ps = r.players.slice().sort(ord);   // 서바이벌: 남은 하트 → 늦게 탈락한 순서 → 승점
    const alive = ps.filter(p => (p.hp | 0) > 0).length, ptOf = p => sv ? ((p.hp | 0) ? '♥'.repeat(p.hp) + (alive > 1 ? ' · 승점 ' + p.total : ' 생존') : (p.oa | 0) ? p.oa + '라운드 탈락' : '유령 👻') : p.total + '점';
    const rof = r.of | 0, part = p => rof && (p.rp | 0) < rof ? ' (' + (p.rp | 0) + '/' + rof + '판)' : '';   // 중간에 들어온 친구
    const tmode = !!r.team, tt = r.tt || [0, 0], tw = tt[0] === tt[1] ? -1 : tt[0] > tt[1] ? 0 : 1;
    $('#f-title').textContent = tmode ? (tw < 0 ? '🤝 ' + (isCrew(r) ? '크루전' : '팀전') + ' 결과: 비겼어요! 🤝' : '🏆 ' + tnm(tw) + ' 승리! 🏆') : sv ? (alive === 1 ? '👑 ' + ps[0].name + ' 님이 끝까지 살아남았어요!' : '👑 서바이벌 결과 👑') : '🏆 최종 순위 🏆';
    $('#podium').style.display = tmode ? 'none' : ''; $('#rest').style.display = tmode ? 'none' : '';
    const tf = $('#tfinal'); tf.classList.toggle('on', tmode); tf.innerHTML = '';
    if (tmode) for (const k of [0, 1]) {   // 팀전: 두 팀 합계 · 팀원 · MVP
      const ms = ps.filter(p => (p.tm | 0) === k), d = document.createElement('div'); d.className = 'tfb t' + k + (tw === k ? ' win' : '');
      d.innerHTML = '<div class="nm">' + esc(tnm(k)) + (tw === k ? ' 👑' : '') + '</div><div class="sc">' + tt[k] + '점 <small>' + ((r.tw || [])[k] | 0) + '승</small></div>';
      const ch = document.createElement('div'); ch.className = 'chars'; for (const p of ms.slice(0, 6)) ch.appendChild(charCanvas(pci(p), 54, tw === k || tw < 0 ? 'h' : 'n')); d.appendChild(ch);
      const li = document.createElement('div'); li.className = 'ms'; li.innerHTML = ms.map((p, i) => '<span>' + (i ? '' : '⭐MVP ') + esc(p.name) + ' ' + p.total + '점' + esc(part(p)) + '</span>').join(''); d.appendChild(li);
      tf.appendChild(d);
    }
    const pod = $('#podium'); pod.innerHTML = '';
    const order = [1, 0, 2], hs = [150, 110, 80], cols = ['#FFD93B', '#D8DCE6', '#E8A56B'], medal = ['🥇', '🥈', '🥉'];
    for (const k of order) {
      const p = ps[k]; if (!p) continue;
      const d = document.createElement('div'); d.className = 'pod';
      d.appendChild(charCanvas(pci(p), 110, 'h'));
      const n = document.createElement('div'); n.textContent = p.name; d.appendChild(n);
      const pt = document.createElement('div'); pt.className = 'pts'; pt.textContent = ptOf(p) + (sv ? '' : part(p)); d.appendChild(pt);
      const st = document.createElement('div'); st.className = 'st'; st.style.height = Math.round(hs[k] * (!tmode && ps.length > 6 ? 0.7 : 1)) + 'px'; st.style.background = cols[k]; st.textContent = medal[k]; d.appendChild(st);
      pod.appendChild(d);
    }
    const rankOf = p => ps.filter(q => ord(q, p) < 0).length + 1;
    $('#s-final').classList.toggle('many', !tmode && ps.length > 6);
    $('#f-aw').innerHTML = (Net.aw || []).map(a => { const p = ps.find(q => q.id === a.id), w = AWARDS[a.k]; return p && w ? '<div title="' + w.how + '"><b>' + w.icon + ' ' + w.name + '</b> ' + esc(p.name) + '<small>' + w.how + '</small></div>' : ''; }).join('');
    const I = me(); if (I) { Ach.add('parties'); if (tmode ? (I.tm | 0) === tw : rankOf(I) === 1) Ach.add('wins'); if (ps.length >= 6) Ach.max('crowd', 1); Ach.check(); }
    $('#rest').innerHTML = ps.slice(3).map(p => '<div><span>' + rankOf(p) + '등 ' + esc(p.name) + '</span><span>' + ptOf(p) + (!sv && part(p) ? '<small>' + esc(part(p)) + '</small>' : '') + '</span></div>').join('');
    const host = r.host === Net.id;
    $('#f-lobby').style.display = host ? 'block' : 'none'; $('#f-again').style.display = host ? 'block' : 'none'; $('#f-wait').style.display = host ? 'none' : 'block';
    for (let i = 0; i < 5; i++) FX.burst(200 + i * 220, 200, ['#FFD93B', '#FF7FA8', '#6EC6FF', '#8BE04E', '#C9A7FF'][i], 18, 10);
    show('final');
  }

  // ───────── 멀티: 협동 모험 (서버가 보내 주는 상태를 그리고, 내 조작만 보낸다) ─────────
  const T = Coop.T, PW = Coop.PW, PH = Coop.PH;
  const mkCV = () => ({ on: false, L: null, layer: null, stage: 0, of: Coop.COUNT, n: 0, name: '', hint: '', snap: null, vis: {}, ve: [], cam: 0, t: 0, base: 0, clear: null, clearAt: 0, startAt: 0, gh: null, gv: {}, eye: 0, race: false, mute: false, quiet: false });
  const CV0 = mkCV(), INP = { inp: { l: 0, r: 0, j: 0 }, sent: '', at: 0 }; let CV = CV0;
  function openWorld(stage, n, name, hint) {
    const c = mkCV(); c.L = Coop.build(stage, n); c.layer = tileLayer(c.L); c.stage = stage; c.n = n; c.name = name; c.hint = hint; c.startAt = performance.now(); c.on = true; c.race = true; c.of = 1; return c;
  }
  function closeWorld() { CV = CV0; CV.on = false; }
  // 테마별 지형: 숲(흙 + 풀, 강물, 가시덤불) · 도시(건물 옥상, 창문, 쇠 가시) · 설산(얼음 + 눈, 얼음물, 고드름) · 화산(검은 바위, 용암)
  const hsh = (a, b) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function tileLayer(L) {
    const c = document.createElement('canvas'); c.width = L.w * T; c.height = H;
    const x = c.getContext('2d'), at = (tx, ty) => Coop.tileAt(L, tx, ty), city = L.theme === 'city', snow = L.theme === 'snow', volc = L.theme === 'volcano', sky = L.theme === 'sky', space = L.theme === 'space', candy = L.theme === 'candy', haunt = L.theme === 'haunt', sea = L.theme === 'sea', desert = L.theme === 'desert', GR = Coop.GROUND;
    x.lineJoin = 'round';
    const busy = new Set();   // 장치가 놓인 칸에는 꾸밈을 그리지 않는다
    for (const e of L.ents) {
      if (e.k === 'lowg') continue;   // 저중력 구역은 넓은 공간이라 꾸밈을 지우지 않는다
      for (let tx = Math.floor(e.x / T); tx <= Math.floor((e.x + e.w - 1) / T); tx++) busy.add(tx + ':' + Math.round((e.y + e.h) / T));
      if (e.k === 'tele') for (let tx = Math.floor(e.ox / T); tx <= Math.floor((e.ox + e.w - 1) / T); tx++) busy.add(tx + ':' + Math.round((e.oy + e.h) / T));
    }
    if (desert && L.no >= 3) {   // 피라미드 (문 뒤로 우뚝, 꼭대기 스테이지는 금빛 머릿돌)
      const dr = L.ents.find(e => e.k === 'door'), bx = dr.x + dr.w / 2 + 40, by = dr.y + dr.h, hw = L.no === 4 ? 420 : 340, h = L.no === 4 ? 400 : 320;
      x.save(); x.beginPath(); x.moveTo(bx - hw, by); x.lineTo(bx, by - h); x.lineTo(bx + hw, by); x.closePath(); x.fillStyle = '#E7B56C'; x.fill(); x.clip();
      x.fillStyle = '#CF9853'; x.beginPath(); x.moveTo(bx, by - h); x.lineTo(bx + hw, by); x.lineTo(bx + 20, by); x.closePath(); x.fill();
      x.fillStyle = 'rgba(120,70,30,.25)'; for (let yy = by - 26; yy > by - h; yy -= 26) { x.fillRect(bx - hw, yy, hw * 2, 3); const off = ((by - yy) / 26) % 2 ? 0 : 30; for (let xx = bx - hw + off; xx < bx + hw; xx += 60) x.fillRect(xx, yy, 3, 26); }
      x.restore(); x.lineWidth = 4; x.strokeStyle = OL; x.lineJoin = 'round'; x.beginPath(); x.moveTo(bx - hw, by); x.lineTo(bx, by - h); x.lineTo(bx + hw, by); x.stroke();
      if (L.no === 4) { const ch = 56, cw = ch * hw / h; x.fillStyle = '#FFD93B'; x.beginPath(); x.moveTo(bx - cw, by - h + ch); x.lineTo(bx, by - h); x.lineTo(bx + cw, by - h + ch); x.closePath(); x.fill(); x.stroke(); x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.moveTo(bx - 6, by - h + 14); x.lineTo(bx, by - h + 6); x.lineTo(bx - cw * 0.45, by - h + ch - 8); x.closePath(); x.fill(); }
    }
    const water = (tx, ty) => !city && (ty > GR || (volc && ty === GR)) && L.tiles[ty][tx] === 2;   // 화산의 용암은 땅 높이까지 차 있다
    for (let ty = 0; ty < Coop.ROWS; ty++) for (let tx = 0; tx < L.w; tx++) {
      const v = L.tiles[ty][tx], px = tx * T, py = ty * T;
      if (v === 1) {
        const top = at(tx, ty - 1) !== 1;
        if (city) {
          x.fillStyle = (tx + ty) % 2 ? '#6C80AC' : '#677BA7'; x.fillRect(px, py, T, T);
          if (top) { x.fillStyle = '#DCE2EE'; x.fillRect(px, py, T, 13); x.fillStyle = '#A7B1C9'; x.fillRect(px, py + 10, T, 3); }
          else if (hsh(tx, ty) < 0.82) {
            x.fillStyle = '#4E5E8A'; x.fillRect(px + 11, py + 9, 26, 30);
            x.fillStyle = hsh(tx * 7, ty * 13) < 0.55 ? '#FFE27A' : '#8FA3D1'; x.fillRect(px + 14, py + 12, 20, 24);
            x.fillStyle = '#4E5E8A'; x.fillRect(px + 23, py + 12, 2, 24);
          }
        } else if (snow) {
          x.fillStyle = (tx + ty) % 2 ? '#9CC6EC' : '#94BFE8'; x.fillRect(px, py, T, T);
          if (!top && hsh(tx, ty) < 0.45) {   // 얼음 결
            x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 3; x.lineCap = 'round';
            const ox = 8 + hsh(ty, tx) * 20, oy = 10 + hsh(tx, ty + 5) * 16;
            x.beginPath(); x.moveTo(px + ox, py + oy + 12); x.lineTo(px + ox + 12, py + oy); x.moveTo(px + ox + 9, py + oy + 15); x.lineTo(px + ox + 15, py + oy + 9); x.stroke();
          }
          if (top && ty > 0 && water(tx, ty - 1)) { x.fillStyle = '#C9E6FA'; x.fillRect(px, py, T, 9); }   // 얼음물 바닥
          else if (top) {                     // 소복한 눈
            x.fillStyle = '#FFFFFF'; x.fillRect(px, py, T, 12);
            x.beginPath(); x.arc(px + 9, py + 12, 7, 0, Math.PI); x.arc(px + 26, py + 12, 8.5, 0, Math.PI); x.arc(px + 41, py + 12, 6, 0, Math.PI); x.fill();
            x.fillStyle = '#DDEEFB'; x.fillRect(px, py + 9, T, 3);
          }
        } else if (volc) {
          x.fillStyle = (tx + ty) % 2 ? '#775C68' : '#715762'; x.fillRect(px, py, T, T);
          if (!top && hsh(tx, ty) < 0.2) {    // 바위 속에서 비치는 불씨
            const ox = 12 + hsh(ty, tx) * 24, oy = 14 + hsh(tx, ty + 5) * 20;
            x.fillStyle = '#E8703A'; x.beginPath(); x.ellipse(px + ox, py + oy, 6, 4, 0, 0, TAU); x.fill();
            x.fillStyle = '#FFC25E'; x.beginPath(); x.ellipse(px + ox, py + oy, 3, 2, 0, 0, TAU); x.fill();
          } else if (!top && hsh(tx, ty) < 0.55) { x.fillStyle = 'rgba(59,42,74,.22)'; x.beginPath(); x.ellipse(px + 10 + hsh(ty, tx) * 26, py + 14 + hsh(tx, ty + 5) * 20, 5, 3.5, 0, 0, TAU); x.fill(); }
          if (top && ty > 0 && water(tx, ty - 1)) { x.fillStyle = '#FFB347'; x.fillRect(px, py, T, 8); }   // 달궈진 용암 바닥
          else if (top) {                     // 잿빛 돌 바닥
            x.fillStyle = '#A9939E'; x.fillRect(px, py, T, 12); x.fillStyle = '#8C7480'; x.fillRect(px, py + 9, T, 3);
            if (hsh(tx, ty + 9) < 0.5) { x.fillStyle = '#6A5560'; x.fillRect(px + 6 + hsh(tx, 21) * 28, py + 3, 7, 3); }
          }
        } else if (sky) {                     // 구름섬: 보랏빛 구름 덩어리 + 폭신한 흰 윗면
          x.fillStyle = (tx + ty) % 2 ? '#E2DAFA' : '#DCD3F7'; x.fillRect(px, py, T, T);
          if (!top && hsh(tx, ty) < 0.4) { x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.arc(px + 12 + hsh(ty, tx) * 24, py + 14 + hsh(tx, ty + 5) * 20, 7 + hsh(tx, ty + 7) * 5, 0, TAU); x.fill(); }
          if (top) {
            x.fillStyle = '#FFFFFF'; x.fillRect(px, py, T, 12);
            x.beginPath(); x.arc(px + 8, py + 12, 8, 0, Math.PI); x.arc(px + 24, py + 12, 9, 0, Math.PI); x.arc(px + 40, py + 12, 8, 0, Math.PI); x.fill();
            x.fillStyle = 'rgba(160,145,220,.35)'; x.fillRect(px, py + 20, T, 3);
          }
        } else if (space) {                   // 달 바위: 보랏빛 회색 + 크레이터, 밝은 윗면
          x.fillStyle = (tx + ty) % 2 ? '#8E88BE' : '#8882B9'; x.fillRect(px, py, T, T);
          if (!top && hsh(tx, ty) < 0.45) {
            const cx0 = px + 12 + hsh(ty, tx) * 24, cy0 = py + 14 + hsh(tx, ty + 5) * 20, r = 4 + hsh(tx, ty + 7) * 5;
            x.fillStyle = 'rgba(59,42,74,.24)'; x.beginPath(); x.arc(cx0, cy0, r, 0, TAU); x.fill();
            x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.arc(cx0 + 1.5, cy0 + 1.5, r * 0.6, 0, TAU); x.fill();
          }
          if (top) {
            x.fillStyle = '#D7D3EE'; x.fillRect(px, py, T, 12); x.fillStyle = '#B4AEDB'; x.fillRect(px, py + 9, T, 3);
            if (hsh(tx, ty + 9) < 0.45) { x.fillStyle = '#B4AEDB'; x.beginPath(); x.ellipse(px + 10 + hsh(tx, 21) * 28, py + 5, 5, 2.2, 0, 0, TAU); x.fill(); }
          }
        } else if (desert) {
          const brick = ty < GR && L.no >= 3, stone = ty < GR && !brick;
          if (brick) {                        // 피라미드 사암 벽돌
            x.fillStyle = (tx + ty) % 2 ? '#E2B06C' : '#DDAA66'; x.fillRect(px, py, T, T);
            x.fillStyle = 'rgba(120,70,30,.3)'; x.fillRect(px, py + 22, T, 3); x.fillRect(px + (ty % 2 ? 30 : 10), py, 3, 22); x.fillRect(px + (ty % 2 ? 12 : 36), py + 25, 3, 23);
            if (top) { x.fillStyle = '#F4D08E'; x.fillRect(px, py, T, 10); x.fillStyle = '#C9934F'; x.fillRect(px, py + 8, T, 3); }
          } else if (stone) {                 // 붉은 사막 바위: 줄무늬 지층
            x.fillStyle = (tx + ty) % 2 ? '#CC8758' : '#C78254'; x.fillRect(px, py, T, T);
            x.fillStyle = 'rgba(255,214,170,.3)'; x.fillRect(px, py + 14 + (tx % 2) * 2, T, 4); x.fillStyle = 'rgba(110,50,30,.22)'; x.fillRect(px, py + 33 - (tx % 2) * 2, T, 4);
            if (top) { x.fillStyle = '#E8AE78'; x.fillRect(px, py, T, 11); x.fillStyle = '#B87048'; x.fillRect(px, py + 9, T, 3); }
          } else {                            // 고운 모래
            x.fillStyle = (tx + ty) % 2 ? '#EDBE77' : '#E9B972'; x.fillRect(px, py, T, T);
            if (!top && hsh(tx, ty) < 0.5) for (let k = 0; k < 3; k++) { x.fillStyle = k % 2 ? 'rgba(170,110,50,.3)' : 'rgba(255,240,200,.45)'; x.fillRect(px + 5 + hsh(tx * 3 + k, ty) * 36, py + 6 + hsh(tx, ty * 3 + k) * 34, 3, 3); }
            if (top) {
              x.fillStyle = '#FAD9A0'; x.fillRect(px, py, T, 12); x.fillStyle = '#E2A964'; x.fillRect(px, py + 10, T, 3);
              x.strokeStyle = 'rgba(200,140,70,.55)'; x.lineWidth = 2; x.beginPath(); x.arc(px + 14 + hsh(tx, 23) * 20, py + 9, 9, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); x.strokeStyle = OL;
            }
          }
        } else if (sea) {                     // 바닷가: 고운 모래 + 조개 부스러기, 밝은 모래 윗면
          x.fillStyle = (tx + ty) % 2 ? '#EBC98C' : '#E7C487'; x.fillRect(px, py, T, T);
          if (!top && hsh(tx, ty) < 0.5) for (let k = 0; k < 3; k++) { x.fillStyle = k % 2 ? 'rgba(180,130,70,.28)' : 'rgba(255,255,255,.4)'; x.fillRect(px + 5 + hsh(tx * 3 + k, ty) * 36, py + 6 + hsh(tx, ty * 3 + k) * 34, 3, 3); }
          if (!top && hsh(tx, ty + 3) < 0.1) { x.fillStyle = '#FFB7A8'; x.beginPath(); x.arc(px + 14 + hsh(ty, tx) * 20, py + 30, 5, Math.PI, 0); x.closePath(); x.fill(); }
          if (top) {
            x.fillStyle = '#FBE7B8'; x.fillRect(px, py, T, 12); x.fillStyle = '#E2BD7E'; x.fillRect(px, py + 10, T, 3);
            if (hsh(tx, ty + 9) < 0.5) { x.fillStyle = '#E2BD7E'; x.beginPath(); x.ellipse(px + 10 + hsh(tx, 21) * 28, py + 5, 5, 1.8, 0, 0, TAU); x.fill(); }
          }
        } else if (haunt) {                   // 유령 저택: 보랏빛 돌벽돌 + 삐걱이는 나무 마루, 천장 밑에는 거미줄
          x.fillStyle = (tx + ty) % 2 ? '#5E4B7E' : '#594779'; x.fillRect(px, py, T, T);
          x.fillStyle = 'rgba(30,18,50,.32)'; x.fillRect(px, py + 23, T, 3); x.fillRect(px + (ty % 2 ? 22 : 8), py, 3, 23); x.fillRect(px + (ty % 2 ? 6 : 34), py + 26, 3, 22);
          if (!top && hsh(tx, ty) < 0.12) { x.fillStyle = 'rgba(140,210,150,.32)'; ell(x, px + 10 + hsh(ty, tx) * 28, py + 40, 8, 4); x.fill(); }
          if (top) {
            x.fillStyle = '#9A6A4E'; x.fillRect(px, py, T, 12); x.fillStyle = '#B98563'; x.fillRect(px, py + 2, T, 3);
            x.fillStyle = 'rgba(60,30,20,.5)'; x.fillRect(px + (tx % 2 ? 30 : 14), py, 2, 12); x.fillStyle = '#6E4A39'; x.fillRect(px, py + 10, T, 3);
          }
          if (ty < GR && at(tx, ty + 1) === 0 && hsh(tx, ty + 51) < 0.28) {   // 거미줄 (아랫칸 구석)
            const q = hsh(tx, ty + 53) < 0.5 ? 0 : 1, ox = px + q * T, oy = py + T, sx = q ? -1 : 1;
            x.strokeStyle = 'rgba(235,228,255,.5)'; x.lineWidth = 1.5; x.beginPath();
            for (let k = 0; k < 4; k++) { const a = k * Math.PI / 6; x.moveTo(ox, oy); x.lineTo(ox + sx * Math.cos(a) * 30, oy + Math.sin(a) * 30); }
            for (const r0 of [10, 19, 27]) { x.moveTo(ox + sx * r0, oy); for (let k = 1; k < 4; k++) { const a = k * Math.PI / 6; x.lineTo(ox + sx * Math.cos(a) * r0, oy + Math.sin(a) * r0); } }
            x.stroke(); x.strokeStyle = OL;
          }
        } else if (candy) {                   // 카스텔라: 노란 빵 + 딸기 크림 띠 + 알록달록 스프링클, 분홍 아이싱 윗면
          x.fillStyle = (tx + ty) % 2 ? '#F6CF8E' : '#F3C987'; x.fillRect(px, py, T, T);
          if (!top && ty % 2 === 0) { x.fillStyle = '#FFB3CF'; x.fillRect(px, py + 20, T, 8); x.fillStyle = '#FFD6E5'; x.fillRect(px, py + 20, T, 2.5); }
          if (!top && hsh(tx, ty) < 0.6) for (let k = 0; k < 3; k++) {
            x.save(); x.translate(px + 6 + hsh(tx * 3 + k, ty) * 36, py + 6 + hsh(tx, ty * 3 + k) * 36); x.rotate(hsh(k, tx + ty) * 3);
            x.fillStyle = ['#FF7FA8', '#7FD1FF', '#FFE066', '#9BE36B', '#C9A7FF'][Math.floor(hsh(tx + k, ty + 7) * 5)]; x.fillRect(-4, -1.5, 8, 3); x.restore();
          }
          if (top) {
            x.fillStyle = '#FF9EC4'; x.fillRect(px, py, T, 12);
            x.beginPath(); x.arc(px + 9, py + 12, 5 + hsh(tx, 41) * 3, 0, Math.PI); x.arc(px + 27, py + 12, 6 + hsh(tx, 43) * 5, 0, Math.PI); x.arc(px + 42, py + 12, 4 + hsh(tx, 47) * 2, 0, Math.PI); x.fill();
            x.fillStyle = '#FFD1E3'; x.fillRect(px, py + 2, T, 3);
          }
        } else {
          x.fillStyle = (tx + ty) % 2 ? '#C98B5E' : '#C4865A'; x.fillRect(px, py, T, T);
          if (!top && hsh(tx, ty) < 0.3) { x.fillStyle = 'rgba(120,70,40,.28)'; x.beginPath(); x.ellipse(px + 10 + hsh(ty, tx) * 26, py + 14 + hsh(tx, ty + 5) * 20, 5, 3.5, 0, 0, TAU); x.fill(); }
          if (top && ty > 0 && water(tx, ty - 1)) { x.fillStyle = '#E3C08A'; x.fillRect(px, py, T, 9); }   // 강바닥 모래
          else if (top) { x.fillStyle = '#7ACC5A'; x.fillRect(px, py, T, 13); x.fillStyle = '#5DB83F'; x.fillRect(px, py + 10, T, 3); }
        }
        x.fillStyle = OL;
        if (top) x.fillRect(px, py - 2, T, 4);
        if (at(tx, ty + 1) !== 1 && ty < Coop.ROWS - 1) x.fillRect(px, py + T - 2, T, 4);
        if (at(tx - 1, ty) !== 1) x.fillRect(px - 2, py, 4, T);
        if (at(tx + 1, ty) !== 1) x.fillRect(px + T - 2, py, 4, T);
      } else if (water(tx, ty)) {
        // 강물: 윗칸이 비어 있으면 수면을 그 칸 중간까지 올려서 뗏목이 물에 뜬 것처럼 보이게 한다
        const y0 = volc ? py + 20 : at(tx, ty - 1) === 0 ? py - T + 16 : py;
        x.fillStyle = volc ? '#FF8A2B' : snow ? '#57B4EA' : '#5CC6F4'; x.fillRect(px, y0, T, py + T - y0);
        x.fillStyle = volc ? '#F2611F' : snow ? '#3590D2' : '#3FA9E0'; x.fillRect(px, py + (volc ? 36 : 22), T, T - (volc ? 36 : 22));
        x.fillStyle = volc ? '#FFE36B' : snow ? '#E6F6FF' : '#C8EEFF'; x.fillRect(px, y0, T, 5);
        if (volc) { x.fillStyle = 'rgba(255,236,150,.8)'; x.fillRect(px + 6 + hsh(tx, 3) * 18, y0 + 10, 14, 3); x.fillRect(px + 2 + hsh(tx, 4) * 24, y0 + 19, 10, 3); continue; }
        if (snow && hsh(tx, 11) < 0.6) {       // 떠다니는 얼음 조각
          const ix = px + 6 + hsh(tx, 12) * 22, iy = py + 26 + hsh(tx, 14) * 8;
          x.fillStyle = '#F4FBFF'; x.strokeStyle = OL; x.lineWidth = 2.5;
          x.beginPath(); x.moveTo(ix, iy + 8); x.lineTo(ix + 4, iy); x.lineTo(ix + 14, iy - 2); x.lineTo(ix + 18, iy + 8); x.closePath(); x.fill(); x.stroke();
        }
        x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(px + 6 + hsh(tx, 3) * 18, y0 + 14, 16, 4); x.fillRect(px + 2 + hsh(tx, 4) * 24, y0 + 34, 12, 4);
      } else if (v === 2) {
        if (desert) {                         // 선인장: 아래쪽 절반에 닿으면 아이쿠
          x.lineWidth = 3; x.strokeStyle = OL; x.fillStyle = '#5FAE5A';
          x.beginPath(); x.moveTo(px + 15, py + 28); x.lineTo(px + 8, py + 28); x.arcTo(px + 4, py + 28, px + 4, py + 22, 4); x.lineTo(px + 4, py + 14); x.arc(px + 8, py + 14, 4, Math.PI, 0); x.lineTo(px + 12, py + 22); x.lineTo(px + 15, py + 22); x.closePath(); x.fill(); x.stroke();
          x.beginPath(); x.moveTo(px + 33, py + 24); x.lineTo(px + 39, py + 24); x.lineTo(px + 39, py + 10); x.arc(px + 42, py + 10, 3.5, Math.PI, 0); x.lineTo(px + 45.5, py + 26); x.arcTo(px + 45.5, py + 30, px + 41, py + 30, 4); x.lineTo(px + 33, py + 30); x.closePath(); x.fill(); x.stroke();
          rr(x, px + 15, py + 4, 18, T - 4, 9); x.fill(); x.stroke();
          x.strokeStyle = '#3F8A43'; x.lineWidth = 2; x.beginPath(); x.moveTo(px + 21, py + 10); x.lineTo(px + 21, py + T - 3); x.moveTo(px + 27, py + 10); x.lineTo(px + 27, py + T - 3); x.stroke();
          x.fillStyle = '#FFF4D6'; for (let k = 0; k < 6; k++) x.fillRect(px + 16 + (k % 2) * 15, py + 12 + k * 6, 2, 2);
          x.fillStyle = '#FF7FA8'; x.strokeStyle = OL; x.lineWidth = 2; x.beginPath(); x.arc(px + 24, py + 4, 4.5, 0, TAU); x.fill(); x.stroke();
          continue;
        }
        if (city) { for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#3b2a4a' : '#FFD93B'; x.fillRect(px + i * 12, py + T - 7, 12, 7); } }
        for (let i = 0; i < 3; i++) {
          x.beginPath(); x.moveTo(px + i * 16, py + T - (city ? 6 : 0)); x.lineTo(px + i * 16 + 8, py + 18); x.lineTo(px + i * 16 + 16, py + T - (city ? 6 : 0)); x.closePath();
          x.fillStyle = city ? '#E9ECF2' : snow ? '#C4E8FF' : volc ? '#B5533A' : '#58B04A'; x.fill(); x.lineWidth = 3; x.strokeStyle = OL; x.stroke();
          if (snow) { x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(px + i * 16 + 6.5, py + 30); x.lineTo(px + i * 16 + 5, py + 39); x.stroke(); }
          else if (!city && !volc) { x.beginPath(); x.moveTo(px + i * 16 + 4.5, py + 27); x.lineTo(px + i * 16 + 8, py + 19.5); x.lineTo(px + i * 16 + 11.5, py + 27); x.closePath(); x.fillStyle = '#FF7B8A'; x.fill(); }
        }
      } else if (v === 3) {
        // 고드름: 천장에 매달려 있고, 머리가 닿으면 아이쿠
        for (let i = 0; i < 3; i++) {
          const len = 30 + hsh(tx * 3 + i, ty) * 8, cx0 = px + i * 16;
          x.beginPath(); x.moveTo(cx0 + 1, py - 1); x.lineTo(cx0 + 8, py + len); x.lineTo(cx0 + 15, py - 1); x.closePath();
          x.fillStyle = '#D6F0FF'; x.fill(); x.lineWidth = 3; x.strokeStyle = OL; x.stroke();
          x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx0 + 5.5, py + 4); x.lineTo(cx0 + 7, py + len * 0.55); x.stroke();
        }
      }
    }
    if (sea && L.no === 4) {   // 9-5: 문 뒤 등대 (빨강 · 하양 줄무늬, 꼭대기 불빛)
      const dr = L.ents.find(e => e.k === 'door'), bx = dr.x + dr.w + 120, by = dr.y + dr.h, h = 210;
      x.lineWidth = 4; x.strokeStyle = OL; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(bx - 40, by); x.lineTo(bx - 26, by - h); x.lineTo(bx + 26, by - h); x.lineTo(bx + 40, by); x.closePath(); x.fillStyle = '#FFFFFF'; x.fill();
      x.save(); x.clip(); x.fillStyle = '#FF6B5E'; for (let k = 0; k < 3; k++) x.fillRect(bx - 50, by - 40 - k * 64, 100, 30); x.restore(); x.stroke();
      x.fillStyle = '#5B4A6A'; x.fillRect(bx - 34, by - h - 8, 68, 10); x.strokeRect(bx - 34, by - h - 8, 68, 10);
      x.fillStyle = '#FFE47A'; x.fillRect(bx - 20, by - h - 46, 40, 38); x.strokeRect(bx - 20, by - h - 46, 40, 38);
      x.fillStyle = '#FF6B5E'; x.beginPath(); x.moveTo(bx - 28, by - h - 46); x.lineTo(bx, by - h - 76); x.lineTo(bx + 28, by - h - 46); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#5B4A6A'; x.beginPath(); x.arc(bx, by - 26, 12, Math.PI, 0); x.lineTo(bx + 12, by); x.lineTo(bx - 12, by); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#8FD0E8'; x.fillRect(bx - 8, by - 120, 16, 20); x.strokeRect(bx - 8, by - 120, 16, 20);
    }
    if (desert) for (const e of L.ents) if (e.k === 'rock') {   // 굴러오는 바위가 나오는 굴
      const gx = e.x1, gy = e.y0 + e.h; x.fillStyle = '#3B2A2A'; x.strokeStyle = OL; x.lineWidth = 4;
      x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx, gy - e.h + 18); x.quadraticCurveTo(gx + 6, gy - e.h - 8, gx + 34, gy - e.h - 4); x.lineTo(gx + 34, gy); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#8A5A3A'; for (let k = 0; k < 3; k++) { rr(x, gx - 6, gy - e.h + 2 + k * 22, 12, 16, 4); x.fill(); x.stroke(); }
    }
    // 꾸밈 (맨 위 바닥에만, 밟는 데는 상관없는 작은 그림)
    for (let ty = 1; ty < Coop.ROWS; ty++) for (let tx = 0; tx < L.w; tx++) {
      if (ty > GR || L.tiles[ty][tx] !== 1 || L.tiles[ty - 1][tx] !== 0 || busy.has(tx + ':' + ty)) continue;
      const r = hsh(tx, ty * 31 + 5), px = tx * T + 8 + hsh(tx, 77) * 30, py = ty * T - 2;
      x.lineWidth = 2.5; x.strokeStyle = OL; x.lineCap = 'round';
      if (city) {
        if (r < 0.1) {          // 안테나
          x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 30); x.moveTo(px - 8, py - 22); x.lineTo(px + 8, py - 22); x.moveTo(px - 5, py - 14); x.lineTo(px + 5, py - 14); x.stroke();
          x.fillStyle = '#FF6B6B'; x.beginPath(); x.arc(px, py - 32, 3.5, 0, TAU); x.fill(); x.stroke();
        } else if (r < 0.2) {   // 옥상 화분
          x.fillStyle = '#6DBE45'; x.beginPath(); x.arc(px - 4, py - 13, 6, 0, TAU); x.arc(px + 4, py - 14, 7, 0, TAU); x.fill(); x.stroke();
          x.fillStyle = '#E58C5A'; x.fillRect(px - 7, py - 9, 14, 9); x.strokeRect(px - 7, py - 9, 14, 9);
        }
      } else if (snow) {
        if (ty >= 2 && L.tiles[ty - 2][tx] !== 0) continue;   // 고드름 굴 안은 비워 둔다
        if (r < 0.07) {         // 꼬마 눈사람
          x.fillStyle = '#fff'; x.beginPath(); x.arc(px, py - 9, 10, 0, TAU); x.fill(); x.stroke(); x.beginPath(); x.arc(px, py - 24, 7, 0, TAU); x.fill(); x.stroke();
          x.fillStyle = OL; x.beginPath(); x.arc(px - 2.5, py - 25.5, 1.4, 0, TAU); x.arc(px + 2.5, py - 25.5, 1.4, 0, TAU); x.fill();
          x.fillStyle = '#FF9B3D'; x.beginPath(); x.moveTo(px, py - 23.5); x.lineTo(px + 7, py - 22); x.lineTo(px, py - 20.5); x.closePath(); x.fill();
          x.fillStyle = '#FF6B6B'; x.fillRect(px - 7, py - 19, 14, 3.5);
        } else if (r < 0.2) {   // 눈 덮인 꼬마 전나무
          x.fillStyle = '#B58A62'; x.fillRect(px - 2.5, py - 7, 5, 7);
          for (let j = 0; j < 2; j++) { const ty2 = py - 6 - j * 11, w = 12 - j * 3; x.fillStyle = '#5FB58A'; x.beginPath(); x.moveTo(px - w, ty2); x.lineTo(px, ty2 - 15); x.lineTo(px + w, ty2); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(px - w * 0.45, ty2 - 8); x.lineTo(px, ty2 - 15); x.lineTo(px + w * 0.45, ty2 - 8); x.closePath(); x.fill(); }
        } else if (r < 0.4) {   // 눈 더미
          x.fillStyle = '#fff'; x.beginPath(); x.arc(px - 5, py, 7, Math.PI, 0); x.arc(px + 6, py, 9, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
        } else if (r < 0.47) {  // 얼음 수정
          x.fillStyle = '#BFE9FF'; x.beginPath(); x.moveTo(px - 6, py); x.lineTo(px - 3, py - 15); x.lineTo(px + 1, py - 5); x.lineTo(px + 5, py - 19); x.lineTo(px + 8, py); x.closePath(); x.fill(); x.stroke();
        }
      } else if (volc) {
        if (ty >= 2 && L.tiles[ty - 2][tx] !== 0) continue;   // 굴뚝 밑은 비워 둔다
        if (r < 0.1) {          // 타 버린 나무
          x.strokeStyle = OL; x.lineWidth = 8; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 26); x.moveTo(px, py - 13); x.lineTo(px - 9, py - 23); x.moveTo(px, py - 18); x.lineTo(px + 8, py - 29); x.stroke();
          x.strokeStyle = '#6A5560'; x.lineWidth = 4; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 26); x.moveTo(px, py - 13); x.lineTo(px - 9, py - 23); x.moveTo(px, py - 18); x.lineTo(px + 8, py - 29); x.stroke();
          x.strokeStyle = OL; x.lineWidth = 2.5;
        } else if (r < 0.27) {  // 돌무더기
          x.fillStyle = '#A9939E'; x.beginPath(); x.arc(px - 5, py, 7, Math.PI, 0); x.arc(px + 6, py, 9, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
        } else if (r < 0.35) {  // 불빛 수정
          x.fillStyle = '#FFB347'; x.beginPath(); x.moveTo(px - 6, py); x.lineTo(px - 3, py - 15); x.lineTo(px + 1, py - 5); x.lineTo(px + 5, py - 19); x.lineTo(px + 8, py); x.closePath(); x.fill(); x.stroke();
        }
      } else if (sky) {
        if (r < 0.1) {          // 별꽃
          x.strokeStyle = '#7FCB8C'; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 12); x.stroke(); x.strokeStyle = OL;
          x.save(); x.translate(px, py - 16); x.fillStyle = '#FFE066'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 3 : 7; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); x.stroke(); x.restore();
        } else if (r < 0.24) {  // 작은 구름 뭉치
          x.fillStyle = '#fff'; x.beginPath(); x.arc(px - 7, py - 2, 7, Math.PI, 0); x.arc(px + 3, py - 5, 9, Math.PI, 0); x.arc(px + 12, py - 2, 6, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
        } else if (r < 0.3) {   // 꼬마 무지개
          for (const [k, col] of [[0, '#FF8FA8'], [1, '#FFD166'], [2, '#7FD18B'], [3, '#7DB8FF']]) { x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); x.arc(px, py, 16 - k * 3, Math.PI, 0); x.stroke(); }
          x.strokeStyle = OL; x.lineWidth = 2.5;
        }
      } else if (space) {
        if (r < 0.08) {         // 꼬마 위성 안테나
          x.fillStyle = '#9C95C8'; x.fillRect(px - 3, py - 13, 6, 13); x.strokeRect(px - 3, py - 13, 6, 13);
          x.save(); x.translate(px, py - 15); x.rotate(-0.55);
          x.fillStyle = '#F1EFFA'; x.beginPath(); x.arc(0, 0, 12, 0, Math.PI); x.closePath(); x.fill(); x.stroke();
          x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -10); x.stroke();
          x.fillStyle = '#FF6B6B'; x.beginPath(); x.arc(0, -12, 3, 0, TAU); x.fill(); x.stroke(); x.restore();
        } else if (r < 0.2) {   // 빛나는 수정
          x.fillStyle = '#7FE6FF'; x.beginPath(); x.moveTo(px - 7, py); x.lineTo(px - 4, py - 13); x.lineTo(px, py - 4); x.lineTo(px + 4, py - 18); x.lineTo(px + 8, py); x.closePath(); x.fill(); x.stroke();
          x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(px + 2.5, py - 13, 2, 7);
        } else if (r < 0.3) {   // 우주 새싹
          x.strokeStyle = '#8BE04E'; x.lineWidth = 3; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px - 6, py - 8, px, py - 15); x.stroke();
          x.strokeStyle = OL; x.lineWidth = 2.5; x.fillStyle = '#C9F27A'; x.beginPath(); x.arc(px, py - 17, 4.5, 0, TAU); x.fill(); x.stroke();
        } else if (r < 0.42) {  // 작은 돌
          x.fillStyle = '#B4AEDB'; x.beginPath(); x.arc(px - 4, py, 6, Math.PI, 0); x.arc(px + 6, py, 4.5, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
        }
      } else if (desert) {
        if (ty >= 2 && L.tiles[ty - 2][tx] !== 0) continue;   // 받침대 · 돌문 밑은 비워 둔다
        if (r < 0.08) {         // 회전초
          x.strokeStyle = '#A9773F'; x.lineWidth = 2; x.beginPath(); for (let k = 0; k < 7; k++) { const a = k * 0.9; x.moveTo(px + Math.cos(a) * 11, py - 11 + Math.sin(a) * 11); x.quadraticCurveTo(px, py - 11, px + Math.cos(a + 2.2) * 10, py - 11 + Math.sin(a + 2.2) * 10); } x.stroke();
          x.strokeStyle = OL; x.lineWidth = 2.5; x.beginPath(); x.arc(px, py - 11, 11, 0, TAU); x.stroke();
        } else if (r < 0.16) {  // 사막 꽃
          x.strokeStyle = '#6FAE4E'; x.lineWidth = 3; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 13); x.stroke(); x.strokeStyle = OL; x.lineWidth = 2.5;
          x.fillStyle = '#7FC25A'; ell(x, px - 6, py - 5, 6, 3, -0.5); x.fill(); x.stroke();
          x.fillStyle = '#FF8FB0'; for (let k = 0; k < 5; k++) { const a = k * TAU / 5; ell(x, px + Math.cos(a) * 4.5, py - 17 + Math.sin(a) * 4.5, 3.5, 3.5); x.fill(); } x.fillStyle = '#FFE066'; ell(x, px, py - 17, 2.6, 2.6); x.fill();
        } else if (r < 0.3) {   // 조약돌
          x.fillStyle = '#C99A6A'; x.beginPath(); x.arc(px - 4, py, 6, Math.PI, 0); x.arc(px + 6, py, 4.5, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
        } else if (r < 0.36) {  // 옛 항아리
          x.fillStyle = '#D97E4A'; x.beginPath(); x.moveTo(px - 5, py - 22); x.lineTo(px + 5, py - 22); x.quadraticCurveTo(px + 14, py - 12, px + 7, py); x.lineTo(px - 7, py); x.quadraticCurveTo(px - 14, py - 12, px - 5, py - 22); x.closePath(); x.fill(); x.stroke();
          x.fillStyle = '#F2C46B'; x.fillRect(px - 9, py - 13, 18, 3);
        }
      } else if (sea) {
        if (ty >= 2 && L.tiles[ty - 2][tx] !== 0) continue;   // 받침대 밑은 비워 둔다
        if (L.ents.some(e => e.k === 'pool' && tx * T >= e.x && tx * T < e.x + e.w)) { if (r < 0.3) { x.fillStyle = '#FFB7A8'; x.beginPath(); x.arc(px, py, 6, Math.PI, 0); x.closePath(); x.fill(); x.stroke(); } continue; }   // 물속 바닥은 조개만
        if (r < 0.08) {         // 모래성
          x.fillStyle = '#F2CF8E'; x.fillRect(px - 13, py - 14, 26, 14); x.strokeRect(px - 13, py - 14, 26, 14);
          x.fillRect(px - 5, py - 26, 10, 12); x.strokeRect(px - 5, py - 26, 10, 12);
          x.fillStyle = OL; x.fillRect(px - 2, py - 8, 4, 8);
          x.strokeStyle = OL; x.beginPath(); x.moveTo(px, py - 26); x.lineTo(px, py - 36); x.stroke(); x.fillStyle = '#FF6B6B'; x.beginPath(); x.moveTo(px, py - 36); x.lineTo(px + 9, py - 33); x.lineTo(px, py - 30); x.closePath(); x.fill();
        } else if (r < 0.17) {  // 부채 조개
          x.fillStyle = ['#FFB7A8', '#FFE1B0', '#F7C6E8'][Math.floor(hsh(tx, 61) * 3)]; x.beginPath(); x.moveTo(px, py); x.arc(px, py, 10, Math.PI * 1.05, Math.PI * 1.95); x.closePath(); x.fill(); x.stroke();
          x.lineWidth = 1.5; x.beginPath(); for (let k = 1; k < 5; k++) { const a = Math.PI * (1.05 + k * 0.18); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 9, py + Math.sin(a) * 9); } x.stroke(); x.lineWidth = 2.5;
        } else if (r < 0.26) {  // 불가사리
          x.save(); x.translate(px, py - 6); x.rotate(hsh(tx, 67) * 1.2); x.fillStyle = '#FF9A5C'; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 3.5 : 9; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); x.stroke();
          x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(-1, -1, 2, 2); x.restore();
        } else if (r < 0.36) {  // 바닷풀
          x.strokeStyle = '#7FB85A'; x.lineWidth = 3; x.beginPath(); x.moveTo(px - 5, py); x.quadraticCurveTo(px - 9, py - 8, px - 7, py - 14); x.moveTo(px, py); x.lineTo(px + 1, py - 17); x.moveTo(px + 5, py); x.quadraticCurveTo(px + 10, py - 7, px + 9, py - 12); x.stroke(); x.strokeStyle = OL; x.lineWidth = 2.5;
        }
      } else if (haunt) {
        if (ty >= 2 && L.tiles[ty - 2][tx] !== 0) continue;   // 받침대 · 낮은 복도 밑은 비워 둔다
        if (r < 0.09) {         // 촛대
          x.fillStyle = '#C9A24A'; x.fillRect(px - 8, py - 4, 16, 4); x.strokeRect(px - 8, py - 4, 16, 4); x.fillRect(px - 2, py - 10, 4, 6);
          x.fillStyle = '#F6EEDC'; x.fillRect(px - 4, py - 26, 8, 16); x.strokeRect(px - 4, py - 26, 8, 16);
          x.fillStyle = '#FFB347'; x.beginPath(); x.moveTo(px, py - 38); x.quadraticCurveTo(px + 5, py - 30, px, py - 27); x.quadraticCurveTo(px - 5, py - 30, px, py - 38); x.fill();
        } else if (r < 0.17) {  // 호박 등불
          x.fillStyle = '#FF9A3C'; x.beginPath(); x.ellipse(px, py - 10, 13, 10, 0, 0, TAU); x.fill(); x.stroke();
          x.strokeStyle = 'rgba(160,70,20,.6)'; x.beginPath(); x.moveTo(px - 5, py - 19); x.quadraticCurveTo(px - 8, py - 10, px - 5, py - 1); x.moveTo(px + 5, py - 19); x.quadraticCurveTo(px + 8, py - 10, px + 5, py - 1); x.stroke(); x.strokeStyle = OL;
          x.fillStyle = '#6DBE45'; x.fillRect(px - 2, py - 25, 4, 6);
          x.fillStyle = '#FFE36B'; x.beginPath(); x.moveTo(px - 8, py - 11); x.lineTo(px - 3, py - 15); x.lineTo(px - 3, py - 10); x.closePath(); x.moveTo(px + 8, py - 11); x.lineTo(px + 3, py - 15); x.lineTo(px + 3, py - 10); x.closePath(); x.fill();
          x.beginPath(); x.moveTo(px - 6, py - 7); x.lineTo(px + 6, py - 7); x.lineTo(px, py - 3); x.closePath(); x.fill();
        } else if (r < 0.25) {  // 작은 비석
          x.fillStyle = '#8F88A8'; x.beginPath(); x.moveTo(px - 9, py); x.lineTo(px - 9, py - 16); x.arc(px, py - 16, 9, Math.PI, 0); x.lineTo(px + 9, py); x.closePath(); x.fill(); x.stroke();
          x.fillStyle = 'rgba(59,42,74,.4)'; x.fillRect(px - 4, py - 18, 8, 2.5); x.fillRect(px - 4, py - 13, 8, 2.5);
        } else if (r < 0.34) {  // 빛나는 버섯
          for (const [dx, k] of [[-5, 1], [5, 0.75]]) { x.fillStyle = '#E9E2FF'; x.fillRect(px + dx - 1.5, py - 9 * k, 3, 9 * k); x.fillStyle = '#9BE7FF'; x.beginPath(); x.arc(px + dx, py - 9 * k, 6 * k, Math.PI, 0); x.closePath(); x.fill(); x.stroke(); }
        }
      } else if (candy) {
        if (ty >= 2 && L.tiles[ty - 2][tx] !== 0) continue;   // 받침대 밑은 비워 둔다
        if (r < 0.09) {         // 막대사탕
          x.fillStyle = '#fff'; x.fillRect(px - 2, py - 24, 4, 24); x.strokeRect(px - 2, py - 24, 4, 24);
          x.fillStyle = ['#FF7FA8', '#7FD1FF', '#FFB347'][Math.floor(hsh(tx, 61) * 3)]; x.beginPath(); x.arc(px, py - 30, 10, 0, TAU); x.fill(); x.stroke();
          x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); for (let a = 0; a < 9; a += 0.3) x.lineTo(px + Math.cos(a) * a * 0.95, py - 30 + Math.sin(a) * a * 0.95); x.stroke(); x.strokeStyle = OL;
        } else if (r < 0.17) {  // 지팡이 사탕
          x.lineWidth = 8; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 22); x.arc(px + 6, py - 22, 6, Math.PI, 0); x.stroke();
          x.strokeStyle = '#fff'; x.lineWidth = 4.5; x.beginPath(); x.moveTo(px, py - 1); x.lineTo(px, py - 22); x.arc(px + 6, py - 22, 6, Math.PI, 0); x.stroke();
          x.strokeStyle = '#FF5D73'; x.lineWidth = 4.5; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(px, py - 4 - k * 7); x.lineTo(px, py - 7 - k * 7); x.stroke(); }
          x.strokeStyle = OL; x.lineWidth = 2.5;
        } else if (r < 0.3) {   // 동그란 젤리 사탕
          x.fillStyle = ['#7FE07A', '#FF8FA8', '#FFD25E', '#B48CFF'][Math.floor(hsh(tx, 63) * 4)]; x.beginPath(); x.arc(px, py, 9, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
          x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(px - 4, py - 6, 2, 2); x.fillRect(px + 2, py - 4, 2, 2); x.fillRect(px - 1, py - 8, 2, 2);
        } else if (r < 0.38) {  // 흩뿌린 스프링클
          for (let k = 0; k < 4; k++) { x.fillStyle = ['#FF7FA8', '#7FD1FF', '#FFE066', '#9BE36B'][k]; x.fillRect(px - 10 + k * 6, py - 3 - (k % 2) * 2, 4, 2.5); }
        }
      } else if (r < 0.2) {     // 꽃
        x.strokeStyle = '#4FA13A'; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - 12); x.stroke(); x.strokeStyle = OL;
        x.fillStyle = ['#FF8FB3', '#FFE066', '#fff', '#C9A7FF'][Math.floor(hsh(tx, 9) * 4)]; x.beginPath(); x.arc(px, py - 14, 5, 0, TAU); x.fill(); x.stroke();
        x.fillStyle = '#FFB84D'; x.beginPath(); x.arc(px, py - 14, 1.8, 0, TAU); x.fill();
      } else if (r < 0.42) {    // 풀
        x.strokeStyle = '#4FA13A'; x.lineWidth = 3; x.beginPath(); x.moveTo(px - 5, py); x.lineTo(px - 8, py - 9); x.moveTo(px, py); x.lineTo(px, py - 12); x.moveTo(px + 5, py); x.lineTo(px + 9, py - 8); x.stroke();
      } else if (r < 0.5) {     // 버섯
        x.fillStyle = '#FFF3E0'; x.fillRect(px - 3, py - 8, 6, 8); x.strokeRect(px - 3, py - 8, 6, 8);
        x.fillStyle = '#FF6B6B'; x.beginPath(); x.arc(px, py - 8, 9, Math.PI, 0); x.closePath(); x.fill(); x.stroke();
        x.fillStyle = '#fff'; x.beginPath(); x.arc(px - 3, py - 12, 1.8, 0, TAU); x.arc(px + 4, py - 11, 1.5, 0, TAU); x.fill();
      }
    }
    return c;
  }
  // 테마별 먼 배경
  function bgForest(g, cam) {
    sky(g, '#8ED8FF', '#E8F9FF'); clouds(g, cam * 0.15 + CV.t * 0.2, 50);
    hills(g, cam * 0.3, 470, '#C9F0B8', 46, 260);
    const off = cam * 0.42, gap = 168, i0 = Math.floor(off / gap);
    for (let k = -1; k < W / gap + 2; k++) {
      const i = i0 + k, x = i * gap - off + hsh(i, 7) * 70, h = 150 + hsh(i, 9) * 110, by = 600;
      g.fillStyle = '#B58A62'; g.fillRect(x - 8, by - h * 0.5, 16, h * 0.5);
      if (hsh(i, 13) < 0.5) {   // 둥근 나무
        g.fillStyle = '#8FD67C'; ell(g, x, by - h * 0.72, 54, 60); g.fill(); ell(g, x - 34, by - h * 0.55, 34, 34); g.fill(); ell(g, x + 36, by - h * 0.56, 36, 34); g.fill();
        g.fillStyle = '#A6E492'; ell(g, x - 12, by - h * 0.82, 26, 24); g.fill();
      } else {                  // 뾰족한 나무
        g.fillStyle = '#7FCB8C';
        for (let j = 0; j < 3; j++) { const ty = by - h * 0.42 - j * h * 0.22, w = 58 - j * 12; g.beginPath(); g.moveTo(x - w, ty); g.lineTo(x, ty - h * 0.34); g.lineTo(x + w, ty); g.closePath(); g.fill(); }
      }
    }
    hills(g, cam * 0.55, 530, '#A9E28F', 30, 170);
  }
  function skyline(g, off, col, win, slot, hMin, hVar, seed) {
    const i0 = Math.floor(off / slot);
    for (let k = -1; k < W / slot + 2; k++) {
      const i = i0 + k, x = Math.round(i * slot - off), w = Math.round(slot * (0.62 + hsh(i, seed) * 0.34)), h = Math.round(hMin + hsh(i, seed + 1) * hVar), r = hsh(i, seed + 2);
      g.fillStyle = col; g.fillRect(x, H - h, w, h);
      if (r < 0.35) g.fillRect(x + w * 0.25, H - h - 20, w * 0.45, 20); else if (r > 0.7) g.fillRect(x + w / 2 - 3, H - h - 46, 6, 46);
      if (!win) continue;
      g.fillStyle = win;
      for (let wy = H - h + 18, a = 0; wy < H - 24; wy += 32, a++) for (let wx = 12, b = 0; wx < w - 20; wx += 24, b++) if (hsh(i * 131 + b, a * 17 + seed) < 0.42) g.fillRect(x + wx, wy, 11, 15);
    }
  }
  function bgCity(g, cam) {
    sky(g, '#7E8FE6', '#FFD3B4');
    g.fillStyle = 'rgba(255,244,214,.9)'; ell(g, 1010 - cam * 0.03, 170, 62, 62); g.fill();
    clouds(g, cam * 0.12 + CV.t * 0.15, 60, 0.45);
    skyline(g, cam * 0.2, '#B5ADE8', null, 150, 250, 210, 21);
    skyline(g, cam * 0.45, '#8E8AD2', 'rgba(255,233,160,.85)', 128, 130, 200, 41);
  }
  function peaks(g, off, slot, baseY, hMin, hVar, col, cap, seed) {
    const i0 = Math.floor(off / slot);
    for (let k = -2; k < W / slot + 2; k++) {
      const i = i0 + k, x = i * slot - off + hsh(i, seed) * slot * 0.4, h = hMin + hsh(i, seed + 1) * hVar, w = h * (0.75 + hsh(i, seed + 2) * 0.3);
      g.fillStyle = col; g.beginPath(); g.moveTo(x - w, baseY); g.lineTo(x, baseY - h); g.lineTo(x + w, baseY); g.closePath(); g.fill();
      const t = 0.3, sx = w * t, sy = baseY - h + h * t;   // 꼭대기 눈
      g.fillStyle = cap; g.beginPath(); g.moveTo(x, baseY - h); g.lineTo(x + sx, sy); g.lineTo(x + sx * 0.45, sy - 12); g.lineTo(x, sy + 6); g.lineTo(x - sx * 0.5, sy - 10); g.lineTo(x - sx, sy); g.closePath(); g.fill();
    }
  }
  function flakes(g, cam, n, depth, size, alpha, seed) {
    g.fillStyle = 'rgba(255,255,255,' + alpha + ')';
    for (let i = 0; i < n; i++) {
      const sp = 0.6 + hsh(i, seed) * 0.9, y = (hsh(i, seed + 1) * H + CV.t * sp * depth * 1.6) % (H + 20) - 10;
      const x = ((hsh(i, seed + 2) * (W + 80) - cam * depth * 0.5 + Math.sin(CV.t * 0.02 + i) * 14) % (W + 80) + W + 80) % (W + 80) - 40;
      g.beginPath(); g.arc(x, y, size * (0.6 + hsh(i, seed + 3) * 0.8), 0, TAU); g.fill();
    }
  }
  function bgSnow(g, cam) {
    sky(g, '#8FBDF2', '#EAF6FF');
    g.fillStyle = 'rgba(255,252,235,.95)'; ell(g, 250 - cam * 0.03, 150, 54, 54); g.fill();
    clouds(g, cam * 0.12 + CV.t * 0.12, 70, 0.7);
    peaks(g, cam * 0.14, 330, 620, 300, 150, '#B9D3F2', '#FFFFFF', 61);
    peaks(g, cam * 0.28, 250, 640, 170, 110, '#9DBFE8', '#F3FAFF', 71);
    flakes(g, cam, 40, 0.5, 2.6, 0.75, 81);
    const off = cam * 0.45, gap = 150, i0 = Math.floor(off / gap);   // 눈 덮인 전나무
    for (let k = -1; k < W / gap + 2; k++) {
      const i = i0 + k, x = i * gap - off + hsh(i, 7) * 70, h = 120 + hsh(i, 9) * 90, by = 610;
      g.fillStyle = '#A98A72'; g.fillRect(x - 6, by - h * 0.3, 12, h * 0.3);
      for (let j = 0; j < 3; j++) {
        const ty = by - h * 0.26 - j * h * 0.22, w = 50 - j * 11;
        g.fillStyle = '#7FBFA6'; g.beginPath(); g.moveTo(x - w, ty); g.lineTo(x, ty - h * 0.34); g.lineTo(x + w, ty); g.closePath(); g.fill();
        g.fillStyle = '#F6FBFF'; g.beginPath(); g.moveTo(x - w * 0.5, ty - h * 0.17); g.lineTo(x, ty - h * 0.34); g.lineTo(x + w * 0.5, ty - h * 0.17); g.lineTo(x + w * 0.2, ty - h * 0.2); g.lineTo(x, ty - h * 0.14); g.lineTo(x - w * 0.22, ty - h * 0.2); g.closePath(); g.fill();
      }
    }
    hills(g, cam * 0.55, 540, '#D9E9F9', 26, 190);   // 눈밭은 살짝 푸르게: 낭떠러지가 땅처럼 보이지 않게
  }
  function embers(g, cam, n, depth, size, alpha, seed) {
    for (let i = 0; i < n; i++) {
      const sp = 0.5 + hsh(i, seed) * 0.9, y = H + 10 - ((hsh(i, seed + 1) * H + CV.t * sp * depth * 1.3) % (H + 20));
      const x = ((hsh(i, seed + 2) * (W + 80) - cam * depth * 0.5 + Math.sin(CV.t * 0.03 + i) * 18) % (W + 80) + W + 80) % (W + 80) - 40;
      g.fillStyle = 'rgba(255,' + Math.round(150 + hsh(i, seed + 4) * 90) + ',70,' + (alpha * (0.35 + 0.65 * y / H)).toFixed(2) + ')';
      g.beginPath(); g.arc(x, y, size * (0.6 + hsh(i, seed + 3) * 0.8), 0, TAU); g.fill();
    }
  }
  function bgVolcano(g, cam) {
    sky(g, '#5B4A8A', '#FFB07A');
    g.fillStyle = 'rgba(255,222,160,.6)'; ell(g, 1030 - cam * 0.03, 200, 66, 66); g.fill();   // 연기에 가린 해
    clouds(g, cam * 0.1 + CV.t * 0.1, 70, 0.28);
    // 멀리 보이는 큰 화산: 분화구 불빛, 흘러내리는 용암, 피어오르는 연기
    const vx = 700 - cam * 0.08, vy = 236;
    for (let j = 0; j < 6; j++) { const ph = (CV.t * 0.0016 + j / 6) % 1; g.fillStyle = 'rgba(116,92,140,' + (0.5 * (1 - ph)).toFixed(2) + ')'; ell(g, vx + Math.sin(ph * 5 + j) * 26 + ph * 70, vy - 16 - ph * 230, 34 + ph * 58, 28 + ph * 44); g.fill(); }
    g.fillStyle = '#7D5F8C'; g.beginPath(); g.moveTo(vx - 380, 660); g.lineTo(vx - 84, vy); g.lineTo(vx + 84, vy); g.lineTo(vx + 400, 660); g.closePath(); g.fill();
    g.fillStyle = '#F4A86A'; ell(g, vx, vy + 2, 84, 11); g.fill(); g.fillStyle = '#FFD79A'; ell(g, vx, vy + 3, 58, 6); g.fill();
    g.strokeStyle = '#E8946A'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(vx - 36, vy + 8); g.lineTo(vx - 58, vy + 86); g.lineTo(vx - 40, vy + 150); g.lineTo(vx - 82, vy + 250); g.moveTo(vx + 30, vy + 8); g.lineTo(vx + 46, vy + 70); g.lineTo(vx + 96, vy + 160); g.stroke();
    peaks(g, cam * 0.2, 300, 650, 170, 120, '#6B4F78', '#E8946A', 131);
    embers(g, cam, 30, 0.5, 2.4, 0.8, 141);
    hills(g, cam * 0.55, 548, '#55405F', 26, 190);
  }
  function bgSky(g, cam) {
    sky(g, '#6FC3FF', '#FFE6F4');
    g.fillStyle = 'rgba(255,250,220,.95)'; ell(g, 990 - cam * 0.03, 140, 58, 58); g.fill();
    for (const [k, col] of [[0, 'rgba(255,128,150,.2)'], [1, 'rgba(255,205,95,.2)'], [2, 'rgba(120,215,140,.2)'], [3, 'rgba(110,170,255,.2)']]) { g.strokeStyle = col; g.lineWidth = 13; g.beginPath(); g.arc(320 - cam * 0.05, 600, 330 - k * 13, Math.PI, 0); g.stroke(); }
    clouds(g, cam * 0.08 + CV.t * 0.1, 50, 0.9);
    // 멀리 떠 있는 하늘섬
    const off = cam * 0.22, slot = 420, i0 = Math.floor(off / slot);
    for (let k = -1; k < W / slot + 2; k++) {
      const i = i0 + k, x = i * slot - off + hsh(i, 3) * 160, y = 240 + hsh(i, 4) * 160, w = 80 + hsh(i, 5) * 70;
      g.fillStyle = '#CFC6F2'; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.2, y + w * 1.1, x + w, y); g.closePath(); g.fill();
      if (hsh(i, 6) < 0.6) { g.fillStyle = '#B9A58F'; g.fillRect(x + w * 0.25 - 3, y - 22, 6, 18); g.fillStyle = '#A8DD94'; ell(g, x + w * 0.25, y - 30, 18, 16); g.fill(); }
      g.fillStyle = '#FFFFFF'; ell(g, x - w * 0.45, y, w * 0.55, 15); g.fill(); ell(g, x + w * 0.35, y - 2, w * 0.65, 17); g.fill();
    }
    clouds(g, cam * 0.3 + CV.t * 0.2, 330, 0.7);
    // 발밑 아래 멀리 깔린 구름 바다
    const o2 = cam * 0.5; g.fillStyle = 'rgba(255,255,255,.8)';
    for (let x = -60 - (o2 % 110); x < W + 120; x += 110) { ell(g, x, 742 + Math.sin((x + o2) * 0.02) * 6, 78, 44); g.fill(); }
  }
  function bgSpace(g, cam) {
    sky(g, '#120C2E', '#3B2B72');
    g.fillStyle = 'rgba(255,120,200,.10)'; ell(g, 420 - cam * 0.03, 210, 320, 110, -0.3); g.fill();   // 성운
    g.fillStyle = 'rgba(110,190,255,.09)'; ell(g, 860 - cam * 0.03, 330, 280, 90, 0.4); g.fill();
    for (const [n, dep, sz, seed] of [[90, 0.04, 2, 201], [40, 0.1, 3, 211]]) for (let i = 0; i < n; i++) {   // 반짝이는 별
      const x = (((hsh(i, seed) * (W + 40) - cam * dep) % (W + 40)) + W + 40) % (W + 40) - 20, y = hsh(i, seed + 1) * 600;
      const tw = 0.55 + 0.45 * Math.sin(CV.t * (0.03 + hsh(i, seed + 2) * 0.05) + i);
      g.fillStyle = 'rgba(255,255,255,' + (tw * (0.45 + hsh(i, seed + 3) * 0.55)).toFixed(2) + ')'; g.fillRect(x, y, sz, sz);
    }
    // 고리 행성
    const px = 980 - cam * 0.05, py = 170;
    g.save(); g.translate(px, py); g.rotate(-0.35);
    g.strokeStyle = 'rgba(255,214,150,.6)'; g.lineWidth = 11; g.beginPath(); g.ellipse(0, 0, 132, 30, 0, Math.PI, TAU); g.stroke();
    g.fillStyle = '#F29E7A'; ell(g, 0, 0, 78, 78); g.fill();
    g.save(); ell(g, 0, 0, 78, 78); g.clip();
    g.fillStyle = 'rgba(255,240,210,.3)'; g.fillRect(-80, -34, 160, 16); g.fillStyle = 'rgba(160,70,90,.22)'; g.fillRect(-80, 14, 160, 14); g.fillRect(-80, 44, 160, 8);
    g.fillStyle = 'rgba(40,20,70,.25)'; ell(g, 30, 30, 80, 80); g.fill(); g.restore();
    g.strokeStyle = 'rgba(255,214,150,.9)'; g.lineWidth = 11; g.beginPath(); g.ellipse(0, 0, 132, 30, 0, 0, Math.PI); g.stroke();
    g.restore();
    // 작은 달
    const mx = 230 - cam * 0.04;
    g.fillStyle = '#DCD8F2'; ell(g, mx, 118, 34, 34); g.fill();
    g.fillStyle = 'rgba(120,110,170,.35)'; ell(g, mx - 10, 110, 8, 8); g.fill(); ell(g, mx + 12, 126, 5, 5); g.fill(); ell(g, mx + 6, 100, 4, 4); g.fill();
    // 별똥별
    const sh = (CV.t % 480) / 480;
    if (sh < 0.1) { const k = sh / 0.1, sx = 1180 - k * 560, sy = 50 + k * 200, gr = g.createLinearGradient(sx, sy, sx + 90, sy - 32); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.strokeStyle = gr; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 90, sy - 32); g.stroke(); }
    // 둥둥 떠다니는 소행성
    const off = cam * 0.25, slot = 380, i0 = Math.floor(off / slot);
    for (let k = -1; k < W / slot + 2; k++) {
      const i = i0 + k, x = i * slot - off + hsh(i, 3) * 160, y = 270 + hsh(i, 4) * 190 + Math.sin(CV.t * 0.01 + i) * 6, r = 14 + hsh(i, 5) * 22, rot = CV.t * 0.003 * (hsh(i, 7) - 0.5);
      g.fillStyle = '#6B5E9E'; g.beginPath(); for (let a = 0; a < 8; a++) { const q = r * (0.8 + hsh(i * 8 + a, 6) * 0.35), an = a * Math.PI / 4 + rot; g.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); } g.closePath(); g.fill();
      g.fillStyle = 'rgba(40,28,80,.35)'; ell(g, x + r * 0.2, y + r * 0.15, r * 0.28, r * 0.22); g.fill();
    }
    hills(g, cam * 0.45, 640, '#2B2160', 18, 260);   // 저 아래 먼 별의 땅 (구덩이 밑은 깜깜하게)
  }
  function bgCandy(g, cam) {
    sky(g, '#FFB3D6', '#FFF1CC');
    g.fillStyle = 'rgba(255,250,225,.95)'; ell(g, 1010 - cam * 0.03, 150, 56, 56); g.fill();
    // 솜사탕 구름 (분홍 · 하늘 · 보라)
    const co = cam * 0.1 + CV.t * 0.12, cs = 300, c0 = Math.floor(co / cs);
    for (let k = -1; k < W / cs + 2; k++) {
      const i = c0 + k, x = i * cs - co + hsh(i, 171) * 120, y = 70 + hsh(i, 172) * 150, col = ['rgba(255,214,236,.95)', 'rgba(214,238,255,.95)', 'rgba(232,214,255,.95)'][Math.floor(hsh(i, 173) * 3)];
      g.fillStyle = col; ell(g, x, y, 46, 26); g.fill(); ell(g, x + 36, y - 10, 38, 28); g.fill(); ell(g, x + 70, y + 2, 34, 22); g.fill();
      g.fillStyle = '#fff'; g.fillRect(x + 30, y + 18, 3, 40);   // 솜사탕 막대
    }
    // 멀리 초콜릿 산 (녹아내리는 아이싱 꼭대기)
    const off = cam * 0.16, slot = 330, i0 = Math.floor(off / slot);
    for (let k = -2; k < W / slot + 2; k++) {
      const i = i0 + k, x = i * slot - off + hsh(i, 181) * 120, h = 200 + hsh(i, 182) * 130, w = h * 0.85, by = 640;
      g.fillStyle = '#B9785A'; g.beginPath(); g.moveTo(x - w, by); g.quadraticCurveTo(x - w * 0.2, by - h * 1.15, x, by - h); g.quadraticCurveTo(x + w * 0.2, by - h * 1.15, x + w, by); g.closePath(); g.fill();
      g.fillStyle = '#FFF4FA'; g.beginPath(); g.moveTo(x - w * 0.34, by - h * 0.78);
      for (let j = 0; j <= 6; j++) { const xx = x - w * 0.34 + w * 0.68 * j / 6; g.lineTo(xx, by - h * 0.78 + (j % 2 ? 22 + hsh(i * 7 + j, 183) * 16 : 4)); }
      g.lineTo(x + w * 0.34, by - h * 0.78); g.quadraticCurveTo(x, by - h * 1.12, x - w * 0.34, by - h * 0.78); g.fill();
    }
    // 막대사탕 나무
    const o2 = cam * 0.4, gap = 190, j0 = Math.floor(o2 / gap);
    for (let k = -1; k < W / gap + 2; k++) {
      const i = j0 + k, x = i * gap - o2 + hsh(i, 191) * 80, h = 120 + hsh(i, 192) * 100, by = 610, r = 34 + hsh(i, 193) * 16;
      g.fillStyle = '#FFF6EE'; g.fillRect(x - 5, by - h, 10, h);
      const c = ['#FF8FB8', '#8ED8FF', '#FFC86B', '#B9A0FF'][Math.floor(hsh(i, 194) * 4)];
      g.fillStyle = c; ell(g, x, by - h - r * 0.8, r, r); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 6; g.beginPath(); for (let a = 0; a < 12; a += 0.25) g.lineTo(x + Math.cos(a + i) * a * r / 12, by - h - r * 0.8 + Math.sin(a + i) * a * r / 12); g.stroke();
    }
    // 가까운 젤리 언덕
    hills(g, cam * 0.55, 556, '#F7B6D2', 24, 180);
  }
  // 유령 저택 밤하늘: 보름달 · 박쥐 · 멀리 불 켜진 저택 · 앙상한 나무 · 깔린 안개
  function bgHaunt(g, cam) {
    sky(g, '#160C2E', '#4B2E6E');
    for (let i = 0; i < 60; i++) { const x = (((hsh(i, 301) * (W + 40) - cam * 0.03) % (W + 40)) + W + 40) % (W + 40) - 20, y = hsh(i, 302) * 380, tw = 0.5 + 0.5 * Math.sin(CV.t * 0.04 + i); g.fillStyle = 'rgba(255,240,255,' + (0.2 + tw * 0.5).toFixed(2) + ')'; g.fillRect(x, y, 2, 2); }
    const mx = 980 - cam * 0.03, my = 150;
    g.fillStyle = 'rgba(255,240,190,.16)'; ell(g, mx, my, 124, 124); g.fill();
    g.fillStyle = '#FFF2C4'; ell(g, mx, my, 78, 78); g.fill();
    g.fillStyle = 'rgba(214,190,140,.45)'; ell(g, mx - 24, my - 14, 14, 12); g.fill(); ell(g, mx + 20, my + 20, 10, 9); g.fill(); ell(g, mx + 26, my - 26, 7, 6); g.fill();
    for (let k = 0; k < 5; k++) {   // 박쥐
      const bx = W + 200 - (CV.t * (0.6 + k * 0.13) + k * 300) % (W + 400), by = 110 + k * 46 + Math.sin(CV.t * 0.05 + k) * 18, fl = Math.sin(CV.t * 0.35 + k * 2) * 7;
      g.fillStyle = '#20142F'; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx - 10, by - 8 - fl, bx - 20, by - 2 + fl * 0.4); g.quadraticCurveTo(bx - 10, by - 2, bx, by + 4);
      g.quadraticCurveTo(bx + 10, by - 2, bx + 20, by - 2 + fl * 0.4); g.quadraticCurveTo(bx + 10, by - 8 - fl, bx, by); g.fill();
    }
    const off = cam * 0.12, slot = 560, i0 = Math.floor(off / slot);
    for (let k = -1; k < W / slot + 2; k++) {   // 멀리 보이는 저택 (불 켜진 창문)
      const i = i0 + k, x = i * slot - off + hsh(i, 311) * 160, by = 600, w = 170 + hsh(i, 312) * 80, h = 190 + hsh(i, 313) * 90;
      g.fillStyle = '#2E1F49'; g.fillRect(x - w / 2, by - h, w, h);
      g.beginPath(); g.moveTo(x - w / 2 - 14, by - h); g.lineTo(x, by - h - 70); g.lineTo(x + w / 2 + 14, by - h); g.fill();
      for (const q of [-1, 1]) { const tx = x + q * w / 2, th = h + 60 + hsh(i, 314 + q) * 50; g.fillRect(tx - 22, by - th, 44, th); g.beginPath(); g.moveTo(tx - 30, by - th); g.lineTo(tx, by - th - 64); g.lineTo(tx + 30, by - th); g.fill(); }
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { const on = hsh(i * 9 + r * 3 + c, 315) < 0.5; g.fillStyle = on ? 'rgba(255,214,120,' + (0.55 + 0.3 * Math.sin(CV.t * 0.03 + r + c + i)).toFixed(2) + ')' : '#3D2C5C'; rr(g, x - w / 2 + 24 + c * (w - 48) / 2 - 10, by - h + 30 + r * 52, 20, 28, 9); g.fill(); g.fillStyle = '#2E1F49'; }
    }
    const o2 = cam * 0.35, gap = 260, j0 = Math.floor(o2 / gap);
    g.strokeStyle = '#24183A'; g.lineCap = 'round';
    for (let k = -1; k < W / gap + 2; k++) {   // 앙상한 나무
      const i = j0 + k, x = i * gap - o2 + hsh(i, 321) * 120, by = 620, h = 150 + hsh(i, 322) * 90;
      g.lineWidth = 12; g.beginPath(); g.moveTo(x, by); g.lineTo(x + 6, by - h); g.stroke();
      g.lineWidth = 6; g.beginPath(); g.moveTo(x + 4, by - h * 0.6); g.lineTo(x - 38, by - h * 0.85); g.lineTo(x - 52, by - h * 0.8); g.moveTo(x + 5, by - h * 0.75); g.lineTo(x + 44, by - h * 0.98); g.moveTo(x + 6, by - h); g.lineTo(x - 10, by - h - 30); g.stroke();
    }
    g.lineCap = 'butt';
    for (let k = 0; k < 3; k++) { const o = (cam * (0.4 + k * 0.1) + CV.t * (0.3 + k * 0.15)) % 400; g.fillStyle = 'rgba(190,170,230,' + (0.07 + k * 0.03).toFixed(2) + ')'; for (let x = -400 - o; x < W + 400; x += 400) { ell(g, x + 200, 560 + k * 30, 260, 34); g.fill(); } }
    hills(g, cam * 0.55, 560, '#2A1C42', 22, 200);
  }
  // 사막 한낮: 이글거리는 해 · 먼 피라미드 · 낙타 행렬 · 겹겹이 모래 언덕
  function bgDesert(g, cam) {
    sky(g, '#79C6F2', '#FFE6AE');
    const sx = 980 - cam * 0.03;
    g.fillStyle = 'rgba(255,226,140,.28)'; ell(g, sx, 120, 120, 120); g.fill(); g.fillStyle = 'rgba(255,236,160,.4)'; ell(g, sx, 120, 84, 84); g.fill(); g.fillStyle = '#FFE47A'; ell(g, sx, 120, 56, 56); g.fill();
    clouds(g, cam * 0.12 + CV.t * 0.15, 70, 0.55);
    const off = cam * 0.08, slot = 640, i0 = Math.floor(off / slot);
    for (let k = -1; k < W / slot + 2; k++) {   // 먼 피라미드
      const i = i0 + k, x = i * slot - off + hsh(i, 501) * 260, hw = 90 + hsh(i, 502) * 70, h = hw * 0.8, y = 470;
      g.fillStyle = '#EEC889'; g.beginPath(); g.moveTo(x - hw, y); g.lineTo(x, y - h); g.lineTo(x + hw, y); g.closePath(); g.fill();
      g.fillStyle = '#E0B676'; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x + hw, y); g.lineTo(x + 12, y); g.closePath(); g.fill();
      if (hsh(i, 503) < 0.6) { const x2 = x + hw * 1.2, hw2 = hw * 0.55; g.fillStyle = '#F0CE94'; g.beginPath(); g.moveTo(x2 - hw2, y); g.lineTo(x2, y - hw2 * 0.8); g.lineTo(x2 + hw2, y); g.closePath(); g.fill(); }
    }
    hills(g, cam * 0.2, 480, '#F2CF8E', 22, 300);
    const co = cam * 0.2, cg = 1500, c0 = Math.floor((co + CV.t * 0.25) / cg);
    for (let k = -1; k < 3; k++) {   // 낙타 행렬 (천천히 걸어간다)
      const i = c0 + k, bx = i * cg - co - CV.t * 0.25 + hsh(i, 511) * 400 + 300, by = 452 - Math.sin((bx + co) / 300) * 22;
      g.fillStyle = 'rgba(150,100,60,.55)';
      for (let q = 0; q < 3; q++) {
        const x = bx + q * 46, st = Math.sin(CV.t * 0.08 + q) * 3;
        ell(g, x, by - 20, 15, 9); g.fill(); ell(g, x - 3, by - 29, 7, 6); g.fill();
        g.fillRect(x + 11, by - 34, 5, 16); ell(g, x + 17, by - 35, 6, 4); g.fill();
        g.fillRect(x - 11 + st, by - 14, 3, 14); g.fillRect(x - 5 - st, by - 14, 3, 14); g.fillRect(x + 5 + st, by - 14, 3, 14); g.fillRect(x + 10 - st, by - 14, 3, 14);
      }
    }
    g.fillStyle = 'rgba(255,255,255,.16)';   // 아지랑이
    for (let k = 0; k < 5; k++) { const y = 490 + k * 14, o = Math.sin(CV.t * 0.05 + k) * 30; g.fillRect(o + (k * 211) % 900, y, 220, 2); }
    hills(g, cam * 0.4, 545, '#EDC07D', 18, 230);
    hills(g, cam * 0.55, 600, '#E6B26C', 14, 200);
  }
  // 모래늪: 겉면부터 아래까지 모래로 덮는다 (빠진 친구는 모래에 잠겨 보인다). 가운데로 빨려 드는 소용돌이
  function drawQS(g, e, cam) {
    const x = e.x - cam; if (x > W + 20 || x + e.w < -20) return;
    g.save();
    const gr = g.createLinearGradient(0, e.y, 0, H); gr.addColorStop(0, '#D9A45E'); gr.addColorStop(0.3, '#C48A48'); gr.addColorStop(1, '#9E6A35'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(x, H); g.lineTo(x, e.y + 2); for (let xx = 0; xx <= e.w; xx += 8) g.lineTo(x + xx, e.y + 2 + Math.sin(CV.t * 0.06 + xx * 0.09) * 1.8); g.lineTo(x + e.w, H); g.closePath(); g.fill();
    g.beginPath(); g.rect(x, e.y, e.w, H - e.y); g.clip();
    const mx = x + e.w / 2;
    g.strokeStyle = 'rgba(120,75,35,.38)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { const rx = 22 + k * (e.w / 9), a = CV.t * (0.03 + k * 0.006) + k; g.beginPath(); g.ellipse(mx, e.y + 16 + k * 3, rx, 7 + k * 2, 0, a, a + 2.2); g.stroke(); }
    g.fillStyle = 'rgba(255,236,190,.5)'; for (let k = 0; k < 6; k++) { const ph = (CV.t * 0.01 + hsh(k, e.x) ) % 1, xx = x + hsh(k, e.x + 1) * e.w; g.fillRect(xx, e.y + 6 + ph * 30, 3, 3); }
    g.restore();
    g.fillStyle = '#F2C784'; for (let xx = 0; xx < e.w; xx += 12) g.fillRect(x + xx, e.y + Math.sin(CV.t * 0.06 + xx * 0.09) * 1.8, 12, 3);
  }
  // 굴러오는 바위 (굴 밖으로만 보인다). 돌턱에 부딪히면 와르르 부서진다. d = [x, y, 0 없음 · 1 굴러감 · 2 부서짐]
  function drawRock(g, e, d, i, cam) {
    const v = CV.ve[i]; if (!v || !d || !d[2]) { if (v) v.cr = null; return; }
    const x = v.x - cam, r = e.w / 2; if (x > W + 80 || x + e.w < -80) return;
    if (d[2] === 2) {   // 부서진 조각이 튀었다가 모래 위에 흩어지고 사라진다
      if (v.cr == null) { v.cr = CV.t; FX.burst(e.x0 + r - cam, e.y0 + r, '#E6C08A', 10, 5); }
      const k = Math.min(1, (CV.t - v.cr) / 40), gy = e.y0 + e.h;
      g.save(); g.globalAlpha = 1 - k * 0.8; g.fillStyle = '#A88466'; g.strokeStyle = OL; g.lineWidth = 3;
      for (let q = 0; q < 6; q++) { const dx = (q - 2.5) * (8 + k * 14), up = Math.max(0, Math.sin(Math.min(1, k * 2) * Math.PI) * (18 + q * 4)), sz = 9 + (q % 3) * 3; g.beginPath(); g.arc(e.x0 + r + dx - cam, gy - sz - up, sz, 0, TAU); g.fill(); g.stroke(); }
      g.restore(); return;
    }
    v.cr = null;
    g.save(); g.beginPath(); g.rect(-100, 0, e.x1 - cam + 100, H); g.clip();
    const cx0 = x + r, cy0 = v.y + r, a = v.x / r;
    g.translate(cx0, cy0); g.rotate(a);
    g.fillStyle = '#A88466'; g.strokeStyle = OL; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, r - 1, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = 'rgba(80,50,30,.28)'; ell(g, 8, 10, 12, 8); g.fill(); ell(g, -12, -6, 7, 5); g.fill();
    g.strokeStyle = 'rgba(70,40,25,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-r * 0.6, -r * 0.2); g.lineTo(-r * 0.1, r * 0.05); g.lineTo(r * 0.25, -r * 0.45); g.moveTo(-r * 0.1, r * 0.05); g.lineTo(0, r * 0.6); g.stroke();
    g.rotate(-a); g.fillStyle = 'rgba(255,255,255,.3)'; ell(g, -r * 0.35, -r * 0.42, r * 0.28, r * 0.15, -0.5); g.fill();
    g.restore();
    if (d[2] === 1) { g.fillStyle = 'rgba(230,190,130,.55)'; for (let k = 0; k < 3; k++) { const ph = (CV.t * 0.15 + k / 3) % 1; ell(g, cx0 + r * 0.6 + ph * 26, v.y + e.h - 4 - ph * 8, 5 + ph * 6, 4 + ph * 4); g.fill(); } }
  }
  // 모래바람: 바람 자루(0 축 늘어짐 · 1 펄럭 · 2 쫙 펴짐) + 구역 안에 날리는 모래 줄
  function drawStorm(g, e, st, cam) {
    const x0 = Math.max(0, e.x - cam), x1 = Math.min(W, e.x + e.w - cam);
    const px = e.x - cam + 20, py = Coop.GROUND * T;
    if (px > -60 && px < W + 60) {
      g.strokeStyle = OL; g.lineWidth = 4; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 120); g.stroke();
      g.fillStyle = '#8A6A4A'; g.fillRect(px - 2, py - 120, 4, 120);
      g.save(); g.translate(px, py - 116); g.rotate(st === 2 ? Math.PI + Math.sin(CV.t * 0.5) * 0.05 : st === 1 ? Math.PI * 0.72 + Math.sin(CV.t * 0.3) * 0.2 : Math.PI * 0.53);
      const len = st === 2 ? 70 : st === 1 ? 60 : 50;
      for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#FFFFFF' : '#FF6B5E'; g.beginPath(); g.moveTo(k * len / 4, -12 + k * 2); g.lineTo((k + 1) * len / 4, -10 + (k + 1) * 2); g.lineTo((k + 1) * len / 4, 10 - (k + 1) * 2); g.lineTo(k * len / 4, 12 - k * 2); g.closePath(); g.fill(); }
      g.strokeStyle = OL; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -12); g.lineTo(len, -2); g.lineTo(len, 2); g.lineTo(0, 12); g.closePath(); g.stroke();
      g.restore();
    }
    if (!st || x1 <= x0) return;
    g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, H); g.clip();
    if (st === 2) { g.fillStyle = 'rgba(225,175,105,.3)'; g.fillRect(x0, 0, x1 - x0, H); }
    const n = st === 2 ? 46 : 12, sp = st === 2 ? 22 : 7;
    for (let k = 0; k < n; k++) {
      const y = 60 + hsh(k, 71) * 560, len = 40 + hsh(k, 72) * 90, xx = W - ((CV.t * sp * (0.7 + hsh(k, 73) * 0.6) + hsh(k, 74) * 3000 + cam * 0.2) % (W + 300));
      g.fillStyle = st === 2 ? 'rgba(255,232,190,' + (0.35 + hsh(k, 75) * 0.4).toFixed(2) + ')' : 'rgba(255,236,200,.35)'; g.fillRect(xx, y, len, st === 2 ? 3 : 2);
    }
    g.restore();
  }
  // 바닷가 한낮: 해 · 구름 · 수평선 바다(반짝이는 물결 · 돛단배 · 먼 섬) · 갈매기 · 가까운 모래 언덕
  function bgSea(g, cam) {
    sky(g, '#6FCBFF', '#FFF1D2');
    const sx = 1010 - cam * 0.03;
    g.fillStyle = 'rgba(255,236,160,.3)'; ell(g, sx, 130, 96, 96); g.fill(); g.fillStyle = '#FFE47A'; ell(g, sx, 130, 56, 56); g.fill();
    clouds(g, cam * 0.15 + CV.t * 0.2, 60);
    const hy = 420, gr = g.createLinearGradient(0, hy, 0, H); gr.addColorStop(0, '#46BDEB'); gr.addColorStop(1, '#2387C6'); g.fillStyle = gr; g.fillRect(0, hy, W, H - hy);
    const off = cam * 0.06, slot = 700, i0 = Math.floor(off / slot);
    for (let k = -1; k < W / slot + 2; k++) {   // 먼 섬과 야자수
      const i = i0 + k, x = i * slot - off + hsh(i, 401) * 300, w = 90 + hsh(i, 402) * 90;
      g.fillStyle = '#5FAE8C'; g.beginPath(); g.ellipse(x, hy + 2, w, 26 + hsh(i, 403) * 16, 0, Math.PI, 0); g.fill();
      g.strokeStyle = '#4C8F72'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + 10, hy - 20); g.quadraticCurveTo(x + 18, hy - 46, x + 12, hy - 66); g.stroke();
      g.fillStyle = '#4C8F72'; for (let a = 0; a < 5; a++) { g.save(); g.translate(x + 12, hy - 66); g.rotate(-2.6 + a * 0.55); ell(g, 14, 0, 16, 4.5); g.fill(); g.restore(); }
    }
    g.fillStyle = 'rgba(255,255,255,.55)';   // 해에 반짝이는 물결
    for (let k = 0; k < 14; k++) { const y = hy + 10 + k * 13, w = 60 - k * 3 + Math.sin(CV.t * 0.05 + k) * 10; g.fillRect(sx - w / 2 + Math.sin(CV.t * 0.03 + k * 2) * 12, y, w, 3); }
    for (let k = 0; k < 4; k++) {            // 일렁이는 물결 줄
      const y = hy + 30 + k * 52, o = (CV.t * (0.3 + k * 0.15) + cam * (0.1 + k * 0.05)) % 90;
      g.strokeStyle = 'rgba(255,255,255,' + (0.22 + k * 0.06).toFixed(2) + ')'; g.lineWidth = 3; g.beginPath();
      for (let x = -90 - o; x < W + 90; x += 90) { g.moveTo(x, y); g.quadraticCurveTo(x + 22, y - 7, x + 45, y); }
      g.stroke();
    }
    const o2 = cam * 0.1, gap = 520, j0 = Math.floor(o2 / gap);
    for (let k = -1; k < W / gap + 2; k++) {   // 돛단배
      const i = j0 + k, x = i * gap - o2 + hsh(i, 411) * 260, y = hy + 26 + hsh(i, 412) * 40 + Math.sin(CV.t * 0.04 + i) * 3;
      g.fillStyle = '#C46A4A'; g.beginPath(); g.moveTo(x - 30, y); g.lineTo(x + 30, y); g.lineTo(x + 20, y + 12); g.lineTo(x - 20, y + 12); g.closePath(); g.fill();
      g.fillStyle = '#5B4A6A'; g.fillRect(x - 1.5, y - 54, 3, 54);
      g.fillStyle = hsh(i, 413) < 0.5 ? '#FFFFFF' : '#FFE08A'; g.beginPath(); g.moveTo(x + 2, y - 52); g.lineTo(x + 28, y - 6); g.lineTo(x + 2, y - 6); g.closePath(); g.fill();
      g.fillStyle = '#FF8FA8'; g.beginPath(); g.moveTo(x - 2, y - 40); g.lineTo(x - 20, y - 6); g.lineTo(x - 2, y - 6); g.closePath(); g.fill();
    }
    g.strokeStyle = '#4B4F6B'; g.lineWidth = 3; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) {   // 갈매기
      const bx = W + 160 - (CV.t * (0.5 + k * 0.12) + k * 340) % (W + 320), by = 90 + k * 52 + Math.sin(CV.t * 0.03 + k) * 14, fl = Math.sin(CV.t * 0.2 + k * 2) * 5;
      g.beginPath(); g.moveTo(bx - 14, by - 2 + fl * 0.6); g.quadraticCurveTo(bx - 7, by - 9 - fl, bx, by); g.quadraticCurveTo(bx + 7, by - 9 - fl, bx + 14, by - 2 + fl * 0.6); g.stroke();
    }
    g.lineCap = 'butt';
    hills(g, cam * 0.55, 600, '#F3D9A2', 16, 220);
  }
  // 바닷물 한 웅덩이 (윗면 top): 칸마다 수면부터 밑의 땅까지 반투명하게 덮고, 일렁이는 수면을 그린다
  const WT = {};
  function drawSea(g, L, e, i, top, fl, cam, front) {   // front 0: 친구들 뒤 짙은 물 · 1: 친구들 위로 옅게 덮는 물과 수면
    const k = 'w' + i; if (!front) WT[k] = WT[k] == null || Math.abs(WT[k] - top) > 60 ? top : WT[k] + (top - WT[k]) * 0.25; const y0 = WT[k];
    const t0 = Math.max(Math.floor(e.x / T), Math.floor(cam / T)), t1 = Math.min(Math.floor((e.x + e.w - 1) / T), Math.floor((cam + W) / T));
    const cols = [];
    for (let tx = t0; tx <= t1; tx++) {
      let ty = Math.floor(y0 / T); if (Coop.tileAt(L, tx, ty) === 1) continue;
      while (ty < Coop.ROWS && Coop.tileAt(L, tx, ty) !== 1) ty++;
      cols.push([tx, ty * T]);
    }
    if (!cols.length) return;
    g.save();
    const yb = Math.max(...cols.map(c => c[1])), gr = g.createLinearGradient(0, y0, 0, Math.max(y0 + 60, yb));
    if (front) { gr.addColorStop(0, 'rgba(120,215,250,.28)'); gr.addColorStop(1, 'rgba(30,110,190,.42)'); } else { gr.addColorStop(0, '#5CC8F2'); gr.addColorStop(1, '#1F78BE'); }
    for (const [tx, by] of cols) {
      const px = tx * T - cam;
      g.fillStyle = gr; g.fillRect(px, y0, T, by - y0);
      if (!front) { g.fillStyle = 'rgba(255,255,255,.14)';   /* 바닥에서 떠오르는 물방울 */ for (let q = 0; q < 2; q++) { const yy = by - 8 - ((CV.t * 0.5 + hsh(tx, q) * 200) % Math.max(1, by - y0 - 30)); ell(g, px + 10 + hsh(tx, q + 5) * 28, yy, 3, 3); g.fill(); } }
    }
    if (!front) { g.restore(); return; }
    // 물살: 흐르는 쪽으로 미끄러지는 흰 줄
    if (fl) {
      const dir = fl.on ? -fl.dir : fl.dir; g.fillStyle = 'rgba(255,255,255,.5)';
      for (const [tx, by] of cols) for (let j = 0; j < 3; j++) {
        const ly = y0 + 18 + j * 30; if (ly > by - 8) break;
        const ph = ((CV.t * 4.6 * dir + hsh(tx, j) * T) % T + T) % T;
        g.fillRect(tx * T - cam + ph - 10, ly, 20, 3);
      }
      const ax = (dir > 0 ? cols[cols.length - 1][0] * T - 40 : cols[0][0] * T + 88) - cam;
      for (let j = 0; j < 3; j++) { const xx = ax - dir * (j * 18 + (CV.t * 0.8) % 18); txt(g, dir > 0 ? '›' : '‹', xx, y0 + 22, 30, 'rgba(255,255,255,' + (0.85 - j * 0.25).toFixed(2) + ')', 'center'); }
    }
    // 수면
    g.fillStyle = 'rgba(230,250,255,.9)';
    for (const [tx] of cols) for (let q = 0; q < 4; q++) { const xx = tx * T - cam + q * 12, yy = y0 - 2 + Math.sin(CV.t * 0.08 + (tx * 4 + q) * 0.7) * 2; g.fillRect(xx, yy, 12, 4); }
    g.restore();
  }
  // 게(옆으로 종종) · 해파리(둥실 오르내림). d = [x, y, 보임]
  function drawSeaGhost(g, e, i, cam) {
    const v = CV.ve[i]; if (!v) return;
    const x = v.x - cam; if (x > W + 80 || x + e.w < -80) return;
    const cx0 = x + e.w / 2, dx = v.x - (v.px == null ? v.x : v.px); v.px = v.x; if (Math.abs(dx) > 0.05) v.mv = CV.t;
    g.save(); g.lineJoin = 'round'; g.strokeStyle = OL;
    if (e.crab) {
      const y = v.y, walk = CV.t - (v.mv || -99) < 6 ? Math.sin(CV.t * 0.9) : 0, by = y + 18;
      g.lineWidth = 3; for (const q of [-1, 1]) for (let k = 0; k < 3; k++) { const lx = cx0 + q * (8 + k * 5); g.beginPath(); g.moveTo(lx, by + 4); g.lineTo(lx + q * 7, by + 9 + (k % 2 ? walk : -walk) * 2); g.lineTo(lx + q * 9, y + e.h); g.stroke(); }
      for (const q of [-1, 1]) {   // 집게
        g.lineWidth = 3; g.beginPath(); g.moveTo(cx0 + q * 14, by - 2); g.lineTo(cx0 + q * 22, by - 10); g.stroke();
        const ox = cx0 + q * 24, oy = by - 14, op = 0.35 + 0.25 * Math.sin(CV.t * 0.2 + q);
        g.fillStyle = '#FF5A4E'; g.beginPath(); g.arc(ox, oy, 7, q > 0 ? -Math.PI / 2 - op : -Math.PI / 2 + op, q > 0 ? Math.PI * 1.5 - 0.9 : -Math.PI / 2 + op + 2 * Math.PI - 0.9 - op * 2); g.lineTo(ox, oy); g.closePath(); g.fill(); g.stroke();
      }
      g.fillStyle = '#FF6B5E'; g.lineWidth = 3.5; ell(g, cx0, by, 18, 11); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.45)'; ell(g, cx0 - 6, by - 5, 6, 2.5); g.fill();
      for (const q of [-1, 1]) { g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx0 + q * 5, by - 9); g.lineTo(cx0 + q * 6, by - 17); g.stroke(); g.fillStyle = '#fff'; ell(g, cx0 + q * 6, by - 19, 4, 4); g.fill(); g.stroke(); g.fillStyle = OL; ell(g, cx0 + q * 6.5, by - 19, 1.8, 1.8); g.fill(); }
      g.lineWidth = 2; g.beginPath(); g.arc(cx0, by + 1, 4, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    } else {
      const y = v.y, sq = Math.sin(CV.t * 0.12 + i) * 2;
      g.strokeStyle = '#F25BA8'; g.lineWidth = 3; g.lineCap = 'round';
      for (let k = 0; k < 4; k++) { const tx0 = cx0 - 12 + k * 8; g.beginPath(); g.moveTo(tx0, y + 22); for (let j = 1; j <= 4; j++) g.lineTo(tx0 + Math.sin(CV.t * 0.15 + k + j) * 3, y + 22 + j * 6); g.stroke(); }
      g.strokeStyle = OL; g.lineWidth = 3; g.fillStyle = '#FF8CCB';
      g.beginPath(); g.moveTo(x + 1 - sq, y + 24); g.quadraticCurveTo(x + 1 - sq, y + 1 + sq, cx0, y + 1 + sq); g.quadraticCurveTo(x + e.w - 1 + sq, y + 1 + sq, x + e.w - 1 + sq, y + 24);
      for (let k = 4; k >= 0; k--) g.lineTo(x + e.w * k / 4, y + 24 + (k % 2 ? 4 : 0)); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)'; ell(g, cx0 - 8, y + 9 + sq, 5, 3); g.fill();
      g.fillStyle = OL; ell(g, cx0 - 6, y + 16, 2, 2.6); g.fill(); ell(g, cx0 + 6, y + 16, 2, 2.6); g.fill();
    }
    g.restore();
  }
  // 유령 (d = [x, y, 0 숨음 · 1 나타나는 중 · 2 또렷함]). 숨은 유령은 눈을 감고 흐릿하게, 또렷한 유령은 보랏빛으로 빛난다
  function drawGhost(g, e, d, i, cam) {
    const v = CV.ve[i]; if (!v) return;
    const x = v.x - cam; if (x > W + 80 || x + e.w < -80) return;
    const vis = d[2], a = vis === 2 ? 0.96 : vis === 1 ? 0.4 + 0.25 * Math.sin(CV.t * 0.6) : 0.18;
    const k = e.w / 40, cx0 = x + e.w / 2, top = v.y + Math.sin(CV.t * 0.08 + i) * 3 * k, w = e.w, h = e.h, r = w / 2;
    const dx = v.x - (v.px == null ? v.x : v.px); v.px = v.x; if (Math.abs(dx) > 0.05) v.fc = dx > 0 ? 1 : -1;
    const fc = v.fc || 1;
    g.save();
    if (vis === 2) { const gr = g.createRadialGradient(cx0, top + h / 2, 4, cx0, top + h / 2, w * 1.1); gr.addColorStop(0, 'rgba(205,185,255,.5)'); gr.addColorStop(1, 'rgba(205,185,255,0)'); g.fillStyle = gr; g.fillRect(cx0 - w * 1.1, top + h / 2 - w * 1.1, w * 2.2, w * 2.2); }
    g.globalAlpha = a; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x, top + r); g.arc(cx0, top + r, r, Math.PI, 0); g.lineTo(x + w, top + h - 6 * k);
    for (let j = 4; j >= 0; j--) g.lineTo(x + w * j / 4, top + h - 6 * k + Math.sin(CV.t * 0.25 + j * 1.7) * 3 * k + (j % 2 ? 5 * k : 0));
    g.closePath(); g.fillStyle = '#F7F4FF'; g.fill(); g.lineWidth = 3.5; g.strokeStyle = OL; g.stroke();
    g.fillStyle = '#F7F4FF'; g.lineWidth = 3; ell(g, x - 1 * k, top + h * 0.56, 6 * k, 4 * k, -0.5); g.fill(); g.stroke(); ell(g, x + w + 1 * k, top + h * 0.56, 6 * k, 4 * k, 0.5); g.fill(); g.stroke();
    const ex = cx0 + fc * 4 * k, ey = top + r * 0.95;
    if (vis === 0) { g.lineWidth = 2.5; g.beginPath(); g.arc(ex - 7 * k, ey, 3.2 * k, 0.15 * Math.PI, 0.85 * Math.PI); g.moveTo(ex + 10.2 * k, ey + 1); g.arc(ex + 7 * k, ey, 3.2 * k, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    else { g.fillStyle = OL; ell(g, ex - 7 * k, ey, 3 * k, 4.2 * k); g.fill(); ell(g, ex + 7 * k, ey, 3 * k, 4.2 * k); g.fill(); g.fillStyle = '#fff'; ell(g, ex - 6 * k, ey - 1.6 * k, 1.1 * k, 1.1 * k); g.fill(); ell(g, ex + 8 * k, ey - 1.6 * k, 1.1 * k, 1.1 * k); g.fill(); }
    g.fillStyle = 'rgba(255,140,180,.7)'; ell(g, ex - 12 * k, ey + 6 * k, 3.4 * k, 2.2 * k); g.fill(); ell(g, ex + 12 * k, ey + 6 * k, 3.4 * k, 2.2 * k); g.fill();
    g.fillStyle = OL; ell(g, ex, ey + 8 * k, 2.4 * k, vis === 0 ? 1.4 * k : 3 * k); g.fill();
    g.restore();
    if (vis === 0) txt(g, 'z', cx0 + 16 * k, top - 2 + Math.sin(CV.t * 0.05 + i) * 3, 13 + 3 * k, 'rgba(255,255,255,.55)', 'center');
  }
  // 전등 줄 스위치 (d: 1 = 전등 켜짐, 2 = 방금 툭 쳐서 흔들림). 천장(없으면 화면 위)에서 늘어진 줄 끝에 전구 손잡이
  function drawPull(g, e, d, cam) {
    const c = e.x + e.w / 2 - cam; if (c < -60 || c > W + 60) return;
    let ty = Math.floor(e.y / T) - 1; while (ty >= 0 && Coop.tileAt(CV.L, Math.floor((e.x + e.w / 2) / T), ty) !== 1) ty--;
    const y0 = ty >= 0 ? (ty + 1) * T : 0, ky = e.y + 6, sw = d & 2 ? Math.sin(CV.t * 0.7) * 0.16 : Math.sin(CV.t * 0.03) * 0.03, kx = c + Math.sin(sw) * (ky - y0), lit = d & 1;
    g.strokeStyle = '#C9B98A'; g.lineWidth = 3; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(c, y0); g.lineTo(kx, ky); g.stroke(); g.setLineDash([]);
    if (lit) { const gr = g.createRadialGradient(kx, ky + 12, 2, kx, ky + 12, 46); gr.addColorStop(0, 'rgba(255,226,120,.75)'); gr.addColorStop(1, 'rgba(255,226,120,0)'); g.fillStyle = gr; g.fillRect(kx - 46, ky - 34, 92, 92); }
    g.strokeStyle = OL; g.lineWidth = 3;
    g.fillStyle = '#8C7FA8'; rr(g, kx - 6, ky - 2, 12, 7, 2); g.fill(); g.stroke();
    g.fillStyle = lit ? '#FFE27A' : '#C9C0DE'; ell(g, kx, ky + 14, 10, 11); g.fill(); g.stroke();
    g.strokeStyle = lit ? '#FF9A3C' : 'rgba(59,42,74,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(kx - 3.5, ky + 11); g.lineTo(kx, ky + 17); g.lineTo(kx + 3.5, ky + 11); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.7)'; ell(g, kx - 4, ky + 9, 2.2, 3); g.fill();
  }
  // 유령 계단 (d = 문처럼 열린 정도 0~20): 나타나면 보랏빛 반투명 발판, 사라지면 점선 테두리만 남는다
  function drawPhantom(g, e, d, cam) {
    const x = e.x - cam; if (x > W + 20 || x + e.w < -20) return;
    const a = 1 - d / 20, y = e.y, h = e.H;
    if (a < 0.98) { g.save(); g.setLineDash([7, 7]); g.lineDashOffset = -CV.t * 0.3; g.strokeStyle = 'rgba(210,190,255,' + (0.3 + 0.15 * Math.sin(CV.t * 0.05)).toFixed(2) + ')'; g.lineWidth = 3; rr(g, x + 2, y + 2, e.w - 4, h - 4, 8); g.stroke(); g.restore(); }
    if (a <= 0.02) return;
    g.save(); g.globalAlpha = a * 0.92; g.lineJoin = 'round';
    g.fillStyle = '#B9A6F0'; g.strokeStyle = OL; g.lineWidth = 3.5; rr(g, x + 1, y, e.w - 2, h, 9); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.4)'; rr(g, x + 7, y + 5, e.w - 14, 7, 3.5); g.fill();
    for (let xx = x + e.w / 2 - 6; xx < x + e.w / 2; xx += 48) { g.fillStyle = OL; ell(g, xx, y + 26, 2.4, 3.2); g.fill(); ell(g, xx + 12, y + 26, 2.4, 3.2); g.fill(); g.lineWidth = 2; g.beginPath(); g.arc(xx + 6, y + 31, 3, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    g.restore();
  }
  // 흔들리는 샹들리에: 금빛 막대 발판 + 늘어진 팔과 수정 + 양 끝 촛불
  function drawChand(g, x, y, e) {
    const c = x + e.w / 2, n = Math.max(2, Math.round(e.w / 60));
    g.lineJoin = 'round';
    for (let k = 0; k < n; k++) {
      const ax = x + 14 + (e.w - 28) * k / (n - 1);
      g.strokeStyle = '#C9A24A'; g.lineWidth = 4; g.beginPath(); g.moveTo(ax, y + e.h); g.quadraticCurveTo(ax, y + e.h + 26, c + (ax - c) * 0.4, y + e.h + 34); g.stroke();
      g.fillStyle = '#BFE9FF'; g.strokeStyle = OL; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, y + e.h + 6); g.lineTo(ax - 5, y + e.h + 14); g.lineTo(ax, y + e.h + 24); g.lineTo(ax + 5, y + e.h + 14); g.closePath(); g.fill(); g.stroke();
    }
    g.fillStyle = '#E8C25A'; g.strokeStyle = OL; g.lineWidth = 3; ell(g, c, y + e.h + 36, 10, 8); g.fill(); g.stroke();
    g.fillStyle = '#E8C25A'; g.lineWidth = 4; rr(g, x, y, e.w, e.h, 9); g.fill(); g.stroke();
    g.fillStyle = '#FFF0B0'; rr(g, x + 6, y + 3, e.w - 12, 5, 2.5); g.fill();
    for (const q of [-1, 1]) {
      const cx1 = q < 0 ? x - 5 : x + e.w + 5, fl = Math.sin(CV.t * 0.4 + q) * 1.5;
      g.fillStyle = '#C9A24A'; g.lineWidth = 2.5; rr(g, cx1 - 7, y + 2, 14, 5, 2); g.fill(); g.stroke();
      g.fillStyle = '#F6EEDC'; rr(g, cx1 - 4, y - 12, 8, 15, 2); g.fill(); g.stroke();
      g.fillStyle = '#FFB347'; g.beginPath(); g.moveTo(cx1, y - 24 + fl); g.quadraticCurveTo(cx1 + 5, y - 16, cx1, y - 13); g.quadraticCurveTo(cx1 - 5, y - 16, cx1, y - 24 + fl); g.fill();
    }
  }
  // 등불 받침대 옆 가로등 (d: 1 = 누가 밟아서 켜짐)
  function drawLamp(g, e, d, cam) {
    const tx = Math.floor((e.x + e.w / 2) / T); let ty = Math.round((e.y + 8) / T) + 1; while (ty < Coop.ROWS && Coop.tileAt(CV.L, tx, ty) !== 1) ty++;
    const bx = e.x - 8 - cam, by = ty * T, top = e.y - 34, ly = top - 24;
    if (bx < -80 || bx > W + 80) return;
    g.strokeStyle = OL; g.lineWidth = 3; g.fillStyle = '#4B3866'; g.fillRect(bx - 3, top, 6, by - top); g.strokeRect(bx - 3, top, 6, by - top);
    if (d) { const gr = g.createRadialGradient(bx, ly + 12, 3, bx, ly + 12, 70); gr.addColorStop(0, 'rgba(255,214,120,.65)'); gr.addColorStop(1, 'rgba(255,214,120,0)'); g.fillStyle = gr; g.fillRect(bx - 70, ly - 58, 140, 140); }
    g.fillStyle = d ? '#FFE27A' : '#6E6488'; rr(g, bx - 9, ly, 18, 23, 4); g.fill(); g.stroke();
    g.fillStyle = '#4B3866'; rr(g, bx - 12, ly - 6, 24, 7, 3); g.fill(); g.stroke(); rr(g, bx - 9, ly + 21, 18, 6, 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(bx, ly - 6); g.lineTo(bx, ly - 12); g.stroke();
    if (d) { const fl = Math.sin(CV.t * 0.4) * 1.5; g.fillStyle = '#FF9A3C'; g.beginPath(); g.moveTo(bx, ly + 4 + fl); g.quadraticCurveTo(bx + 5, ly + 13, bx, ly + 17); g.quadraticCurveTo(bx - 5, ly + 13, bx, ly + 4 + fl); g.fill(); }
    else { g.strokeStyle = 'rgba(59,42,74,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(bx, ly + 6); g.lineTo(bx, ly + 17); g.stroke(); }
  }
  // 어두운 저택: 화면을 어둡게 덮고 친구 · 등불 · 문 · 열쇠 · 샹들리에 둘레만 밝힌다 (전등을 켜면 덜 어둡다)
  let DK = null;
  function darkness(g, L, s, cam) {
    if (!DK) { DK = document.createElement('canvas'); DK.width = W; DK.height = H; }
    const d = DK.getContext('2d'), on = L.ents.some((e, i) => e.k === 'pull' && (s.e[i] & 1));
    d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, W, H);
    d.fillStyle = on ? 'rgba(18,8,40,.2)' : 'rgba(18,8,40,.48)'; d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => { if (x < -r || x > W + r) return; const gr = d.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,' + a + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = gr; d.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const q of s.p) { const v = CV.vis[q[0]]; if (v && !(q[3] & 12)) hole(v.x + PW / 2 - cam, v.y + PH / 2, 170, 1); }
    L.ents.forEach((e, i) => {
      const dd = s.e[i], v = CV.ve[i];
      if (e.k === 'plate' && dd) hole(e.x - 8 - cam, e.y - 46, 190, 1);
      else if (e.k === 'door') hole(e.x + e.w / 2 - cam, e.y + e.h / 2, 120, 0.9);
      else if (e.k === 'key' && v && !dd[3]) hole(v.x + 14 - cam, v.y + 16, 80, 0.9);
      else if (e.k === 'lift' && v) hole(v.x + e.w / 2 - cam, v.y + 10, 140, 0.9);
      else if (e.k === 'pull' && (dd & 1)) hole(e.x + e.w / 2 - cam, e.y + 20, 100, 0.8);
      else if (e.k === 'ghost' && dd[2] === 2 && v) hole(v.x + e.w / 2 - cam, v.y + e.h / 2, e.w * 1.1, 0.5);
    });
    g.drawImage(DK, 0, 0);
  }
  // 젤리 (d: 1 = 방금 밟혀서 찌그러짐). 밟으면 통 튀어 오른다
  const JCOL = [['#6FE08A', '#B8F5C6'], ['#FF7FA8', '#FFC6DA'], ['#FFC94D', '#FFE9A8'], ['#A98BFF', '#DCCFFF']];
  function drawJelly(g, e, d, k, cam) {
    const x = e.x - cam; if (x > W + 40 || x + e.w < -40) return;
    const [c1, c2] = JCOL[k % 4], sq = d ? 0.72 : 1 + Math.sin(CV.t * 0.12 + k) * 0.04, h = e.h * sq, y = e.y + e.h - h, sx = d ? 6 : 0;
    g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = OL;
    g.fillStyle = c1; rr(g, x - sx + 1, y, e.w + sx * 2 - 2, h + 2, 14); g.fill(); g.stroke();
    g.fillStyle = c2; rr(g, x - sx + 8, y + 6, e.w + sx * 2 - 16, Math.max(4, h * 0.28), 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,.8)'; ell(g, x - sx + 14, y + 10, 5, 3.5); g.fill();
    // 웃는 얼굴 (밟히면 눈을 꼭 감는다)
    const fx = x + e.w / 2, fy = y + h * 0.58; g.fillStyle = OL; g.strokeStyle = OL; g.lineWidth = 2.5;
    if (d) { g.beginPath(); g.moveTo(fx - 13, fy - 4); g.lineTo(fx - 7, fy - 1); g.lineTo(fx - 13, fy + 2); g.moveTo(fx + 13, fy - 4); g.lineTo(fx + 7, fy - 1); g.lineTo(fx + 13, fy + 2); g.stroke(); }
    else { ell(g, fx - 10, fy - 2, 2.6, 3.2); g.fill(); ell(g, fx + 10, fy - 2, 2.6, 3.2); g.fill(); }
    g.beginPath(); g.arc(fx, fy + 3, 4, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    if (d) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.lineCap = 'round'; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(fx + q * (e.w / 2 + 6), y - 4); g.lineTo(fx + q * (e.w / 2 + 14), y - 14); g.stroke(); } g.lineCap = 'butt'; }
  }
  // 초콜릿 컨베이어 (d: 1 = 받침대 발판 덕분에 거꾸로). 화살표가 지금 도는 쪽으로 흐른다
  function drawBelt(g, e, d, cam) {
    const x = e.x - cam, y = e.y; if (x > W + 40 || x + e.w < -40) return;
    const dir = d ? -e.dir : e.dir, sw = e.need.length || e.alt.length;
    g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = OL;
    g.fillStyle = '#6B3E2E'; rr(g, x, y - 6, e.w, 20, 9); g.fill(); g.stroke();
    g.save(); g.beginPath(); g.rect(x + 8, y - 4, e.w - 16, 16); g.clip();
    const ph = ((CV.t * 1.4 * dir) % 32 + 32) % 32;
    g.fillStyle = sw && d ? '#C98A5E' : '#A8684C';
    for (let xx = x - 32 + ph; xx < x + e.w + 32; xx += 32) { g.beginPath(); if (dir > 0) { g.moveTo(xx, y - 3); g.lineTo(xx + 9, y + 4); g.lineTo(xx, y + 11); g.lineTo(xx + 6, y + 11); g.lineTo(xx + 15, y + 4); g.lineTo(xx + 6, y - 3); } else { g.moveTo(xx + 15, y - 3); g.lineTo(xx + 6, y + 4); g.lineTo(xx + 15, y + 11); g.lineTo(xx + 9, y + 11); g.lineTo(xx, y + 4); g.lineTo(xx + 9, y - 3); } g.closePath(); g.fill(); }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 10, y - 3, e.w - 20, 2.5);
    for (const qx of [x + 9, x + e.w - 9]) { g.fillStyle = '#FFD1E3'; ell(g, qx, y + 4, 8, 8); g.fill(); g.lineWidth = 3; g.stroke(); g.save(); g.translate(qx, y + 4); g.rotate(CV.t * 0.15 * dir); g.fillStyle = OL; g.fillRect(-1.5, -6, 3, 12); g.restore(); }
  }
  // 캐러멜 늪: 끈적끈적 반짝이는 캐러멜 + 천천히 올라오는 거품
  function drawGoo(g, e, cam) {
    const x = e.x - cam, y = e.y; if (x > W + 40 || x + e.w < -40) return;
    g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = OL;
    g.fillStyle = '#E39A3E'; g.beginPath(); g.moveTo(x, y + 12);
    for (let xx = 0; xx <= e.w; xx += 12) g.lineTo(x + xx, y - 5 + Math.sin(CV.t * 0.05 + (e.x + xx) * 0.06) * 2);
    g.lineTo(x + e.w, y + 12); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#FFCB7A'; for (let xx = 10; xx < e.w - 20; xx += 34) g.fillRect(x + xx, y - 2 + Math.sin(CV.t * 0.05 + (e.x + xx) * 0.06) * 2, 16, 3);
    const m = Math.max(1, Math.round(e.w / 70));
    for (let j = 0; j < m; j++) { const ph = (CV.t * 0.012 + hsh(j, 201 + e.x)) % 1, bx = x + 14 + hsh(j, 202 + e.x) * (e.w - 28); g.strokeStyle = 'rgba(122,62,20,' + (0.7 * (1 - ph)).toFixed(2) + ')'; g.lineWidth = 2.5; g.beginPath(); g.arc(bx, y - 4 - ph * 6, 2 + ph * 5, Math.PI, 0); g.stroke(); }
  }
  // 저중력 구역: 보랏빛으로 물들고, 방울이 천천히 떠오른다
  function drawLowg(g, e, cam) {
    const x = e.x - cam; if (x > W + 20 || x + e.w < -20) return;
    g.fillStyle = 'rgba(190,140,255,.14)'; g.fillRect(x, e.y, e.w, e.h);
    g.save(); g.setLineDash([10, 10]); g.lineDashOffset = -CV.t * 0.5; g.strokeStyle = 'rgba(214,180,255,.65)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + 1.5, e.y); g.lineTo(x + 1.5, e.y + e.h); g.moveTo(x + e.w - 1.5, e.y); g.lineTo(x + e.w - 1.5, e.y + e.h); g.stroke(); g.restore();
    const m = Math.round(e.w / 40);
    g.strokeStyle = 'rgba(235,215,255,.75)'; g.lineWidth = 2;
    for (let j = 0; j < m; j++) {
      const bx = x + 10 + hsh(j, 31) * (e.w - 20), sp = 0.25 + hsh(j, 32) * 0.35, yy = e.y + e.h - ((CV.t * sp + hsh(j, 33) * e.h) % e.h), r = 2 + hsh(j, 34) * 3.5;
      g.beginPath(); g.arc(bx + Math.sin(CV.t * 0.02 + j) * 6, yy, r, 0, TAU); g.stroke();
    }
    const sx = x + 16, sy = e.y + e.h - 66;
    g.lineWidth = 3; g.strokeStyle = OL; g.fillStyle = '#9C95C8'; g.fillRect(sx + 24, sy + 26, 6, 40); g.strokeRect(sx + 24, sy + 26, 6, 40);
    g.fillStyle = '#B98CFF'; rr(g, sx - 6, sy, 66, 28, 9); g.fill(); g.stroke();
    txt(g, '저중력', sx + 27, sy + 15, 16, '#fff', 'center');
  }
  // 순간이동 포탈 (d: 1 = 켜짐). 들어가는 고리는 소용돌이, 나오는 고리는 점선 테두리
  const PCOL = [['#7FE6FF', '#9B6BFF'], ['#FFB86B', '#FF6FA8']];
  function drawPortal(g, e, d, k, cam) {
    const [c1, c2] = PCOL[k % 2];
    for (const [px0, py0, out] of [[e.x, e.y, 0], [e.ox, e.oy, 1]]) {
      const x = px0 - cam, mx = x + e.w / 2, my = py0 + e.h / 2;
      if (x > W + 60 || x + e.w < -60) continue;
      g.lineJoin = 'round'; g.lineCap = 'round';
      if (d && !out) {
        g.save(); ell(g, mx, my, 22, 44); g.clip();
        g.fillStyle = c2; g.fillRect(x - 4, py0, e.w + 8, e.h);
        for (let j = 0; j < 4; j++) { const a = CV.t * 0.12 + j * 1.6; g.strokeStyle = j % 2 ? c1 : '#fff'; g.lineWidth = 4; g.beginPath(); g.ellipse(mx, my, 5 + j * 5, 12 + j * 9, 0, a, a + Math.PI * 1.1); g.stroke(); }
        g.restore();
      } else { g.fillStyle = out && d ? 'rgba(255,255,255,.16)' : 'rgba(30,20,60,.55)'; ell(g, mx, my, 22, 44); g.fill(); }
      g.lineWidth = 7; g.strokeStyle = OL; ell(g, mx, my, 24, 46); g.stroke();
      g.lineWidth = 4; g.strokeStyle = d ? c1 : '#8C86B8'; if (out) g.setLineDash([9, 7]); ell(g, mx, my, 24, 46); g.stroke(); g.setLineDash([]);
      if (out && d) for (let j = 0; j < 3; j++) { const a = CV.t * 0.05 + j * 2.1; star(g, mx + Math.cos(a) * 30, my + Math.sin(a) * 52, 5, c1, a); }
      g.lineWidth = 3; g.strokeStyle = OL; g.fillStyle = '#5E5A8C'; rr(g, x - 6, py0 + e.h - 6, e.w + 12, 9, 4); g.fill(); g.stroke();
      if (!out) { g.fillStyle = d ? cbG('#2fd16b') : '#FF5D5D'; ell(g, mx, py0 - 10, 6, 6); g.fill(); g.stroke(); }   // 켜짐 · 꺼짐 불빛
    }
  }
  // 사라지는 구름 (d: 0 = 사라짐, 1~10 = 밟은 만큼 흐려지고 떨린다)
  function drawPuff(g, e, d, cam) {
    const x = e.x - cam, y = e.y;
    if (x > W + 60 || x + e.w < -60) return;
    g.lineJoin = 'round';
    if (!d) { g.save(); g.setLineDash([7, 7]); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.8)'; rr(g, x + 4, y + 2, e.w - 8, 20, 10); g.stroke(); g.restore(); return; }
    const k = (d - 1) / 9, sh = k > 0.4 ? Math.sin(CV.t * 1.4) * 3 * k : 0, n = Math.max(2, Math.round(e.w / 30)), r = (e.w - 24) / n / 2;
    g.save(); g.globalAlpha = 1 - k * 0.5; g.translate(sh, 0);
    g.beginPath(); g.moveTo(x + 12, y); g.lineTo(x + e.w - 12, y); g.arc(x + e.w - 12, y + 12, 12, -Math.PI / 2, Math.PI / 2);
    for (let j = n; j >= 1; j--) g.arc(x + 12 + (e.w - 24) * (j - 0.5) / n, y + 24, r, 0, Math.PI);
    g.arc(x + 12, y + 12, 12, Math.PI / 2, Math.PI * 1.5); g.closePath();
    g.fillStyle = k > 0.55 ? '#E4E6F0' : '#FFFFFF'; g.fill(); g.lineWidth = 3.5; g.strokeStyle = OL; g.stroke();
    const fx = x + e.w / 2; g.fillStyle = OL; ell(g, fx - 9, y + 12, 2.5, 3); g.fill(); ell(g, fx + 9, y + 12, 2.5, 3); g.fill();
    g.lineWidth = 2.5; g.beginPath(); if (k < 0.45) g.arc(fx, y + 15, 4, 0.15 * Math.PI, 0.85 * Math.PI); else { g.moveTo(fx - 4, y + 19); g.lineTo(fx + 4, y + 19); } g.stroke();
    g.fillStyle = 'rgba(255,150,170,.55)'; ell(g, fx - 16, y + 16, 4, 2.5); g.fill(); ell(g, fx + 16, y + 16, 4, 2.5); g.fill();
    g.restore();
  }
  // 바람 기둥 (d: 1 = 부는 중) + 밑에서 도는 바람개비
  function drawWind(g, e, d, cam) {
    const x = e.x - cam, by = e.y + e.h, mx = x + e.w / 2;
    if (x > W + 60 || x + e.w < -60) return;
    if (d) {
      const gr = g.createLinearGradient(0, e.y - 30, 0, by); gr.addColorStop(0, 'rgba(215,247,255,0)'); gr.addColorStop(0.2, 'rgba(215,247,255,.3)'); gr.addColorStop(1, 'rgba(215,247,255,.45)');
      g.fillStyle = gr; g.fillRect(x + 4, e.y - 30, e.w - 8, e.h + 30);
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.lineCap = 'round';
      const m = Math.round(e.w / 22);
      for (let j = 0; j < m * 2; j++) {
        const lx = x + 10 + (e.w - 20) * ((j % m) + 0.5) / m, sp = 3 + hsh(j, 7) * 2.5, len = 22 + hsh(j, 8) * 18, yy = by - ((CV.t * sp + hsh(j, 9) * (e.h + 40)) % (e.h + 40));
        g.beginPath(); g.moveTo(lx + Math.sin(yy * 0.05 + j) * 4, yy); g.lineTo(lx + Math.sin((yy + len) * 0.05 + j) * 4, yy + len); g.stroke();
      }
    } else { g.save(); g.setLineDash([8, 9]); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.5; g.strokeRect(x + 6, e.y, e.w - 12, e.h); g.restore(); }
    const py = by - 30;
    g.lineWidth = 3; g.strokeStyle = OL; g.lineJoin = 'round'; g.fillStyle = '#F4F0FF'; rr(g, mx - 3, py, 6, 30, 3); g.fill(); g.stroke();
    g.save(); g.translate(mx, py); g.rotate(d ? CV.t * 0.28 : 0.3);
    const cols = ['#FF7FA8', '#FFD93B', '#6EC6FF', '#8BE04E'];
    for (let b = 0; b < 4; b++) { g.rotate(Math.PI / 2); g.fillStyle = d ? cols[b] : '#CBC6DA'; g.beginPath(); g.moveTo(0, 0); g.lineTo(17, -4); g.lineTo(13, -17); g.closePath(); g.fill(); g.stroke(); }
    g.fillStyle = '#fff'; ell(g, 0, 0, 4, 4); g.fill(); g.stroke(); g.restore();
  }
  // 열기구: 바구니 윗면이 발판, 위에 커다란 풍선
  function drawBalloon(g, x, y, e) {
    const k = Math.max(1, Math.round(e.w / 250)), cols = [['#FF7FA8', '#FFD1E0'], ['#6EC6FF', '#D6F0FF'], ['#FFB347', '#FFE7B8']];
    for (let b = 0; b < k; b++) {
      const cxb = x + e.w * (b + 0.5) / k, rx = Math.min(e.w / k / 2 + 14, 112), ry = 80, cyb = y - 188;
      g.strokeStyle = OL; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cxb - rx * 0.42, cyb + ry * 0.9); g.lineTo(x + e.w * b / k + 10, y - 2); g.moveTo(cxb + rx * 0.42, cyb + ry * 0.9); g.lineTo(x + e.w * (b + 1) / k - 10, y - 2); g.stroke();
      const [c1, c2] = cols[b % 3];
      g.fillStyle = c1; ell(g, cxb, cyb, rx, ry); g.fill();
      g.save(); ell(g, cxb, cyb, rx, ry); g.clip(); g.fillStyle = c2; for (const q of [-0.62, 0, 0.62]) { ell(g, cxb + q * rx, cyb, rx * 0.16, ry); g.fill(); } g.restore();
      g.lineWidth = 4; ell(g, cxb, cyb, rx, ry); g.stroke();
      g.fillStyle = '#C98B5E'; rr(g, cxb - rx * 0.36, cyb + ry - 6, rx * 0.72, 12, 5); g.fill(); g.lineWidth = 3; g.stroke();
    }
    g.lineWidth = 4; g.strokeStyle = OL;
    g.fillStyle = '#C98B5E'; rr(g, x, y, e.w, 34, 8); g.fill(); g.stroke();
    g.fillStyle = 'rgba(110,62,26,.35)'; for (let xx = x + 12; xx < x + e.w - 8; xx += 14) g.fillRect(xx, y + 8, 3, 22);
    g.fillStyle = '#E8BE8A'; rr(g, x - 3, y - 3, e.w + 6, 10, 4); g.fill(); g.lineWidth = 3; g.stroke(); g.lineWidth = 4;
  }
  // 불기둥 (d: 0 = 쉼, 1 = 연기, 2 = 뿜는 중)
  function drawVent(g, e, d, i, cam) {
    const v = CV.ve[i] || (CV.ve[i] = { st: -1, at: 0 });
    if (v.st !== d) { v.st = d; v.at = CV.t; }
    const x = e.x - cam, by = e.y + e.h, mx = x + e.w / 2, dt = CV.t - v.at;
    if (x > W + 80 || x + e.w < -80) return;
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (d === 2) {
      const hh = e.h * Math.min(1, (dt + 1) / 8);
      g.save(); g.beginPath(); g.rect(x - 10, e.y, e.w + 20, e.h + 4); g.clip();
      for (const [col, k] of [['#FF6A2B', 1], ['#FFA63B', 0.66], ['#FFEC9A', 0.34]]) {
        const hw = (e.w / 2 - 4) * k, pts = [];
        for (let yy = 0; yy <= hh; yy += 14) { const tp = Math.min(1, (hh - yy) / 46); pts.push([hw * (0.22 + 0.78 * Math.sqrt(tp)), by - yy, Math.sin(CV.t * 0.42 + yy * 0.075 + k * 5) * 3.5 * (0.4 + tp)]); }
        g.beginPath(); g.moveTo(mx - pts[0][0], by + 2);
        for (const q of pts) g.lineTo(mx - q[0] + q[2], q[1]);
        g.lineTo(mx + pts[pts.length - 1][2], by - hh);
        for (let j = pts.length - 1; j >= 0; j--) g.lineTo(mx + pts[j][0] + pts[j][2], pts[j][1]);
        g.lineTo(mx + pts[0][0], by + 2); g.closePath(); g.fillStyle = col; g.fill();
        if (k === 1) { g.lineWidth = 3.5; g.strokeStyle = OL; g.stroke(); }
      }
      g.restore();
    } else if (d === 1) {
      for (let j = 0; j < 3; j++) { const ph = (CV.t * 0.03 + j / 3) % 1; g.fillStyle = 'rgba(94,73,100,' + (0.6 * (1 - ph)).toFixed(2) + ')'; ell(g, mx + Math.sin(ph * 6 + j * 2) * 7, by - 20 - ph * 64, 7 + ph * 10, 7 + ph * 10); g.fill(); }
      const fh = 15 + Math.sin(CV.t * 0.5) * 4;
      g.fillStyle = '#FFA63B'; g.beginPath(); g.moveTo(mx - 10, by - 2); g.quadraticCurveTo(mx - 5, by - fh, mx, by - fh - 7); g.quadraticCurveTo(mx + 5, by - fh, mx + 10, by - 2); g.closePath(); g.fill(); g.lineWidth = 2.5; g.strokeStyle = OL; g.stroke();
    } else if (dt < 36 && v.was === 2) {
      g.fillStyle = 'rgba(94,73,100,' + (0.5 * (1 - dt / 36)).toFixed(2) + ')'; ell(g, mx, by - 20 - dt * 1.4, 9 + dt * 0.4, 9 + dt * 0.4); g.fill();
    }
    if (d !== 0) v.was = d;
    // 불구멍
    g.lineWidth = 3; g.strokeStyle = OL;
    g.fillStyle = '#6A5560'; ell(g, mx, by, e.w / 2 - 3, 8); g.fill(); g.stroke();
    g.fillStyle = d ? '#FF8A2B' : '#2a1f38'; ell(g, mx, by, e.w / 2 - 10, 4); g.fill();
  }
  function coopStart(m) {
    clearTimeout(introTimer); clearTimeout(finalTimer); race.off(); CV = CV0; CV.eye = 0;
    CV.L = Coop.build(m.stage, m.n); CV.layer = tileLayer(CV.L);
    CV.stage = m.stage; CV.of = m.of; CV.from = m.from | 0; CV.ct = m.ct | 0; CV.n = m.n; CV.name = m.name; CV.hint = m.hint; CV.base = m.total || 0;
    CV.snap = null; CV.vis = {}; CV.ve = []; CV.cam = 0; CV.clear = null; CV.startAt = performance.now();
    CV.on = true; mstate = 'coop'; Play.stop(); FX.clear(); $('#mscore').classList.remove('on');
    $('#c-restart').style.display = Net.room && Net.room.host === Net.id ? 'block' : 'none'; closeSPop();
    BGM.play('game'); S.go();
    show('coop'); sendInp(true);
  }
  function coopSnap(m) {
    if (!CV.on) return;
    CV.snap = m; CV.snapAt = performance.now(); if (CV.quiet) return;
    for (const ev of m.ev || []) {
      const [k, id] = ev.split(':'), mine = +id === Net.id, v = CV.mute ? null : CV.vis[id];
      if (k === 'jump') { if (mine) S.jump(); }
      else if (k === 'die') { S.hit(); if (v) FX.burst(v.x + PW / 2 - CV.cam, v.y + PH / 2, '#FF6B6B', 16); }
      else if (k === 'key') S.coin();
      else if (k === 'door') S.perfect();
      else if (k === 'in') S.pop();
      else if (k === 'plate') S.tick();
      else if (k === 'poof') S.pop();
      else if (k === 'click') S.tick();
      else if (k === 'sand') { if (mine) S.tick(); if (v) FX.burst(v.x + PW / 2 - CV.cam, v.y + PH, '#E9C27F', 6, 3); }
      else if (k === 'swim') { if (mine) S.tick(); if (v) FX.burst(v.x + PW / 2 - CV.cam, v.y + PH / 2, '#CFF3FF', 5, 3); }
      else if (k === 'boing') { if (mine) S.jump(); if (v) FX.burst(v.x + PW / 2 - CV.cam, v.y + PH, '#FF9EC4', 8, 4); }
      else if (k === 'tele') { S.pop(); if (v) FX.burst(v.x + PW / 2 - CV.cam, v.y + PH / 2, '#C38BFF', 12); const q = m.p.find(r => r[0] === +id); if (q && !CV.mute) FX.burst(q[1] + PW / 2 - CV.cam, q[2] + PH / 2, '#7FE6FF', 12); }
    }
  }
  function coopEnd(m) {
    const r = Net.room; if (!r) return;
    clearTimeout(finalTimer);
    finalTimer = setTimeout(() => {
      mstate = 'coopend'; CV.on = false; setInp(0, 0, 0); BGM.play('menu'); S.fanfare();
      const team = $('#ce-team'); team.innerHTML = '';
      for (const p of r.players) { const d = document.createElement('div'); d.appendChild(charCanvas(pci(p), 72, 'h')); const n = document.createElement('span'); n.textContent = p.name; d.appendChild(n); team.appendChild(d); }
      $('#ce-time').textContent = fmtTime(m.ms);
      $('#ce-info').textContent = m.n + '명이 함께 · 아이쿠 ' + m.deaths + '번';
      const W = m.ct ? Coop.WORLDS[m.ct - 1] : null;
      $('#ce-title').textContent = W ? '🎉 ' + W.icon + ' ' + W.name + ' 테마 클리어! 🎉' : '🎉 모험 성공! 🎉';
      $('#ce-rank').textContent = W ? (m.place ? '🏅 ' + W.name + ' 테마 기록 ' + m.place + '등 / ' + m.of + '팀' : '🏅 ' + W.name + ' 테마 완주!') : '🏆 협동 랭킹 ' + m.place + '등 / ' + m.of + '팀';
      if (me()) {   // 관전석에서 본 것은 내 기록 · 업적이 아니다
      if (W) { const c = Save.d.cth || (Save.d.cth = {}); if (!c[W.id] || m.ms < c[W.id]) c[W.id] = m.ms; Save.store(); }
      if (!W) Ach.add('coops'); if ((m.deaths | 0) === 0) Ach.max('safe', 1); if (m.n >= 6) Ach.max('crowd', 1); Ach.check();
      }
      const host = r.host === Net.id;
      $('#ce-lobby').style.display = host ? 'block' : 'none'; $('#ce-wait').style.display = host ? 'none' : 'block';
      for (let i = 0; i < 5; i++) FX.burst(200 + i * 220, 200, ['#FFD93B', '#FF7FA8', '#6EC6FF', '#8BE04E', '#C9A7FF'][i], 18, 10);
      show('cend');
    }, 2600);
  }
  function setInp(l, r, j) { INP.inp = { l: l ? 1 : 0, r: r ? 1 : 0, j: j ? 1 : 0 }; sendInp(false); }
  function sendInp(force) {
    if (mstate !== 'coop' && mstate !== 'race' || watching()) { INP.sent = ''; return; }
    const s = '' + INP.inp.l + INP.inp.r + INP.inp.j;
    if (!force && s === INP.sent) return;
    INP.sent = s; INP.at = performance.now(); send({ t: 'in', l: INP.inp.l, r: INP.inp.r, j: INP.inp.j });
  }
  function drawKey(g, x, y) {
    g.save(); g.translate(x, y); g.lineWidth = 4; g.strokeStyle = OL; g.lineJoin = 'round';
    g.fillStyle = '#FFD93B';
    g.beginPath(); g.rect(10, 12, 9, 22); g.fill(); g.stroke();
    g.beginPath(); g.rect(19, 22, 8, 5); g.rect(19, 29, 6, 5); g.fill(); g.stroke();
    ell(g, 14, 8, 11, 10); g.fill(); g.stroke();
    g.fillStyle = '#FFF3B0'; ell(g, 14, 8, 4, 4); g.fill(); g.lineWidth = 3; g.stroke();
    g.restore();
  }
  function drawCoop(g) {
    const L = CV.L, s = CV.snap, r = Net.room; CV.t++;
    if (!CV.mute) FX.update();
    // 위치 보간
    if (s) {
      for (const q of s.p) {
        const v = CV.vis[q[0]] || (CV.vis[q[0]] = { x: q[1], y: q[2] });
        if (Math.abs(q[1] - v.x) > 160 || Math.abs(q[2] - v.y) > 160) { v.x = q[1]; v.y = q[2]; }
        else { v.x += (q[1] - v.x) * 0.4; v.y += (q[2] - v.y) * 0.4; }
        v.f = q[3];
      }
      s.e.forEach((d, i) => {
        if (!Array.isArray(d) || L.ents[i].k === 'door') return;
        const v = CV.ve[i] || (CV.ve[i] = { x: d[0], y: d[1] });
        if (Math.abs(d[0] - v.x) > 160 || Math.abs(d[1] - v.y) > 160) { v.x = d[0]; v.y = d[1]; }
        else { v.x += (d[0] - v.x) * 0.5; v.y += (d[1] - v.y) * 0.5; }
      });
    }
    const own = CV.vis[Net.id];
    if (!own && s && !CV.race) { const f = s.p.filter(q => !(q[3] & 12)).sort((a, b) => b[1] - a[1])[0], c = s.p.find(q => q[0] === CV.eye && !(q[3] & 12)); if (f && (!c || f[1] - c[1] > 140)) CV.eye = f[0]; }   // 관전석: 앞서가는 친구를 따라간다
    const mv = own || CV.vis[CV.eye];
    if (mv) { const tx = clamp(mv.x + PW / 2 - W / 2, 0, L.w * T - W); CV.cam += (tx - CV.cam) * (own ? 0.14 : 0.07); }
    const cam = Math.round(CV.cam);
    const city = L.theme === 'city', snow = L.theme === 'snow', volc = L.theme === 'volcano', sky = L.theme === 'sky', space = L.theme === 'space', candy = L.theme === 'candy', haunt = L.theme === 'haunt', sea = L.theme === 'sea', desert = L.theme === 'desert', WD = Coop.WORLDS[L.world] || Coop.WORLDS[0], tag = (L.world + 1) + '-' + (L.no + 1);
    if (city) bgCity(g, cam); else if (snow) bgSnow(g, cam); else if (volc) bgVolcano(g, cam); else if (sky) bgSky(g, cam); else if (space) bgSpace(g, cam); else if (candy) bgCandy(g, cam); else if (haunt) bgHaunt(g, cam); else if (sea) bgSea(g, cam); else if (desert) bgDesert(g, cam); else bgForest(g, cam);
    // 승강기 · 곤돌라 줄 (지형 뒤에 그린다)
    if (s) L.ents.forEach((e, i) => {
      const v = CV.ve[i]; if (e.k !== 'lift' || !v) return;
      const x = v.x - cam, vert = e.y0 !== e.y1;
      if (e.need === 'swing') {   // 샹들리에 사슬: 천장 고리 → 가운데 고리 → 막대 양 끝
        const px = e.px - cam, hx = x + e.w / 2, hy = v.y - 46;
        g.strokeStyle = '#8C7A5A'; g.lineWidth = 4; g.setLineDash([7, 4]); g.beginPath(); g.moveTo(px, 0); g.lineTo(px, e.py); g.lineTo(hx, hy); g.stroke(); g.setLineDash([]);
        g.lineWidth = 3; g.beginPath(); g.moveTo(x + 8, v.y); g.lineTo(hx, hy); g.lineTo(x + e.w - 8, v.y); g.stroke();
        g.fillStyle = '#E8C25A'; g.strokeStyle = OL; g.lineWidth = 3; ell(g, px, e.py, 8, 8); g.fill(); g.stroke(); ell(g, hx, hy, 7, 7); g.fill(); g.stroke();
        return;
      }
      if (sky || space || (!city && !vert) || e.need === 'cap') return;   // 열기구는 줄 없이 떠 있다   // 숲의 뗏목 · 설산의 얼음배 · 화산의 돌은 물(용암)에 떠 있다
      g.strokeStyle = city ? '#4A5578' : snow ? '#5E7FA6' : volc ? '#5E4954' : '#5DAA4A'; g.lineWidth = city ? 4 : 5; g.lineCap = 'round';
      if ((snow || volc) && e.x0 !== e.x1) {     // 케이블카 · 쇠바구니: 비스듬한 줄을 따라 오르내린다
        const up = 170, ax = e.x0 + e.w / 2 - cam, ay = e.y0 - up, bx = e.x1 + e.w / 2 - cam, by = e.y1 - up, len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
        const px0 = ax - ux * 70, py0 = ay - uy * 70, px1 = bx + ux * 70, py1 = by + uy * 70;
        const pyl = volc ? '#9AA3B5' : '#6F93B8';
        g.fillStyle = pyl; g.strokeStyle = OL; g.lineWidth = 4;
        for (const [qx, qy] of [[px0, py0], [px1, py1]]) { g.beginPath(); g.moveTo(qx - 9, H); g.lineTo(qx - 5, qy - 4); g.lineTo(qx + 5, qy - 4); g.lineTo(qx + 9, H); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#FF6B6B'; rr(g, qx - 15, qy - 14, 30, 12, 5); g.fill(); g.stroke(); g.fillStyle = pyl; }
        g.strokeStyle = volc ? '#4B3A47' : '#4A6588'; g.lineWidth = 5; g.beginPath(); g.moveTo(px0, py0); g.lineTo(px1, py1); g.stroke();
        const gx = x + e.w / 2, gy = v.y - up;
        g.lineWidth = 4; g.beginPath(); g.moveTo(x + 12, v.y); g.lineTo(gx, gy); g.lineTo(x + e.w - 12, v.y); g.stroke();
        g.fillStyle = '#FFD93B'; g.strokeStyle = OL; g.lineWidth = 3; ell(g, gx, gy, 9, 9); g.fill(); g.stroke();
      } else if (vert) { g.beginPath(); g.moveTo(x + 10, v.y); g.lineTo(x + 10, 0); g.moveTo(x + e.w - 10, v.y); g.lineTo(x + e.w - 10, 0); g.stroke(); }
      else {
        const ry = e.y0 - 190, rx0 = e.x0 - cam - 30, rx1 = e.x1 + e.w - cam + 30;
        g.lineWidth = 6; g.beginPath(); g.moveTo(rx0, ry); g.lineTo(rx1, ry); g.stroke();
        g.lineWidth = 4; g.beginPath(); g.moveTo(x + 14, v.y); g.lineTo(x + e.w / 2, ry); g.lineTo(x + e.w - 14, v.y); g.stroke();
        g.fillStyle = '#4A5578'; ell(g, x + e.w / 2, ry, 8, 8); g.fill();
      }
    });
    if (space) L.ents.forEach(e => { if (e.k === 'lowg') drawLowg(g, e, cam); });
    g.drawImage(CV.layer, -cam, 0);
    if (sea && s) L.ents.forEach((e, i) => { if (e.k === 'pool') drawSea(g, L, e, i, s.e[i], null, cam, 0); });   // 짙은 바닷물 (친구들 뒤)
    if (volc) {
      // 일렁이는 용암 윗면과 보글보글 거품
      const GR = Coop.GROUND, t0 = Math.max(0, Math.floor(cam / T)), t1 = Math.min(L.w - 1, t0 + Math.ceil(W / T) + 1);
      for (let tx = t0; tx <= t1; tx++) {
        if (L.tiles[GR][tx] !== 2) continue;
        const px = tx * T - cam, c = CV.t * 0.012 + hsh(tx, 5), ph = c % 1;
        g.fillStyle = '#FFE36B'; for (let k = 0; k < 4; k++) g.fillRect(px + k * 12, GR * T + 19 + Math.sin(CV.t * 0.06 + (tx * 4 + k) * 0.55) * 1.6, 12, 3);
        g.fillStyle = 'rgba(255,240,170,' + (0.9 * (1 - ph)).toFixed(2) + ')'; g.beginPath(); g.arc(px + 8 + hsh(tx, Math.floor(c)) * 32, GR * T + 38 - ph * 8, 2 + ph * 5, 0, TAU); g.fill();
      }
      if (s) L.ents.forEach((e, i) => { if (e.k === 'vent') drawVent(g, e, s.e[i], i, cam); });
    }
    if (sky && s) L.ents.forEach((e, i) => { if (e.k === 'wind') drawWind(g, e, s.e[i], cam); else if (e.k === 'cloud') drawPuff(g, e, s.e[i], cam); });
    if (haunt && s) L.ents.forEach((e, i) => { if (e.k === 'pull') drawPull(g, e, s.e[i], cam); });
    if (candy && s) { let jk = 0; L.ents.forEach((e, i) => { if (e.k === 'goo') drawGoo(g, e, cam); else if (e.k === 'belt') drawBelt(g, e, s.e[i], cam); else if (e.k === 'jelly') drawJelly(g, e, s.e[i], jk++, cam); }); }
    const nameOf = {}, ciOf = {};
    if (r) for (const p of r.players) { nameOf[p.id] = p.name; ciOf[p.id] = pci(p); }
    // 장치
    if (s) L.ents.forEach((e, i) => {
      const d = s.e[i], v = CV.ve[i];
      g.lineWidth = 4; g.strokeStyle = OL; g.lineJoin = 'round';
      if (e.k === 'plate') {
        const x = e.x - cam, y = e.y + 8;
        if (haunt) drawLamp(g, e, d, cam);
        g.fillStyle = desert ? '#9C6A3A' : sea ? '#3E8FB0' : haunt ? '#7A5A9E' : candy ? '#C0567F' : space ? '#5E5A8C' : sky ? '#8E9BD8' : city ? '#5C6686' : snow ? '#6F93B8' : volc ? '#6A5560' : '#8D5A36'; rr(g, x - 2, y - 6, e.w + 4, 8, 3); g.fill(); g.stroke();
        g.fillStyle = d ? cbG('#2fd16b') : '#FF5D5D'; rr(g, x + 5, y - (d ? 9 : 16), e.w - 10, d ? 5 : 12, 4); g.fill(); g.stroke();
      } else if (e.k === 'tele') {
        drawPortal(g, e, d, L.ents.filter(o => o.k === 'tele').indexOf(e), cam);
      } else if (e.k === 'gate' && e.ph) {
        drawPhantom(g, e, d, cam);
      } else if (e.k === 'gate') {
        const x = e.x - cam, h = e.H * (1 - d / 20);
        g.fillStyle = desert ? '#9C6A3A' : candy ? '#C0567F' : space ? '#5E5A8C' : city ? '#4A5578' : snow ? '#6F93B8' : volc ? '#6A5560' : '#8D5A36'; rr(g, x - 4, e.y - 8, e.w + 8, 14, 5); g.fill(); g.stroke();
        if (h > 2 && snow) {          // 얼음 벽
          g.fillStyle = '#BEE6FF'; rr(g, x + 3, e.y, e.w - 6, h, 6); g.fill(); g.stroke();
          g.save(); g.beginPath(); g.rect(x + 5, e.y + 2, e.w - 10, Math.max(0, h - 4)); g.clip();
          g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 4; g.lineCap = 'round';
          for (let yy = e.y + 10; yy < e.y + h + 20; yy += 34) { g.beginPath(); g.moveTo(x + 12, yy + 16); g.lineTo(x + 26, yy); g.moveTo(x + 24, yy + 22); g.lineTo(x + 34, yy + 10); g.stroke(); }
          g.restore(); g.strokeStyle = OL; g.lineWidth = 4; g.lineCap = 'butt';
        } else if (h > 2 && desert) { // 사암 돌문 (해 무늬 새김)
          g.fillStyle = '#D9A55E'; rr(g, x + 3, e.y, e.w - 6, h, 4); g.fill(); g.stroke();
          g.save(); g.beginPath(); g.rect(x + 5, e.y + 2, e.w - 10, Math.max(0, h - 4)); g.clip();
          g.fillStyle = 'rgba(120,70,30,.3)'; for (let yy = e.y + 30; yy < e.y + h; yy += 48) g.fillRect(x + 5, yy, e.w - 10, 3);
          g.strokeStyle = 'rgba(120,70,30,.55)'; g.lineWidth = 3; for (let yy = e.y + 14; yy < e.y + h - 10; yy += 96) { g.beginPath(); g.arc(x + e.w / 2, yy + 20, 7, 0, TAU); g.stroke(); for (let k = 0; k < 8; k++) { const a = k * TAU / 8; g.beginPath(); g.moveTo(x + e.w / 2 + Math.cos(a) * 10, yy + 20 + Math.sin(a) * 10); g.lineTo(x + e.w / 2 + Math.cos(a) * 14, yy + 20 + Math.sin(a) * 14); g.stroke(); } }
          g.restore(); g.strokeStyle = OL; g.lineWidth = 4;
        } else if (h > 2 && candy) {  // 지팡이 사탕 울타리
          for (const bx of [x + 4, x + e.w - 18]) {
            g.fillStyle = '#fff'; rr(g, bx, e.y, 14, h, 6); g.fill(); g.stroke();
            g.save(); g.beginPath(); g.rect(bx + 2, e.y + 2, 10, Math.max(0, h - 4)); g.clip(); g.strokeStyle = '#FF5D73'; g.lineWidth = 5;
            for (let yy = e.y - 10; yy < e.y + h + 10; yy += 16) { g.beginPath(); g.moveTo(bx, yy + 10); g.lineTo(bx + 14, yy); g.stroke(); }
            g.restore(); g.strokeStyle = OL; g.lineWidth = 4;
          }
          g.fillStyle = '#FF9EC4'; for (let yy = e.y + 16; yy < e.y + h - 8; yy += 30) { rr(g, x + 16, yy, e.w - 32, 8, 4); g.fill(); g.lineWidth = 2.5; g.stroke(); g.lineWidth = 4; }
        } else if (h > 2 && space) {  // 레이저 울타리
          g.fillStyle = '#9C95C8'; rr(g, x + 2, e.y, 10, h, 4); g.fill(); g.stroke(); rr(g, x + e.w - 12, e.y, 10, h, 4); g.fill(); g.stroke();
          for (let yy = e.y + 10; yy < e.y + h - 4; yy += 14) { const a = 0.55 + 0.35 * Math.sin(CV.t * 0.3 + yy * 0.1); g.fillStyle = 'rgba(255,80,140,' + a.toFixed(2) + ')'; g.fillRect(x + 12, yy, e.w - 24, 5); g.fillStyle = 'rgba(255,225,240,' + a.toFixed(2) + ')'; g.fillRect(x + 12, yy + 1.5, e.w - 24, 2); }
        } else if (h > 2 && city) {   // 셔터
          g.fillStyle = '#BCC5D8'; rr(g, x + 4, e.y, e.w - 8, h, 4); g.fill(); g.stroke();
          g.fillStyle = 'rgba(59,42,74,.26)'; for (let yy = e.y + 9; yy < e.y + h - 12; yy += 12) g.fillRect(x + 7, yy, e.w - 14, 3);
          if (h > 16) { g.fillStyle = '#FFD93B'; g.fillRect(x + 6, e.y + h - 11, e.w - 12, 8); g.fillStyle = OL; for (let xx = x + 8; xx < x + e.w - 12; xx += 12) g.fillRect(xx, e.y + h - 11, 6, 8); }
        } else if (h > 2) {           // 통나무 울타리
          g.fillStyle = '#C2884F'; rr(g, x + 4, e.y, e.w - 8, h, 8); g.fill(); g.stroke();
          g.fillStyle = 'rgba(110,62,26,.4)'; for (let yy = e.y + 20; yy < e.y + h - 6; yy += 24) g.fillRect(x + 6, yy, e.w - 12, 4);
          g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 10, e.y + 6, 5, Math.max(0, h - 14));
          if (h > 30) { g.fillStyle = '#6DBE45'; ell(g, x + e.w - 12, e.y + 14, 8, 5, -0.6); g.fill(); g.lineWidth = 2.5; g.stroke(); g.lineWidth = 4; }
        }
      } else if (e.k === 'box' && v) {
        const x = v.x - cam, y = v.y;
        if (snow) {                   // 얼음 블록
          g.fillStyle = '#BFE6FF'; rr(g, x, y, e.w, e.h, 10); g.fill(); g.stroke();
          g.fillStyle = '#DFF4FF'; rr(g, x + 10, y + 16, e.w - 20, e.h - 28, 6); g.fill();
          g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 20, y + 52); g.lineTo(x + 42, y + 28); g.moveTo(x + 36, y + 62); g.lineTo(x + 48, y + 49); g.stroke();
          g.strokeStyle = OL; g.lineWidth = 3; g.lineCap = 'butt'; g.fillStyle = '#fff';
          g.beginPath(); g.moveTo(x + 2, y + 8); g.lineTo(x + 2, y + 2); g.lineTo(x + e.w - 2, y + 2); g.lineTo(x + e.w - 2, y + 8); g.arc(x + e.w - 16, y + 8, 14, 0, Math.PI); g.arc(x + e.w / 2, y + 8, 18, 0, Math.PI); g.arc(x + 16, y + 8, 14, 0, Math.PI); g.closePath(); g.fill(); g.stroke();
        } else if (volc) {            // 바위
          g.fillStyle = '#A9939E'; rr(g, x, y, e.w, e.h, 26); g.fill(); g.stroke();
          g.fillStyle = '#C4B2BC'; rr(g, x + 14, y + 9, e.w - 42, 18, 9); g.fill();
          g.fillStyle = 'rgba(59,42,74,.2)'; rr(g, x + 10, y + e.h - 30, e.w - 20, 20, 10); g.fill();
          g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 62, y + 30); g.lineTo(x + 50, y + 46); g.lineTo(x + 62, y + 60); g.moveTo(x + 24, y + 50); g.lineTo(x + 33, y + 63); g.stroke(); g.lineCap = 'butt';
        } else if (candy) {           // 리본 묶은 사탕 선물 상자
          g.fillStyle = '#FF8FB8'; rr(g, x, y, e.w, e.h, 10); g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 4; k++) { ell(g, x + 14 + k * 22, y + 20 + (k % 2) * 46, 4, 4); g.fill(); }
          g.fillStyle = '#FFE066'; g.fillRect(x + e.w / 2 - 8, y + 2, 16, e.h - 4); g.fillRect(x + 2, y + e.h / 2 - 8, e.w - 4, 16);
          g.lineWidth = 3; g.strokeRect(x + e.w / 2 - 8, y + 2, 16, e.h - 4);
          g.fillStyle = '#FFE066'; for (const q of [-1, 1]) { g.beginPath(); g.ellipse(x + e.w / 2 + q * 13, y - 4, 13, 8, q * 0.5, 0, TAU); g.fill(); g.stroke(); }
          ell(g, x + e.w / 2, y - 2, 6, 6); g.fill(); g.stroke();
        } else if (city) {            // 택배 상자
          g.fillStyle = '#E6BC84'; rr(g, x, y, e.w, e.h, 8); g.fill(); g.stroke();
          g.fillStyle = '#F7E6BC'; g.fillRect(x + e.w / 2 - 11, y + 2, 22, e.h - 4); g.fillStyle = 'rgba(59,42,74,.18)'; g.fillRect(x + e.w / 2 - 11, y + 2, 2, e.h - 4); g.fillRect(x + e.w / 2 + 9, y + 2, 2, e.h - 4);
          g.fillStyle = '#fff'; g.lineWidth = 2.5; rr(g, x + e.w - 36, y + e.h - 30, 28, 20, 3); g.fill(); g.stroke();
          g.fillStyle = OL; g.fillRect(x + e.w - 32, y + e.h - 25, 20, 3); g.fillRect(x + e.w - 32, y + e.h - 19, 13, 3);
          g.fillStyle = '#E2574C'; g.beginPath(); g.moveTo(x + 14, y + 26); g.lineTo(x + 22, y + 12); g.lineTo(x + 30, y + 26); g.closePath(); g.fill(); g.fillRect(x + 19, y + 26, 6, 9);
        } else {
          g.fillStyle = '#E0A866'; rr(g, x, y, e.w, e.h, 10); g.fill(); g.stroke();
          g.fillStyle = '#C98B4A'; g.fillRect(x + 8, y + 8, e.w - 16, 10); g.fillRect(x + 8, y + e.h - 18, e.w - 16, 10);
          g.lineWidth = 3; g.beginPath(); g.moveTo(x + 10, y + 20); g.lineTo(x + e.w - 10, y + e.h - 20); g.moveTo(x + e.w - 10, y + 20); g.lineTo(x + 10, y + e.h - 20); g.stroke();
        }
        g.lineWidth = 4;
        const ok = d[2] >= d[3];
        if (!candy) {   // 사탕 상자는 컨베이어가 옮겨서 미는 인원을 적지 않는다
        g.fillStyle = ok ? cbG('#2fd16b') : '#fff'; rr(g, x + e.w / 2 - 46, y - 40, 92, 32, 14); g.fill(); g.lineWidth = 3; g.stroke();
        txt(g, d[2] + ' / ' + d[3] + '명', x + e.w / 2, y - 23, 20, OL, 'center');
        }
      } else if (e.k === 'lift' && v) {
        const x = v.x - cam, y = v.y, cap = e.need === 'cap', ok = cap ? d[2] > d[3] : d[2] >= d[3];
        if (e.need === 'swing') drawChand(g, x, y, e);
        else if (sky) drawBalloon(g, x, y, e);
        else if (space) {             // 왕복 우주선 (납작한 비행접시)
          const c = x + e.w / 2;
          g.fillStyle = 'rgba(127,230,255,.22)'; g.beginPath(); g.moveTo(c - 16, y + e.h + 12); g.lineTo(c + 16, y + e.h + 12); g.lineTo(c + 30, y + e.h + 46); g.lineTo(c - 30, y + e.h + 46); g.closePath(); g.fill();
          g.fillStyle = '#7C76B0'; g.beginPath(); g.ellipse(c, y + e.h - 2, e.w / 2 - 8, 17, 0, 0, Math.PI); g.closePath(); g.fill(); g.stroke();
          g.fillStyle = '#D9DCEF'; rr(g, x, y, e.w, e.h, 9); g.fill(); g.stroke();
          for (let xx = 14, j = 0; xx < e.w - 8; xx += 26, j++) { g.fillStyle = (Math.floor(CV.t / 12) + j) % 2 ? '#FFD93B' : '#7FE6FF'; ell(g, x + xx, y + e.h / 2, 4, 4); g.fill(); }
        }
        else if (volc && (cap || e.y0 === e.y1)) {   // 용암에 뜬 돌 (정원이 있다) · 다 같이 타는 돌배
          const sh = cap && ok ? Math.sin(CV.t * 0.9) * 2 : 0, ly = Coop.GROUND * T + 21;
          g.fillStyle = '#8C7480'; rr(g, x + sh, y, e.w, 30, 9); g.fill(); g.stroke();
          g.fillStyle = '#C4B2BC'; rr(g, x + sh + 5, y + 3, e.w - 10, 8, 4); g.fill();
          if (!cap) { g.fillStyle = OL; for (let xx = 22; xx < e.w - 14; xx += 40) { ell(g, x + xx, y + 18, 3, 3); g.fill(); } }
          if (y + 30 > ly) { g.fillStyle = 'rgba(255,138,43,.72)'; g.fillRect(x + sh - 2, Math.max(y - 2, ly), e.w + 4, y + 32 - Math.max(y - 2, ly)); g.fillStyle = '#FFE36B'; g.fillRect(x + sh - 2, Math.max(y - 2, ly) - 1, e.w + 4, 3); }   // 용암에 잠긴 부분
        } else if (volc && e.x0 !== e.x1) {   // 쇠바구니 바닥
          g.fillStyle = '#9AA3B5'; rr(g, x, y, e.w, e.h, 8); g.fill(); g.stroke();
          g.fillStyle = '#FFD93B'; for (let xx = 12; xx < e.w - 18; xx += 30) g.fillRect(x + xx, y + 7, 15, 6);
          g.fillStyle = '#FF8A3B'; ell(g, x + 12, y, 6, 6); g.fill(); g.lineWidth = 3; g.stroke(); ell(g, x + e.w - 12, y, 6, 6); g.fill(); g.stroke(); g.lineWidth = 4;
        } else if (volc) {            // 쇠사슬 승강기 (철판)
          g.fillStyle = '#9AA3B5'; rr(g, x, y, e.w, e.h, 7); g.fill(); g.stroke();
          g.fillStyle = OL; for (let xx = 12; xx < e.w - 6; xx += 24) { ell(g, x + xx, y + e.h / 2, 2.5, 2.5); g.fill(); }
        } else if (snow && e.y0 === e.y1) {  // 얼음배 (물에 뜬 얼음판)
          g.fillStyle = '#A9D6F5'; rr(g, x, y + 2, e.w, e.h, 9); g.fill(); g.stroke();
          g.fillStyle = '#fff'; rr(g, x, y - 2, e.w, 13, 6); g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,255,255,.7)'; for (let xx = 22; xx < e.w - 16; xx += 44) g.fillRect(x + xx, y + 14, 14, 3);
        } else if (snow && e.x0 !== e.x1) {   // 케이블카 바닥
          g.fillStyle = '#FF7B6B'; rr(g, x, y, e.w, e.h, 8); g.fill(); g.stroke();
          g.fillStyle = '#fff'; g.fillRect(x + 6, y + 7, e.w - 12, 5);
          g.fillStyle = '#FFD93B'; ell(g, x + 12, y, 6, 6); g.fill(); g.lineWidth = 3; g.stroke(); ell(g, x + e.w - 12, y, 6, 6); g.fill(); g.stroke(); g.lineWidth = 4;
        } else if (snow) {            // 얼음 승강기
          g.fillStyle = '#A9D6F5'; rr(g, x, y, e.w, e.h, 7); g.fill(); g.stroke();
          g.fillStyle = '#fff'; rr(g, x + 3, y - 3, e.w - 6, 9, 4); g.fill(); g.lineWidth = 3; g.stroke(); g.lineWidth = 4;
        } else if (city) {            // 곤돌라 · 승강기 (철판)
          g.fillStyle = '#FFD93B'; rr(g, x, y, e.w, e.h, 8); g.fill(); g.stroke();
          g.fillStyle = OL; for (let xx = 14; xx < e.w - 10; xx += 30) { g.beginPath(); g.moveTo(x + xx, y + 3); g.lineTo(x + xx + 10, y + 3); g.lineTo(x + xx + 2, y + e.h - 3); g.lineTo(x + xx - 8, y + e.h - 3); g.closePath(); g.fill(); }
        } else if (e.y0 === e.y1) {   // 통나무 뗏목
          const nl = Math.round(e.w / 24), lw = e.w / nl;
          for (let k = 0; k < nl; k++) { g.fillStyle = '#C2884F'; ell(g, x + lw * (k + 0.5), y + 10, lw / 2 - 0.5, 10.5); g.fill(); g.lineWidth = 3; g.stroke(); g.fillStyle = '#E8BE8A'; ell(g, x + lw * (k + 0.5), y + 10, lw / 2 - 5.5, 5); g.fill(); }
          g.lineWidth = 4;
        } else {                      // 덩굴 승강기 (나무 판)
          g.fillStyle = '#C2884F'; rr(g, x, y, e.w, e.h, 7); g.fill(); g.stroke();
          g.fillStyle = 'rgba(110,62,26,.4)'; for (let xx = 36; xx < e.w - 10; xx += 36) g.fillRect(x + xx, y + 3, 3, e.h - 6);
          g.fillStyle = '#6DBE45'; ell(g, x + 10, y + 2, 9, 5, 0.5); g.fill(); ell(g, x + e.w - 10, y + 2, 9, 5, -0.5); g.fill();
        }
        const lyy = y + e.h + (volc && (cap || e.y0 === e.y1) ? 18 : sky ? 22 : 6);   // 돌은 두꺼워서 조금 더 아래에 적는다
        if (e.need !== 'auto' && e.need !== 'swing') {      // 왕복 우주선 · 샹들리에는 혼자 오가서 인원을 적지 않는다
          g.fillStyle = cap ? (ok ? '#FF6B6B' : d[2] === d[3] ? '#FFD93B' : '#fff') : ok ? cbG('#2fd16b') : '#fff'; rr(g, x + e.w / 2 - 48, lyy, 96, 30, 13); g.fill(); g.lineWidth = 3; g.stroke();
          txt(g, d[2] + ' / ' + d[3] + '명', x + e.w / 2, lyy + 16, 20, cap && ok ? '#fff' : OL, 'center');
        }
      } else if (e.k === 'door') {
        const x = e.x - cam, y = e.y, open = d[0];
        g.fillStyle = desert ? '#9C6A3A' : sea ? '#2F7FA0' : haunt ? '#4B3866' : candy ? '#B9763F' : space ? '#5E5A8C' : sky ? '#8E9BD8' : city ? '#4A5578' : snow ? '#6F93B8' : volc ? '#6A5560' : '#8D5A36'; rr(g, x - 8, y - 10, e.w + 16, e.h + 10, 12); g.fill(); g.stroke();
        if (candy) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); for (let xx = x - 4; xx <= x + e.w + 4; xx += 8) g.lineTo(xx, y - 4 + ((xx - x) / 8 % 2 ? 4 : 0)); g.stroke(); g.strokeStyle = OL; g.lineWidth = 4; }   // 생강 쿠키 문틀의 하얀 아이싱
        if (snow || sky) { g.fillStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 9, y - 6); g.lineTo(x - 9, y - 12); g.arc(x + 4, y - 12, 12, Math.PI, 0); g.arc(x + e.w / 2, y - 14, 14, Math.PI, 0); g.arc(x + e.w - 4, y - 12, 12, Math.PI, 0); g.lineTo(x + e.w + 9, y - 6); g.closePath(); g.fill(); g.stroke(); g.lineWidth = 4; }
        g.fillStyle = open ? '#2a1f38' : desert ? '#F2C46B' : sea ? '#FFE08A' : haunt ? '#8E6BB8' : candy ? '#FF9EC4' : space ? '#9EE7FF' : sky ? '#FFC2DA' : city ? '#8FD0E8' : snow ? '#F0A35E' : volc ? '#E8875A' : '#C98B5E'; rr(g, x, y, e.w, e.h, 8); g.fill(); g.stroke();
        if (city && !open) { g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(x + 8, y + 34); g.lineTo(x + 26, y + 10); g.lineTo(x + 34, y + 10); g.lineTo(x + 8, y + 46); g.closePath(); g.fill(); }
        if (open) { g.fillStyle = 'rgba(255,217,59,.35)'; g.fillRect(x + 6, y + 8, e.w - 12, e.h - 10); star(g, x + e.w / 2, y + 30, 10 + Math.sin(CV.t * 0.1) * 2, '#FFD93B', CV.t * 0.03); }
        else { g.fillStyle = '#FFD93B'; ell(g, x + e.w / 2, y + 50, 9, 9); g.fill(); g.lineWidth = 3; g.stroke(); g.fillStyle = OL; ell(g, x + e.w / 2, y + 50, 3, 3); g.fill(); g.fillRect(x + e.w / 2 - 2, y + 50, 4, 9); }
        const act = s.p.length;
        const hi = y - 48 < 70, lx = hi ? x - 58 : x + e.w / 2, ly = hi ? y + 8 : y - 48;   // 문이 화면 맨 위에 있으면 위쪽 버튼에 가리지 않게 문 왼쪽에 적는다
        g.fillStyle = '#fff'; rr(g, lx - 44, ly, 88, 30, 13); g.fill(); g.lineWidth = 3; g.stroke();
        txt(g, '🚪 ' + d[1] + ' / ' + act, lx, ly + 16, 19, OL, 'center');
        if (!hi) { const inn = s.p.filter(q => q[3] & 8).slice(0, 12); inn.forEach((q, k) => { const row = k / 6 | 0, cnt = Math.min(6, inn.length - row * 6); drawChar(g, lx + (k % 6 - (cnt - 1) / 2) * 27, ly - 3 - row * 30 - Math.abs(Math.sin(CV.t * 0.12 + k)) * 5, ciOf[q[0]] | 0, { s: 0.36, face: 'h' }); }); }   // 먼저 도착한 친구들이 문 위에서 응원한다
      }
    });
    // 모험 대결: 상대 팀은 지금 어디쯤인지 흐린 그림자로 (부딪히지 않는다)
    if (s && CV.gh) for (const q of CV.gh) {
      const v = CV.gv[q[0]] || (CV.gv[q[0]] = { x: q[1], y: q[2] }); if (Math.abs(q[1] - v.x) > 160 || Math.abs(q[2] - v.y) > 160) { v.x = q[1]; v.y = q[2]; } else { v.x += (q[1] - v.x) * 0.4; v.y += (q[2] - v.y) * 0.4; }
      const x = v.x + PW / 2 - cam; if (q[3] & 12 || x < -60 || x > W + 60) continue; drawChar(g, x, v.y + PH + 1, ciOf[q[0]] | 0, { s: 0.7, flip: !(q[3] & 1), run: (q[3] & 32) && (q[3] & 2) ? CV.t * 0.5 : null, alpha: 0.28 });
    }
    // 친구들 → 나 (내 캐릭터가 맨 앞)
    if (s) {
      const list = s.p.slice().sort((a, b) => (a[0] === Net.id) - (b[0] === Net.id));
      for (const q of list) {
        const v = CV.vis[q[0]], f = q[3]; if (!v || (f & 12)) continue;
        const x = v.x + PW / 2 - cam, mine = q[0] === Net.id, ci = ciOf[q[0]] | 0;
        if (x < -80 || x > W + 80) continue;
        drawChar(g, x, v.y + PH + 1, ci, { s: 0.7, flip: !(f & 1), run: (f & 32) && (f & 2) ? CV.t * 0.5 : null, face: (f & 2) ? 'n' : 'h' });
        if (mine) { txt(g, '▼', x, v.y - 34 + Math.sin(CV.t * 0.15) * 3, 22, '#FFD93B', 'center', OL, 5); }
        else nameTag(g, x, v.y - 24, nameOf[q[0]] || '', charOf(ci).col);
      }
      L.ents.forEach((e, i) => { if (e.k === 'key' && !s.e[i][3] && CV.ve[i]) drawKey(g, CV.ve[i].x - cam, CV.ve[i].y + (s.e[i][2] ? 0 : Math.sin(CV.t * 0.1) * 4)); });
    }
    if (sea && s) {   // 게 · 해파리 → 그 위로 반투명 바닷물 (헤엄치는 친구도 물에 잠겨 보인다)
      L.ents.forEach((e, i) => { if (e.k === 'ghost') drawSeaGhost(g, e, i, cam); });
      const fls = L.ents.map((e, i) => e.k === 'flow' ? { e, i } : null).filter(Boolean);
      L.ents.forEach((e, i) => { if (e.k !== 'pool') return; const f = fls.find(o => o.e.x < e.x + e.w && o.e.x + o.e.w > e.x); drawSea(g, L, e, i, s.e[i], f ? { dir: f.e.dir, on: s.e[f.i] } : null, cam, 1); });
    }
    if (desert && s) {   // 굴러오는 바위 → 모래늪 (빠진 친구를 덮는다) → 모래바람
      L.ents.forEach((e, i) => { if (e.k === 'rock') drawRock(g, e, s.e[i], i, cam); });
      L.ents.forEach(e => { if (e.k === 'qs') drawQS(g, e, cam); });
      L.ents.forEach((e, i) => { if (e.k === 'storm') drawStorm(g, e, s.e[i], cam); });
      const sm = L.ents.findIndex(e => e.k === 'storm'), me = mv;
      if (sm >= 0 && s.e[sm] && me && me.x + PW > L.ents[sm].x - 300 && me.x < L.ents[sm].x + L.ents[sm].w) {
        const m = s.e[sm] === 2 ? '🌪️ 모래바람! 바위나 친구 뒤에 숨어요' : '🌪️ 곧 모래바람이 불어요!';
        g.font = '24px ' + FONT; const w = g.measureText(m).width + 40; g.fillStyle = s.e[sm] === 2 ? 'rgba(156,106,58,.92)' : 'rgba(255,255,255,.92)'; rr(g, 640 - w / 2, CV.race ? 106 : 92, w, 40, 18); g.fill(); g.lineWidth = 3; g.strokeStyle = OL; g.stroke();
        txt(g, m, 640, CV.race ? 127 : 113, 24, s.e[sm] === 2 ? '#fff' : OL, 'center');
      }
    }
    if (haunt && s) { darkness(g, L, s, cam); L.ents.forEach((e, i) => { if (e.k === 'ghost') drawGhost(g, e, s.e[i], i, cam); }); }   // 어둠 위로 유령이 비친다
    if (snow) flakes(g, cam, 26, 1, 3.2, 0.85, 91);   // 앞에 날리는 눈
    if (volc) embers(g, cam, 16, 1, 3, 0.9, 151);     // 앞에 날리는 불티
    if (CV.mute) return;   // 나눠 보기에서는 세계만
    FX.draw(g);
    // 화면 밖 친구 표시
    if (s && mv) for (const q of s.p) {
      const v = CV.vis[q[0]]; if (!v || q[0] === Net.id || (q[3] & 12)) continue;
      const x = v.x + PW / 2 - cam;
      if (x < -20 || x > W + 20) { const left = x < 0, ax = left ? 34 : W - 34, ay = clamp(v.y, 150, 560); g.globalAlpha = 0.85; drawChar(g, ax, ay + 20, ciOf[q[0]] | 0, { s: 0.5 }); txt(g, left ? '◀' : '▶', ax + (left ? -22 : 22), ay, 20, '#fff', 'center', OL, 5); g.globalAlpha = 1; }
    }
    const since = performance.now() - CV.startAt;
    if (s && own && (own.f & 4)) txt(g, '아이쿠! 곧 다시 시작해요', 640, 300, 44, '#FF8A8A', 'center', OL);
    if (s && own && (own.f & 8) && !CV.clear) txt(g, '도착! 친구들을 응원해 주세요', 640, 300, 44, '#FFD93B', 'center', OL);
    // 상황판
    if (!CV.race) {
    const ms = CV.base + (s ? s.tk * 1000 / 60 + (CV.clear ? 0 : Math.min(600, performance.now() - (CV.snapAt || 0))) : 0);
    g.fillStyle = 'rgba(59,42,74,.84)'; rr(g, 16, 14, 372, 74, 22); g.fill();
    txt(g, WD.icon + ' ' + WD.name + ' ' + tag + ' · ' + CV.name, 34, 35, 20, '#FFE9A8', 'left');
    txt(g, fmtTime(ms), 34, 64, 34, '#fff', 'left');
    txt(g, (CV.stage - (CV.from | 0) + 1) + ' / ' + CV.of + ' · 아이쿠 ' + (s ? s.d : 0) + '번', 370, 66, 19, '#C9B8E8', 'right');
    }
    if (!CV.race || own && since < 22000) {
    g.font = '22px ' + FONT; const hw = Math.min(1180, g.measureText(CV.hint).width + 44);
    g.globalAlpha = since < 9000 ? 1 : 0.7;
    g.fillStyle = 'rgba(255,255,255,.92)'; rr(g, 640 - hw / 2, 660, hw, 40, 18); g.fill(); g.lineWidth = 3; g.strokeStyle = OL; g.stroke();
    txt(g, '💡 ' + CV.hint, 640, 681, 22, OL, 'center');
    g.globalAlpha = 1;
    }
    if (since < 2600 && !CV.race) {
      txt(g, WD.icon + ' ' + (L.world + 1) + '테마 · ' + WD.name, 640, 172, 42, '#fff', 'center', OL, 10);
      txt(g, 'STAGE ' + tag, 640, 256, 96, '#FFD93B', 'center', OL, 20); txt(g, CV.name, 640, 344, 54, '#fff', 'center', OL, 12);
      teamLine(g, 478, since < 2200 ? 1 : (2600 - since) / 400);
    }
    if (CV.clear) {
      const k = Math.min(1, (performance.now() - CV.clearAt) / 250);
      g.fillStyle = 'rgba(59,42,74,.35)'; g.fillRect(0, 0, W, H);
      const wEnd = !CV.clear.last && L.no === WD.n - 1, nx = Coop.WORLDS[L.world + 1];
      txt(g, CV.clear.last ? (CV.ct ? WD.name + ' 테마 클리어!' : '모험 성공!') : wEnd ? WD.name + ' 테마 클리어!' : 'STAGE CLEAR!', 640, 290, (wEnd ? 60 : 70) + 50 * k, '#FFD93B', 'center', OL, 22);
      txt(g, '이번 스테이지 ' + fmtTime(CV.clear.ms) + ' · 전체 ' + fmtTime(CV.clear.total), 640, 390, 36, '#fff', 'center', OL);
      teamLine(g, wEnd && nx ? 590 : 560, k);
      if (wEnd && nx) txt(g, '다음은 ' + nx.icon + ' ' + nx.name + ' 테마!', 640, 448, 34, '#FFE9A8', 'center', OL);
    }
  }

  // ── 모험 대결 (raceui.js) ──
  const race = makeRace({
    Net, me, pci, tnm, tch, isCrew, send, show, esc, fmtTime, charCanvas, openWorld, closeWorld, drawCoop, coopSnap, setInp, sendInp,
    useCV: c => { CV = c; }, mstate: v => v === undefined ? mstate : (mstate = v),
    clear() { clearTimeout(introTimer); clearTimeout(finalTimer); Play.stop(); FX.clear(); $('#mscore').classList.remove('on'); closeGPick(); closeCPick(); closeKPop(); closeWPop(); closeSPop(); }, closeChat: () => { if (chatOpen) closeChat(); },
  });

  // 협동: 방 친구들이 한 줄로 서서 폴짝폴짝
  function teamLine(g, y, a) {
    const ps = Net.room ? Net.room.players : [], gap = Math.min(96, 1000 / Math.max(1, ps.length)); g.save(); g.globalAlpha = clamp(a, 0, 1);
    ps.forEach((p, i) => { const x = 640 + (i - (ps.length - 1) / 2) * gap; drawChar(g, x, y - Math.abs(Math.sin(CV.t * 0.13 + i * 0.7)) * 16, pci(p), { s: 0.95, face: 'h' }); });
    g.restore();
  }
  // ── 버튼 ──
  // ───────── 방 채팅 ─────────
  const QUICK = ['ㅋㅋㅋ', '좋아!', '잠깐만!', '이쪽이야!', '점프!', '미안 ㅠㅠ', '한 번 더!'];
  const COMM_SCR = new Set(['lobby', 'pick', 'mround', 'mwait', 'mresult', 'final', 'cend', 'coop', 'rpick', 'rres', 'rend']);
  let chatHist = [], chatOpen = false, dockOn = false;   // dockOn: 대기실에서는 채팅창이 늘 보인다
  function chatNode(m, cls) {
    const d = document.createElement('div'); d.className = cls + (m.sys ? ' sys' : '');
    if (!m.sys) { const i = document.createElement('i'), f = faceCls(m.ci); if (f) i.className = f; else i.style.background = charOf(m.ci).body; d.appendChild(i); const b = document.createElement('b'); b.textContent = m.name; d.appendChild(b); }
    d.appendChild(document.createTextNode(m.msg));
    return d;
  }
  function renderHist() {
    const h = $('#chathist'); h.innerHTML = '';
    if (!chatHist.length) { const e = document.createElement('div'); e.className = 'e'; e.textContent = '아직 이야기가 없어요. 먼저 인사해 보세요!'; h.appendChild(e); }
    for (const m of chatHist) h.appendChild(chatNode(m, ''));
    h.scrollTop = h.scrollHeight;
  }
  function addChat(m) {
    chatHist.push(m); if (chatHist.length > 40) chatHist.shift();
    if (chatOpen || dockOn) { renderHist(); if (dockOn && !m.sys) S.tick(); return; }
    if (!$('#comm').classList.contains('on')) return;
    const log = $('#chatlog'), d = chatNode(m, 'm');
    log.appendChild(d); while (log.children.length > 4) log.firstChild.remove();
    setTimeout(() => d.remove(), 7000);
    if (!m.sys) S.tick();
  }
  function openChat() {
    if (!Net.room || chatOpen) return;
    if (dockOn) return $('#chat-in').focus();
    chatOpen = true; $('#chatlog').innerHTML = ''; renderHist();
    $('#chatpop').classList.add('on');
    held.l.clear(); held.r.clear(); held.j.clear(); setInp(0, 0, 0);
    Input.release();
    setTimeout(() => $('#chat-in').focus(), 0);
  }
  function closeChat() { chatOpen = false; if (!dockOn) $('#chatpop').classList.remove('on'); $('#chat-in').blur(); }
  function sendChat(text) {
    const s = String(text == null ? $('#chat-in').value : text).trim().slice(0, 80);
    if (text == null) $('#chat-in').value = '';
    if (s) { send({ t: 'chat', msg: s }); Ach.add('chats'); Ach.check(); }
    if (screen === 'coop' || screen === 'play' || !s) closeChat(); else $('#chat-in').focus();
  }
  function syncComm() {
    const inRoom = !!Net.room && (COMM_SCR.has(screen) || (screen === 'play' && Play.multi)), low = screen === 'lobby';
    for (const id of ['#comm', '#chatlog']) $(id).classList.toggle('low', low);
    $('#comm').classList.toggle('on', inRoom);
    const dock = inRoom && low;
    if (dock !== dockOn) {
      dockOn = dock; chatOpen = false; $('#chatpop').classList.toggle('dock', dock); $('#chatpop').classList.toggle('on', dock); $('#chatlog').innerHTML = '';
      if (dock) renderHist(); else { $('#chat-in').blur(); closeQR(); closeRoomPop(); }
    }
    if (!inRoom) { closeChat(); $('#chatlog').innerHTML = ''; }
    syncMic();
  }
  $('#chatquick').innerHTML = QUICK.map(q => '<button type="button">' + q + '</button>').join('');
  $('#chatquick').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { S.click(); sendChat(b.textContent); } });

  // ───────── 음성 채팅 (브라우저끼리 직접 연결, 서버는 연결 정보만 전달) ─────────
  const Voice = { on: false, muted: false, busy: false, stream: null, pcs: {}, tries: {} };
  const RTC_CFG = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
  function syncMic() {
    $('#b-mic').style.display = isSpec() ? 'none' : '';   // 관전석은 채팅만
    const b = $('#b-mic'), n = Object.values(Voice.pcs).filter(o => o.pc.connectionState === 'connected').length;
    b.classList.toggle('live', Voice.on && !Voice.muted); b.classList.toggle('mute', Voice.on && Voice.muted); b.classList.toggle('wait', Voice.busy);
    b.textContent = Voice.on && Voice.muted ? '🔇' : '🎤';
    b.title = Voice.on ? (Voice.muted ? '음소거 풀기' : '음소거') : '음성 채팅 켜기';
    $('#b-vx').classList.toggle('on', Voice.on);
    $('#vn').textContent = Voice.on ? (Voice.muted ? '음소거 중' : n ? '음성 ' + (n + 1) + '명 연결' : '음성 켜짐') : '';
  }
  function closePc(id) {
    const o = Voice.pcs[id]; if (!o) return;
    delete Voice.pcs[id];
    try { o.pc.ontrack = o.pc.onconnectionstatechange = null; o.pc.close(); } catch (e) { }
    if (o.audio) { try { o.audio.pause(); o.audio.srcObject = null; } catch (e) { } }
  }
  function mkPc(id) {
    const pc = new RTCPeerConnection(RTC_CFG), o = Voice.pcs[id] = { pc, audio: null };
    Voice.stream.getTracks().forEach(t => pc.addTrack(t, Voice.stream));
    pc.ontrack = e => {
      if (!o.audio) { o.audio = new Audio(); o.audio.autoplay = true; }
      o.audio.srcObject = e.streams[0] || new MediaStream([e.track]);
      const pl = o.audio.play(); if (pl && pl.catch) pl.catch(() => { });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') Voice.tries[id] = 0;
      if (pc.connectionState === 'failed' && Voice.pcs[id] === o) {
        closePc(id);
        Voice.tries[id] = (Voice.tries[id] || 0) + 1;
        if (Voice.tries[id] <= 2) setTimeout(syncVoice, 2500);
        else { const p = Net.room && Net.room.players.find(q => q.id === id); toast('🎤 ' + (p ? p.name + ' 님과 ' : '') + '음성이 연결되지 않았어요 (통신망 제한)'); }
      }
      syncMic();
    };
    return o;
  }
  function gathered(pc) { // 연결 후보를 모두 모은 뒤 한 번에 보낸다 (메시지 수를 줄이려고)
    return new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      const chk = () => { if (pc.iceGatheringState === 'complete') fin(); };
      const fin = () => { pc.removeEventListener('icegatheringstatechange', chk); clearTimeout(tm); res(); };
      const tm = setTimeout(fin, 2500);
      pc.addEventListener('icegatheringstatechange', chk);
    });
  }
  async function callPeer(id) {
    const o = mkPc(id), pc = o.pc;
    try {
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      if (Voice.pcs[id] === o) send({ t: 'rtc', to: id, d: { type: 'offer', sdp: pc.localDescription.sdp } });
    } catch (e) { if (Voice.pcs[id] === o) closePc(id); }
  }
  async function onRtc(m) {
    if (!Voice.on || !m.d) return;
    const id = m.from;
    if (m.d.type === 'offer') {
      closePc(id);
      const o = mkPc(id), pc = o.pc;
      try {
        await pc.setRemoteDescription({ type: 'offer', sdp: m.d.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc);
        if (Voice.pcs[id] === o) send({ t: 'rtc', to: id, d: { type: 'answer', sdp: pc.localDescription.sdp } });
      } catch (e) { if (Voice.pcs[id] === o) closePc(id); }
    } else {
      const o = Voice.pcs[id];
      if (o && o.pc.signalingState === 'have-local-offer') o.pc.setRemoteDescription({ type: 'answer', sdp: m.d.sdp }).catch(() => closePc(id));
    }
  }
  function syncVoice() { // 방 상태가 바뀔 때마다: 번호가 작은 쪽이 먼저 건다
    const r = Net.room; if (!Voice.on || !r) return syncMic();
    const live = new Set(r.players.filter(p => p.voice && p.id !== Net.id).map(p => p.id));
    for (const id of Object.keys(Voice.pcs)) if (!live.has(+id)) closePc(+id);
    const I = me();
    if (I && I.voice) for (const id of live) if (!Voice.pcs[id] && Net.id < id && (Voice.tries[id] || 0) <= 2) callPeer(id);
    syncMic();
  }
  async function voiceJoin() {
    if (Voice.on || Voice.busy || !Net.room) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.RTCPeerConnection)
      return toast(window.isSecureContext === false ? '음성 채팅은 인터넷 링크(https)로 들어왔을 때만 쓸 수 있어요.' : '이 브라우저에서는 음성 채팅을 쓸 수 없어요.');
    Voice.busy = true; syncMic();
    let st = null;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }); }
    catch (e) { Voice.busy = false; syncMic(); return toast(e && (e.name === 'NotFoundError' || e.name === 'DevicesNotFoundError') ? '마이크를 찾지 못했어요.' : '마이크 사용을 허용해 주세요.'); }
    Voice.busy = false;
    if (!Net.room) { st.getTracks().forEach(t => t.stop()); return syncMic(); }
    Voice.stream = st; Voice.on = true; Voice.muted = false; Voice.tries = {};
    send({ t: 'voice', on: true }); syncMic();
    toast('🎤 음성 채팅을 켰어요. 한 번 더 누르면 음소거, ✕ 로 끄기');
  }
  function voiceLeave(silent) {
    if (!Voice.on && !Voice.stream) return;
    for (const id of Object.keys(Voice.pcs)) closePc(+id);
    if (Voice.stream) Voice.stream.getTracks().forEach(t => t.stop());
    Voice.stream = null; Voice.on = false; Voice.muted = false; Voice.tries = {};
    if (!silent) send({ t: 'voice', on: false });
    syncMic();
  }
  function toggleMic() {
    if (!Voice.on) return voiceJoin();
    Voice.muted = !Voice.muted;
    Voice.stream.getAudioTracks().forEach(t => { t.enabled = !Voice.muted; });
    syncMic();
  }

  function openNotes() {
    const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    $('#noteslist').innerHTML = NOTES.map(n => '<div class="note"><h3><b>v' + n.v + '</b>' + esc(n.title) + '<small>' + n.date + '</small></h3>' +
      n.secs.map(([h, items, two]) => (h ? '<h4>' + esc(h) + '</h4>' : '') + '<ul' + (two ? ' class="gl"' : '') + '>' + items.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>').join('') + '</div>').join('');
    $('#noteslist').scrollTop = 0;
    Save.d.seen = VERSION; Save.store(); syncTitle();
    show('notes');
  }
  // ───────── 대결 파티: 게임 고르기 (방장) ─────────
  let gpSel = null, poolSent = '';
  function openGPick() { const r = Net.room; if (!r) return; gpSel = new Set(r.pool || GAMES.map(m => m.id)); renderGPick(); $('#gpick').classList.add('on'); }
  function closeGPick() { $('#gpick').classList.remove('on'); }
  function renderGPick() {
    const box = $('#gp-grid'); box.innerHTML = '';
    for (const m of GAMES) {
      const b = document.createElement('button'); b.className = 'btn sm' + (gpSel.has(m.id) ? ' on' : ''); b.textContent = m.icon + ' ' + m.name; b.title = m.how;
      b.onclick = () => { S.click(); if (gpSel.has(m.id)) gpSel.delete(m.id); else gpSel.add(m.id); renderGPick(); };
      box.appendChild(b);
    }
    $('#gp-n').textContent = gpSel.size + '종 골랐어요 · 라운드마다 이 중에서 무작위로 나와요 (2종 이상)';
  }
  $('#gpick').addEventListener('click', e => { if (e.target.id === 'gpick') closeGPick(); });
  for (const [id, fn] of [['kpop', closeKPop], ['qrpop', closeQR], ['roompop', closeRoomPop]]) $('#' + id).addEventListener('click', e => { if (e.target.id === id) fn(); });
  $('#rp-in').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) roomPopOk(); else if (e.key === 'Escape') closeRoomPop(); });
  $('#cpick').addEventListener('click', e => { if (e.target.id === 'cpick') closeCPick(); });
  $('#cp-in').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) cpickOwn(); else if (e.key === 'Escape') closeCPick(); });
  const ACT = {
    kpclose: closeKPop, cpown: cpickOwn, cpclose: closeCPick, qr: openQR, qrclose: closeQR,
    codeeye() { Save.d.codeShow = Save.d.codeShow === 1 ? 0 : 1; Save.store(); renderLobby(); },
    mcodeeye() { const i = $('#m-code'); maskCode(!i.classList.contains('show')); },
    createpw() { openRoomPop('make'); }, rpok: roomPopOk, rpclose: closeRoomPop,
    rppub() { send({ t: 'cfg', pub: true, pw: '' }); closeRoomPop(); }, rppriv() { send({ t: 'cfg', pub: false, pw: '' }); closeRoomPop(); },
    solo() { kbSel = false; selIdx = 0; openSelect(); }, chars: openChars, multi: openMp, rank() { openRank('total'); }, notes: openNotes, ach: openAch,
    daily() { openIntro(dailyGame()); },
    chat() { if (chatOpen) closeChat(); else openChat(); }, chatsend() { sendChat(); }, chatclose: closeChat, mic: toggleMic, micoff() { voiceLeave(false); },
    nick() { openNick(false); }, nickok: nickOk,
    home() { Play.stop(); subscribe(null); BGM.play('menu'); show('title'); },
    list: openSelect, go: startSolo, next: nextGame,
    quit() { noteQuit(); openSelect(); }, pause: pauseSolo, resume: resumeSolo,
    restart() { noteQuit(); startSolo(); },
    trycasual() { Save.d.mode = 'casual'; Save.store(); startSolo(); },
    trychal() { Save.d.mode = 'challenge'; Save.store(); startSolo(); },   // 캐주얼로 연습한 뒤 바로 챌린지로   // 챌린지에서 연달아 별을 못 받으면 권하는 연습
    create() { needNet(() => send({ t: 'create', pub: false })); },
    createpub() { needNet(() => send({ t: 'create', pub: true })); },
    quick() { needNet(() => send({ t: 'quick' })); },
    join() {
      const code = $('#m-code').value.trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) return mpErr('초대 코드 6자리를 입력해 주세요.');
      needNet(() => send({ t: 'join', code }));
    },
    leave() { leaveMulti(false); },
    copy: copyInvite,
    mstart: hostStart,
    crestart() { send({ t: 'crestart' }); },
    redo() { send({ t: 'redo' }); }, rhold() { send({ t: 'rpause', on: race.R.hold ? 0 : 1 }); }, rmore() { send({ t: 'rpause', on: 1 }); },
    rundo() { const n = race.setsDone(); if (n && confirm(n + '세트 결과를 무르고 같은 맵을 처음부터 다시 할까요?')) send({ t: 'ragain', n }); }, csit() { send({ t: 'spec', on: false }); }, rview0() { race.setView(0); }, rview1() { race.setView(1); }, rview2() { race.setView(2); },
    ragain() { if (confirm('이번 세트를 두 팀 모두 처음부터 다시 할까요?')) send({ t: 'ragain' }); }, rstop() { if (confirm('대결을 그만두고 대기실로 돌아갈까요?')) send({ t: 'lobby' }); },
    wpall() { send({ t: 'cfg', rw: 0 }); }, wpclose: closeWPop, spgo() { send({ t: 'spec', on: !isSpec() }); }, spclose: closeSPop,
    tolobby() { send({ t: 'lobby' }); },
    again() { hostStart(); },   // 대결 파티: 같은 설정으로 한 판 더 (게임은 새로 뽑는다)
    gpall() { gpSel = new Set(GAMES.map(m => m.id)); renderGPick(); },
    gpnone() { gpSel = new Set(); renderGPick(); },
    gpok() {
      if (!gpSel || gpSel.size < 2) return toast('게임을 2종 이상 골라 주세요!');
      const pool = gpSel.size >= GAMES.length ? null : GAMES.filter(m => gpSel.has(m.id)).map(m => m.id);
      Save.d.ppool = pool; Save.store(); send({ t: 'cfg', pool }); closeGPick();
    },
  };
  // 장난 버튼: 누르는 순간 바로. 게임 버튼을 누르고 있던 다른 손가락이 떼어진 것으로 여기지 않게 여기서 멈춘다
  let itemPtr = -1;
  $('#itembtn').addEventListener('pointerdown', e => { itemPtr = e.pointerId; e.preventDefault(); e.stopPropagation(); AU.init(); useItem(); });
  for (const k of ['pointerup', 'pointercancel']) $('#itembtn').addEventListener(k, e => { if (e.pointerId === itemPtr) { itemPtr = -1; e.stopPropagation(); } });   // 게임을 누른 채 끌고 와서 여기서 뗀 것은 그대로 게임에 알린다
  document.addEventListener('click', e => {
    AU.init();
    const b = e.target.closest('[data-act]');
    if (b && !b.disabled) { S.click(); ACT[b.dataset.act](); return; }
    const c = e.target.closest('[data-game]');
    if (c) { kbSel = false; S.click(); openIntro(GAMES[+c.dataset.game]); }
  });
  function syncSnd() {
    $('#b-sfx').classList.toggle('off', !AU.on); $('#b-bgm').classList.toggle('off', !AU.bgmOn);
    $('#b-sfx').textContent = AU.on ? '🔊' : '🔇';
  }
  $('#b-sfx').onclick = () => { AU.on = !AU.on; Save.d.snd = AU.on; if (AU.on && !lv(Save.d.sfxV, 10)) Save.d.sfxV = 10; applyOpt(); Save.store(); syncSnd(); syncSet(); };
  $('#b-bgm').onclick = () => { AU.bgmOn = !AU.bgmOn; Save.d.bgm = AU.bgmOn; if (AU.bgmOn && !lv(Save.d.bgmV, 10)) Save.d.bgmV = 10; applyOpt(); Save.store(); syncSnd(); syncSet(); };
  syncSnd();

  // ── 설정 창 ──
  const canVib = typeof navigator.vibrate === 'function' && touchDev;   // 컴퓨터 크롬에도 함수는 있지만 떨 장치가 없다
  const tg = (sel, on) => { const b = $(sel); b.classList.toggle('on', on); b.textContent = on ? '켜짐' : '꺼짐'; };
  function syncSet() {
    const sv = AU.on ? lv(Save.d.sfxV, 10) : 0, bv = AU.bgmOn ? lv(Save.d.bgmV, 10) : 0;
    $('#v-sfx').value = sv; $('#v-sfx-n').textContent = sv * 10 + '%';
    $('#v-bgm').value = bv; $('#v-bgm-n').textContent = bv * 10 + '%';
    tg('#o-vib', canVib && OPT.vib); $('#o-vib').disabled = !canVib;
    if (!canVib) $('#vib-note').textContent = '이 기기에서는 진동을 쓸 수 없어요 (아이폰 · 컴퓨터)';
    tg('#o-shake', OPT.shake); tg('#o-cb', OPT.cb);
    syncInstall();
  }
  const setOpen = () => $('#setpop').classList.contains('on');
  function closeSet() { $('#setpop').classList.remove('on'); }
  $('#b-set').onclick = () => { syncSet(); $('#setpop').classList.add('on'); };
  $('#set-close').onclick = closeSet;
  $('#setpop').addEventListener('click', e => { if (e.target.id === 'setpop') closeSet(); });
  function volIn(kind) { // 0 으로 내리면 끄기, 올리면 켜기
    const v = +$('#v-' + kind).value;
    if (kind === 'sfx') { AU.on = v > 0; Save.d.snd = AU.on; if (v) Save.d.sfxV = v; }
    else { AU.bgmOn = v > 0; Save.d.bgm = AU.bgmOn; if (v) Save.d.bgmV = v; }
    applyOpt(); Save.store(); syncSnd(); syncSet();
  }
  $('#v-sfx').oninput = () => volIn('sfx'); $('#v-bgm').oninput = () => volIn('bgm');
  $('#v-sfx').onchange = () => { AU.init(); S.coin(); };
  $('#o-vib').onclick = () => { Save.d.vib = !OPT.vib; applyOpt(); Save.store(); syncSet(); buzz(80); };
  $('#o-shake').onclick = () => { Save.d.shake = !OPT.shake; applyOpt(); Save.store(); syncSet(); };
  $('#o-cb').onclick = () => { Save.d.cb = !OPT.cb; applyOpt(); Save.store(); syncSet(); };

  // ── 앱으로 설치 (홈 화면 아이콘 · 전체 화면 · 인터넷 없이 혼자 하기) ──
  let instEv = null;
  const httpSite = /^https?:$/.test(location.protocol);
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) || navigator.standalone === true;
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEv = e; syncInstall(); });
  addEventListener('appinstalled', () => { instEv = null; toast('📲 설치됐어요! 홈 화면에서 바로 열 수 있어요'); syncInstall(); });
  function syncInstall() {
    const done = standalone(), can = !done && httpSite && !!(instEv || iOS);
    $('#b-install').classList.toggle('on', can);
    $('#b-inst2').style.display = can ? '' : 'none';
    $('#inst-note').textContent = done ? '지금 앱으로 실행 중이에요 👍' : !httpSite ? '인터넷 주소로 들어온 사이트에서 설치할 수 있어요'
      : instEv ? '홈 화면 아이콘 · 전체 화면 · 인터넷 없이도 혼자 하기' : iOS ? 'Safari 공유 버튼(□↑) → "홈 화면에 추가"' : '크롬 · 엣지 · 삼성 인터넷에서 열면 설치할 수 있어요';
  }
  function install() {
    if (instEv) { const ev = instEv; ev.prompt(); ev.userChoice.then(() => { instEv = null; syncInstall(); }, () => { }); }
    else if (iOS) toast('Safari 공유 버튼(□↑) → "홈 화면에 추가"를 눌러요');
  }
  $('#b-install').onclick = install; $('#b-inst2').onclick = install;
  if (httpSite && 'serviceWorker' in navigator) {
    const reg = () => navigator.serviceWorker.register('sw.js').catch(() => { });
    if (document.readyState === 'complete') reg(); else addEventListener('load', reg);
  }

  // ── 입력 ──
  const KEYS = new Set(['Space', 'Enter', 'ArrowUp', 'KeyZ', 'KeyX', 'NumpadEnter']);
  const CK = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 'j', ArrowUp: 'j', KeyW: 'j', KeyZ: 'j' };
  const held = { l: new Set(), r: new Set(), j: new Set() };
  const syncHeld = () => setInp(held.l.size, held.r.size, held.j.size);
  addEventListener('keydown', e => {
    AU.init();
    if (setOpen()) { if (e.code === 'Escape') closeSet(); if (e.target.tagName !== 'INPUT') e.preventDefault(); return; }
    if (e.target && e.target.tagName === 'INPUT') {
      if (e.isComposing || e.keyCode === 229) return;   // 한글 조합 중
      if (e.target.id === 'chat-in') { if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); sendChat(); } else if (e.code === 'Escape') closeChat(); return; }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (e.target.id === 'm-code') ACT.join(); else if (e.target.id === 'n-name') nickOk(); }
      return;
    }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && $('#comm').classList.contains('on')) { e.preventDefault(); return openChat(); }
    if (screen === 'coop' && race.key(e.code)) return e.preventDefault();
    if (screen === 'coop') { const k = CK[e.code]; if (k) { e.preventDefault(); held[k].add(e.code); syncHeld(); } return; }
    if (screen === 'play' && !Play.multi && Play.g) {   // 혼자 하기: Esc · P 로 멈춤/계속, 멈춘 동안 스페이스 · 엔터 = 계속
      if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!e.repeat) { if (Play.paused) resumeSolo(); else pauseSolo(); } return; }
      if (Play.paused) { if (KEYS.has(e.code)) { e.preventDefault(); if (!e.repeat) resumeSolo(); } return; }
    }
    if (e.code === 'Escape' && !e.repeat) { if (screen === 'select') return ACT.home(); if (screen === 'intro' || (screen === 'result' && performance.now() - resultAt > 700)) return openSelect(); }
    if (screen === 'select') {
      const mv = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
      if (mv) { e.preventDefault(); moveSel(mv[0], mv[1]); return; }
      if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && kbSel && !e.repeat) { e.preventDefault(); S.click(); return openIntro(GAMES[selIdx]); }
    }
    const dg = /^(Digit|Numpad)([1-9])$/.exec(e.code);   // 두더지 잡기처럼 칸을 직접 고르는 게임: 1~9 (숫자패드는 7 8 9 가 윗줄)
    if (dg && screen === 'play') { e.preventDefault(); if (!e.repeat) { const n = +dg[2] - 1; Input.key(dg[1] === 'Digit' ? n : (2 - Math.floor(n / 3)) * 3 + n % 3); } return; }
    if (e.code === 'KeyC' && screen === 'play' && Play.multi) { e.preventDefault(); if (!e.repeat) useItem(); return; }
    if (!KEYS.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (screen === 'play') Input.press();
    else if (screen === 'intro') startSolo();
    else if (screen === 'result' && performance.now() - resultAt > 700) startSolo();
  });
  addEventListener('keyup', e => {
    const k = CK[e.code]; if (k && held[k].delete(e.code)) syncHeld();   // 결과 화면에서 떼어도 다음 세트까지 눌린 채로 남지 않게
    if (KEYS.has(e.code)) Input.release();
  });
  document.addEventListener('pointerdown', e => {
    AU.init();
    if (e.target.closest('button, input, .pb, #chatpop, #comm, #pause')) return;
    if (screen === 'play') {
      e.preventDefault(); Input.press();
      const r = cv.getBoundingClientRect(); if (r.width > 0) { const q = { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }, u = Play.multi ? Prank.unview(q.x, q.y, performance.now()) : q; Input.tap(u.x, u.y); }
    }
  });
  addEventListener('pointerup', () => Input.release());
  addEventListener('pointercancel', () => Input.release());
  // 혼자 하기: 탭을 바꾸거나 창을 떠나면 저절로 멈춘다 (예전에는 뒤에서 판이 계속 흘러가 쓰러졌다)
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseSolo(); });
  addEventListener('pagehide', pauseSolo);
  addEventListener('blur', () => { pauseSolo(); Input.release(); for (const k in held) held[k].clear(); syncHeld(); });
  addEventListener('contextmenu', e => e.preventDefault());
  for (const b of $$('#pad .pb')) {
    const k = b.dataset.k, tag = 'pad-' + k;
    const dn = e => { e.preventDefault(); AU.init(); try { b.setPointerCapture(e.pointerId); } catch (err) { } held[k].add(tag); b.classList.add('act'); syncHeld(); };
    const up = () => { held[k].delete(tag); b.classList.remove('act'); syncHeld(); };
    b.addEventListener('pointerdown', dn); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  }

  // ── 시작 ──
  BGM.play('menu');
  Ach.check(true);   // 예전부터 모은 별·기록으로 이미 이룬 업적 (조용히 저장, 첫 화면 업적 버튼에 숫자로 표시)
  connect();
  const qRoom = (location.search.match(/[?&]room=([A-Za-z0-9]{6})/) || [])[1] || (history.state && /^[A-Za-z0-9]{6}$/.test(history.state.room) ? history.state.room : undefined);
  // 초대 링크의 코드를 주소창에서 지운다 (화면을 보여 주며 하는 사람도 있으므로). 새로고침하면 그대로 다시 들어온다
  if (qRoom && /[?&]room=/.test(location.search)) try { history.replaceState({ room: qRoom }, '', location.pathname + location.search.replace(/([?&])room=[^&]*&?/, '$1').replace(/[?&]$/, '') + location.hash); } catch (e) { }
  const joinInvite = () => { if (!qRoom) return; openMp(); maskCode(false); $('#m-code').value = qRoom.toUpperCase(); ACT.join(); };
  const boot = () => {
    if (!Save.d.name) { afterNick = joinInvite; openNick(true); }
    else { show('title'); joinInvite(); }
    requestAnimationFrame(frame);
  };
  if (document.fonts && document.fonts.load) document.fonts.load('30px Jua').then(boot, boot); else boot();

  // 점검용
  window.__pp = { Play, Net, Save, GAMES, get CV() { return CV; }, race, Voice, Ach, ACHS, show, coopStart, coopSnap, state: () => ({ screen, mstate }) };
})();
