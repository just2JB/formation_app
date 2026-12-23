import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { AudioList } from "@/api/assets";
import { confirmAsk } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { CLOUD_AUDIO_FILES } from "@/model/cloudDraft";
import { ActionButton, IconButton } from "./OptionButtons";
import { OptionCard } from "./OptionSheet";

export type CloudAudioProps = {
  /** 이 대형에 올려 둔 음원 (받기 전이면 null) */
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

type Props = CloudAudioProps & {
  canEdit: boolean;
  /** 올리거나 받는 중이면 그 표시 */
  progress: string | null;
  busy: boolean;
  failed: boolean;
  onPickAudio: () => void;
  onShareAudio: () => void;
  onVideoSound: (() => void) | null;
};

/** 클라우드 대형의 음원 (웹 PlaybackSheet.jsx): 올려 둔 음원에서 고르고, 새로 올리고, 지운다 */
export function CloudAudioCard(p: Props) {
  const { list, current, canEdit, busy, failed, onOpen } = p;
  useEffect(() => void onOpen(), [onOpen]);
  const [deleting, setDeleting] = useState<string | null>(null);
  const assets = list?.assets ?? [];
  const full = assets.filter((a) => a.canDelete).length >= CLOUD_AUDIO_FILES;

  const askRemove = (id: string, name: string) =>
    confirmAsk(`'${name}' 음원을 지울까요?`, id === current ? "클라우드에서 지워지고, 이 대형은 음원 없이 재생돼요." : "클라우드에서 지워져요.", "지우기", () => {
      setDeleting(id);
      void p.onRemove(id).finally(() => setDeleting(null));
    });

  return (
    <OptionCard title="음원" line>
      {p.progress ? <Text style={styles.note}>{p.progress}</Text> : null}
      {!list ? (
        p.progress ? null : <Text style={styles.note}>목록을 불러오는 중이에요…</Text>
      ) : assets.length === 0 ? (
        p.progress ? null : <Text style={styles.note}>아직 올린 음원이 없어요.</Text>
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
                  onPress={() => p.onSelect(asset._id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={name}
                >
                  <Ionicons name={on ? "musical-notes" : "musical-notes-outline"} size={15} color={on ? colors.text : colors.textSub} />
                  <Text style={[styles.name, on && styles.nameOn]} numberOfLines={1}>
                    {name}
                  </Text>
                </Pressable>
                {on && !failed && !p.progress ? (
                  <IconButton icon="download-outline" label={`${name} 받기`} onPress={p.onShareAudio} />
                ) : null}
                {canEdit && asset.canDelete ? (
                  <IconButton
                    icon="trash-outline"
                    label={`${name} 지우기`}
                    disabled={deleting != null || busy}
                    onPress={() => askRemove(asset._id, name)}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      )}
      {failed ? <Text style={styles.failed}>음원을 불러오지 못했어요. 연결을 확인한 뒤 다시 받아 주세요.</Text> : null}
      {list && !list.storageReady ? <Text style={styles.failed}>음원 저장소가 아직 준비되지 않았어요.</Text> : null}
      <View style={[styles.actions, busy && styles.off]}>
        {failed ? <ActionButton icon="refresh" text="다시 받기" disabled={busy} onPress={() => void p.onRetry()} /> : null}
        {canEdit ? (
          <ActionButton
            icon="cloud-upload-outline"
            text="새 음원 올리기"
            primary={!current}
            disabled={busy || full || list?.storageReady === false}
            onPress={p.onPickAudio}
          />
        ) : null}
        {canEdit && p.onVideoSound ? (
          <ActionButton icon="videocam-outline" text="영상 소리 쓰기" disabled={busy || full} onPress={p.onVideoSound} />
        ) : null}
        {canEdit && current ? <ActionButton icon="close" text="연결 해제" disabled={busy} onPress={() => p.onSelect(null)} /> : null}
      </View>
      {canEdit && full ? (
        <Text style={styles.hint}>대형 하나에 {CLOUD_AUDIO_FILES}개까지 올릴 수 있어요. 안 쓰는 음원을 지우면 더 올릴 수 있어요.</Text>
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
