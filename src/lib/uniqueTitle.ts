import { TITLE_MAX } from "@/model/formationModel";

/** 목록에 같은 이름이 있으면 뒤에 번호를 붙인다 */
export function uniqueTitle(base: string, list: { title: string }[]) {
  const taken = new Set(list.map((item) => item.title));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i += 1) {
    // 번호 자리를 남기고 줄인다 (이름이 이미 최대 길이면 번호가 잘려 끝나지 않는다)
    const no = ` ${i}`;
    const name = base.slice(0, TITLE_MAX - no.length) + no;
    if (!taken.has(name)) return name;
  }
}

export const copyTitle = (title: string, list: { title: string }[]) => uniqueTitle(`${title} 복사본`.slice(0, TITLE_MAX), list);
