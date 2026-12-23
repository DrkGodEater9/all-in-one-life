"use client";

import * as React from "react";
import { api } from "@/lib/api";
import { minutesInZone, timeInZone, todayKey } from "@/lib/tz";
import { toMinutes } from "./schedule";
import type { TodayDose, TodayResponse } from "./types";

/** Cuánto después de la hora se sigue avisando si no se marcó (no inundar al abrir la app). */
const GRACE_MIN = 120;
const CHECK_EVERY_MS = 30_000;

export async function enableReminders(): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return { ok: false, reason: "Este navegador no permite notificaciones." };
  }
  if (Notification.permission === "denied") {
    return { ok: false, reason: "Las notificaciones están bloqueadas; actívalas en los ajustes del navegador." };
  }
  const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  return perm === "granted" ? { ok: true } : { ok: false, reason: "No diste permiso para notificar." };
}

function doseText(d: TodayDose) {
  const dose = [d.dose, d.doseUnit].filter(Boolean).join(" ");
  const parts = [dose, d.bodyZone, d.instructions, ...(d.warnings ?? [])].filter(Boolean);
  return parts.join(" · ") || "Es hora de tu toma";
}

async function notify(d: TodayDose, snoozeMinutes: number) {
  const title = `${d.name} · ${d.time}`;
  const options: NotificationOptions & { actions?: Array<{ action: string; title: string }> } = {
    body: doseText(d),
    tag: `med-${d.medicationId}-${d.time}`,
    icon: "/icons/icon.svg",
    data: { medicationId: d.medicationId, date: todayKey(), time: d.time, snoozeMinutes },
    actions: [
      { action: "taken", title: "Tomada" },
      { action: "snooze", title: `Posponer ${snoozeMinutes} min` },
    ],
  };
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg) return void (await reg.showNotification(title, options));
  } catch {
    // sin service worker: notificación simple
  }
  new Notification(title, { body: options.body, tag: options.tag, icon: options.icon });
}

/**
 * Recordatorios mientras la app está abierta (o instalada y en segundo plano):
 * cada 30 s mira las tomas de hoy y avisa las que ya llegaron. Los botones
 * "Tomada" y "Posponer" de la notificación los atiende public/sw.js.
 * No hay push desde el servidor, así que con la app cerrada del todo no avisa.
 */
export function useMedicationReminders(enabled: boolean, onChanged?: () => void) {
  const notified = React.useRef(new Set<string>());
  const cb = React.useRef(onChanged);
  cb.current = onChanged;

  React.useEffect(() => {
    if (!enabled || typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    let cancelled = false;

    async function check() {
      try {
        const today = todayKey();
        const r = await api.get<TodayResponse>(`/medications/today?date=${today}`);
        if (cancelled) return;
        const now = minutesInZone();
        const nowHM = timeInZone();
        for (const d of r.doses) {
          const due =
            d.status === "pending"
              ? toMinutes(d.time) <= now && now - toMinutes(d.time) <= GRACE_MIN
              : d.status === "snoozed" && d.snoozedUntil !== null && d.snoozedUntil <= nowHM;
          if (!due) continue;
          const key = `${today}|${d.medicationId}|${d.time}|${d.snoozedUntil ?? ""}`;
          if (notified.current.has(key)) continue;
          notified.current.add(key);
          await notify(d, r.settings.snoozeMinutes);
        }
      } catch {
        // sin conexión: se reintenta en la próxima vuelta
      }
    }

    void check();
    const id = window.setInterval(() => void check(), CHECK_EVERY_MS);
    // Si el service worker marcó algo desde la notificación, refresca la vista.
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === "medication-logged") cb.current?.();
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      navigator.serviceWorker?.removeEventListener("message", onMsg);
    };
  }, [enabled]);
}
