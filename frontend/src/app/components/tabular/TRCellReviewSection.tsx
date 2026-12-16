"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Flag, Loader2, MessageSquare, Pencil, Undo2 } from "lucide-react";
import type { CellReview, CellReviewAction, CellReviewEvent, CellWarning, ColumnConfig } from "../shared/types";
import { CellWarningList } from "./cellWarnings";
import { getCellReviewEvents } from "@/app/lib/mikeApi";
import { notifyError } from "@/app/lib/userFacingError";
import { isReviewStale } from "./cellReview";

interface Props {
    reviewId: string;
    rowId: string;
    column: ColumnConfig;
    /** The model's answer, used to prefill an edit. */
    modelAnswer: string;
    review?: CellReview;
    /** Automatic checks on the model's answer (low confidence, missing quotes). */
    warnings?: CellWarning[];
    /** Absent for a viewer without edit rights: history only. */
    onApply?: (action: CellReviewAction, extra?: { note?: string; content?: string }) => Promise<boolean>;
}

const ACTION_LABEL: Record<CellReviewAction, string> = {
    verify: "verified",
    unverify: "removed verification",
    flag: "flagged",
    edit: "edited the answer",
    comment: "commented",
};

const BUTTON_CLASS =
    "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-40";

function stateText(review: CellReview | undefined, stale: boolean): { text: string; className: string } {
    if (review?.state === "verified")
        return stale
            ? { text: "Verified — the column question changed since", className: "text-amber-700" }
            : { text: "Verified", className: "text-emerald-700" };
    if (review?.state === "flagged") return { text: "Flagged", className: "text-red-600" };
    return { text: "Not reviewed", className: "text-gray-500" };
}

/** Verify / flag / edit / comment for one cell, plus its review history. */
export function TRCellReviewSection({ reviewId, rowId, column, modelAnswer, review, warnings, onApply }: Props) {
    const [events, setEvents] = useState<CellReviewEvent[]>([]);
    const [busy, setBusy] = useState(false);
    const [mode, setMode] = useState<"idle" | "flag" | "edit">("idle");
    const [draft, setDraft] = useState("");
    const [comment, setComment] = useState("");

    const loadEvents = useCallback(async () => {
        try {
            setEvents(await getCellReviewEvents(reviewId, rowId, column.index));
        } catch (err) {
            notifyError(err, { action: "load this cell's review history", dedupeKey: `tr-cell-events:${reviewId}` });
        }
    }, [reviewId, rowId, column.index]);

    // The parent keys this section by cell, so drafts reset when the cell changes.
    useEffect(() => {
        let cancelled = false;
        getCellReviewEvents(reviewId, rowId, column.index).then(
            (list) => {
                if (!cancelled) setEvents(list);
            },
            (err) => {
                if (!cancelled)
                    notifyError(err, { action: "load this cell's review history", dedupeKey: `tr-cell-events:${reviewId}` });
            },
        );
        return () => {
            cancelled = true;
        };
    }, [reviewId, rowId, column.index]);

    async function run(action: CellReviewAction, extra?: { note?: string; content?: string }) {
        if (!onApply) return;
        setBusy(true);
        try {
            if (await onApply(action, extra)) {
                setMode("idle");
                setDraft("");
                if (action === "comment") setComment("");
                await loadEvents();
            }
        } finally {
            setBusy(false);
        }
    }

    const state = review?.state ?? "unreviewed";
    const stale = isReviewStale(review, column);
    const status = stateText(review, stale);

    return (
        <section aria-label="Cell review" className="mb-4">
            <div className="mb-2 flex items-center justify-between">
                <div className="text-xs font-medium text-gray-900">Review</div>
                <div className={`text-xs ${status.className}`}>{status.text}</div>
            </div>
            {!review?.manual_content && <CellWarningList warnings={warnings} />}
            {review?.manual_content && (
                <div className="mb-2 rounded-md bg-emerald-50/70 p-2">
                    <div className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-800">
                        Reviewer&apos;s answer (replaces the model&apos;s in the table and export)
                    </div>
                    <p className="whitespace-pre-wrap break-words text-xs text-gray-800">{review.manual_content}</p>
                </div>
            )}
            {review?.state === "flagged" && review.note && (
                <p className="mb-2 whitespace-pre-wrap break-words text-xs text-red-700">{review.note}</p>
            )}
            {onApply && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                    {state !== "verified" || stale ? (
                        <button type="button" disabled={busy} onClick={() => void run("verify")} className={`${BUTTON_CLASS} bg-emerald-600 text-white hover:bg-emerald-700`}>
                            <Check aria-hidden="true" className="h-3.5 w-3.5" />
                            {stale ? "Verify again" : "Verify"}
                        </button>
                    ) : (
                        <button type="button" disabled={busy} onClick={() => void run("unverify")} className={`${BUTTON_CLASS} text-gray-700 hover:bg-gray-100`}>
                            <Undo2 aria-hidden="true" className="h-3.5 w-3.5" />
                            Unverify
                        </button>
                    )}
                    {state !== "verified" && (
                        <button type="button" disabled={busy} aria-pressed={mode === "flag"} onClick={() => setMode(mode === "flag" ? "idle" : "flag")} className={`${BUTTON_CLASS} text-red-600 hover:bg-red-50`}>
                            <Flag aria-hidden="true" className="h-3.5 w-3.5" />
                            Flag
                        </button>
                    )}
                    <button
                        type="button"
                        disabled={busy}
                        aria-pressed={mode === "edit"}
                        onClick={() => {
                            setDraft(review?.manual_content ?? modelAnswer);
                            setMode(mode === "edit" ? "idle" : "edit");
                        }}
                        className={`${BUTTON_CLASS} text-gray-700 hover:bg-gray-100`}
                    >
                        <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                        Edit answer
                    </button>
                    {busy && <Loader2 aria-label="Saving" className="h-3.5 w-3.5 animate-spin self-center text-gray-400" />}
                </div>
            )}
            {mode !== "idle" && onApply && (
                <form
                    className="mb-2"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void run(mode, mode === "flag" ? { note: draft } : { content: draft });
                    }}
                >
                    <label className="sr-only" htmlFor="tr-review-draft">
                        {mode === "flag" ? "What is wrong" : "Corrected answer"}
                    </label>
                    <textarea
                        id="tr-review-draft"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        rows={mode === "edit" ? 5 : 2}
                        placeholder={mode === "flag" ? "What is wrong with this answer? (optional)" : "Your answer"}
                        className="w-full resize-y rounded-md border border-gray-200 bg-white/80 p-2 text-xs text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
                    />
                    <div className="mt-1 flex justify-end gap-1.5">
                        <button type="button" onClick={() => setMode("idle")} className={`${BUTTON_CLASS} text-gray-600 hover:bg-gray-100`}>
                            Cancel
                        </button>
                        <button type="submit" disabled={busy || (mode === "edit" && !draft.trim())} className={`${BUTTON_CLASS} bg-gray-900 text-white hover:bg-gray-800`}>
                            {mode === "flag" ? "Flag" : "Save and verify"}
                        </button>
                    </div>
                </form>
            )}
            {events.length > 0 && (
                <ol aria-label="Review history" className="mb-2 space-y-1.5 border-l border-gray-200 pl-2">
                    {events.map((e) => (
                        <li key={e.id} className="text-xs text-gray-600">
                            <span className="font-medium text-gray-800">{e.actor_name ?? "Someone"}</span>{" "}
                            {ACTION_LABEL[e.action]}
                            <span className="text-gray-400"> · {new Date(e.created_at).toLocaleString()}</span>
                            {e.note && <p className="whitespace-pre-wrap break-words text-gray-700">{e.note}</p>}
                        </li>
                    ))}
                </ol>
            )}
            {onApply && (
                <form
                    className="flex items-end gap-1.5"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (comment.trim()) void run("comment", { note: comment });
                    }}
                >
                    <label className="sr-only" htmlFor="tr-review-comment">
                        Add a comment
                    </label>
                    <textarea
                        id="tr-review-comment"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        rows={1}
                        placeholder="Add a comment"
                        className="min-h-7 flex-1 resize-y rounded-md border border-gray-200 bg-white/80 px-2 py-1 text-xs text-gray-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
                    />
                    <button type="submit" aria-label="Post comment" disabled={busy || !comment.trim()} className={`${BUTTON_CLASS} text-gray-600 hover:bg-gray-100`}>
                        <MessageSquare aria-hidden="true" className="h-3.5 w-3.5" />
                    </button>
                </form>
            )}
        </section>
    );
}
