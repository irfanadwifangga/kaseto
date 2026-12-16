import { describe, expect, it } from "vitest";
import { formatPosition } from "./messages";

describe("formatPosition", () => {
  it("renders the start of the media as 0:00, not as an unknown duration", () => {
    expect(formatPosition(0)).toBe("0:00");
    expect(formatPosition(65_000)).toBe("1:05");
  });
});
