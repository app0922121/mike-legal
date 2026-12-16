import { describe, expect, it } from "vitest";
import type { ColumnConfig, TabularCell } from "../shared/types";
import {
    defaultSampleSize,
    pickSampleRowIds,
    runCoverage,
    sampleAwaitingFullRun,
    sampleRunAvailable,
} from "./sampleRun";

const rows = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}` }));
const columns = [
    { index: 0, name: "A", prompt: "a" },
    { index: 1, name: "B", prompt: "b" },
] as ColumnConfig[];
const cell = (rowId: string, columnIndex: number, status: TabularCell["status"] = "done"): TabularCell => ({
    id: `${rowId}-${columnIndex}`, review_id: "rev", row_id: rowId, document_id: null,
    column_index: columnIndex, status, created_at: "",
    content: status === "done" ? { summary: "x" } : null,
});

describe("sample runs", () => {
    it("offers a sample only above five rows", () => {
        expect(sampleRunAvailable(5)).toBe(false);
        expect(sampleRunAvailable(6)).toBe(true);
    });

    it("samples 3 rows up to ten, 10 above", () => {
        expect(defaultSampleSize(8)).toBe(3);
        expect(defaultSampleSize(10)).toBe(3);
        expect(defaultSampleSize(11)).toBe(10);
    });

    it("starts with the first rows", () => {
        const coverage = runCoverage(rows, [], columns);
        expect(sampleAwaitingFullRun(coverage)).toBe(false);
        expect(pickSampleRowIds(rows, coverage, [])).toHaveLength(10);
    });

    it("prefers the selected rows, in table order", () => {
        const coverage = runCoverage(rows, [], columns);
        expect(pickSampleRowIds(rows, coverage, ["r5", "r2"])).toEqual(["r2", "r5"]);
    });

    it("re-runs the earlier sample and reports what is left", () => {
        const cells = [cell("r0", 0), cell("r0", 1), cell("r3", 0), cell("r3", 1, "error")];
        const coverage = runCoverage(rows, cells, columns);
        expect(coverage.startedRowIds).toEqual(["r0", "r3"]);
        expect(coverage.untouchedRowIds).toHaveLength(10);
        expect(coverage.unfinishedColumns.map((c) => c.name)).toEqual(["A", "B"]);
        expect(sampleAwaitingFullRun(coverage)).toBe(true);
        expect(pickSampleRowIds(rows, coverage, [])).toEqual(["r0", "r3"]);
    });

    it("has nothing left once every cell is done", () => {
        const cells = rows.flatMap((r) => [cell(r.id, 0), cell(r.id, 1)]);
        const coverage = runCoverage(rows, cells, columns);
        expect(coverage.unfinishedColumns).toEqual([]);
        expect(sampleAwaitingFullRun(coverage)).toBe(false);
    });

    it("does not treat rows that only kept their verified answers as a sample", () => {
        const cells = [cell("r0", 0), cell("r1", 0), cell("r2", 0), cell("r2", 1)];
        const kept = (rowId: string, columnIndex: number) => columnIndex === 0 && rowId !== "r2";
        const coverage = runCoverage(rows, cells, columns, kept);
        expect(coverage.startedRowIds).toEqual(["r2"]);
        const allKept = runCoverage(rows.slice(0, 2), cells, columns, () => true);
        expect(allKept.startedRowIds).toEqual([]);
        expect(sampleAwaitingFullRun(allKept)).toBe(false);
    });
});
