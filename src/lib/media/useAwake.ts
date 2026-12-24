import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect, useId } from "react";

/** 켜져 있는 동안 화면이 저절로 꺼지지 않게 한다. 화면이 꺼지면 재생도 멈춘다 */
export function useAwake(on: boolean) {
  const tag = useId();
  useEffect(() => {
    if (!on) return undefined;
    // 못 켜는 기기 · 브라우저에서도 재생은 된다
    const asked = activateKeepAwakeAsync(tag).catch(() => {});
    return () => {
      void asked.then(() => deactivateKeepAwake(tag)).catch(() => {});
    };
  }, [on, tag]);
}
