import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { notesSection, ReleaseNotes } from "./ReleaseNotes";

const BODY = [
  "## English",
  "### Added",
  "- Update log",
  "",
  "## Bahasa Indonesia",
  "- Catatan pembaruan",
  "",
  "---",
  "Download instructions",
].join("\n");

it("takes the section of the UI language and stops at the rule", () => {
  expect(notesSection(BODY, "en")).toBe("### Added\n- Update log");
  expect(notesSection(BODY, "id")).toBe("- Catatan pembaruan");
});

it("falls back to the whole body without a language heading", () => {
  expect(notesSection("- One\r\n---\r\nfooter", "id")).toBe("- One");
  expect(notesSection("---\nfooter", "en")).toBe("");
});

it("renders headings, bullets, paragraphs, bold and code as elements only", () => {
  const { container } = render(
    <ReleaseNotes
      notes={[
        "### Fixed",
        "- **Bold** item with `code`",
        "* second",
        "",
        "Plain <img src=x onerror=alert(1)> [link](https://example.com)",
        "continued line",
      ].join("\n")}
    />,
  );
  expect(screen.getByRole("heading", { name: "Fixed" })).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  expect(container.querySelector("strong")!.textContent).toBe("Bold");
  expect(container.querySelector("code")!.textContent).toBe("code");
  expect(container.querySelector("img, script")).toBeNull();
  expect(container.querySelector("a")!.getAttribute("href")).toBe("https://example.com");
  expect(container.querySelector("p")!.textContent).toBe(
    "Plain <img src=x onerror=alert(1)> link continued line",
  );
});

it("renders tables, nested bullets and https links, but no other links", () => {
  const { container } = render(
    <ReleaseNotes
      notes={[
        "| Platform | File |",
        "| --- | --- |",
        "| Windows | `setup.exe` |",
        "",
        "- Parent",
        "  - Child",
        "- [Docs](https://example.test/docs) and [bad](javascript:alert(1))",
      ].join("\n")}
    />,
  );
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  expect(container.querySelector("li ul li")?.textContent).toBe("Child");
  const links = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  expect(links).toEqual(["https://example.test/docs"]);
});
