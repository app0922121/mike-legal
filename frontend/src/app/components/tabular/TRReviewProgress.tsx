"use client";

import { CheckCheck } from "lucide-react";
import { CELL_REVIEW_FILTERS, type CellReviewFilter, type ReviewProgress } from "./cellReview";

interface Props {
    progress: ReviewProgress;
    filter: CellReviewFilter;
    onFilterChange: (filter: CellReviewFilter) => void;
}

/** "Reviewed x/y" plus the review-status filter shown in the table toolbar. */
export function TRReviewProgress({ progress, filter, onFilterChange }: Props) {
    const reviewed = progress.verified + progress.flagged;
    const pct = progress.total ? Math.round((reviewed / progress.total) * 100) : 0;
    return (
        <div className="flex h-7 items-center gap-2 text-xs text-gray-600">
            <span
                className="flex items-center gap-1 whitespace-nowrap"
                title={`${progress.verified} verified, ${progress.flagged} flagged, ${progress.unreviewed} unreviewed${progress.stale ? `, ${progress.stale} stale` : ""}`}
            >
                <CheckCheck aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
                Reviewed {reviewed}/{progress.total}
                <span
                    role="progressbar"
                    aria-label="Review progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    className="ml-1 inline-block h-1 w-12 overflow-hidden rounded-full bg-gray-200"
                >
                    <span className="block h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                </span>
            </span>
            {progress.flagged > 0 && (
                <span className="whitespace-nowrap text-red-600">{progress.flagged} flagged</span>
            )}
            {progress.stale > 0 && (
                <span className="whitespace-nowrap text-amber-600">{progress.stale} stale</span>
            )}
            <label className="sr-only" htmlFor="tr-review-filter">
                Show cells
            </label>
            <select
                id="tr-review-filter"
                value={filter}
                onChange={(e) => onFilterChange(e.target.value as CellReviewFilter)}
                className="h-7 rounded-md border border-gray-200 bg-white/70 px-1.5 text-xs text-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
            >
                {CELL_REVIEW_FILTERS.map((f) => (
                    <option key={f.value} value={f.value}>
                        {f.label}
                    </option>
                ))}
            </select>
        </div>
    );
}
