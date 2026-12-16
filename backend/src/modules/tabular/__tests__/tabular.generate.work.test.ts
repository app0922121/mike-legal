import { beforeEach, describe, expect, it, vi } from "vitest";

const { ensureReviewAccess, filterAccessibleDocumentIds, loadReviewRows, validateSelectedModel } = vi.hoisted(() => ({
    ensureReviewAccess: vi.fn(),
    filterAccessibleDocumentIds: vi.fn(),
    loadReviewRows: vi.fn(),
    validateSelectedModel: vi.fn(),
}));
vi.mock("../../../lib/access", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../../lib/access")>()),
    ensureReviewAccess,
    filterAccessibleDocumentIds,
}));
vi.mock("../tabular.rows", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../tabular.rows")>()),
    loadReviewRows,
}));
vi.mock("../tabular.shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../tabular.shared")>()),
    validateSelectedModel,
}));

import { loadTabularGenerateWork, parseSampleRowIds, prepareTabularRunView, restrictToRows } from "../tabular.generate";
import { makeFakeDb } from "./fakeDb";

const ARGS = { reviewId: "rev-1", userId: "user-1", userEmail: "me@example.com" };
const ROW = {
    id: "row-1", review_id: "rev-1", label: "Contract.pdf", row_type: "document",
    document_id: "doc-1", source_document_ids: ["doc-1"], sort_index: 0,
};

beforeEach(() => {
    vi.resetAllMocks();
    loadReviewRows.mockResolvedValue([ROW]);
    filterAccessibleDocumentIds.mockResolvedValue(["doc-1"]);
    ensureReviewAccess.mockResolvedValue({ ok: true, projectRole: "owner" });
    validateSelectedModel.mockResolvedValue({ ok: true, model: "claude-sonnet-5", apiKeys: {} });
});

describe("tabular generation work access failures", () => {
    it.each([loadTabularGenerateWork, prepareTabularRunView])("returns an internal failure from %s instead of rejecting", async prepare => {
        const error = new Error("Document access lookup failed");
        filterAccessibleDocumentIds.mockRejectedValueOnce(error);
        const fake = makeFakeDb({ tables: {
            tabular_reviews: { data: {
                id: "rev-1", columns_config: [{ index: 0, name: "A", prompt: "a" }],
            }, error: null },
            tabular_cells: { data: [], error: null },
        } });
        await expect(prepare(fake.db, ARGS)).resolves.toEqual({ ok: false, kind: "error", error });
        expect(fake.calls.every(call => call.op === "select")).toBe(true);
    });

    it("still filters genuine access denials without treating them as database failures", async () => {
        filterAccessibleDocumentIds.mockResolvedValueOnce([]);
        const { db } = makeFakeDb();
        await expect(loadTabularGenerateWork(db, ARGS)).resolves.toEqual({
            ok: true, data: { rows: [], cellMap: new Map() },
        });
    });

    it("retains the existing cell-query failure variant", async () => {
        const error = { message: "Cells unavailable" };
        const { db } = makeFakeDb({ tables: { tabular_cells: { data: null, error } } });
        await expect(loadTabularGenerateWork(db, ARGS)).resolves.toEqual({
            ok: false, kind: "cells_error", error,
        });
    });
});

describe("sample runs", () => {
    const ROW_2 = { ...ROW, id: "row-2", document_id: "doc-2", source_document_ids: ["doc-2"], sort_index: 1 };

    it("loads only the requested rows", async () => {
        loadReviewRows.mockResolvedValueOnce([ROW, ROW_2]);
        filterAccessibleDocumentIds.mockResolvedValueOnce(["doc-2"]);
        const { db } = makeFakeDb({ tables: { tabular_cells: { data: [], error: null } } });
        const result = await loadTabularGenerateWork(db, { ...ARGS, rowIds: ["row-2"] });
        expect(result.ok && result.data.rows.map(row => row.id)).toEqual(["row-2"]);
    });

    it("validates row_ids", () => {
        expect(parseSampleRowIds(undefined)).toEqual({ ok: true, rowIds: undefined });
        expect(parseSampleRowIds(["a", "a", "b"])).toEqual({ ok: true, rowIds: ["a", "b"] });
        expect(parseSampleRowIds([]).ok).toBe(false);
        expect(parseSampleRowIds("a").ok).toBe(false);
        expect(parseSampleRowIds([1]).ok).toBe(false);
        expect(parseSampleRowIds(Array.from({ length: 51 }, (_, i) => `r${i}`)).ok).toBe(false);
    });

    it("keeps every row when no list is given", () => {
        expect(restrictToRows([ROW, ROW_2], undefined)).toEqual([ROW, ROW_2]);
    });
});
