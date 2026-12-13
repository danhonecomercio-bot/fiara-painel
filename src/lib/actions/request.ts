import { randomUUID } from "node:crypto";
import type { OfferDetail } from "../offers/types";
import type { ActionStore, OfferAction, OfferActionName } from "./types";
import {
  BuilderFireError,
  fireBuilder,
  type BuilderConfig,
  type ModelarPayload,
} from "./builder";
import type { ActionTarget } from "./queue";
import { postWebhook, webhookBody } from "./webhook";

export async function requestOfferAction(input: {
  offer: Pick<OfferDetail, "id" | "slug" | "title" | "libraries">;
  action: OfferActionName;
  requestedBy: string;
  store: ActionStore;
  config: ActionTarget;
  now?: Date;
  post?: typeof postWebhook;
}): Promise<OfferAction> {
  if (!input.config) {
    throw new ActionRequestError(
      input.action === "modelar" ? "em breve" : "não configurado",
      503,
    );
  }

  const requestedAt = (input.now ?? new Date()).toISOString();
  const row: OfferAction = {
    id: randomUUID(),
    offer_id: input.offer.id,
    action: input.action,
    status: "pending",
    requested_by: input.requestedBy,
    result_url: null,
    error: null,
    created_at: requestedAt,
    payload: {},
    builder_notes: null,
    builder_session_url: null,
    fired_at: null,
    fire_error: null,
    updated_at: requestedAt,
  };
  await input.store.insert(row);

  // Fila: o pedido fica em "pending" até o projeto Swipe pegar e marcar done/failed.
  if (input.config === "fila") return row;

  const body = webhookBody({
    action: input.action,
    actionId: row.id,
    offer: input.offer,
    requestedBy: input.requestedBy,
    requestedAt,
  });

  try {
    await (input.post ?? postWebhook)(input.config, body);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao chamar o webhook.";
    const failed = await input.store.update(row.id, { status: "failed", error: message });
    return failed ?? { ...row, status: "failed", error: message };
  }

  const sent = await input.store.update(row.id, { status: "sent", error: null });
  return sent ?? { ...row, status: "sent" };
}

/**
 * Modelar: grava o pedido com o payload do formulário (pending) e, se o Builder
 * estiver configurado, aciona a rotina uma única vez.
 */
export async function requestModelar(input: {
  offer: Pick<OfferDetail, "id">;
  payload: ModelarPayload;
  requestedBy: string;
  store: ActionStore;
  config: BuilderConfig | null;
  now?: Date;
  fire?: typeof fireBuilder;
}): Promise<OfferAction> {
  const requestedAt = (input.now ?? new Date()).toISOString();
  const row: OfferAction = {
    id: randomUUID(),
    offer_id: input.offer.id,
    action: "modelar",
    status: "pending",
    requested_by: input.requestedBy,
    result_url: null,
    error: null,
    created_at: requestedAt,
    payload: input.payload as unknown as Record<string, unknown>,
    builder_notes: null,
    builder_session_url: null,
    fired_at: null,
    fire_error: null,
    updated_at: requestedAt,
  };
  await input.store.insert(row);
  if (!input.config) return row;
  return fireModelar({ row, store: input.store, config: input.config, now: input.now, fire: input.fire });
}

export async function fireModelar(input: {
  row: OfferAction;
  store: ActionStore;
  config: BuilderConfig;
  now?: Date;
  fire?: typeof fireBuilder;
}): Promise<OfferAction> {
  const { row, store } = input;
  try {
    const result = await (input.fire ?? fireBuilder)(input.config, row.id);
    const patch = {
      status: "sent" as const,
      fired_at: (input.now ?? new Date()).toISOString(),
      builder_session_url: result.sessionUrl,
      fire_error: null,
    };
    return (await store.update(row.id, patch)) ?? { ...row, ...patch };
  } catch (error) {
    const message =
      error instanceof BuilderFireError || error instanceof Error ? error.message : "Falha ao acionar o Builder.";
    const patch = { status: "failed" as const, fire_error: message };
    return (await store.update(row.id, patch)) ?? { ...row, ...patch };
  }
}

export class ActionRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
