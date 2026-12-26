import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { WAVE_SIZE, cleanPlayerItem, fileTitle, fitWave, packWave, resumeAt } from "./playerItem.js";

const base = { id: "a", file: "media_1.mp4" };

describe("플레이어 목록", () => {
  it("파일을 가리키지 않는 줄은 버리고, 이상한 값은 고친다", () => {
    assert.equal(cleanPlayerItem(null), null);
    assert.equal(cleanPlayerItem({ id: "a" }), null);
    assert.equal(cleanPlayerItem({ file: "x.mp4" }), null);
    const item = cleanPlayerItem({ ...base, video: true, name: "  ", rate: 9, aspect: "x", durationMs: -1, loop: { start: 5, end: 1 }, wave: [1, 2] });
    assert.equal(item.name, "영상");
    assert.equal(item.rate, 2);
    assert.equal(item.aspect, null);
    assert.equal(item.durationMs, 0);
    assert.equal(item.wave, null);
    assert.deepEqual(item.loop, { start: null, end: null, on: false });
    assert.equal(cleanPlayerItem(base).name, "음원");
    assert.equal(cleanPlayerItem(base).folder, null);
    assert.equal(cleanPlayerItem({ ...base, folder: 3 }).folder, null);
    assert.equal(cleanPlayerItem(base).from, null);
    assert.equal(cleanPlayerItem({ ...base, from: "file:///a.mp4" }).from, null);
  });

  it("한 번 고친 것은 다시 고쳐도 같다", () => {
    const item = cleanPlayerItem({ ...base, folder: "f1", from: "content://media/1", name: "연습", rate: 0.75, atMs: 1200, loop: { start: 1000, end: 5000, on: true }, wave: Array(WAVE_SIZE).fill(50) });
    assert.deepEqual(cleanPlayerItem(JSON.parse(JSON.stringify(item))), item);
  });

  it("거의 다 본 것은 처음부터 본다", () => {
    assert.equal(resumeAt({ atMs: 59000, durationMs: 60000 }), 0);
    assert.equal(resumeAt({ atMs: 30000, durationMs: 60000 }), 30000);
    // 길이를 아직 모르면 두고 간 자리 그대로
    assert.equal(resumeAt({ atMs: 30000, durationMs: 0 }), 30000);
  });

  it("이름에서 확장자만 뺀다", () => {
    assert.equal(fileTitle("IMG_2391.MOV"), "IMG_2391");
    assert.equal(fileTitle("노래 v1.2 최종.mp3"), "노래 v1.2 최종");
    assert.equal(fileTitle("이름만"), "이름만");
  });
});

describe("파형", () => {
  const third = WAVE_SIZE * 2;
  const peaks = Uint8Array.from({ length: third * 3 }, (_, i) => (i < third ? 0 : i < third * 2 ? 100 : 200));

  it("칸 수를 맞추고 가장 큰 칸이 99 가 된다", () => {
    const wave = packWave(peaks);
    assert.equal(wave.length, WAVE_SIZE);
    assert.equal(wave[0], 0);
    assert.equal(wave.at(-1), 99);
    // 절반 크기의 소리는 절반보다 더 작게 보여 큰 곳과 갈린다
    assert.ok(wave[WAVE_SIZE / 2] > 0 && wave[WAVE_SIZE / 2] < 50);
  });

  it("화면 폭에 맞춰 줄이거나 늘린다", () => {
    const wave = packWave(peaks);
    assert.deepEqual(fitWave(wave, 3).map((v) => Math.round(v * 10) / 10), [0, 0.3, 1]);
    assert.ok(fitWave([10, 20], 5).every((v) => v > 0 && v <= 1));
  });

  it("소리가 없어도 나누기에 걸리지 않는다", () => {
    assert.equal(packWave(new Uint8Array(0)), null);
    assert.deepEqual(new Set(packWave(new Uint8Array(400))), new Set([0]));
  });
});
