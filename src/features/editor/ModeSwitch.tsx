import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { k, t, type Words } from "@/model/i18n";
import type { EditorMode } from "./types";

const MODES: { key: EditorMode; label: Words; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "edit", label: k("편집"), icon: "pencil" },
  { key: "play", label: k("재생"), icon: "play" },
];

type Props = {
  mode: EditorMode;
  onChange: (next: EditorMode) => void;
  /** 좁은 폰: 제목 자리가 남게 글자 대신 아이콘 */
  compact?: boolean;
};

/** 폰 세로 위 막대: 편집 | 재생. 두 모드에서 같은 자리에 있어 같은 곳을 눌러 오간다 */
export const ModeSwitch = memo(function ModeSwitch({ mode, onChange, compact = false }: Props) {
  const editRef = useSpot(mode === "edit" ? null : "to-edit");
  const playRef = useSpot(mode === "edit" ? "to-play" : null);
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {MODES.map(({ key, label, icon }) => {
        const on = key === mode;
        return (
          <Pressable
            key={key}
            ref={key === "edit" ? editRef : playRef}
            style={[styles.seg, compact && styles.segCompact, on && styles.segOn]}
            hitSlop={{ top: 8, bottom: 8 }}
            onPress={() => {
              if (!on) onChange(key);
            }}
            accessibilityRole="tab"
            accessibilityLabel={t("{label} 모드", { label: t(label) })}
            accessibilityState={{ selected: on }}
          >
            {compact ? (
              <Ionicons name={icon} size={14} color={on ? colors.bg : colors.textSub} />
            ) : (
              <Text style={[styles.text, on && styles.textOn]}>{t(label)}</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  track: { flexDirection: "row", flexShrink: 0, padding: 2, borderRadius: radius.pill, backgroundColor: "rgba(236,236,238,0.1)" },
  seg: { height: 28, paddingHorizontal: 10, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segCompact: { width: 32, paddingHorizontal: 0 },
  segOn: { backgroundColor: colors.text },
  text: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  textOn: { color: colors.bg },
});
