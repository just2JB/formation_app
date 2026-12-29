import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { showClip } from "@/features/helper/helper";
import { useSpot } from "@/features/helper/spots";
import { colors } from "@/lib/theme";
import { LEVELS } from "@/model/formationModel";
import { t, type Words } from "@/model/i18n";

type Props = {
  /** 한 명이면 이름, 여러 명이면 "N명" */
  title: string;
  /** 고른 사람들의 공통 몸 높이 (다르면 null) */
  level: number | null;
  onLevel: (level: number) => void;
  onClose: () => void;
  /** 폰: 아래 메뉴(선택 도크) 위에 납작하게 (웹 .fmSelDock__pose) */
  docked?: boolean;
};

/**
 * 웹 PosePanel.jsx 그대로 (24-note-3d.css .fm3dPose):
 * 제목 · 닫기, 몸 높이 (서기 · 숙이기 · 앉기 · 눕기), "돌려서 방향 바꾸기" 안내.
 * 방향은 무대 위 원을 돌려서 정한다.
 */
export const PosePanel = memo(function PosePanel({ title, level, onLevel, onClose, docked = false }: Props) {
  const spotRef = useSpot("pose3d");
  const body = (
    <View ref={spotRef} collapsable={false} style={[styles.box, docked && styles.boxDocked]} accessibilityLabel={t("3D 설정")}>
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Pressable style={styles.close} onPress={onClose} hitSlop={8} accessibilityLabel={t("3D 설정 닫기")}>
          <Ionicons name="close" size={18} color={colors.textMuted} />
        </Pressable>
      </View>
      <View style={[styles.levels, docked && styles.levelsDocked]} accessibilityLabel={t("몸 높이")}>
        {LEVELS.map((l: { value: number; label: Words }) => {
          const on = level === l.value;
          return (
            <Pressable
              key={l.value}
              style={[styles.level, on && styles.levelOn]}
              onPress={() => onLevel(l.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.levelText, on && styles.levelTextOn]}>{t(l.label)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.foot}>
        <Text style={styles.hint}>{t("돌려서 방향 바꾸기")}</Text>
        <Pressable style={styles.clip} onPress={() => showClip("pose")} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("사용법 영상")}>
          <Ionicons name="play-circle-outline" size={18} color={colors.textSub} />
        </Pressable>
      </View>
    </View>
  );
  return docked ? <View style={styles.dockWrap}>{body}</View> : body;
});

const styles = StyleSheet.create({
  // .fm3dPose: 세로 · 8px 간격 · 10px 여백 · 12px 둥근 · 반투명 면 + 옅은 테두리
  box: {
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: "rgba(24, 24, 26, 0.9)",
    borderWidth: 1,
    borderColor: "rgba(236, 236, 238, 0.08)",
  },
  // .fmSelDock__pose .fm3dPose: 바탕 · 여백 없이 가운데
  boxDocked: {
    alignSelf: "center",
    maxWidth: "100%",
    padding: 0,
    gap: 6,
    backgroundColor: "transparent",
    borderWidth: 0,
  },
  // .fmSelDock__pose: 아래 10px · 옅은 구분선
  dockWrap: {
    marginBottom: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(236, 236, 238, 0.08)",
  },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { maxWidth: 140, fontSize: 13, fontWeight: "700", color: colors.text },
  close: { marginLeft: "auto", padding: 2 },
  // .fmPose__levels (.fm3dPose 안: 216px)
  levels: { flexDirection: "row", gap: 4, width: 216 },
  levelsDocked: { maxWidth: "100%" },
  // .fmPose__level
  level: {
    flex: 1,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 8,
    alignItems: "center",
  },
  levelOn: { borderColor: colors.text, backgroundColor: colors.text },
  levelText: { fontSize: 12, color: colors.textMuted },
  levelTextOn: { color: colors.bg, fontWeight: "700" },
  foot: { flexDirection: "row", alignItems: "center", gap: 4 },
  clip: { width: 24, height: 20, alignItems: "center", justifyContent: "center" },
  // .fm3dPose__hint
  hint: { margin: 0, fontSize: 12, color: colors.textMuted },
});
