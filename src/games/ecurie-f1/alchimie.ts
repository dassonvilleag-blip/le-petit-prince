// Écurie F1 — l'alchimie entre un pilote et son ingénieur de course.
// Un duo qui dure se comprend à demi-mot (Verstappen et Lambiase) : les
// réglages tombent plus juste, la voiture va plus vite. Un duo tout neuf doit
// d'abord se rôder. Et séparer un duo installé, le pilote le vit mal.

import { identite, mesPilotesIds } from "./equipe.ts";
import { poster } from "./outils.ts";
import type { Carriere } from "./state.ts";

export interface Alchimie {
  duos: Record<string, number>; // "pilote|id ingénieur" → courses ensemble
  dernier: Record<string, string>; // pilote → dernier duo connu
}

const RODAGE = 3; // courses pour se rôder
const PLEINE = 48; // courses pour une complicité totale (deux saisons)
export const GAIN_MAX = 0.06; // s/tour au sommet de la complicité

function ingenieurDe(c: Carriere, pilote: string): { id: number; nom: string } | null {
  const siege = mesPilotesIds(c).indexOf(pilote);
  if (siege < 0) return null;
  const s = c.staff[siege === 0 ? "inge1" : "inge2"];
  return s ? { id: s.id, nom: s.nom } : null;
}
const cle = (pilote: string, inge: number): string => `${pilote}|${inge}`;

export function initAlchimie(c: Carriere): void {
  if (c.alchimie) return;
  c.alchimie = { duos: {}, dernier: {} };
  // les duos de départ travaillent déjà ensemble depuis une saison
  for (const id of mesPilotesIds(c)) {
    const i = ingenieurDe(c, id);
    if (!i) continue;
    c.alchimie.duos[cle(id, i.id)] = 24;
    c.alchimie.dernier[id] = cle(id, i.id);
  }
}

export function coursesEnsemble(c: Carriere, pilote: string): number {
  const i = ingenieurDe(c, pilote);
  return i ? c.alchimie?.duos[cle(pilote, i.id)] ?? 0 : 0;
}

// Effet en secondes au tour (négatif = plus rapide), ajouté au bonus de course.
export function effetAlchimie(c: Carriere, pilote: string): number {
  if (!ingenieurDe(c, pilote)) return 0;
  const n = coursesEnsemble(c, pilote);
  if (n < RODAGE) return (0.03 * (RODAGE - n)) / RODAGE;
  return -GAIN_MAX * Math.min(1, (n - RODAGE) / (PLEINE - RODAGE));
}

export function texteAlchimie(c: Carriere, pilote: string): string {
  const i = ingenieurDe(c, pilote);
  if (!i) return "pas d'ingénieur de course attitré";
  const n = coursesEnsemble(c, pilote);
  const niveau = n < RODAGE ? "en rodage" : n < 15 ? "naissante" : n < 35 ? "solide" : "fusionnelle";
  return `complicité ${niveau} avec ${i.nom} (${n} course${n > 1 ? "s" : ""} ensemble)`;
}

// Après chaque course : les duos accumulent de l'expérience ; une séparation se paie.
export function alchimieApresCourse(c: Carriere, partants: string[]): void {
  initAlchimie(c);
  const a = c.alchimie!;
  for (const id of mesPilotesIds(c)) {
    const i = ingenieurDe(c, id);
    if (!i) continue;
    const k = cle(id, i.id);
    const avant = a.dernier[id];
    if (avant && avant !== k && (a.duos[avant] ?? 0) >= 24) {
      const p = c.pilotes[id];
      p.moral = Math.max(5, p.moral - 8);
      poster(c, "Directeur sportif", `${identite(id).nom} regrette son ancien ingénieur`, `${identite(id).nom} travaillait depuis ${a.duos[avant]} courses avec le même ingénieur de course. Il va falloir reconstruire une complicité avec ${i.nom} : quelques courses de rodage, et un pilote un peu boudeur en attendant.`);
    }
    a.dernier[id] = k;
    if (partants.includes(id)) a.duos[k] = (a.duos[k] ?? 0) + 1;
  }
}
