/* 프리셋 모양: "칸" 단위(옆 사람과 1칸)로 만든다. y 가 클수록 관객 쪽(앞) */

/** 한 줄 k 명의 x (가운데 0) */
const rowOf = (k) => Array.from({ length: k }, (_, i) => i - (k - 1) / 2);

/** 앞→뒤 줄 크기대로 세운다. stagger 면 같은 크기 줄은 반 칸씩 엇갈린다 */
function rowsShape(sizes, { stagger = false, rowGap = 1 } = {}) {
  const spots = [];
  sizes.forEach((k, r) => {
    const shift = stagger && r % 2 === 1 && k === sizes[0] ? 0.5 : 0;
    rowOf(k).forEach((x) => spots.push({ x: x + shift, y: -r * rowGap }));
  });
  return spots;
}

/** n 을 rows 줄로, 줄마다 1명 이하 차이가 나게 나누는 모든 경우 (앞→뒤) */
function evenSplits(n, rows) {
  if (rows > n) return [];
  const base = Math.floor(n / rows);
  const extra = n - base * rows;
  const result = [];
  const pick = (left, acc) => {
    if (acc.length === rows) {
      if (left === 0) result.push(acc);
      return;
    }
    for (const add of [1, 0]) {
      if (add > left) continue;
      pick(left - add, [...acc, base + add]);
    }
  };
  pick(extra, []);
  return result;
}

/** 앞쪽부터 1, 2, 3 … 명씩. 남는 사람은 뒷줄부터 한 명씩 더한다 (1·2·3 + 1 → 1·2·4) */
function pyramidSizes(n) {
  const sizes = [];
  let total = 0;
  for (let k = 1; total + k <= n; k += 1) {
    sizes.push(k);
    total += k;
  }
  let left = n - total;
  for (let r = sizes.length - 1; left > 0; r = r === 0 ? sizes.length - 1 : r - 1) {
    sizes[r] += 1;
    left -= 1;
  }
  return sizes;
}

/** 마름모: 가운데에서 가까운 격자점부터 (|x|+|y| 가 작은 순, 같으면 앞·가운데 먼저) */
function diamondShape(n) {
  const k = Math.ceil(Math.sqrt(n)) + 1;
  const points = [];
  for (let i = -k; i <= k; i += 1) {
    for (let j = -k; j <= k; j += 1) points.push({ i, j });
  }
  points.sort(
    (a, b) =>
      Math.abs(a.i) + Math.abs(a.j) - (Math.abs(b.i) + Math.abs(b.j)) || b.j - a.j || Math.abs(a.i) - Math.abs(b.i),
  );
  return points.slice(0, n).map(({ i, j }) => ({ x: i, y: j * 0.8 }));
}

const label = (sizes) => sizes.join("·");

/**
 * 카테고리 → 모양 → (인원수에 따라) 여러 가지.
 * variants(n) 은 [{ key, label, spots(칸 단위) }]. 인원수에 안 맞으면 빈 배열.
 */
export const PRESET_CATEGORIES = [
  {
    id: "rows",
    label: "줄",
    presets: [
      { id: "line", label: "한 줄", variants: (n) => [{ key: "1", label: "", spots: rowsShape([n]) }] },
      {
        id: "column",
        label: "세로 한 줄",
        variants: (n) => (n < 2 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((y) => ({ x: 0, y: -y - (n - 1) / 2 })) }]),
      },
      {
        id: "twoRows",
        label: "두 줄",
        variants: (n) =>
          n < 3 ? [] : evenSplits(n, 2).map((s) => ({ key: label(s), label: `앞 ${s[0]} · 뒤 ${s[1]}`, spots: rowsShape(s) })),
      },
      {
        id: "twoRowsStagger",
        label: "두 줄 엇갈림",
        variants: (n) =>
          n < 4
            ? []
            : evenSplits(n, 2).map((s) => ({
                key: label(s),
                label: `앞 ${s[0]} · 뒤 ${s[1]}`,
                spots: rowsShape(s, { stagger: true }),
              })),
      },
      {
        id: "threeRows",
        label: "세 줄",
        variants: (n) =>
          n < 5 ? [] : evenSplits(n, 3).map((s) => ({ key: label(s), label: `앞부터 ${label(s)}`, spots: rowsShape(s, { stagger: true }) })),
      },
    ],
  },
  {
    id: "triangle",
    label: "V · 삼각",
    presets: [
      {
        id: "v",
        label: "V자",
        variants: (n) =>
          n < 3 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((x) => ({ x, y: -Math.abs(x) * 0.7 })) }],
      },
      {
        id: "invV",
        label: "역V자",
        variants: (n) =>
          n < 3 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((x) => ({ x, y: Math.abs(x) * 0.7 })) }],
      },
      {
        id: "pyramid",
        label: "피라미드",
        variants: (n) => {
          if (n < 3) return [];
          const s = pyramidSizes(n);
          return [{ key: label(s), label: `앞부터 ${label(s)}`, spots: rowsShape(s) }];
        },
      },
      {
        id: "invPyramid",
        label: "역피라미드",
        variants: (n) => {
          if (n < 3) return [];
          const s = pyramidSizes(n).reverse();
          return [{ key: label(s), label: `앞부터 ${label(s)}`, spots: rowsShape(s) }];
        },
      },
    ],
  },
  {
    id: "diagonal",
    label: "사선",
    presets: [
      {
        id: "diagRight",
        label: "대각선 ↘",
        variants: (n) => (n < 2 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((t) => ({ x: t * 0.8, y: t * 0.6 })) }]),
      },
      {
        id: "diagLeft",
        label: "대각선 ↙",
        variants: (n) => (n < 2 ? [] : [{ key: "1", label: "", spots: rowOf(n).map((t) => ({ x: -t * 0.8, y: t * 0.6 })) }]),
      },
      {
        id: "zigzag",
        label: "지그재그",
        variants: (n) =>
          n < 3
            ? []
            : [
                { key: "a", label: "왼쪽 끝 앞", spots: rowOf(n).map((x, i) => ({ x, y: i % 2 === 0 ? 0 : -0.8 })) },
                { key: "b", label: "왼쪽 끝 뒤", spots: rowOf(n).map((x, i) => ({ x, y: i % 2 === 0 ? -0.8 : 0 })) },
              ],
      },
    ],
  },
  {
    id: "round",
    label: "원 · 곡선",
    presets: [
      {
        id: "circle",
        label: "원",
        variants: (n) => {
          if (n < 3) return [];
          const r = n / (2 * Math.PI);
          const ring = (count, offset) =>
            Array.from({ length: count }, (_, i) => {
              const a = Math.PI / 2 + offset + (2 * Math.PI * i) / count;
              return { x: Math.cos(a) * Math.max(r, 0.8), y: Math.sin(a) * Math.max(r, 0.8) };
            });
          const list = [{ key: "ring", label: "", spots: ring(n, 0) }];
          if (n >= 5) {
            // 가운데 한 명 + 둘레
            const outer = n - 1;
            const ro = Math.max(outer / (2 * Math.PI), 1);
            list.push({
              key: "center",
              label: "가운데 1명",
              spots: [
                { x: 0, y: 0 },
                ...Array.from({ length: outer }, (_, i) => {
                  const a = Math.PI / 2 + Math.PI / outer + (2 * Math.PI * i) / outer;
                  return { x: Math.cos(a) * ro, y: Math.sin(a) * ro };
                }),
              ],
            });
          }
          return list;
        },
      },
      {
        id: "arcBack",
        label: "반원 (관객 감싸기)",
        variants: (n) => {
          if (n < 3) return [];
          const r = Math.max((n - 1) / Math.PI, 1);
          return [
            {
              key: "1",
              label: "",
              spots: Array.from({ length: n }, (_, i) => {
                const a = Math.PI * (i / (n - 1));
                return { x: -Math.cos(a) * r, y: -Math.sin(a) * r };
              }),
            },
          ];
        },
      },
      {
        id: "arcFront",
        label: "아치 (앞으로 볼록)",
        variants: (n) => {
          if (n < 3) return [];
          const r = Math.max((n - 1) / Math.PI, 1);
          return [
            {
              key: "1",
              label: "",
              spots: Array.from({ length: n }, (_, i) => {
                const a = Math.PI * (i / (n - 1));
                return { x: -Math.cos(a) * r, y: Math.sin(a) * r };
              }),
            },
          ];
        },
      },
    ],
  },
  {
    id: "block",
    label: "블록",
    presets: [
      {
        id: "grid",
        label: "바둑판",
        variants: (n) => {
          if (n < 4) return [];
          const list = [];
          const around = Math.round(Math.sqrt(n));
          for (let cols = Math.max(2, around - 1); cols <= Math.min(n - 1, around + 1); cols += 1) {
            const rows = Math.ceil(n / cols);
            const sizes = Array.from({ length: rows }, (_, r) => Math.min(cols, n - r * cols));
            list.push({ key: `${cols}`, label: `${cols}열 × ${rows}줄`, spots: rowsShape(sizes) });
          }
          return list;
        },
      },
      {
        id: "checker",
        label: "체커 (엇갈림)",
        variants: (n) => {
          if (n < 5) return [];
          const list = [];
          const around = Math.round(Math.sqrt(n));
          for (let cols = Math.max(2, around - 1); cols <= Math.min(n - 1, around + 1); cols += 1) {
            // 줄마다 cols, cols-1 번갈아
            const sizes = [];
            let left = n;
            for (let r = 0; left > 0; r += 1) {
              const take = Math.min(r % 2 === 0 ? cols : cols - 1, left);
              sizes.push(take);
              left -= take;
            }
            list.push({ key: `${cols}`, label: `앞부터 ${label(sizes)}`, spots: rowsShape(sizes, { rowGap: 0.8 }) });
          }
          return list;
        },
      },
      {
        id: "diamond",
        label: "마름모",
        variants: (n) => (n < 4 ? [] : [{ key: "1", label: "", spots: diamondShape(n) }]),
      },
    ],
  },
];
