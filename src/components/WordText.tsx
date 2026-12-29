import { Platform, Text, type TextProps } from "react-native";

/** 한글 글자 사이마다, 그리고 숫자와 이어지는 한글 사이(3개)에 넣는 보이지 않는 이음표. 여기서는 줄이 바뀌지 않는다 (유니코드 WORD JOINER) */
const JOINER = "\u2060";
const keepWords = (text: string) => text.replace(/([가-힣\d])(?=[가-힣])/g, `$1${JOINER}`);

/** 한국어의 줄을 띄어 쓴 곳에서만 바꾸는 글. 그냥 두면 안드로이드와 iOS 는 낱말 가운데에서도 바꾼다 */
export function WordText({ children, ...rest }: Omit<TextProps, "children"> & { children: string }) {
  return (
    <Text {...rest} accessibilityLabel={children} lineBreakStrategyIOS="hangul-word">
      {Platform.OS === "android" ? keepWords(children) : children}
    </Text>
  );
}
