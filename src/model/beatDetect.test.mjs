import assert from "node:assert/strict";
import test from "node:test";
import { detectBeat } from "./beatDetect.js";
import { PEAKS_PER_SEC, SR, TRACK_DECODER_SRC } from "./trackDecoder.js";

/** WebView 에서 돌릴 글자를 그대로 실행한다 */
const decoder = (window) =>
  new Function("window", `${TRACK_DECODER_SRC}; return { peaksOf, onsetOf, decodeTrack };`)(window);
const { peaksOf, onsetOf } = decoder({});

/** bpm 마다 짧게 치는 소리 + 옅은 잡음. parts: [{ fromMs, bpm, offsetMs }] */
function clicks(seconds, parts, { noise = 0.01 } = {}) {
  const x = new Float32Array(Math.round(seconds * SR));
  let seed = 1;
  for (let i = 0; i < x.length; i += 1) {
    seed = (seed * 16807) % 2147483647;
    x[i] = (seed / 2147483647 - 0.5) * 2 * noise;
  }
  parts.forEach((p, k) => {
    const end = parts[k + 1]?.fromMs ?? seconds * 1000;
    for (let t = p.offsetMs; t < end; t += 60000 / p.bpm) {
      const at = Math.round((t / 1000) * SR);
      for (let j = 0; j < SR * 0.06 && at + j < x.length; j += 1) {
        x[at + j] += 0.8 * Math.exp(-j / (SR * 0.015)) * Math.sin((2 * Math.PI * 200 * j) / SR);
      }
    }
  });
  return x;
}
/** 박 위치 차이 (박 간격으로 나눈 나머지, ms) */
const phaseGap = (a, b, bpm) => {
  const len = 60000 / bpm;
  const d = (((a - b) % len) + len) % len;
  return Math.min(d, len - d);
};

for (const [bpm, offsetMs] of [
  [128, 340],
  [96, 1200],
  [100.5, 80],
]) {
  test(`${bpm} BPM · 첫 박 ${offsetMs}ms 를 찾는다`, async () => {
    const x = clicks(40, [{ fromMs: 0, bpm, offsetMs }]);
    const found = await detectBeat(onsetOf([x], x.length));
    assert.ok(found);
    assert.ok(Math.abs(found.bpm - bpm) <= 0.15, `bpm ${found.bpm}`);
    assert.ok(Math.abs(found.offsetMs - offsetMs) <= 25, `offset ${found.offsetMs}`);
  });
}

test("템포 구간은 그 구간만 보고, 위치는 곡 전체 기준으로 돌려준다", async () => {
  const parts = [
    { fromMs: 0, bpm: 90, offsetMs: 500 },
    { fromMs: 30000, bpm: 140, offsetMs: 30150 },
  ];
  const x = clicks(60, parts);
  const onset = onsetOf([x], x.length);
  const first = await detectBeat(onset, { fromMs: 0, toMs: 30000 });
  const second = await detectBeat(onset, { fromMs: 30000 });
  assert.equal(first.bpm, 90);
  assert.equal(second.bpm, 140);
  assert.ok(second.offsetMs >= 30000);
  assert.ok(phaseGap(second.offsetMs, 30150, 140) <= 25, `offset ${second.offsetMs}`);
});

test("4초가 안 되거나 소리가 없으면 null", async () => {
  const short = clicks(3, [{ fromMs: 0, bpm: 120, offsetMs: 0 }]);
  assert.equal(await detectBeat(onsetOf([short], short.length)), null);
  const long = clicks(20, [{ fromMs: 0, bpm: 120, offsetMs: 0 }]);
  assert.equal(await detectBeat(onsetOf([long], long.length), { fromMs: 5000, toMs: 8000 }), null);
  const silent = new Float32Array(SR * 10);
  assert.equal(await detectBeat(onsetOf([silent], silent.length)), null);
  assert.equal(await detectBeat(new Float32Array(0)), null);
});

test("파형은 10ms 칸 · 가장 큰 칸이 255 · 긴 곡에서도 자리가 밀리지 않는다", () => {
  const seconds = 240;
  const x = new Float32Array(SR * seconds);
  x[Math.round(SR * 0.055)] = 0.25;
  x[Math.round(SR * 239.505)] = -0.5;
  const peaks = peaksOf([x], x.length, SR);
  assert.equal(peaks.length, seconds * PEAKS_PER_SEC);
  assert.equal(peaks[5], 128);
  assert.equal(peaks[23950], 255);
  assert.equal(peaks.reduce((n, v) => n + (v > 0 ? 1 : 0), 0), 2);
});

test("decodeTrack: 22050Hz 로 풀고, 콜백만 되는 옛 Safari 에서도 돈다", async () => {
  const x = clicks(10, [{ fromMs: 0, bpm: 120, offsetMs: 0 }]);
  const buffer = { duration: 10, length: x.length, sampleRate: SR, numberOfChannels: 2, getChannelData: () => x };
  const rates = [];
  const fake = (viaCallback) => ({
    OfflineAudioContext: class {
      constructor(_ch, _len, rate) {
        rates.push(rate);
      }
      decodeAudioData(_data, ok) {
        if (!viaCallback) return Promise.resolve(buffer);
        ok(buffer);
        return undefined;
      }
    },
  });
  for (const viaCallback of [true, false]) {
    const track = await decoder(fake(viaCallback)).decodeTrack(new ArrayBuffer(8));
    assert.equal(track.durationMs, 10000);
    assert.equal(track.peaks.length, 1000);
    assert.ok(track.onset.length > 800);
  }
  assert.deepEqual(rates, [SR, SR]);
  await assert.rejects(decoder({}).decodeTrack(new ArrayBuffer(8)));
});
