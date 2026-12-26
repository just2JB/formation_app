import { Directory, File, Paths } from "expo-file-system";
import { t } from "@/model/i18n";

export type TextStore = {
  write: (id: string, text: string) => Promise<void>;
  /** 없으면 null */
  read: (id: string) => Promise<string | null>;
  drop: (id: string) => Promise<void>;
  /** 들어 있는 것들의 id */
  ids: () => Promise<string[]>;
  /** 이 저장소의 것을 모두 지운다 */
  clear: () => Promise<void>;
};

/** 파일 이름으로 써도 되는 id 인지. 주소로 들어온 id 로 다른 폴더의 파일을 열지 못하게 한다 */
const isFileId = (id: string) => /^[\w-]+$/.test(id);

/**
 * 큰 글(JSON)을 하나씩 파일로. 기기 저장소(AsyncStorage)는 안드로이드에서 통째로 6MB 까지라
 * 대형 · 백업 · 클라우드 사본처럼 여러 벌이 쌓이는 것은 여기에 둔다.
 * folder: 앱 폴더 아래 폴더 이름들 · webKey: 웹 빌드(textStore.web.ts)에서 쓸 키 앞부분
 */
export function createTextStore({ folder }: { folder: string[]; webKey: string }): TextStore {
  const dir = () => new Directory(Paths.document, ...folder);
  const fileOf = (id: string) => new File(dir(), `${id}.json`);
  const nextOf = (id: string) => new File(dir(), `${id}.next`);
  return {
    async write(id, text) {
      if (!isFileId(id)) throw new Error(t("저장할 수 없는 이름이에요."));
      // 쓰다가 앱이 꺼져도 앞의 것이나 새것 가운데 하나는 온전히 남게: 옆에 다 쓴 뒤 바꿔 끼운다
      const next = nextOf(id);
      next.parentDirectory.create({ intermediates: true, idempotent: true });
      next.create({ overwrite: true });
      await next.write(text);
      await next.move(fileOf(id), { overwrite: true });
    },
    async read(id) {
      if (!isFileId(id)) return null;
      const file = fileOf(id);
      if (file.exists) return file.text();
      // 바꿔 끼우는 사이(앞의 것은 지웠고 새것은 아직)에 꺼졌으면, 다 쓴 새것이 옆에 있다
      const next = nextOf(id);
      return next.exists ? next.text() : null;
    },
    async drop(id) {
      if (!isFileId(id)) return;
      for (const file of [fileOf(id), nextOf(id)]) if (file.exists) file.delete();
    },
    async ids() {
      if (!dir().exists) return [];
      const names = dir()
        .list()
        .map((entry) => /^([\w-]+)\.(?:json|next)$/.exec(entry.name)?.[1]);
      return [...new Set(names.filter((name) => name != null))];
    },
    async clear() {
      if (dir().exists) dir().delete();
    },
  };
}
