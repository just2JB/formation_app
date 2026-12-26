/** 다른 앱에서 연 파일의 주소 다루기 */

/**
 * 밖에서 온 주소가 파일인지.
 * "file": 이 주소의 파일 · "shared": 공유로 받은 것 (파일 주소는 공유 모듈에 묻는다) · null: 파일이 아니다
 * @param {string} url
 * @param {string} os
 */
export function incomingKind(url, os) {
  if (os === "android" && /^content:\/\//i.test(url)) return "file";
  // iOS 는 앱 폴더의 Inbox 에 복사해 두고 그 주소를 준다. 받은 파일은 옮기므로 다른 자리의 파일은 받지 않는다
  if (os === "ios" && /^file:\/\/.*\/([^/]+-)?Inbox\/[^/]+$/.test(url) && !/\/\.\.?\//.test(url)) return "file";
  if (os !== "web" && /^[a-z][a-z0-9+.-]*:\/\/\/?expo-sharing([/?]|$)/i.test(url)) return "shared";
  return null;
}

/** 주소 끝의 파일 이름 (사람이 읽는 글자로) */
export function uriName(uri) {
  const last = uri.split(/[?#]/)[0].split("/").pop() ?? "";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}
