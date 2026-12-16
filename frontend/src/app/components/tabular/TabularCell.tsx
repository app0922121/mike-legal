"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AlertCircle, Check, Expand, Flag, MessageSquare } from "lucide-react";
import { CellWarningList, CellWarningMark } from "./cellWarnings";
import type { CellReview, CellReviewAction, ColumnConfig, TabularCell as TCell } from "../shared/types";
import { preprocessCitations, type ParsedCitation } from "./citation-utils";
import { getPillClass } from "./pillUtils";
import { SkeletonLine } from "../shared/TablePrimitive";
import { TRExpandedCellSurface } from "./TRExpandedCellSurface";
import { CitationPillUI } from "@mike/ui";

interface Props {
    cell: TCell;
    column?: ColumnConfig;
    closeSignal?: number;
    onExpand: () => void;
    /** The human review of this cell, if any. */
    review?: CellReview;
    /** Verified against a column question that has since changed. */
    stale?: boolean;
    /** Faded because the active review filter does not match it. */
    dimmed?: boolean;
    /** Present when the viewer may review; renders the hover actions. */
    onReview?: (action: Extract<CellReviewAction, "verify" | "unverify" | "flag">) => void;
    onCitationClick?: (
        page: number | undefined,
        quote: string,
        sheet?: string,
        cell?: string,
        documentId?: string,
    ) => void;
}

const FLAG_STYLES = {
    green: "bg-green-500",
    grey: "bg-gray-400",
    yellow: "bg-amber-400",
    red: "bg-red-500",
} as const;

function TabularCellSkeleton() {
    return (
        <div className="flex h-full items-center px-2">
            <SkeletonLine className="h-3.5 w-full" />
        </div>
    );
}

// Replace citations and pills with inline-code tokens so ReactMarkdown passes
// them through its `code` component, where we render the final UI.
function preprocessCellMarkdown(text: string): {
    processed: string;
    citations: ParsedCitation[];
    pills: string[];
} {
    const { processed: withCits, citations } = preprocessCitations(text);
    const pills: string[] = [];
    let out = withCits.replace(/\[\[([^\]]+)\]\]/g, (_, content) => {
        const idx = pills.length;
        pills.push(content);
        return `\`§p${idx}§\`\u200B`;
    });
    out = out.replace(/§(\d+)§/g, (_, idx) => `\`§c${idx}§\`\u200B`);
    return { processed: out, citations, pills };
}

function CellMarkdown({
    text,
    citations,
    pills,
    column,
    onCitationClick,
    onExpand,
    inline,
}: {
    text: string;
    citations: ParsedCitation[];
    pills: string[];
    column?: ColumnConfig;
    onCitationClick?: (
        page: number | undefined,
        quote: string,
        sheet?: string,
        cell?: string,
        documentId?: string,
    ) => void;
    onExpand: () => void;
    inline?: boolean;
}) {
    return (
        <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
                p: ({ node, ...props }) =>
                    inline ? (
                        <span {...props} />
                    ) : (
                        <p className="mb-1 last:mb-0 leading-relaxed" {...props} />
                    ),
                ul: ({ node, ...props }) => (
                    <ul className="list-disc pl-4 space-y-0.5" {...props} />
                ),
                ol: ({ node, ...props }) => (
                    <ol className="list-decimal pl-4 space-y-0.5" {...props} />
                ),
                li: ({ node, ...props }) => <li {...props} />,
                strong: ({ node, ...props }) => (
                    <strong className="font-semibold" {...props} />
                ),
                em: ({ node, ...props }) => <em className="italic" {...props} />,
                a: ({ node, href, children, ...props }) => (
                    <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:text-blue-700 underline"
                        {...props}
                    >
                        {children}
                    </a>
                ),
                code: ({ node, children, ...props }) => {
                    const t = String(children);
                    const citMatch = t.match(/^§c(\d+)§$/);
                    if (citMatch) {
                        const idx = parseInt(citMatch[1]);
                        const citation = citations[idx];
                        if (citation) {
                            return (
                                <CitationPillUI
                                    title={`${formatCitationLocation(citation)}: "${citation.quote}"`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (onCitationClick) {
                                            onCitationClick(
                                                citation.page,
                                                citation.quote,
                                                citation.sheet,
                                                citation.cell,
                                                citation.documentId,
                                            );
                                        } else {
                                            onExpand();
                                        }
                                    }}
                                    className="mx-0.5 align-super"
                                >
                                    {idx + 1}
                                </CitationPillUI>
                            );
                        }
                    }
                    const pillMatch = t.match(/^§p(\d+)§$/);
                    if (pillMatch) {
                        const content = pills[parseInt(pillMatch[1])];
                        if (content !== undefined) {
                            return (
                                <span
                                    className={`inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none ${getPillClass(content, column)}`}
                                >
                                    {content}
                                </span>
                            );
                        }
                    }
                    return (
                        <code
                            className="bg-gray-100 px-1 py-0.5 rounded text-[11px] font-mono"
                            {...props}
                        >
                            {children}
                        </code>
                    );
                },
            }}
        >
            {text}
        </ReactMarkdown>
    );
}

function formatCitationLocation(citation: ParsedCitation): string {
    if (citation.sheet && citation.cell) {
        return `${citation.sheet}!${citation.cell}`;
    }
    return `Page ${citation.page ?? 1}`;
}

function reviewBorderClass(review: CellReview | undefined, stale: boolean | undefined): string {
    if (review?.state === "verified")
        return stale ? "border-l-2 border-dashed border-emerald-500" : "border-l-2 border-emerald-500";
    if (review?.state === "flagged") return "border-l-2 border-red-500";
    return "border-l-2 border-transparent";
}

function ReviewQuickActions({
    review,
    stale,
    onReview,
}: {
    review?: CellReview;
    stale?: boolean;
    onReview?: Props["onReview"];
}) {
    const state = review?.state ?? "unreviewed";
    const commentCount = review?.comment_count ?? 0;
    return (
        <div className="absolute right-1 top-1/2 z-10 flex -translate-y-1/2 items-center gap-0.5">
            {commentCount > 0 && (
                <span className="flex items-center gap-0.5 text-[10px] text-gray-400" title={`${commentCount} comment${commentCount === 1 ? "" : "s"}`}>
                    <MessageSquare className="h-3 w-3" aria-hidden />
                    {commentCount}
                </span>
            )}
            {state === "verified" && (
                <span className="text-emerald-600" title={stale ? "Verified — the column question has changed since" : "Verified"}>
                    <Check className="h-3.5 w-3.5" aria-label={stale ? "Verified, stale" : "Verified"} />
                </span>
            )}
            {state === "flagged" && (
                <span className="text-red-500" title={review?.note ? `Flagged: ${review.note}` : "Flagged"}>
                    <Flag className="h-3.5 w-3.5" aria-label="Flagged" />
                </span>
            )}
            {onReview && state !== "verified" && (
                <button
                    type="button"
                    aria-label="Verify cell"
                    title="Verify"
                    onClick={(e) => {
                        e.stopPropagation();
                        onReview("verify");
                    }}
                    className="hidden rounded p-0.5 text-gray-400 hover:bg-emerald-50 hover:text-emerald-600 focus-visible:block focus-visible:outline focus-visible:outline-2 group-hover:block"
                >
                    <Check className="h-3.5 w-3.5" />
                </button>
            )}
            {onReview && state === "unreviewed" && (
                <button
                    type="button"
                    aria-label="Flag cell"
                    title="Flag"
                    onClick={(e) => {
                        e.stopPropagation();
                        onReview("flag");
                    }}
                    className="hidden rounded p-0.5 text-gray-400 hover:bg-red-50 hover:text-red-500 focus-visible:block focus-visible:outline focus-visible:outline-2 group-hover:block"
                >
                    <Flag className="h-3.5 w-3.5" />
                </button>
            )}
        </div>
    );
}

export function TabularCell({
    cell,
    column,
    closeSignal,
    onExpand,
    review,
    stale,
    dimmed,
    onReview,
    onCitationClick,
}: Props) {
    const [inlineExpanded, setInlineExpanded] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (closeSignal === undefined) return;
        const timeout = window.setTimeout(() => setInlineExpanded(false), 0);
        return () => window.clearTimeout(timeout);
    }, [closeSignal]);

    useEffect(() => {
        if (!inlineExpanded) return;
        function handleClickOutside(e: MouseEvent) {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node)
            ) {
                setInlineExpanded(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () =>
            document.removeEventListener("mousedown", handleClickOutside);
    }, [inlineExpanded]);

    const manual = review?.manual_content ?? null;

    if (cell.status === "generating" && !manual) {
        return <TabularCellSkeleton />;
    }

    if (cell.status === "error" && !manual) {
        return (
            <div className="h-full flex items-center justify-center text-gray-300">
                <AlertCircle className="h-4 w-4 text-red-300" />
            </div>
        );
    }

    const summary = manual ?? cell.content?.summary;
    if (!summary) {
        return <div className="h-full" />;
    }

    const { processed, citations, pills } = preprocessCellMarkdown(summary);
    // A reviewer's own answer, or one they verified, has been checked by a person.
    const showWarnings = !manual && review?.state !== "verified";

    const firstLine = processed.split("\n").find((l) => l.trim()) ?? processed;
    const collapsedDisplay = firstLine.replace(/^[-*•]\s+/, "");

    function handleCitationClickInOverlay(
        page: number | undefined,
        quote: string,
        sheet?: string,
        citationCell?: string,
        documentId?: string,
    ) {
        setInlineExpanded(false);
        onCitationClick?.(
            page,
            quote,
            sheet,
            citationCell,
            documentId,
        );
    }

    function handleSeeDetails() {
        setInlineExpanded(false);
        onExpand();
    }

    return (
        <div
            ref={containerRef}
            className={`relative h-full ${reviewBorderClass(review, stale)} ${dimmed ? "opacity-30" : ""}`}
            data-review-state={review?.state ?? "unreviewed"}
        >
            {/* Normal cell row — always visible, preserves table layout. It
                fills the row, whose height TRTable sets. */}
            <div
                className="group relative h-full px-2 flex items-center text-xs text-gray-800 leading-relaxed cursor-pointer hover:bg-gray-50 transition-colors"
                onClick={() => setInlineExpanded((v) => !v)}
            >
                {!manual && cell.content?.flag && (
                    <span
                        className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${FLAG_STYLES[cell.content.flag]}`}
                        title={cell.content.flag}
                    />
                )}
                <ReviewQuickActions review={review} stale={stale} onReview={onReview} />
                {showWarnings && <CellWarningMark warnings={cell.content?.warnings} />}
                <div className="line-clamp-1 w-full min-w-0 pr-10">
                    {manual && <span className="mr-1 text-[10px] font-medium text-gray-500">Edited</span>}
                    <CellMarkdown
                        text={collapsedDisplay}
                        citations={citations}
                        pills={pills}
                        column={column}
                        onCitationClick={onCitationClick}
                        onExpand={onExpand}
                        inline
                    />
                </div>
            </div>

            {/* Inline expanded overlay — absolutely positioned so it overlays without disrupting table layout */}
            {inlineExpanded && (
                <TRExpandedCellSurface>
                    <div className="relative p-2 pr-4 text-xs text-gray-800 leading-relaxed">
                        {!manual && cell.content?.flag && (
                            <span
                                className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${FLAG_STYLES[cell.content.flag]}`}
                                title={cell.content.flag}
                            />
                        )}
                        {showWarnings && <CellWarningList warnings={cell.content?.warnings} />}
                        {manual && (
                            <div className="mb-1 text-[10px] font-medium text-gray-500">
                                Edited by a reviewer
                            </div>
                        )}
                        <CellMarkdown
                            text={processed}
                            citations={citations}
                            pills={pills}
                            column={column}
                            onCitationClick={handleCitationClickInOverlay}
                            onExpand={handleSeeDetails}
                        />
                    </div>
                    <div className="px-2 py-1.5 flex items-center justify-end">
                        <button
                            onClick={handleSeeDetails}
                            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-700 transition-colors"
                        >
                            <Expand className="h-3 w-3" />
                            See details
                        </button>
                    </div>
                </TRExpandedCellSurface>
            )}
        </div>
    );
}
