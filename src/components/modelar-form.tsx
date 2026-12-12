"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LANGUAGE_LABELS, MODELAR_LANGUAGES, MODELAR_PAGE_MODELS, PAGE_MODEL_LABELS } from "@/lib/actions/builder";
import type { OfferAction } from "@/lib/actions/types";

type Language = (typeof MODELAR_LANGUAGES)[number];
type PageModel = (typeof MODELAR_PAGE_MODELS)[number];

const PAGE_MODEL_HINTS: Record<PageModel, string> = {
  quiz_lp: "Padrão para quiz. O A/B com VSL fica esperando a VSL.",
  vsl: "Anúncio direto para a VSL.",
  lp: "Anúncio direto para a página de vendas.",
};

function defaultPageModel(funnelModel: string | null): PageModel {
  const value = (funnelModel ?? "").toLowerCase();
  if (value.includes("quiz")) return "quiz_lp";
  if (value.includes("vsl")) return "vsl";
  if (value.includes("lp")) return "lp";
  return "quiz_lp";
}

export function ModelarForm({
  slug,
  funnelModel,
  open,
  onClose,
  onCreated,
}: {
  slug: string;
  funnelModel: string | null;
  open: boolean;
  onClose: () => void;
  onCreated: (row: OfferAction, builderConfigured: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [languages, setLanguages] = useState<Language[]>(["EN"]);
  const [other, setOther] = useState("");
  const [pageModel, setPageModel] = useState<PageModel>(() => defaultPageModel(funnelModel));
  const [prices, setPrices] = useState<Partial<Record<Language, string>>>({});
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

  function toggle(language: Language) {
    setLanguages((current) =>
      current.includes(language) ? current.filter((item) => item !== language) : [...current, language],
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (languages.length === 0) return setError("Escolha pelo menos um idioma.");
    if (languages.includes("OUTRO") && !other.trim()) return setError("Diga qual é o outro idioma/país.");
    setBusy(true);
    try {
      const front_prices: Record<string, string> = {};
      for (const language of languages) {
        const price = prices[language]?.trim();
        if (price) front_prices[language] = price;
      }
      const response = await fetch(`/api/offers/${encodeURIComponent(slug)}/actions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "modelar",
          payload: { languages, other_language: other.trim(), page_model: pageModel, front_prices, notes: notes.trim() },
        }),
      });
      const payload = (await response.json()) as { action?: OfferAction; builder_configured?: boolean; message?: string };
      if (!payload.action) {
        setError(payload.message ?? "Não foi possível gravar o pedido.");
        return;
      }
      onCreated(payload.action, payload.builder_configured !== false);
      onClose();
    } catch {
      setError("Não foi possível gravar o pedido.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-md border border-line bg-panel p-0 text-white backdrop:bg-black/70"
    >
      <form onSubmit={submit} className="grid gap-4 p-4">
        <div className="grid gap-1">
          <h2 className="font-subtitle text-2xl text-gold">Modelar esta oferta</h2>
          <p className="text-xs text-muted">O pedido vai na hora para o Builder do projeto Funis.</p>
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold">Idiomas/países do funil</legend>
          <div className="flex flex-wrap gap-2">
            {MODELAR_LANGUAGES.map((language) => (
              <label
                key={language}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-line px-2 py-1 text-sm has-[:checked]:border-gold has-[:checked]:text-gold"
              >
                <input
                  type="checkbox"
                  className="accent-[#e6b869]"
                  checked={languages.includes(language)}
                  onChange={() => toggle(language)}
                />
                {LANGUAGE_LABELS[language]}
              </label>
            ))}
          </div>
          {languages.includes("OUTRO") ? (
            <Input
              aria-label="Outro idioma/país"
              placeholder="Qual? Ex.: NL / Holanda"
              value={other}
              maxLength={80}
              onChange={(event) => setOther(event.target.value)}
            />
          ) : null}
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-semibold">Modelo de página</legend>
          {MODELAR_PAGE_MODELS.map((model) => (
            <label key={model} className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="radio"
                name="page_model"
                className="mt-1 accent-[#e6b869]"
                checked={pageModel === model}
                onChange={() => setPageModel(model)}
              />
              <span>
                {PAGE_MODEL_LABELS[model].replace(/ \(.*\)$/, "")}
                <span className="block text-xs text-muted">{PAGE_MODEL_HINTS[model]}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {languages.length > 0 ? (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-semibold">
              Preço do front <span className="font-normal text-muted">(opcional)</span>
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {languages.map((language) => (
                <label key={language} className="grid gap-1 text-xs text-muted">
                  {language === "OUTRO" ? other.trim() || "Outro" : LANGUAGE_LABELS[language]}
                  <Input
                    placeholder={language === "PT" ? "R$ 37" : language === "EN" ? "$ 27" : "€ 27"}
                    value={prices[language] ?? ""}
                    maxLength={60}
                    onChange={(event) => setPrices((current) => ({ ...current, [language]: event.target.value }))}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        <label className="grid gap-1 text-sm font-semibold">
          Observações
          <textarea
            value={notes}
            maxLength={4000}
            rows={3}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Ex.: trocar o expert por narrador, manter os 2 bumps."
            className="rounded-md border border-line bg-panel px-3 py-2 text-sm font-normal text-white outline-none placeholder:text-white/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
          />
        </label>

        {error ? <p className="text-sm text-danger">{error}</p> : null}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Enviando…" : "Mandar pro Builder"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
