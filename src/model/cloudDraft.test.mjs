import assert from "node:assert/strict";
import test from "node:test";
import {
  addSent,
  audioExt,
  detached,
  isCloudId,
  reconcile,
  sameContent,
  saveFailure,
  uploadName,
  willRetry,
} from "./cloudDraft.js";
import { createInitialDoc, pickDoc } from "./formationModel.js";

const doc = () => pickDoc(createInitialDoc("새 대형", [{}, {}, {}]));
const copy = (value) => JSON.parse(JSON.stringify(value));

test("id 로 기기 대형과 클라우드 대형을 가린다", () => {
  assert.equal(isCloudId("66f0a1b2c3d4e5f601234567"), true);
  assert.equal(isCloudId("local_m1abc_12"), false);
  assert.equal(isCloudId("66f0a1b2c3d4e5f60123456"), false);
  assert.equal(isCloudId(undefined), false);
});

test("서버가 다듬은 값은 같은 내용이다", () => {
  const mine = doc();
  const id = mine.dancers[0].id;
  const f = mine.formations[0];
  f.positions[id] = { x: 1.23456, y: 0, facing: 0, level: 0 };
  f.note = "메모 ";
  f.centerId = null;
  mine.dancers[0].color = "#FF655C";
  const server = copy(mine);
  server.formations[0].positions[id] = { x: 1.23, y: 0 };
  server.formations[0].note = "메모";
  server.formations[0].curves = {};
  server.dancers[0].color = "#ff655c";
  server.dancers[0].memberId = null;
  assert.equal(sameContent(mine, server), true);
});

test("자리 · 이름 · 순서가 다르면 다른 내용이다", () => {
  const mine = doc();
  const id = mine.dancers[0].id;
  const moved = copy(mine);
  moved.formations[0].positions[id].x += 0.5;
  assert.equal(sameContent(mine, moved), false);
  const zero = copy(mine);
  zero.formations[0].positions[id] = { x: 0, y: 0 };
  const gone = copy(zero);
  delete gone.formations[0].positions[id];
  assert.equal(sameContent(zero, gone), false);
  const renamed = copy(mine);
  renamed.title = "다른 이름";
  assert.equal(sameContent(mine, renamed), false);
  assert.equal(sameContent({ ...mine, title: "Intro" }, { ...mine, title: "INTRO" }), false);
  const swapped = copy(mine);
  swapped.dancers.reverse();
  assert.equal(sameContent(mine, swapped), false);
});

test("서버와 맞추기: 고친 것이 없으면 서버 것, 버전이 같으면 그대로", () => {
  const mine = doc();
  const newer = { ...copy(mine), title: "서버에서 바꿈" };
  assert.equal(reconcile(null, { version: 3, doc: newer }), "server");
  assert.equal(reconcile({ version: 3, doc: mine, edited: true }, { version: 3, doc: mine }), "keep");
  assert.equal(reconcile({ version: 3, doc: mine, edited: false }, { version: 4, doc: newer }), "server");
});

test("서버와 맞추기: 둘 다 바뀌면 충돌, 내가 보낸 것이 이미 저장됐으면 버전만", () => {
  const mine = doc();
  const newer = { ...copy(mine), title: "서버에서 바꿈" };
  assert.equal(reconcile({ version: 3, doc: mine, edited: true }, { version: 4, doc: newer }), "conflict");
  assert.equal(reconcile({ version: 3, doc: mine, edited: true }, { version: 4, doc: copy(mine) }), "adopt");
});

test("서버와 맞추기: 답을 못 받은 내 저장 위에 더 고쳤으면 충돌이 아니다", () => {
  const first = { ...doc(), title: "먼저 보낸 것" };
  const more = { ...copy(first), title: "그 뒤에 더 고친 것" };
  const sent = addSent([], first);
  assert.deepEqual(addSent(sent, copy(first)), sent);
  assert.equal(reconcile({ version: 3, doc: more, edited: true, sent }, { version: 4, doc: copy(first) }), "adopt");
  const other = { ...copy(first), title: "남이 고친 것" };
  assert.equal(reconcile({ version: 3, doc: more, edited: true, sent }, { version: 4, doc: other }), "conflict");
  let many = sent;
  for (let i = 0; i < 50; i += 1) many = addSent(many, { ...first, title: String(i) });
  assert.equal(many.length, 20);
});

test("저장하지 못한 까닭", () => {
  assert.equal(saveFailure(undefined), "offline");
  assert.equal(saveFailure(401), "signin");
  assert.equal(saveFailure(403), "denied");
  assert.equal(saveFailure(404), "gone");
  assert.equal(saveFailure(409), "conflict");
  assert.equal(saveFailure(400), "invalid");
  assert.equal(saveFailure(413), "invalid");
  assert.equal(saveFailure(500), "error");
  assert.deepEqual(["offline", "error"].map(willRetry), [true, true]);
  assert.deepEqual(["signin", "conflict", "gone", "denied", "invalid"].map(willRetry), [false, false, false, false, false]);
});

test("기기와 클라우드를 오갈 때 음원 · 팀원 연결은 뺀다", () => {
  const mine = { ...doc(), audioAssetId: "66f0a1b2c3d4e5f601234567" };
  mine.dancers[0].memberId = "66f0a1b2c3d4e5f601234568";
  const out = detached(mine);
  assert.equal(out.audioAssetId, null);
  assert.equal(out.dancers[0].memberId, null);
  assert.equal(out.dancers[0].name, mine.dancers[0].name);
  assert.equal(mine.dancers[0].memberId, "66f0a1b2c3d4e5f601234568");
});

test("올릴 음원 이름: 못 쓰는 확장자는 실제 파일의 것으로", () => {
  assert.equal(uploadName("노래.mp3", "file:///a/audio_1.mp3"), "노래.mp3");
  assert.equal(uploadName("연습 영상.mp4", "file:///a/audio_1.m4a"), "연습 영상.m4a");
  assert.equal(uploadName("노래", "file:///a/audio_1.wav"), "노래.wav");
  assert.equal(uploadName("", "file:///a/audio_1.m4a"), "음원.m4a");
  assert.equal(uploadName("노래.wma", "file:///a/audio_1.wma"), null);
});

test("받은 음원의 확장자는 주소에서", () => {
  assert.equal(audioExt("https://x.test/a/b.mp3?X-Amz-Signature=a.b"), "mp3");
  assert.equal(audioExt("https://x.test/a/b"), "m4a");
});
