import { useNavigation } from "expo-router";
import { useEffect } from "react";
import { useEvent } from "./useEvent";

/** 이 화면 위로 다른 화면이 올라올 때 (닫힐 때는 부르지 않는다) */
export function useCovered(fn: () => void) {
  const navigation = useNavigation();
  const onBlur = useEvent(fn);
  useEffect(() => navigation.addListener("blur", onBlur), [navigation, onBlur]);
}
