import { TITLE_MAX } from "@/model/formationModel";
import { uniqueName } from "@/model/uniqueName";

/** 목록에 같은 이름이 있으면 뒤에 번호를 붙인다 */
export const uniqueTitle = (base: string, list: { title: string }[]): string =>
  uniqueName(
    base,
    list.map((item) => item.title),
    TITLE_MAX,
  );

export const copyTitle = (title: string, list: { title: string }[]) => uniqueTitle(`${title} 복사본`.slice(0, TITLE_MAX), list);
