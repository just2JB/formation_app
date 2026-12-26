import Ionicons from "@expo/vector-icons/Ionicons";
import { Animated, StyleSheet, Text, View } from "react-native";
import { Reveal } from "@/components/Reveal";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { MEDIA_ASPECT, MediaArt } from "./MediaArt";

/** 폴더 말고 파일을 놓을 수 있는 곳. 폴더의 id 와 겹치지 않는다 */
export const SPOT = { make: "+make", out: "+out", remove: "+remove" };

/** 아래에 나란히 놓는 두 칸의 높이 · 둘레의 여백 · 둘을 합친 가장 넓은 폭 */
const BAR_H = 64;
const BAR_GAP = 12;
const BAR_PAD = 16;
const BAR_MAX = 520;
/** 손가락 위로 띄우는 만큼 */
const LIFT = 20;

/** 아래의 두 칸이 덮는 높이 */
export const dropBarRoom = (bottom: number) => BAR_H + BAR_GAP + bottom;

/** 아래의 두 칸을 가로로 놓을 자리. room: 목록 칸의 폭 */
function barPlace(room: number) {
  const width = Math.min(BAR_MAX, room - BAR_PAD * 2);
  return { left: (room - width) / 2, width };
}

/** 이 점이 아래의 왼쪽 칸(0)인지 오른쪽 칸(1)인지. 칸 밖이면 -1 */
export function dropBarAt(x: number, room: number) {
  const { left, width } = barPlace(room);
  if (x < left || x > left + width) return -1;
  return x < left + width / 2 ? 0 : 1;
}

type Props = {
  item: PlayerItem;
  /** 손가락의 자리 */
  pos: Animated.ValueXY;
  /** 손가락 아래에 있는 곳 */
  over: string | null;
  /** 폴더 안의 목록인지 */
  inFolder: boolean;
  /** 들고 있는 그림의 폭 */
  width: number;
  /** 목록 칸의 폭 */
  room: number;
  /** 아래에서 비켜야 하는 만큼 */
  bottom: number;
};

/** 파일을 들고 있는 동안: 손가락을 따라가는 그림과, 아래의 놓을 곳 두 칸 */
export function DragLayer({ item, pos, over, inFolder, width, room, bottom }: Props) {
  const height = width / MEDIA_ASPECT;
  return (
    <View style={styles.layer}>
      <Reveal from={24} ms={160} style={[styles.bar, barPlace(room), { bottom: BAR_GAP + bottom }]}>
        {inFolder ? (
          <Spot icon="return-up-back-outline" text={t("폴더에서 꺼내기")} over={over === SPOT.out} />
        ) : (
          <Spot icon="add" text={t("새 폴더")} over={over === SPOT.make} />
        )}
        <Spot icon="trash-outline" text={t("삭제")} over={over === SPOT.remove} danger />
      </Reveal>
      <Animated.View style={[styles.copy, { width, height, left: -width / 2, top: -height - LIFT, transform: pos.getTranslateTransform() }]}>
        <MediaArt item={item} width={width} height={height} />
      </Animated.View>
    </View>
  );
}

function Spot({ icon, text, over, danger = false }: { icon: keyof typeof Ionicons.glyphMap; text: string; over: boolean; danger?: boolean }) {
  const color = over ? (danger ? "#fff" : colors.bg) : danger ? colors.danger : colors.text;
  return (
    <View style={[styles.spot, over && (danger ? styles.spotDanger : styles.spotOver)]}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={[styles.text, { color }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // 첫 줄에 끌고 가면 그림이 목록 칸을 벗어난다: 자르지 않고 제목 줄 위로 보인다
  layer: { ...StyleSheet.absoluteFill, pointerEvents: "none" },
  bar: { position: "absolute", height: BAR_H, flexDirection: "row", gap: 8 },
  spot: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.lg,
    backgroundColor: colors.surface3,
    boxShadow: "0px 8px 24px rgba(0,0,0,0.5)",
  },
  spotOver: { backgroundColor: colors.text },
  spotDanger: { backgroundColor: colors.dangerFill },
  text: { fontSize: 14, fontWeight: "600" },
  copy: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface2,
    boxShadow: "0px 12px 28px rgba(0,0,0,0.55)",
  },
});
