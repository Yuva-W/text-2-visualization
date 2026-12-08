import mongoose from "mongoose";

const practiceResultSchema = new mongoose.Schema(
    {
        connectionId: { type: String, required: true },
        fromLabel: { type: String, default: "" },
        label: { type: String, default: "" },
        selectedOptionId: { type: String, required: true },
        selectedLabel: { type: String, default: "" },
        correctOptionId: { type: String, required: true },
        correctLabel: { type: String, default: "" },
        correct: { type: Boolean, required: true },
        usedHint: { type: Boolean, default: false },
        firstTry: { type: Boolean, default: false },
    },
    { _id: false }
);

const practiceAttemptSchema = new mongoose.Schema({
    attemptId: {
        type: String,
        unique: true,
        required: true,
    },
    exerciseId: {
        type: String,
        required: true,
        index: true,
    },
    sessionId: {
        type: String,
        required: true,
        index: true,
        maxlength: 100,
    },
    threadId: {
        type: String,
        default: "",
        index: true,
    },
    messageIndex: {
        type: Number,
        default: null,
    },
    exerciseTitle: {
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
    results: {
        type: [practiceResultSchema],
        default: [],
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
});

const PracticeAttempt =
    mongoose.models.practiceAttempt ||
    mongoose.model("practiceAttempt", practiceAttemptSchema);

export default PracticeAttempt;
