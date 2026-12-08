import { useState } from "react";
import { prepareStudyReview } from "../services/api.js";
import { getSessionId } from "../utils/session.js";
import VisualizationPanel from "./VisualizationPanel.jsx";

export function ScoreComparison({ before, after, total }) {
    const change = Math.round((after - before) * 100 / total);
    return (
        <div className="my-3 space-y-2 text-xs text-mist">
            {[["Before review", before], ["Follow-up", after]].map(([label, score]) => (
                <div key={label} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-2">
                    <span>{label}</span>
                    <div aria-hidden="true" className="h-2 overflow-hidden rounded bg-ink-700">
                        <div className={label === "Follow-up" ? "h-full bg-signal" : "h-full bg-glacier"}
                            style={{ width: `${100 * score / total}%` }} />
                    </div>
                    <span>{score} / {total}</span>
                </div>
            ))}
            <p className="text-chalk">{change === 0 ? "Score stayed the same" :
                `${change > 0 ? "+" : ""}${change} percentage points`} · Same concepts, fresh questions</p>
        </div>
    );
}

export default function StudyReview({ attemptId, onBegin }) {
    const [review, setReview] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    async function loadReview() {
        setLoading(true);
        setError("");
        try {
            setReview(await prepareStudyReview(attemptId, getSessionId()));
        } catch (err) {
            setError(err.message || "Could not load the review.");
        } finally {
            setLoading(false);
        }
    }
    return (
        <section className="mb-5 rounded-xl border border-glacier/30 bg-ink-950 p-4">
            <h4 className="font-semibold text-chalk">Visual review</h4>
            {review ? (
                <>
                    <p lang={review.visual.language} className="mt-2 whitespace-pre-line text-sm leading-6 text-mist">{review.visual.summary}</p>
                    <VisualizationPanel visualization={review.visual} />
                    <button type="button" onClick={() => onBegin(review.quiz)}
                        className="mt-4 rounded-lg bg-signal px-4 py-2 text-sm font-semibold text-ink-950">
                        Start follow-up quiz
                    </button>
                </>
            ) : (
                <>
                    <p className="mt-1 text-sm text-mist">Study the ideas you missed, then try fresh questions on the same concepts.</p>
                    <button type="button" onClick={loadReview} disabled={loading}
                        className="mt-3 rounded-lg bg-signal px-4 py-2 text-sm font-semibold text-ink-950 disabled:opacity-50">
                        {loading ? "Preparing your review…" : "Review missed concepts"}
                    </button>
                    {error && <p role="alert" className="mt-2 text-sm text-red-300">{error}</p>}
                </>
            )}
        </section>
    );
}
