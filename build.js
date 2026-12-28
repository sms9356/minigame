'use strict';
// public/ 의 사이트를 파일 하나짜리 HTML로 묶는다 (글꼴·스크립트 모두 포함).
//   node build.js   →   "뿅뿅 미니게임 파티.html"
// 이 파일은 더블클릭만으로 열리고(인터넷·서버 불필요), 아무 웹 호스팅에나 그대로 올릴 수 있다.
// 단, 친구랑 하기·실시간 랭킹은 server.js 가 켜져 있는 주소로 들어왔을 때만 동작한다.
const fs = require('fs'), path = require('path');
const PUB = path.join(__dirname, 'public'), OUT = path.join(__dirname, '뿅뿅 미니게임 파티.html');

let html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
let scripts = 0, fonts = 0;
html = html.replace(/<link rel="(manifest|apple-touch-icon)"[^>]*>\n?/g, '');   // 앱 설치용 파일은 인터넷 주소로 들어온 사이트에서만 쓴다
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
  const js = fs.readFileSync(path.join(PUB, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  scripts++;
  if (src === 'js/crews.js') { // 크루 캐릭터 그림도 파일 안에 넣는다
    const data = {}, dir = path.join(PUB, 'crew');
    for (const c of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, c))) if (f.endsWith('.webp')) data[c + '/' + f] = 'data:image/webp;base64,' + fs.readFileSync(path.join(dir, c, f)).toString('base64');
    return '<script>\n// ── ' + src + ' ──\n' + js + '\nconst CREW_DATA = ' + JSON.stringify(data) + ';\n</script>';
  }
  return '<script>\n// ── ' + src + ' ──\n' + js + '\n</script>';
});
html = html.replace(/url\((fonts\/[^)]+\.ttf)\)/g, (m, src) => {
  fonts++;
  return 'url(data:font/ttf;base64,' + fs.readFileSync(path.join(PUB, src)).toString('base64') + ')';
});
if (/<script src=|url\(fonts\//.test(html)) throw new Error('묶이지 않은 파일이 남아 있습니다');
fs.writeFileSync(OUT, html);
console.log('만들었습니다: ' + OUT + '  (' + (fs.statSync(OUT).size / 1048576).toFixed(1) + 'MB, 스크립트 ' + scripts + '개 · 글꼴 ' + fonts + '개 포함)');
