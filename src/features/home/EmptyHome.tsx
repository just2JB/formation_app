import { useCallback, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";
import { EmptyPage } from "@/components/EmptyPage";
import { useSpot } from "@/features/helper/spots";
import { radius } from "@/lib/theme";
import type { Preview } from "@/model/choreoShelf";
import { DANCER_COLORS } from "@/model/formationModel";
import { t } from "@/model/i18n";
import { PREVIEW_ASPECT, StagePreview } from "./StagePreview";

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
  // 아직 연 대형이 없으면 이것이 대형을 여는 길이기도 하다
  const docRef = useSpot("doc");
  const newRef = useSpot("new-doc");
  const mainRef = useCallback(
    (node: ComponentRef<typeof View> | null) => {
      docRef(node);
      newRef(node);
    },
    [docRef, newRef],
  );
  return (
    <EmptyPage
      mainRef={mainRef}
      title={t("아직 만든 대형이 없어요")}
      busy={busy}
      actions={[
        { text: t("새 대형"), onPress: onCreate },
        { text: t("파일에서 가져오기"), onPress: onImport },
      ]}
      art={(width) => (
        <View style={[styles.stage, { width }]}>
          <StagePreview preview={SAMPLE} />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  stage: { aspectRatio: PREVIEW_ASPECT, borderRadius: radius.lg, overflow: "hidden" },
});
