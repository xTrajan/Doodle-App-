import { describe, expect, test } from "bun:test";
import { retainInPlace } from "../src/frame-utils";

describe("retainInPlace", () => {
  test("keeps order and the original array", () => {
    const values = [1, 2, 3, 4, 5];
    const reference = values;
    retainInPlace(values, value => value % 2 === 1);
    expect(values).toBe(reference);
    expect(values).toEqual([1, 3, 5]);
  });
  test("handles empty and fully removed arrays", () => {
    const values: number[] = [];
    retainInPlace(values, () => false);
    expect(values).toEqual([]);
    values.push(1, 2);
    retainInPlace(values, () => false);
    expect(values).toEqual([]);
  });
});
