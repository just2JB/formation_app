import { StyleSheet, Text, View } from "react-native";
import { Slider } from "@/components/Slider";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import { SYNC_MAX_MS, SYNC_STEP_MS, syncText } from "@/model/soundSync";
import { IconButton } from "../ui/OptionButtons";
import { OptionDetail } from "../ui/OptionSheet";

/** 소리 싱크: 음악과 박 소리를 한꺼번에 앞당기거나 늦춘다 (블루투스 이어폰처럼 화면과 어긋나 들릴 때). 재생하면서도 바꿀 수 있다 */
export function SyncDetail({ ms, onChange }: { ms: number; onChange: (ms: number) => void }) {
  return (
    <OptionDetail
      title={t("소리 싱크")}
      right={
        <View style={styles.now}>
          <Text style={styles.value}>{syncText(ms)}</Text>
          {ms ? <IconButton icon="refresh" label={t("소리 싱크 0초로")} onPress={() => onChange(0)} /> : null}
        </View>
      }
    >
      <View style={styles.row}>
        <IconButton icon="remove" label={t("소리 느리게")} disabled={ms <= -SYNC_MAX_MS} onPress={() => onChange(ms - SYNC_STEP_MS)} />
        <Slider
          style={styles.slider}
          value={ms}
          onChange={onChange}
          min={-SYNC_MAX_MS}
          max={SYNC_MAX_MS}
          step={SYNC_STEP_MS}
          center={0}
          label={t("소리 싱크")}
          valueText={syncText(ms)}
        />
        <IconButton icon="add" label={t("소리 빠르게")} disabled={ms >= SYNC_MAX_MS} onPress={() => onChange(ms + SYNC_STEP_MS)} />
      </View>
    </OptionDetail>
  );
}

const styles = StyleSheet.create({
  // 되돌리기 버튼이 생겨도 제목 줄 높이는 그대로
  now: { flexDirection: "row", alignItems: "center", gap: 4, height: 24 },
  value: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  slider: { flex: 1 },
});
