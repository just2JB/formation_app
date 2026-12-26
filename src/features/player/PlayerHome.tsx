import { t } from "@/model/i18n";
import { EmptyPlayer } from "./EmptyPlayer";
import { MediaShelf } from "./MediaShelf";
import { useShelf, type Shelf } from "./useShelf";

const NOTHING: Shelf = { folders: [], loose: [] };

/** 플레이어 탭: 폴더와, 폴더에 넣지 않은 영상 · 음원. 파일은 최근에 연 것부터 */
export function PlayerHome() {
  const shelf = useShelf();
  const { folders, loose } = shelf ?? NOTHING;
  return (
    <MediaShelf
      title={t("플레이어")}
      folder={null}
      folders={folders}
      items={loose}
      empty={shelf && ((busy, onPick) => <EmptyPlayer busy={busy} onPick={onPick} />)}
    />
  );
}
