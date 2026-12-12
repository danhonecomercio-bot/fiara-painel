"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { canRefire, LANGUAGE_LABELS, PAGE_MODEL_LABELS } from "@/lib/actions/builder";
import type { OfferAction, OfferActionStatus } from "@/lib/actions/types";
import { cn } from "@/lib/utils";

const STATUS: Record<OfferActionStatus, { label: string; className: string }> = {
  pending: { label: "Pendente", className: "border-white/40 text-white" },
  sent: { label: "Enviado", className: "border-sky-400/70 text-sky-300" },
  in_progress: { label: "Em andamento", className: "border-violet-400/70 text-violet-300" },
  waiting_ok: { label: "Esperando teu ok", className: "border-amber-400 bg-amber-400/15 text-amber-300" },
  done: { label: "Pronto", className: "border-emerald-400/70 text-emerald-300" },
  failed: { label: "Falhou", className: "border-danger text-danger" },
};

export const OPEN_MODELAR_STATUSES: OfferActionStatus[] = ["pending", "sent", "in_progress", "waiting_ok"];

export function ModelarChip({ row, className }: { row: Pick<OfferAction, "status">; className?: string }) {
  const status = STATUS[row.status] ?? STATUS.pending;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap",
        status.className,
        className,
      )}
    >
      Modelar · {status.label}
    </span>
  );
}

/** Status completo de um pedido Modelar: chip, notas do Builder, links e "Acionar de novo". */
export function ModelarStatus({
  row,
  builderConfigured,
  onChange,
  showPayload = true,
}: {
  row: OfferAction;
  builderConfigured: boolean;
  onChange?: (row: OfferAction) => void;
  showPayload?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const refire = canRefire(row);
  const legacy = row.status === "sent" && !row.fired_at;

  async function fireAgain() {
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/offer-actions/${encodeURIComponent(row.id)}/acionar`, { method: "POST" });
      const payload = (await response.json()) as { action?: OfferAction; message?: string };
      if (payload.action) onChange?.(payload.action);
      if (!response.ok && payload.message) setNotice(payload.message);
    } catch {
      setNotice("Não foi possível acionar o Builder.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-1.5 text-sm" data-testid="modelar-status">
      <div className="flex flex-wrap items-center gap-2">
        <ModelarChip row={row} />
        <span className="text-xs text-muted">pedido em {formatStamp(row.created_at)}</span>
        {row.fired_at ? <span className="text-xs text-muted">acionado {formatStamp(row.fired_at)}</span> : null}
      </div>
      {row.status === "pending" && !builderConfigured ? (
        <p className="text-xs text-amber-300">Builder não configurado. O pedido ficou na fila.</p>
      ) : null}
      {legacy ? (
        <p className="text-xs text-muted">Pedido antigo (Grok). O Builder do Claude nunca foi acionado para ele.</p>
      ) : null}
      {showPayload ? <PayloadSummary payload={row.payload} /> : null}
      {row.builder_notes ? (
        <p className="whitespace-pre-line rounded border border-line bg-panel-2 px-2 py-1.5 text-xs leading-5">
          {row.builder_notes}
        </p>
      ) : null}
      {row.fire_error ? <p className="break-words text-xs text-danger">{row.fire_error}</p> : null}
      {row.error && row.error !== row.fire_error ? <p className="break-words text-xs text-danger">{row.error}</p> : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {row.result_url ? (
          <a href={row.result_url} target="_blank" rel="noreferrer" className="text-gold underline decoration-gold/40 underline-offset-2">
            {/github\.com\/.+\/pull\//.test(row.result_url) ? "Ver o PR" : "Ver o preview"}
          </a>
        ) : null}
        {row.builder_session_url ? (
          <a
            href={row.builder_session_url}
            target="_blank"
            rel="noreferrer"
            className="text-gold underline decoration-gold/40 underline-offset-2"
          >
            ver o Builder trabalhando
          </a>
        ) : null}
        {refire ? (
          <Button type="button" size="sm" variant="outline" disabled={busy || !builderConfigured} onClick={fireAgain}>
            {busy ? "Acionando…" : "Acionar de novo"}
          </Button>
        ) : null}
        {refire && !builderConfigured ? <span className="text-muted">Builder não configurado</span> : null}
      </div>
      {notice ? <p className="text-xs text-danger">{notice}</p> : null}
    </div>
  );
}

function PayloadSummary({ payload }: { payload: Record<string, unknown> }) {
  const languages = Array.isArray(payload.languages) ? (payload.languages as string[]) : [];
  if (languages.length === 0) return null;
  const other = typeof payload.other_language === "string" ? payload.other_language : "";
  const prices = (payload.front_prices ?? {}) as Record<string, string>;
  const model = PAGE_MODEL_LABELS[payload.page_model as keyof typeof PAGE_MODEL_LABELS];
  const notes = typeof payload.notes === "string" ? payload.notes : "";
  return (
    <ul className="grid gap-0.5 text-xs text-muted">
      <li>
        Idiomas:{" "}
        {languages
          .map((code) => {
            const label = code === "OUTRO" ? other || "Outro" : (LANGUAGE_LABELS[code as keyof typeof LANGUAGE_LABELS] ?? code);
            return prices[code] ? `${label} (${prices[code]})` : label;
          })
          .join(", ")}
      </li>
      {model ? <li>Modelo: {model}</li> : null}
      {notes ? <li className="whitespace-pre-line">Obs.: {notes}</li> : null}
    </ul>
  );
}

const stampFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function formatStamp(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : stampFormat.format(date).replace(",", " às");
}
