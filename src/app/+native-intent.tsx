import { isWaitingForReturn } from "@/lib/account/authReturn";
import { catchIncoming } from "@/lib/media/incomingFile";

/**
 * 밖에서 앱으로 들어온 주소를 화면 주소로 바꾼다.
 * 다른 앱에서 연 영상 · 음원은 open 화면이 받는다.
 * 브라우저 창에서 돌아오는 주소(…auth?ticket=…)는 창을 연 쪽(lib/account/authReturn.ts)이 기다리고 있으면 그쪽이 받는다.
 * 기다리는 쪽이 없으면 auth 화면이 이어서 마친다: 그사이 앱이 꺼졌거나, 앱에 먼저 왔다가 남은 창으로 돌아가 로그인했을 때다.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (catchIncoming(path, initial)) return "/open";
  return isWaitingForReturn() && /(^|\/)auth(\?|$)/.test(path) ? null : path;
}
