/**
 * 브라우저 창에서 돌아오는 주소(…auth?ticket=…)로는 화면을 옮기지 않는다: 창을 연 쪽(lib/account/authReturn.ts)이 받는다.
 * 그사이 앱이 꺼졌다가 이 주소로 켜졌으면(initial) auth 화면이 받는다.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  return !initial && /(^|\/)auth(\?|$)/.test(path) ? null : path;
}
