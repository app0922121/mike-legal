import type { ColumnConfig, TabularCell } from "../shared/types";
import { indexReviewCells } from "./reviewCellIndex";

/** Reviews with this many rows or fewer only get "Run". */
export const SAMPLE_RUN_MIN_ROWS = 6;
/** The backend refuses longer sample lists. */
export const MAX_SAMPLE_ROWS = 50;

type Row = { id: string };

export type RunCoverage = {
    /** Rows with a finished cell a run produced (or every cell finished). */
    startedRowIds: string[];
    /** Rows still waiting for a run: no finished cell besides kept ones. */
    untouchedRowIds: string[];
    /** Columns that are not finished on every row. */
    unfinishedColumns: ColumnConfig[];
};

const isDone = (cell: TabularCell | undefined): boolean =>
    cell?.status === "done" && cell.content != null;

export function sampleRunAvailable(rowCount: number): boolean {
    return rowCount >= SAMPLE_RUN_MIN_ROWS;
}

/** First 10 rows; first 3 when the review has 10 rows or fewer. */
export function defaultSampleSize(rowCount: number): number {
    return rowCount <= 10 ? 3 : 10;
}

/**
 * `isKept` marks cells a run never replaces (verified answers). A row whose
 * only finished cells are kept ones has not been run, so it is not a sample.
 */
export function runCoverage(
    rows: readonly Row[],
    cells: readonly TabularCell[],
    columns: readonly ColumnConfig[],
    isKept: (rowId: string, columnIndex: number) => boolean = () => false,
): RunCoverage {
    const indexed = indexReviewCells(cells);
    const startedRowIds: string[] = [];
    const untouchedRowIds: string[] = [];
    const unfinished = new Set<number>();
    for (const row of rows) {
        const rowCells = indexed.get(row.id);
        let doneCount = 0;
        let runCount = 0;
        for (const column of columns) {
            if (!isDone(rowCells?.get(column.index))) {
                unfinished.add(column.index);
                continue;
            }
            doneCount += 1;
            if (!isKept(row.id, column.index)) runCount += 1;
        }
        const started = runCount > 0 || doneCount === columns.length;
        (started ? startedRowIds : untouchedRowIds).push(row.id);
    }
    return {
        startedRowIds,
        untouchedRowIds,
        unfinishedColumns: columns.filter((column) => unfinished.has(column.index)),
    };
}

/** A sample has run and some rows have not been touched yet. */
export function sampleAwaitingFullRun(coverage: RunCoverage): boolean {
    return coverage.startedRowIds.length > 0 && coverage.untouchedRowIds.length > 0;
}

/**
 * Which rows a sample run covers: the selected rows if any; otherwise the
 * rows an earlier sample already ran (so a reworded column re-runs only the
 * sample); otherwise the first rows of the review.
 */
export function pickSampleRowIds(
    rows: readonly Row[],
    coverage: RunCoverage,
    selectedRowIds: readonly string[],
): string[] {
    const selected = new Set(selectedRowIds);
    const fromSelection = rows.filter((row) => selected.has(row.id)).map((row) => row.id);
    if (fromSelection.length > 0) return fromSelection.slice(0, MAX_SAMPLE_ROWS);
    if (sampleAwaitingFullRun(coverage))
        return coverage.startedRowIds.slice(0, MAX_SAMPLE_ROWS);
    return rows.slice(0, defaultSampleSize(rows.length)).map((row) => row.id);
}
