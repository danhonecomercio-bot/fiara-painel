"use client";

import Link from "next/link";
import { useState } from "react";
import { ModelarStatus } from "@/components/modelar-status";
import type { OfferAction } from "@/lib/actions/types";

export function ModelarList({
  rows,
  offers,
  builderConfigured,
}: {
  rows: OfferAction[];
  offers: Record<string, { slug: string; title: string }>;
  builderConfigured: boolean;
}) {
  // Resposta do "Acionar de novo" vale até o próximo refresh trazer uma versão mais nova.
  const [overrides, setOverrides] = useState<Record<string, OfferAction>>({});
  const items = rows.map((row) => {
    const local = overrides[row.id];
    return local && local.updated_at >= row.updated_at ? local : row;
  });

  return (
    <ul className="grid gap-3">
      {items.map((row) => {
        const offer = row.offer_id ? offers[row.offer_id] : undefined;
        return (
          <li key={row.id} className="grid gap-2 rounded-md border border-line bg-panel p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              {offer ? (
                <Link
                  href={`/ofertas/${encodeURIComponent(offer.slug)}`}
                  className="font-display text-lg leading-6 text-gold hover:underline"
                >
                  {offer.title}
                </Link>
              ) : (
                <span className="text-muted">Oferta removida</span>
              )}
              <span className="text-xs text-muted">{row.requested_by}</span>
            </div>
            <ModelarStatus
              row={row}
              builderConfigured={builderConfigured}
              onChange={(next) => setOverrides((current) => ({ ...current, [next.id]: next }))}
            />
          </li>
        );
      })}
    </ul>
  );
}
