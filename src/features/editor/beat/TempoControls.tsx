import Ionicons from "@expo/vector-icons/Ionicons";
import { useState, type ComponentRef, type Ref } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { cleanBpm } from "@/model/formationModel";
import { t } from "@/model/i18n";
import { TapTempo } from "./TapTempo";
import type { TempoEditor } from "./useTempoEditor";

type Props = {
  /** BPM 줄 */
  rowRef?: Ref<ComponentRef<typeof View>>;
  tempo: TempoEditor;
  /** 분석할 음원이 있다 */
  canAnalyze: boolean;
  /** 고른 구간 · 구간 수 · 고른 구간의 BPM */
  sec: number;
  count: number;
  bpm: number | null;
  onPick: (sec: number) => void;
  playing: boolean;
  /** 멈추기 ↔ 박자 카운트를 켜고 카운트 없이 지금 위치부터 틀기 */
  onToggle: () => void;
};

/** 구간 제목 · BPM · 자동 / 수동으로 찾기 */
export function TempoControls({ rowRef, tempo, canAnalyze, sec, count, bpm, onPick, playing, onToggle }: Props) {
  const { actions, analyzing, message } = tempo;
  const [tapping, setTapping] = useState(false);

  // 적는 중인 글자. 구간이나 BPM 이 바뀌면 그 값으로
  const saved = bpm ? String(bpm) : "";
  const [text, setText] = useState(saved);
  const [from, setFrom] = useState({ sec, saved });
  if (from.sec !== sec || from.saved !== saved) {
    setFrom({ sec, saved });
    setText(saved);
  }

  return (
    <>
      <View style={styles.head}>
        <Text style={styles.label}>{count > 1 ? t("템포 구간 {at} / {all}", { at: sec + 1, all: count }) : t("템포 · 박 위치")}</Text>
        {count > 0 ? (
          <Pressable
            style={styles.headBtn}
            accessibilityRole="button"
            onPress={() => {
              const i = actions.addSection();
              if (i != null) onPick(i);
            }}
          >
            <Ionicons name="cut-outline" size={13} color={colors.text} />
            <Text style={styles.headBtnText}>{t("여기서 템포 전환")}</Text>
          </Pressable>
        ) : null}
        {sec > 0 ? (
          <Pressable
            style={[styles.headBtn, styles.headBtnIcon]}
            accessibilityRole="button"
            accessibilityLabel={t("구간 {n} 지우기", { n: sec + 1 })}
            onPress={() => {
              actions.removeSection(sec);
              onPick(sec - 1);
            }}
          >
            <Ionicons name="trash-outline" size={13} color="#ff655c" />
          </Pressable>
        ) : null}
      </View>

      <View ref={rowRef} collapsable={false} style={styles.row}>
        <View style={styles.bpmBox}>
          <TextInput
            style={styles.bpmInput}
            value={text}
            onChangeText={setText}
            onBlur={() => {
              const typed = text.trim();
              actions.changeBpm(typed, sec);
              // 범위를 벗어난 값은 받아들여지지 않으니 원래 값으로
              if (typed && cleanBpm(typed) == null) setText(saved);
            }}
            placeholder="—"
            placeholderTextColor={colors.textMuted}
            keyboardType="decimal-pad"
            maxLength={6}
            accessibilityLabel={count > 1 ? t("구간 {n} BPM", { n: sec + 1 }) : "BPM"}
          />
          <Text style={styles.bpmUnit}>BPM</Text>
        </View>
        <TempoButton text="÷2" label={t("절반")} disabled={!bpm} onPress={() => bpm && actions.changeBpm(bpm / 2, sec)} />
        <TempoButton text="×2" label={t("두 배")} disabled={!bpm} onPress={() => bpm && actions.changeBpm(bpm * 2, sec)} />
        <View style={{ flex: 1 }} />
        <TempoButton
          icon="sparkles-outline"
          text={analyzing ? t("분석 중…") : t("자동")}
          label={count > 1 ? t("이 구간 템포를 음원에서 찾기") : t("음원에서 템포 찾기")}
          disabled={!canAnalyze || analyzing}
          onPress={() => void actions.analyze(sec)}
        />
        <TempoButton
          icon="hand-left-outline"
          text={t("수동")}
          label={t("박마다 눌러서 템포 찾기")}
          on={tapping}
          onPress={() => setTapping((open) => !open)}
        />
      </View>

      {tapping ? (
        <TapTempo
          // 구간이 바뀌면 새로 센다
          key={sec}
          playing={playing}
          onToggle={onToggle}
          onApply={(found) => {
            actions.changeBpm(found, sec);
            setTapping(false);
          }}
        />
      ) : null}

      {message ? <Text style={styles.message}>{message}</Text> : null}
    </>
  );
}

function TempoButton({
  icon,
  text,
  label,
  on = false,
  disabled = false,
  onPress,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  text: string;
  label: string;
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.btn, on && styles.btnOn, disabled && styles.off]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {icon ? <Ionicons name={icon} size={14} color={colors.text} /> : null}
      <Text style={styles.btnText}>{text}</Text>
    </Pressable>
  );
}

const INK_07 = "rgba(236,236,238,0.07)";

const styles = StyleSheet.create({
  off: { opacity: 0.4 },
  message: { color: colors.textSub, fontSize: 13, lineHeight: 18 },

  // .fmSecHead
  head: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28 },
  label: { flex: 1, color: colors.textSub, fontSize: 13, fontWeight: "600" },
  headBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  headBtnIcon: { width: 28, paddingHorizontal: 0, justifyContent: "center" },
  headBtnText: { color: colors.text, fontSize: 12, fontWeight: "600" },

  // .fmSecTempo
  row: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  bpmBox: { flexDirection: "row", alignItems: "center", gap: 4, height: 36, paddingHorizontal: 10, borderRadius: 10, backgroundColor: INK_07 },
  bpmInput: {
    width: 48,
    height: 36,
    padding: 0,
    color: colors.text,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  bpmUnit: { color: colors.textSub, fontSize: 12, fontWeight: "600" },
  btn: { flexDirection: "row", alignItems: "center", gap: 4, height: 36, paddingHorizontal: 10, borderRadius: 10, backgroundColor: INK_07 },
  btnOn: { backgroundColor: "rgba(167,139,250,0.35)" },
  btnText: { color: colors.text, fontSize: 13, fontWeight: "600" },
});
