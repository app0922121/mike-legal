import type { Document, TabularReviewRow } from "../shared/types";
import { MAX_SAMPLE_ROWS } from "./sampleRun";

/** Project files that are not in this review, in project order. */
export function projectFilesNotInReview(
    projectDocuments: readonly Document[] | undefined,
    reviewDocuments: readonly Document[],
    rows: readonly TabularReviewRow[],
): Document[] {
    if (!projectDocuments?.length) return [];
    const inReview = new Set(reviewDocuments.map((d) => d.id));
    for (const row of rows) {
        if (row.document_id) inReview.add(row.document_id);
        for (const id of row.source_document_ids ?? []) inReview.add(id);
    }
    return projectDocuments.filter(
        (d) => (d.library_kind ?? "file") === "file" && !inReview.has(d.id),
    );
}

/**
 * The rows created for `documentIds`, or null while the table has not
 * caught up with the change yet.
 */
export function rowsForDocuments(
    rows: readonly TabularReviewRow[],
    documentIds: readonly string[],
): string[] | null {
    const wanted = new Set(documentIds);
    const found = rows.filter((row) => row.document_id && wanted.has(row.document_id));
    return found.length === wanted.size ? found.map((row) => row.id) : null;
}

/** Row ids for a run limited to the new rows; past the cap, a full run. */
export function newRowsRunScope(rowIds: string[]): string[] | undefined {
    return rowIds.length <= MAX_SAMPLE_ROWS ? rowIds : undefined;
}
