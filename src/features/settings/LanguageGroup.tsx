import { useState } from "react";
import { PopMenu } from "@/components/PopMenu";
import { SETTINGS, useSavedSetting } from "@/lib/storage/useSavedSetting";
import { lang, LANGS, t } from "@/model/i18n";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";

/** 화면의 말 고르기 */
export function LanguageGroup() {
  const [choice, setChoice] = useSavedSetting(SETTINGS.language);
  /** 누른 자리 */
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const names = [t("기기 언어"), ...LANGS.map((one) => one.name)];
  return (
    <>
      <SettingsGroup>
        <SettingsRow
          label={t("언어")}
          // 한국어를 못 읽는 사람도 찾을 수 있게
          sub={lang() === "ko" ? "Language" : undefined}
          value={names[choice]}
          to="menu"
          onPress={(e) => setMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
        />
      </SettingsGroup>
      {menu ? (
        <PopMenu
          {...menu}
          jelly
          label={t("언어")}
          items={names.map((label, i) => ({ key: label, label, checked: i === choice, onPress: () => setChoice(i) }))}
          onClose={() => setMenu(null)}
        />
      ) : null}
    </>
  );
}
