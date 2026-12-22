/**
 * Cloudflare Pages Functions — /api/* 요청 처리
 * 입력: 요청(request), 환경변수·비밀값(env: Cloudflare 대시보드 → Settings → Variables and Secrets)
 * 처리: lib/api.mjs의 handleApi로 넘김. 무료 플랜은 요청 하나에 외부 호출 50번까지라 영업 정보는 35곳까지만 물어봄
 * 출력: JSON 응답(캐시 안 함)
 */
import { handleApi } from '../../lib/api.mjs';

export async function onRequest({ request, env }) {
  const u = new URL(request.url);
  const r = await handleApi(u.pathname, u.searchParams, env, { hoursMax: 35 });
  const { status, body } = r || { status: 404, body: { error: 'not found' } };
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
