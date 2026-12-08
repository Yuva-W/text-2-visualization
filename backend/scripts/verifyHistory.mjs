import "dotenv/config";
import mongoose from "mongoose";
import Thread from "../src/models/Thread.js";

await mongoose.connect(process.env.MONGO_URI);
const rows = await Thread.find({}).sort({ updatedAt: -1 }).lean();
const demo = rows.filter((row) => row.threadId.startsWith("demo-"));

console.log("threads in db:", rows.length);
console.log("demo threads:", demo.length);
console.log("demo messages:", demo.reduce((total, row) => total + row.messages.length, 0));

const follow = demo.find((row) => row.threadId === "demo-sales-line-to-pie");
console.log(
    "follow-up:",
    follow.messages
        .map((message) => `${message.role}${message.visualization ? `[${message.visualization.type}]` : ""}`)
        .join(" -> ")
);

const types = new Set();
for (const row of demo) {
    for (const message of row.messages) {
        const visual = message.visualization;
        if (!visual) continue;
        types.add(visual.type === "diagram" ? `diagram:${visual.diagram.diagramType}` : visual.type);
    }
}

console.log("visual coverage:", [...types].sort().join(", "));
console.log(
    "practice coverage:",
    demo
        .filter((row) =>
            row.messages.some((message) => message.visualization?.practice)
        )
        .map((row) => row.threadId)
        .join(", ") || "none"
);
console.log("newest:", demo[0].title, "|", demo[0].updatedAt.toISOString());
console.log("oldest:", demo.at(-1).title, "|", demo.at(-1).updatedAt.toISOString());

await mongoose.disconnect();
