import { formatFunnel, ticketInBrl } from "./format";
import { matchesNiche, nicheParents } from "./niches";
import type { ModelingCheck } from "./schema";
import type { OfferCard } from "./types";

export const SCORE_FILTERS = [
  "5",
  "4.5",
  "4",
  "3.5",
  "3",
  "2.5",
  "2",
  "1.5",
  "1",
  "0.5",
  "0",
  "nao_avaliada",
] as const;

export type ScoreFilter = (typeof SCORE_FILTERS)[number];

export function scoreFilterLabel(value: ScoreFilter) {
  if (value === "nao_avaliada") return "Não avaliada";
  return value.replace(".", ",");
}

/** Cada coluna clicável tem a ordem do primeiro clique e a invertida do segundo. O terceiro volta ao padrão. */
export const COLUMN_SORTS = {
  anuncios: { first: "anuncios", second: "anuncios_asc" },
  nicho: { first: "nicho", second: "nicho_desc" },
  funil: { first: "funil", second: "funil_desc" },
  ticket: { first: "ticket", second: "ticket_asc" },
  oportunidade: { first: "oportunidade", second: "oportunidade_asc" },
} as const;

export type SortColumn = keyof typeof COLUMN_SORTS;

export const ORDEM_LABELS = {
  anuncios: "Mais anúncios",
  anuncios_asc: "Menos anúncios",
  crescimento: "Maior crescimento",
  recentes: "Mais recentes",
  nicho: "Nicho (A a Z)",
  nicho_desc: "Nicho (Z a A)",
  funil: "Funil (A a Z)",
  funil_desc: "Funil (Z a A)",
  ticket: "Maior ticket",
  ticket_asc: "Menor ticket",
  oportunidade: "Oportunidades primeiro",
  oportunidade_asc: "Oportunidades por último",
} as const;

export type Ordem = keyof typeof ORDEM_LABELS;

export const DEFAULT_ORDEM: Ordem = "anuncios";

export function parseOrdem(value: string | null | undefined): Ordem {
  return value && Object.hasOwn(ORDEM_LABELS, value) ? (value as Ordem) : DEFAULT_ORDEM;
}

export function nextOrdem(column: SortColumn, current: Ordem): Ordem {
  const { first, second } = COLUMN_SORTS[column];
  if (current === first) return second;
  if (current === second) return DEFAULT_ORDEM;
  return first;
}

export function sortDirection(column: SortColumn, current: Ordem): "ascending" | "descending" | null {
  const { first, second } = COLUMN_SORTS[column];
  if (current !== first && current !== second) return null;
  if (current.endsWith("_asc")) return "ascending";
  if (current.endsWith("_desc")) return "descending";
  return column === "nicho" || column === "funil" ? "ascending" : "descending";
}

export type OfferFilters = {
  q: string;
  nicho: string[];
  idioma: string[];
  oportunidade: ScoreFilter[];
  soOportunidades: boolean;
  ordem: Ordem;
};

export function isModelingOpportunity(check: ModelingCheck | null | undefined) {
  return Boolean(check?.techniques.some((technique) => technique.available));
}

export function parseFilters(params: {
  q?: string | string[];
  nicho?: string | string[];
  idioma?: string | string[];
  oportunidade?: string | string[];
  so_oportunidades?: string | string[];
  ordem?: string | string[];
}): OfferFilters {
  return {
    q: first(params.q) ?? "",
    nicho: many(params.nicho),
    idioma: many(params.idioma),
    oportunidade: many(params.oportunidade)
      .map((value) => value.replace(",", "."))
      .filter(isScoreFilter),
    soOportunidades: first(params.so_oportunidades) === "1",
    ordem: parseOrdem(first(params.ordem)),
  };
}

export function filterAndSort(cards: OfferCard[], filters: OfferFilters) {
  const query = fold(filters.q.trim());
  const filtered = cards.filter((card) => {
    if (filters.nicho.length > 0 && !matchesNiche(card.niche, filters.nicho)) return false;
    if (filters.idioma.length > 0 && !filters.idioma.includes(card.language_country ?? "")) {
      return false;
    }
    if (filters.oportunidade.length > 0 && !matchesScore(card.opportunity_score, filters.oportunidade)) {
      return false;
    }
    if (filters.soOportunidades && !card.modeling_opportunity) return false;
    if (!query) return true;
    const haystack = [
      card.title,
      card.slug,
      card.promise,
      card.niche,
      ...nicheParents(card.niche),
      card.language_country,
      card.front_ticket,
      card.funnel_model,
      ...card.library_names,
    ]
      .filter(Boolean)
      .join(" ");
    return fold(haystack).includes(query);
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => compareCards(a, b, filters.ordem));
  return sorted;
}

// Empate dentro da ordem escolhida (mesmo nicho, mesmo funil...) sempre cai em mais anúncios primeiro.
function compareCards(a: OfferCard, b: OfferCard, ordem: Ordem) {
  return (
    compareBy(a, b, ordem) ||
    (b.total_active_ads ?? -1) - (a.total_active_ads ?? -1) ||
    a.title.localeCompare(b.title, "pt-BR")
  );
}

function compareBy(a: OfferCard, b: OfferCard, ordem: Ordem): number {
  switch (ordem) {
    case "crescimento": {
      const left = growth(a);
      const right = growth(b);
      return left === right ? 0 : right - left;
    }
    case "recentes":
      return timestamp(b.last_captured_at) - timestamp(a.last_captured_at);
    case "anuncios":
    case "anuncios_asc":
      return compareValues(a.total_active_ads, b.total_active_ads, ordem === "anuncios");
    case "nicho":
    case "nicho_desc":
      return compareValues(a.niche, b.niche, ordem === "nicho_desc");
    case "funil":
    case "funil_desc":
      return compareValues(
        formatFunnel(a.funnel_model),
        formatFunnel(b.funnel_model),
        ordem === "funil_desc",
      );
    case "ticket":
    case "ticket_asc":
      return compareValues(ticketInBrl(a.front_ticket), ticketInBrl(b.front_ticket), ordem === "ticket");
    case "oportunidade":
    case "oportunidade_asc": {
      const descending = ordem === "oportunidade";
      return (
        compareValues(Number(a.modeling_opportunity), Number(b.modeling_opportunity), descending) ||
        compareValues(a.opportunity_score, b.opportunity_score, descending)
      );
    }
  }
}

/** Sem valor vai sempre para o fim, nas duas direções. */
function compareValues<T extends string | number>(a: T | null, b: T | null, descending: boolean) {
  const emptyA = a == null || a === "";
  const emptyB = b == null || b === "";
  if (emptyA || emptyB) return Number(emptyA) - Number(emptyB);
  const result =
    typeof a === "string" && typeof b === "string"
      ? a.localeCompare(b, "pt-BR", { sensitivity: "base" })
      : Number(a) - Number(b);
  return descending ? -result : result;
}

function growth(card: OfferCard) {
  if (card.total_active_ads == null || card.prev_total_active_ads == null) return Number.NEGATIVE_INFINITY;
  return card.total_active_ads - card.prev_total_active_ads;
}

function timestamp(value: string | null) {
  if (!value) return 0;
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function first(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

function many(value: string | string[] | undefined) {
  if (!value) return [];
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

function isScoreFilter(value: string): value is ScoreFilter {
  return (SCORE_FILTERS as readonly string[]).includes(value);
}

function matchesScore(score: number | null, selected: ScoreFilter[]) {
  if (score == null) return selected.includes("nao_avaliada");
  const token = Number.isInteger(score) ? String(score) : score.toFixed(1);
  return selected.includes(token as ScoreFilter);
}
