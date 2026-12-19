import { describe, it, expect, afterEach } from "vitest";
import { fmtDate, setDateFormat } from "@/lib/format";
import { startOfWeek, setWeekStart } from "@/lib/dates";

describe("display preferences", () => {
  afterEach(() => { setDateFormat("DD MMM YYYY"); setWeekStart(true); });
  it("formats dates per the chosen preference", () => {
    expect(fmtDate("2026-03-07", "long")).toBe("07 MAR 2026");
    setDateFormat("MM/DD/YYYY");
    expect(fmtDate("2026-03-07", "long")).toBe("03/07/2026");
    expect(fmtDate("2026-03-07")).toBe("03/07");
    setDateFormat("YYYY-MM-DD");
    expect(fmtDate("2026-03-07", "long")).toBe("2026-03-07");
    expect(fmtDate(null)).toBe("—");
  });
  it("honours the week-start preference", () => {
    // 2026-03-04 is a Wednesday.
    expect(startOfWeek("2026-03-04")).toBe("2026-03-02");
    expect(startOfWeek("2026-03-08")).toBe("2026-03-02"); // Sunday belongs to the Monday week
    setWeekStart(false);
    expect(startOfWeek("2026-03-04")).toBe("2026-03-01");
    expect(startOfWeek("2026-03-08")).toBe("2026-03-08");
  });
});
