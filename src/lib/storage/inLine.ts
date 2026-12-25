/** 열쇠마다 하나씩 있는 줄 */
export type Lines = Map<string, Promise<unknown>>;

/** 같은 열쇠의 일은 앞의 것이 끝난 뒤에 한다 (앞의 것이 실패해도 이어서 한다) */
export function inLine<T>(lines: Lines, key: string, job: () => Promise<T>): Promise<T> {
  const run = (lines.get(key) ?? Promise.resolve()).then(job);
  const tail = run
    .catch(() => {})
    .then(() => {
      if (lines.get(key) === tail) lines.delete(key);
    });
  lines.set(key, tail);
  return run;
}

/** 거듭 적는 일을 겹치지 않게: 적는 사이 또 부르면, 끝난 뒤 마지막 모습으로 한 번만 더 한다 */
export function latestOnly(job: () => Promise<void>): () => Promise<void> {
  let running: Promise<void> | null = null;
  let again = false;
  return () => {
    again = true;
    running ??= (async () => {
      try {
        while (again) {
          again = false;
          await job();
        }
      } finally {
        running = null;
      }
    })();
    return running;
  };
}
