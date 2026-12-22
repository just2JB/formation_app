import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AUTO_BACKUP_INTERVAL_MS,
  AUTO_BACKUP_KEEP,
  MANUAL_BACKUP_MAX,
  autoBackupDue,
  canSaveVersion,
  cleanBackupLabel,
  formatWhen,
  pushBackup,
  unusedAudio,
} from "./backups.js";

const auto = (id, createdAt = 0, audioUri = null) => ({ id, kind: "auto", label: "", createdAt, audioUri });
const manual = (id, audioUri = null) => ({ id, kind: "manual", label: id, createdAt: 0, audioUri });

describe("백업 규칙", () => {
  it("자동 백업은 10분에 한 번. 저장한 버전은 세지 않는다", () => {
    const now = 100 * 60 * 1000;
    assert.equal(autoBackupDue([], now), true);
    assert.equal(autoBackupDue([manual("m"), auto("a", now - AUTO_BACKUP_INTERVAL_MS + 1)], now), false);
    assert.equal(autoBackupDue([auto("a", now - AUTO_BACKUP_INTERVAL_MS)], now), true);
    assert.equal(autoBackupDue([auto("a", now + 5000)], now), true, "시계가 뒤로 간 기기");
  });

  it("자동은 최근 10개만 남기고 저장한 버전은 그대로 둔다", () => {
    let list = [manual("m0")];
    let gone = [];
    for (let i = 0; i < AUTO_BACKUP_KEEP + 2; i += 1) {
      const next = pushBackup(list, auto(`a${i}`, i));
      list = next.list;
      gone = [...gone, ...next.removed.map((b) => b.id)];
    }
    assert.deepEqual(gone, ["a0", "a1"]);
    assert.equal(list[0].id, "a11");
    assert.equal(list.at(-1).id, "m0");
    assert.equal(list.length, AUTO_BACKUP_KEEP + 1);
  });

  it("저장한 버전은 50개까지", () => {
    const many = Array.from({ length: MANUAL_BACKUP_MAX - 1 }, (_, i) => manual(`m${i}`));
    assert.equal(canSaveVersion([...many, auto("a")]), true);
    assert.equal(canSaveVersion([...many, manual("last")]), false);
    assert.equal(cleanBackupLabel(`  ${"가".repeat(50)}`).length, 40);
  });

  it("아무도 쓰지 않는 음원만 지운다", () => {
    const list = [auto("a", 0, "old.mp3"), manual("m", "keep.mp3")];
    assert.deepEqual(unusedAudio(["old.mp3", "keep.mp3", "now.mp3", "gone.mp3", "gone.mp3", null], list, "now.mp3"), ["gone.mp3"]);
  });

  it("때 표시", () => {
    const t = new Date(2026, 6, 5, 9, 4).getTime();
    assert.equal(formatWhen(t, t + 30 * 1000), "방금 · 7월 5일 09:04");
    assert.equal(formatWhen(t, t + 3 * 60 * 1000), "3분 전 · 7월 5일 09:04");
    assert.equal(formatWhen(t, t + 26 * 3600 * 1000), "1일 전 · 7월 5일 09:04");
    assert.equal(formatWhen(t, t + 7 * 24 * 3600 * 1000), "7월 5일 09:04");
  });
});
