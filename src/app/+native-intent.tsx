import { catchIncoming } from "@/lib/media/incomingFile";

/**
 * 밖에서 앱으로 들어온 주소를 화면 주소로 바꾼다.
 * 다른 앱에서 연 영상 · 음원은 open 화면이 받는다.
 * 브라우저 창에서 돌아오는 주소(…auth?ticket=…)로는 화면을 옮기지 않는다: 창을 연 쪽(lib/account/authReturn.ts)이 받는다.
 * 그사이 앱이 꺼졌다가 이 주소로 켜졌으면(initial) auth 화면이 받는다.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (catchIncoming(path, initial)) return "/open";
  return !initial && /(^|\/)auth(\?|$)/.test(path) ? null : path;
}
