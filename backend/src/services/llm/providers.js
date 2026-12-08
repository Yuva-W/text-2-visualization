import { OpenAI } from "openai";

const DEFAULT_ORDER = ["groq", "gemini", "openrouter"];
const DEFAULT_RETRY_AFTER_MS = 60_000;
const DEFAULT_SERVER_COOLDOWN_MS = 15_000;

// Providers are built lazily so dotenv has finished loading before we read
// the environment. A provider without a key is simply skipped.
let cachedProviders = null;
let cachedSignature = "";

function providerSignature() {
    return [
        process.env.LLM_PROVIDER_ORDER || "",
        process.env.GROQ_API_KEY || "",
        process.env.GROQ_MODEL || "",
        process.env.GEMINI_API_KEY || "",
        process.env.GEMINI_MODEL || "",
        process.env.OPENROUTER_API_KEY || "",
        process.env.OPENROUTER_MODEL || "",
        process.env.OPENROUTER_SITE_URL || "",
        process.env.OPENROUTER_APP_NAME || "",
    ].join("|");
}

function buildSpecs() {
    return [
        {
            id: "groq",
            label: "Groq",
            apiKey: process.env.GROQ_API_KEY,
            baseURL: "https://api.groq.com/openai/v1",
            model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
            headers: {},
        },
        {
            id: "gemini",
            label: "Gemini",
            apiKey: process.env.GEMINI_API_KEY,
            baseURL:
                "https://generativelanguage.googleapis.com/v1beta/openai/",
            model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
            headers: {},
        },
        {
            id: "openrouter",
            label: "OpenRouter",
            apiKey: process.env.OPENROUTER_API_KEY,
            baseURL: "https://openrouter.ai/api/v1",
            model:
                process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash",
            headers: {
                ...(process.env.OPENROUTER_SITE_URL
                    ? { "HTTP-Referer": process.env.OPENROUTER_SITE_URL }
                    : {}),
                ...(process.env.OPENROUTER_APP_NAME
                    ? { "X-Title": process.env.OPENROUTER_APP_NAME }
                    : {}),
            },
        },
    ];
}

export function getProviders() {
    const signature = providerSignature();

    if (cachedProviders && signature === cachedSignature) {
        return cachedProviders;
    }

    const order = String(
        process.env.LLM_PROVIDER_ORDER || DEFAULT_ORDER.join(",")
    )
        .split(",")
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean);

    const specs = buildSpecs();
    const selected = [];

    for (const id of order) {
        const spec = specs.find((candidate) => candidate.id === id);

        if (!spec || !spec.apiKey || selected.some((item) => item.id === id)) {
            continue;
        }

        selected.push({
            ...spec,
            client: new OpenAI({
                apiKey: spec.apiKey,
                baseURL: spec.baseURL,
                timeout: 90_000,
                maxRetries: 0,
                defaultHeaders: spec.headers,
            }),
        });
    }

    cachedProviders = selected;
    cachedSignature = signature;

    return cachedProviders;
}

const cooldowns = new Map();

export function isProviderCoolingDown(providerId) {
    const until = cooldowns.get(providerId);

    if (!until) return false;

    if (Date.now() >= until) {
        cooldowns.delete(providerId);
        return false;
    }

    return true;
}

export function coolDownProvider(providerId, durationMs) {
    cooldowns.set(providerId, Date.now() + Math.max(0, durationMs));
}

export function clearProviderCooldowns() {
    cooldowns.clear();
}

export function getRetryAfterMs(error) {
    const headers =
        error?.headers ||
        error?.response?.headers ||
        error?.error?.headers ||
        null;

    let raw = null;

    if (headers) {
        raw =
            typeof headers.get === "function"
                ? headers.get("retry-after")
                : headers["retry-after"] || headers["Retry-After"];
    }

    if (raw === null || raw === undefined) return null;

    const seconds = Number(raw);

    if (Number.isFinite(seconds)) {
        return Math.max(0, seconds * 1000);
    }

    const date = Date.parse(String(raw));

    if (Number.isFinite(date)) {
        return Math.max(0, date - Date.now());
    }

    return null;
}

export function isRateLimitError(error) {
    return (
        error?.status === 429 ||
        error?.code === "rate_limit_exceeded" ||
        /rate limit|too many requests|tokens per minute|tpm/i.test(
            String(error?.message || "")
        )
    );
}

export function isServerError(error) {
    const status = Number(error?.status || error?.statusCode);

    return status >= 500 || status === 408 || status === 504;
}

export function isResponseFormatError(error) {
    const message = String(error?.message || "");
    const status = Number(error?.status || error?.statusCode);

    return (
        (status === 400 || status === 422) &&
        /response[_ ]format|json_object|json mode|structured output/i.test(
            message
        )
    );
}

export function retryDelayFor(error) {
    const retryAfter = getRetryAfterMs(error);

    if (retryAfter !== null) {
        return Math.max(retryAfter, 1_000);
    }

    return isRateLimitError(error)
        ? DEFAULT_RETRY_AFTER_MS
        : DEFAULT_SERVER_COOLDOWN_MS;
}
