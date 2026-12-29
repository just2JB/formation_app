/** 사용법 영상의 그림 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { CLIPS, CLIP_H, CLIP_IDS, CLIP_W, clipStep } from "./helperClips.js";

const shape = ({ d }, ms) => (typeof d === "string" ? d : d(ms));

describe("사용법 영상", () => {
  for (const id of CLIP_IDS) {
    const clip = CLIPS[id];
    test(`${id}: 처음부터 끝까지 그릴 수 있는 모양이다`, () => {
      for (let ms = 0; ms <= clip.ms; ms += 20) {
        clip.layers.forEach((layer, i) => {
          const d = shape(layer, ms);
          assert.match(d, /^M[-\d. MLQHVZhvaclz]*$/, `${id} ${i} ${ms}: ${d}`);
          for (const [, x, y] of d.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)) {
            assert.ok(Number(x) >= -12 && Number(x) <= CLIP_W + 12 && Number(y) >= -12 && Number(y) <= CLIP_H + 12, `${id} ${i} ${ms}: ${x} ${y}`);
          }
        });
      }
    });
    test(`${id}: 끝나면 처음과 같은 모양이라 이어진다`, () => {
      clip.layers.forEach((layer, i) => assert.equal(shape(layer, clip.ms), shape(layer, 0), `${id} ${i}`));
    });
    test(`${id}: 단계가 차례대로다`, () => {
      const { steps, ms } = clip;
      assert.equal(steps[0].at, 0);
      steps.forEach(({ at, still }, i) => {
        const next = steps[i + 1]?.at ?? ms;
        assert.ok(still > at && still < next && at < next, `${id} ${i}`);
        assert.equal(clipStep(clip, at), i);
        assert.equal(clipStep(clip, still), i);
      });
    });
  }

  test("움직이는 겹은 한 프레임에 멀리 뛰지 않는다", () => {
    // 재생 위치(구간 반복)는 되돌아가는 것이라 뺀다
    for (const id of CLIP_IDS.filter((one) => one !== "loop")) {
      CLIPS[id].layers.forEach((layer, i) => {
        if (typeof layer.d === "string" || !layer.fill || layer.stroke) return;
        for (let ms = 16; ms <= CLIPS[id].ms; ms += 16) {
          const [a, b] = [shape(layer, ms - 16), shape(layer, ms)].map((d) => /^M(-?[\d.]+) (-?[\d.]+)/.exec(d).slice(1).map(Number));
          const gone = [a, b].some(([x, y]) => x === 0 && y === 0);
          assert.ok(gone || Math.hypot(a[0] - b[0], a[1] - b[1]) < 9, `${id} ${i} ${ms}: ${a} → ${b}`);
        }
      });
    }
  });
});
