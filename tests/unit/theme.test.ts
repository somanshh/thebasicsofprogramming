import { describe, expect, it } from "vitest";
import { THEME_HEAD_SCRIPT, parsePref, resolveTheme, themeForHour } from "~/lib/theme";

const at = (h: number, m = 0) => new Date(2026, 11, 8, h, m, 0);

describe("theme follows the clock (§0d.1)", () => {
  it.each([
    [0, 0, "dark"], [8, 59, "dark"], [9, 0, "light"], [12, 0, "light"], [18, 59, "light"], [19, 0, "dark"], [23, 59, "dark"],
  ] as const)("%i:%i → %s", (h, m, want) => {
    expect(themeForHour(at(h, m).getHours())).toBe(want);
    expect(resolveTheme("auto", at(h, m))).toBe(want);
  });
  it("explicit choices override the clock", () => {
    expect(resolveTheme("light", at(23))).toBe("light");
    expect(resolveTheme("dark", at(12))).toBe("dark");
  });
  it("unknown stored values fall back to auto", () => {
    expect(parsePref(null)).toBe("auto");
    expect(parsePref("system")).toBe("auto");
    expect(parsePref("dark")).toBe("dark");
  });
  it("the inline head script agrees with themeForHour for every hour", () => {
    for (let h = 0; h < 24; h++) {
      const ds: Record<string, string> = {};
      const doc = { documentElement: { classList: { add() {} }, dataset: ds } };
      const RealDate = Date;
      const fake = class extends RealDate { getHours() { return h; } } as DateConstructor;
      new Function("document", "localStorage", "Date", THEME_HEAD_SCRIPT)(doc, { getItem: () => null }, fake);
      expect(ds.theme, `hour ${h}`).toBe(themeForHour(h));
      expect(ds.themePref).toBe("auto");
    }
  });
});
