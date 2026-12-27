import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { incomingKind, uriName } from "./incoming.js";

const INBOX = "file:///private/var/mobile/Containers/Data/Application/A1/Documents/Inbox/";

describe("다른 앱에서 연 파일", () => {
  it("안드로이드는 content 주소만 받는다", () => {
    assert.equal(incomingKind("content://media/external/video/media/31", "android"), "file");
    assert.equal(incomingKind("file:///data/user/0/com.just2jb.formation/files/yeogi-player/media_1.mp4", "android"), null);
    assert.equal(incomingKind("content://media/external/video/media/31", "ios"), null);
  });

  it("iOS 는 받은 파일함에 든 것만 받는다", () => {
    assert.equal(incomingKind(`${INBOX}clip.mp4`, "ios"), "file");
    assert.equal(incomingKind("file:///private/var/A1/tmp/com.just2jb.formation-Inbox/clip.mp4", "ios"), "file");
    assert.equal(incomingKind("file:///private/var/A1/Documents/yeogi-player/media_1.mp4", "ios"), null);
    assert.equal(incomingKind(`${INBOX}../Inbox/clip.mp4`, "ios"), null);
    assert.equal(incomingKind(`${INBOX}a/clip.mp4`, "ios"), null);
  });

  it("공유로 받은 것을 알아본다", () => {
    assert.equal(incomingKind("com.just2jb.formation://expo-sharing", "android"), "shared");
    assert.equal(incomingKind("com.just2jb.formation:///expo-sharing?x=1", "ios"), "shared");
    assert.equal(incomingKind("com.just2jb.formation://expo-sharing-other", "android"), null);
  });

  it("다른 주소는 그대로 둔다", () => {
    for (const url of ["com.just2jb.formation://auth?ticket=1", "com.just2jb.formation://open", "/play/a", "com.just2jb.formation://", ""]) assert.equal(incomingKind(url, "android"), null);
  });

  it("주소에서 이름을 읽는다", () => {
    assert.equal(uriName(`${INBOX}%EC%97%B0%EC%8A%B5%201.mp4`), "연습 1.mp4");
    assert.equal(uriName(`${INBOX}100%.mp4`), "100%.mp4");
    assert.equal(uriName("content://media/31?x=/2"), "31");
  });
});
