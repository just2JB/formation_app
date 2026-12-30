/**
 * 대형 계산 단위 테스트 (Node 기본 테스트 도구).
 * 실행: npm test
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeStage,
  stageShape,
  clampToStage,
  setPositions,
  resizeStage,
  STAGE_CENTER,
  scaleSpacing,
  setSpacing,
  spacingRange,
  evenSpacing,
  rotateSelection,
  swapSelection,
  alignSelection,
  flipSelection,
  centerSpotsOn,
  formationTimes,
  stateAt,
  totalDurationMs,
  addMark,
  updateMark,
  removeMark,
  MARK_MAX,
  autoCenterId,
  centerIdOf,
  setFormationCenter,
  centerStats,
  removeDancers,
  countInLength,
  countInNumber,
  countInLabel,
  COUNT_5678,
  countOf,
  cleanBpm,
  tapTempo,
  spreadSpots,
  earliestBarOffset,
  tempoGrid,
  gridIndexAt,
  gridTime,
  gridCount,
  sectionBarOffset,
  createInitialDoc,
  pickDoc,
  curveAnchors,
  curvePointAt,
  setCurve,
  splitCurve,
} from "./formationModel.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const samePoint = (p, q, eps = 1e-6) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < eps, `${JSON.stringify(p)} ≈ ${JSON.stringify(q)}`);

function makeDoc(positions, stage = {}) {
  const ids = Object.keys(positions);
  return {
    title: "t",
    stage: normalizeStage({ width: 10, depth: 8, ...stage }),
    dancers: ids.map((id) => ({ id, name: id, color: "#ff655c", memberId: null })),
    formations: [{ id: "f1", name: "", holdMs: 4000, positions }],
  };
}
const pos = (doc, id, i = 0) => doc.formations[i].positions[id];

describe("무대 모양", () => {
  test("기본 무대는 바닥 공간이 없고 범위는 본무대", () => {
    const s = stageShape(normalizeStage({ width: 10, depth: 8 }));
    assert.equal(s.floor, null);
    assert.deepEqual(s.bounds, { x0: 0, y0: 0, x1: 10, y1: 8 });
  });

  test("앞·뒤·좌·우 바닥 공간이 범위를 넓힌다", () => {
    const s = stageShape(normalizeStage({ width: 10, depth: 8, front: 2, back: 1, left: 1.5, right: 3 }));
    assert.deepEqual(s.bounds, { x0: -1.5, y0: -1, x1: 13, y1: 10 });
    assert.deepEqual(s.floor, s.bounds);
  });

  test("돌출 무대가 앞 공간보다 깊으면 범위가 그만큼 앞으로", () => {
    const s = stageShape(normalizeStage({ width: 10, depth: 8, front: 1, thrust: { width: 2, depth: 3 } }));
    assert.equal(s.bounds.y1, 11);
    assert.deepEqual(s.thrust, { x: 4, width: 2, depth: 3 });
  });

  test("돌출 무대 offset 은 무대 안에서만", () => {
    const s = stageShape(normalizeStage({ width: 10, depth: 8, thrust: { width: 4, depth: 2, offset: 99 } }));
    assert.equal(s.thrust.x + s.thrust.width, 10);
  });

  test("범위 밖 크기·잘못된 값은 범위 안으로", () => {
    const st = normalizeStage({ width: 999, depth: -3, front: 50, left: "abc" });
    assert.equal(st.width, 40);
    assert.equal(st.depth, 2);
    assert.equal(st.front, 10);
    assert.equal(st.left, 0);
  });
});

describe("새 문서", () => {
  test("넘겨준 사람들을 한 줄로 세운 대형 하나로 시작한다", () => {
    const doc = createInitialDoc("곡", [{ name: "가" }, { name: "" }, { name: "다", memberId: "m1" }]);
    assert.deepEqual(doc.dancers.map((d) => [d.name, d.memberId]), [["가", null], ["인원 2", null], ["다", "m1"]]);
    assert.equal(doc.formations.length, 1);
    const spots = doc.dancers.map((d) => pos(doc, d.id));
    assert.deepEqual(spots.map((p) => p.x), [3.5, 5, 6.5]);
    assert.equal(new Set(spots.map((p) => p.y)).size, 1);
  });
});

describe("무대 안으로 자르기", () => {
  const stage = normalizeStage({ width: 10, depth: 8, thrust: { width: 2, depth: 3 } });

  test("본무대 안은 그대로", () => {
    assert.deepEqual(clampToStage({ x: 3, y: 4 }, stage), { x: 3, y: 4 });
  });

  test("돌출 무대 위는 그대로", () => {
    assert.deepEqual(clampToStage({ x: 5, y: 10 }, stage), { x: 5, y: 10 });
  });

  test("돌출 무대 옆 빈 곳은 가까운 쪽으로", () => {
    // 본무대 앞 모서리가 더 가깝다
    assert.deepEqual(clampToStage({ x: 1, y: 9 }, stage), { x: 1, y: 8 });
    // 돌출 무대 옆면이 더 가깝다
    assert.deepEqual(clampToStage({ x: 3.8, y: 10.5 }, stage), { x: 4, y: 10.5 });
  });

  test("setPositions 는 무대 밖 좌표를 자른다", () => {
    const doc = setPositions(makeDoc({ a: { x: 1, y: 1 } }), 0, { a: { x: -5, y: 20 } });
    assert.deepEqual(pos(doc, "a"), { x: 0, y: 8 });
  });

  test("무대를 줄이면 밖에 있던 사람이 안으로", () => {
    const doc = resizeStage(makeDoc({ a: { x: 9, y: 7 } }), { width: 6, depth: 5 });
    assert.deepEqual(pos(doc, "a"), { x: 6, y: 5 });
  });

  test("무대 크기를 바꿔도 사람 · 마킹은 가운데 기준 그대로", () => {
    const mark = { id: "m1", x: 6, y: 4, shape: "t", color: "#facc15" };
    const doc = makeDoc({ a: { x: 4, y: 5 } }, { marks: [mark] });
    const next = resizeStage(doc, { ...doc.stage, width: 14, depth: 10 });
    assert.deepEqual(pos(next, "a"), { x: 6, y: 6 });
    const { x, y } = next.stage.marks[0];
    assert.deepEqual({ x, y }, { x: 8, y: 5 });
  });

  test("원본 문서는 바꾸지 않는다", () => {
    const doc = makeDoc({ a: { x: 1, y: 1 } });
    setPositions(doc, 0, { a: { x: 2, y: 2 } });
    assert.deepEqual(pos(doc, "a"), { x: 1, y: 1 });
  });
});

describe("선택 변형", () => {
  const square = { a: { x: 4, y: 3 }, b: { x: 6, y: 3 }, c: { x: 6, y: 5 }, d: { x: 4, y: 5 } };
  const ids = Object.keys(square);

  test("간격 넓히기: 가운데 기준으로 벌어진다", () => {
    const doc = scaleSpacing(makeDoc(square), 0, ids, 2);
    assert.deepEqual(pos(doc, "a"), { x: 3, y: 2 });
    assert.deepEqual(pos(doc, "c"), { x: 7, y: 6 });
  });

  test("간격 넓히기: 무대 밖으로 나가기 전에서 멈춘다", () => {
    const doc = scaleSpacing(makeDoc(square), 0, ids, 100);
    for (const id of ids) {
      const p = pos(doc, id);
      assert.ok(p.x >= 0 && p.x <= 10 && p.y >= 0 && p.y <= 8, JSON.stringify(p));
    }
    // 앞뒤(4m 여유)가 먼저 닿는다: y 가 0 과 8
    assert.equal(pos(doc, "a").y, 0);
    assert.equal(pos(doc, "c").y, 8);
  });

  test("간격 좁히기: 너무 모이면 더 줄이지 않는다", () => {
    const doc = makeDoc(square);
    assert.deepEqual(pos(scaleSpacing(doc, 0, ids, 0.5), "a"), { x: 4.5, y: 3.5 });
    assert.equal(scaleSpacing(doc, 0, ids, 0.1), doc);
  });

  test("간격: 한 명이면 그대로", () => {
    const doc = makeDoc(square);
    assert.equal(scaleSpacing(doc, 0, ["a"], 2), doc);
  });

  test("간격: 기준은 제자리, 무대 중앙이 기준이면 중앙선에서 벌어지고 모인다", () => {
    const line = (from) => makeDoc({ a: { x: from, y: 4 }, b: { x: from + 1, y: 4 }, c: { x: from + 2, y: 4 }, d: { x: from + 3, y: 4 } });
    const xs = (doc) => ids.map((id) => pos(doc, id).x);
    assert.deepEqual(xs(setSpacing(line(3.5), 0, ids, 1.5, "b")), [3, 4.5, 6, 7.5]);
    assert.deepEqual(xs(setSpacing(line(3.5), 0, ids, 1.5, STAGE_CENTER)), [2.75, 4.25, 5.75, 7.25]);
    // 한쪽에 서 있으면 중앙선 쪽으로 모인다. 앞뒤 위치는 그대로
    const left = setSpacing(line(1), 0, ids, 0.5, STAGE_CENTER);
    assert.deepEqual(xs(left), [3, 3.5, 4, 4.5]);
    assert.equal(pos(left, "a").y, 4);
  });

  test("간격: 무대 밖으로 나가게 되면 겹치지 않고 다 같이 안으로 옮긴다", () => {
    const row = (...list) => makeDoc(Object.fromEntries(list.map((x, i) => [ids[i], { x, y: 4 }])));
    const spaced = (list, value, anchor) => {
      const doc = setSpacing(row(...list), 0, ids.slice(0, list.length), value, anchor);
      return list.map((_, i) => Math.round(pos(doc, ids[i]).x * 100) / 100);
    };
    assert.deepEqual(spaced([1.7, 2, 2.3, 2.6], 0.7, STAGE_CENTER), [0, 0.7, 1.4, 2.1]);
    assert.deepEqual(spaced([8.5, 9], 0.7, STAGE_CENTER), [9.3, 10]);
    assert.deepEqual(spaced([6, 7, 8, 9], 2, STAGE_CENTER), [4, 6, 8, 10]);
    assert.deepEqual(spaced([0, 0.5, 1, 1.5], 1, "b"), [0, 1, 2, 3]);
    // 무대보다 넓게는 벌어지지 않는다
    assert.deepEqual(spaced([1, 3, 5, 7], 9, "a"), [0, 3.33, 6.67, 10]);
  });

  test("간격 슬라이더의 범위: 무대에 들어가는 만큼까지, 지금 간격은 늘 들어 있다", () => {
    const range = (...list) => spacingRange(makeDoc(Object.fromEntries(list.map((x, i) => [ids[i], { x, y: 4 }]))), 0, ids.slice(0, list.length));
    assert.deepEqual(range(4, 5), { min: 0.3, max: 3 });
    assert.deepEqual(range(3, 7), { min: 0.3, max: 4 });
    assert.deepEqual(range(1, 2, 7, 9), { min: 0.3, max: 3 });
    assert.deepEqual(range(4, 4.2), { min: 0.2, max: 3 });
    assert.deepEqual(spacingRange(makeDoc({ a: { x: 1, y: 1 } }), 0, ["a"]), { min: 0.3, max: 3 });
    const crowd = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`p${i}`, { x: 2 + i * 0.3, y: 4 }]));
    assert.deepEqual(spacingRange(makeDoc(crowd), 0, Object.keys(crowd)), { min: 0.3, max: 0.5 });
  });

  test("간격: 바짝 모은 자리에서 이어서 조절해도 처음 간격으로 돌아온다", () => {
    const from = [1, 1.2, 1.4, 1.6, 8];
    const people = from.map((_, i) => `p${i}`);
    const doc = makeDoc(Object.fromEntries(from.map((x, i) => [people[i], { x, y: 4 }])));
    const open = 7 / 4;
    const tight = setSpacing(doc, 0, people, 0.35, "p0");
    const back = setSpacing(tight, 0, people, open, "p0", 0.35);
    from.forEach((x, i) => near(pos(back, people[i]).x, x));
    assert.deepEqual(spacingRange(tight, 0, people, 0.35), { min: 0.3, max: 2.5 });
  });

  test("간격 고르게: 기준 옆이 무대 밖으로 나가게 되면 다 같이 안으로 옮긴다", () => {
    const next = evenSpacing(makeDoc({ a: { x: 0, y: 4 }, b: { x: 0.4, y: 4 }, c: { x: 5, y: 4 } }), 0, ["a", "b", "c"], "b");
    assert.deepEqual(["a", "b", "c"].map((id) => pos(next, id).x), [0, 2.5, 5]);
  });

  test("간격 고르게: 무대 중앙이 기준이면 중앙선 양쪽이 대칭이 된다", () => {
    const doc = makeDoc({ a: { x: 1, y: 4 }, b: { x: 1.5, y: 4 }, c: { x: 3, y: 4 } });
    const next = evenSpacing(doc, 0, ["a", "b", "c"], STAGE_CENTER);
    assert.deepEqual(["a", "b", "c"].map((id) => pos(next, id).x), [4, 5, 6]);
  });

  test("회전 1칸: 모두 옆 사람 자리로, 자리 모양은 그대로", () => {
    const before = makeDoc(square);
    const after = rotateSelection(before, 0, ids, 1);
    const spots = (d) =>
      ids
        .map((id) => `${pos(d, id).x},${pos(d, id).y}`)
        .sort()
        .join(" ");
    assert.equal(spots(after), spots(before));
    for (const id of ids) assert.notDeepEqual(pos(after, id), pos(before, id));
  });

  test("회전: 인원 수만큼 돌면 제자리", () => {
    const before = makeDoc(square);
    const after = rotateSelection(before, 0, ids, 4);
    for (const id of ids) assert.deepEqual(pos(after, id), pos(before, id));
  });

  test("회전: +1 하고 -1 하면 제자리", () => {
    const before = makeDoc(square);
    const after = rotateSelection(rotateSelection(before, 0, ids, 1), 0, ids, -1);
    for (const id of ids) assert.deepEqual(pos(after, id), pos(before, id));
  });

  test("회전 반 칸: 두 자리 사이 가운데", () => {
    const before = makeDoc(square);
    const one = rotateSelection(before, 0, ids, 1);
    const halfStep = rotateSelection(before, 0, ids, 0.5);
    for (const id of ids) {
      near(pos(halfStep, id).x, (pos(before, id).x + pos(one, id).x) / 2);
      near(pos(halfStep, id).y, (pos(before, id).y + pos(one, id).y) / 2);
    }
  });

  test("수평 뒤집기: 좌우만 바뀐다, 두 번 하면 원래대로", () => {
    const doc = makeDoc({ a: { x: 2, y: 1 }, b: { x: 6, y: 3 } });
    const once = flipSelection(doc, 0, ["a", "b"], true);
    assert.deepEqual(pos(once, "a"), { x: 6, y: 1 });
    assert.deepEqual(pos(once, "b"), { x: 2, y: 3 });
    const twice = flipSelection(once, 0, ["a", "b"], true);
    assert.deepEqual(pos(twice, "a"), { x: 2, y: 1 });
  });

  test("수직 뒤집기: 앞뒤만 바뀐다", () => {
    const doc = flipSelection(makeDoc({ a: { x: 2, y: 1 }, b: { x: 6, y: 3 } }), 0, ["a", "b"], false);
    assert.deepEqual(pos(doc, "a"), { x: 2, y: 3 });
    assert.deepEqual(pos(doc, "b"), { x: 6, y: 1 });
  });

  test("두 명 자리 바꾸기", () => {
    const doc = makeDoc(square);
    const after = swapSelection(doc, 0, ["a", "c"]);
    assert.deepEqual(pos(after, "a"), square.c);
    assert.deepEqual(pos(after, "c"), square.a);
    assert.deepEqual(pos(after, "b"), square.b);
    assert.equal(swapSelection(doc, 0, ["a"]), doc);
  });

  test("정렬: 한 줄 · 간격 맞춤", () => {
    const doc = makeDoc({ a: { x: 1, y: 2 }, b: { x: 2, y: 3 }, c: { x: 5, y: 4 } });
    const abc = ["a", "b", "c"];
    const row = alignSelection(doc, 0, abc, "row");
    assert.deepEqual(abc.map((id) => pos(row, id)), [{ x: 1, y: 3 }, { x: 2, y: 3 }, { x: 5, y: 3 }]);
    const spread = alignSelection(doc, 0, abc, "spreadX");
    assert.deepEqual(abc.map((id) => pos(spread, id).x), [1, 3, 5]);
    assert.equal(alignSelection(doc, 0, ["a"], "row"), doc);
  });

  test("고르지 않은 사람은 움직이지 않는다", () => {
    const doc = flipSelection(makeDoc({ a: { x: 2, y: 1 }, b: { x: 6, y: 3 }, z: { x: 9, y: 7 } }), 0, ["a", "b"], true);
    assert.deepEqual(pos(doc, "z"), { x: 9, y: 7 });
  });
});

describe("프리셋 간격", () => {
  const stage = normalizeStage({ width: 10, depth: 8 });
  const spots = [{ x: 4, y: 4 }, { x: 6, y: 4 }];

  test("100% 면 그대로, 50% 면 가운데로 반만큼", () => {
    assert.equal(spreadSpots(spots, 1, stage), spots);
    assert.deepEqual(spreadSpots(spots, 0.5, stage), [{ x: 4.5, y: 4 }, { x: 5.5, y: 4 }]);
  });

  test("넓혀도 무대 밖으로 나가지 않는다", () => {
    assert.deepEqual(spreadSpots(spots, 100, stage), [{ x: 0, y: 4 }, { x: 10, y: 4 }]);
  });

  test("고른 사람들 가운데로 옮긴다 (무대 밖은 안으로)", () => {
    assert.deepEqual(centerSpotsOn(spots, { x: 3, y: 2 }, stage), [{ x: 2, y: 2 }, { x: 4, y: 2 }]);
    assert.deepEqual(centerSpotsOn(spots, { x: 0, y: 2 }, stage), [{ x: 0, y: 2 }, { x: 1, y: 2 }]);
  });
});

describe("휜 동선", () => {
  const a = { x: 5, y: 3 };
  const b = { x: 1, y: 1 };
  /** a 에서 b 로 가는 대형 둘짜리 문서 */
  const moving = () => {
    const doc = makeDoc({ p: a });
    return { ...doc, formations: [doc.formations[0], { ...doc.formations[0], id: "f2", positions: { p: b } }] };
  };

  test("점 2개 동선은 두 점을 1/3, 2/3 에서 지난다", () => {
    const bend = { dx: 0.5, dy: -1, dx2: -0.7, dy2: 0.4 };
    const [q1, q2] = curveAnchors(a, b, bend);
    samePoint(curvePointAt(a, b, bend, 0), a);
    samePoint(curvePointAt(a, b, bend, 1 / 3), q1);
    samePoint(curvePointAt(a, b, bend, 2 / 3), q2);
    samePoint(curvePointAt(a, b, bend, 1), b);
  });

  test("점 1개 동선은 가운데 점을 지나고, 나눠도 모양이 같다", () => {
    const doc = setCurve(moving(), 1, "p", { dx: 0.6, dy: 0.6 });
    const bend = doc.formations[1].curves.p;
    samePoint(curvePointAt(a, b, bend, 0.5), curveAnchors(a, b, bend)[0]);
    const split = splitCurve(doc, 1, "p").formations[1].curves.p;
    assert.ok(split.dx2 != null);
    for (const t of [0.2, 0.5, 0.8]) samePoint(curvePointAt(a, b, bend, t), curvePointAt(a, b, split, t), 0.03);
  });

  test("직선도 점 2개로 나눌 수 있다", () => {
    assert.deepEqual(splitCurve(moving(), 1, "p").formations[1].curves.p, { dx: 0, dy: 0, dx2: 0, dy2: 0 });
  });
});

describe("시간", () => {
  const doc = {
    ...makeDoc({ a: { x: 1, y: 1 } }),
    formations: [
      { id: "f1", holdMs: 4000, positions: {} },
      { id: "f2", holdMs: 1000, positions: {} },
      { id: "f3", holdMs: 3000, positions: {} },
    ],
  };

  test("대형은 빈틈 없이 이어진다", () => {
    const t = formationTimes(doc);
    assert.deepEqual(t.map((x) => [x.start, x.end]), [[0, 4000], [4000, 5000], [5000, 8000]]);
    assert.equal(totalDurationMs(doc), 8000);
  });

  test("이동 시간은 최대 800ms, 짧은 대형은 절반까지", () => {
    const t = formationTimes(doc);
    assert.equal(t[0].arrive, 0);
    assert.equal(t[1].arrive, 4500);
    assert.equal(t[2].arrive, 5800);
  });

  test("stateAt: 머무는 중 / 이동 중 / 끝", () => {
    assert.deepEqual(stateAt(doc, 2000), { index: 0, moving: false, fromIndex: null, progress: 1 });
    const mid = stateAt(doc, 4250);
    assert.equal(mid.index, 1);
    assert.equal(mid.moving, true);
    assert.equal(mid.fromIndex, 0);
    near(mid.progress, 0.5);
    assert.equal(stateAt(doc, 99999).index, 2);
  });
});

describe("마킹", () => {
  test("추가 · 수정 · 삭제", () => {
    let doc = makeDoc({});
    const r = addMark(doc, { x: 3, y: 4 }, "x", "#EF4444");
    doc = r.doc;
    assert.equal(doc.stage.marks.length, 1);
    assert.equal(doc.stage.marks[0].color, "#ef4444");
    doc = updateMark(doc, r.id, { rot: -30, x: 99 });
    assert.equal(doc.stage.marks[0].rot, 330);
    assert.equal(doc.stage.marks[0].x, 10);
    doc = removeMark(doc, r.id);
    assert.equal(doc.stage.marks.length, 0);
  });

  test("잘못된 모양·색은 기본값, 개수는 MARK_MAX 까지", () => {
    let doc = makeDoc({});
    doc = addMark(doc, { x: 1, y: 1 }, "star", "red").doc;
    assert.equal(doc.stage.marks[0].shape, "t");
    assert.equal(doc.stage.marks[0].color, "#facc15");
    for (let i = 0; i < MARK_MAX + 5; i += 1) doc = addMark(doc, { x: 1, y: 1 }, "t", "#ffffff").doc;
    assert.equal(doc.stage.marks.length, MARK_MAX);
  });
});

describe("센터", () => {
  const doc = makeDoc({ a: { x: 5, y: 2 }, b: { x: 5.3, y: 6 }, c: { x: 1, y: 7 } });

  test("자동: 가운데 세로선 근처 중 가장 앞 사람", () => {
    assert.equal(autoCenterId(doc, doc.formations[0]), "b");
  });

  test("직접 정하면 그 사람, 인원에서 빠지면 다시 자동", () => {
    const set = setFormationCenter(doc, 0, "c");
    assert.equal(centerIdOf(set, set.formations[0]), "c");
    const removed = removeDancers(set, ["c"]);
    assert.equal(centerIdOf(removed, removed.formations[0]), "b");
  });

  test("센터 시간 합계", () => {
    const two = {
      ...doc,
      formations: [
        doc.formations[0],
        { id: "f2", holdMs: 2000, positions: doc.formations[0].positions, centerId: "a" },
      ],
    };
    const s = centerStats(two);
    assert.equal(s.totalMs, 6000);
    assert.deepEqual(s.byId, { b: 4000, a: 2000 });
    assert.equal(s.perFormation[1].manual, true);
  });
});

describe("카운트 · 박자", () => {
  test("일반 카운트는 남은 수를 센다", () => {
    assert.equal(countInLength(4), 4);
    assert.deepEqual([0, 1, 2, 3].map((k) => countInNumber(4, k)), [4, 3, 2, 1]);
  });

  test("5·6·7·8 은 네 번, 5부터", () => {
    assert.equal(countInLength(COUNT_5678), 4);
    assert.deepEqual([0, 1, 2, 3].map((k) => countInNumber(COUNT_5678, k)), [5, 6, 7, 8]);
  });

  test("이름", () => {
    assert.equal(countInLabel(0, false), "끔");
    assert.equal(countInLabel(8, true), "8박");
    assert.equal(countInLabel(4, false), "4초");
    assert.equal(countInLabel(COUNT_5678, true), "5·6·7·8");
  });

  test("8카운트 번호 (음수 박 포함)", () => {
    assert.deepEqual(countOf(0), { eight: 1, beat: 1 });
    assert.deepEqual(countOf(7), { eight: 1, beat: 8 });
    assert.deepEqual(countOf(8), { eight: 2, beat: 1 });
    assert.deepEqual(countOf(-1), { eight: 0, beat: 8 });
  });

  test("BPM 범위", () => {
    assert.equal(cleanBpm(120), 120);
    assert.equal(cleanBpm(""), null);
    assert.equal(cleanBpm(10), null);
    assert.equal(cleanBpm("128.456"), 128.46);
  });

  test("탭 박자: BPM 이 없으면 4번째 탭부터 잰다", () => {
    const len = 500; // 120 BPM
    const taps = [1000, 1000 + len, 1000 + 2 * len];
    assert.equal(tapTempo(taps, null), null);
    const r = tapTempo([...taps, 1000 + 3 * len], null);
    assert.equal(r.bpm, 120);
    // 첫 탭(1000ms)이 1박, 8박(4000ms) 묶음 안에서 가장 앞 자리
    assert.equal(r.offsetMs, 1000);
  });

  test("탭 박자: BPM 을 알면 두 번째 탭부터 첫 박만 옮긴다", () => {
    assert.equal(tapTempo([9000], 120), null);
    const r = tapTempo([9010, 9510], 120);
    assert.equal(r.bpm, 120);
    // 9010 에서 8박(4000ms)씩 당긴 맨 앞
    assert.equal(r.offsetMs, 1010);
  });

  test("1박 자리를 맨 앞 8카운트로 당긴다", () => {
    // 120 BPM: 1박 500ms, 8박 4000ms
    assert.equal(earliestBarOffset(41000, 120), 1000);
    assert.equal(earliestBarOffset(-300, 120), 3700);
    assert.equal(earliestBarOffset(1234.4, null), 1234);
  });

  test("탭 박자: 범위 밖 BPM 은 null", () => {
    assert.equal(tapTempo([0, 5000, 10000, 15000], null), null);
  });
});

describe("템포 구간", () => {
  test("구간이 없으면 1박부터 같은 간격으로 (1박 앞은 음수)", () => {
    const g = tempoGrid(120, 300); // 120 BPM 은 500ms 마다
    for (const [t, i] of [[-700, -2], [0, -1], [299, -1], [300, 0], [1234, 1], [99999, 199]]) assert.equal(gridIndexAt(t, g), i);
    for (const i of [-3, 0, 7, 40]) assert.equal(gridTime(i, g), 300 + i * 500);
    assert.equal(tempoGrid(null, 0), null);
  });

  test("박 시각 ↔ 박 번호", () => {
    const g = tempoGrid(128, 250);
    for (const i of [-3, 0, 1, 17]) assert.equal(gridIndexAt(gridTime(i, g), g), i);
  });

  test("구간마다 1박이 따로: 경계 뒤 첫 박부터 새 간격, 카운트는 그 구간 1박 기준", () => {
    const g = tempoGrid(120, 0, [{ atMs: 10000, bpm: 100, offsetMs: 10300 }]);
    assert.equal(gridTime(g[1].base, g), 10300);
    assert.deepEqual(gridCount(g[1].base, g), { eight: 1, beat: 1 });
    assert.equal(gridIndexAt(10100, g), g[1].base - 1);
    const h = tempoGrid(120, 0, [{ atMs: 10000, bpm: 100, offsetMs: 11300 }]);
    assert.equal(gridTime(h[1].base, h), 10100);
    assert.deepEqual(gridCount(h[1].base, h), { eight: 0, beat: 7 });
    assert.equal(sectionBarOffset(10000 + 4800 * 3 + 300, 10000, 100), 10300);
  });

  test("한 구간 1박을 옮겨도 다른 구간 박은 그대로", () => {
    const a = tempoGrid(120, 0, [{ atMs: 10000, bpm: 100, offsetMs: 10300 }]);
    const b = tempoGrid(120, 0, [{ atMs: 10000, bpm: 100, offsetMs: 10400 }]);
    for (const i of [3, 10, 18]) assert.equal(gridTime(i, a), gridTime(i, b));
    assert.equal(gridTime(b[1].base, b) - gridTime(a[1].base, a), 100);
  });

  test("같은 템포·이어받은 1박으로 나누면 박이 그대로", () => {
    const base = tempoGrid(120, 250);
    const atMs = 10123;
    const g = tempoGrid(120, 250, [{ atMs, bpm: 120, offsetMs: sectionBarOffset(250, atMs, 120) }]);
    for (let i = 10; i < 30; i += 1) assert.equal(gridTime(i, g), gridTime(i, base));
  });

  test("박 시각은 늘 앞으로만 가고, 시각→박 번호가 맞는다 (구간을 일찍 나눠도)", () => {
    const cases = [
      [118, 3844, [{ atMs: 705, bpm: 141, offsetMs: 705 }, { atMs: 21378, bpm: 79, offsetMs: 25142 }]],
      [110, 3118, [{ atMs: 2750, bpm: 112, offsetMs: 5513 }, { atMs: 7574, bpm: 77, offsetMs: 7574 }]],
      [30, 0, [{ atMs: 5000, bpm: 30 }, { atMs: 5600, bpm: 120 }]],
    ];
    for (const [bpm, off, changes] of cases) {
      const g = tempoGrid(bpm, off, changes);
      for (let i = -10; i < 200; i += 1) assert.ok(gridTime(i + 1, g) > gridTime(i, g), `${bpm} ${i}`);
      for (let t = 0; t < 40000; t += 37) {
        const i = gridIndexAt(t, g);
        assert.ok(gridTime(i, g) <= t + 0.01 && gridTime(i + 1, g) > t, `${bpm} t=${t}`);
      }
    }
  });

  test("불러올 때 템포 구간도 살린다", () => {
    const doc = pickDoc({ bpm: 120, tempoChanges: [{ atMs: 9000, bpm: 100 }, { atMs: 3000, bpm: 90, offsetMs: 3200 }, { atMs: 1, bpm: 1 }] });
    assert.deepEqual(doc.tempoChanges, [
      { atMs: 3000, bpm: 90, offsetMs: 3200 },
      { atMs: 9000, bpm: 100, offsetMs: 9000 },
    ]);
    assert.deepEqual(pickDoc({ bpm: 120 }).tempoChanges, []);
  });

  test("너무 가까운 구간은 무시", () => {
    assert.equal(tempoGrid(120, 1000, [{ atMs: 300, bpm: 90 }]).length, 1);
    assert.equal(tempoGrid(120, 1000, [{ atMs: 5000, bpm: 90 }, { atMs: 5300, bpm: 80 }]).length, 2);
  });
});
