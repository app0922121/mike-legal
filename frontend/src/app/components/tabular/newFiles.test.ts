import { describe, expect, it } from "vitest";
import type { Document, TabularReviewRow } from "../shared/types";
import { newRowsRunScope, projectFilesNotInReview, rowsForDocuments } from "./newFiles";

const doc = (id: string, extra: Partial<Document> = {}) => ({ id, filename: `${id}.pdf`, ...extra }) as Document;
const row = (id: string, documentId: string | null, sources: string[] = []) =>
    ({ id, document_id: documentId, source_document_ids: sources }) as TabularReviewRow;

describe("projectFilesNotInReview", () => {
    it("lists project files that have no row", () => {
        const project = [doc("a"), doc("b"), doc("c"), doc("d")];
        const rows = [row("r1", "a"), row("r2", null, ["c"])];
        expect(projectFilesNotInReview(project, [doc("a")], rows).map((d) => d.id)).toEqual(["b", "d"]);
    });

    it("skips templates and handles a missing list", () => {
        expect(projectFilesNotInReview([doc("t", { library_kind: "template" })], [], [])).toEqual([]);
        expect(projectFilesNotInReview(undefined, [], [])).toEqual([]);
    });
});

describe("rowsForDocuments", () => {
    it("waits until every new document has a row", () => {
        expect(rowsForDocuments([row("r1", "a")], ["a", "b"])).toBeNull();
        expect(rowsForDocuments([row("r1", "a"), row("r2", "b")], ["a", "b"])).toEqual(["r1", "r2"]);
    });
});

describe("newRowsRunScope", () => {
    it("falls back to a full run past the sample cap", () => {
        expect(newRowsRunScope(["r1"])).toEqual(["r1"]);
        expect(newRowsRunScope(Array.from({ length: 51 }, (_, i) => `r${i}`))).toBeUndefined();
    });
});
