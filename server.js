/**
 * 여행 동선 도우미 — 직접 띄우는 서버(Render·내 컴퓨터용, Node 18+, 외부 패키지 없음)
 *
 * 입력: 환경변수에 넣은 API 키(lib/api.mjs 맨 위 설명 참고)
 * 처리: /api/* 는 lib/api.mjs(Cloudflare Pages Functions와 같은 코드)로, 그 밖에는 정해진 정적 파일만 내보냄
 * 출력: index.html 제공 + JSON API
 * 실행: NCP_KEY_ID=... NCP_KEY=... node server.js  →  http://localhost:8787
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8787;
const api = import('./lib/api.mjs');

/**
 * JSON 응답
 * 입력: res, 상태 코드, 객체 / 처리: JSON 직렬화와 헤더 설정 / 출력: 응답 전송
 */
function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname.startsWith('/api/')) {
      const r = await (await api).handleApi(u.pathname, u.searchParams, process.env);
      return r ? send(res, r.status, r.body) : send(res, 404, { error: 'not found' });
    }
    if (u.pathname === '/' || u.pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return fs.createReadStream(path.join(__dirname, 'index.html')).pipe(res);
    }
    // 정적 파일: 지도 경계(통계청 2018, 단순화)와 지도 도구(Leaflet) — 정해진 목록만 내보냄
    // 휴대폰 앱처럼 설치(홈 화면 추가)·네이버 지도 앱 '공유'로 받기: manifest·서비스 워커·아이콘
    const STATIC = {
      '/kr-sgg.json': ['kr-sgg.json', 'application/json; charset=utf-8'],
      '/vendor/leaflet.js': ['vendor/leaflet.js', 'text/javascript; charset=utf-8'],
      '/vendor/leaflet.css': ['vendor/leaflet.css', 'text/css; charset=utf-8'],
      '/manifest.webmanifest': ['app/manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
      '/sw.js': ['app/sw.js', 'text/javascript; charset=utf-8'],
      '/app/icon-192.png': ['app/icon-192.png', 'image/png'],
      '/app/icon-512.png': ['app/icon-512.png', 'image/png']
    };
    if (STATIC[u.pathname]) {
      const [file, type] = STATIC[u.pathname];
      res.writeHead(200, { 'Content-Type': type });
      return fs.createReadStream(path.join(__dirname, file)).pipe(res);
    }
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 502, { error: e.message });
  }
}).listen(PORT, () => console.log('여행 동선 도우미: http://localhost:' + PORT));
