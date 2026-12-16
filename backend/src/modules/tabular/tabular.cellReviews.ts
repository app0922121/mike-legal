// Human review of tabular cells: verify, flag, edit and comment.
//
// The current state of each reviewed cell lives in tabular_cell_reviews; every
// change is appended to tabular_cell_review_events. A verified cell is also
// protected: clear-cells skips it and regenerate-cell refuses it (see
// verifiedCellKeys below and its callers in tabular.cells.ts).

import { ensureReviewAccess } from "../../lib/access";
import { can } from "../../lib/permissions";
import { failure, internalFailure } from "../../lib/serviceResult";
import type { Db, TabularResult } from "./tabular.shared";

export const CELL_REVIEW_ACTIONS = ["verify", "unverify", "flag", "edit", "comment"] as const;
export type CellReviewAction = (typeof CELL_REVIEW_ACTIONS)[number];
export type CellReviewState = "unreviewed" | "verified" | "flagged";

/** Most cells one request may change, as in Harvey's bulk review. */
export const MAX_CELLS_PER_REVIEW_ACTION = 100;
const MAX_TEXT = 20_000;

export type CellRef = { row_id: string; column_index: number };

export type CellReview = {
    row_id: string;
    column_index: number;
    state: CellReviewState;
    manual_content: string | null;
    note: string | null;
    prompt_snapshot: string | null;
    updated_by: string | null;
    updated_at: string;
    comment_count: number;
};

export type CellReviewEvent = {
    id: string;
    action: CellReviewAction;
    from_state: string | null;
    to_state: string | null;
    note: string | null;
    content: string | null;
    actor_id: string | null;
    actor_name: string | null;
    created_at: string;
};

type Caller = { reviewId: string; userId: string; userEmail: string | undefined };

const cellKey = (rowId: string, columnIndex: number) => `${rowId}:${columnIndex}`;

async function loadReviewForCaller(db: Db, caller: Caller, needEdit: boolean) {
    const { data: review, error } = await db
        .from("tabular_reviews")
        .select("id, user_id, project_id, org_id, columns_config")
        .eq("id", caller.reviewId)
        .single();
    if (error || !review) return { ok: false as const, fail: failure("not_found", "Review not found") };
    const access = await ensureReviewAccess(review, caller.userId, caller.userEmail, db);
    if (!access.ok) return { ok: false as const, fail: failure("not_found", "Review not found") };
    if (needEdit && !can(access.projectRole, "content.edit"))
        return { ok: false as const, fail: failure("forbidden", "Only a review editor can review cells") };
    return {
        ok: true as const,
        columns: (review.columns_config as { index: number; prompt?: string }[] | null) ?? [],
    };
}

/** Keys (`row:col`) of the verified cells in these rows; all rows when omitted. */
export async function verifiedCellKeys(db: Db, reviewId: string, rowIds?: string[]): Promise<Set<string>> {
    let query = db
        .from("tabular_cell_reviews")
        .select("row_id, column_index")
        .eq("review_id", reviewId)
        .eq("state", "verified");
    if (rowIds) query = query.in("row_id", rowIds);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return new Set((data ?? []).map((r: CellRef) => cellKey(r.row_id, r.column_index)));
}

export async function listCellReviews(db: Db, caller: Caller): Promise<TabularResult<CellReview[]>> {
    const loaded = await loadReviewForCaller(db, caller, false);
    if (!loaded.ok) return loaded.fail;
    const [{ data: states, error }, { data: comments, error: commentError }] = await Promise.all([
        db
            .from("tabular_cell_reviews")
            .select("row_id, column_index, state, manual_content, note, prompt_snapshot, updated_by, updated_at")
            .eq("review_id", caller.reviewId),
        db
            .from("tabular_cell_review_events")
            .select("row_id, column_index")
            .eq("review_id", caller.reviewId)
            .eq("action", "comment"),
    ]);
    if (error) return internalFailure(error);
    if (commentError) return internalFailure(commentError);
    const counts = new Map<string, number>();
    for (const c of (comments ?? []) as CellRef[]) {
        const k = cellKey(c.row_id, c.column_index);
        counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const byKey = new Map<string, CellReview>();
    for (const s of (states ?? []) as Omit<CellReview, "comment_count">[]) {
        byKey.set(cellKey(s.row_id, s.column_index), { ...s, comment_count: 0 });
    }
    // A cell that has comments but no state change still needs an entry.
    for (const [k, n] of counts) {
        const existing = byKey.get(k);
        if (existing) {
            byKey.set(k, { ...existing, comment_count: n });
            continue;
        }
        const [rowId, col] = [k.slice(0, k.lastIndexOf(":")), Number(k.slice(k.lastIndexOf(":") + 1))];
        byKey.set(k, {
            row_id: rowId,
            column_index: col,
            state: "unreviewed",
            manual_content: null,
            note: null,
            prompt_snapshot: null,
            updated_by: null,
            updated_at: "",
            comment_count: n,
        });
    }
    return { ok: true, data: [...byKey.values()] };
}

export async function listCellReviewEvents(
    db: Db,
    caller: Caller,
    cell: CellRef,
): Promise<TabularResult<CellReviewEvent[]>> {
    const loaded = await loadReviewForCaller(db, caller, false);
    if (!loaded.ok) return loaded.fail;
    const { data, error } = await db
        .from("tabular_cell_review_events")
        .select("id, action, from_state, to_state, note, content, actor_id, created_at")
        .eq("review_id", caller.reviewId)
        .eq("row_id", cell.row_id)
        .eq("column_index", cell.column_index)
        .order("created_at", { ascending: true });
    if (error) return internalFailure(error);
    const events = (data ?? []) as Omit<CellReviewEvent, "actor_name">[];
    const actorIds = [...new Set(events.map((e) => e.actor_id).filter((id): id is string => !!id))];
    const names = new Map<string, string>();
    if (actorIds.length) {
        const { data: profiles } = await db
            .from("user_profiles")
            .select("user_id, display_name")
            .in("user_id", actorIds);
        for (const p of (profiles ?? []) as { user_id: string; display_name: string | null }[]) {
            if (p.display_name) names.set(p.user_id, p.display_name);
        }
    }
    return {
        ok: true,
        data: events.map((e) => ({ ...e, actor_name: e.actor_id ? names.get(e.actor_id) ?? null : null })),
    };
}

/** What one action does to a cell's state; null means the action is refused. */
export function nextCellState(
    action: CellReviewAction,
    current: CellReviewState,
): CellReviewState | null {
    switch (action) {
        case "verify":
        case "edit":
            return "verified";
        case "unverify":
            return current === "verified" ? "unreviewed" : null;
        case "flag":
            return current === "verified" ? null : "flagged";
        case "comment":
            return current;
    }
}

export function validateCellReviewInput(input: {
    action?: unknown;
    cells?: unknown;
    note?: unknown;
    content?: unknown;
}): TabularResult<{ action: CellReviewAction; cells: CellRef[]; note: string | null; content: string | null }> {
    const action = input.action as CellReviewAction;
    if (!CELL_REVIEW_ACTIONS.includes(action)) return failure("validation", "Unknown review action");
    if (!Array.isArray(input.cells) || input.cells.length === 0)
        return failure("validation", "cells is required");
    if (input.cells.length > MAX_CELLS_PER_REVIEW_ACTION)
        return failure("validation", `At most ${MAX_CELLS_PER_REVIEW_ACTION} cells can be changed at once`);
    const cells: CellRef[] = [];
    for (const c of input.cells as CellRef[]) {
        if (!c || typeof c.row_id !== "string" || !Number.isInteger(c.column_index))
            return failure("validation", "Each cell needs row_id and column_index");
        cells.push({ row_id: c.row_id, column_index: c.column_index });
    }
    const note = typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, MAX_TEXT) : null;
    const content = typeof input.content === "string" ? input.content.slice(0, MAX_TEXT) : null;
    if (action === "comment" && !note) return failure("validation", "A comment needs text");
    if (action === "edit") {
        if (cells.length !== 1) return failure("validation", "Edit one cell at a time");
        if (content === null || !content.trim()) return failure("validation", "Edited answer cannot be empty");
    }
    return { ok: true, data: { action, cells, note, content } };
}

export type ApplyCellReviewResult = { changed: CellReview[]; skipped: CellRef[] };

export async function applyCellReviewAction(
    db: Db,
    caller: Caller,
    input: { action?: unknown; cells?: unknown; note?: unknown; content?: unknown },
): Promise<TabularResult<ApplyCellReviewResult>> {
    const parsed = validateCellReviewInput(input);
    if (!parsed.ok) return parsed;
    const { action, cells, note, content } = parsed.data;
    const loaded = await loadReviewForCaller(db, caller, true);
    if (!loaded.ok) return loaded.fail;
    const promptByColumn = new Map(loaded.columns.map((c) => [c.index, c.prompt ?? ""]));
    for (const c of cells) {
        if (!promptByColumn.has(c.column_index)) return failure("validation", "Column not found");
    }

    const rowIds = [...new Set(cells.map((c) => c.row_id))];
    const { data: rows, error: rowError } = await db
        .from("tabular_review_rows")
        .select("id")
        .eq("review_id", caller.reviewId)
        .in("id", rowIds);
    if (rowError) return internalFailure(rowError);
    if ((rows ?? []).length !== rowIds.length) return failure("not_found", "Review row not found");

    const { data: existing, error: existingError } = await db
        .from("tabular_cell_reviews")
        .select("row_id, column_index, state, manual_content, note, prompt_snapshot")
        .eq("review_id", caller.reviewId)
        .in("row_id", rowIds);
    if (existingError) return internalFailure(existingError);
    const current = new Map(
        ((existing ?? []) as (CellRef & { state: CellReviewState; manual_content: string | null; note: string | null; prompt_snapshot: string | null })[])
            .map((r) => [cellKey(r.row_id, r.column_index), r]),
    );

    const now = new Date().toISOString();
    const upserts: Record<string, unknown>[] = [];
    const events: Record<string, unknown>[] = [];
    const skipped: CellRef[] = [];
    for (const c of cells) {
        const prev = current.get(cellKey(c.row_id, c.column_index));
        const from = prev?.state ?? "unreviewed";
        const to = nextCellState(action, from);
        if (to === null) {
            skipped.push(c);
            continue;
        }
        events.push({
            review_id: caller.reviewId,
            row_id: c.row_id,
            column_index: c.column_index,
            action,
            from_state: from,
            to_state: to,
            note,
            content: action === "edit" ? content : null,
            actor_id: caller.userId,
        });
        if (action === "comment") continue;
        upserts.push({
            review_id: caller.reviewId,
            row_id: c.row_id,
            column_index: c.column_index,
            state: to,
            manual_content: action === "edit" ? content : prev?.manual_content ?? null,
            note: action === "flag" ? note : to === "flagged" ? prev?.note ?? null : null,
            // The question this verification was made against; when the column's
            // prompt later changes, the client shows the cell as stale.
            prompt_snapshot: to === "verified" ? promptByColumn.get(c.column_index) ?? "" : null,
            updated_by: caller.userId,
            updated_at: now,
        });
    }

    if (upserts.length) {
        const { error } = await db
            .from("tabular_cell_reviews")
            .upsert(upserts, { onConflict: "review_id,row_id,column_index" });
        if (error) return internalFailure(error);
    }
    if (events.length) {
        const { error } = await db.from("tabular_cell_review_events").insert(events);
        if (error) return internalFailure(error);
    }
    const listed = await listCellReviews(db, caller);
    if (!listed.ok) return listed;
    const touched = new Set(cells.map((c) => cellKey(c.row_id, c.column_index)));
    return {
        ok: true,
        data: {
            changed: listed.data.filter((r) => touched.has(cellKey(r.row_id, r.column_index))),
            skipped,
        },
    };
}
