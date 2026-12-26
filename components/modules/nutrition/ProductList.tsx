"use client";

import * as React from "react";
import { ExternalLink, ShoppingBasket } from "lucide-react";
import { Card, Checkbox, EmptyState, SectionHeader, Skeleton } from "@/components/ui";
import { ErrorState } from "@/components/ui/error-state";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { formatCop } from "./RecipeDetailDialog";
import type { Product } from "./types";

/** Lista de productos del recetario con sus precios, agrupada por dónde se compra. */
export function ProductList() {
  const [products, setProducts] = React.useState<Product[] | null>(null);
  const [bought, setBought] = React.useState<Set<number>>(new Set());

  const [failed, setFailed] = React.useState(false);

  const load = React.useCallback(() => {
    setFailed(false);
    setProducts(null);
    api
      .get<Product[]>("/nutrition/products")
      .then(setProducts)
      .catch(() => {
        setProducts([]);
        setFailed(true);
      });
  }, []);
  React.useEffect(load, [load]);

  const stores = React.useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const p of products ?? []) map.set(p.store, [...(map.get(p.store) ?? []), p]);
    return [...map.entries()];
  }, [products]);

  if (products === null) return <Skeleton className="h-40 w-full" />;
  if (failed) return <ErrorState title="No se pudo cargar la lista de productos" onRetry={load} />;
  if (products.length === 0)
    return (
      <EmptyState
        icon={ShoppingBasket}
        title="No hay productos con precio todavía"
        description="Puedes armar tu compra desde «Mis recetas elegidas»."
      />
    );

  const total = products.reduce((t, p) => t + p.priceCop, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-text">
          {bought.size} de {products.length} comprados
        </h2>
        <span className="font-mono text-sm text-text">Total {formatCop(total)}</span>
      </div>

      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
        {stores.map(([store, list]) => (
          <Card key={store} className="p-4">
            <SectionHeader
              title={store}
              description={`${formatCop(list.reduce((t, p) => t + p.priceCop, 0))} · ${list.length} ${list.length === 1 ? "producto" : "productos"}`}
            />
            <ul className="mt-2 divide-y divide-border">
              {list.map((p) => {
                const done = bought.has(p.id);
                const detail = [
                  p.quantity != null ? `${formatNumber(p.quantity)} ${p.unit ?? ""}`.trim() : p.unit,
                  p.note,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={p.id} className="flex items-start gap-1">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 py-2">
                      <Checkbox
                        className="mt-0.5"
                        checked={done}
                        aria-label={`Comprado: ${p.name}`}
                        onCheckedChange={(v) =>
                          setBought((prev) => {
                            const next = new Set(prev);
                            if (v) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          })
                        }
                      />
                      <span className={"min-w-0 flex-1 " + (done ? "opacity-50" : "")}>
                        <span className={"block break-words text-sm text-text " + (done ? "line-through" : "")}>
                          {p.name}
                        </span>
                        {detail ? <span className="block text-xs text-text-3">{detail}</span> : null}
                        {p.recipeCodes.length > 0 ? (
                          <span className="block truncate text-[11px] text-text-3">
                            Recetas: {p.recipeCodes.join(" ")}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-mono text-sm text-text">{formatCop(p.priceCop)}</span>
                        {p.priceType === "estimado" ? (
                          <span className="block text-[11px] text-text-3">estimado</span>
                        ) : null}
                      </span>
                    </label>
                    {p.url ? (
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Ver ${p.name} en la tienda`}
                        className="flex h-10 w-9 shrink-0 items-center justify-center rounded-md text-text-3 hover:text-text"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
