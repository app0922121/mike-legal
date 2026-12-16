import { describe, expect, it } from "vitest";
import type { CellReview, ColumnConfig, TabularCell } from "../shared/types";
import {
    cellReviewKey,
    indexCellReviews,
    isReviewStale,
    matchesReviewFilter,
    mergeCellReviews,
    nextUnreviewedCell,
    reviewProgress,
} from "./cellReview";

const column = (index: number, prompt: string): ColumnConfig =>
    ({ index, name: `C${index}`, prompt }) as ColumnConfig;

const cell = (row_id: string, column_index: number, summary: string | null, status: TabularCell["status"] = "done"): TabularCell => ({
    id: `${row_id}-${column_index}`,
    review_id: "r",
    row_id,
    document_id: null,
    column_index,
    content: summary === null ? null : { summary },
    status,
    created_at: "",
});

const review = (row_id: string, column_index: number, state: CellReview["state"], extra: Partial<CellReview> = {}): CellReview => ({
    row_id,
    column_index,
    state,
    manual_content: null,
    note: null,
    prompt_snapshot: state === "verified" ? "q" : null,
    updated_by: "u",
    updated_at: "",
    comment_count: 0,
    ...extra,
});

describe("cell review helpers", () => {
    it("marks a verified cell stale once its column prompt changes", () => {
        const r = review("a", 0, "verified");
        expect(isReviewStale(r, column(0, "q"))).toBe(false);
        expect(isReviewStale(r, column(0, "changed"))).toBe(true);
        expect(isReviewStale(review("a", 0, "flagged"), column(0, "changed"))).toBe(false);
    });

    it("filters by state and staleness", () => {
        const verified = review("a", 0, "verified");
        expect(matchesReviewFilter("verified", verified, column(0, "q"))).toBe(true);
        expect(matchesReviewFilter("unreviewed", undefined, column(0, "q"))).toBe(true);
        expect(matchesReviewFilter("stale", verified, column(0, "new"))).toBe(true);
        expect(matchesReviewFilter("flagged", verified, column(0, "q"))).toBe(false);
    });

    it("counts only cells that have an answer", () => {
        const cells = [cell("a", 0, "x"), cell("a", 1, "y"), cell("b", 0, null, "pending"), cell("b", 1, "z")];
        const reviews = indexCellReviews([review("a", 0, "verified"), review("b", 1, "flagged")]);
        expect(reviewProgress(cells, [column(0, "q"), column(1, "q")], reviews)).toEqual({
            total: 3,
            verified: 1,
            flagged: 1,
            unreviewed: 1,
            stale: 0,
        });
    });

    it("counts a manually answered cell even when the model has not answered", () => {
        const cells = [cell("a", 0, null, "error")];
        const reviews = indexCellReviews([review("a", 0, "verified", { manual_content: "mine" })]);
        expect(reviewProgress(cells, [column(0, "q")], reviews).verified).toBe(1);
    });

    it("finds the next unreviewed answered cell, wrapping around", () => {
        const cells = new Map(
            [cell("a", 0, "x"), cell("a", 1, "y"), cell("b", 0, "z")].map((c) => [cellReviewKey(c.row_id, c.column_index), c]),
        );
        const reviews = indexCellReviews([review("a", 1, "verified")]);
        const cols = [column(0, "q"), column(1, "q")];
        expect(nextUnreviewedCell(["a", "b"], cols, cells, reviews, { rowId: "a", columnIndex: 0 })).toEqual({ rowId: "b", columnIndex: 0 });
        expect(nextUnreviewedCell(["a", "b"], cols, cells, reviews, { rowId: "b", columnIndex: 0 })).toEqual({ rowId: "a", columnIndex: 0 });
    });

    it("merges changed reviews without mutating the original map", () => {
        const before = indexCellReviews([review("a", 0, "flagged")]);
        const after = mergeCellReviews(before, [review("a", 0, "verified")]);
        expect(before.get("a:0")?.state).toBe("flagged");
        expect(after.get("a:0")?.state).toBe("verified");
    });
});
