import express from "express";
import { randomUUID } from "node:crypto";
import Thread from "../models/Thread.js";
import PracticeExercise from "../models/PracticeExercise.js";
import PracticeAttempt from "../models/PracticeAttempt.js";
import {
    buildNotesExcerpt,
    buildPracticeExercise,
    buildPracticeSourceHash,
    toPublicPractice,
} from "../services/practiceService.js";

const router = express.Router();

const MAX_SESSION_ID_LENGTH = 100;

function isValidSessionId(value) {
    return (
        typeof value === "string" &&
        value.trim().length > 0 &&
        value.length <= MAX_SESSION_ID_LENGTH
    );
}

function findPracticeContext(thread, messageIndex) {
    let index = Number.isInteger(messageIndex)
        ? messageIndex
        : thread.messages.length - 1;

    if (index < 0 || index >= thread.messages.length) {
        index = thread.messages.length - 1;
    }

    if (thread.messages[index]?.role !== "assistant") {
        for (let i = index; i >= 0; i -= 1) {
            if (thread.messages[i]?.role === "assistant") {
                index = i;
                break;
            }
        }
    }

    const target = thread.messages[index];

    if (!target || target.role !== "assistant") {
        const error = new Error(
            "an assistant diagram is required before starting practice"
        );
        error.status = 400;
        throw error;
    }

    const notesMessageIndex = [...thread.messages.slice(0, index)]
        .map((message, messagePosition) => ({
            message,
            messagePosition,
        }))
        .reverse()
        .find(({ message }) => message.role === "user")
        ?.messagePosition;

    const notes =
        Number.isInteger(notesMessageIndex)
            ? thread.messages[notesMessageIndex]?.content || ""
            : "";

    return {
        messageIndex: index,
        visualization: target.visualization,
        notes,
        notesMessageIndex: Number.isInteger(notesMessageIndex)
            ? notesMessageIndex
            : null,
    };
}

// Create (or reuse) a practice exercise for one stored diagram.
router.post("/practice", async (req, res) => {
    const { threadId, messageIndex, sessionId } = req.body || {};

    if (typeof threadId !== "string" || !threadId.trim()) {
        return res.status(400).json({ error: "threadId is required" });
    }

    if (!isValidSessionId(sessionId)) {
        return res.status(400).json({
            error: `sessionId is required and must be at most ${MAX_SESSION_ID_LENGTH} characters`,
        });
    }

    if (
        messageIndex !== undefined &&
        (!Number.isInteger(messageIndex) || messageIndex < 0)
    ) {
        return res.status(400).json({
            error: "messageIndex must be a non-negative integer",
        });
    }

    try {
        const thread = await Thread.findOne({ threadId });

        if (!thread) {
            return res.status(404).json({ error: "thread not found" });
        }

        const context = findPracticeContext(thread, messageIndex);

        if (
            context.visualization?.type !== "diagram" ||
            !context.visualization.diagram?.mermaid
        ) {
            return res.status(400).json({
                error: "practice needs an assistant message with a diagram",
            });
        }

        const sourceHash = buildPracticeSourceHash({
            notes: context.notes,
            visualization: context.visualization,
        });

        // Reopening practice for the same diagram should not create a new
        // exercise or lose the connection the student already practised.
        const existing = await PracticeExercise.findOne({
            threadId,
            messageIndex: context.messageIndex,
            sessionId: sessionId.trim(),
            sourceHash,
        });

        if (existing) {
            return res.status(200).json({
                practice: toPublicPractice(existing),
            });
        }

        const exercise = buildPracticeExercise({
            notes: context.notes,
            visualization: context.visualization,
            notesMessageIndex: context.notesMessageIndex,
        });

        if (!exercise) {
            return res.status(422).json({
                error: "This diagram does not have a connection that can be practised yet. Try a flowchart or state diagram with a named arrow.",
            });
        }

        const doc = await PracticeExercise.create({
            exerciseId: randomUUID(),
            threadId,
            messageIndex: context.messageIndex,
            notesMessageIndex: context.notesMessageIndex,
            sessionId: sessionId.trim(),
            sourceHash,
            ...exercise,
        });

        return res.status(200).json({
            practice: toPublicPractice(doc),
        });
    } catch (error) {
        console.log(error);
        return res.status(error.status || 502).json({
            error:
                error.message ||
                "failed to prepare the diagram practice",
        });
    }
});

// Load an exercise for reopening it from the progress dashboard.
router.get("/practice/:exerciseId", async (req, res) => {
    try {
        const exercise = await PracticeExercise.findOne({
            exerciseId: req.params.exerciseId,
        });

        if (!exercise) {
            return res.status(404).json({
                error: "practice exercise not found",
            });
        }

        return res.status(200).json({
            practice: toPublicPractice(exercise),
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({
            error: "failed to load the diagram practice",
        });
    }
});

// Grade one connection and save the attempt. The answer key stays on the
// server, just like quiz grading.
router.post("/practice/:exerciseId/attempt", async (req, res) => {
    const { exerciseId } = req.params;
    const {
        sessionId,
        selectedOptionId,
        connectionId,
        usedHint = false,
    } = req.body || {};

    if (!isValidSessionId(sessionId)) {
        return res.status(400).json({
            error: `sessionId is required and must be at most ${MAX_SESSION_ID_LENGTH} characters`,
        });
    }

    if (
        typeof selectedOptionId !== "string" ||
        !selectedOptionId.trim()
    ) {
        return res.status(400).json({
            error: "selectedOptionId is required",
        });
    }

    if (typeof usedHint !== "boolean") {
        return res.status(400).json({
            error: "usedHint must be a boolean",
        });
    }

    try {
        const exercise = await PracticeExercise.findOne({
            exerciseId,
        });

        if (!exercise) {
            return res.status(404).json({
                error: "practice exercise not found",
            });
        }

        const connection = connectionId
            ? exercise.connections.find(
                  (candidate) =>
                      candidate.connectionId === connectionId
              )
            : exercise.connections[0];

        if (!connection) {
            return res.status(404).json({
                error: "practice connection not found",
            });
        }

        const selectedOption = connection.options.find(
            (option) => option.id === selectedOptionId
        );

        if (!selectedOption) {
            return res.status(400).json({
                error: "selectedOptionId is not an option for this connection",
            });
        }

        const previousAttempts = await PracticeAttempt.countDocuments({
            exerciseId,
            sessionId: sessionId.trim(),
            "results.connectionId": connection.connectionId,
        });

        const correct = selectedOption.id === connection.toId;
        const firstTry =
            correct && !usedHint && previousAttempts === 0;
        const attemptId = randomUUID();
        const selectedLabel = selectedOption.label;
        const correctLabel = connection.toLabel;
        const notesExcerpt = buildNotesExcerpt(
            exercise.notes,
            connection.evidence
        );

        await PracticeAttempt.create({
            attemptId,
            exerciseId,
            sessionId: sessionId.trim(),
            threadId: exercise.threadId,
            messageIndex: exercise.messageIndex,
            exerciseTitle: exercise.title,
            topic: exercise.topic,
            language: exercise.language,
            results: [
                {
                    connectionId: connection.connectionId,
                    fromLabel: connection.fromLabel,
                    label: connection.label,
                    selectedOptionId: selectedOption.id,
                    selectedLabel,
                    correctOptionId: connection.toId,
                    correctLabel,
                    correct,
                    usedHint,
                    firstTry,
                },
            ],
        });

        return res.status(200).json({
            attemptId,
            exerciseId,
            connectionId: connection.connectionId,
            correct,
            selectedOptionId: selectedOption.id,
            selectedLabel,
            correctOptionId: connection.toId,
            correctLabel,
            usedHint,
            firstTry,
            attemptNumber: previousAttempts + 1,
            evidence: connection.evidence,
            notesExcerpt,
            explanation: connection.explanation,
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({
            error: "failed to grade the diagram practice",
        });
    }
});

export default router;
