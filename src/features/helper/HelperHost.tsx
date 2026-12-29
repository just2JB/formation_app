import { usePathname, useRouter } from "expo-router";
import { useEffect } from "react";
import { useWindowDimensions } from "react-native";
import { useEvent } from "@/lib/hooks/useEvent";
import { useLang } from "@/lib/i18n";
import type { Place } from "@/model/helperTopics";
import { AskPanel } from "./AskPanel";
import { ClipCard } from "./ClipCard";
import { setPlace, setScreen, useHelper } from "./helper";
import { HelperLayer } from "./HelperLayer";
import { ROOT } from "./spots";

const ROUTES = { home: "/", player: "/player", settings: "/settings", editor: "/" } as const;

/** 앱 화면 맨 위의 젤리. 앱에 하나만 둔다 */
export function HelperHost() {
  useLang(); // 말을 바꾸면 다시 그리기
  const router = useRouter();
  const pathname = usePathname();
  const { width, height } = useWindowDimensions();
  const asking = useHelper((now) => now.asking);
  const clip = useHelper((now) => now.clip);
  const go = useEvent((to: Place) => router.dismissTo(ROUTES[to]));
  useEffect(() => setPlace(pathname, go), [pathname, go]);
  useEffect(() => setScreen(width, height), [width, height]);
  return (
    <>
      {asking ? <AskPanel /> : null}
      <HelperLayer id={ROOT} />
      {clip ? <ClipCard {...clip} /> : null}
    </>
  );
}
