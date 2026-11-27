// Écurie F1 — le règlement sportif : composants moteur limités sur la
// saison (au-delà, pénalités de grille), points de pénalité sur le permis
// (12 points sur 12 mois = un Grand Prix de suspension).

import { ECURIES } from "./data.ts";
import type { Ligne } from "./sim.ts";
import type { Carriere } from "./state.ts";
import { identite, mesPilotesIds, noteGlobale } from "./equipe.ts";
import { aLaLicence } from "./jeunes.ts";
import { poster } from "./outils.ts";

export const UNITES_SAISON = 4;
export const PERMIS_MAX = 12;
const FENETRE = 24; // courses : environ 12 mois

export interface Unite {
  n: number; // unités utilisées cette saison
  usure: number; // courses faites avec l'unité actuelle
  casse: boolean;
}

export function unite(c: Carriere, id: string): Unite {
  c.unites ??= {};
  return (c.unites[id] ??= { n: 1, usure: 0, casse: false });
}

// Un moteur en fin de vie casse plus souvent.
export function risqueMoteur(u: Unite): number {
  return u.casse ? 3 : 1 + Math.max(0, u.usure - 6) * 0.35;
}

// Places de pénalité si on monte une unité neuve maintenant.
export function placesPenalite(u: Unite): number {
  if (u.n < UNITES_SAISON) return 0;
  return u.n === UNITES_SAISON ? 10 : 5;
}

// Qui monte un moteur neuf ce week-end : les choix du joueur, les casses, et
// les rivaux quand leur unité est en fin de vie.
export function changementsMoteur(c: Carriere, choixJoueur: Record<string, boolean>): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  const miens = mesPilotesIds(c);
  for (const e of ECURIES)
    for (const id of c.alignement[e.id] ?? []) {
      if (!id) continue;
      const u = unite(c, id);
      if (u.casse) out[id] = true;
      else if (miens.includes(id)) out[id] = !!choixJoueur[id];
      else out[id] = u.usure >= 7;
    }
  return out;
}

// Applique les pénalités de grille à l'ordre des qualifications.
export function grilleAvecPenalites(c: Carriere, ordre: string[], changes: Record<string, boolean>): { ordre: string[]; notes: string[] } {
  const pen: Record<string, number> = {};
  for (const id of ordre) if (changes[id]) pen[id] = placesPenalite(unite(c, id));
  const notes = ordre.filter((id) => pen[id] > 0).map((id) => `${identite(id).code} : ${pen[id]} places de pénalité (moteur n°${unite(c, id).n + 1} de la saison)`);
  const res = [...ordre];
  // on recule d'abord ceux qui étaient devant
  for (const id of ordre)
    if (pen[id] > 0) {
      const i = res.indexOf(id);
      res.splice(i, 1);
      res.splice(Math.min(res.length, i + pen[id]), 0, id);
    }
  return { ordre: res, notes };
}

export function apresCourseMoteurs(c: Carriere, lignes: Ligne[], changes: Record<string, boolean>, sprint: boolean): void {
  for (const l of lignes) {
    const u = unite(c, l.pilote);
    if (changes[l.pilote]) {
      u.n++;
      u.usure = 0;
      u.casse = false;
    }
    u.usure += sprint ? 1.5 : 1;
    if (l.abandon === "moteur") u.casse = true;
  }
}

export function nouvelleSaisonMoteurs(c: Carriere): void {
  c.unites = {};
}

// ——— Permis à points ———

export function pointsPermis(c: Carriere, id: string): number {
  const p = c.pilotes[id];
  return (p?.permis ?? []).filter((x) => x.course > (c.compteurCourses ?? 0) - FENETRE).reduce((s, x) => s + x.pts, 0);
}

export function permisApresCourse(c: Carriere, lignes: Ligne[]): void {
  c.compteurCourses = (c.compteurCourses ?? 0) + 1;
  for (const l of lignes) {
    if (!l.permis) continue;
    const p = c.pilotes[l.pilote];
    if (!p) continue;
    p.permis = [...(p.permis ?? []), { course: c.compteurCourses, pts: l.permis }];
    const total = pointsPermis(c, l.pilote);
    const nom = identite(l.pilote).nom;
    const notre = mesPilotesIds(c).includes(l.pilote);
    if (total >= PERMIS_MAX) {
      p.permis = [];
      c.suspensions = [...(c.suspensions ?? []), l.pilote];
      poster(c, notre ? "FIA" : "Paddock", `${nom} suspendu`, `${nom} atteint ${total} points de pénalité sur son permis en moins de 12 mois : il est suspendu pour le prochain Grand Prix.${notre ? " Il faudra le remplacer (pilote de réserve)." : ""}`, { important: notre });
    } else if (notre && total >= 8) poster(c, "Directeur sportif", `${nom} : attention au permis`, `${nom} a maintenant ${total} points sur son permis. À ${PERMIS_MAX}, c'est un Grand Prix de suspension. Il doit se calmer en piste.`, { important: true });
  }
}

export function restaurerRivaux(c: Carriere): void {
  for (const r of c.remplacementsRivaux ?? []) {
    c.alignement[r.ecurie] = c.alignement[r.ecurie].map((x) => (x === r.remplacant ? r.titulaire : x));
    const p = c.pilotes[r.remplacant];
    if (p) p.contrat = { ...p.contrat, ecurie: null };
  }
  c.remplacementsRivaux = [];
}

// Les rivaux remplacent leurs pilotes suspendus le temps d'un Grand Prix.
export function suspensionsRivaux(c: Carriere): void {
  restaurerRivaux(c);
  const miens = mesPilotesIds(c);
  for (const id of [...(c.suspensions ?? [])]) {
    if (miens.includes(id)) continue;
    const ecurie = Object.keys(c.alignement).find((e) => c.alignement[e].includes(id));
    c.suspensions = (c.suspensions ?? []).filter((x) => x !== id);
    if (!ecurie) continue;
    const r = Object.values(c.pilotes)
      .filter((p) => !p.retraite && !p.contrat.ecurie && !p.academie && aLaLicence(p))
      .sort((a, b) => noteGlobale(b) - noteGlobale(a))[0];
    if (!r) continue;
    r.contrat = { ...r.contrat, ecurie };
    c.alignement[ecurie] = c.alignement[ecurie].map((x) => (x === id ? r.id : x));
    (c.remplacementsRivaux ??= []).push({ ecurie, titulaire: id, remplacant: r.id });
  }
}
