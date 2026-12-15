import "server-only";
import { getActionStore } from "./store";
import type { OfferAction } from "./types";

/** Pedidos Modelar, do mais novo ao mais antigo. Lista vazia se a tabela ainda não existe. */
export async function listModelar(limit = 300): Promise<OfferAction[]> {
  try {
    return await getActionStore().listByAction("modelar", limit);
  } catch {
    return [];
  }
}

/** Último pedido Modelar de cada oferta, por offer_id. */
export async function latestModelarByOffer(): Promise<Record<string, OfferAction>> {
  const latest: Record<string, OfferAction> = {};
  for (const row of await listModelar(1000)) {
    if (row.offer_id && !latest[row.offer_id]) latest[row.offer_id] = row;
  }
  return latest;
}
