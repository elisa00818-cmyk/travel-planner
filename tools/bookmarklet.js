// 네이버 지도 '저장 리스트' 화면에서 누르는 북마크 버튼(북마클릿) 원본
// 입력: 지금 열려 있는 네이버 지도 공유 리스트 화면의 주소(…/folder/{32자리 ID})
// 처리: 1) 네이버 지도 웹과 같은 주소에서 리스트 데이터를 500곳씩 받아(빈 응답이면 재시도) 필요한 필드만 추림
//       2) 장소마다 네이버 지도의 장소 요약(/p/api/place/summary/{장소ID})에서 영업 정보 한 줄을 받아 붙임
//          (예: "10:00에 영업 시작", "22:00에 영업 종료", "21:30에 라스트오더", "12/18 휴무")
//          — 네이버가 '지금 시각 기준' 상태만 주므로 요일별 전체 영업시간은 아님. 3곳씩 천천히 요청,
//            실패가 이어지면 영업 정보만 건너뜀
// 출력: 이 탭을 여행 동선 도우미가 열었으면(‘네이버 지도에서 열기’) 그 탭으로 바로 보냄(postMessage) — 받았다는 답이 오면 끝
//       답이 없으면 클립보드에 복사({trip:1, folder, at(조회 시각), bookmarkList}) — 여행 동선 도우미에서 Ctrl+V 하면 들어감
(async () => {
  const m = location.href.match(/[0-9a-f]{32}/);
  if (!m) { alert('네이버 지도에서 공유된 저장 리스트 화면(공유 링크를 연 화면)에서 눌러 주세요.'); return; }
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:2147483647;background:#006d77;color:#fff;font:600 15px sans-serif;padding:10px 16px;border-radius:10px;box-shadow:0 4px 16px #0005';
  const say = t => { box.textContent = t; };
  document.body.appendChild(box); say('여행도우미: 리스트 읽는 중…');
  let f = {}, l = [];
  for (let s = 0; s < 5000; s += 500) {
    let j = null;
    for (let t = 0; t < 4 && !j; t++) {
      try { const r = await fetch('https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares/' + m[0] + '/bookmarks?start=' + s + '&limit=500'); j = await r.json(); } catch (e) {}
    }
    if (!j || !j.bookmarkList) { box.remove(); alert('리스트를 읽지 못했습니다. 리스트가 공개(또는 링크 공개)인지 확인해 주세요.'); return; }
    f = j.folder || f; l = l.concat(j.bookmarkList);
    if (j.bookmarkList.length < 500 || l.length >= (f.bookmarkCount || 0)) break;
  }
  const out = l.map(b => ({ name: b.displayName || b.name, px: b.px, py: b.py, mcidName: b.mcidName, address: b.address, available: b.available, sid: b.sid }));
  // 영업 정보: 많으면 물어보고, 3곳씩 차례로
  const want = out.filter(b => b.sid && b.available !== false);
  let hoursOk = 0;
  if (want.length && (want.length <= 150 || confirm(want.length + '곳의 영업 정보도 가져올까요? (약 ' + Math.ceil(want.length / 6 / 60) + '분)\n취소를 누르면 장소만 복사합니다.'))) {
    let i = 0, fails = 0;
    const one = async b => {
      try {
        const r = await fetch('/p/api/place/summary/' + b.sid, { credentials: 'include' });
        const d = (await r.json()).data.placeDetail;
        if (d) { if (d.businessHours && d.businessHours.description) { b.bh = d.businessHours.description; hoursOk++; } if (d.category && d.category.category) b.cat2 = d.category.category; }
        fails = 0;
      } catch (e) { fails++; }
    };
    const worker = async () => { while (i < want.length && fails < 8) { const b = want[i++]; await one(b); say('여행도우미: 영업 정보 확인 중 ' + Math.min(i, want.length) + ' / ' + want.length); await new Promise(z => setTimeout(z, 150)); } };
    await Promise.all([worker(), worker(), worker()]);
  }
  box.remove();
  const txt = JSON.stringify({ trip: 1, at: Date.now(), folder: { name: f.name, bookmarkCount: f.bookmarkCount, shareId: m[0] }, bookmarkList: out });
  // 여행 동선 도우미 탭으로 바로 보내기: 답('trip:ok')이 1.5초 안에 오면 복사 단계 생략
  if (window.opener) {
    const got = await new Promise(res => {
      const on = e => { if (e.data === 'trip:ok') { removeEventListener('message', on); res(true); } };
      addEventListener('message', on);
      try { window.opener.postMessage(txt, '*'); } catch (e) { res(false); }
      setTimeout(() => { removeEventListener('message', on); res(false); }, 1500);
    });
    if (got) {
      document.body.appendChild(box);
      say('✓ 「' + f.name + '」 ' + l.length + '곳을 여행 동선 도우미에 넣었어요. 이 탭을 닫고 돌아가세요.');
      setTimeout(() => { try { window.close(); } catch (e) {} }, 1200);
      return;
    }
  }
  const done = '「' + f.name + '」 ' + l.length + '곳' + (hoursOk ? '(영업 정보 ' + hoursOk + '곳)' : '') + '을 복사했습니다. 여행 동선 도우미로 돌아가 Ctrl+V(맥 ⌘+V)를 누르세요.';
  try { await navigator.clipboard.writeText(txt); alert(done); }
  catch (e) {
    // 오래 걸리면 브라우저가 자동 복사를 막음 → 사용자가 한 번 누르는 복사 버튼
    const btn = document.createElement('button');
    btn.textContent = '「' + f.name + '」 ' + l.length + '곳 복사하기 (눌러 주세요)';
    btn.style.cssText = box.style.cssText + ';border:0;cursor:pointer;font-size:17px;padding:14px 22px';
    document.body.appendChild(btn);
    btn.onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(txt); ok = true; } catch (e2) {
        const a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select();
        try { ok = document.execCommand('copy'); } catch (e3) {} a.remove();
      }
      btn.remove(); alert(ok ? done : '복사가 막혀 있습니다. 브라우저 설정에서 클립보드 권한을 허용해 주세요.');
    };
  }
})();
