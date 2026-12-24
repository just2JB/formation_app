import { PAGE } from "../theme";
import { usePageLayout } from "./usePageLayout";

/** 카드 사이 */
export const CARD_GAP = 14;
/** 어림 카드 폭. 낮은 화면(폰 가로)에서는 한 줄이 화면을 다 채우지 않게 더 작게 */
const CARD = 260;
const CARD_LOW = 200;

/** 목록 화면에서 한 줄에 놓을 카드 수와 카드 폭, 목록의 여백 */
export function useCardGrid() {
  const { width, height, insets } = usePageLayout();
  const room = Math.min(width, PAGE.max) - PAGE.pad * 2 - insets.left - insets.right;
  const cols = Math.max(2, Math.round(room / (height <= 500 ? CARD_LOW : CARD)));
  // 폰 가로에서 노치가 카드 왼쪽 · 오른쪽을 가리지 않게
  const pad = { paddingLeft: PAGE.pad + insets.left, paddingRight: PAGE.pad + insets.right };
  return { cols, card: (room - CARD_GAP * (cols - 1)) / cols, pad, bottom: 48 + insets.bottom };
}
