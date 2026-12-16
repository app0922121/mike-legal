import { describe, expect, it } from "vitest";
import { normalizeCjkGlyphs, quoteMatchKey } from "./cjkText";

describe("normalizeCjkGlyphs", () => {
    it("maps radical look-alikes back to ordinary characters", () => {
        expect(normalizeCjkGlyphs("合同⻓期有效，⼀方")).toBe("合同长期有效，一方");
    });

    it("leaves Chinese punctuation and full-width digits alone", () => {
        const text = "第１条：甲方（出租人）";
        expect(normalizeCjkGlyphs(text)).toBe(text);
    });
});

describe("quoteMatchKey", () => {
    it("ignores line breaks and full-width forms", () => {
        expect(quoteMatchKey("违约金为合同\n总额的２０％")).toBe(quoteMatchKey("违约金为合同总额的20%"));
    });

    it("drops punctuation only when loose", () => {
        expect(quoteMatchKey("甲方，乙方")).not.toBe(quoteMatchKey("甲方乙方"));
        expect(quoteMatchKey("甲方，乙方", true)).toBe(quoteMatchKey("甲方乙方", true));
    });
});
