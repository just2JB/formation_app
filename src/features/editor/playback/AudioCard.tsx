import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { Media } from "../hooks/useMedia";
import { ActionButton, IconButton } from "../ui/OptionButtons";
import { OptionCard } from "../ui/OptionSheet";

type Props = {
  /** 연결한 음원의 이름 (없으면 null) */
  name: string | null;
  media: Media;
  /** 붙여 둔 영상의 소리를 음원으로 (영상이 없거나 이미 음원이 있으면 null) */
  onVideoSound: (() => void) | null;
};

/** 기기 대형에 연결한 음원 (앱에 넣어 둔 파일 하나) */
export function AudioCard({ name, media, onVideoSound }: Props) {
  const { audioBusy: busy, failed } = media;
  return (
    <OptionCard title={t("음원")} line spot="load-audio">
      {busy ? (
        <Text style={styles.note}>{t("영상에서 음원 떼는 중")}</Text>
      ) : name ? (
        <View style={styles.track}>
          <Ionicons name="musical-notes" size={15} color={colors.textSub} />
          <Text style={styles.trackName} numberOfLines={1}>
            {name}
          </Text>
          {failed ? null : <IconButton icon="download-outline" label={t("음원 받기")} onPress={() => void media.shareAudio()} />}
        </View>
      ) : (
        <Text style={styles.note}>{t("음원 없음")}</Text>
      )}
      {failed ? <Text style={styles.failed}>{t("음원을 불러오지 못했어요. 파일을 다시 골라 주세요.")}</Text> : null}
      <View style={[styles.actions, busy && styles.off]}>
        <ActionButton
          icon="folder-open-outline"
          text={name ? t("다른 음원 고르기") : t("음원 · 영상 불러오기")}
          primary={!name}
          disabled={busy}
          onPress={() => void media.pickAudio()}
        />
        {onVideoSound ? <ActionButton icon="videocam-outline" text={t("영상 소리 쓰기")} disabled={busy} onPress={onVideoSound} /> : null}
        {name ? <ActionButton icon="close" text={t("연결 해제")} disabled={busy} onPress={media.removeAudio} /> : null}
      </View>
    </OptionCard>
  );
}

// 10-sheets.css (.fmAudioCard · .fmBtn--small)
const styles = StyleSheet.create({
  off: { opacity: 0.4 },
  track: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 12,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  trackName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "600" },
  note: { marginLeft: 2, color: colors.textSub, fontSize: 13, lineHeight: 18 },
  failed: { marginTop: 8, marginLeft: 2, color: colors.danger, fontSize: 12 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
});
