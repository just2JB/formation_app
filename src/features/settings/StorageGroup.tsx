import { useFocusEffect } from "expo-router";
import { Paths } from "expo-file-system";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Jelly } from "@/components/Jelly";
import { useSpot } from "@/features/helper/spots";
import { cloudAudioBytes, emptyCloudAudio } from "@/lib/cloud/cloudAudio";
import { tell } from "@/lib/dialogs";
import { localAudioBytes } from "@/lib/storage/localAudio";
import { stageVideoBytes } from "@/lib/storage/localVideo";
import { playerBytes } from "@/lib/storage/playerShelf";
import { colors, radius } from "@/lib/theme";
import { formatBytes } from "@/model/format";
import { DANCER_COLORS } from "@/model/formationModel";
import { k, t } from "@/model/i18n";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";

type Use = { audio: number; video: number; player: number; cloud: number; free: number };

const PARTS = [
  { key: "video", label: k("대형의 영상"), color: DANCER_COLORS[6] },
  { key: "audio", label: k("대형의 음원"), color: DANCER_COLORS[2] },
  { key: "player", label: k("플레이어"), color: DANCER_COLORS[8] },
  { key: "cloud", label: k("받아 둔 클라우드 음원"), color: DANCER_COLORS[4] },
] as const;

const readUse = (): Use => ({
  audio: localAudioBytes(),
  video: stageVideoBytes(),
  player: playerBytes(),
  cloud: cloudAudioBytes(),
  free: Paths.availableDiskSpace,
});

/** 앱이 기기에 둔 파일의 크기 */
export function StorageGroup() {
  const [use, setUse] = useState<Use | null>(null);
  const spotRef = useSpot("storage");
  const read = useCallback(() => setUse(readUse()), []);
  useFocusEffect(
    useCallback(() => {
      // 파일이 많으면 세는 데 시간이 걸려, 화면을 먼저 보인 뒤에
      const timer = setTimeout(read, 0);
      return () => clearTimeout(timer);
    }, [read]),
  );
  const empty = () => {
    try {
      emptyCloudAudio();
    } catch {
      tell(t("비우지 못했어요."), t("잠시 뒤 다시 해 주세요."));
    }
    read();
  };
  const total = use ? use.audio + use.video + use.player + use.cloud : 0;
  return (
    <SettingsGroup ref={spotRef} title={t("저장 공간")} aside={use ? t("남은 공간 {size}", { size: formatBytes(use.free) }) : undefined}>
      <View style={styles.barBox}>
        <View style={styles.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {use && total > 0
            ? PARTS.map(({ key, color }) => (use[key] > 0 ? <View key={key} style={[styles.part, { flexGrow: use[key], backgroundColor: color }]} /> : null))
            : null}
        </View>
      </View>
      {PARTS.map(({ key, label, color }) => (
        <SettingsRow
          key={key}
          label={t(label)}
          value={use ? formatBytes(use[key]) : undefined}
          lead={<View style={[styles.key, { backgroundColor: color }]} />}
        >
          {key === "cloud" && use && use.cloud > 0 ? (
            <Jelly
              feel="chip"
              style={styles.clear}
              onPress={empty}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("받아 둔 클라우드 음원 비우기")}
            >
              <Text style={styles.clearText}>{t("비우기")}</Text>
            </Jelly>
          ) : null}
        </SettingsRow>
      ))}
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  barBox: { paddingTop: 16, paddingBottom: 12, paddingHorizontal: 16 },
  bar: { flexDirection: "row", gap: 2, height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: colors.surface2 },
  /** 아주 작은 것도 보이게 */
  part: { flexBasis: 0, minWidth: 4 },
  key: { width: 8, height: 8, borderRadius: 4 },
  clear: { height: 28, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: "center", backgroundColor: colors.surface2 },
  clearText: { color: colors.text, fontSize: 13, fontWeight: "600" },
});
