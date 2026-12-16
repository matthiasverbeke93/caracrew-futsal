import { describe, expect, it } from "vitest";
import { rowsOrPrevious } from "./loadResult";

describe("rowsOrPrevious", () => {
  const previous = [{ id: "a" }];

  it("keeps the previous rows when the query failed", () => {
    expect(rowsOrPrevious({ data: null, error: { message: "Failed to fetch" } }, previous)).toBe(
      previous
    );
  });

  it("uses the new rows when the query succeeded", () => {
    const data = [{ id: "b" }];
    expect(rowsOrPrevious({ data, error: null }, previous)).toBe(data);
  });

  it("treats a successful empty result as empty, not as a failure", () => {
    expect(rowsOrPrevious({ data: [], error: null }, previous)).toEqual([]);
    expect(rowsOrPrevious({ data: null, error: null }, previous)).toEqual([]);
  });
});
