"use client";

import { useCallback, useEffect, useState } from "react";
import type { CellReview, CellReviewAction } from "../shared/types";
import { applyCellReview, getCellReviews } from "@/app/lib/mikeApi";
import { notifyError } from "@/app/lib/userFacingError";
import { indexCellReviews, mergeCellReviews } from "./cellReview";

export type CellRef = { row_id: string; column_index: number };

export interface UseCellReviews {
    reviews: Map<string, CellReview>;
    loaded: boolean;
    reload: () => Promise<void>;
    apply: (
        action: CellReviewAction,
        cells: CellRef[],
        extra?: { note?: string; content?: string },
    ) => Promise<boolean>;
}

/** Loads and changes the human review state of a tabular review's cells. */
export function useCellReviews(reviewId: string): UseCellReviews {
    const [reviews, setReviews] = useState<Map<string, CellReview>>(() => new Map());
    const [loaded, setLoaded] = useState(false);

    const reload = useCallback(async () => {
        try {
            setReviews(indexCellReviews(await getCellReviews(reviewId)));
            setLoaded(true);
        } catch (err) {
            notifyError(err, {
                action: "load cell reviews",
                dedupeKey: `tr-cell-reviews:${reviewId}`,
            });
        }
    }, [reviewId]);

    useEffect(() => {
        let cancelled = false;
        getCellReviews(reviewId).then(
            (list) => {
                if (cancelled) return;
                setReviews(indexCellReviews(list));
                setLoaded(true);
            },
            (err) => {
                if (cancelled) return;
                notifyError(err, {
                    action: "load cell reviews",
                    dedupeKey: `tr-cell-reviews:${reviewId}`,
                });
            },
        );
        return () => {
            cancelled = true;
        };
    }, [reviewId]);

    const apply = useCallback<UseCellReviews["apply"]>(
        async (action, cells, extra) => {
            try {
                const result = await applyCellReview(reviewId, { action, cells, ...extra });
                setReviews((current) => mergeCellReviews(current, result.changed));
                return true;
            } catch (err) {
                notifyError(err, { action: `${action} this cell` });
                return false;
            }
        },
        [reviewId],
    );

    return { reviews, loaded, reload, apply };
}
