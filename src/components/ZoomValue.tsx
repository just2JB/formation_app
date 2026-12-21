import { memo } from "react";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { useStageZoomPercent, type StageViewStore } from "@/lib/stageView";

/**
 * 줌 알약 가운데 숫자 (웹 .fmZoom__value). 핀치 중에도 편집 화면 전체가 아니라 이 글자만 다시 그린다.
 */
export const ZoomValue = memo(function ZoomValue({ store, style }: { store: StageViewStore; style?: StyleProp<TextStyle> }) {
  const percent = useStageZoomPercent(store);
  return <Text style={style}>{percent}%</Text>;
});
