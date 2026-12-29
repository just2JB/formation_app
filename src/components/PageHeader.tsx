import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentRef, ReactNode, Ref } from "react";
import { ActivityIndicator, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { usePageLayout } from "@/lib/hooks/usePageLayout";
import { colors, PAGE, radius } from "@/lib/theme";
import { Jelly } from "./Jelly";

type Props = {
  /** 제목 자리. 글이면 제목 모양으로 */
  title: ReactNode;
  /** 제목 앞의 버튼: 뒤로 · 닫기 */
  lead?: ButtonProps;
  /** 오래 걸리는 일을 하는 동안 보일 말 */
  doing?: string | null;
  /** 오른쪽 버튼들 (HeaderIcon · HeaderButton) */
  children?: ReactNode;
  /** 내용의 가장 넓은 폭 */
  max?: number;
};

/** 탭 화면의 맨 위 줄 */
export function PageHeader({ title, lead, doing, children, max = PAGE.max }: Props) {
  const { insets } = usePageLayout();
  return (
    <View
      style={[
        styles.wrap,
        { maxWidth: max, paddingTop: insets.top, paddingLeft: PAGE.pad + insets.left, paddingRight: PAGE.pad + insets.right },
      ]}
    >
      <View style={styles.bar}>
        {lead ? (
          <View style={styles.lead}>
            <HeaderIcon size={24} {...lead} />
          </View>
        ) : null}
        <View style={styles.title}>
          {typeof title === "string" ? (
            <Text style={headerTitle} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          ) : (
            title
          )}
        </View>
        {children}
      </View>
      {doing ? (
        <View style={styles.doing} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.textSub} />
          <Text style={styles.doingText} numberOfLines={1}>
            {doing}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

type ButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: (e: GestureResponderEvent) => void;
  disabled?: boolean;
};

export function HeaderIcon({ icon, label, onPress, disabled = false, size = 20, ref }: ButtonProps & { size?: number; ref?: Ref<ComponentRef<typeof View>> }) {
  return (
    <Jelly
      ref={ref}
      feel="icon"
      style={styles.icon}
      onPress={onPress}
      disabled={disabled}
      dim={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={size} color={colors.text} />
    </Jelly>
  );
}

/** 이 화면에서 가장 자주 하는 일 */
export function HeaderButton({ icon, label, text, onPress, busy = false, ref }: ButtonProps & { text: string; busy?: boolean; ref?: Ref<ComponentRef<typeof View>> }) {
  return (
    <Jelly
      ref={ref}
      feel="chip"
      style={styles.button}
      onPress={onPress}
      disabled={busy}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.bg} />
      ) : (
        <>
          <Ionicons name={icon} size={17} color={colors.bg} />
          <Text style={styles.buttonText}>{text}</Text>
        </>
      )}
    </Jelly>
  );
}

/** 탭 화면 제목의 글자 모양 */
export const headerTitle = { color: colors.text, fontSize: 22, lineHeight: 30, fontWeight: "700" } as const;

const styles = StyleSheet.create({
  wrap: { width: "100%", alignSelf: "center" },
  bar: { flexDirection: "row", alignItems: "center", height: 60, gap: 4 },
  // 그림의 왼쪽 끝이 아래 카드들과 맞게
  lead: { marginLeft: -10 },
  title: { flex: 1, minWidth: 0 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minWidth: 84,
    height: 36,
    marginLeft: 4,
    paddingLeft: 12,
    paddingRight: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  buttonText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
  doing: { flexDirection: "row", alignItems: "center", gap: 8, height: 32, marginBottom: 4 },
  doingText: { flexShrink: 1, color: colors.textSub, fontSize: 13 },
});
