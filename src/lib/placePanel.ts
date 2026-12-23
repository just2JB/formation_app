const PANEL_GAP = 10;
const PANEL_EDGE = 8;

/**
 * 3D 설정 창을 방향 원(box, 무대 안 px) 둘레에 놓는다 (웹 placePanel.js 그대로).
 * 아래 → 오른쪽 → 왼쪽 → 위 순서로 원 · 사람을 가리지 않고 다 들어가는 자리를 고르고,
 * 다 안 들어가면 아래에 놓고 화면 안으로 민다.
 */
export function placePanel(
  panel: { w: number; h: number },
  host: { w: number; h: number },
  box: { x0: number; y0: number; x1: number; y1: number },
): { left: number; top: number } {
  const { w, h } = panel;
  const W = host.w;
  const H = host.h;
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const clampX = (x: number) => Math.min(Math.max(PANEL_EDGE, x), W - w - PANEL_EDGE);
  const clampY = (y: number) => Math.min(Math.max(PANEL_EDGE, y), H - h - PANEL_EDGE);
  const spots = [
    { left: clampX(cx - w / 2), top: box.y1 + PANEL_GAP, fits: (t: number) => t + h <= H - PANEL_EDGE },
    { left: box.x1 + PANEL_GAP, top: clampY(cy - h / 2), fits: (_t: number, l: number) => l + w <= W - PANEL_EDGE },
    { left: box.x0 - PANEL_GAP - w, top: clampY(cy - h / 2), fits: (_t: number, l: number) => l >= PANEL_EDGE },
    { left: clampX(cx - w / 2), top: box.y0 - PANEL_GAP - h, fits: (t: number) => t >= PANEL_EDGE },
  ];
  const spot = spots.find((s) => s.fits(s.top, s.left)) ?? { left: clampX(cx - w / 2), top: clampY(box.y1 + PANEL_GAP) };
  return { left: Math.round(spot.left), top: Math.round(spot.top) };
}
