# 여행 동선 도우미 — 작업 규칙

먼저 `HANDOFF.md`(현재 상태, 남은 일)를 읽으세요. 전체 설명은 `README.md`에 있어요.

## 채팅하며 사이트를 보고 고치는 방법
1. `index.html` 등을 고쳐요. 코드에는 입력-처리-출력 독스트링을 달아요.
2. 미리보기를 만들어요: `node tools/build-preview.js` → `preview/index.html`
   (Leaflet, 지도 데이터까지 한 파일에 넣은 것이라 혼자 열려요. `preview/`는 git에 올리지 않아요.)
3. Playwright로 열어 오류가 없는지, 지도가 그려지는지 확인해요.
4. `SendUserFile`로 `preview/index.html`을 `display: "render"`로 보내서 사용자가 앱 옆 패널에서 바로 보게 해요.
5. 사용자가 좋다고 하면:
   - 공개 페이지(아티팩트)에 올려요. slug `24cf1f85-587a-43aa-a50d-5d3335a00f05`.
     먼저 `get_artifact`로 현재 버전을 확인하고, `publish_files`에 `shared_live: "public"`,
     `artifact_title: "여행 동선 도우미"`를 넘겨요. 올리는 파일: `index.html`, `kr-sgg.json`, `vendor/leaflet.js`, `vendor/leaflet.css`.
   - 커밋하고 `main`에 바로 푸시해요(이 저장소는 PR 없이 작업해요).
   - `HANDOFF.md`의 아티팩트 버전과 남은 일을 갱신해요.
