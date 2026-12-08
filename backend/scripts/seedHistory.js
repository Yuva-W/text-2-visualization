import "dotenv/config";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import Thread from "../src/models/Thread.js";
import {
    formatValidationError,
    visualizationSchema,
} from "../src/schemas/visualization.js";
import { exampleThreads, exampleThreadIds } from "./exampleThreads.js";

const MINUTE = 60 * 1000;

function validateVisualization(visualization, threadId) {
    const result = visualizationSchema.safeParse(visualization);

    if (!result.success) {
        throw new Error(
            `${threadId}: invalid visualization - ${formatValidationError(
                result.error
            )}`
        );
    }

    return result.data;
}

/**
 * Turn the example definitions into Thread documents. The assistant message
 * content mirrors what POST /chat stores: the visualization summary.
 */
export function buildThreadDocuments(now = Date.now()) {
    return exampleThreads.map((thread) => {
        if (!thread.threadId?.startsWith("demo-")) {
            throw new Error(`example thread "${thread.threadId}" needs a demo- prefix`);
        }

        thread.messages.forEach((message, index) => {
            const expectedRole = index % 2 === 0 ? "user" : "assistant";

            if (message.role !== expectedRole) {
                throw new Error(
                    `${thread.threadId}: message ${index} should be "${expectedRole}" so the conversation alternates`
                );
            }

            if (message.role === "assistant" && !message.visualization) {
                throw new Error(`${thread.threadId}: assistant message ${index} has no visualization`);
            }
        });

        const messages = thread.messages.map((message) => {
            if (message.role === "user") {
                return { role: "user", content: message.content };
            }

            const visualization = validateVisualization(
                message.visualization,
                thread.threadId
            );

            return {
                role: "assistant",
                content: message.content || visualization.summary,
                visualization,
            };
        });

        const updatedAt = now - thread.minutesAgo * MINUTE;
        const createdAt =
            now -
            (thread.createdAtOffsetMinutes ?? thread.minutesAgo + 10) * MINUTE;

        return {
            threadId: thread.threadId,
            title: messages[0].content.replace(/\s+/g, " ").slice(0, 60),
            messages,
            createdAt: new Date(createdAt),
            updatedAt: new Date(updatedAt),
        };
    });
}

export async function seedHistory({
    reset = false,
    dryRun = false,
    now = Date.now(),
    log = console.log,
} = {}) {
    const documents = buildThreadDocuments(now);

    if (reset && !dryRun) {
        const deleted = await Thread.deleteMany({ threadId: { $in: exampleThreadIds } });
        log(`Removed ${deleted.deletedCount} existing demo thread(s).`);
    }

    if (!dryRun) {
        // Upsert so the script is idempotent and can refresh edited fixtures
        // without creating duplicate sidebar entries.
        await Thread.bulkWrite(
            documents.map((document) => ({
                updateOne: {
                    filter: { threadId: document.threadId },
                    update: { $set: document },
                    upsert: true,
                },
            }))
        );
    }

    const summary = documents.map((document) => ({
        threadId: document.threadId,
        title: document.title,
        messages: document.messages.length,
        types: document.messages
            .filter((message) => message.role === "assistant")
            .map((message) => {
                const visualization = message.visualization;
                return visualization.type === "diagram"
                    ? `diagram:${visualization.diagram.diagramType}`
                    : visualization.type;
            })
            .join(", "),
        languages: [
            ...new Set(
                document.messages
                    .filter((message) => message.role === "assistant")
                    .map((message) => message.visualization.language)
            ),
        ].join(", "),
    }));

    log(
        `${dryRun ? "Would seed" : "Seeded"} ${documents.length} demo threads (${
            documents.reduce((total, document) => total + document.messages.length, 0)
        } messages).`
    );

    for (const row of summary) {
        log(
            `  ${row.threadId.padEnd(34)} ${String(row.messages).padStart(2)} msg  ${row.languages.padEnd(3)}  ${row.types}`
        );
    }

    return { documents, summary };
}

async function main() {
    const args = new Set(process.argv.slice(2));
    const dryRun = args.has("--dry-run");
    const reset = args.has("--reset");

    if (!process.env.MONGO_URI) {
        console.error("MONGO_URI is not set. Copy backend/.env.example to backend/.env first.");
        process.exitCode = 1;
        return;
    }

    if (!dryRun) {
        await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS: 15000,
        });
        console.log(`Connected to MongoDB database "${mongoose.connection.name}".`);
    }

    try {
        await seedHistory({ reset, dryRun });
    } finally {
        if (!dryRun) {
            await mongoose.disconnect();
        }
    }
}

const isDirectRun =
    process.argv[1] &&
    import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
    main().catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}
