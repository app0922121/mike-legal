// Low-confidence signals for an extracted cell. Two independent sources:
//   - the model's own confidence ("low" plus a reason), asked for in the
//     extraction prompt;
//   - a deterministic quote check: every [[document:…||quote:…]] citation in
//     the answer is looked up in the text the model was given. A quote that is
//     not there was paraphrased, or taken from somewhere else.
// The result rides on the cell content, so a re-run replaces it.

import { quoteMatchKey } from "../../lib/cjkText";
import type { CellResult } from "./tabular.shared";

export type CellWarning = {
    kind: "low_confidence" | "quote_not_found";
    detail: string;
};

export type Citation = { documentId: string; quote: string };

const CITATION = /\[\[([^[\]]*?\|\|[^[\]]*?quote:[^\]]*?)\]\]/g;
const FRAGMENT_SPLIT = /\.{3}|…|\[\[PAGE_BREAK\]\]/;
const SOURCE_HEADER = /^Source document ID: (\S+)\n/gm;
const MAX_DETAIL = 80;

export function extractCitations(text: string): Citation[] {
    const citations: Citation[] = [];
    for (const match of text.matchAll(CITATION)) {
        const parts = match[1].split("||");
        const documentId = parts.find((p) => p.startsWith("document:"))?.slice(9).trim();
        const quoteAt = parts.findIndex((p) => p.startsWith("quote:"));
        if (!documentId || quoteAt < 0) continue;
        // The quote is the last field; a stray "||" inside it stays part of it.
        const quote = parts.slice(quoteAt).join("||").slice(6).trim();
        if (quote) citations.push({ documentId, quote });
    }
    return citations;
}

type SourceKeys = { strict: string; loose: string };

/** Split the row text (see loadRowDocumentText) into per-document match keys. */
export function sourceKeysByDocument(rowText: string): Map<string, SourceKeys> {
    const headers = [...rowText.matchAll(SOURCE_HEADER)];
    const byDocument = new Map<string, SourceKeys>();
    headers.forEach((header, i) => {
        const start = (header.index ?? 0) + header[0].length;
        const end = headers[i + 1]?.index ?? rowText.length;
        const text = rowText.slice(start, end);
        byDocument.set(header[1], {
            strict: quoteMatchKey(text),
            loose: quoteMatchKey(text, true),
        });
    });
    return byDocument;
}

export function quoteFound(citation: Citation, sources: Map<string, SourceKeys>): boolean {
    const source = sources.get(citation.documentId);
    if (!source) return false;
    const fragments = citation.quote
        .split(FRAGMENT_SPLIT)
        .map((fragment) => fragment.trim())
        .filter(Boolean);
    return fragments.length > 0 && fragments.every((fragment) =>
        source.strict.includes(quoteMatchKey(fragment)) ||
        source.loose.includes(quoteMatchKey(fragment, true)),
    );
}

const shorten = (text: string) =>
    text.length > MAX_DETAIL ? `${text.slice(0, MAX_DETAIL)}…` : text;

/** The warnings to show on a cell; empty when nothing looks off. */
export function assessCell(result: CellResult, rowText: string): CellWarning[] {
    const warnings: CellWarning[] = [];
    if (result.confidence === "low") {
        warnings.push({
            kind: "low_confidence",
            detail: shorten(result.confidence_reason?.trim() || "The model marked this answer as low confidence."),
        });
    }
    const sources = sourceKeysByDocument(rowText);
    const seen = new Set<string>();
    for (const citation of extractCitations(`${result.summary}\n${result.reasoning}`)) {
        const key = `${citation.documentId}:${citation.quote}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!quoteFound(citation, sources)) {
            warnings.push({ kind: "quote_not_found", detail: shorten(citation.quote) });
        }
    }
    return warnings;
}

/** The cell content to store: the answer plus any warnings. */
export function withWarnings(result: CellResult, rowText: string): CellResult {
    const warnings = assessCell(result, rowText);
    return warnings.length ? { ...result, warnings } : result;
}
