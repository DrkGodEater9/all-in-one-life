"use client";

import * as React from "react";
import { Loader2, Plus, Search, Star, Trash2 } from "lucide-react";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  Textarea,
  toast,
} from "@/components/ui";
import { api, qs } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { sanitizeDecimal } from "./numeric";
import { MEAL_OPTIONS, Segmented } from "./parts";
import {
  type Favorite,
  type FoodResult,
  type MealType,
  type Recipe,
} from "./types";

type Row = {
  key: string;
  foodName: string;
  favoriteId: number | null;
  foodCacheId: number | null;
  kcal100g: number;
  protein100g: number;
  carbs100g: number;
  fat100g: number;
  /** Solo al editar: el ingrediente viene de una receta guardada. */
  estimated?: boolean;
  amount: string;
  /** Datos de compra que la edición conserva tal cual. */
  quantity?: number | null;
  unit?: string | null;
  costCop?: number | null;
  store?: string | null;
};

let rowSeq = 0;
const nextKey = () => `row-${(rowSeq += 1)}`;

function favoriteToFood(f: Favorite): FoodResult {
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

function rowsFromRecipe(recipe: Recipe): Row[] {
  return recipe.items.map((i) => {
    const f = 100 / i.amountG;
    return {
      key: nextKey(),
      foodName: i.foodName,
      favoriteId: null,
      foodCacheId: null,
      kcal100g: i.kcal * f,
      protein100g: i.proteinG * f,
      carbs100g: i.carbsG * f,
      fat100g: i.fatG * f,
      estimated: i.isEstimated,
      amount: String(i.amountG),
      quantity: i.quantity,
      unit: i.unit,
      costCop: i.costCop,
      store: i.store,
    };
  });
}

function amountOf(row: Row) {
  const n = Number(row.amount.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function RecipeDialog({
  open,
  onOpenChange,
  recipe,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Si viene, el diálogo edita esa receta; si no, crea una nueva. */
  recipe: Recipe | null;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState("");
  const [mealType, setMealType] = React.useState<MealType | null>(null);
  const [rows, setRows] = React.useState<Row[]>([]);
  const [groupName, setGroupName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [prepMinutes, setPrepMinutes] = React.useState("");
  const [stepsText, setStepsText] = React.useState("");
  const [storage, setStorage] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  /** Se intentó guardar: a partir de ahí se marcan los campos que faltan. */
  const [submitted, setSubmitted] = React.useState(false);
  const [detailsOpen, setDetailsOpen] = React.useState(false);

  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<FoodResult[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [favorites, setFavorites] = React.useState<Favorite[]>([]);
  const [loadingFavorites, setLoadingFavorites] = React.useState(false);
  const requestId = React.useRef(0);

  React.useEffect(() => {
    if (!open) return;
    setName(recipe?.name ?? "");
    setMealType(recipe?.mealType ?? null);
    setRows(recipe ? rowsFromRecipe(recipe) : []);
    setGroupName(recipe?.groupName ?? "");
    setDescription(recipe?.description ?? "");
    setPrepMinutes(recipe?.prepMinutes != null ? String(recipe.prepMinutes) : "");
    setStepsText(recipe?.steps.map((s) => s.text).join("\n") ?? "");
    setStorage(recipe?.storage ?? "");
    setQuery("");
    setResults([]);
    setSubmitted(false);
    setDetailsOpen(recipe !== null);
    setLoadingFavorites(true);
    api
      .get<Favorite[]>("/nutrition/favorites")
      .then(setFavorites)
      .catch(() =>
        toast({ title: "No se pudieron cargar los favoritos", variant: "destructive" })
      )
      .finally(() => setLoadingFavorites(false));
  }, [open, recipe]);

  // Debounce de 300 ms sobre la búsqueda.
  React.useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const id = ++requestId.current;
      try {
        const data = await api.get<FoodResult[]>(`/nutrition/search${qs({ q })}`);
        if (id === requestId.current) setResults(data);
      } catch {
        if (id === requestId.current) {
          setResults([]);
          toast({ title: "La búsqueda de alimentos falló", variant: "destructive" });
        }
      } finally {
        if (id === requestId.current) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, open]);

  const totals = React.useMemo(() => {
    if (recipe?.macrosDeclared) return recipe.totals;
    return rows.reduce(
      (acc, r) => {
        const f = amountOf(r) / 100;
        return {
          kcal: acc.kcal + r.kcal100g * f,
          proteinG: acc.proteinG + r.protein100g * f,
          carbsG: acc.carbsG + r.carbs100g * f,
          fatG: acc.fatG + r.fat100g * f,
        };
      },
      { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 }
    );
  }, [rows, recipe]);

  function addFood(food: FoodResult) {
    setRows((prev) => [
      ...prev,
      {
        key: nextKey(),
        foodName: food.name,
        favoriteId: food.favoriteId,
        foodCacheId: food.foodCacheId,
        kcal100g: food.kcal100g,
        protein100g: food.protein100g,
        carbs100g: food.carbs100g,
        fat100g: food.fat100g,
        amount: "100",
      },
    ]);
    setQuery("");
  }

  function setAmount(key: string, amount: string) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, amount } : r)));
  }

  async function save() {
    const cleanName = name.trim();
    setSubmitted(true);
    const invalid = !cleanName
      ? "recipe-name"
      : rows.length === 0
        ? "recipe-search"
        : (rows.find((r) => amountOf(r) <= 0)?.key ?? null);
    if (invalid) {
      document.getElementById(invalid)?.focus();
      return;
    }

    const payload = {
      name: cleanName,
      mealType,
      groupName: groupName.trim() || null,
      description: description.trim() || null,
      prepMinutes: prepMinutes ? Math.round(Number(prepMinutes)) : null,
      storage: storage.trim() || null,
      // Lo que el formulario no edita se conserva tal cual al guardar.
      servings: recipe?.servings,
      fridgeDays: recipe?.fridgeDays ?? null,
      tips: recipe?.tips,
      macros: recipe?.macrosDeclared
        ? {
            kcal: recipe.totals.kcal,
            proteinG: recipe.totals.proteinG,
            carbsG: recipe.totals.carbsG,
            fatG: recipe.totals.fatG,
          }
        : null,
      steps: stepsText
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean)
        .map((text) => ({
          text,
          minutes: recipe?.steps.find((s) => s.text === text)?.minutes ?? null,
        })),
      items: rows.map((r) => ({
        quantity: r.quantity ?? null,
        unit: r.unit ?? null,
        costCop: r.costCop ?? null,
        store: r.store ?? null,
        foodName: r.foodName,
        // Los ingredientes con respaldo en catálogo los resuelve el servidor.
        favoriteId: r.favoriteId ?? undefined,
        foodCacheId: r.favoriteId === null ? (r.foodCacheId ?? undefined) : undefined,
        kcal100g: r.favoriteId === null && r.foodCacheId === null ? r.kcal100g : undefined,
        protein100g: r.favoriteId === null && r.foodCacheId === null ? r.protein100g : undefined,
        carbs100g: r.favoriteId === null && r.foodCacheId === null ? r.carbs100g : undefined,
        fat100g: r.favoriteId === null && r.foodCacheId === null ? r.fat100g : undefined,
        estimated: r.estimated,
        amountG: amountOf(r),
      })),
    };

    setSaving(true);
    try {
      if (recipe) await api.put(`/nutrition/recipes/${recipe.id}`, payload);
      else await api.post("/nutrition/recipes", payload);
      toast({ title: recipe ? "Receta actualizada" : "Receta guardada" });
      onSaved();
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "No se pudo guardar la receta",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  const showFavorites = query.trim().length < 2;
  const nameError = submitted && !name.trim();
  const rowsError =
    submitted && rows.length === 0
      ? "Añade al menos un ingrediente."
      : submitted && rows.some((r) => amountOf(r) <= 0)
        ? "Escribe los gramos (más de 0) de cada ingrediente."
        : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-sm:h-[calc(100dvh-2rem)]">
        <DialogHeader>
          <DialogTitle>{recipe ? "Editar receta" : "Nueva receta"}</DialogTitle>
          <DialogDescription>
            Ponle nombre y añade los ingredientes; las calorías se calculan solas.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="recipe-name">Nombre</Label>
            <Input
              id="recipe-name"
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              placeholder="Bowl de pollo con arroz"
              autoComplete="off"
              aria-invalid={nameError || undefined}
            />
            {nameError ? (
              <p role="alert" className="text-xs text-danger">
                Ponle un nombre a la receta.
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <p className="text-sm text-text">Ingredientes</p>
            {rows.length > 0 ? (
              <ul className="rounded-md border border-border">
                {rows.map((r) => {
                  const f = amountOf(r) / 100;
                  return (
                    <li
                      key={r.key}
                      className="flex items-center gap-2 border-t border-border px-2.5 py-2 first:border-t-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 break-words text-sm text-text">{r.foodName}</p>
                        <p className="font-mono text-xs text-text-3">
                          {formatNumber(Math.round(r.kcal100g * f))} kcal
                        </p>
                      </div>
                      <Input
                        id={r.key}
                        aria-label={`Gramos de ${r.foodName}`}
                        aria-invalid={(submitted && f <= 0) || undefined}
                        inputMode="decimal"
                        autoComplete="off"
                        className={"w-20 text-right font-mono " + (submitted && f <= 0 ? "border-danger" : "")}
                        value={r.amount}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setAmount(r.key, sanitizeDecimal(e.target.value, 1, 5))}
                      />
                      <span className="text-xs text-text-3">g</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Quitar ${r.foodName}`}
                        onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {rowsError ? (
              <p role="alert" className="text-xs text-danger">
                {rowsError}
              </p>
            ) : null}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
              <Input
                id="recipe-search"
                aria-label="Añadir ingrediente"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Añadir ingrediente: pollo, arroz…"
                className="pl-9"
                autoComplete="off"
              />
            </div>

            <div className="max-h-44 overflow-y-auto">
              {searching || (showFavorites && loadingFavorites) ? (
                <div className="space-y-2 py-1">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                (showFavorites ? favorites.map(favoriteToFood) : results).map((food) => (
                  <button
                    key={food.key}
                    type="button"
                    onClick={() => addFood(food)}
                    className="flex w-full items-center justify-between gap-3 rounded-sm border-b border-border px-2 py-2 text-left last:border-0 hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-text">{food.name}</span>
                      <span className="block font-mono text-xs text-text-3">
                        {formatNumber(food.kcal100g)} kcal/100 g
                      </span>
                    </span>
                    {food.source === "favorite" ? (
                      <Star className="h-3.5 w-3.5 shrink-0 fill-current text-accent" aria-label="Favorito" />
                    ) : (
                      <Plus className="h-4 w-4 shrink-0 text-text-3" aria-hidden />
                    )}
                  </button>
                ))
              )}
              {showFavorites && !loadingFavorites && favorites.length === 0 ? (
                <p className="py-1 text-xs text-text-3">Escribe al menos 2 letras para buscar un alimento.</p>
              ) : null}
              {!showFavorites && !searching && results.length === 0 ? (
                <p role="status" className="py-1 text-xs text-text-3">
                  Sin resultados para «{query.trim()}». Prueba con un nombre más corto.
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm text-text">
              ¿Para qué comida? <span className="text-text-3">(opcional)</span>
            </p>
            <Segmented
              label="Comida habitual"
              options={MEAL_OPTIONS}
              value={mealType}
              onChange={(t) => setMealType(mealType === t ? null : t)}
            />
          </div>

          <details
            open={detailsOpen}
            onToggle={(e) => setDetailsOpen(e.currentTarget.open)}
            className="rounded-md border border-border"
          >
            <summary className="cursor-pointer select-none px-3 py-2.5 text-sm text-text">
              Preparación y detalles <span className="text-text-3">(opcional)</span>
            </summary>
            <div className="space-y-4 border-t border-border p-3">
              <div className="space-y-1.5">
                <Label htmlFor="recipe-steps">Pasos (uno por línea)</Label>
                <Textarea
                  id="recipe-steps"
                  rows={4}
                  value={stepsText}
                  onChange={(e) => setStepsText(e.target.value)}
                  placeholder={"Pica el tomate y la cebolla.\nSofríe con el aceite."}
                />
              </div>

              <div className="grid grid-cols-[1fr_6rem] gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="recipe-group">Grupo</Label>
                  <Input
                    id="recipe-group"
                    value={groupName}
                    maxLength={80}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Desayunos con avena"
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="recipe-prep">Minutos</Label>
                  <Input
                    id="recipe-prep"
                    inputMode="numeric"
                    className="font-mono"
                    value={prepMinutes}
                    onChange={(e) => setPrepMinutes(e.target.value.replace(/\D/g, "").slice(0, 3))}
                    autoComplete="off"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="recipe-desc">Descripción</Label>
                <Input
                  id="recipe-desc"
                  value={description}
                  maxLength={500}
                  onChange={(e) => setDescription(e.target.value)}
                  autoComplete="off"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="recipe-storage">Cómo guardarla</Label>
                <Input
                  id="recipe-storage"
                  value={storage}
                  maxLength={300}
                  onChange={(e) => setStorage(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </div>
          </details>
        </DialogBody>

        <DialogFooter className="sm:items-center">
          {/* El total queda a la vista mientras se ajustan los gramos. */}
          {rows.length > 0 ? (
            <div className="order-last text-center sm:order-none sm:mr-auto sm:text-left">
              <p className="font-mono text-sm text-text">
                {formatNumber(Math.round(totals.kcal))} kcal
                <span className="text-xs text-text-3">
                  {" "}
                  · P {formatNumber(Math.round(totals.proteinG))} · C {formatNumber(Math.round(totals.carbsG))} · G{" "}
                  {formatNumber(Math.round(totals.fatG))}
                </span>
              </p>
              {recipe?.macrosDeclared ? (
                <p className="text-[11px] text-text-3">Valores fijos: no cambian con los gramos.</p>
              ) : null}
            </div>
          ) : null}
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : null}
            {recipe ? "Guardar cambios" : "Guardar receta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
