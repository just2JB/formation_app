/** 같은 이름이 있으면 뒤에 번호를 붙인다. max: 이름의 최대 글자 수 */
export function uniqueName(base, names, max) {
  const taken = new Set(names);
  if (!taken.has(base)) return base;
  for (let i = 2; ; i += 1) {
    // 번호 자리를 남기고 줄인다 (이름이 이미 최대 길이면 번호가 잘려 끝나지 않는다)
    const no = ` ${i}`;
    const name = base.slice(0, max - no.length) + no;
    if (!taken.has(name)) return name;
  }
}
