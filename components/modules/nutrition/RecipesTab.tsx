"use client";

import * as React from "react";
import { BookOpen, Check, Clock, Loader2, Minus, Plus, Search, ShoppingBasket } from "lucide-react";
import {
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
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/utils";
import { RecipeDialog } from "./RecipeDialog";
import { MacroLine, RecipeDetailDialog, formatCop } from "./RecipeDetailDialog";
import { sanitizeDecimal } from "./numeric";
import { guessMealType, MacroSummary, MEAL_OPTIONS, Segmented } from "./parts";
import { MEAL_LABELS, MEAL_TYPES, type MealType, type Recipe } from "./types";
import { confirmAction } from "@/components/ui/confirm";

function LogRecipeDialog({
  recipe,
  date,
  onClose,
  onLogged,
}: {
  recipe: Recipe;
  date: string;
  onClose: () => void;
  onLogged: () => void;
}) {
  const [mealType, setMealType] = React.useState<MealType>(
    recipe.mealType ?? guessMealType()
  );
  const [servings, setServings] = React.useState("1");
  const [saving, setSaving] = React.useState(false);

  const k = Number(servings.replace(",", "."));
  const valid = Number.isFinite(k) && k > 0 && k <= 20;
  const f = valid ? k : 0;
  const totals = {
    kcal: recipe.totals.kcal * f,
    proteinG: recipe.totals.proteinG * f,
    carbsG: recipe.totals.carbsG * f,
    fatG: recipe.totals.fatG * f,
  };
  const kcal = Math.round(totals.kcal);
  const step = (delta: number) =>
    setServings(String(Math.min(20, Math.max(0.5, Math.round(((valid ? k : 1) + delta) * 100) / 100))));

  async function submit() {
    if (!valid) return;
    setSaving(true);
    try {
      await api.post(`/nutrition/recipes/${recipe.id}/log`, {
        date,
        mealType,
        servings: k,
      });
      toast({
        title: "Comida registrada",
        description: `${recipe.name} · ${formatNumber(kcal)} kcal`,
      });
      onLogged();
      onClose();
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

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="break-words">Registrar «{recipe.name}»</DialogTitle>
          <DialogDescription>Se añade a lo que comiste hoy.</DialogDescription>
        </DialogHeader>
        <form
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <DialogBody className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-sm text-text">Comida</p>
              <Segmented label="Comida" options={MEAL_OPTIONS} value={mealType} onChange={setMealType} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="servings">Porciones</Label>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="icon" aria-label="Media porción menos" onClick={() => step(-0.5)}>
                  <Minus />
                </Button>
                <Input
                  id="servings"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-invalid={valid ? undefined : true}
                  className="w-24 text-center font-mono"
                  value={servings}
                  onChange={(e) => setServings(sanitizeDecimal(e.target.value, 2, 2))}
                />
                <Button type="button" variant="secondary" size="icon" aria-label="Media porción más" onClick={() => step(0.5)}>
                  <Plus />
                </Button>
              </div>
              {valid ? (
                <p className="text-xs text-text-3">1 = receta completa · 0.5 = la mitad</p>
              ) : (
                <p role="alert" className="text-xs text-danger">
                  Escribe un número mayor que 0 y hasta 20.
                </p>
              )}
            </div>

            <MacroSummary totals={totals} />
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving || !valid}>
              {saving ? <Loader2 className="animate-spin" /> : <Check />}
              Registrar en {MEAL_LABELS[mealType]}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Minúsculas y sin tildes: "platano" encuentra "Plátano". */
const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const NO_GROUP = "Sin grupo";

export function RecipesTab({
  date,
  recipes,
  onReload,
  onLogged,
  plan,
  onTogglePlan,
}: {
  date: string;
  /** null mientras carga. */
  recipes: Recipe[] | null;
  onReload: () => void;
  /** Refresca el día en la pestaña "Hoy" tras registrar una receta. */
  onLogged: () => void;
  /** Ids de recetas añadidas a la lista de compras. */
  plan: number[];
  onTogglePlan: (id: number) => void;
}) {
  const [editing, setEditing] = React.useState<Recipe | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [logging, setLogging] = React.useState<Recipe | null>(null);
  const [openId, setOpenId] = React.useState<number | null>(null);
  const [filter, setFilter] = React.useState<MealType | "all">("all");
  const [query, setQuery] = React.useState("");

  const opened = recipes?.find((r) => r.id === openId) ?? null;

  // Comida -> grupos, en el orden del recetario (las recetas se importan en orden, así que el id lo conserva).
  const sections = React.useMemo(() => {
    const q = fold(query.trim());
    const byMeal = new Map<string, Map<string, Recipe[]>>();
    const sorted = [...(recipes ?? [])].sort((x, y) => x.id - y.id);
    for (const r of sorted) {
      if (filter !== "all" && r.mealType !== filter) continue;
      if (q && !fold(r.name).includes(q) && !r.items.some((i) => fold(i.foodName).includes(q))) continue;
      const meal = r.mealType ?? "none";
      const groups = byMeal.get(meal) ?? new Map<string, Recipe[]>();
      const key = r.groupName ?? NO_GROUP;
      groups.set(key, [...(groups.get(key) ?? []), r]);
      byMeal.set(meal, groups);
    }
    const order = [...MEAL_TYPES, "none"] as string[];
    return [...byMeal.entries()]
      .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
      .map(([meal, groups]) => ({
        meal,
        // Los grupos del recetario primero (en su orden); las recetas sueltas al final.
        groups: [...groups.entries()].sort(
          ([a], [b]) => Number(a === NO_GROUP) - Number(b === NO_GROUP)
        ),
      }));
  }, [recipes, filter, query]);

  const found = sections.reduce((n, s) => n + s.groups.reduce((m, [, list]) => m + list.length, 0), 0);
  const filtering = filter !== "all" || query.trim() !== "";
  function clearFilters() {
    setFilter("all");
    setQuery("");
  }

  async function remove(recipe: Recipe) {
    if (!(await confirmAction({ title: `¿Eliminar la receta «${recipe.name}»?`, description: "Lo ya registrado no cambia.", confirmLabel: "Eliminar receta" }))) return;
    try {
      await api.delete(`/nutrition/recipes/${recipe.id}`);
      toast({ title: "Receta eliminada" });
      setOpenId(null);
      onReload();
    } catch (error) {
      toast({
        title: "No se pudo eliminar",
        description: error instanceof Error ? error.message : undefined,
        variant: "destructive",
      });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
          <Input
            type="search"
            aria-label="Buscar receta o ingrediente"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Receta o ingrediente"
            className="pl-9"
            autoComplete="off"
          />
        </div>
        <Button onClick={() => setCreating(true)}>
          <Plus />
          <span className="sm:hidden">Nueva</span>
          <span className="hidden sm:inline">Nueva receta</span>
        </Button>
      </div>

      <div role="group" aria-label="Filtrar por comida" className="flex gap-1.5 overflow-x-auto pb-1">
        {(["all", ...MEAL_TYPES] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={filter === t}
            onClick={() => setFilter(t)}
            className={
              "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors [@media(pointer:coarse)]:min-h-9 " +
              (filter === t
                ? "border-accent bg-surface-2 text-text"
                : "border-border text-text-2 hover:text-text")
            }
          >
            {t === "all" ? "Todas" : MEAL_LABELS[t]}
          </button>
        ))}
      </div>

      {recipes !== null && filtering && found > 0 ? (
        <p role="status" className="text-xs text-text-3">
          {found} {found === 1 ? "receta" : "recetas"}
        </p>
      ) : null}

      {recipes === null ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : sections.length === 0 ? (
        recipes.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="Aún no tienes recetas"
            description="Guarda lo que cocinas y regístralo después en un par de toques."
            action={
              <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
                <Plus />
                Crear mi primera receta
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Search}
            title={query.trim() ? `Ninguna receta coincide con «${query.trim()}»` : "No hay recetas para esta comida"}
            action={
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Ver todas las recetas
              </Button>
            }
          />
        )
      ) : (
        sections.map(({ meal, groups }) => (
          <div key={meal} className="space-y-4">
            <h2 className="border-b border-border pb-1 text-base font-semibold text-text">
              {meal === "none" ? "Otras recetas" : MEAL_LABELS[meal as MealType]}
            </h2>
            {groups.map(([group, list], gi) => (
              <section key={group} className="space-y-2">
                {group === NO_GROUP && groups.length === 1 ? null : (
                  <h3 className="flex items-baseline gap-2 text-sm font-medium text-text-2">
                    {group === NO_GROUP ? null : (
                      <span className="shrink-0 whitespace-nowrap font-mono text-xs text-text-3">Grupo {gi + 1}</span>
                    )}
                    {group}
                    <span className="font-mono text-xs font-normal text-text-3">{list.length}</span>
                  </h3>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
                  {list.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() => setOpenId(recipe.id)}
                      className="flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-3 text-left transition-colors hover:bg-surface-2"
                    >
                      <span className="line-clamp-2 break-words text-sm font-medium text-text">{recipe.name}</span>
                      <MacroLine recipe={recipe} />
                      <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-3">
                        {recipe.prepMinutes != null ? (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" aria-hidden />
                            {recipe.prepMinutes} min
                          </span>
                        ) : null}
                        {recipe.costCop != null ? <span>{formatCop(recipe.costCop)}</span> : null}
                        {plan.includes(recipe.id) ? (
                          <span className="ml-auto flex items-center gap-1 text-accent">
                            <ShoppingBasket className="h-3 w-3" aria-hidden />
                            En compras
                          </span>
                        ) : null}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ))
      )}

      {opened ? (
        <RecipeDetailDialog
          recipe={opened}
          inPlan={plan.includes(opened.id)}
          onClose={() => setOpenId(null)}
          onLog={() => {
            setLogging(opened);
            setOpenId(null);
          }}
          onEdit={() => {
            setEditing(opened);
            setOpenId(null);
          }}
          onDelete={() => void remove(opened)}
          onTogglePlan={() => onTogglePlan(opened.id)}
        />
      ) : null}

      <RecipeDialog
        open={creating || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(false);
            setEditing(null);
          }
        }}
        recipe={editing}
        onSaved={onReload}
      />

      {logging ? (
        <LogRecipeDialog
          recipe={logging}
          date={date}
          onClose={() => setLogging(null)}
          onLogged={onLogged}
        />
      ) : null}
    </div>
  );
}
