import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors } from "@/lib/theme";

type BarTitleProps = {
  title: string;
  /** 제목 칸이 쓸 수 있는 폭 */
  maxWidth?: number;
  /** 제목을 누르면 (이름 바꾸기) */
  onPress?: () => void;
  onTouch?: () => boolean;
  /** 제목 옆에 붙는 것 */
  children?: ReactNode;
};

/** 위 막대의 대형 제목. 여는 동안과 편집하는 동안 같은 자리에 있다 */
export function BarTitle({ title, maxWidth = 360, onPress, onTouch, children }: BarTitleProps) {
  const spotRef = useSpot(onPress ? "title" : null);
  return (
    <View style={[styles.wrap, { maxWidth }]} onStartShouldSetResponderCapture={onTouch}>
      <Pressable ref={spotRef} onPress={onPress} disabled={!onPress} style={styles.name}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </Pressable>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { flexShrink: 1 },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
});
