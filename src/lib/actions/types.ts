export const OFFER_ACTIONS = [
  "baixar_top_ads",
  "modelar",
  "dissecar",
  "varredura_idiomas",
  /** Pedido do CopyScale sem oferta cadastrada (offer_id null). */
  "minerar_nicho",
] as const;
export const BUTTON_ACTIONS = ["baixar_top_ads", "modelar", "varredura_idiomas"] as const;
export const OFFER_ACTION_STATUSES = ["pending", "sent", "in_progress", "waiting_ok", "done", "failed"] as const;

export type OfferActionName = (typeof OFFER_ACTIONS)[number];
export type OfferActionStatus = (typeof OFFER_ACTION_STATUSES)[number];

export type OfferAction = {
  id: string;
  /** null só em minerar_nicho (pedido do CopyScale ainda sem oferta). */
  offer_id: string | null;
  action: OfferActionName;
  status: OfferActionStatus;
  requested_by: string;
  result_url: string | null;
  error: string | null;
  created_at: string;
  payload: Record<string, unknown>;
  builder_notes: string | null;
  builder_session_url: string | null;
  fired_at: string | null;
  fire_error: string | null;
  updated_at: string;
};

export type ActionPatch = Partial<
  Pick<
    OfferAction,
    "status" | "result_url" | "error" | "builder_notes" | "builder_session_url" | "fired_at" | "fire_error"
  >
>;

export type ActionStore = {
  insert(action: OfferAction): Promise<void>;
  update(id: string, patch: ActionPatch): Promise<OfferAction | null>;
  get(id: string): Promise<OfferAction | null>;
  latestForOffer(offerId: string): Promise<OfferAction[]>;
  listForOffer(offerId: string): Promise<OfferAction[]>;
  listByAction(action: OfferActionName, limit?: number): Promise<OfferAction[]>;
};

