import { StyleSheet, View } from "react-native";
import { EmptyPage } from "@/components/EmptyPage";
import { PREVIEW_ASPECT, StagePreview } from "@/components/StagePreview";
import type { Preview } from "@/model/choreoShelf";
import { radius } from "@/lib/theme";
import { DANCER_COLORS } from "@/model/formationModel";

/** 두 줄에서 V 로: 이 앱이 무엇을 만드는지 보여 주는 그림 */
const SAMPLE: Preview = {
  w: 10,
  h: 7.5,
  dots: [
    [1.6, 1.6, 1.2, 3.4, 0],
    [3.8, 3.4, 3.1, 4.9, 2],
    [5, 1.2, 5, 6.4, 9],
    [6.2, 3.4, 6.9, 4.9, 4],
    [8.4, 1.6, 8.8, 3.4, 6],
  ].map(([x, y, toX, toY, color]) => ({ x, y, c: DANCER_COLORS[color], to: { x: toX, y: toY } })),
};

type Props = { busy: boolean; onCreate: () => void; onImport: () => void };

/** 아직 만든 대형이 없는 첫 화면 */
export function EmptyHome({ busy, onCreate, onImport }: Props) {
  return (
    <EmptyPage
      title="첫 대형을 만들어 보세요"
      busy={busy}
      actions={[
        { text: "새 대형", onPress: onCreate },
        { text: "파일에서 가져오기", onPress: onImport },
      ]}
    >
      <View style={styles.stage}>
        <StagePreview preview={SAMPLE} />
      </View>
    </EmptyPage>
  );
}

const styles = StyleSheet.create({
  stage: { width: "100%", maxWidth: 320, aspectRatio: PREVIEW_ASPECT, borderRadius: radius.lg, overflow: "hidden" },
});
