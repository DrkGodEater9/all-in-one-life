"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui";
import { dayHeading, signedMoney, dateKeyOf } from "./finance-utils";
import type { Transaction } from "./types";

export interface TransactionListProps {
  transactions: Transaction[];
  deletingId: number | null;
  onDelete: (transaction: Transaction) => void;
}

/** Movimientos agrupados por día: la fecha se dice una vez, no en cada fila. */
export function TransactionList({ transactions, deletingId, onDelete }: TransactionListProps) {
  // La API ya los entrega del más reciente al más antiguo.
  const days: Array<{ key: string; items: Transaction[] }> = [];
  for (const transaction of transactions) {
    const key = dateKeyOf(transaction.date);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(transaction);
    else days.push({ key, items: [transaction] });
  }

  return (
    <div className="space-y-4">
      {days.map((day) => (
        <section key={day.key}>
          <h3 className="border-b border-border pb-1 text-xs font-medium text-text-3">
            {dayHeading(day.key)}
          </h3>
          <ul className="divide-y divide-border">
            {day.items.map((transaction) => (
              <li key={transaction.id} className="group flex items-center gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text first-letter:uppercase">
                    {transaction.category}
                  </p>
                  {transaction.notes ? (
                    <p className="line-clamp-2 break-words text-xs text-text-2">
                      {transaction.notes}
                    </p>
                  ) : null}
                </div>
                <span
                  className={cn(
                    "shrink-0 font-mono text-sm tabular-nums",
                    transaction.type === "income" ? "text-success" : "text-text"
                  )}
                >
                  {signedMoney(transaction.type, transaction.amount)}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="hover-reveal shrink-0"
                  aria-label={`Eliminar ${transaction.type === "income" ? "ingreso" : "gasto"} de ${transaction.category}, ${signedMoney(transaction.type, transaction.amount)}`}
                  disabled={deletingId === transaction.id}
                  onClick={() => onDelete(transaction)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
