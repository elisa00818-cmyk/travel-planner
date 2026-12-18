/**
 * 여행 동선 도우미 — API 중계 서버 (Node 18+, 외부 패키지 없음)
 *
 * 입력: 환경변수에 넣은 API 키
 *   NAVER_CLIENT_ID / NAVER_CLIENT_SECRET  네이버 개발자센터 '검색' API (장소 이름 → 좌표)
 *   NCP_KEY_ID / NCP_KEY                    네이버 클라우드 Maps (Directions 5: 자동차·택시 경로)
 *   ODSAY_KEY                               ODsay LAB (대중교통 경로, 선택)
 * 처리: 브라우저는 키를 숨길 수 없고 네이버 API는 CORS를 막으므로, 이 서버가 대신 호출해 결과만 돌려줌
 * 출력: index.html 제공 + JSON API
 *   GET /api/health                     사용 가능한 기능
 *   GET /api/search?q=                  장소 검색 결과 [{name, addr, lat, lng, cat, link}]
 *   GET /api/import?url=                네이버 지도 저장 리스트(공개 공유) → 장소 목록
 *   GET /api/route?mode=&from=&to=      두 지점 사이 실제 이동 시간(분)
 *
 * 실행: NAVER_CLIENT_ID=... NAVER_CLIENT_SECRET=... node server.js  →  http://localhost:8787
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8787;
const E = process.env;
// 외부 API가 응답하지 않을 때 8초 뒤 포기
const get = (url, opt = {}, ms = 8000) => fetch(url, { ...opt, signal: AbortSignal.timeout(ms) });

/**
 * JSON 응답
 * 입력: res, 상태 코드, 객체
 * 처리: JSON 직렬화와 헤더 설정
 * 출력: 응답 전송
 */
function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

/**
 * 장소 검색 (네이버 지역 검색 API)
 * 입력: q — 검색어(지역명을 붙이면 정확도가 오름)
 * 처리: openapi.naver.com/v1/search/local.json 호출(최대 5건), <b> 태그 제거,
 *       mapx/mapy(경도·위도 × 10^7 정수)를 소수 좌표로 변환
 * 출력: [{name, addr, lat, lng, cat, link}]
 */
async function search(q) {
  const u = 'https://openapi.naver.com/v1/search/local.json?display=5&sort=random&query=' + encodeURIComponent(q);
  const r = await get(u, { headers: { 'X-Naver-Client-Id': E.NAVER_CLIENT_ID, 'X-Naver-Client-Secret': E.NAVER_CLIENT_SECRET } });
  if (!r.ok) throw new Error('네이버 검색 API ' + r.status);
  const j = await r.json();
  return (j.items || []).map(it => {
    const x = +it.mapx, y = +it.mapy;
    return {
      name: String(it.title || '').replace(/<[^>]+>/g, ''),
      addr: it.roadAddress || it.address || '',
      lng: x > 1e6 ? x / 1e7 : x,
      lat: y > 1e6 ? y / 1e7 : y,
      cat: String(it.category || '').split('>').pop(),
      link: it.link || ''
    };
  });
}

/**
 * 네이버 지도 저장 리스트 가져오기
 * 입력: url — 공유 링크(https://naver.me/xxxx), map.naver.com/p/favorite/sharedPlace/folder/{shareId},
 *       또는 32자리 shareId 자체
 * 처리: 1) 32자리 16진수 shareId를 찾음. 없고 naver.me 주소면 리다이렉트(307)의 Location에서 찾음
 *       2) 네이버 지도 웹이 쓰는 공유 폴더 조회 주소를 500개씩 나눠 호출(빈 응답이 가끔 와서 최대 3회 재시도)
 *          (네이버가 가끔 빈 응답을 주므로 5초 제한 + 최대 5회 재시도)
 *          — 공식 공개 API가 아니므로 예고 없이 바뀔 수 있고, 리스트가 공개(또는 링크 공개)로 공유되어 있어야 함
 *       2026-12 확인: 인증·특수 헤더 없이 GET으로 동작, 응답 {folder:{name,bookmarkCount,…}, bookmarkList:[…]}
 * 출력: {folder, items:[{name, px(경도), py(위도), mcidName, address, available}]}
 */
const SHARE_ID = /\b[0-9a-f]{32}\b/;
const LIST_API = 'https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares/';

async function getJson(url, tries = 5) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      // 정상 응답은 1–2초. 네이버가 가끔 10초쯤 멈췄다 빈 응답을 주므로 5초에 끊고 다시 시도
      const r = await get(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } }, 5000);
      const t = await r.text();
      const j = JSON.parse(t);
      if (!r.ok) throw new Error(j.displayMessage || '네이버 응답 ' + r.status);
      return j;
    } catch (e) {
      last = e;
      if (/공유 정보/.test(e.message)) break;          // 없는 리스트는 다시 해도 같음
      await new Promise(res => setTimeout(res, 300 * (i + 1)));
    }
  }
  throw last;
}

async function importList(url) {
  let id = (String(url).match(SHARE_ID) || [])[0];
  if (!id) {
    let host;
    try { host = new URL(url).hostname; } catch { throw new Error('올바른 공유 링크가 아닙니다'); }
    if (host !== 'naver.me') throw new Error('네이버 지도 공유 링크(naver.me)가 아닙니다');
    const r = await get(url, { redirect: 'manual' });   // 네이버 단축 주소만 따라감
    id = ((r.headers.get('location') || '').match(SHARE_ID) || [])[0];
    if (!id) throw new Error('단축 주소에서 리스트 ID를 찾지 못했습니다');
  }
  let folder = {}, list = [];
  for (let start = 0; start < 5000; start += 500) {
    const j = await getJson(`${LIST_API}${id}/bookmarks?start=${start}&limit=500`);
    folder = j.folder || folder;
    const page = j.bookmarkList || [];
    list = list.concat(page);
    if (page.length < 500 || list.length >= (folder.bookmarkCount || 0)) break;
  }
  const items = list.map(b => ({ name: b.displayName || b.name, px: b.px, py: b.py, mcidName: b.mcidName || '', address: b.address || '', available: b.available !== false, sid: b.sid }));
  await addHours(items.filter(b => b.sid && b.available).slice(0, 300));
  return { folder: folder.name || '', at: Date.now(), items };
}

/**
 * 영업 정보 붙이기
 * 입력: items — 장소 목록(sid = 네이버 장소 ID), 최대 300곳
 * 처리: 네이버 지도 웹의 장소 요약(map.naver.com/p/api/place/summary/{sid})에서 영업 정보 한 줄과 세부 분류를 받음.
 *       비공식 주소라 3곳씩 천천히(150ms 간격) 요청하고, 연달아 실패하면 그만둠(장소 가져오기는 그대로 성공)
 * 출력: items 각각에 bh(예: "22:00에 영업 종료"), cat2(예: "카페,디저트")를 채움 — 조회 시각 기준 상태라 요일별 전체 시간은 아님
 */
async function addHours(items) {
  let i = 0, fails = 0;
  const worker = async () => {
    while (i < items.length && fails < 8) {
      const b = items[i++];
      try {
        const r = await get('https://map.naver.com/p/api/place/summary/' + encodeURIComponent(b.sid), { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json', Referer: 'https://map.naver.com/' } }, 5000);
        const d = (await r.json()).data.placeDetail;
        if (d && d.businessHours && d.businessHours.description) b.bh = d.businessHours.description;
        if (d && d.category && d.category.category) b.cat2 = d.category.category;
        fails = 0;
      } catch { fails++; }
      await new Promise(res => setTimeout(res, 150));
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

/**
 * 실제 이동 시간
 * 입력: mode(car|taxi|transit), from·to — "경도,위도"
 * 처리: 자동차·택시 → NCP Directions 5(실시간 빠른길, ms → 분)
 *       대중교통 → ODsay searchPubTransPathT 첫 경로 totalTime(분)
 * 출력: {minutes, km}
 */
async function route(mode, from, to) {
  const [sx, sy] = String(from).split(',').map(Number), [ex, ey] = String(to).split(',').map(Number);
  if (![sx, sy, ex, ey].every(Number.isFinite)) throw new Error('좌표 형식이 잘못되었습니다');
  if (mode === 'transit') {
    if (!E.ODSAY_KEY) throw new Error('ODSAY_KEY 없음');
    const u = `https://api.odsay.com/v1/api/searchPubTransPathT?SX=${sx}&SY=${sy}&EX=${ex}&EY=${ey}&apiKey=${encodeURIComponent(E.ODSAY_KEY)}`;
    const j = await (await get(u)).json();
    const p = j.result && j.result.path && j.result.path[0];
    if (!p) throw new Error('대중교통 경로 없음');
    return { minutes: p.info.totalTime, km: p.info.totalDistance / 1000 };
  }
  if (!E.NCP_KEY_ID) throw new Error('NCP 키 없음');
  const u = `https://maps.apigw.ntruss.com/map-direction/v1/driving?start=${sx},${sy}&goal=${ex},${ey}&option=trafast`;
  const j = await (await get(u, { headers: { 'x-ncp-apigw-api-key-id': E.NCP_KEY_ID, 'x-ncp-apigw-api-key': E.NCP_KEY } })).json();
  const s = j.route && j.route.trafast && j.route.trafast[0].summary;
  if (!s) throw new Error('자동차 경로 없음');
  return { minutes: Math.round(s.duration / 60000) + (mode === 'car' ? 8 : 3), km: s.distance / 1000 };
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/health') return send(res, 200, { ok: true, naverSearch: !!E.NAVER_CLIENT_ID, directions: !!(E.NCP_KEY_ID || E.ODSAY_KEY) });
    if (u.pathname === '/api/search') {
      if (!E.NAVER_CLIENT_ID) return send(res, 200, { items: [] });
      return send(res, 200, { items: await search(u.searchParams.get('q') || '') });
    }
    if (u.pathname === '/api/import') return send(res, 200, await importList(u.searchParams.get('url') || ''));
    if (u.pathname === '/api/route') return send(res, 200, await route(u.searchParams.get('mode'), u.searchParams.get('from'), u.searchParams.get('to')));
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
