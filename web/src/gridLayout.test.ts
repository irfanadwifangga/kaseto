import { expect, it } from "vitest";
import { gridLayout } from "./gridLayout";

it("fills a wide area with two rows of five", () => {
  expect(gridLayout(1886, 720, 10)).toEqual({ columns: 5, coverHeight: 187, compact: false });
});

it("never makes the cards taller than the area", () => {
  const { columns, coverHeight, compact } = gridLayout(1280, 640, 10)!;
  const rows = Math.ceil(10 / columns);
  const body = compact ? 108 : 158;
  expect(rows * (coverHeight + body) + (rows - 1) * 10 + 20).toBeLessThanOrEqual(640);
});

it("switches to compact cards on a short window", () => {
  expect(gridLayout(1231, 418, 10)).toEqual({ columns: 5, coverHeight: 86, compact: true });
});

it("falls back to the scrolling grid when a page cannot fit", () => {
  expect(gridLayout(900, 300, 50)).toBeNull();
  expect(gridLayout(0, 0, 10)).toBeNull();
});
