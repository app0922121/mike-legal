import { describe, expect, it } from "vitest";
import { assessCell, extractCitations, withWarnings } from "./tabular.confidence";
import { parseConfidence } from "./tabular.extract";

const ROW_TEXT = [
    "## Source document: a.pdf\nSource document ID: doc-a\n\n第五条 违约金为合同\n总额的２０％。乙方应于⻓期内付款。",
    "## Source document: b.pdf\nSource document ID: doc-b\n\nThe term is three years.",
].join("\n\n---\n\n");

const cite = (doc: string, quote: string) => `[[document:${doc}||page:1||quote:${quote}]]`;
const result = (summary: string, extra = {}) => ({ summary, flag: "grey" as const, reasoning: "", ...extra });

describe("extractCitations", () => {
    it("reads document id and quote", () => {
        expect(extractCitations(`20% ${cite("doc-a", "总额的20%")} and ${cite("doc-b", "three years")}`)).toEqual([
            { documentId: "doc-a", quote: "总额的20%" },
            { documentId: "doc-b", quote: "three years" },
        ]);
    });

    it("ignores tag-only brackets", () => {
        expect(extractCitations("[[Yes]]")).toEqual([]);
    });
});

describe("assessCell", () => {
    it("accepts quotes across line breaks, full-width digits and radical glyphs", () => {
        expect(assessCell(result(`${cite("doc-a", "违约金为合同总额的20%")} ${cite("doc-a", "乙方应于长期内付款")}`), ROW_TEXT)).toEqual([]);
    });

    it("accepts quotes joined by an ellipsis", () => {
        expect(assessCell(result(cite("doc-a", "违约金为…20%")), ROW_TEXT)).toEqual([]);
    });

    it("flags a paraphrased quote", () => {
        expect(assessCell(result(cite("doc-a", "违约金是合同金额的两成")), ROW_TEXT)).toEqual([
            { kind: "quote_not_found", detail: "违约金是合同金额的两成" },
        ]);
    });

    it("flags a quote attributed to the wrong document", () => {
        expect(assessCell(result(cite("doc-a", "three years")), ROW_TEXT)).toHaveLength(1);
    });

    it("checks quotes in the reasoning too", () => {
        const cell = { ...result("[[Yes]]"), reasoning: cite("doc-b", "five years") };
        expect(assessCell(cell, ROW_TEXT)).toHaveLength(1);
    });

    it("reports low model confidence with its reason", () => {
        expect(assessCell(result("Not Found", { confidence: "low", confidence_reason: "Clauses 5 and 9 disagree." }), ROW_TEXT)).toEqual([
            { kind: "low_confidence", detail: "Clauses 5 and 9 disagree." },
        ]);
    });

    it("stores nothing extra when all is well", () => {
        const clean = result(cite("doc-b", "The term is three years"), { confidence: "medium" });
        expect(withWarnings(clean, ROW_TEXT)).toBe(clean);
    });
});

describe("parseConfidence", () => {
    it("keeps valid levels and drops the rest", () => {
        expect(parseConfidence({ confidence: "low", confidence_reason: " x " })).toEqual({ confidence: "low", confidence_reason: "x" });
        expect(parseConfidence({ confidence: "high", confidence_reason: "" })).toEqual({ confidence: "high" });
        expect(parseConfidence({ confidence: "sure" })).toEqual({});
    });
});

describe("parseCellContent keeps the quality fields", () => {
    it("passes confidence and well-formed warnings through", async () => {
        const { parseCellContent } = await import("./tabular.shared");
        const raw = JSON.stringify({
            summary: "x", flag: "red", reasoning: "", confidence: "low", confidence_reason: "r",
            warnings: [{ kind: "low_confidence", detail: "r" }, { kind: "other", detail: "y" }, "junk"],
        });
        expect(parseCellContent(raw)).toEqual({
            summary: "x", flag: "red", reasoning: "", confidence: "low", confidence_reason: "r",
            warnings: [{ kind: "low_confidence", detail: "r" }],
        });
        expect(parseCellContent({ summary: "y", confidence: "sure" })).toEqual({ summary: "y", flag: undefined, reasoning: "" });
    });
});
