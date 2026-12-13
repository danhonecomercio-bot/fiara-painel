import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { builderConfig, canRefire, fireBuilder, modelarPayloadSchema } from "./builder";
import { createMemoryActionStore } from "./memory-store";
import { requestModelar } from "./request";

const realFetch = globalThis.fetch;
const config = { url: "https://api.anthropic.com/v1/claude_code/routines/trig_x/fire", token: "tok" };
const payload = modelarPayloadSchema.parse({ languages: ["EN", "ES"], page_model: "quiz_lp", front_prices: { EN: "$ 27" } });

afterEach(() => {
  globalThis.fetch = realFetch;
});

function mockFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers });
  }) as typeof fetch;
  return calls;
}

describe("Modelar aciona o Builder", () => {
  it("sem token não chama nada e deixa pending", async () => {
    const saved = [process.env.BUILDER_MODELAR_FIRE_URL, process.env.BUILDER_MODELAR_FIRE_TOKEN];
    process.env.BUILDER_MODELAR_FIRE_URL = config.url;
    delete process.env.BUILDER_MODELAR_FIRE_TOKEN;
    assert.equal(builderConfig(), null);
    if (saved[0] == null) delete process.env.BUILDER_MODELAR_FIRE_URL;
    else process.env.BUILDER_MODELAR_FIRE_URL = saved[0];
    if (saved[1] != null) process.env.BUILDER_MODELAR_FIRE_TOKEN = saved[1];

    const calls = mockFetch(200, {});
    const store = createMemoryActionStore();
    const row = await requestModelar({ offer: { id: "o1" }, payload, requestedBy: "a@b", store, config: null });
    assert.equal(row.status, "pending");
    assert.equal(row.fired_at, null);
    assert.deepEqual(row.payload, payload);
    assert.equal(calls.length, 0);
    assert.equal((await store.get(row.id))?.status, "pending");
  });

  it("200 grava sent, fired_at e o link da sessão; manda o corpo e os headers da rotina", async () => {
    const calls = mockFetch(200, {
      type: "routine_fire",
      claude_code_session_id: "session_01",
      claude_code_session_url: "https://claude.ai/code/session_01",
    });
    const store = createMemoryActionStore();
    const row = await requestModelar({
      offer: { id: "o1" },
      payload,
      requestedBy: "a@b",
      store,
      config,
      now: new Date("2026-12-12T23:00:00.000Z"),
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.url, config.url);
    const headers = calls[0]?.init.headers as Record<string, string>;
    assert.equal(headers.authorization, "Bearer tok");
    assert.equal(headers["anthropic-version"], "2026-10-21");
    assert.equal(headers["content-type"], "application/json");
    assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), { text: `modelar ${row.id}` });
    assert.equal(row.status, "sent");
    assert.equal(row.fired_at, "2026-12-12T23:00:00.000Z");
    assert.equal(row.builder_session_url, "https://claude.ai/code/session_01");
  });

  it("429 grava failed com o Retry-After e não tenta de novo", async () => {
    const calls = mockFetch(
      429,
      { type: "error", error: { type: "rate_limit_error", message: "limite" } },
      { "retry-after": "1800" },
    );
    const store = createMemoryActionStore();
    const row = await requestModelar({ offer: { id: "o1" }, payload, requestedBy: "a@b", store, config });
    assert.equal(calls.length, 1);
    assert.equal(row.status, "failed");
    assert.match(row.fire_error ?? "", /429: rate_limit_error: limite \(Retry-After: 1800\)/);
    assert.equal(row.fired_at, null);
  });

  it("erro de rede vira failed com aviso para conferir", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    await assert.rejects(fireBuilder(config, "x"), /Builder sem resposta/);
  });

  it("Acionar de novo vale para failed, pending parado e os sent antigos do Grok", () => {
    const base = { action: "modelar", created_at: "2026-12-08T10:00:00.000Z", fired_at: null };
    const now = new Date("2026-12-12T23:00:00.000Z");
    assert.equal(canRefire({ ...base, status: "failed" }, now), true);
    assert.equal(canRefire({ ...base, status: "sent" }, now), true);
    assert.equal(canRefire({ ...base, status: "sent", fired_at: "2026-12-12T22:00:00.000Z" }, now), false);
    assert.equal(canRefire({ ...base, status: "pending" }, now), true);
    assert.equal(canRefire({ ...base, status: "pending", created_at: "2026-12-12T22:59:50.000Z" }, now), false);
    assert.equal(canRefire({ ...base, status: "in_progress" }, now), false);
    assert.equal(canRefire({ ...base, status: "done" }, now), false);
    assert.equal(canRefire({ ...base, action: "dissecar", status: "failed" }, now), false);
  });

  it("valida o formulário", () => {
    assert.equal(modelarPayloadSchema.safeParse({ languages: [], page_model: "vsl" }).success, false);
    assert.equal(modelarPayloadSchema.safeParse({ languages: ["OUTRO"], page_model: "vsl" }).success, false);
    assert.equal(modelarPayloadSchema.safeParse({ languages: ["EN"], page_model: "x" }).success, false);
    const parsed = modelarPayloadSchema.parse({
      languages: ["EN", "EN", "PT"],
      page_model: "lp",
      front_prices: { EN: "$ 17", FR: "€ 9" },
      notes: "  ok ",
    });
    assert.deepEqual(parsed, { languages: ["EN", "PT"], other_language: "", page_model: "lp", front_prices: { EN: "$ 17" }, notes: "ok" });
  });
});
