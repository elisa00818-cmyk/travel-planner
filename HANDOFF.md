# 여행 동선 도우미 — 작업 인계 문서 (새 세션용)

> 새 세션에서는 이 파일을 먼저 읽고 이어서 작업하세요.
> 전체 사용법과 설명은 `README.md`에 있어요. 이 문서는 **지금까지 한 일, 현재 상태, 남은 일**만 정리해요.

## 1. 프로젝트 한 줄 요약
네이버 지도 저장 리스트를 가져와서 숙소를 중심으로 여러 날의 최적 동선을 짜 주는 웹사이트예요. 영업시간, 웨이팅, 우선순위, 고정 시간, 이동수단, 여행 스타일을 고려해요.
- 기간: 3주 과제
- 사용자: 여행 계획자
- 범위: 대한민국 전 지역
- 연계 앱: 네이버 지도
- 규칙: 코드에는 입력-처리-출력 독스트링을 달아요.

## 2. 배포 상태
- **공개 페이지 (claude.ai 아티팩트):** https://claude.ai/artifact/5YdXfb1pnyahWHVci5v29i
  - slug: `24cf1f85-587a-43aa-a50d-5d3335a00f05`
  - 제목: `여행 동선 도우미`
  - 공개 범위: public. 다시 올릴 때 `shared_live: "public"`과 `artifact_title`을 함께 넘겨야 해요.
  - 마지막 버전: `1797559978-74fc`. 실제로 올리기 전에 `get_artifact`로 현재 버전을 다시 확인하세요.
  - 올려 둔 파일: `index.html`, `kr-sgg.json`, `vendor/leaflet.js`, `vendor/leaflet.css`
  - capabilities: `{downloads:{}}`. 파일 저장 기능에 쓰여요.
- **비공개 미리보기 아티팩트:** https://claude.ai/artifact/2onQ6QEE95RFEUjU3djYFg (slug `0ea15466-74c4-4b3d-a07e-9eba941b4d7f`). 작업 중 변경은 여기에 먼저 올려 보여 줘요. 사용법은 `CLAUDE.md` 참고.
- **GitHub 저장소:** `elisa00818-cmyk/travel-planner` (비공개, 기본 브랜치 `main`). 모든 파일이 올라가 있어요.
- **서버 버전(`server.js`)은 아직 배포하지 않았어요.** Render 배포용 `render.yaml`만 준비돼 있어요.

## 3. 파일 구성
| 파일 | 역할 |
|---|---|
| `index.html` | 앱 전체 (약 1450줄). 입력 폼, 플래너, 지도, 출력, 파일 저장 |
| `server.js` | 선택용 Node 18+ 서버(의존성 없음). `/api/health`, `/api/search`, `/api/import`(리스트와 영업시간), `/api/route`, 정적 파일 제공 |
| `tools/build-preview.js` | 채팅 앱 옆 패널에서 볼 단일 파일 미리보기(`preview/index.html`)를 만들어요. 작업 순서는 `CLAUDE.md` 참고 |
| `tools/bookmarklet.js` | 네이버 지도 페이지에서 실행하는 북마클릿 원본. terser로 압축해 `index.html`의 `#bm` href에 넣어요 |
| `app/` | PWA 파일: `manifest.webmanifest`(안드로이드 공유 대상 `share_target`), `sw.js`, 아이콘 |
| `kr-sgg.json` | 시군구 경계 지도 데이터 (KOSTAT 2018 TopoJSON) |
| `vendor/` | Leaflet 1.9.4 (CDN이 막혀서 직접 넣었어요) |
| `package.json`, `render.yaml` | 서버 실행과 Render 배포 설정 |
| `docs/premortem.md` | 사전 부검 한 장 정리(팀·발표용) |

## 4. 핵심 기술 메모
### 아티팩트 환경의 제약
- 다른 주소로 fetch할 수 없어요. `nmap://` 링크와 `alert`/`confirm`도 막혀 있어요.
- 그래서 아티팩트 안에서는 **링크만 붙여서 바로 가져오기가 불가능**해요.
  - 컴퓨터: 북마클릿으로 가져와요.
  - 휴대폰: 복사·붙여넣기 마법사로 가져와요.
  - 링크만 붙여서 가져오기는 서버 모드에서만 돼요.

### 네이버 비공식 주소
- **저장 리스트:** `pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares/{32자리hex}/bookmarks?start=N&limit=500`
  - 각 항목에 sid, name, px, py, mcidName, address가 들어 있어요.
- **장소 요약 (영업시간):** `map.naver.com/p/api/place/summary/{sid}`
  - `data.placeDetail.businessHours.description`에 있어요.
  - 조회한 시각 기준의 한 줄 상태예요. 예: "22:00에 영업 종료".
- **검색:** `map.naver.com/p/api/search/allSearch`는 캡차가 떠서 쓰지 않아요.
- **단축 링크:** `naver.me/...`는 `map.naver.com/p/favorite/sharedPlace/folder/{id}`로 이동해요.
- **테스트용 리스트:**
  - `naver.me/x0O9xRnV`: 28곳. 21곳에 영업시간이 있어요.
  - `naver.me/GOPkA2jH`: 674곳.

### 플래너 (`index.html` 안)
- **`makePlan()`:** 먼저 `planCore(1)`을 돌려요. 그 결과 빠진 장소가 있으면 `planCore(0.15)`와 `planCore(0)`도 돌려 비교해요.
  - 점수: 넣은 장소마다 2^w를 더한 값.
  - 빈 날이 더 늘지 않는 경우에만 점수가 높은 쪽을 골라요.
- **`planCore(bal)`의 순서:**
  1. 고정 시간 장소를 먼저 넣어요.
  2. 우선순위가 높은 장소부터 비용이 가장 적게 드는 자리에 끼워 넣어요.
  3. 우선순위 1–2인 장소는 맞바꾸기를 시도해요.
  4. 지역 탐색: 2-opt, or-opt, 날짜 간 이동과 교환, 빠진 장소 다시 넣기.
  5. 정류장이 3–7곳인 날은 가능한 순서를 모두 따져 봐요.
- **날짜 분배 벌점:** 하루 목표 개수 = 그날 쓸 수 있는 시간에 비례해서 나눈 값.
  - `pen = 25·bal·(n−목표)² + (빈 날이면 240·bal)`
- **비용:** `이동시간 + 0.3·대기시간 + 요금/1500`
- **이동수단 (`travel()`):**
  - 걷기: 1.2km 이하일 때.
  - 택시: 대중교통보다 20분 이상 빠르고, 40km 이하일 때만 써요.
  - 렌터카: 첫날 "받기", 마지막 날 "반납" 정류장을 넣어요.
- **우선순위:** 내부 값 w는 5가 가장 중요해요. 화면에는 `6−w`로 보여서 **1이 가장 중요**해요.
- **특이사항 파싱 (`parseNotes`):** 짐 맡기기, 휴식, 걷기 싫음/좋음, 늦잠(+60분), 일찍(−60분), 택시 싫음/위주, 렌터카, 아이·부모님(+10분 여유)을 알아들어요.
- **입력 반영 방식:** 입력을 바꾸면 "바뀜" 표시만 해요. 「일정에 적용」 버튼(`applyPlan()`)을 눌러야 다시 계산해요.
- **저장:**
  - localStorage 키: `tripPlanner.v1`
  - 파일 저장: `.ics`, `.html`, `.json`. `.json`은 다시 불러올 수 있어요.
- **테스트용 훅:** `window.__tp = {makePlan, simulate, cost, getS, setS, reset, apply}`
- **TDZ 주의:** 시작 렌더에서 쓰는 헬퍼(defMeals, isMeal, hoursOn, defFare, WX, getSample)는 스크립트 위쪽에 둬요.

### 개발 환경 팁
- 이 컨테이너에서는 Node의 fetch가 프록시를 거치면 불안정해요. 테스트할 때는 curl로 fetch를 대신하는 shim을 썼어요(스크래치패드에 있었고, 새 세션에는 없어요).
- 아티팩트 미리보기 확인:
  ```
  python3 -I /mnt/skills/examples/artifact-emulator/scripts/auto_look.py see --source <폴더>
  ```

## 5. 지금까지 사용자 요청과 처리 결과
1. 최초 기능 명세: 구현 완료.
2. 사이트가 차단되는 문제: 수정 완료.
3. 네이버 저장 리스트 가져오기: 북마클릿과 붙여넣기 방식으로 동작해요. 28곳 실데이터로 검증했어요.
4. 초기화 기능, 택시 편향 완화, 렌터카 정류장, 출발·도착지 쉽게 입력하기, 이모지 마커, 실제 지도: 완료.
5. 가져오기 안내 단순화: 링크 입력칸 하나와 단계별 안내로 바꿨어요.
6. 네이버 영업시간 가져오기: 완료.
7. 적용 버튼, 모바일 개선, 우선순위 1=최고, 최적 경로 검토, 파일 저장: 완료.
   - 경로 검토 결과: 모든 사례에서 이동시간이 줄었고(예: 1294분 → 955분), 하루 안의 순서가 가능한 순서 전체를 따져 본 최적 순서와 같았어요.
8. 중간 날짜가 비는 문제: 균형 벌점, 빈 날 벌점, 대체 계획을 넣어 고쳤어요. 14개 사례 모두 빈 날이 없어요.
9. "1년 뒤 망했다면 왜?" 사전 부검: 채팅으로 답했어요. 주요 이유는 아래와 같아요.
   1. 네이버 비공식 주소에 의존 (차단, 캡차, 약관)
   2. 가져오기 과정이 번거로워 사용자가 떠남 (아이폰은 공유로 받기가 안 됨)
   3. 추정 이동시간과 영업시간 정보가 부정확함
   4. 1년에 몇 번 안 쓰는 서비스
   5. 수익 모델이 약함
   6. 네이버가 같은 기능을 직접 낼 위험
   7. 혼자 운영하는 부담과 개인정보 문제

## Cloudflare 사이트 (2026-12-23 확인)
- 주소: https://travel-planner-ccm.pages.dev (GitHub `main` 연결, 자동 배포). 사이트·`/api/health`·네이버 저장 리스트 가져오기 ✅
- NCP Maps Application `travel-planner` 등록(Dynamic Map·Geocoding·Directions 5), Web 서비스 URL 등록됨. Client ID `0eks9vfkz3`(공개용).
- ✅ 2026-12-23 NCP 키 적용 확인: 네이버 지도 표시(사용자 화면 확인), Geocoding(주소 검색), Directions 5(부산역→해운대 17.7km, 자동차 48분) 모두 동작.
- 다음 후보: 네이버 개발자센터 '검색' API 키(가게 이름 검색), ODsay(대중교통), 교수님 피드백 반영.
- ⚠️ Client Secret이 대화 캡처에 노출됐음 → NCP에서 재발급 권장.
- 이 세션용 클라우드 환경 `travel-planner`: pages.dev 사이트·네이버 주소 접속 허용.

## 서울 예시 (2026-12-29)
- `?ex=seoul`로 열면 서울 2박 3일 예시(포스터 QR용)를 손대지 않은 예시로 엶. 데이터는 `index.html`의 `SEOUL_EX`(사용자 계획 파일에서 점심 11:30–13:30, 도취·하우스 오브 블루·뮤추얼사운드클럽 영업 시작 시각을 네이버 정보대로 채움).
- 포스터: `docs/작품11_포스터_서울.pptx`(QR = https://travel-planner-ccm.pages.dev/?ex=seoul).

## 백업 지점
- `backup/2026-12-22` 브랜치 = 커밋 `bc03ca5` (Cloudflare Pages + 네이버 지도 연동까지). 되돌리려면 이 브랜치에서 다시 시작하면 돼요.

## 6. 남은 일 / 제안했지만 답을 아직 받지 못한 것
- [ ] **서버 버전 배포:** GitHub에 올리고 Render로 띄우면, 휴대폰에서도 링크만 붙여서 가져오기가 돼요. Render 계정이 필요해요.
- [x] **사전 부검 내용을 한 장짜리 문서로 정리:** `docs/premortem.md`에 정리했어요.
- [x] 장소 이름만 붙여 넣기(위치는 Claude 웹 검색으로 찾음), 저장 리스트 📌 버튼 자동 넘기기, 최근 리스트 다시 가져오기 — 2026-12-19
  - 미리보기 아티팩트 capabilities: `{downloads:{}, sample:{webSearch:true}}`. **공개 페이지에 올릴 때도 먼저 같은 선언을 해야 해요**(`declare_capabilities`).
- [x] 식사 설정(아침·점심·저녁, 시간대, 자유 식사 시간), 밥집은 끼니마다 한 곳만 — 2026-12-19
  - 자유 식사 때문에 예시 여행(부산 3일)은 11곳 → 9곳만 들어가요(식사 시간이 생겨서). 자유 식사를 끄면 예전처럼 더 들어가요.
- [x] 2026-12-19 (미리보기에만 반영, 공개 페이지는 아직 예전 버전):
  - Plan A 추천 / B 이동 최소 / C 여유롭게 (`PLAN_DEF`, `computeAlts`, `renderPlans`). C는 우선순위 4·5를 빼요.
  - 교통비 설정(`defFare`, 6번 위 3번 섹션 `details.fare`): 인원, 하루 예산, 대중교통·택시·자가용 요금, 심야 할증. 예산을 넘으면 택시를 안 써요.
  - 교통 정체 추정(`trafficF`, 시간대·요일 모델)과 날씨(`WX`, 날짜별 선택·Claude 예보 버튼). 실시간 교통이 아니라 추정이에요.
  - 영업시간 채우기(Claude 웹 검색, `p.week` 요일별 시간). 네이버 요일별 영업시간은 이 컨테이너에서 닿는 주소로는 못 가져와요(summary는 한 줄 설명만).
  - 휴무·영업 종료로 빠진 곳에 "근처 대안 추천", 자유 식사 시간에 "근처 밥집 추천" (Claude).
  - 모바일: 아래 바에 입력/일정 탭, 3–5번 섹션 아코디언, 장소 카드 접기, 터치 영역 44px.
- [x] 2026-12-19 내 여행(여러 여행 저장): localStorage `tripPlanner.trips`(tid → 여행). `save()`가 지금 여행을 목록에도 덮어써요(손대지 않은 예시·빈 여행은 제외).
  머리글 「📂 내 여행」 창: 이름 바로 고치기, 섹션별로 보기(여행 정보·장소·일정·넣지 못한 곳, 일정은 `S.snap` 저장본), 열기·복사본·삭제(되돌리기), 「이 부분 고치기」로 해당 섹션 이동.
  「＋ 새 여행」은 지우지 않고 새 여행을 만들어요(빈 여행 / 지금 여행 복사). 고른 Plan(`S.planSel`)도 기억해요. 계획 파일 불러오기는 새 여행으로 들어가요.
- [x] 2026-12-21 중간에 숙소 바꾸기: `S.stays[{id,date(첫 밤),name,lat,lng,in,out,bag}]`, `nightHotel(date)`가 밤별 숙소를 정해요.
  `dayCtx`: 전날 밤 숙소에서 출발, 그날 밤 숙소로 귀가. 옮기는 날은 체크아웃 시각 전에 출발하고, `bag`이 켜져 있으면 새 숙소에 짐부터 맡겨요(`bag3`). 위치 칸 키 `stay:{id}`는 `locOf()`로 찾아요.
- [x] 2026-12-21 공개 페이지에 반영(버전 `1797894194-c483`, capabilities `{downloads:{}, sample:{webSearch:true}}`). 교수님 피드백용으로 카카오톡 공유 예정.
- [x] 2026-12-22 Cloudflare Pages + NCP Maps(교수님 제안): `lib/api.mjs`(공용 API 로직) ← `functions/api/[[path]].js`(Cloudflare), `server.js`(Render·로컬).
  `tools/build-cf.js` → `dist/`, `wrangler.toml`. `/api/health`가 `mapKeyId`를 주면 `loadNaverMap()`이 Leaflet을 네이버 지도로 바꿔요(인증 실패 시 되돌림).
  /api/search: 검색 API 키 없으면 NCP Geocoding. 사용자 할 일: NCP·Cloudflare 가입과 키 입력(`docs/cloudflare.md`). 실제 키·실제 Cloudflare로는 아직 시험 못 함.
- [ ] (아이디어) 네이버 의존 더 줄이기: 카카오·구글 목록 지원, 공식 API나 제휴 검토.
- [ ] (아이디어) 실제 길찾기 API로 이동시간 보정을 기본으로 하기, 여행 중에 쓰는 "다음 장소" 모드.

## 7. ⚠️ 새 세션에서 이어 가려면
이 클라우드 컨테이너는 세션이 끝나면 **사라져요.** 새 세션에서는 아래 중 하나로 파일을 다시 가져와야 해요.
1. **GitHub 저장소 (완료):** 새 세션을 만들 때 `elisa00818-cmyk/travel-planner`를 선택하면 바로 이어서 작업할 수 있어요.
2. **`travel-planner.zip` 받아 두기:** 새 세션에 올려서 풀면 돼요.
3. **아티팩트에서 받기:** `index.html`, `kr-sgg.json`, `vendor/`는 아티팩트에서 다시 받을 수 있어요(`read_artifact`, `list_files`).
   - 단, `server.js`, `tools/`, `app/`, `README.md`, `HANDOFF.md`는 아티팩트에 없어요.
