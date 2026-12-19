#!/usr/bin/env node
/**
 * 미리보기용 단일 HTML 만들기
 *
 * 입력: 저장소의 index.html, vendor/leaflet.css, vendor/leaflet.js, kr-sgg.json
 * 처리: 바깥 파일을 읽는 부분을 모두 HTML 안에 넣는다.
 *       - <link href="vendor/leaflet.css"> → <style>
 *       - <script src="vendor/leaflet.js"> → <script>
 *       - fetch('kr-sgg.json') → 페이지 안 JSON을 돌려주는 가짜 응답
 * 출력: preview/index.html (기본값) 또는 첫 번째 인자로 준 경로.
 *       다른 파일 없이 혼자 열리므로 채팅 앱 옆 패널에서 바로 볼 수 있다.
 *
 * 사용: node tools/build-preview.js [출력 경로]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const out = path.resolve(process.argv[2] || path.join(root, 'preview', 'index.html'));

/**
 * 입력: HTML <script> 안에 넣을 문자열
 * 처리: 태그를 일찍 닫지 않도록 "</" 를 "<\/" 로 바꾼다
 * 출력: 안전하게 넣을 수 있는 문자열
 */
const safe = s => s.replace(/<\/(script|style)/gi, '<\\/$1');

/**
 * 입력: 원본 문자열, 찾을 문자열, 바꿀 문자열
 * 처리: 정확히 한 번 나오는지 확인한 뒤 바꾼다(원본이 바뀌어 못 찾으면 바로 알림)
 * 출력: 바뀐 문자열
 */
function replaceOnce(src, find, repl) {
  const n = src.split(find).length - 1;
  if (n !== 1) throw new Error(`"${find}" 가 ${n}번 나옵니다(1번이어야 함)`);
  return src.replace(find, () => repl);
}

let html = read('index.html');
html = replaceOnce(html, '<link rel="stylesheet" href="vendor/leaflet.css">',
  `<style>\n${safe(read('vendor/leaflet.css'))}\n</style>`);
html = replaceOnce(html, '<script src="vendor/leaflet.js"></script>',
  `<script>\n${safe(read('vendor/leaflet.js'))}\n</script>\n` +
  `<script type="application/json" id="krSggData">${safe(read('kr-sgg.json'))}</script>`);
html = replaceOnce(html, "fetch('kr-sgg.json')",
  "Promise.resolve({ok:true,json:async()=>JSON.parse(document.getElementById('krSggData').textContent)})");

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`미리보기: ${out} (${(html.length / 1024).toFixed(0)} KB)`);
