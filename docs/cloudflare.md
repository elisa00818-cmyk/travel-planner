# Cloudflare 무료 사이트 + 네이버 지도(NCP Maps) 만들기

결과: `https://<프로젝트이름>.pages.dev` 주소의 무료 사이트.
- 지도: 네이버 지도(NCP Maps Dynamic Map)
- 네이버 저장 리스트를 링크만 붙여 넣어 가져오기(휴대폰 포함)
- 주소 → 좌표(Geocoding), 「실제 경로로 이동시간 보정」(Directions 5, 실시간 교통 반영)
- Claude 버튼(영업시간 채우기·근처 대안·날씨 예보)은 claude.ai 안에서만 보여요. 이 사이트에서는 자동으로 숨겨져요.

키가 하나도 없어도 사이트는 동작해요(그때는 기본 지도 + 리스트 가져오기). 키를 넣으면 네이버 지도와 경로 기능이 켜져요.

## 1. 네이버 클라우드 플랫폼(NCP) console에서 키 받기
1. https://www.ncloud.com 가입 → 로그인 → **Console**.
   - NCP는 무료 사용량 안에서도 **결제 수단 등록**을 요구할 수 있어요. 무료 한도와 요금은 console의 Maps 요금 안내에서 꼭 확인하세요.
2. 메뉴에서 **Services → Application Services → Maps**(또는 검색창에 "Maps")로 가서 **Application 등록**.
3. 등록 화면에서:
   - Application 이름: `travel-planner`
   - API 선택: **Dynamic Map**, **Geocoding**, **Directions 5** (Directions 15는 필요 없음)
   - 서비스 환경 → **Web 서비스 URL**: 아직 주소가 없으면 `http://localhost:8788`만 넣고, 3단계 뒤에 Cloudflare 주소를 추가해요.
4. 등록한 Application의 **인증 정보**에서 **Client ID**와 **Client Secret**을 복사해 둬요.
   - Client ID → `NCP_KEY_ID`, Client Secret → `NCP_KEY`
   - Client ID는 지도 표시용으로 웹페이지에 보이지만(원래 그런 키), 등록한 주소에서만 동작해요. **Client Secret은 절대 공개하지 마세요**(Cloudflare 비밀값에만 넣어요).

## 2. Cloudflare Pages에 올리기
1. https://dash.cloudflare.com 가입(무료) → 왼쪽 **Workers & Pages** → **Create** → **Pages** 탭 → **Connect to Git**.
   (화면이 Workers 위주로 바뀌었으면 "Looking to deploy Pages?" 쪽 링크를 누르세요.)
2. GitHub 연결을 허락하고 `elisa00818-cmyk/travel-planner` 저장소를 골라요(비공개 저장소 그대로 가능).
3. 빌드 설정:
   - Project name: `travel-planner` (주소가 `travel-planner.pages.dev`가 돼요. 이미 쓰는 이름이면 다른 이름)
   - Production branch: `main`
   - Framework preset: **None**
   - Build command: `node tools/build-cf.js`
   - Build output directory: `dist`
4. **Save and Deploy**. 1~2분 뒤 주소가 나와요.
5. 프로젝트 → **Settings → Variables and Secrets**(또는 Environment variables)에서 Production에 추가:
   - `NCP_KEY_ID` = Client ID (Text)
   - `NCP_KEY` = Client Secret (**Secret**으로)
   - (선택) `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` — 네이버 개발자센터 '검색' API. 가게·관광지 **이름**으로 위치를 찾을 때 더 정확해요(Geocoding은 주소만 찾아요).
   - (선택) `ODSAY_KEY` — 대중교통 실제 경로
6. **Deployments → 최근 배포 ⋯ → Retry deployment**로 다시 배포해야 키가 적용돼요.

## 3. 마무리: 네이버에 사이트 주소 등록
NCP console → Maps → Application 수정 → **Web 서비스 URL**에 `https://travel-planner.pages.dev`(받은 주소)를 추가하고 저장.
→ 사이트를 새로고침하면 지도 아래에 "지도: NAVER Maps"가 보여요. 인증에 실패하면 기본 지도로 바뀌고 안내 문구가 떠요.

## 이후 업데이트
`main`에 푸시하면 Cloudflare가 자동으로 다시 배포해요.

## 알아 둘 점
- Cloudflare 무료 플랜은 요청 하나에 외부 호출 50번까지라, 리스트를 가져올 때 영업 정보(한 줄)는 앞의 35곳까지만 붙여요.
- 네이버 저장 리스트 주소는 공식 공개 API가 아니어서 예고 없이 바뀔 수 있어요. Cloudflare 서버에서 네이버가 요청을 막으면 가져오기가 실패할 수 있어요(이 경우 Render 서버(`render.yaml`)를 쓰거나 📌 버튼 방식으로).
- 내 컴퓨터에서 미리 보기: `node tools/build-cf.js` 후 `npx wrangler pages dev` (키는 `.dev.vars` 파일에, git에 올리지 않음).
