import mongoose from "mongoose";

const practiceOptionSchema = new mongoose.Schema(
    {
        id: { type: String, required: true },
        label: { type: String, required: true },
    },
    { _id: false }
);

const practiceConnectionSchema = new mongoose.Schema(
    {
        connectionId: { type: String, required: true },
        fromId: { type: String, required: true },
        fromLabel: { type: String, required: true },
        toId: { type: String, required: true },
        toLabel: { type: String, required: true },
        label: { type: String, default: "" },
        edgeLabel: { type: String, default: "" },
        evidence: { type: String, default: "" },
        hint: { type: String, default: "" },
        explanation: { type: String, default: "" },
        options: { type: [practiceOptionSchema], default: [] },
    },
    { _id: false }
);

const practiceExerciseSchema = new mongoose.Schema({
    exerciseId: {
        type: String,
        unique: true,
        required: true,
    },
    threadId: {
        type: String,
        required: true,
        index: true,
    },
    messageIndex: {
        type: Number,
        required: true,
    },
    notesMessageIndex: {
        type: Number,
        default: null,
    },
    sessionId: {
        type: String,
        required: true,
        index: true,
        maxlength: 100,
    },
    sourceHash: {
        type: String,
        default: "",
        index: true,
    },
    title: {
        type: String,
        required: true,
    },
    instructions: {
        type: String,
        default: "",
    },
    topic: {
        type: String,
        default: "",
    },
    language: {
        type: String,
        enum: ["en", "hi", "kn"],
        default: "en",
    },
    diagramType: {
        type: String,
        default: "",
    },
    mermaid: {
        type: String,
        required: true,
    },
    notes: {
        type: String,
        default: "",
    },
    maskedNodeIds: {
        type: [String],
        default: [],
    },
    connections: {
        type: [practiceConnectionSchema],
        required: true,
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

const PracticeExercise =
    mongoose.models.practiceExercise ||
    mongoose.model("practiceExercise", practiceExerciseSchema);

export default PracticeExercise;
