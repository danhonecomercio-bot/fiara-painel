import type { OfferActionName } from "./types";
import { webhookConfig, type WebhookConfig } from "./webhook";

// Pedidos que o projeto Swipe (Claude) processa lendo a fila em offer_actions.
// O painel só grava a linha com status "pending"; ninguém chama webhook.
export const QUEUED_ACTIONS = ["baixar_top_ads", "dissecar", "varredura_idiomas"] as const;

export type ActionTarget = WebhookConfig | "fila" | null;

export function isQueuedAction(action: OfferActionName) {
  return (QUEUED_ACTIONS as readonly string[]).includes(action);
}

export function actionTarget(action: OfferActionName): ActionTarget {
  return isQueuedAction(action) ? "fila" : webhookConfig(action);
}
