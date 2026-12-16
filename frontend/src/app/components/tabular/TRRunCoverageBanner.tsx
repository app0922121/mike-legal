"use client";

import { Play } from "lucide-react";
import { sampleAwaitingFullRun, type RunCoverage } from "./sampleRun";

interface Props {
    coverage: RunCoverage;
    onRunRemaining: () => void;
    disabled?: boolean;
}

/**
 * Shown under the toolbar once part of the table has results: after a sample
 * run ("run the other N rows"), or when some columns are not finished on
 * every row (a new column, failed cells).
 */
export function TRRunCoverageBanner({ coverage, onRunRemaining, disabled }: Props) {
    const { startedRowIds, untouchedRowIds, unfinishedColumns } = coverage;
    if (startedRowIds.length === 0 || unfinishedColumns.length === 0) return null;
    const awaiting = sampleAwaitingFullRun(coverage);
    const names = unfinishedColumns.map((column) => column.name).join(", ");
    return (
        <div
            role="status"
            className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-amber-100 bg-amber-50/70 px-4 py-1.5 text-xs text-amber-900"
        >
            <span>
                {awaiting
                    ? `Sample results are in for ${startedRowIds.length} ${startedRowIds.length === 1 ? "row" : "rows"}. If they look right, run the other ${untouchedRowIds.length}.`
                    : `Not run on every row: ${names}.`}
            </span>
            <button
                type="button"
                onClick={onRunRemaining}
                disabled={disabled}
                className="ml-auto inline-flex h-6 items-center gap-1 rounded-full border border-amber-300 bg-white px-2.5 font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
            >
                <Play aria-hidden="true" className="h-3 w-3" />
                {awaiting ? `Run remaining ${untouchedRowIds.length}` : "Run"}
            </button>
        </div>
    );
}
