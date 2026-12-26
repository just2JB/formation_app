import "./i18n";
import { loadAccount } from "./account/AuthContext";
import { cloudLinks } from "./cloud/cloudCopy";
import { loadCloudList } from "./cloud/cloudList";
import { loadShelf } from "./storage/choreoShelf";
import { stageVideos } from "./storage/localVideo";
import { loadPlayerFolders } from "./storage/playerFolders";
import { loadPlayer } from "./storage/playerShelf";
import { loadSettings } from "./storage/useSavedSetting";

/** 예전 저장 방식을 옮기는 때처럼 오래 걸리면, 다 읽기 전이라도 화면부터 보인다 */
const LIMIT_MS = 1500;

let booted = false;
/** 켤 때 읽을 것을 다 읽었는지 */
export const isBooted = () => booted;

/**
 * 켤 때 기기에서 읽을 것을 한꺼번에 읽는다. 화면을 그린 뒤에 하나씩 도착하면 그때마다 화면이 바뀐다.
 * 이 파일을 부르자마자 시작한다 (index.ts). 못 읽은 것은 그 화면이 다시 읽고 알린다.
 */
export const booting: Promise<void> = Promise.race([
  Promise.allSettled([
    loadSettings(),
    loadShelf(),
    loadAccount().then((user) => user && loadCloudList(user._id)),
    cloudLinks.load(),
    stageVideos.load(),
    loadPlayer(),
    loadPlayerFolders(),
  ]),
  new Promise((resolve) => setTimeout(resolve, LIMIT_MS)),
]).then(() => {
  booted = true;
});
