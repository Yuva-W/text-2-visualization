import express from "express";
import getResponse, {
    getModelInfo,
    getModelName,
} from "../services/aiService.js";
import Thread from "./../models/Thread.js";

const router = express.Router();

const MAX_TITLE_LENGTH = 60;
const MAX_HISTORY_MESSAGES = 20;
const MAX_HISTORY_CHARS = 80000;
const MAX_MESSAGE_LENGTH = 40000;
const MAX_CONTEXT_CHARS = 12000;
const MAX_SOURCES = 8;
const MAX_SOURCE_SNIPPET_LENGTH = 600;
const SUPPORTED_LANGUAGES = new Set(["auto", "en", "hi", "kn"]);
const SUPPORTED_VISUAL_TYPES = new Set([
    "auto",
    "text",
    "chart",
    "diagram",
    "table",
    "animation",
]);
const SUPPORTED_DIAGRAM_TYPES = new Set([
    "auto",
    "flowchart",
    "sequence",
    "mindmap",
    "timeline",
    "state",
    "er",
    "class",
    "gantt",
    "journey",
]);

function truncateTitle(message) {
    const firstLine =
        message
            .split(/\r?\n/)
            .map((line) => line.trim())
            .find(Boolean) || message;
    const clean = firstLine.replace(/\s+/g, " ").trim();

    if (/^```/.test(clean)) {
        return "Code explanation";
    }

    if (clean.length <= MAX_TITLE_LENGTH) {
        return clean;
    }

    return `${clean.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
}

function toPlainVisualization(visualization) {
    if (!visualization) return null;

    if (typeof visualization.toObject === "function") {
        return visualization.toObject();
    }

    return visualization;
}

function normalizeSources(value) {
    if (!Array.isArray(value)) return [];

    return value
        .slice(0, MAX_SOURCES)
        .map((source) => {
            if (!source || typeof source !== "object") return null;

            const page = Number(source.page);

            if (!Number.isInteger(page) || page < 1) return null;

            const snippet = String(source.snippet || "")
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, MAX_SOURCE_SNIPPET_LENGTH);

            if (!snippet) return null;

            return {
                documentId: String(source.documentId || "").slice(0, 100),
                fileName: String(source.fileName || "").slice(0, 200),
                page,
                snippet,
            };
        })
        .filter(Boolean);
}

function applyDocumentContext(history, context) {
    if (!context || !history.length) return history;

    const last = history[history.length - 1];

    if (last.role !== "user") return history;

    const enriched = [...history];

    enriched[enriched.length - 1] = {
        role: "user",
        content: `Use the following excerpts from the user's attached document when they are relevant. Cite pages as [p. N] when you use an excerpt. If the excerpts do not answer the question, say so and answer from general knowledge.

${context}

User question: ${last.content}`,
    };

    return enriched;
}

function buildHistory(messages) {
    const history = [];
    let totalChars = 0;

    for (
        let index = messages.length - 1;
        index >= 0 && history.length < MAX_HISTORY_MESSAGES;
        index -= 1
    ) {
        const message = messages[index];
        const visualization = toPlainVisualization(message.visualization);
        const content =
            message.role === "assistant" && visualization
                ? JSON.stringify(visualization)
                : message.content || "";

        // Always keep the newest message, then stop once the context budget
        // is reached. This protects long code pastes from overflowing the
        // model context.
        if (
            history.length > 0 &&
            totalChars + content.length > MAX_HISTORY_CHARS
        ) {
            break;
        }

        history.push({ role: message.role, content });
        totalChars += content.length;
    }

    return history.reverse();
}

// Get all threads
router.get("/threads", async (req, res) => {
    try {
        const threads = await Thread.find({}).sort({ updatedAt: -1 });
        res.status(200).json(threads);
    } catch (error) {
        console.log(error);
        res.status(500).json({ error: "failed to fetch threads" });
    }
});

// Get single thread
router.get("/threads/:threadId", async (req, res) => {
    const { threadId } = req.params;

    try {
        const thread = await Thread.findOne({ threadId });

        if (!thread) {
            return res.status(404).json({
                error: "No thread found.!",
            });
        }

        return res.status(200).json(thread);
    } catch (error) {
        console.log(error);
        return res.status(500).json({ error: "failed to fetch thread" });
    }
});

// Delete Single thread
router.delete("/threads/:threadId", async (req, res) => {
    const { threadId } = req.params;

    try {
        const thread = await Thread.findOneAndDelete({ threadId });

        if (!thread) {
            return res.status(404).json({ error: "thread not found" });
        }

        return res.status(200).json({
            success: true,
            message: "deleted.",
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({ error: "failed to delete thread" });
    }
});

// Create new chat / continue an existing one
router.post("/chat", async (req, res) => {
    const {
        threadId,
        message,
        language = "auto",
        visualType = "auto",
        diagramType = "auto",
        context = "",
        sources = [],
        retry = false,
    } = req.body || {};

    if (typeof threadId !== "string" || !threadId.trim()) {
        return res.status(400).json({ error: "threadId is required" });
    }

    if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({ error: "message is required" });
    }

    if (typeof language !== "string" || !SUPPORTED_LANGUAGES.has(language)) {
        return res.status(400).json({
            error: "language must be one of auto, en, hi, kn",
        });
    }

    if (
        typeof visualType !== "string" ||
        !SUPPORTED_VISUAL_TYPES.has(visualType)
    ) {
        return res.status(400).json({
            error: "visualType must be one of auto, text, chart, diagram, table, animation",
        });
    }

    if (
        typeof diagramType !== "string" ||
        !SUPPORTED_DIAGRAM_TYPES.has(diagramType)
    ) {
        return res.status(400).json({
            error: "diagramType must be one of auto, flowchart, sequence, mindmap, timeline, state, er, class, gantt, journey",
        });
    }

    if (diagramType !== "auto" && visualType !== "diagram") {
        return res.status(400).json({
            error: "diagramType can only be used when visualType is diagram",
        });
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
        return res.status(400).json({
            error: `message must be at most ${MAX_MESSAGE_LENGTH} characters; paste the relevant code or a smaller section`,
        });
    }

    if (typeof context !== "string") {
        return res.status(400).json({
            error: "context must be a string",
        });
    }

    if (typeof retry !== "boolean") {
        return res.status(400).json({
            error: "retry must be a boolean",
        });
    }

    if (context.length > MAX_CONTEXT_CHARS) {
        return res.status(400).json({
            error: `context must be at most ${MAX_CONTEXT_CHARS} characters`,
        });
    }

    const trimmedContext = context.trim();
    const normalizedSources = normalizeSources(sources);
    const trimmedMessage = message.trim();

    try {
        let thread = await Thread.findOne({ threadId });
        const lastMessage = thread
            ? thread.messages[thread.messages.length - 1]
            : null;
        // A retry reuses the user turn that was persisted before the failed
        // model call. Appending it again would show the same prompt twice.
        const reusesLastUserMessage =
            retry === true &&
            lastMessage?.role === "user" &&
            lastMessage.content === trimmedMessage;

        if (retry === true && thread && !reusesLastUserMessage) {
            return res.status(409).json({
                error: "That prompt is no longer the latest message in this conversation.",
            });
        }

        if (!thread) {
            // create new thread
            thread = new Thread({
                threadId,
                title: truncateTitle(trimmedMessage),
                messages: [
                    {
                        role: "user",
                        content: trimmedMessage,
                    },
                ],
            });
        } else if (!reusesLastUserMessage) {
            thread.messages.push({
                role: "user",
                content: trimmedMessage,
            });
        }

        if (!reusesLastUserMessage) {
            // Persist the user message before calling the model. If the model
            // fails, the browser and database still agree on what was sent and
            // the thread can be continued or reloaded.
            thread.updatedAt = new Date();
            await thread.save();
        }

        const history = applyDocumentContext(
            buildHistory(thread.messages),
            trimmedContext
        );
        const visualization = await getResponse(history, {
            language,
            visualType,
            diagramType,
        });
        const reply = visualization.summary;
        const modelInfo = getModelInfo();

        thread.messages.push({
            role: "assistant",
            content: reply,
            visualization,
            sources: normalizedSources.length
                ? normalizedSources
                : undefined,
        });
        thread.updatedAt = new Date();

        await thread.save();

        return res.status(200).json({
            reply,
            visualization,
            sources: normalizedSources,
            provider: modelInfo?.provider || null,
            model: modelInfo?.model || getModelName(),
        });
    } catch (error) {
        console.log(error);

        const status =
            error.status === 429 || error.status === 413
                ? error.status
                : 502;

        return res.status(status).json({
            error:
                error.message ||
                "failed to generate a visualization from the model",
            ...(error.retryAfter
                ? { retryAfter: error.retryAfter }
                : {}),
        });
    }
});

// Exported for tests. These helpers are pure and do not depend on Express.
export { applyDocumentContext, buildHistory, normalizeSources, truncateTitle };

export default router;
