import type { ComponentRef, ReactNode, Ref } from "react";
import { Animated, Pressable, StyleSheet, type View, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { useSquish, type Feel } from "@/lib/hooks/useSquish";

const Touch = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style" | "children" | "disabled"> & {
  ref?: Ref<ComponentRef<typeof View>>;
  feel: Feel;
  disabled?: boolean;
  /** 잠긴 동안 흐리게 */
  dim?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** 누르면 떡처럼 눌렸다가 되튀는 버튼. 메뉴 · 설정 · 로그인처럼 화면을 옮겨 다니는 곳에 쓴다 */
export function Jelly({ feel, disabled = false, dim = false, style, children, onPressIn, onPressOut, ...rest }: Props) {
  const { style: squish, press, release } = useSquish(feel, disabled);
  return (
    <Touch
      {...rest}
      disabled={disabled}
      style={[style, squish, dim && styles.dim]}
      onPressIn={(e: GestureResponderEvent) => {
        press();
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        release();
        onPressOut?.(e);
      }}
    >
      {children}
    </Touch>
  );
}

const styles = StyleSheet.create({ dim: { opacity: 0.6 } });
