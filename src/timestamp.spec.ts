import { describe, expect, it } from "vitest";
import { formatTimestamp } from "./timestamp.ts";

describe("formatTimestamp", () => {
  it("formats a Date as sortable YYYY-MM-DDTHH-mm-ss in UTC", () => {
    const d = new Date("2026-05-09T07:08:09.123Z");
    expect(formatTimestamp(d)).toBe("2026-05-09T07-08-09");
  });

  it("zero-pads month, day, hour, minute, second", () => {
    const d = new Date("2026-01-02T03:04:05.000Z");
    expect(formatTimestamp(d)).toBe("2026-01-02T03-04-05");
  });

  it("produces strings that sort lexically in chronological order", () => {
    const earlier = formatTimestamp(new Date("2026-05-09T07:08:09Z"));
    const later = formatTimestamp(new Date("2026-05-09T07:08:10Z"));
    expect([later, earlier].sort()).toEqual([earlier, later]);
  });
});
