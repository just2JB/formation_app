import type { ComponentRef, ReactNode, Ref } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { usePageLayout } from "@/lib/hooks/usePageLayout";
import { colors, radius } from "@/lib/theme";
import { Jelly } from "./Jelly";

type Action = { text: string; onPress: () => void };
type Props = {
  title: string;
  /** 이 화면이 무엇을 하는 곳인지 보여 주는 그림. width: 놓을 수 있는 폭 */
  art: (width: number) => ReactNode;
  /** 첫째가 가장 자주 하는 일 */
  actions: Action[];
  busy: boolean;
  /** 첫째 버튼 */
  mainRef?: Ref<ComponentRef<typeof View>>;
};

const PAD = 24;
const GAP = 32;
const ART_MAX = 320;
const SIDE_MAX = 280;

/** 아직 아무것도 없는 탭의 첫 화면: 그림, 제목, 버튼 */
export function EmptyPage({ title, art, actions, busy, mainRef }: Props) {
  const { width, height, insets } = usePageLayout();
  /** 폰 가로: 버튼이 화면 밖으로 밀리지 않게 그림 옆에 */
  const low = height <= 500;
  const room = width - insets.left - insets.right - PAD * 2;
  const half = low ? (room - GAP) / 2 : room;
  return (
    <ScrollView
      contentContainerStyle={[
        styles.page,
        low && styles.pageLow,
        { paddingLeft: PAD + insets.left, paddingRight: PAD + insets.right, paddingBottom: PAD + insets.bottom },
      ]}
      alwaysBounceVertical={false}
    >
      {art(Math.min(ART_MAX, half))}
      <View style={[styles.side, { width: Math.min(SIDE_MAX, half) }]}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {actions.map(({ text, onPress }, i) => (
          <Jelly
            key={text}
            ref={i === 0 ? mainRef : undefined}
            feel="wide"
            style={[styles.button, i === 0 && styles.primary]}
            onPress={onPress}
            disabled={busy}
            dim={busy}
            accessibilityRole="button"
          >
            <Text style={[styles.text, i === 0 && { color: colors.bg }]}>{text}</Text>
          </Jelly>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: GAP, paddingTop: PAD },
  pageLow: { flexDirection: "row", paddingTop: 0 },
  side: { gap: 12 },
  title: { marginBottom: 12, color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: "700", textAlign: "center" },
  button: { height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  primary: { backgroundColor: colors.text },
  text: { color: colors.text, fontSize: 15, fontWeight: "600" },
});
