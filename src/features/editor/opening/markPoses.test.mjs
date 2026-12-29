import assert from "node:assert/strict";
import { test } from "node:test";
import { DOT, POSE_BOX, POSES } from "./markPoses.ts";

const FRONT = 5;

test("모든 대형에 여섯 사람이 겹치지 않고 선다", () => {
  for (const pose of POSES) {
    assert.equal(pose.length, 6);
    pose.forEach(([x, y], i) =>
      pose.slice(i + 1).forEach(([x2, y2]) => assert.ok(Math.hypot(x2 - x, y2 - y) > DOT * 1.1, `${x},${y} · ${x2},${y2}`)),
    );
  }
});

test("모든 대형이 정한 크기 안에 들어간다", () => {
  for (const [x, y] of POSES.flat()) {
    assert.ok(Math.abs(x) + DOT / 2 <= POSE_BOX.w / 2 + 1e-9, `${x}`);
    assert.ok(Math.abs(y) + DOT / 2 <= POSE_BOX.h / 2 + 1e-9, `${y}`);
  }
});

test("한 바퀴 돌면 처음과 똑같은 그림이 된다", () => {
  const picture = (pose) => pose.map(String).sort();
  assert.deepEqual(picture(POSES.at(-1)), picture(POSES[0]));
  assert.deepEqual(POSES.at(-1)[FRONT], POSES[0][FRONT]);
});
