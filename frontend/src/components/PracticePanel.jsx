import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    createPractice,
    getPractice,
    getProgress,
    submitPracticeAttempt,
} from "../services/api.js";
import { getSessionId } from "../utils/session.js";

const OPTION_LETTERS = ["A", "B", "C", "D"];

function splitEvidence(excerpt, evidence) {
    const text = String(excerpt || "");
    const needle = String(evidence || "");

    if (!text) {
        return null;
    }

    const index = needle ? text.indexOf(needle) : -1;

    if (index === -1) {
        return { before: text, match: "", after: "" };
    }

    return {
        before: text.slice(0, index),
        match: needle,
        after: text.slice(index + needle.length),
    };
}

function EvidenceNote({ excerpt, evidence }) {
    const parts = splitEvidence(excerpt, evidence);

    if (!parts) {
        return null;
    }

    return (
        <div className="mt-3 rounded-xl border border-glacier/20 bg-glacier/5 px-3 py-2.5">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-glacier/70">
                From your notes
            </p>
            <p className="mt-1 text-xs leading-6 text-mist">
                {parts.before}
                {parts.match && (
                    <mark className="rounded bg-signal/20 px-0.5 text-signal">
                        {parts.match}
                    </mark>
                )}
                {parts.after}
            </p>
        </div>
    );
}

function PracticePanel({
    threadId,
    messageIndex,
    exerciseId = null,
    onFocusChange,
    onClose,
}) {
    const [status, setStatus] = useState("loading");
    const [exercise, setExercise] = useState(null);
    const [error, setError] = useState("");
    const [currentIndex, setCurrentIndex] = useState(0);
    const [selectedId, setSelectedId] = useState(null);
    const [usedHint, setUsedHint] = useState(false);
    const [hintVisible, setHintVisible] = useState(false);
    const [result, setResult] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [finished, setFinished] = useState(false);
    const [retryIds, setRetryIds] = useState(null);
    const [progress, setProgress] = useState(null);
    const [round, setRound] = useState([]);
    const requestRef = useRef(0);

    const connections = exercise?.connections || [];
    const connection = connections[currentIndex] || null;
    const total = connections.length;
    const missedExercise = progress?.missedConnections?.some(
        (item) => item.exerciseId === exercise?.exerciseId
    );
    const roundMissed = useMemo(() => {
        // Keep the latest result per connection. A correct retry clears the
        // connection from the retry list even though it was not first try.
        const latest = new Map();

        for (const item of round) {
            latest.set(item.connectionId, item);
        }

        return [...latest.values()].filter(
            (item) => !item.correct || item.usedHint
        );
    }, [round]);

    const refreshProgress = useCallback(async () => {
        try {
            const data = await getProgress(getSessionId());
            setProgress(data.practice || null);
        } catch {
            // Progress is helpful, but it should never block an exercise.
        }
    }, []);

    useEffect(() => {
        const requestId = ++requestRef.current;
        let cancelled = false;

        // eslint-disable-next-line react-hooks/set-state-in-effect
        setStatus("loading");
        setError("");

        const request = exerciseId
            ? getPractice(exerciseId)
            : createPractice({
                  threadId,
                  messageIndex,
                  sessionId: getSessionId(),
              });

        request
            .then((data) => {
                if (cancelled || requestRef.current !== requestId) return;

                if (!data.practice?.connections?.length) {
                    throw new Error(
                        "This diagram does not have a connection that can be practised yet."
                    );
                }

                setExercise(data.practice);
                setStatus("ready");
                setCurrentIndex(0);
                setFinished(false);
                setRetryIds(null);
                setRound([]);
            })
            .catch((err) => {
                if (cancelled || requestRef.current !== requestId) return;

                setError(
                    err.message ||
                        "The diagram practice could not be prepared."
                );
                setStatus("error");
            });

        refreshProgress();

        return () => {
            cancelled = true;
        };
    }, [threadId, messageIndex, exerciseId, refreshProgress]);

    useEffect(() => {
        if (!exercise || !connection || finished) return;

        onFocusChange({
            maskedNodeIds: exercise.maskedNodeIds || [],
            highlightIds: connection.fromId ? [connection.fromId] : [],
        });
    }, [exercise, connection, finished, onFocusChange]);

    useEffect(() => {
        return () => {
            onFocusChange(null);
        };
    }, [onFocusChange]);

    const resetConnection = () => {
        setSelectedId(null);
        setUsedHint(false);
        setHintVisible(false);
        setResult(null);
        setError("");
    };

    const focusOnConnection = (target) => {
        if (!target) {
            onFocusChange(null);
            return;
        }

        onFocusChange({
            maskedNodeIds: exercise?.maskedNodeIds || [],
            highlightIds: target.fromId ? [target.fromId] : [],
        });
    };

    const handleSubmit = async () => {
        if (
            !exercise ||
            !connection ||
            !selectedId ||
            submitting ||
            result
        ) {
            return;
        }

        setSubmitting(true);
        setError("");

        try {
            const data = await submitPracticeAttempt(exercise.exerciseId, {
                sessionId: getSessionId(),
                selectedOptionId: selectedId,
                connectionId: connection.id,
                usedHint,
            });

            setResult(data);
            setRound((current) => [
                ...current.filter(
                    (item) => item.connectionId !== connection.id
                ),
                {
                    connectionId: connection.id,
                    correct: data.correct,
                    usedHint: data.usedHint,
                    firstTry: data.firstTry,
                },
            ]);
            onFocusChange({
                maskedNodeIds: [],
                highlightIds: [
                    connection.fromId,
                    data.correctOptionId,
                ].filter(Boolean),
            });
            refreshProgress();
        } catch (err) {
            setError(err.message || "The answer could not be checked.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleNext = () => {
        for (
            let nextIndex = currentIndex + 1;
            nextIndex < connections.length;
            nextIndex += 1
        ) {
            if (
                !retryIds ||
                retryIds.includes(connections[nextIndex].id)
            ) {
                setCurrentIndex(nextIndex);
                resetConnection();
                return;
            }
        }

        setFinished(true);
        onFocusChange(null);
    };

    const handleRetry = () => {
        setFinished(false);
        resetConnection();
        focusOnConnection(connection);
    };

    const handleRetryMissed = () => {
        const missedIds = roundMissed.map(
            (item) => item.connectionId
        );

        if (!missedIds.length) return;

        const firstIndex = connections.findIndex((item) =>
            missedIds.includes(item.id)
        );

        setRetryIds(missedIds);
        setCurrentIndex(firstIndex >= 0 ? firstIndex : 0);
        setRound([]);
        setFinished(false);
        resetConnection();
        focusOnConnection(connections[firstIndex >= 0 ? firstIndex : 0]);
    };

    const handleRestart = () => {
        setFinished(false);
        setRetryIds(null);
        setCurrentIndex(0);
        setRound([]);
        resetConnection();
        focusOnConnection(connections[0]);
    };

    if (status === "loading") {
        return (
            <div
                className="mt-4 rounded-xl border border-line bg-ink-800/50 p-4"
                aria-live="polite"
            >
                <div className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line-bright border-t-signal" />
                    <p className="text-sm text-mist">
                        Preparing the missing connection...
                    </p>
                </div>
                <div className="mt-3 h-16 animate-pulse rounded-lg bg-ink-800" />
            </div>
        );
    }

    if (status === "error") {
        return (
            <div
                className="mt-4 rounded-xl border border-red-400/25 bg-red-500/10 p-4"
                aria-live="polite"
            >
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-sm font-medium text-red-200">
                            Practice is not available for this diagram
                        </p>
                        <p className="mt-1 text-xs leading-5 text-red-200/80">
                            {error}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md border border-red-400/30 px-2 py-1 text-xs text-red-200 transition hover:bg-red-500/20"
                    >
                        Close
                    </button>
                </div>
            </div>
        );
    }

    if (finished) {
        const firstTry = round.filter((item) => item.firstTry).length;
        // A retry round only contains the connections that were missed, so
        // count what was played. Fall back to the exercise total if local
        // round state was lost so the card never reads "0 of 0".
        const roundTotal = round.length || total;

        return (
            <section
                className="mt-4 overflow-hidden rounded-xl border border-line bg-ink-900"
                aria-live="polite"
            >
                <header className="border-b border-line px-4 py-3">
                    <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-signal">
                        Practice complete
                    </p>
                    <h4 className="mt-1 text-sm font-semibold text-chalk">
                        {firstTry} of {roundTotal} correct on the first try
                    </h4>
                </header>

                <div className="p-4">
                    <p className="text-xs leading-6 text-mist">
                        {roundMissed.length === 0
                            ? "Every connection is correct. Your progress has been saved for this browser session."
                            : `${roundMissed.length} connection${
                                  roundMissed.length === 1 ? " was" : "s were"
                              } missed or answered with a hint. Retry only those to close the gap.`}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        {roundMissed.length > 0 && (
                            <button
                                type="button"
                                onClick={handleRetryMissed}
                                className="rounded-lg bg-signal px-3.5 py-2 text-xs font-semibold text-ink-950 transition hover:bg-signal-dim"
                            >
                                Retry missed connections
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleRestart}
                            className="rounded-lg border border-line-bright px-3 py-2 text-xs text-mist transition hover:border-signal/40 hover:text-chalk"
                        >
                            Practise again
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-line px-3 py-2 text-xs text-faint transition hover:text-chalk"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </section>
        );
    }

    if (!connection) {
        return null;
    }

    const answered = Boolean(result);
    const isCorrect = result?.correct;
    const attemptLabel = result?.firstTry
        ? "First try"
        : result?.correct
          ? result.usedHint
              ? "Correct, with a hint"
              : "Correct on retry"
          : result?.usedHint
            ? "Missed, hint used"
            : "Saved for retry";
    const hintText =
        connection.hint ||
        "Look again at the arrow label and the notes that explain this step.";
    const hasNextConnection = connections.some(
        (item, index) =>
            index > currentIndex &&
            (!retryIds || retryIds.includes(item.id))
    );

    return (
        <section className="mt-4 overflow-hidden rounded-xl border border-line bg-ink-900">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-signal/30 bg-signal/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-signal">
                            Rebuild from memory
                        </span>
                        {total > 1 && (
                            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
                                {currentIndex + 1} / {total}
                            </span>
                        )}
                        {missedExercise && !answered && (
                            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-amber-300">
                                Previously missed
                            </span>
                        )}
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-chalk">
                        {exercise.title}
                    </h4>
                    <p className="mt-1 max-w-2xl text-xs leading-5 text-mist">
                        {exercise.instructions}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close practice"
                    title="Close practice"
                    className="rounded-md p-1 text-faint transition hover:bg-ink-700 hover:text-signal"
                >
                    <svg
                        className="h-4 w-4"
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

            <div className="p-4">
                <div className="mb-3 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em]">
                    <span className="rounded-md border border-line bg-ink-800 px-2 py-1 text-mist">
                        {connection.fromLabel}
                    </span>
                    <span className="text-faint">—</span>
                    <span className="rounded-md border border-glacier/30 bg-glacier/10 px-2 py-1 text-glacier">
                        {connection.label || "next step"}
                    </span>
                    <span className="text-faint">→</span>
                    <span className="rounded-md border border-signal/30 bg-signal/10 px-2 py-1 text-signal">
                        {answered ? result.correctLabel : "?"}
                    </span>
                </div>

                <fieldset disabled={answered || submitting}>
                    <legend className="text-sm font-medium leading-6 text-chalk">
                        Which state or step completes this connection?
                    </legend>

                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {connection.options.map((option, index) => {
                            const isSelected = selectedId === option.id;
                            const isCorrectOption =
                                answered &&
                                option.id === result.correctOptionId;
                            const isWrongSelection =
                                answered && isSelected && !result.correct;

                            let optionClass =
                                "border-line bg-ink-800 text-mist hover:border-line-bright";

                            if (isCorrectOption) {
                                optionClass =
                                    "border-signal/50 bg-signal/10 text-signal";
                            } else if (isWrongSelection) {
                                optionClass =
                                    "border-red-500/50 bg-red-500/10 text-red-100";
                            } else if (isSelected && !answered) {
                                optionClass =
                                    "border-glacier/60 bg-glacier/10 text-glacier";
                            } else if (answered) {
                                optionClass =
                                    "border-line bg-ink-800 text-faint";
                            }

                            return (
                                <label
                                    key={option.id}
                                    className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs leading-5 transition ${optionClass} ${
                                        answered || submitting
                                            ? "cursor-default"
                                            : "cursor-pointer"
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name={`practice-${exercise.exerciseId}`}
                                        value={option.id}
                                        checked={isSelected}
                                        onChange={() =>
                                            setSelectedId(option.id)
                                        }
                                        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-blue-500"
                                    />
                                    <span className="flex min-w-0 gap-2">
                                        <span className="font-semibold text-faint">
                                            {OPTION_LETTERS[index]}
                                        </span>
                                        <span className="break-words">
                                            {option.label}
                                        </span>
                                    </span>
                                </label>
                            );
                        })}
                    </div>
                </fieldset>

                {!answered && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={!selectedId || submitting}
                            className="rounded-lg bg-signal px-3.5 py-2 text-xs font-semibold text-ink-950 transition hover:bg-signal-dim disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {submitting ? "Checking..." : "Check answer"}
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setHintVisible(true);
                                setUsedHint(true);
                            }}
                            disabled={hintVisible}
                            className="rounded-lg border border-line-bright px-3 py-2 text-xs text-mist transition hover:border-signal/40 hover:text-chalk disabled:cursor-default disabled:opacity-60"
                        >
                            {hintVisible ? "Hint shown" : "Show hint"}
                        </button>

                        {usedHint && (
                            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-amber-300/80">
                                Hint used — this will be saved for retry
                            </span>
                        )}
                    </div>
                )}

                {hintVisible && !answered && (
                    <div className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs leading-5 text-amber-100/90">
                        {hintText}
                    </div>
                )}

                {error && (
                    <p
                        className="mt-3 rounded-lg bg-red-950/40 p-3 text-xs text-red-300"
                        aria-live="polite"
                    >
                        {error}
                    </p>
                )}

                {answered && (
                    <div
                        className={`mt-3 rounded-xl border p-3 ${
                            isCorrect
                                ? "border-signal/30 bg-signal/5"
                                : "border-red-500/30 bg-red-500/5"
                        }`}
                        aria-live="polite"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p
                                className={`text-xs font-semibold ${
                                    isCorrect
                                        ? "text-signal"
                                        : "text-red-300"
                                }`}
                            >
                                {isCorrect
                                    ? "Correct — connection restored."
                                    : `Not quite. The arrow leads to ${result.correctLabel}.`}
                            </p>
                            <span className="rounded-full border border-line bg-ink-800 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                                {attemptLabel}
                            </span>
                        </div>

                        <p className="mt-1.5 text-xs leading-6 text-mist">
                            {result.explanation}
                        </p>

                        <EvidenceNote
                            excerpt={result.notesExcerpt}
                            evidence={result.evidence}
                        />

                        {result.usedHint && (
                            <p className="mt-2 text-[11px] leading-5 text-amber-200/80">
                                You used a hint, so this connection is kept in
                                your retry list even if the answer was right.
                            </p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={handleNext}
                                className="rounded-lg bg-signal px-3.5 py-2 text-xs font-semibold text-ink-950 transition hover:bg-signal-dim"
                            >
                                {hasNextConnection
                                    ? "Next connection"
                                    : "Finish practice"}
                            </button>
                            <button
                                type="button"
                                onClick={handleRetry}
                                className="rounded-lg border border-line-bright px-3 py-2 text-xs text-mist transition hover:border-signal/40 hover:text-chalk"
                            >
                                Try this connection again
                            </button>
                        </div>
                    </div>
                )}

                <p className="mt-3 text-[10px] leading-4 text-faint">
                    Answers are checked against the diagram and saved for this
                    browser session. A correct answer after a hint or a retry
                    is not counted as first try.
                </p>
            </div>
        </section>
    );
}

export default PracticePanel;
