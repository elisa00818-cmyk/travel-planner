# 여행 동선 도우미 — 작업 규칙

먼저 `HANDOFF.md`(현재 상태, 남은 일)를 읽으세요. 전체 설명은 `README.md`에 있어요.

## 채팅하며 사이트를 보고 고치는 방법
1. `index.html` 등을 고쳐요. 코드에는 입력-처리-출력 독스트링을 달아요.
2. Playwright로 확인해요: `node tools/build-preview.js`로 단일 파일 `preview/index.html`을 만들어 열고,
   오류가 없는지, 지도가 그려지는지 봐요. (`preview/`는 git에 올리지 않아요.)
   ⚠️ 이 HTML 파일을 `SendUserFile`로 보내면 패널에 **코드로만** 보여요. 사용자에게 보여 줄 때는 쓰지 마세요.
3. **사용자에게 보여 주기 = 비공개 미리보기 아티팩트를 갱신하기.**
   slug `0ea15466-74c4-4b3d-a07e-9eba941b4d7f`, 제목 `여행 동선 도우미 (미리보기)`, 주인만 볼 수 있음.
   주소: https://claude.ai/artifact/2onQ6QEE95RFEUjU3djYFg
   `get_artifact`로 버전을 확인하고 `publish_files`로 바뀐 파일만 올려요(`shared_live` 필요 없음).
   capabilities `{downloads:{}}`가 선언돼 있어요.
4. 사용자에게 미리보기 주소를 주고 의견을 받아요.
5. 사용자가 좋다고 하면 공개 페이지에도 반영해요:
   - 공개 페이지(아티팩트)에 올려요. slug `24cf1f85-587a-43aa-a50d-5d3335a00f05`.
     먼저 `get_artifact`로 현재 버전을 확인하고, `publish_files`에 `shared_live: "public"`,
     `artifact_title: "여행 동선 도우미"`를 넘겨요. 올리는 파일: `index.html`, `kr-sgg.json`, `vendor/leaflet.js`, `vendor/leaflet.css`.
   - 커밋하고 `main`에 바로 푸시해요(이 저장소는 PR 없이 작업해요).
   - `HANDOFF.md`의 아티팩트 버전과 남은 일을 갱신해요.
