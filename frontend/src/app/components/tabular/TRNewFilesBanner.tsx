"use client";

import { FilePlus2 } from "lucide-react";
import type { Document } from "../shared/types";

interface Props {
    files: Document[];
    onAddAndRun: () => void;
    busy?: boolean;
}

/**
 * Project files that this review does not include. Never added on its own:
 * some reviews cover a chosen few files on purpose.
 */
export function TRNewFilesBanner({ files, onAddAndRun, busy }: Props) {
    if (files.length === 0) return null;
    const names = files.map((f) => f.filename).join(", ");
    return (
        <div
            role="status"
            className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-blue-100 bg-blue-50/60 px-4 py-1.5 text-xs text-blue-900"
        >
            <span title={names}>
                {files.length === 1
                    ? `1 project file is not in this review: ${files[0].filename}`
                    : `${files.length} project files are not in this review.`}
            </span>
            <button
                type="button"
                onClick={onAddAndRun}
                disabled={busy}
                className="ml-auto inline-flex h-6 items-center gap-1 rounded-full border border-blue-300 bg-white px-2.5 font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-50"
            >
                <FilePlus2 aria-hidden="true" className="h-3 w-3" />
                Add and run new rows
            </button>
        </div>
    );
}
