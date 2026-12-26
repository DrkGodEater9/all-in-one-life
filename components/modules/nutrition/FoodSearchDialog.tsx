"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Loader2, Search, Star, Trash2 } from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Label,
  Skeleton,
  toast,
} from "@/components/ui";
import { api, qs } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { confirmAction } from "@/components/ui/confirm";
import { ErrorState } from "@/components/ui/error-state";
import { MacroSummary, MEAL_OPTIONS, Segmented } from "./parts";
import {
  MEAL_LABELS,
  STATE_LABELS,
  type Favorite,
  type FoodResult,
  type FoodState,
  type MealType,
} from "./types";
import { sanitizeDecimal } from "./numeric";

const STATES: FoodState[] = ["raw", "cooked", "unknown"];

const amountSchema = z.object({
  amountG: z
    .number({ invalid_type_error: "Escribe los gramos" })
    .finite("Escribe los gramos")
    .positive("Debe ser mayor que 0")
    .max(10000, "Máximo 10000 g"),
  state: z.enum(["raw", "cooked", "unknown"]),
});
type AmountValues = z.infer<typeof amountSchema>;

function favoriteToResult(f: Favorite): FoodResult {
  return {
    key: `fav-${f.id}`,
    source: "favorite",
    foodCacheId: null,
    favoriteId: f.id,
    offId: null,
    name: f.name,
    kcal100g: f.kcal100g,
    protein100g: f.protein100g,
    carbs100g: f.carbs100g,
    fat100g: f.fat100g,
  };
}

function FoodRow({
  food,
  onSelect,
  onDelete,
}: {
  food: FoodResult;
  onSelect: () => void;
  onDelete?: () => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b border-border last:border-0">
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-sm px-2 py-2.5 text-left hover:bg-surface-2"
      >
        <span className="min-w-0">
          <span className="line-clamp-2 block break-words text-sm text-text">{food.name}</span>
          <span className="mt-0.5 block font-mono text-xs text-text-3">
            {/* Espacios duros: cada letra se queda junto a su cifra al partir la línea. */}
            {`${formatNumber(food.kcal100g)} kcal/100\u00a0g · P\u00a0${formatNumber(food.protein100g)} · C\u00a0${formatNumber(food.carbs100g)} · G\u00a0${formatNumber(food.fat100g)}`}
          </span>
        </span>
        {food.source === "favorite" && !onDelete ? (
          <Badge variant="default" className="shrink-0">
            <Star className="fill-current" />
            Favorito
          </Badge>
        ) : null}
      </button>
      {onDelete ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Quitar ${food.name} de favoritos`}
          onClick={onDelete}
        >
          <Trash2 />
        </Button>
      ) : null}
    </div>
  );
}

export function FoodSearchDialog({
  open,
  onOpenChange,
  mealType,
  date,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mealType: MealType;
  date: string;
  onAdded: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<FoodResult[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [searched, setSearched] = React.useState(false);

  const [favorites, setFavorites] = React.useState<Favorite[]>([]);
  const [loadingFavorites, setLoadingFavorites] = React.useState(false);

  const [selected, setSelected] = React.useState<FoodResult | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [savingFavorite, setSavingFavorite] = React.useState(false);
  const [savedKey, setSavedKey] = React.useState<string | null>(null);
  const [meal, setMeal] = React.useState<MealType>(mealType);
  const [searchFailed, setSearchFailed] = React.useState(false);
  const [retry, setRetry] = React.useState(0);
  const [favoritesFailed, setFavoritesFailed] = React.useState(false);

  const requestId = React.useRef(0);

  const form = useForm<AmountValues>({
    resolver: zodResolver(amountSchema),
    defaultValues: { amountG: 100, state: "unknown" },
  });
  const amountG = form.watch("amountG");
  const state = form.watch("state");

  const loadFavorites = React.useCallback(async () => {
    setLoadingFavorites(true);
    setFavoritesFailed(false);
    try {
      setFavorites(await api.get<Favorite[]>("/nutrition/favorites"));
    } catch {
      setFavoritesFailed(true);
    } finally {
      setLoadingFavorites(false);
    }
  }, []);

  // Reinicia el estado cada vez que se abre el modal.
  React.useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    setSearched(false);
    setSelected(null);
    setSavedKey(null);
    setMeal(mealType);
    form.reset({ amountG: 100, state: "unknown" });
    void loadFavorites();
  }, [open, mealType, form, loadFavorites]);

  // Debounce de 300 ms sobre el input de búsqueda.
  React.useEffect(() => {
    if (!open) return;
    const q = query.trim();
    setSearchFailed(false);
    if (q.length < 2) {
      requestId.current += 1;
      setResults([]);
      setSearched(false);
      setSearching(false);
      return;
    }

    setSearching(true);
    const timer = setTimeout(async () => {
      const id = ++requestId.current;
      try {
        const data = await api.get<FoodResult[]>(
          `/nutrition/search${qs({ q })}`
        );
        if (id !== requestId.current) return;
        setResults(data);
      } catch {
        if (id !== requestId.current) return;
        setResults([]);
        setSearchFailed(true);
      } finally {
        if (id === requestId.current) {
          setSearching(false);
          setSearched(true);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, open, retry]);

  const preview = React.useMemo(() => {
    if (!selected || !Number.isFinite(amountG)) return null;
    const factor = amountG / 100;
    return {
      kcal: Math.round(selected.kcal100g * factor),
      proteinG: Math.round(selected.protein100g * factor),
      carbsG: Math.round(selected.carbs100g * factor),
      fatG: Math.round(selected.fat100g * factor),
    };
  }, [selected, amountG]);

  async function onSubmit(values: AmountValues) {
    if (!selected) return;
    setSaving(true);
    try {
      const mealLog = await api.post<{ id: number }>("/nutrition/log/meal", {
        date,
        mealType: meal,
      });
      await api.post(`/nutrition/log/meal/${mealLog.id}/item`, {
        favoriteId: selected.favoriteId ?? undefined,
        foodCacheId: selected.foodCacheId ?? undefined,
        foodName: selected.name,
        kcal100g:
          selected.favoriteId === null && selected.foodCacheId === null
            ? selected.kcal100g
            : undefined,
        amountG: values.amountG,
        state: values.state,
      });
      toast({
        title: "Alimento registrado",
        description: `${selected.name} · ${formatNumber(values.amountG)} g`,
      });
      onAdded();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "No se pudo registrar",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveAsFavorite() {
    if (!selected || selected.favoriteId !== null) return;
    setSavingFavorite(true);
    try {
      await api.post("/nutrition/favorites", {
        name: selected.name,
        kcal100g: selected.kcal100g,
        protein100g: selected.protein100g,
        carbs100g: selected.carbs100g,
        fat100g: selected.fat100g,
        defaultUnit: "g",
      });
      toast({ title: "Guardado en favoritos" });
      setSavedKey(selected.key);
      await loadFavorites();
    } catch (error) {
      toast({
        title: "No se pudo guardar el favorito",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSavingFavorite(false);
    }
  }

  async function deleteFavorite(id: number, name: string) {
    const ok = await confirmAction({
      title: `¿Quitar «${name}» de favoritos?`,
      description: "Lo ya registrado no cambia.",
      confirmLabel: "Quitar favorito",
    });
    if (!ok) return;
    try {
      await api.delete(`/nutrition/favorites/${id}`);
      setFavorites((prev) => prev.filter((f) => f.id !== id));
      toast({ title: "Favorito eliminado" });
    } catch (error) {
      toast({
        title: "No se pudo eliminar",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    }
  }

  const trimmed = query.trim();
  const showFavorites = trimmed.length < 2;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-sm:h-[calc(100dvh-2rem)] sm:h-[36rem]">
        <DialogHeader>
          <DialogTitle>{selected ? "¿Cuánto comiste?" : "Añadir alimento"}</DialogTitle>
          <DialogDescription>
            {selected ? "Indica los gramos y la comida." : `Busca un alimento para ${MEAL_LABELS[meal]}.`}
          </DialogDescription>
        </DialogHeader>

        {selected ? (
          <form onSubmit={form.handleSubmit(onSubmit)} className="contents">
            <DialogBody className="space-y-4">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="inline-flex min-h-8 items-center gap-1.5 text-xs text-text-2 hover:text-text"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver a la búsqueda
              </button>

              <div>
                <p className="break-words text-sm font-medium text-text">{selected.name}</p>
                <p className="mt-0.5 font-mono text-xs text-text-3">
                  {formatNumber(selected.kcal100g)} kcal/100 g
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amountG">Cantidad (g)</Label>
                <Input
                  id="amountG"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  aria-invalid={form.formState.errors.amountG ? true : undefined}
                  className="max-w-[10rem] font-mono"
                  {...form.register("amountG", {
                    setValueAs: (v) =>
                      typeof v === "string" ? (v.trim() === "" ? NaN : Number(v.replace(",", "."))) : v,
                    onChange: (e) => {
                      e.target.value = sanitizeDecimal(e.target.value, 1, 5);
                    },
                  })}
                />
                {form.formState.errors.amountG ? (
                  <p role="alert" className="text-xs text-danger">
                    {form.formState.errors.amountG.message}
                  </p>
                ) : null}
              </div>

              {preview ? <MacroSummary totals={preview} /> : null}

              <div className="space-y-1.5">
                <p className="text-sm text-text">Comida</p>
                <Segmented label="Comida" options={MEAL_OPTIONS} value={meal} onChange={setMeal} />
              </div>

              <div className="space-y-1.5">
                <p className="text-sm text-text">
                  Pesado en <span className="text-text-3">(opcional)</span>
                </p>
                <Segmented
                  label="Pesado en crudo o cocido"
                  options={STATES.map((s) => ({ value: s, label: STATE_LABELS[s] }))}
                  value={state}
                  onChange={(s) => form.setValue("state", s, { shouldDirty: true })}
                />
              </div>
            </DialogBody>

            <DialogFooter>
              {selected.favoriteId === null ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={saveAsFavorite}
                  disabled={savingFavorite || savedKey === selected.key}
                >
                  {savingFavorite ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Star className={savedKey === selected.key ? "fill-current" : undefined} />
                  )}
                  {savedKey === selected.key ? "En favoritos" : "Guardar en favoritos"}
                </Button>
              ) : null}
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : null}
                Añadir a {MEAL_LABELS[meal]}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <DialogBody className="pt-0">
            <div className="sticky top-0 z-10 bg-surface pb-2 pt-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
                <Input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Pollo, avena, yogur…"
                  className="pl-9"
                  aria-label="Buscar alimento"
                />
              </div>
            </div>

            {showFavorites ? (
              loadingFavorites ? (
                <div className="space-y-2 py-2">
                  <Skeleton className="h-11 w-full" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ) : favoritesFailed ? (
                <ErrorState title="No se pudieron cargar tus favoritos" onRetry={() => void loadFavorites()} />
              ) : favorites.length > 0 ? (
                <>
                  <h3 className="py-1 text-xs font-medium text-text-2">Tus favoritos</h3>
                  {favorites.map((f) => (
                    <FoodRow
                      key={f.id}
                      food={favoriteToResult(f)}
                      onSelect={() => setSelected(favoriteToResult(f))}
                      onDelete={() => void deleteFavorite(f.id, f.name)}
                    />
                  ))}
                </>
              ) : (
                <EmptyState
                  icon={Search}
                  title="Escribe al menos 2 letras"
                  description="Los alimentos que guardes en favoritos aparecerán aquí."
                />
              )
            ) : searching ? (
              <div className="space-y-2 py-2">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            ) : searchFailed ? (
              <ErrorState title="La búsqueda de alimentos falló" onRetry={() => setRetry((n) => n + 1)} />
            ) : results.length > 0 ? (
              <>
                <p role="status" className="py-1 text-xs text-text-3">
                  {results.length} {results.length === 1 ? "resultado" : "resultados"}
                </p>
                {results.map((food) => (
                  <FoodRow key={food.key} food={food} onSelect={() => setSelected(food)} />
                ))}
              </>
            ) : searched ? (
              <EmptyState
                icon={Search}
                title={`Sin resultados para «${trimmed}»`}
                description="Prueba con un nombre más corto o genérico, o borra la búsqueda para ver tus favoritos."
              />
            ) : null}
          </DialogBody>
        )}
      </DialogContent>
    </Dialog>
  );
}
