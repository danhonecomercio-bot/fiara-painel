import Link from "next/link";
import { AdsReadout } from "@/components/ads-readout";
import { ModelarChip } from "@/components/modelar-status";
import type { OfferAction } from "@/lib/actions/types";
import { OportunidadeMark, OpportunityBadge } from "@/components/opportunity-badge";
import { formatFunnel, formatListUpdated, formatTicketCompact } from "@/lib/offers/format";
import {
  DEFAULT_ORDEM,
  nextOrdem,
  ORDEM_LABELS,
  sortDirection,
  type Ordem,
  type SortColumn,
} from "@/lib/offers/query";
import { nicheParents } from "@/lib/offers/niches";
import type { OfferCard } from "@/lib/offers/types";
import { cn } from "@/lib/utils";

type ModelarMap = Record<string, OfferAction>;

export function OfferList({
  offers,
  modelar = {},
  ordem,
  query,
}: {
  offers: OfferCard[];
  modelar?: ModelarMap;
  ordem: Ordem;
  /** Query string atual, para o clique na coluna manter busca e filtros. */
  query: string;
}) {
  const sort = { ordem, query };
  return (
    <>
      <ul className="grid gap-3 md:hidden">
        {offers.map((offer) => (
          <li key={offer.id}>
            <OfferCardView offer={offer} modelar={modelar[offer.id] ?? null} />
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto rounded-md border border-line md:block">
        <table className="w-full min-w-[920px] border-collapse text-sm">
          <thead className="bg-panel text-left text-xs uppercase tracking-wide text-gold">
            <tr>
              <th className="px-3 py-2 font-semibold">Oferta</th>
              <SortableHeader column="anuncios" label="Anúncios" {...sort} />
              <SortableHeader column="nicho" label="Nicho" {...sort} />
              <th className="px-3 py-2 font-semibold">Idioma/país</th>
              <SortableHeader column="funil" label="Funil" {...sort} />
              <SortableHeader column="ticket" label="TM" className="w-px px-2" {...sort} />
              <SortableHeader column="oportunidade" label="Oportunidade" {...sort} />
              <th className="w-px px-2 py-2 font-semibold">Atualizado</th>
            </tr>
          </thead>
          <tbody>
            {offers.map((offer) => (
              <tr key={offer.id} className="border-t border-line align-top hover:bg-panel/70">
                <td className="px-3 py-2.5">
                  <OfferTitle offer={offer} modelar={modelar[offer.id] ?? null} />
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <AdsReadout
                    total={offer.total_active_ads}
                    previousTotal={offer.prev_total_active_ads}
                    previousCapturedAt={offer.prev_captured_at}
                  />
                </td>
                <td className="px-3 py-2.5"><NicheText niche={offer.niche} /></td>
                <td className="max-w-[16rem] px-3 py-2.5">
                  <ClampText text={offer.language_country} />
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">{formatFunnel(offer.funnel_model) ?? "—"}</td>
                <td className="w-px px-2 py-2.5">
                  <TicketCell value={offer.front_ticket} />
                </td>
                <td className="px-3 py-2.5">
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <OportunidadeMark available={offer.modeling_opportunity} />
                    <OpportunityBadge score={offer.opportunity_score} />
                  </span>
                </td>
                <td className="w-px whitespace-nowrap px-2 py-2.5 text-muted tabular-nums">
                  {offer.last_captured_at ? formatListUpdated(offer.last_captured_at) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function SortableHeader({
  column,
  label,
  ordem,
  query,
  className,
}: {
  column: SortColumn;
  label: string;
  ordem: Ordem;
  query: string;
  className?: string;
}) {
  const direction = sortDirection(column, ordem);
  const next = nextOrdem(column, ordem);
  const params = new URLSearchParams(query);
  if (next === DEFAULT_ORDEM) params.delete("ordem");
  else params.set("ordem", next);
  const search = params.toString();
  return (
    <th aria-sort={direction ?? undefined} className={cn("px-3 py-2 font-semibold", className)}>
      <Link
        href={search ? `/?${search}` : "/"}
        scroll={false}
        prefetch={false}
        title={`Ordenar: ${ORDEM_LABELS[next]}`}
        className="group inline-flex items-center gap-1 whitespace-nowrap hover:text-white"
      >
        {label}
        <span
          aria-hidden="true"
          className={cn("text-[10px]", !direction && "opacity-40 group-hover:opacity-100")}
        >
          {direction === "ascending" ? "▲" : direction === "descending" ? "▼" : "↕"}
        </span>
      </Link>
    </th>
  );
}

function OfferCardView({ offer, modelar }: { offer: OfferCard; modelar: OfferAction | null }) {
  return (
    <Link
      href={`/ofertas/${encodeURIComponent(offer.slug)}`}
      className="grid gap-2 rounded-md border border-line bg-panel p-3 hover:border-gold/50"
    >
      <div className="flex items-start justify-between gap-3">
        <OfferTitle offer={offer} linked={false} modelar={modelar} />
        <span className="inline-flex flex-wrap items-center justify-end gap-1">
          <OportunidadeMark available={offer.modeling_opportunity} />
          <OpportunityBadge score={offer.opportunity_score} />
        </span>
      </div>
      <AdsReadout
        total={offer.total_active_ads}
        previousTotal={offer.prev_total_active_ads}
        previousCapturedAt={offer.prev_captured_at}
      />
      <ul className="grid gap-0.5 text-sm text-muted">
        <li><NicheText niche={offer.niche} empty="Nicho não informado" /></li>
        <li>
          <ClampText text={offer.language_country} empty="Idioma não informado" />
        </li>
        <li>{formatFunnel(offer.funnel_model) ?? "Funil não informado"}</li>
        <li>
          TM <TicketCell value={offer.front_ticket} />
        </li>
      </ul>
      <p className="text-sm text-muted tabular-nums">
        {offer.last_captured_at ? formatListUpdated(offer.last_captured_at) : "—"}
      </p>
    </Link>
  );
}

function NicheText({ niche, empty = "—" }: { niche: string | null; empty?: string }) {
  const parents = nicheParents(niche);
  return (
    <>
      {niche ?? empty}
      {parents.length > 0 ? <span className="block text-xs text-muted">{parents.join(" · ")}</span> : null}
    </>
  );
}

// Título e idioma/país cabem em no máximo 3 linhas; o texto inteiro fica no tooltip e na página da oferta.
function ClampText({ text, empty = "—" }: { text: string | null; empty?: string }) {
  if (!text) return <span>{empty}</span>;
  return (
    <span title={text} className="line-clamp-3">
      {text}
    </span>
  );
}

function TicketCell({ value }: { value: string | null }) {
  const compact = formatTicketCompact(value);
  if (!compact) return <span className="text-muted">—</span>;
  return (
    <span title={value ?? undefined} className="whitespace-nowrap tabular-nums">
      {compact}
    </span>
  );
}

function OfferTitle({
  offer,
  linked = true,
  modelar = null,
}: {
  offer: OfferCard;
  linked?: boolean;
  modelar?: OfferAction | null;
}) {
  const title = (
    <span title={offer.title} className="line-clamp-3 font-display text-lg leading-6 text-gold">
      {offer.title}
    </span>
  );

  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {linked ? (
          <Link href={`/ofertas/${encodeURIComponent(offer.slug)}`} className="hover:underline">
            {title}
          </Link>
        ) : (
          title
        )}
        {offer.is_example ? (
          <span className="rounded border border-gold/60 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-gold">
            exemplo
          </span>
        ) : null}
        {offer.status === "paused" ? (
          <span className="rounded border border-white/30 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
            Pausada
          </span>
        ) : null}
        {offer.expert ? <span className="text-xs text-muted">Expert</span> : null}
      </div>
      {modelar ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <ModelarChip row={modelar} />
          {modelar.builder_session_url && linked ? (
            <a
              href={modelar.builder_session_url}
              target="_blank"
              rel="noreferrer"
              className="text-gold underline decoration-gold/40 underline-offset-2"
            >
              ver o Builder trabalhando
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
