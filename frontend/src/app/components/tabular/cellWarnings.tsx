"use client";

import { TriangleAlert } from "lucide-react";
import type { CellWarning } from "../shared/types";

const KIND_TEXT: Record<CellWarning["kind"], string> = {
    low_confidence: "Low confidence",
    quote_not_found: "Quote not found in the source",
};

export function warningLines(warnings: readonly CellWarning[]): string[] {
    return warnings.map((w) => `${KIND_TEXT[w.kind]}: ${w.detail}`);
}

/** Amber triangle in the cell corner; hover lists the reasons. */
export function CellWarningMark({ warnings }: { warnings?: CellWarning[] }) {
    if (!warnings?.length) return null;
    const text = warningLines(warnings).join("\n");
    return (
        <span
            role="img"
            aria-label={`Check this answer. ${text}`}
            title={text}
            className="absolute bottom-1 right-1.5 text-amber-500"
        >
            <TriangleAlert aria-hidden="true" className="h-3 w-3" />
        </span>
    );
}

/** The same reasons, written out, for the expanded cell and the side panel. */
export function CellWarningList({ warnings }: { warnings?: CellWarning[] }) {
    if (!warnings?.length) return null;
    return (
        <ul className="mb-2 space-y-0.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-900">
            {warningLines(warnings).map((line) => (
                <li key={line} className="flex items-start gap-1">
                    <TriangleAlert aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 text-amber-500" />
                    <span>{line}</span>
                </li>
            ))}
        </ul>
    );
}
