import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OfferDetail } from "../offers/types";
import { createMemoryActionStore } from "./memory-store";
import { shouldAutoVarredura } from "./auto";
import { actionTarget } from "./queue";
import { requestOfferAction } from "./request";
import { postWebhook, webhookBody, webhookConfig } from "./webhook";

function offer(): OfferDetail {
  return {
    id: "offer-1",
    slug: "Protocolo-Queima-21",
    title: "Protocolo Queima 21",
    niche: null,
    language_country: null,
    opportunity: "nao_avaliada",
    opportunity_score: null,
    score_breakdown: null,
    opportunity_notes: null,
    google_library_url: null,
    expert: false,
    promise: null,
    front_ticket: null,
    funnel_model: null,
    running_since: null,
    destination_urls: [],
    checkout_url: null,
    order_bumps: [],
    upsells: [],
    modeling_notes: null,
    language_scan: null,
    modeling_check: null,
    raw: null,
    status: "active",
    created_at: "2026-11-16T10:00:00.000Z",
    updated_at: "2026-11-16T10:00:00.000Z",
    libraries: [
      {
        page_name: "Página",
        library_url: "https://www.facebook.com/ads/library/?id=1&utm_source=meta&fbclid=abc",
        active_ads: 10,
      },
    ],
    snapshots: [],
  };
}

function restore(name: string, value: string | undefined) {
  if (value == null) delete process.env[name];
  else process.env[name] = value;
}

describe("webhook de ações", () => {
  it("monta o corpo com o slug do funil e sem rastreio", () => {
    const body = webhookBody({
      action: "baixar_top_ads",
      actionId: "8d2c1c3e-1b4a-4f0e-9c2a-6b7d8e9f0a1b",
      offer: offer(),
      requestedBy: "membro@fiara.com.br",
      requestedAt: "2026-11-16T18:00:00.000Z",
    });
    assert.deepEqual(body, {
      action: "baixar_top_ads",
      action_id: "8d2c1c3e-1b4a-4f0e-9c2a-6b7d8e9f0a1b",
      slug: "Protocolo-Queima-21",
      title: "Protocolo Queima 21",
      funnel_slug: "protocolo-queima-21",
      meta_library_urls: ["https://www.facebook.com/ads/library/?id=1"],
      requested_by: "membro@fiara.com.br",
      requested_at: "2026-11-16T18:00:00.000Z",
    });
  });

  it("grava sent quando o webhook aceita, e failed numa única tentativa", async () => {
    const store = createMemoryActionStore();
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const sent = await requestOfferAction({
      offer: offer(),
      action: "baixar_top_ads",
      requestedBy: "membro@fiara.com.br",
      store,
      config: { url: "https://bot.exemplo/hook", key: "segredo" },
      now: new Date("2026-11-16T18:00:00.000Z"),
      post: async (config, body) => {
        calls.push({
          url: config.url,
          init: {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${config.key}`,
              "x-automation-key": config.key,
            },
            body: JSON.stringify(body),
          },
        });
      },
    });
    assert.equal(sent.status, "sent");
    assert.equal(calls.length, 1);
    assert.equal(JSON.parse(String(calls[0]?.init.body)).action_id, sent.id);
    assert.equal(calls[0]?.init.headers && (calls[0].init.headers as Record<string, string>).authorization, "Bearer segredo");

    const failed = await requestOfferAction({
      offer: offer(),
      action: "modelar",
      requestedBy: "membro@fiara.com.br",
      store,
      config: { url: "https://bot.exemplo/hook", key: "segredo" },
      post: async () => {
        throw new Error("Webhook respondeu 500.");
      },
    });
    assert.equal(failed.status, "failed");
    assert.equal(failed.error, "Webhook respondeu 500.");
    assert.equal((await store.latestForOffer("offer-1")).length, 2);
  });

  it("prefere o dissecador e aceita o par antigo dos top ads", () => {
    const saved = {
      dissectorUrl: process.env.DISSECADOR_WEBHOOK_URL,
      dissectorKey: process.env.DISSECADOR_WEBHOOK_KEY,
      topadsUrl: process.env.TOPADS_WEBHOOK_URL,
      topadsKey: process.env.TOPADS_WEBHOOK_KEY,
      minerUrl: process.env.MINERADOR_WEBHOOK_URL,
      minerKey: process.env.MINERADOR_WEBHOOK_KEY,
    };
    delete process.env.DISSECADOR_WEBHOOK_URL;
    delete process.env.DISSECADOR_WEBHOOK_KEY;
    process.env.TOPADS_WEBHOOK_URL = "https://topads.exemplo/hook";
    process.env.TOPADS_WEBHOOK_KEY = "top";
    assert.equal(webhookConfig("dissecar")?.url, "https://topads.exemplo/hook");
    assert.equal(webhookConfig("baixar_top_ads")?.key, "top");
    process.env.DISSECADOR_WEBHOOK_URL = "https://dissecar.exemplo/hook";
    process.env.DISSECADOR_WEBHOOK_KEY = "dis";
    assert.equal(webhookConfig("baixar_top_ads")?.url, "https://dissecar.exemplo/hook");
    delete process.env.MINERADOR_WEBHOOK_URL;
    delete process.env.MINERADOR_WEBHOOK_KEY;
    assert.equal(webhookConfig("varredura_idiomas")?.url, "https://dissecar.exemplo/hook");
    assert.equal(webhookConfig("varredura_idiomas")?.key, "dis");
    process.env.MINERADOR_WEBHOOK_URL = "https://minerador.exemplo/hook";
    process.env.MINERADOR_WEBHOOK_KEY = "mina";
    assert.equal(webhookConfig("varredura_idiomas")?.url, "https://minerador.exemplo/hook");
    assert.equal(webhookConfig("varredura_idiomas")?.key, "mina");
    delete process.env.MINERADOR_WEBHOOK_URL;
    delete process.env.MINERADOR_WEBHOOK_KEY;
    delete process.env.DISSECADOR_WEBHOOK_URL;
    delete process.env.DISSECADOR_WEBHOOK_KEY;
    assert.equal(webhookConfig("varredura_idiomas"), null);
    restore("DISSECADOR_WEBHOOK_URL", saved.dissectorUrl);
    restore("DISSECADOR_WEBHOOK_KEY", saved.dissectorKey);
    restore("TOPADS_WEBHOOK_URL", saved.topadsUrl);
    restore("TOPADS_WEBHOOK_KEY", saved.topadsKey);
    restore("MINERADOR_WEBHOOK_URL", saved.minerUrl);
    restore("MINERADOR_WEBHOOK_KEY", saved.minerKey);
  });

  it("não repete a varredura automática se já existe pedido aberto ou concluído", () => {
    assert.equal(shouldAutoVarredura(3.5, []), true);
    assert.equal(shouldAutoVarredura(3, []), false);
    assert.equal(
      shouldAutoVarredura(3.5, [{ action: "varredura_idiomas", status: "failed" }]),
      false,
    );
    assert.equal(
      shouldAutoVarredura(5, [{ action: "varredura_idiomas", status: "pending" }]),
      false,
    );
    assert.equal(
      shouldAutoVarredura(5, [{ action: "varredura_idiomas", status: "done" }]),
      false,
    );
  });

  it("envia os dois headers e não repete a chamada", async () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async (_url, init) => {
      calls += 1;
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("authorization"), "Bearer segredo");
      assert.equal(headers.get("x-automation-key"), "segredo");
      assert.equal(headers.get("content-type"), "application/json");
      return new Response("não", { status: 502 });
    };
    try {
      await assert.rejects(
        () =>
          postWebhook(
            { url: "https://bot.exemplo/hook", key: "segredo" },
            webhookBody({
              action: "baixar_top_ads",
              actionId: "8d2c1c3e-1b4a-4f0e-9c2a-6b7d8e9f0a1b",
              offer: offer(),
              requestedBy: "membro@fiara.com.br",
              requestedAt: "2026-11-16T18:00:00.000Z",
            }),
          ),
        /502/,
      );
      assert.equal(calls, 1);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("fila do Swipe", () => {
  it("manda baixar_top_ads, dissecar e varredura_idiomas pra fila, e modelar segue no webhook", () => {
    const saved = { url: process.env.MODELADOR_WEBHOOK_URL, key: process.env.MODELADOR_WEBHOOK_KEY };
    delete process.env.MODELADOR_WEBHOOK_URL;
    delete process.env.MODELADOR_WEBHOOK_KEY;
    assert.equal(actionTarget("baixar_top_ads"), "fila");
    assert.equal(actionTarget("dissecar"), "fila");
    assert.equal(actionTarget("varredura_idiomas"), "fila");
    assert.equal(actionTarget("modelar"), null);
    process.env.MODELADOR_WEBHOOK_URL = "https://builder.exemplo/hook";
    process.env.MODELADOR_WEBHOOK_KEY = "mod";
    assert.equal((actionTarget("modelar") as { url: string }).url, "https://builder.exemplo/hook");
    restore("MODELADOR_WEBHOOK_URL", saved.url);
    restore("MODELADOR_WEBHOOK_KEY", saved.key);
  });

  it("grava pending e não chama webhook quando o destino é a fila", async () => {
    const store = createMemoryActionStore();
    let posts = 0;
    const row = await requestOfferAction({
      offer: offer(),
      action: "varredura_idiomas",
      requestedBy: "membro@fiara.com.br",
      store,
      config: "fila",
      post: async () => {
        posts += 1;
      },
    });
    assert.equal(row.status, "pending");
    assert.equal(posts, 0);
    const saved = await store.get(row.id);
    assert.equal(saved?.status, "pending");
  });
});
