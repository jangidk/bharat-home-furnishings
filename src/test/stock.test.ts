import { describe, expect, it } from "vitest";
import { stockStatus } from "@/lib/stock";
describe("stock status", () => {
  it("0 is out of stock", () => expect(stockStatus(0, 3)).toBe("out"));
  it("at or below the low level is low stock", () => expect(stockStatus(3, 3)).toBe("low"));
  it("above the low level is in stock", () => expect(stockStatus(4, 3)).toBe("in"));
});
