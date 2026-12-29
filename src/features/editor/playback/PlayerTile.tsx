import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors } from "@/lib/theme";
import type { SpotName } from "@/model/helperTopics";
import { t } from "@/model/i18n";
import type { ViewOptions } from "../hooks/useViewOptions";

type Props = {
  /** 젤리가 가리킬 때의 이름 */
  spot?: SpotName;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** 지금 값 (켜짐 · BPM 등) */
  value?: string;
  on: boolean;
  /** 아래에 설정을 펼치는 타일이면 펼쳤는지 */
  open?: boolean;
  onPress: (e: GestureResponderEvent) => void;
};

/** 재생 모드의 설정 타일 */
export function PlayerTile({ spot, icon, label, value, on, open, onPress }: Props) {
  const spotRef = useSpot(spot ?? null);
  return (
    <Pressable ref={spotRef} onPress={onPress} style={styles.tile} aria-expanded={open}>
      <View style={[styles.icon, on && styles.iconOn, open && styles.iconOpen]}>
        <Ionicons name={icon} size={16} color={on ? colors.bg : colors.text} />
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={styles.value} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
    </Pressable>
  );
}

const onOff = (on: boolean) => (on ? t("켜짐") : t("꺼짐"));

/** 무대를 보는 방법 다섯 가지 */
export function ViewTiles({ view }: { view: ViewOptions }) {
  const { flipped, mirrored, view3d, ghost, next, toggle } = view;
  return (
    <>
      <PlayerTile icon="swap-vertical-outline" label={t("관객 방향")} value={flipped ? t("위") : t("아래")} on={flipped} onPress={toggle.flipped} />
      <PlayerTile spot="mirror" icon="swap-horizontal-outline" label={t("좌우 반전")} value={onOff(mirrored)} on={mirrored} onPress={toggle.mirrored} />
      <PlayerTile spot="view3d" icon="cube-outline" label={t("3D 보기")} value={onOff(view3d)} on={view3d} onPress={toggle.view3d} />
      <PlayerTile spot="ghost" icon="layers-outline" label={t("이전 대형#보기")} value={onOff(ghost)} on={ghost} onPress={toggle.ghost} />
      <PlayerTile spot="next" icon="arrow-forward-circle-outline" label={t("다음 대형#보기")} value={onOff(next)} on={next} onPress={toggle.next} />
    </>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 2,
    borderRadius: 14,
    backgroundColor: "rgba(236,236,238,0.04)",
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(236,236,238,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconOn: { backgroundColor: colors.text },
  iconOpen: { boxShadow: `0 0 0 2px ${colors.bg}, 0 0 0 4px ${colors.text}` },
  label: { color: colors.text, fontSize: 11, fontWeight: "600" },
  value: { color: colors.textSub, fontSize: 10 },
});
