import type { ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

type Props = { onDismiss: () => void; style?: StyleProp<ViewStyle>; children: ReactNode };

/** 이 칸 어디든 누르기 시작하면 onDismiss 를 부른다. 누름은 그대로 아래 버튼으로 간다 (웹 useDismissOutside) */
export function DismissZone({ onDismiss, style, children }: Props) {
  return (
    <View
      style={style}
      onStartShouldSetResponderCapture={() => {
        onDismiss();
        return false;
      }}
    >
      {children}
    </View>
  );
}
