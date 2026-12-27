import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useAuth } from "@/lib/account/AuthContext";
import { peekCloudSummary } from "@/lib/cloud/cloudList";
import { useLeave } from "@/lib/hooks/useLeave";
import { peekSummary } from "@/lib/storage/choreoShelf";
import { colors } from "@/lib/theme";
import { buildPreview, type ChoreoSummary } from "@/model/choreoShelf";
import { isCloudId } from "@/model/cloudDraft";
import { t } from "@/model/i18n";
import { Editor } from "./Editor";
import { BarTitle } from "./EditorHeader";
import { useCloudOpening, useDeviceOpening, type Opening } from "./hooks/useOpening";
import { OpeningCover } from "./opening/OpeningCover";
import { ProblemView } from "./opening/ProblemView";
import { useDrawn } from "./opening/useDrawn";
import { useShown } from "./opening/useShown";
import type { EditorMode } from "./types";

type Target = { id: string; mode: EditorMode };

/** 대형을 열어 편집기에 넘긴다 */
export function EditorScreen() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const target: Target = { id, mode: mode === "play" ? "play" : "edit" };
  // key: 다른 대형이면 처음부터 다시 연다
  return isCloudId(id) ? <CloudEditor key={id} {...target} /> : <DeviceEditor key={id} {...target} />;
}

function DeviceEditor(target: Target) {
  const { opening, retry } = useDeviceOpening(target.id);
  const [summary] = useState(() => peekSummary(target.id));
  return <Gate {...target} opening={opening} summary={summary} onRetry={retry} />;
}

function CloudEditor(target: Target) {
  const { user } = useAuth();
  const { opening, retry, lose } = useCloudOpening(target.id);
  const [summary] = useState(() => (user ? peekCloudSummary(user._id, target.id) : null));
  return <Gate {...target} opening={opening} summary={summary} onRetry={retry} onLost={lose} />;
}

type GateProps = Target & {
  opening: Opening;
  summary: ChoreoSummary | null;
  onRetry: () => void;
  onLost?: (problem: string) => void;
};

function Gate({ id, mode, opening, summary, onRetry, onLost }: GateProps) {
  const router = useRouter();
  const leave = useLeave();
  const opened = opening.phase === "ready" ? opening.opened : null;
  // 편집기는 그릴 것이 많다: 덮는 화면이 먼저 나와서 움직이기 시작하고, 편집기는 그 아래에서 이어서 그린다
  const shown = useShown();
  const drawn = useDrawn(shown && opened != null);
  // 목록에 보이던 것이 있으면 여는 사이에 그림이 바뀌지 않게 끝까지 그것을 쓴다
  const [listed] = useState(opened ? null : summary?.preview);
  const preview = useMemo(() => listed ?? (opened && buildPreview(opened.doc)), [listed, opened]);
  if (opening.phase === "signin") {
    return <ProblemView text={t("로그인이 필요한 대형이에요")} button={t("로그인")} onPress={() => router.push("/login")} />;
  }
  if (opening.phase === "error") {
    const { problem, again } = opening;
    return <ProblemView text={problem} button={again ? t("다시 불러오기") : t("목록으로")} onPress={again ? onRetry : leave} />;
  }
  return (
    <View style={styles.screen}>
      {drawn && opened ? (
        <Editor id={id} initialMode={mode} opened={opened} onLost={onLost} />
      ) : (
        <OpeningBar title={opened?.doc.title ?? summary?.title ?? ""} />
      )}
      <OpeningCover preview={preview} mode={mode} waiting={!opened} shown={shown} drawn={drawn} />
    </View>
  );
}

/** 여는 동안의 위 막대. 편집기가 뜨면 EditorBar 가 이어받는다 */
function OpeningBar({ title }: { title: string }) {
  const options = useMemo(() => ({ gestureEnabled: false, headerTitle: () => <BarTitle title={title} /> }), [title]);
  return <Stack.Screen options={options} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
});
