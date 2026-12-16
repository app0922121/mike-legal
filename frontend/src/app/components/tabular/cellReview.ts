import type {
    CellReview,
    CellReviewState,
    ColumnConfig,
    TabularCell,
} from "../shared/types";

export type CellReviewFilter = "all" | "unreviewed" | "verified" | "flagged" | "stale";

export const CELL_REVIEW_FILTERS: { value: CellReviewFilter; label: string }[] = [
    { value: "all", label: "All cells" },
    { value: "unreviewed", label: "Unreviewed" },
    { value: "flagged", label: "Flagged" },
    { value: "verified", label: "Verified" },
    { value: "stale", label: "Stale" },
];

export const cellReviewKey = (rowId: string, columnIndex: number): string =>
    `${rowId}:${columnIndex}`;

export function indexCellReviews(reviews: CellReview[]): Map<string, CellReview> {
    return new Map(reviews.map((r) => [cellReviewKey(r.row_id, r.column_index), r]));
}

export function mergeCellReviews(
    current: Map<string, CellReview>,
    changed: CellReview[],
): Map<string, CellReview> {
    const next = new Map(current);
    for (const r of changed) next.set(cellReviewKey(r.row_id, r.column_index), r);
    return next;
}

export function reviewStateOf(review: CellReview | undefined): CellReviewState {
    return review?.state ?? "unreviewed";
}

/** A verified cell whose column question has changed since it was verified. */
export function isReviewStale(review: CellReview | undefined, column: ColumnConfig | undefined): boolean {
    if (!review || review.state !== "verified" || !column) return false;
    if (review.prompt_snapshot === null) return false;
    return review.prompt_snapshot !== (column.prompt ?? "");
}

export function matchesReviewFilter(
    filter: CellReviewFilter,
    review: CellReview | undefined,
    column: ColumnConfig | undefined,
): boolean {
    if (filter === "all") return true;
    if (filter === "stale") return isReviewStale(review, column);
    return reviewStateOf(review) === filter;
}

export interface ReviewProgress {
    total: number;
    verified: number;
    flagged: number;
    unreviewed: number;
    stale: number;
}

/** Counts over the cells that have an answer; empty or failed cells are not reviewable yet. */
export function reviewProgress(
    cells: TabularCell[],
    columns: ColumnConfig[],
    reviews: Map<string, CellReview>,
): ReviewProgress {
    const byIndex = new Map(columns.map((c) => [c.index, c]));
    const progress: ReviewProgress = { total: 0, verified: 0, flagged: 0, unreviewed: 0, stale: 0 };
    for (const cell of cells) {
        const column = byIndex.get(cell.column_index);
        if (!column) continue;
        const review = reviews.get(cellReviewKey(cell.row_id, cell.column_index));
        const hasAnswer = (cell.status === "done" && !!cell.content?.summary) || !!review?.manual_content;
        if (!hasAnswer) continue;
        progress.total += 1;
        const state = reviewStateOf(review);
        progress[state] += 1;
        if (isReviewStale(review, column)) progress.stale += 1;
    }
    return progress;
}

/** The next reviewable, unreviewed cell after `from` in row-major order. */
export function nextUnreviewedCell(
    rowIds: string[],
    columns: ColumnConfig[],
    cells: Map<string, TabularCell>,
    reviews: Map<string, CellReview>,
    from?: { rowId: string; columnIndex: number },
): { rowId: string; columnIndex: number } | null {
    const order: { rowId: string; columnIndex: number }[] = [];
    for (const rowId of rowIds) for (const c of columns) order.push({ rowId, columnIndex: c.index });
    const start = from
        ? order.findIndex((p) => p.rowId === from.rowId && p.columnIndex === from.columnIndex) + 1
        : 0;
    for (let i = 0; i < order.length; i++) {
        const p = order[(start + i) % order.length];
        const key = cellReviewKey(p.rowId, p.columnIndex);
        const cell = cells.get(key);
        if (cell?.status !== "done" || !cell.content?.summary) continue;
        if (reviewStateOf(reviews.get(key)) === "unreviewed") return p;
    }
    return null;
}
