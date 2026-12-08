import assert from "node:assert/strict";
import test from "node:test";

process.env.GROQ_API_KEY = "groq-test-key";
process.env.GEMINI_API_KEY = "gemini-test-key";
process.env.OPENROUTER_API_KEY = "";
process.env.LLM_PROVIDER_ORDER = "gemini,groq,openrouter";

const {
    clearProviderCooldowns,
    coolDownProvider,
    getProviders,
    getRetryAfterMs,
    isProviderCoolingDown,
    isRateLimitError,
    isResponseFormatError,
    retryDelayFor,
} = await import("../src/services/llm/providers.js");

test("providers follow the configured order and skip missing keys", () => {
    const providers = getProviders();

    assert.deepEqual(
        providers.map((provider) => provider.id),
        ["gemini", "groq"]
    );
    assert.equal(providers[0].label, "Gemini");
    assert.equal(providers[1].label, "Groq");
});

test("a missing provider order falls back to groq, gemini, openrouter", () => {
    delete process.env.LLM_PROVIDER_ORDER;

    const providers = getProviders();

    assert.deepEqual(
        providers.map((provider) => provider.id),
        ["groq", "gemini"]
    );
});

test("provider cooldowns expire", () => {
    clearProviderCooldowns();
    coolDownProvider("groq", 60_000);

    assert.equal(isProviderCoolingDown("groq"), true);

    coolDownProvider("groq", -1_000);
    // A negative-duration cooldown has already elapsed by the next call.
    assert.equal(isProviderCoolingDown("groq"), false);

    clearProviderCooldowns();
});

test("rate-limit errors are detected from status and message", () => {
    assert.equal(isRateLimitError({ status: 429 }), true);
    assert.equal(
        isRateLimitError({ message: "tokens per minute limit reached" }),
        true
    );
    assert.equal(isRateLimitError({ status: 500 }), false);
});

test("Retry-After is read from Headers and plain objects", () => {
    const headers = new Headers({ "retry-after": "12" });

    assert.equal(getRetryAfterMs({ headers }), 12_000);
    assert.equal(
        getRetryAfterMs({ headers: { "retry-after": "3" } }),
        3_000
    );
    assert.equal(getRetryAfterMs({}), null);
});

test("retryDelayFor prefers Retry-After over defaults", () => {
    assert.equal(
        retryDelayFor({
            status: 429,
            headers: new Headers({ "retry-after": "5" }),
        }),
        5_000
    );
    assert.ok(retryDelayFor({ status: 429 }) >= 1_000);
    assert.ok(retryDelayFor({ status: 503 }) >= 1_000);
});

test("response-format rejections are detected for a JSON-mode retry", () => {
    assert.equal(
        isResponseFormatError({
            status: 400,
            message: "response_format json_object is not supported",
        }),
        true
    );
    assert.equal(
        isResponseFormatError({ status: 400, message: "bad request" }),
        false
    );
});
