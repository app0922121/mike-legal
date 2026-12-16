import { describe, expect, it } from "vitest";
import {
    MAX_CELLS_PER_REVIEW_ACTION,
    nextCellState,
    validateCellReviewInput,
} from "./tabular.cellReviews";

const cell = { row_id: "row-1", column_index: 0 };

describe("nextCellState", () => {
    it("verifies and edits from any state", () => {
        expect(nextCellState("verify", "unreviewed")).toBe("verified");
        expect(nextCellState("verify", "flagged")).toBe("verified");
        expect(nextCellState("edit", "flagged")).toBe("verified");
    });

    it("unverifies only a verified cell", () => {
        expect(nextCellState("unverify", "verified")).toBe("unreviewed");
        expect(nextCellState("unverify", "flagged")).toBeNull();
    });

    it("refuses to flag a verified cell", () => {
        expect(nextCellState("flag", "verified")).toBeNull();
        expect(nextCellState("flag", "unreviewed")).toBe("flagged");
    });

    it("leaves the state alone for a comment", () => {
        expect(nextCellState("comment", "flagged")).toBe("flagged");
    });
});

describe("validateCellReviewInput", () => {
    it("accepts a verify of one cell", () => {
        const result = validateCellReviewInput({ action: "verify", cells: [cell] });
        expect(result.ok).toBe(true);
    });

    it("rejects an unknown action", () => {
        expect(validateCellReviewInput({ action: "approve", cells: [cell] }).ok).toBe(false);
    });

    it("rejects too many cells", () => {
        const cells = Array.from({ length: MAX_CELLS_PER_REVIEW_ACTION + 1 }, (_, i) => ({
            row_id: `r${i}`,
            column_index: 0,
        }));
        expect(validateCellReviewInput({ action: "verify", cells }).ok).toBe(false);
    });

    it("rejects malformed cells", () => {
        expect(validateCellReviewInput({ action: "verify", cells: [{ row_id: "r", column_index: "0" }] }).ok).toBe(false);
    });

    it("needs text for a comment and content for an edit", () => {
        expect(validateCellReviewInput({ action: "comment", cells: [cell], note: "  " }).ok).toBe(false);
        expect(validateCellReviewInput({ action: "edit", cells: [cell], content: "" }).ok).toBe(false);
        expect(validateCellReviewInput({ action: "edit", cells: [cell, { ...cell, column_index: 1 }], content: "x" }).ok).toBe(false);
        expect(validateCellReviewInput({ action: "edit", cells: [cell], content: "Governing law: PRC" }).ok).toBe(true);
    });
});
