import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COUNT_5678, gridCount, gridIndexAt, tempoGrid } from "./formationModel.js";
import { CLICK_SAMPLE_RATE, clickEvents, clickSound, clickTrackWav, planCountIn, secondEvents } from "./clickTrack.js";

const grid = tempoGrid(120, 1000, []); // 박 0 = 1초, 0.5초 간격

describe("박자로 세는 시작 카운트", () => {
  it("시작 앞 4박을 센다", () => {
    const p = planCountIn({ grid, startAt: 5000, endMs: 60000, option: 4 });
    assert.equal(p.from, 3000 - 150);
    assert.deepEqual([p.countIn.first, p.countIn.go, p.countIn.until], [4, 7, 5000]);
  });
  it("시작 위치를 가까운 박에 맞춘다", () => {
    assert.equal(planCountIn({ grid, startAt: 5200, endMs: 60000, option: 4 }).countIn.until, 5000);
    assert.equal(planCountIn({ grid, startAt: 5300, endMs: 60000, option: 4 }).countIn.until, 5500);
  });
  it("곡 맨 앞이라 박이 모자라면 있는 만큼만, 없으면 바로 시작", () => {
    const early = planCountIn({ grid: tempoGrid(120, 0, []), startAt: 1000, endMs: 60000, option: 4 });
    assert.deepEqual([early.countIn.first, early.countIn.go], [0, 1]);
    assert.equal(planCountIn({ grid: tempoGrid(120, 0, []), startAt: 0, endMs: 60000, option: 4 }).countIn, null);
  });
  it("5·6·7·8 은 앞의 5박부터 8박까지", () => {
    const p = planCountIn({ grid, startAt: 9000, endMs: 60000, option: COUNT_5678 }); // 9초 = 박 16 (1박)
    assert.equal(gridCount(p.countIn.first, grid).beat, 5);
    assert.equal(p.countIn.go, p.countIn.first + 3);
    const mid = planCountIn({ grid, startAt: 10000, endMs: 60000, option: COUNT_5678 }); // 박 18 = 3박
    assert.equal(gridCount(mid.countIn.first, grid).beat, 5);
    assert.equal(mid.countIn.first, 12);
  });
  it("템포가 없거나 카운트를 안 쓰면 null", () => {
    assert.equal(planCountIn({ grid: null, startAt: 0, endMs: 1000, option: 4 }), null);
    assert.equal(planCountIn({ grid, startAt: 0, endMs: 1000, option: 0 }), null);
  });
});

describe("박 소리 목록", () => {
  it("8박마다 강세, 곡 끝까지", () => {
    const e = clickEvents({ grid, endMs: 6000, metronome: true });
    assert.deepEqual(e.filter((x) => x.kind === "accent").map((x) => x.at), [1000, 5000]);
    assert.equal(e[0].at, 0); // 1박 앞 박도 곡 안이면 친다
    assert.equal(e.at(-1).at, 6000);
  });
  it("카운트 동안 메트로놈은 쉬고, 끝나면 이어진다", () => {
    const p = planCountIn({ grid, startAt: 5000, endMs: 60000, option: 4 });
    const e = clickEvents({ grid, from: p.from, endMs: 6000, metronome: true, countIn: p.countIn });
    assert.deepEqual(e.map((x) => x.kind), ["count", "count", "count", "go", "accent", "tick", "tick"]);
    assert.equal(e[0].at, 3000);
  });
  it("메트로놈을 꺼 두면 카운트만", () => {
    const p = planCountIn({ grid, startAt: 5000, endMs: 60000, option: 4 });
    const e = clickEvents({ grid, from: p.from, endMs: 60000, metronome: false, countIn: p.countIn });
    assert.deepEqual(e.map((x) => x.kind), ["count", "count", "count", "go"]);
  });
  it("템포 구간이 바뀌면 그 구간 박을 따른다", () => {
    const two = tempoGrid(120, 0, [{ atMs: 10000, bpm: 60, offsetMs: 10000 }]);
    const e = clickEvents({ grid: two, endMs: 13000, metronome: true });
    assert.deepEqual(e.slice(-4).map((x) => x.at), [10000, 11000, 12000, 13000]);
    assert.equal(gridIndexAt(10000, two) >= 0, true);
  });
  it("초로 셀 때는 1초 간격, 마지막만 go", () => {
    assert.deepEqual(secondEvents(4).map((e) => [e.at, e.kind]), [[0, "count"], [1000, "count"], [2000, "count"], [3000, "go"]]);
  });
});

describe("WAV", () => {
  const read = (bytes) => new Int16Array(bytes.buffer, 44);
  /** 소리가 시작하는 자리(ms) */
  const starts = (pcm) => {
    const out = [];
    let quiet = 9999;
    pcm.forEach((v, i) => {
      if (Math.abs(v) > 200) {
        if (quiet > 0.02 * CLICK_SAMPLE_RATE) out.push((i / CLICK_SAMPLE_RATE) * 1000);
        quiet = 0;
      } else quiet += 1;
    });
    return out;
  };
  it("헤더와 길이가 맞는다", () => {
    const w = clickTrackWav(secondEvents(4));
    const v = new DataView(w.buffer);
    assert.equal(String.fromCharCode(...w.slice(0, 4), ...w.slice(8, 12)), "RIFFWAVE");
    assert.equal(v.getUint32(40, true), w.length - 44);
    assert.equal(v.getUint32(4, true), w.length - 8);
    assert.equal(w.length, 44 + 3.5 * CLICK_SAMPLE_RATE * 2);
  });
  it("박 자리에 소리가 있고, 배속이면 간격만 줄어든다", () => {
    const e = clickEvents({ grid, from: 2000, endMs: 4000, metronome: true });
    const near = (got, want) => got.forEach((g, i) => assert.ok(Math.abs(g - want[i]) < 6, `${g} ≈ ${want[i]}`));
    near(starts(read(clickTrackWav(e, { from: 2000 }))), [0, 500, 1000, 1500, 2000]);
    near(starts(read(clickTrackWav(e, { from: 2000, rate: 0.5 }))), [0, 1000, 2000, 3000, 4000]);
  });
  it("소리 크기는 웹의 두 배(재생기에서 절반으로), 끝은 조용하다", () => {
    const peak = (k) => Math.max(...clickSound(k).map(Math.abs)) / 32767;
    assert.ok(Math.abs(peak("tick") - 0.64) < 0.06, String(peak("tick")));
    assert.ok(Math.abs(peak("count") - 0.9) < 0.05, String(peak("count")));
    assert.ok(Math.abs(clickSound("go").at(-1)) < 40);
  });
});
