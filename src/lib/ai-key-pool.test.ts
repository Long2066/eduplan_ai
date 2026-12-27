import { beforeEach, describe, expect, it } from "vitest";
import {
  countApiKeys,
  isApiKeyCoolingDown,
  markApiKeyRateLimited,
  parseApiKeyPool,
  pickPoolApiKey,
  resetApiKeyPoolStateForTests,
} from "@shared/ai-key-pool";
import {
  catalogOcrCacheDocId,
  inferCatalogOcrSourceKind,
} from "@/lib/vietnamese-source-inventory-store";

describe("Multi-API-Key Pool & Shared Catalog OCR Cache Keys", () => {
  beforeEach(() => {
    resetApiKeyPoolStateForTests();
  });

  it("parses single or multiple keys separated by commas, semicolons, or newlines without duplicates", () => {
    expect(parseApiKeyPool("sk-only")).toEqual(["sk-only"]);
    expect(parseApiKeyPool("sk-1, sk-2\nsk-3; sk-2\r\n  ")).toEqual(["sk-1", "sk-2", "sk-3"]);
    expect(countApiKeys("sk-1, sk-2, sk-3")).toBe(3);
    expect(countApiKeys("")).toBe(0);
  });

  it("rotates healthy keys round-robin and routes around 429 rate-limited keys automatically", () => {
    const raw = "sk-a, sk-b, sk-c";
    expect(pickPoolApiKey("gateway", raw)).toBe("sk-a");
    expect(pickPoolApiKey("gateway", raw)).toBe("sk-b");
    expect(pickPoolApiKey("gateway", raw)).toBe("sk-c");

    // Mark sk-a as rate-limited (HTTP 429)
    markApiKeyRateLimited("gateway", "sk-a", 60_000);
    expect(isApiKeyCoolingDown("gateway", "sk-a")).toBe(true);

    const nextPicks = [
      pickPoolApiKey("gateway", raw),
      pickPoolApiKey("gateway", raw),
      pickPoolApiKey("gateway", raw),
    ];
    expect(nextPicks).not.toContain("sk-a");
    expect(new Set(nextPicks)).toEqual(new Set(["sk-b", "sk-c"]));

    // Exclude already-tried keys during immediate 429 failover
    const failoverKey = pickPoolApiKey("gateway", raw, new Set(["sk-a", "sk-b"]));
    expect(failoverKey).toBe("sk-c");
  });

  it("generates distinct shared catalog OCR cache doc IDs for SGK vs SGV on the same bookKey and page", () => {
    const sgkKind = inferCatalogOcrSourceKind({ id: "taphuan-lop-5-mi-thuat-p40", name: "lop-5-mi-thuat-trang-40.jpg" });
    const sgvKind = inferCatalogOcrSourceKind({ id: "sgv-lop-5-mi-thuat-p40", name: "SGV Mĩ thuật 5 - Trang 40.jpg" });
    expect(sgkKind).toBe("sgk");
    expect(sgvKind).toBe("sgv");

    const sgkDoc = catalogOcrCacheDocId("lop-5-mi-thuat", 40, sgkKind);
    const sgvDoc = catalogOcrCacheDocId("lop-5-mi-thuat", 40, sgvKind);
    expect(sgkDoc).toBe("cat_sgk_lop-5-mi-thuat_p40");
    expect(sgvDoc).toBe("cat_sgv_lop-5-mi-thuat_p40");
    expect(sgkDoc).not.toBe(sgvDoc);
  });
});
