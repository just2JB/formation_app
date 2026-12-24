import { useEffect, useState } from "react";
import { Platform, useWindowDimensions } from "react-native";

/** 웹 LAND_QUERY 그대로: 폰 가로 화면 (가로 방향 · 높이 500 이하) */
export const LAND_QUERY = "(orientation: landscape) and (max-height: 500px)";
/** PC/패드 배치를 쓰는 최소 폭 (앱 기준. 웹 NARROW_QUERY 는 max-width 899px) */
export const WIDE_MIN_WIDTH = 820;

/** 웹에서만: 레이아웃 뷰포트 기준 matchMedia. react-native-web 의 useWindowDimensions 는 키보드가 올라오면
 *  줄어드는 visualViewport 를 따라 세로 폰이 '가로'로 잘못 바뀌므로 웹에선 matchMedia 를 쓴다. 네이티브는 null */
function useWebLandQuery(): boolean | null {
  const supported = Platform.OS === "web" && typeof window !== "undefined" && typeof window.matchMedia === "function";
  const [matches, setMatches] = useState<boolean | null>(() => (supported ? window.matchMedia(LAND_QUERY).matches : null));
  useEffect(() => {
    if (!supported) return;
    const mq = window.matchMedia(LAND_QUERY);
    const sync = () => setMatches(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [supported]);
  return matches;
}

/**
 * 편집 화면 배치 판정 (웹 FormationEditor.jsx NARROW_QUERY = `(max-width: 899px), ${LAND_QUERY}`):
 * - land: 폰 가로 화면 (21-landscape.css)
 * - wide: PC/패드 배치. 폰 가로는 폭이 넓어도(예: 932) 폰 배치 그대로
 */
export function useEditorLayout() {
  const { width, height } = useWindowDimensions();
  const webLand = useWebLandQuery();
  const land = webLand ?? (width > height && height <= 500);
  const wide = width >= WIDE_MIN_WIDTH && !land;
  return { width, height, wide, land };
}

/** 21-landscape.css: 폰 가로에서 아래에서 올라오는 창은 가운데 좁게, 화면 높이를 거의 다 쓰게
 *  (.fmSheet__panel · .fmOptSheet__panel: width min(560px, 100% - 24px) · max-height 100dvh - 8px).
 *  앱 시트는 안쪽 스크롤 때문에 높이를 정해 두므로 최대 높이를 그대로 높이로 쓴다 */
export function landSheetSize(width: number, height: number) {
  return { alignSelf: "center" as const, width: Math.min(560, width - 24), height: height - 8 };
}
