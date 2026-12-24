import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_VIDEO_VIEW,
  SPLIT_BAR,
  SPLIT_MAX,
  SPLIT_MIN,
  buttonRoom,
  cleanVideo,
  cleanVideoView,
  dragSplit,
  floatRect,
  followStep,
  moveFloat,
  resizeFloat,
  splitKey,
  splitRects,
  videoAt,
  videoSoundOn,
  videoUsedElsewhere,
} from "./stageVideo.js";

const HOST = { w: 390, h: 480 };
const near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} ≠ ${b}`);
const inside = (host, r) => {
  assert.ok(r.left >= 7.99 && r.top >= 7.99, JSON.stringify(r));
  assert.ok(r.left + r.width <= host.w - 7.99 && r.top + r.height <= host.h - 7.99, JSON.stringify(r));
};

describe("영상 정보", () => {
  it("주소가 없으면 버리고, 이상한 값은 고친다", () => {
    assert.equal(cleanVideo(null), null);
    assert.equal(cleanVideo({ name: "a" }), null);
    const v = cleanVideo({ uri: "file:///a.mp4", offsetMs: "x", aspect: 0, sound: "on" });
    assert.deepEqual(v, {
      uri: "file:///a.mp4",
      name: "영상",
      offsetMs: 0,
      durationMs: 0,
      aspect: 0.2,
      sound: null,
      mirror: false,
      hidden: false,
    });
  });
  it("복사한 대형이 같이 쓰는 파일을 알아본다", () => {
    const shelf = { a: { uri: "x" }, b: { uri: "x" }, c: { uri: "y" } };
    assert.equal(videoUsedElsewhere(shelf, "a", "x"), true);
    assert.equal(videoUsedElsewhere(shelf, "c", "y"), false);
  });
  it("보기 설정: 없는 값은 기본값으로", () => {
    assert.deepEqual(cleanVideoView(null), DEFAULT_VIDEO_VIEW);
    const v = cleanVideoView({ mode: "split", tall: { side: "nowhere", ratio: 9 } });
    assert.equal(v.mode, "split");
    assert.deepEqual(v.tall, { side: "top", ratio: SPLIT_MAX });
  });
});

describe("떠 있는 창", () => {
  it("가로 · 세로 영상 모두 무대 칸 안에 비율대로", () => {
    for (const aspect of [16 / 9, 9 / 16, 1])
      for (const host of [HOST, { w: 1180, h: 500 }, { w: 800, h: 160 }])
        for (const size of [0.1, 0.42, 1]) {
          const r = floatRect(host, { ...DEFAULT_VIDEO_VIEW, size }, aspect);
          inside(host, r);
          near(r.width / r.height, aspect);
        }
  });
  it("끌면 그만큼 움직이고 가장자리에서 멈춘다", () => {
    const view = { ...DEFAULT_VIDEO_VIEW, x: 0.5, y: 0.5 };
    const a = floatRect(HOST, view, 16 / 9);
    const b = floatRect(HOST, moveFloat(HOST, view, 16 / 9, 20, -30), 16 / 9);
    near(b.left - a.left, 20);
    near(b.top - a.top, -30);
    inside(HOST, floatRect(HOST, moveFloat(HOST, view, 16 / 9, 9999, 9999), 16 / 9));
  });
  it("크기를 바꿔도 기준 자리는 그대로", () => {
    const view = { ...DEFAULT_VIDEO_VIEW, x: 0.2, y: 0.3 };
    const a = floatRect(HOST, view, 16 / 9);
    const b = floatRect(HOST, resizeFloat(HOST, view, 16 / 9, a.width + 40), 16 / 9);
    near(b.width, a.width + 40, 0.5);
    near(b.left, a.left, 0.5);
    near(b.top, a.top, 0.5);
    const c = floatRect(HOST, resizeFloat(HOST, view, 16 / 9, a.width + 20, { x: 0.5, y: 0.5 }), 16 / 9);
    near(c.left + c.width / 2, a.left + a.width / 2, 0.5);
  });
  it("아주 작게 줄였다가 바로 다시 키울 수 있다", () => {
    const small = resizeFloat(HOST, DEFAULT_VIDEO_VIEW, 9 / 16, 1);
    const a = floatRect(HOST, small, 9 / 16);
    const b = floatRect(HOST, resizeFloat(HOST, small, 9 / 16, a.width + 10), 9 / 16);
    near(b.width, a.width + 10, 0.5);
  });
});

describe("창 위 버튼", () => {
  it("폭에 들어가는 만큼만, 아무리 좁아도 하나는 둔다", () => {
    assert.equal(buttonRoom(36), 1);
    assert.equal(buttonRoom(77), 1);
    assert.equal(buttonRoom(78), 2);
    assert.equal(buttonRoom(113), 2);
    assert.equal(buttonRoom(114), 3);
    assert.equal(buttonRoom(600), 3);
  });
});

describe("나눠 보기", () => {
  it("두 칸과 손잡이가 겹치지 않고 꽉 찬다", () => {
    for (const side of ["top", "bottom", "left", "right"]) {
      const across = side === "left" || side === "right";
      const { video, bar, stage } = splitRects(HOST, { side, ratio: 0.4 });
      const parts = [video, bar, stage].map((r) => (across ? [r.left, r.width] : [r.top, r.height])).sort((p, q) => p[0] - q[0]);
      assert.equal(parts[0][0], 0);
      near(parts[1][0], parts[0][1]);
      near(parts[2][0], parts[1][0] + parts[1][1]);
      near(parts[2][0] + parts[2][1], across ? HOST.w : HOST.h);
      assert.equal(across ? bar.width : bar.height, SPLIT_BAR);
    }
    assert.equal(splitKey(HOST), "tall");
    assert.equal(splitKey({ w: 800, h: 300 }), "wide");
  });
  it("손잡이를 끈 만큼 커지고, 반대쪽이면 반대로", () => {
    near(dragSplit(HOST, { side: "top", ratio: 0.4 }, 0, 46.6), 0.5);
    near(dragSplit(HOST, { side: "bottom", ratio: 0.4 }, 0, 46.6), 0.3);
    assert.equal(dragSplit(HOST, { side: "left", ratio: 0.4 }, -9999, 0), SPLIT_MIN);
  });
});

describe("영상 소리", () => {
  it("고른 적이 없으면 음원이 없을 때만 낸다", () => {
    assert.equal(videoSoundOn({}, false), true);
    assert.equal(videoSoundOn({}, true), false);
  });
  it("고른 것이 있으면 음원이 있든 없든 그대로", () => {
    assert.equal(videoSoundOn({ sound: true }, true), true);
    assert.equal(videoSoundOn({ sound: false }, false), false);
  });
});

describe("곡에 맞춰 따라가기", () => {
  it("영상 시작 전 · 나오는 중 · 끝난 뒤", () => {
    assert.deepEqual(videoAt(1000, -3000, 10000), { at: 0, where: "before" });
    assert.deepEqual(videoAt(1000, 2000, 10000), { at: 3, where: "in" });
    assert.equal(videoAt(9000, 2000, 10000).where, "after");
    assert.equal(videoAt(9e6, 0, 0).where, "in");
  });
  it("조금 어긋나면 배속으로, 많이 어긋나면 옮겨서", () => {
    assert.deepEqual(followStep(10.01, 10, 1), { seek: false, rate: 1 });
    assert.ok(followStep(10.1, 10, 1).rate < 1);
    assert.ok(followStep(9.9, 10, 0.5).rate > 0.5);
    assert.equal(followStep(12, 10, 1).seek, true);
  });
  it("몇 초 안에 맞춰진다 (소리를 내는 중이면 조금 더 천천히)", () => {
    for (const [loud, looks] of [
      [false, 12],
      [true, 26],
    ]) {
      let video = 0;
      let song = 0.45;
      for (let i = 0; i < looks; i += 1) {
        const { rate } = followStep(video, song, 1, loud);
        video += rate * 0.25;
        song += 0.25;
      }
      near(video, song, 0.06);
    }
  });
  it("그림만 보일 때는 조금 어긋난 것을 1초 안에 따라잡는다", () => {
    let video = 0;
    let song = 0.1;
    for (let i = 0; i < 3; i += 1) {
      video += followStep(video, song, 1).rate * 0.25;
      song += 0.25;
    }
    near(video, song, 0.03);
  });
});
