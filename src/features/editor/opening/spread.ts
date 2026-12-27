/* 대형을 여는 동안 온 화면에 흩어 세우는 자리 */

type Point = { x: number; y: number };

/** 이웃한 줄을 서로 엇갈리게 미는 만큼 (한 사람이 쓰는 폭의 비율) */
const STAGGER = 0.2;

/**
 * w × h 를 고르게 채우는 줄마다, 몇째 자리부터 몇째 자리 앞까지인지 (뒷줄부터).
 * 한 사람이 쓰는 칸이 네모에 가깝도록 줄 수를 정한다
 */
function rowsOf(seats: number, w: number, h: number): [number, number][] {
  const rows = Math.max(1, Math.min(seats, Math.round(Math.sqrt((seats * h) / w))));
  const cut = (row: number) => Math.round((row * seats) / rows);
  return Array.from({ length: rows }, (_, row) => [cut(row), cut(row + 1)]);
}

/**
 * 사람마다 온 화면(w × h)에서 설 자리. 앞뒤 · 좌우 차례는 대형에 선 차례와 같아서, 모일 때 서로 덜 엇갈린다.
 * seats: 자리의 수. 사람이 더 많으면 한 자리에 여럿이 겹쳐 선다
 * → at: 사람마다의 자리 · room: 한 사람이 쓰는 칸의 크기
 */
export function spread(people: Point[], w: number, h: number, seats = people.length): { at: Point[]; room: number } {
  const rows = rowsOf(seats, w, h);
  const back = people.map((_, i) => i).sort((a, b) => people[a].y - people[b].y || people[a].x - people[b].x);
  const at: Point[] = [];
  rows.forEach(([from, to], row) => {
    const cut = (seat: number) => Math.round((seat * people.length) / seats);
    const line = back.slice(cut(from), cut(to)).sort((a, b) => people[a].x - people[b].x);
    const side = rows.length === 1 ? 0 : row % 2 ? STAGGER : -STAGGER;
    line.forEach((person, i) => {
      const seat = Math.floor((i * (to - from)) / line.length);
      at[person] = { x: (w * (seat + 0.5 + side)) / (to - from), y: (h * (row + 0.5)) / rows.length };
    });
  });
  const widest = Math.max(...rows.map(([from, to]) => to - from));
  return { at, room: Math.min(w / widest, h / rows.length) };
}
