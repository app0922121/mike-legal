import { describe, expect, it } from "vitest";
import { stripForQuoteMatch, strippedToOriginal } from "./quoteText";

describe("stripForQuoteMatch", () => {
    it("keeps Chinese and drops punctuation and spaces", () => {
        expect(stripForQuoteMatch("第五条　违约金：合同总额的20%。")).toBe("第五条违约金合同总额的20");
    });

    it("maps radicals, compatibility forms and full-width digits", () => {
        expect(stripForQuoteMatch("⻓期⼀方２０")).toBe("长期一方20");
    });

    it("still matches English the old way", () => {
        expect(stripForQuoteMatch("The Tenant's  Obligations, Inc.")).toBe("thetenantsobligationsinc");
        expect(stripForQuoteMatch("café")).toBe(stripForQuoteMatch("café"));
    });
});

describe("strippedToOriginal", () => {
    it("maps a stripped position back past punctuation", () => {
        const text = "甲方：乙方";
        expect(text[strippedToOriginal(text, 2)]).toBe("乙");
        expect(strippedToOriginal(text, 4)).toBe(text.length);
    });
});
