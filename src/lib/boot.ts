import { loadAccount } from "./AuthContext";
import { loadShelf } from "./choreoShelf";
import { cloudLinks } from "./cloudCopy";
import { loadCloudList } from "./cloudList";
import { stageVideos } from "./localVideo";
import { loadPlayer } from "./playerShelf";
import { loadSettings } from "./useSavedSetting";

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
  ]),
  new Promise((resolve) => setTimeout(resolve, LIMIT_MS)),
]).then(() => {
  booted = true;
});
