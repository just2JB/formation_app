import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { useTicker } from "@/lib/hooks/useTicker";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { Ticker } from "@/model/ticker";

type Props = {
  time: Ticker;
  /** 재생 중이거나 시작 카운트를 세는 중 */
  busy: boolean;
  size?: number;
  style: StyleProp<ViewStyle>;
  onPress: () => void;
};

/** 처음으로. 맨 앞에 멈춰 있으면 누를 것이 없다 */
export const RewindButton = memo(function RewindButton({ time, busy, size = 16, style, onPress }: Props) {
  const atStart = useTicker(time, (t) => t <= 0);
  const off = atStart && !busy;
  const spotRef = useSpot("rewind");
  return (
    <Pressable
      ref={spotRef}
      style={[style, off && { opacity: 0.3 }]}
      disabled={off}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("처음으로")}
    >
      <Ionicons name="play-skip-back" size={size} color={colors.text} />
    </Pressable>
  );
});
