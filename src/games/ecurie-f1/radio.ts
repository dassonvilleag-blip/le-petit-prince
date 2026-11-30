// Écurie F1 — la radio vivante, côté carrière.
// Chaque pilote a son caractère : certains râlent à la moindre occasion et
// refusent les consignes (« Multi 21 »), d'autres encaissent. Le caractère
// monte quand le moral est bas, quand on est n°2, quand l'ambiance est tendue.
// Après la course, une consigne refusée ou une radio incendiaire fait parler.

import { identite, mesPilotesIds } from "./equipe.ts";
import { initMarche } from "./marche.ts";
import { hasard, poster } from "./outils.ts";
import type { Ligne } from "./sim.ts";
import type { Carriere } from "./state.ts";

const TEMPERAMENTS: Record<string, number> = {
  verstappen: 0.7, alonso: 0.7, hamilton: 0.45, leclerc: 0.5, sainz: 0.5, norris: 0.45, perez: 0.4, ocon: 0.55, gasly: 0.45,
  russell: 0.35, stroll: 0.5, albon: 0.25, piastri: 0.2, hulkenberg: 0.3, bottas: 0.2, antonelli: 0.3, bearman: 0.35, hadjar: 0.5, lawson: 0.55,
};
function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}
export function temperament(id: string): number {
  return TEMPERAMENTS[id] ?? 0.2 + hash(id + "radio") * 0.4;
}
export function caractere(c: Carriere, id: string): number {
  const p = c.pilotes[id];
  let x = temperament(id);
  if (p.moral < 40) x += 0.2;
  if (p.contrat.statut === "n2") x += 0.15;
  if (mesPilotesIds(c).includes(id)) x += ((c.marche?.tension ?? 15) / 100) * 0.3;
  return Math.max(0, Math.min(1, x));
}
export function texteTemperament(id: string): string {
  const t = temperament(id);
  return t >= 0.6 ? "sanguin" : t >= 0.42 ? "entier" : t >= 0.28 ? "posé" : "imperturbable";
}

export function radioApresCourse(c: Carriere, lignes: Ligne[]): void {
  const miens = mesPilotesIds(c);
  for (const l of lignes) {
    if (!miens.includes(l.pilote)) continue;
    const nom = identite(l.pilote).nom;
    const equipier = miens.find((x) => x !== l.pilote);
    if (l.refus && equipier) {
      const m = initMarche(c);
      m.tension = Math.min(100, m.tension + 20);
      c.pilotes[l.pilote].moral = Math.min(100, c.pilotes[l.pilote].moral + 3);
      c.pilotes[equipier].moral = Math.max(5, c.pilotes[equipier].moral - 6);
      c.reputation = Math.max(0, c.reputation - 1);
      poster(c, "Revue de presse", `Consigne refusée : ${nom} n'a pas laissé passer ${identite(equipier).nom}`, `La radio a fait le tour du paddock : « Non, je ne le laisse pas passer. » Les journalistes attendent notre réaction, et ${identite(equipier).nom} aussi.`, {
        important: true,
        actions: [
          { label: `Sanctionner ${nom} en interne`, code: `refus:${l.pilote}:sanction` },
          { label: `Défendre ${nom} en public`, code: `refus:${l.pilote}:defendre` },
          { label: "Fermer les yeux", code: `refus:${l.pilote}:rien` },
        ],
      });
      return; // un seul feuilleton par course
    }
  }
  const rageur = lignes.find((l) => miens.includes(l.pilote) && (l.colere ?? 0) >= 2);
  if (rageur && hasard() < 0.6) {
    const nom = identite(rageur.pilote).nom;
    c.pilotes[rageur.pilote].moral = Math.max(5, c.pilotes[rageur.pilote].moral - 3);
    poster(c, "Revue de presse", `${nom} explose à la radio`, `Les messages radio de ${nom} tournent en boucle sur les réseaux. Les fans adorent ce caractère, la direction un peu moins. En interne, il faudra calmer le jeu.`);
  }
}

export function repondreRefus(c: Carriere, id: string, choix: string): string {
  const miens = mesPilotesIds(c);
  const equipier = miens.find((x) => x !== id);
  const p = c.pilotes[id];
  if (!p || !miens.includes(id)) return "Sans objet";
  const m = initMarche(c);
  if (choix === "sanction") {
    p.moral = Math.max(5, p.moral - 10);
    m.tension = Math.max(0, m.tension - 10);
    if (equipier) c.pilotes[equipier].moral = Math.min(100, c.pilotes[equipier].moral + 5);
    c.reputation = Math.min(100, c.reputation + 1);
    return "Sanction interne : l'autorité est préservée";
  }
  if (choix === "defendre") {
    p.moral = Math.min(100, p.moral + 5);
    m.tension = Math.min(100, m.tension + 10);
    if (equipier) c.pilotes[equipier].moral = Math.max(5, c.pilotes[equipier].moral - 8);
    return `${identite(id).nom} défendu publiquement`;
  }
  if (equipier) c.pilotes[equipier].moral = Math.max(5, c.pilotes[equipier].moral - 4);
  return "On ferme les yeux";
}
