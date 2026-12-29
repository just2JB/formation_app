import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { AudioList } from "@/api/assets";
import { confirmRemove } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { CLOUD_AUDIO_FILES } from "@/model/cloudDraft";
import { t } from "@/model/i18n";
import type { Media } from "../hooks/useMedia";
import { ActionButton, IconButton } from "../ui/OptionButtons";
import { OptionCard } from "../ui/OptionSheet";

/** 클라우드 대형에 올려 둔 음원 */
export type AudioShelf = {
  /** 받기 전이면 null */
  list: AudioList | null;
  /** 지금 붙은 음원 */
  current: string | null;
  /** 창을 열 때 목록을 새로 받는다 */
  onOpen: () => Promise<void>;
  onSelect: (assetId: string | null) => void;
  onRemove: (assetId: string) => Promise<void>;
  /** 못 받은 음원을 다시 받는다 */
  onRetry: () => Promise<void>;
};

type Props = {
  shelf: AudioShelf;
  media: Media;
  canEdit: boolean;
  /** 붙여 둔 영상의 소리를 음원으로 (영상이 없거나 이미 음원이 있으면 null) */
  onVideoSound: (() => void) | null;
};

/** 클라우드 대형의 음원 (웹 PlaybackSheet.jsx): 올려 둔 음원에서 고르고, 새로 올리고, 지운다 */
export function CloudAudioCard({ shelf, media, canEdit, onVideoSound }: Props) {
  const { list, current, onOpen, onSelect, onRemove, onRetry } = shelf;
  const { progress, failed, audioBusy: busy } = media;
  useEffect(() => void onOpen(), [onOpen]);
  const [deleting, setDeleting] = useState<string | null>(null);
  const assets = list?.assets ?? [];
  const full = assets.filter((a) => a.canDelete).length >= CLOUD_AUDIO_FILES;

  const askRemove = (id: string, name: string) =>
    confirmRemove(t("'{name}' 음원을 지울까요?", { name }), id === current ? t("클라우드에서 지워지고, 이 대형은 음원 없이 재생돼요.") : t("클라우드에서 지워져요."), t("지우기"), () => {
      setDeleting(id);
      void onRemove(id).finally(() => setDeleting(null));
    });

  return (
    <OptionCard title={t("음원")} line spot="load-audio">
      {progress ? <Text style={styles.note}>{progress}</Text> : null}
      {!list ? (
        progress ? null : <Text style={styles.note}>{t("불러오는 중")}</Text>
      ) : assets.length === 0 ? (
        progress ? null : <Text style={styles.note}>{t("올린 음원 없음")}</Text>
      ) : (
        <View style={styles.list}>
          {assets.map((asset) => {
            const name = asset.title || asset.originalName;
            const on = asset._id === current;
            return (
              <View key={asset._id} style={[styles.row, on && styles.rowOn]}>
                <Pressable
                  style={styles.pick}
                  disabled={!canEdit || on || busy}
                  onPress={() => onSelect(asset._id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={name}
                >
                  <Ionicons name={on ? "musical-notes" : "musical-notes-outline"} size={15} color={on ? colors.text : colors.textSub} />
                  <Text style={[styles.name, on && styles.nameOn]} numberOfLines={1}>
                    {name}
                  </Text>
                </Pressable>
                {on && !failed && !progress ? (
                  <IconButton icon="download-outline" label={t("{name} 받기", { name })} onPress={() => void media.shareAudio()} />
                ) : null}
                {canEdit && asset.canDelete ? (
                  <IconButton
                    icon="trash-outline"
                    label={t("{name} 지우기", { name })}
                    disabled={deleting != null || busy}
                    onPress={() => askRemove(asset._id, name)}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      )}
      {failed ? <Text style={styles.failed}>{t("음원을 불러오지 못했어요. 연결을 확인한 뒤 다시 받아 주세요.")}</Text> : null}
      {list && !list.storageReady ? <Text style={styles.failed}>{t("음원 저장소가 아직 준비되지 않았어요.")}</Text> : null}
      <View style={[styles.actions, busy && styles.off]}>
        {failed ? <ActionButton icon="refresh" text={t("다시 받기")} disabled={busy} onPress={() => void onRetry()} /> : null}
        {canEdit ? (
          <ActionButton
            icon="cloud-upload-outline"
            text={t("새 음원 올리기")}
            primary={!current}
            disabled={busy || full || list?.storageReady === false}
            onPress={() => void media.pickAudio()}
          />
        ) : null}
        {canEdit && onVideoSound ? (
          <ActionButton icon="videocam-outline" text={t("영상 소리 쓰기")} disabled={busy || full} onPress={onVideoSound} />
        ) : null}
        {canEdit && current ? <ActionButton icon="close" text={t("연결 해제")} disabled={busy} onPress={() => onSelect(null)} /> : null}
      </View>
      {canEdit && full ? (
        <Text style={styles.hint}>{t("음원은 대형마다 {n}개까지", { n: CLOUD_AUDIO_FILES })}</Text>
      ) : null}
    </OptionCard>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

const styles = StyleSheet.create({
  note: { marginLeft: 2, marginBottom: 4, color: colors.textSub, fontSize: 13, lineHeight: 18 },
  hint: { marginTop: 8, marginLeft: 2, color: colors.textSub, fontSize: 12, lineHeight: 17 },
  failed: { marginTop: 8, marginLeft: 2, color: colors.danger, fontSize: 12, lineHeight: 17 },
  list: { gap: 6 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 44, paddingRight: 6, borderRadius: 12, backgroundColor: ink(0.04) },
  rowOn: { backgroundColor: ink(0.12) },
  pick: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingLeft: 12, paddingRight: 6 },
  name: { flex: 1, color: colors.textSub, fontSize: 14 },
  nameOn: { color: colors.text, fontWeight: "600" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  off: { opacity: 0.4 },
});
