import { useEffect, useState } from "react";
import { clearHistory, getProgress } from "../services/api.js";
import { getSessionId } from "../utils/session.js";
import { DIAGRAM_PRACTICE_ENABLED } from "../config/features.js";

function StatCard({ label, value }) {
    return (
        <div className="rounded-xl border border-line bg-ink-800 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-faint">
                {label}
            </p>
            <p className="mt-1 text-xl font-semibold text-chalk">{value}</p>
        </div>
    );
}

function formatDate(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
    });
}

function ProgressModal({ open, onClose, onRetryPractice, onOpenQuiz }) {
    const [status, setStatus] = useState("idle");
    const [progress, setProgress] = useState(null);
    const [error, setError] = useState("");
    const [confirmClear, setConfirmClear] = useState(false);
    const [clearing, setClearing] = useState(false);
    const [clearError, setClearError] = useState("");

    useEffect(() => {
        if (!open) return undefined;

        let cancelled = false;

        // eslint-disable-next-line react-hooks/set-state-in-effect
        setStatus("loading");
        setError("");
        setConfirmClear(false);
        setClearError("");

        getProgress(getSessionId())
            .then((data) => {
                if (!cancelled) {
                    setProgress(data);
                    setStatus("ready");
                }
            })
            .catch((err) => {
                if (!cancelled) {
                    setError(err.message || "Failed to load progress");
                    setStatus("error");
                }
            });

        return () => {
            cancelled = true;
        };
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                onClose();
            }
        };

        document.addEventListener("keydown", handleKeyDown);

        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    const practiceTotal = progress?.practice?.totalConnections || 0;
    const hasAnyHistory =
        (progress?.totalAttempts || 0) > 0 || practiceTotal > 0;
    const hasVisibleHistory =
        (progress?.totalAttempts || 0) > 0 ||
        (DIAGRAM_PRACTICE_ENABLED && practiceTotal > 0);

    const retry = () => {
        setStatus("loading");
        setError("");

        getProgress(getSessionId())
            .then((data) => {
                setProgress(data);
                setStatus("ready");
            })
            .catch((err) => {
                setError(err.message || "Failed to load progress");
                setStatus("error");
            });
    };

    const handleClearHistory = async () => {
        if (clearing) return;

        setClearing(true);
        setClearError("");

        try {
            await clearHistory(getSessionId());
        } catch (err) {
            setClearError(err.message || "Failed to clear history");
            setClearing(false);
            return;
        }

        setConfirmClear(false);
        setStatus("loading");

        try {
            const data = await getProgress(getSessionId());
            setProgress(data);
            setStatus("ready");
        } catch (err) {
            setError(err.message || "Failed to load progress");
            setStatus("error");
        } finally {
            setClearing(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="progress-title"
        >
            <button
                type="button"
                aria-label="Close progress"
                onClick={onClose}
                className="absolute inset-0 cursor-default bg-ink-950/80"
            />

            <div className="relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-ink-900 shadow-2xl">
                <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line bg-ink-900 px-5 py-4">
                    <div>
                        <h2
                            id="progress-title"
                            className="text-lg font-semibold text-chalk"
                        >
                            Your progress
                        </h2>
                        <p className="mt-0.5 text-xs text-faint">
                            {DIAGRAM_PRACTICE_ENABLED
                                ? "Quiz attempts and diagram practice from this browser session"
                                : "Quiz attempts from this browser session"}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close progress"
                        title="Close"
                        className="rounded-md p-1 text-faint transition hover:bg-ink-700 hover:text-signal"
                    >
                        <svg
                            className="h-5 w-5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M6 18L18 6M6 6l12 12"
                            />
                        </svg>
                    </button>
                </header>

                <div className="p-5">
                    {status === "loading" && (
                        <div className="space-y-3" aria-live="polite">
                            <div className="grid grid-cols-2 gap-3">
                                {[0, 1, 2, 3].map((item) => (
                                    <div
                                        key={item}
                                        className="h-20 animate-pulse rounded-xl bg-ink-800"
                                    />
                                ))}
                            </div>
                            <div className="h-28 animate-pulse rounded-xl bg-ink-800" />
                        </div>
                    )}

                    {status === "error" && (
                        <div aria-live="polite">
                            <p className="rounded-lg bg-red-950/40 p-3 text-sm text-red-300">
                                {error}
                            </p>
                            <button
                                type="button"
                                onClick={retry}
                                className="mt-3 rounded-lg bg-signal px-3 py-1.5 text-xs font-semibold text-ink-950 transition hover:bg-signal-dim"
                            >
                                Try again
                            </button>
                        </div>
                    )}

                    {status === "ready" && progress && (
                        <>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <StatCard
                                    label="Quizzes taken"
                                    value={progress.totalAttempts}
                                />
                                <StatCard
                                    label="Average"
                                    value={`${progress.averagePercent}%`}
                                />
                                <StatCard
                                    label="Best score"
                                    value={`${progress.bestPercent}%`}
                                />
                                <StatCard
                                    label="Topics"
                                    value={progress.topics?.length || 0}
                                />
                            </div>

                            {DIAGRAM_PRACTICE_ENABLED && progress.practice && (
                                <section className="mt-6">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">
                                            Diagram practice
                                        </h3>
                                        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                                            {progress.practice
                                                .totalConnections || 0}{" "}
                                            attempt
                                            {progress.practice
                                                .totalConnections === 1
                                                ? ""
                                                : "s"}
                                        </span>
                                    </div>

                                    {progress.practice.totalConnections >
                                    0 ? (
                                        <>
                                            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                                <StatCard
                                                    label="Attempts"
                                                    value={
                                                        progress.practice
                                                            .totalConnections
                                                    }
                                                />
                                                <StatCard
                                                    label="First try"
                                                    value={`${progress.practice.firstTryPercent}%`}
                                                />
                                                <StatCard
                                                    label="Hints"
                                                    value={
                                                        progress.practice
                                                            .hintUses
                                                    }
                                                />
                                                <StatCard
                                                    label="To retry"
                                                    value={
                                                        progress.practice
                                                            .missedConnections
                                                            ?.length || 0
                                                    }
                                                />
                                            </div>

                                            {progress.practice
                                                .missedConnections?.length >
                                            0 ? (
                                                <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div>
                                                            <p className="text-xs font-semibold text-amber-100">
                                                                Connections
                                                                still to
                                                                rebuild
                                                            </p>
                                                            <p className="mt-0.5 text-[11px] leading-5 text-amber-200/70">
                                                                Missed or
                                                                answered with
                                                                a hint. Reopen
                                                                the exercise
                                                                and try the
                                                                connection
                                                                again.
                                                            </p>
                                                        </div>
                                                        {typeof onRetryPractice ===
                                                            "function" && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    onRetryPractice(
                                                                        progress
                                                                            .practice
                                                                            .missedConnections[0]
                                                                    )
                                                                }
                                                                className="rounded-lg bg-signal px-3 py-1.5 text-xs font-semibold text-ink-950 transition hover:bg-signal-dim"
                                                            >
                                                                Retry missed
                                                                connections
                                                            </button>
                                                        )}
                                                    </div>

                                                    <div className="mt-2 space-y-1.5">
                                                        {progress.practice.missedConnections.map(
                                                            (item) => (
                                                                <div
                                                                    key={
                                                                        item.key
                                                                    }
                                                                    className="flex items-center justify-between gap-2 rounded-lg border border-line/70 bg-ink-900/60 px-3 py-2"
                                                                >
                                                                    <div className="min-w-0">
                                                                        <p className="truncate text-xs text-mist">
                                                                            {
                                                                                item.fromLabel
                                                                            }{" "}
                                                                            <span className="text-faint">
                                                                                →
                                                                            </span>{" "}
                                                                            {item.label ||
                                                                                "next step"}{" "}
                                                                            <span className="text-faint">
                                                                                → ?
                                                                            </span>
                                                                        </p>
                                                                        <p className="truncate text-[10px] text-faint">
                                                                            {item.exerciseTitle ||
                                                                                item.topic}
                                                                            {item.usedHint
                                                                                ? " · hint used"
                                                                                : ""}
                                                                            {" · "}
                                                                            {
                                                                                item.attempts
                                                                            }{" "}
                                                                            attempt
                                                                            {item.attempts ===
                                                                            1
                                                                                ? ""
                                                                                : "s"}
                                                                        </p>
                                                                    </div>
                                                                    {typeof onRetryPractice ===
                                                                        "function" && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                onRetryPractice(
                                                                                    item
                                                                                )
                                                                            }
                                                                            className="shrink-0 rounded-md border border-amber-400/30 px-2 py-1 text-[10px] font-semibold text-amber-200 transition hover:bg-amber-400/10"
                                                                        >
                                                                            Retry
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )
                                                        )}
                                                    </div>
                                                </div>
                                            ) : (
                                                <p className="mt-2 text-xs text-signal/80">
                                                    Every practised connection
                                                    is correct. Keep it up.
                                                </p>
                                            )}
                                        </>
                                    ) : (
                                        <div className="mt-2 rounded-xl border border-dashed border-line bg-ink-800 p-4 text-center">
                                            <p className="text-sm font-medium text-chalk">
                                                No diagram practice yet
                                            </p>
                                            <p className="mt-1 text-xs leading-5 text-faint">
                                                Open a flowchart or state
                                                diagram and choose{" "}
                                                <span className="text-mist">
                                                    Practise
                                                </span>{" "}
                                                to rebuild one connection from
                                                memory.
                                            </p>
                                        </div>
                                    )}
                                </section>
                            )}

                            {!hasVisibleHistory && (
                                <div className="mt-5 rounded-xl border border-dashed border-line bg-ink-800 p-6 text-center">
                                    <p className="text-sm font-medium text-chalk">
                                        No attempts yet
                                    </p>
                                    <p className="mt-1 text-xs leading-5 text-faint">
                                        Open an explanation and choose{" "}
                                        <span className="text-mist">
                                            Quiz me
                                        </span>{" "}
                                        for a quiz
                                        {DIAGRAM_PRACTICE_ENABLED
                                            ? ", or open a flowchart or state diagram and choose "
                                            : "."}
                                        {DIAGRAM_PRACTICE_ENABLED && (
                                            <>
                                                <span className="text-mist">
                                                    Practise
                                                </span>{" "}
                                                to rebuild a connection from
                                                memory.
                                            </>
                                        )}
                                    </p>
                                </div>
                            )}

                            {progress.weakConcepts?.length > 0 && (
                                <section className="mt-6">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">
                                        Needs practice
                                    </h3>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {progress.weakConcepts.map(
                                            (concept) => (
                                                <span
                                                    key={concept.concept}
                                                    className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-200"
                                                >
                                                    {concept.concept}
                                                    <span className="ml-1 text-amber-300/60">
                                                        {concept.accuracy}%
                                                    </span>
                                                </span>
                                            )
                                        )}
                                    </div>
                                </section>
                            )}

                            {progress.topics?.length > 0 && (
                                <section className="mt-6">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">
                                        Topics
                                    </h3>
                                    <div className="mt-2 space-y-1.5">
                                        {progress.topics.map((topic) => (
                                            <div
                                                key={topic.topic}
                                                className="flex items-center justify-between gap-3 rounded-lg bg-ink-800 px-3 py-2"
                                            >
                                                <span className="min-w-0 truncate text-sm text-mist">
                                                    {topic.topic}
                                                </span>
                                                <span className="shrink-0 text-xs text-faint">
                                                    {topic.attempts} quiz
                                                    {topic.attempts === 1
                                                        ? ""
                                                        : "zes"}{" "}
                                                    · {topic.averagePercent}%
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {progress.recent?.length > 0 && (
                                <section className="mt-6">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">
                                        Recent attempts
                                    </h3>
                                    <div className="mt-2 space-y-1.5">
                                        {progress.recent.map((attempt) => {
                                            const percent = attempt.total
                                                ? Math.round(
                                                      (attempt.score /
                                                          attempt.total) *
                                                          100
                                                  )
                                                : 0;
                                            const canOpen =
                                                typeof onOpenQuiz ===
                                                    "function" &&
                                                Boolean(attempt.threadId);

                                            return (
                                                <button
                                                    key={attempt.attemptId}
                                                    type="button"
                                                    disabled={!canOpen}
                                                    onClick={() =>
                                                        onOpenQuiz(attempt)
                                                    }
                                                    title={
                                                        canOpen
                                                            ? "Open this stored quiz"
                                                            : undefined
                                                    }
                                                    className={`flex w-full items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-left transition ${
                                                        canOpen
                                                            ? "hover:border-signal/40 hover:bg-ink-800"
                                                            : "disabled:cursor-default"
                                                    }`}
                                                >
                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm text-mist">
                                                            {attempt.quizTitle ||
                                                                "Quiz"}
                                                        </p>
                                                        <p className="text-[11px] text-faint">
                                                            {attempt.topic}
                                                            {attempt.topic &&
                                                            formatDate(
                                                                attempt.createdAt
                                                            )
                                                                ? " · "
                                                                : ""}
                                                            {formatDate(
                                                                attempt.createdAt
                                                            )}
                                                        </p>
                                                        {attempt.baselineScore !==
                                                            null &&
                                                            attempt.baselineScore !==
                                                                undefined && (
                                                                <p className="text-[11px] text-glacier">
                                                                    Review
                                                                    follow-up ·
                                                                    was{" "}
                                                                    {
                                                                        attempt.baselineScore
                                                                    }
                                                                    /
                                                                    {
                                                                        attempt.total
                                                                    }
                                                                </p>
                                                            )}
                                                    </div>
                                                    <span
                                                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                                            percent >= 80
                                                                ? "bg-signal/10 text-signal"
                                                                : percent >= 50
                                                                  ? "bg-amber-500/10 text-amber-300"
                                                                  : "bg-red-500/10 text-red-300"
                                                        }`}
                                                    >
                                                        {attempt.score}/
                                                        {attempt.total}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </section>
                            )}
                        </>
                    )}

                    {status === "ready" && progress && hasAnyHistory && (
                        <section className="mt-6 rounded-xl border border-line bg-ink-800/60 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-mist">
                                        Clear history
                                    </p>
                                    <p className="mt-0.5 text-[11px] leading-5 text-faint">
                                        Remove quiz and diagram practice
                                        history for this browser session.
                                    </p>
                                </div>

                                {!confirmClear && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setClearError("");
                                            setConfirmClear(true);
                                        }}
                                        className="rounded-lg border border-red-400/30 px-3 py-1.5 text-xs text-red-200 transition hover:bg-red-500/10"
                                    >
                                        Clear history
                                    </button>
                                )}
                            </div>

                            {confirmClear && (
                                <div className="mt-3 rounded-lg border border-red-400/25 bg-red-500/10 p-3">
                                    <p className="text-xs leading-5 text-red-100">
                                        This cannot be undone. Quiz attempts,
                                        scores, and diagram practice attempts
                                        for this session will be deleted.
                                    </p>

                                    {clearError && (
                                        <p
                                            className="mt-2 rounded-md bg-red-950/40 px-2 py-1.5 text-[11px] text-red-200"
                                            aria-live="polite"
                                        >
                                            {clearError}
                                        </p>
                                    )}

                                    <div className="mt-3 flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={handleClearHistory}
                                            disabled={clearing}
                                            className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {clearing
                                                ? "Clearing..."
                                                : "Yes, clear history"}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setConfirmClear(false);
                                                setClearError("");
                                            }}
                                            disabled={clearing}
                                            className="rounded-lg border border-line px-3 py-1.5 text-xs text-mist transition hover:border-line-bright hover:text-chalk disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                    <p className="mt-6 text-[10px] leading-4 text-faint">
                        Progress is anonymous and stored for this browser
                        session only. It is not linked to an account.
                    </p>
                </div>
            </div>
        </div>
    );
}

export default ProgressModal;
