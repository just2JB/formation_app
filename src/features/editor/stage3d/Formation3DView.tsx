import { Component, Suspense, lazy, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { Formation3DProps } from "./types";

// three.js 는 커서 3D 보기를 켤 때만 읽는다
const Formation3D = lazy(() => import("./Formation3D"));

/** 3D 를 그리다 오류가 나도 편집기 전체가 멈추지 않게, 3D 자리만 안내로 바꾼다 */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn(t("3D 보기 오류"), error);
  }
  render() {
    if (!this.state.failed) return <Suspense fallback={<View style={styles.box} />}>{this.props.children}</Suspense>;
    return (
      <View style={[styles.box, styles.center]} accessibilityRole="alert">
        <Text style={styles.text}>{t("3D 보기를 불러오지 못했어요. 3D 를 껐다가 다시 켜 주세요.")}</Text>
      </View>
    );
  }
}

export function Formation3DView(props: Formation3DProps) {
  return (
    <Boundary>
      <Formation3D {...props} />
    </Boundary>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: "center", justifyContent: "center", padding: 16 },
  text: { color: colors.textMuted, fontSize: 14, textAlign: "center" },
});
