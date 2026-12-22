/**
 * 여행 동선 도우미 — API 핵심 로직 (Node 18+ 서버와 Cloudflare Pages Functions가 함께 씀)
 *
 * 입력: env(API 키·설정), 요청 경로와 쿼리
 *   NCP_KEY_ID / NCP_KEY          네이버 클라우드 플랫폼(console) Maps — Geocoding, Directions 5, 지도 표시(Dynamic Map)
 *   NAVER_MAP_KEY_ID (선택)        지도 표시용 Client ID가 NCP_KEY_ID와 다를 때만
 *   NAVER_CLIENT_ID / _SECRET (선택) 네이버 개발자센터 '검색' API(가게·관광지 이름 검색)
 *   ODSAY_KEY (선택)               ODsay LAB 대중교통 경로
 * 처리: 브라우저는 키를 숨길 수 없고 네이버 API는 CORS를 막으므로 서버가 대신 호출해 결과만 돌려줌
 * 출력: {status, body}
 *   GET /api/health                     사용 가능한 기능 + 지도 표시용 Client ID(공개용, 도메인으로 제한됨)
 *   GET /api/search?q=                  장소 검색 [{name, addr, lat, lng, cat, link}] — 검색 API, 없으면 NCP Geocoding(주소)
 *   GET /api/import?url=                네이버 지도 저장 리스트(공개 공유) → 장소 목록
 *   GET /api/route?mode=&from=&to=      두 지점 사이 실제 이동 시간(분)
 */
const get = (url, opt = {}, ms = 8000) => fetch(url, { ...opt, signal: AbortSignal.timeout(ms) });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ncpHeaders = env => ({ 'x-ncp-apigw-api-key-id': env.NCP_KEY_ID, 'x-ncp-apigw-api-key': env.NCP_KEY, Accept: 'application/json' });

/**
 * 장소 검색
 * 입력: q, env
 * 처리: ① 네이버 지역 검색(openapi.naver.com, 키가 있을 때, 최대 5건, mapx/mapy → 소수 좌표)
 *       ② 결과가 없거나 키가 없으면 NCP Geocoding(주소·도로명 → 좌표)
 * 출력: [{name, addr, lat, lng, cat, link}]
 */
export async function search(q, env) {
  q = String(q || '').trim().slice(0, 100);
  if (!q) return [];
  if (env.NAVER_CLIENT_ID) {
    try {
      const u = 'https://openapi.naver.com/v1/search/local.json?display=5&sort=random&query=' + encodeURIComponent(q);
      const r = await get(u, { headers: { 'X-Naver-Client-Id': env.NAVER_CLIENT_ID, 'X-Naver-Client-Secret': env.NAVER_CLIENT_SECRET } });
      if (r.ok) {
        const items = ((await r.json()).items || []).map(it => {
          const x = +it.mapx, y = +it.mapy;
          return { name: String(it.title || '').replace(/<[^>]+>/g, ''), addr: it.roadAddress || it.address || '',
            lng: x > 1e6 ? x / 1e7 : x, lat: y > 1e6 ? y / 1e7 : y, cat: String(it.category || '').split('>').pop(), link: it.link || '' };
        });
        if (items.length) return items;
      }
    } catch { /* 아래 Geocoding으로 */ }
  }
  if (env.NCP_KEY_ID) return geocode(q, env);
  return [];
}

/**
 * 주소 → 좌표 (NCP Maps Geocoding)
 * 입력: q(주소, 예: "부산 부산진구 중앙대로 672"), env
 * 처리: maps.apigw.ntruss.com/map-geocode/v2/geocode 호출
 * 출력: [{name, addr, lat, lng, cat:'', link:''}]
 */
export async function geocode(q, env) {
  const r = await get('https://maps.apigw.ntruss.com/map-geocode/v2/geocode?query=' + encodeURIComponent(q), { headers: ncpHeaders(env) });
  if (!r.ok) throw new Error('NCP Geocoding ' + r.status);
  const j = await r.json();
  return (j.addresses || []).slice(0, 5).map(a => ({ name: q, addr: a.roadAddress || a.jibunAddress || '', lat: +a.y, lng: +a.x, cat: '', link: '' }));
}

/**
 * 네이버 지도 저장 리스트 가져오기
 * 입력: url — 공유 링크(https://naver.me/xxxx), map.naver.com/p/favorite/sharedPlace/folder/{shareId} 또는 32자리 shareId,
 *       opt.hoursMax — 영업 정보를 물어볼 최대 장소 수(Cloudflare 무료는 요청당 외부 호출 50번 제한이라 작게)
 * 처리: 1) shareId 찾기(naver.me면 리다이렉트 Location에서) 2) 공유 폴더 조회 주소를 500개씩(빈 응답이 가끔 와서 재시도)
 *       — 공식 공개 API가 아니므로 예고 없이 바뀔 수 있고, 리스트가 공개(링크 공개)로 공유되어 있어야 함
 *       3) 장소 요약에서 영업 정보 한 줄(bh)·세부 분류(cat2)
 * 출력: {folder, at, items:[{name, px(경도), py(위도), mcidName, address, available, sid, bh?, cat2?}]}
 */
const SHARE_ID = /\b[0-9a-f]{32}\b/;
const LIST_API = 'https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares/';
async function getJson(url, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await get(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } }, 5000);
      const j = JSON.parse(await r.text());
      if (!r.ok) throw new Error(j.displayMessage || '네이버 응답 ' + r.status);
      return j;
    } catch (e) {
      last = e;
      if (/공유 정보/.test(e.message)) break;
      await sleep(300 * (i + 1));
    }
  }
  throw last;
}
export async function importList(url, opt = {}) {
  let id = (String(url).match(SHARE_ID) || [])[0];
  if (!id) {
    let host;
    try { host = new URL(url).hostname; } catch { throw new Error('올바른 공유 링크가 아닙니다'); }
    if (host !== 'naver.me') throw new Error('네이버 지도 공유 링크(naver.me)가 아닙니다');
    const r = await get(url, { redirect: 'manual' });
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
  await addHours(items.filter(b => b.sid && b.available).slice(0, opt.hoursMax ?? 300));
  return { folder: folder.name || '', at: Date.now(), items };
}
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
      await sleep(150);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}

/**
 * 실제 이동 시간
 * 입력: mode(car|taxi|transit), from·to — "경도,위도", env
 * 처리: 자동차·택시 → NCP Directions 5(trafast: 실시간 교통 반영 빠른길, ms → 분)
 *       대중교통 → ODsay 첫 경로 totalTime(분)
 * 출력: {minutes, km}
 */
export async function route(mode, from, to, env) {
  const [sx, sy] = String(from).split(',').map(Number), [ex, ey] = String(to).split(',').map(Number);
  if (![sx, sy, ex, ey].every(Number.isFinite)) throw new Error('좌표 형식이 잘못되었습니다');
  if (mode === 'transit') {
    if (!env.ODSAY_KEY) throw new Error('ODSAY_KEY 없음');
    const u = `https://api.odsay.com/v1/api/searchPubTransPathT?SX=${sx}&SY=${sy}&EX=${ex}&EY=${ey}&apiKey=${encodeURIComponent(env.ODSAY_KEY)}`;
    const j = await (await get(u)).json();
    const p = j.result && j.result.path && j.result.path[0];
    if (!p) throw new Error('대중교통 경로 없음');
    return { minutes: p.info.totalTime, km: p.info.totalDistance / 1000 };
  }
  if (!env.NCP_KEY_ID) throw new Error('NCP 키 없음');
  const u = `https://maps.apigw.ntruss.com/map-direction/v1/driving?start=${sx},${sy}&goal=${ex},${ey}&option=trafast`;
  const j = await (await get(u, { headers: ncpHeaders(env) })).json();
  const s = j.route && j.route.trafast && j.route.trafast[0].summary;
  if (!s) throw new Error('자동차 경로 없음');
  return { minutes: Math.round(s.duration / 60000) + (mode === 'car' ? 8 : 3), km: s.distance / 1000 };
}

/**
 * API 요청 처리(서버 종류와 무관)
 * 입력: pathname, searchParams(URLSearchParams), env, opt({hoursMax})
 * 처리: 경로별로 위 함수 호출, 오류는 502 + 메시지
 * 출력: {status, body} 또는 null(API 경로가 아님)
 */
export async function handleApi(pathname, sp, env, opt = {}) {
  try {
    if (pathname === '/api/health') return { status: 200, body: {
      ok: true, naverSearch: !!(env.NAVER_CLIENT_ID || env.NCP_KEY_ID), directions: !!(env.NCP_KEY_ID || env.ODSAY_KEY),
      mapKeyId: env.NAVER_MAP_KEY_ID || env.NCP_KEY_ID || '' } };
    if (pathname === '/api/search') return { status: 200, body: { items: await search(sp.get('q'), env) } };
    if (pathname === '/api/import') return { status: 200, body: await importList(sp.get('url') || '', opt) };
    if (pathname === '/api/route') return { status: 200, body: await route(sp.get('mode'), sp.get('from'), sp.get('to'), env) };
    return null;
  } catch (e) {
    return { status: 502, body: { error: e.message } };
  }
}
