import { describe, expect, it } from "vitest";
import {
  AWARDS_COUNT_SQL,
  bidderQuery,
  parseJsonList,
  parseTenderFilters,
  peQuery,
  tenderByIdQuery,
  tenderListQuery,
  withOwnAward,
} from "../src/query";

describe("parseJsonList", () => {
  it("returns arrays for valid JSON lists and empty arrays otherwise", () => {
    expect(parseJsonList('[{"a":1}]')).toEqual([{ a: 1 }]);
    expect(parseJsonList("{}")).toEqual([]);
    expect(parseJsonList("not json")).toEqual([]);
    expect(parseJsonList(null)).toEqual([]);
  });
});

describe("parseTenderFilters", () => {
  it("defaults and clamps", () => {
    const f = parseTenderFilters(new URLSearchParams(""));
    expect(f).toEqual({ q: "", status: "Live", ministry: "", district: "", category: "", page: 1, size: 25 });
    const g = parseTenderFilters(new URLSearchParams("status=all&page=0&size=999&q=%20printer%20"));
    expect(g.status).toBe("all");
    expect(g.page).toBe(1);
    expect(g.size).toBe(100);
    expect(g.q).toBe("printer");
  });
});

describe("tenderListQuery", () => {
  it("walks the date index for a status-only list, so the newest page reads a page of rows", () => {
    // With only the status index the default list read every live tender (15.7k) and sorted them;
    // in date order it stops at the page. A free-text or ministry filter keeps the planner's choice.
    const live = tenderListQuery({ q: "", status: "Live", ministry: "", district: "", category: "", page: 1, size: 25 });
    expect(live.sql).toContain("FROM tenders INDEXED BY idx_tenders_published");
    const searched = tenderListQuery({ q: "road", status: "Live", ministry: "", district: "", category: "", page: 1, size: 25 });
    expect(searched.sql).not.toContain("INDEXED BY");
  });
  it("builds a parameterised query with filters and paging", () => {
    const { sql, params } = tenderListQuery({ q: "printer", status: "Live", ministry: "Ministry of Finance", district: "", category: "", page: 3, size: 25 });
    expect(sql).toContain("FROM tenders");
    expect(sql).toContain("status = ?");
    expect(sql).toContain("title LIKE ?");
    expect(sql).toContain("ministry = ?");
    expect(sql).toContain("ORDER BY published_at DESC");
    expect(sql).toContain("LIMIT ? OFFSET ?");
    expect(params).toEqual(["Live", "%printer%", "Ministry of Finance", 25, 50]);
  });
  it("omits the status clause for all", () => {
    const { sql, params } = tenderListQuery({ q: "", status: "all", ministry: "", district: "", category: "", page: 1, size: 10 });
    expect(sql).not.toContain("status = ?");
    expect(sql).not.toContain("category = ?");
    expect(params).toEqual([10, 0]);
  });
  it("filters by category when given", () => {
    const { sql, params } = tenderListQuery({ q: "", status: "Live", ministry: "", district: "", category: "medical", page: 1, size: 10 });
    expect(sql).toContain("category = ?");
    expect(params).toEqual(["Live", "medical", 10, 0]);
    expect(parseTenderFilters(new URLSearchParams("category=medical")).category).toBe("medical");
  });
});

describe("detail queries", () => {
  it("tender by id joins the contract", () => {
    const q = tenderByIdQuery("123");
    expect(q.sql).toContain("LEFT JOIN contracts");
    expect(q.params).toEqual(["123"]);
  });
  it("bidder and pe queries take one id", () => {
    expect(bidderQuery("b1").params).toEqual(["b1"]);
    expect(peQuery("p1").params).toEqual(["p1"]);
  });
});

describe("awards without a contracts table", () => {
  // bidefy.export.d1 does not load contracts (they cost D1 writes the free tier cannot spare), so
  // COUNT(*) FROM contracts was 0 and the home page said "Awards indexed 0".
  it("counts awards from the procuring-entity aggregates", () => {
    expect(AWARDS_COUNT_SQL).toContain("SUM(n_contracts)");
    expect(AWARDS_COUNT_SQL).toContain("FROM procuring_entities");
    expect(AWARDS_COUNT_SQL).not.toMatch(/FROM contracts/);
  });

  const awards = [
    { tender_id: "1272364", awardee: "CEMS Ltd", bidder_id: "91d4", value_crore: 1.416, signed_on: "2026-09-02" },
    { tender_id: "1178436", awardee: "J H Enterprise", bidder_id: "584b", value_crore: 0.194, signed_on: "2026-03-16" },
  ];

  it("names the winner from the entity's recent awards and drops the tender from 'similar'", () => {
    const tender = { tender_id: "1272364", status: "Contract Awarded", awardee: null, bidder_id: null, value_crore: null, signed_on: null };
    const out = withOwnAward(tender, awards);
    expect(out.tender).toMatchObject({ awardee: "CEMS Ltd", bidder_id: "91d4", value_crore: 1.416, signed_on: "2026-09-02" });
    expect(out.similar.map((a) => (a as { tender_id: string }).tender_id)).toEqual(["1178436"]);
  });

  it("leaves a tender alone when it has an awardee or no matching award", () => {
    const joined = { tender_id: "1272364", awardee: "From join", bidder_id: "x", value_crore: 2, signed_on: "2026-01-01" };
    expect(withOwnAward(joined, awards).tender).toEqual(joined);
    const live = { tender_id: "999", status: "Live", awardee: null };
    const out = withOwnAward(live, awards);
    expect(out.tender).toEqual(live);
    expect(out.similar).toHaveLength(2);
  });
});
