import { askPhotoAccess, askSaveAccess, ASKS_PHOTOS, ASKS_SAVE, openDeviceSettings, type Access } from "@/lib/media/permissions";
import { k, t, type Words } from "@/model/i18n";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";
import { useAccess } from "./useAccess";

const PHOTOS: Record<Access, Words> = { granted: k("모든 항목"), limited: k("선택한 항목"), denied: k("허용 안 함"), ask: k("묻지 않음") };
const SAVE: Record<Access, Words> = { granted: k("허용"), limited: k("허용"), denied: k("허용 안 함"), ask: k("묻지 않음") };

/** 앱이 쓰는 권한과 쓰는 까닭. 아직 묻지 않은 것은 누르면 묻고, 나머지는 기기 설정에서 바꾼다 */
export function AccessGroup() {
  const { access, read } = useAccess();
  const change = async (now: Access | null, ask: () => Promise<Access>) => {
    if (now !== "ask") return openDeviceSettings();
    await ask().catch(() => {});
    return read();
  };
  if (!ASKS_PHOTOS && !ASKS_SAVE) {
    return (
      <SettingsGroup title={t("접근 권한")}>
        <SettingsRow label={t("필요한 권한 없음")} sub={t("영상과 음원은 직접 고른 파일만 읽어요")} />
      </SettingsGroup>
    );
  }
  return (
    <SettingsGroup title={t("접근 권한")} note={t("모두 선택 권한이라 허용하지 않아도 앱을 쓸 수 있어요. 영상과 음원은 직접 고른 파일만 읽어요.")}>
      {ASKS_PHOTOS ? (
        <SettingsRow
          label={t("사진 보관함")}
          sub={t("영상 고르기")}
          value={access.photos ? t(PHOTOS[access.photos]) : undefined}
          to="screen"
          onPress={() => void change(access.photos, askPhotoAccess)}
        />
      ) : null}
      {ASKS_SAVE ? (
        <SettingsRow
          label={t("사진에 저장")}
          sub={t("대형 정리표 이미지 저장")}
          value={access.save ? t(SAVE[access.save]) : undefined}
          to="screen"
          onPress={() => void change(access.save, askSaveAccess)}
        />
      ) : null}
    </SettingsGroup>
  );
}
