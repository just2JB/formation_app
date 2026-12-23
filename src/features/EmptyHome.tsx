import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PREVIEW_ASPECT, StagePreview } from "@/components/StagePreview";
import type { Preview } from "@/lib/localChoreo";
import { colors, radius } from "@/lib/theme";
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
  const insets = useSafeAreaInsets();
  /** 폰 가로: 버튼이 화면 밖으로 밀리지 않게 그림 옆에 */
  const low = useWindowDimensions().height <= 500;
  return (
    <ScrollView
      contentContainerStyle={[styles.page, low && styles.pageLow, { paddingBottom: 24 + insets.bottom }]}
      alwaysBounceVertical={false}
    >
      <View style={[styles.stage, low && styles.stageLow]}>
        <StagePreview preview={SAMPLE} />
      </View>
      <View style={styles.side}>
        <Text style={styles.title} accessibilityRole="header">
          첫 대형을 만들어 보세요
        </Text>
        <Pressable
          style={({ pressed }) => [styles.button, styles.primary, (pressed || busy) && styles.dim]}
          onPress={onCreate}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={[styles.text, { color: colors.bg }]}>새 대형</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.button, (pressed || busy) && styles.dim]}
          onPress={onImport}
          disabled={busy}
          accessibilityRole="button"
        >
          <Text style={styles.text}>파일에서 가져오기</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 28, padding: 24 },
  pageLow: { flexDirection: "row", gap: 40, paddingTop: 0 },
  stage: { width: "100%", maxWidth: 320, aspectRatio: PREVIEW_ASPECT, borderRadius: radius.lg, overflow: "hidden" },
  stageLow: { width: 300 },
  side: { width: "100%", maxWidth: 280, gap: 12 },
  title: { marginBottom: 12, color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: "700", textAlign: "center" },
  button: { height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  primary: { backgroundColor: colors.text },
  text: { color: colors.text, fontSize: 15, fontWeight: "600" },
  dim: { opacity: 0.6 },
});
