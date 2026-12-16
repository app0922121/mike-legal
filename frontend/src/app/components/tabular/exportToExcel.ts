"use client";

import ExcelJS from "exceljs";
import type {
    CellReview,
    ColumnConfig,
    TabularCell,
    TabularReviewRow,
} from "../shared/types";
import { preprocessCitations } from "./citation-utils";

function formatCellForExport(cell: TabularCell | undefined, review?: CellReview): string {
    if (review?.manual_content) return review.manual_content.trim();
    if (!cell) return "";
    if (cell.status === "pending" || cell.status === "generating") return "";
    if (cell.status === "error") return "Error";
    const summary = cell.content?.summary;
    if (!summary) return "";
    const { processed } = preprocessCitations(summary);
    return processed
        .replace(/§\d+§/g, "")
        .replace(/\[\[([^\]]+)\]\]/g, "$1")
        .replace(/[ \t]+/g, " ")
        .trim();
}

function formatReviewForExport(review: CellReview | undefined, column: ColumnConfig): string {
    if (!review || review.state === "unreviewed") return "";
    if (review.state === "flagged") return review.note ? `Flagged: ${review.note}` : "Flagged";
    const parts = ["Verified"];
    if (review.manual_content) parts.push("edited");
    if (review.prompt_snapshot !== null && review.prompt_snapshot !== (column.prompt ?? "")) parts.push("question changed since");
    return parts.join(", ");
}

function sanitizeFilename(name: string): string {
    return (
        name
            .replace(/[\\/:*?"<>|]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 80) || "Tabular Review"
    );
}

export async function exportTabularReviewToExcel(params: {
    reviewTitle: string;
    columns: ColumnConfig[];
    rows: TabularReviewRow[];
    cells: TabularCell[];
    /** Human review state per `row:column`; adds a status column after each answer column. */
    cellReviews?: Map<string, CellReview>;
}) {
    const { reviewTitle, columns, rows, cells, cellReviews } = params;
    const withReview = !!cellReviews && cellReviews.size > 0;

    const sortedCols = [...columns].sort((a, b) => a.index - b.index);
    const cellMap = new Map<string, TabularCell>();
    for (const cell of cells) {
        cellMap.set(`${cell.row_id}:${cell.column_index}`, cell);
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Review");

    ws.columns = [
        { header: "Folder / document", width: 40 },
        ...sortedCols.flatMap((c) =>
            withReview
                ? [
                      { header: c.name, width: 40 },
                      { header: `${c.name} (review)`, width: 18 },
                  ]
                : [{ header: c.name, width: 40 }],
        ),
    ];

    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true };
    headerRow.alignment = { vertical: "middle" };
    headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF3F4F6" },
    };

    for (const reviewRow of rows) {
        const row: string[] = [reviewRow.label];
        for (const col of sortedCols) {
            const key = `${reviewRow.id}:${col.index}`;
            const review = cellReviews?.get(key);
            row.push(formatCellForExport(cellMap.get(key), review));
            if (withReview) row.push(formatReviewForExport(review, col));
        }
        const excelRow = ws.addRow(row);
        excelRow.alignment = { vertical: "top", wrapText: true };
    }

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sanitizeFilename(reviewTitle)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}
