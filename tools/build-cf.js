/**
 * Cloudflare Pages용 배포 폴더 만들기
 * 입력: 저장소의 index.html, kr-sgg.json, vendor/, app/(설치용 manifest·서비스 워커·아이콘)
 * 처리: 공개해도 되는 파일만 dist/에 복사(README·HANDOFF·서버 코드는 넣지 않음). /api/* 는 functions/가 처리
 * 출력: dist/ 폴더 — Cloudflare Pages의 'Build output directory'
 * 실행: node tools/build-cf.js
 */
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), D = path.join(R, 'dist');
const FILES = [
  ['index.html', 'index.html'], ['kr-sgg.json', 'kr-sgg.json'],
  ['vendor/leaflet.js', 'vendor/leaflet.js'], ['vendor/leaflet.css', 'vendor/leaflet.css'],
  ['app/manifest.webmanifest', 'manifest.webmanifest'], ['app/sw.js', 'sw.js'],
  ['app/icon-192.png', 'app/icon-192.png'], ['app/icon-512.png', 'app/icon-512.png']
];
fs.rmSync(D, { recursive: true, force: true });
for (const [from, to] of FILES) {
  fs.mkdirSync(path.dirname(path.join(D, to)), { recursive: true });
  fs.copyFileSync(path.join(R, from), path.join(D, to));
}
// 바뀐 index.html이 바로 보이도록 첫 화면은 캐시하지 않음(Cloudflare Pages 헤더 규칙)
fs.writeFileSync(path.join(D, '_headers'), '/\n  Cache-Control: no-cache\n/index.html\n  Cache-Control: no-cache\n/sw.js\n  Cache-Control: no-cache\n');
console.log('dist/ 준비 완료:', FILES.length, '개 파일');
