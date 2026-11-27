// Écurie F1 — petits outils partagés par les modules de la carrière
// (hasard remplaçable pour les tests, dates, messages, écritures comptables).

import type { Carriere, Message } from "./state.ts";

let alea: () => number = Math.random;
export function setAlea(f: () => number): void {
  alea = f;
}
export function hasard(): number {
  return alea();
}
export function entre(a: number, b: number): number {
  return a + (b - a) * alea();
}
export function choisir<T>(liste: T[]): T {
  return liste[Math.floor(alea() * liste.length)];
}

// ——— Dates (ISO AAAA-MM-JJ, calculées en UTC) ———

export function ajouterJours(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function joursEntre(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}
export function dateLongue(iso: string): string {
  return new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
}
export function dateCourte(iso: string): string {
  return new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

// ——— Messages ———

export function poster(
  c: Carriere,
  de: string,
  sujet: string,
  corps: string,
  opts: { important?: boolean; actions?: Message["actions"] } = {},
): Message {
  const m: Message = {
    id: c.prochainId++,
    date: c.date,
    de,
    sujet,
    corps,
    lu: false,
    important: !!opts.important,
    actions: opts.actions,
  };
  c.messages.unshift(m);
  if (c.messages.length > 200) c.messages.length = 200;
  return m;
}

// ——— Argent ———

export function ecrire(c: Carriere, libelle: string, montant: number, categorie: string, plafond: boolean): void {
  c.tresorerie += montant;
  if (plafond && montant < 0) c.depensesPlafond += -montant;
  c.journal.push({ date: c.date, libelle, montant, categorie, plafond });
  if (c.journal.length > 400) c.journal.splice(0, c.journal.length - 400);
}

export function m$(x: number, signe = false): string {
  const s = Math.abs(x) >= 100 ? x.toFixed(0) : x.toFixed(1);
  return `${signe && x > 0 ? "+" : ""}${s.replace(".", ",")} M$`;
}

export const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// Première lettre en minuscule (garde les noms propres : « Président de Ferrari » → « président de Ferrari »).
export function minuscule(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
