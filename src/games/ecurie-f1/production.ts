// Écurie F1 — l'usine réaliste : heures de simulation numérique (CFD), en
// plus de la soufflerie (les deux suivent la règle ATR), pièces de rechange
// à fabriquer (un accident coûte un aileron, parfois un fond plat), capacité
// de production (une évolution n'arrive pas toujours sur les deux voitures
// en même temps), partenariats techniques entre écuries.

import { ECURIES, ECURIE_PAR_ID, PIECES, type Piece } from "./data.ts";
import type { Carriere } from "./state.ts";
import { ecrire, m$, poster } from "./outils.ts";
import { facteurATR } from "./usine.ts";
import { identite, mesPilotesIds } from "./equipe.ts";

const nomE = (id: string): string => ECURIE_PAR_ID.get(id)!.nom;

// ——— Simulation numérique (CFD) ———

export const cfdParSemaine = (rang: number): number => 60 * facteurATR(rang);
export const cfdMax = (rang: number): number => cfdParSemaine(rang) * 6;
export const CFD_AMBITION = { petite: 15, moyenne: 35, majeure: 70 };
export function cfdPour(piece: Piece, ambition: keyof typeof CFD_AMBITION): number {
  const aero = PIECES.find((x) => x.id === piece)!.famille === "aero";
  return Math.round(CFD_AMBITION[ambition] * (aero ? 1 : 0.6));
}

// ——— Pièces de rechange ———

export const STOCK_MAX = { aileron: 4, fond: 2 };
const COUT_PIECE = { aileron: 0.15, fond: 0.4 }; // M$ par pièce fabriquée

export function initProduction(c: Carriere): void {
  c.cfd ??= cfdParSemaine(c.rangPrecedent) * 3;
  c.rechanges ??= { aileron: 3, fond: 1 };
  c.retards ??= [];
}

export function semaineProduction(c: Carriere, f: number, rang: number): void {
  initProduction(c);
  c.cfd = Math.min(cfdMax(rang), c.cfd! + f * cfdParSemaine(rang));
  // l'usine refait des pièces de rechange (plus vite avec une grosse usine)
  const k = f * (0.6 + c.installations.usine * 0.12);
  for (const t of ["aileron", "fond"] as const) {
    const avant = c.rechanges![t];
    const apres = Math.min(STOCK_MAX[t], avant + k * (t === "aileron" ? 0.5 : 0.2));
    if (apres > avant) ecrire(c, `Fabrication : ${t === "aileron" ? "ailerons" : "fonds plats"} de rechange`, -(apres - avant) * COUT_PIECE[t], "R&D", true);
    c.rechanges![t] = apres;
  }
}

// Un accident consomme des pièces ; sans stock, fabrication en urgence et la
// voiture repart avec une ancienne spécification.
export function accidentProduction(c: Carriere, pilote: string, grave: boolean): void {
  initProduction(c);
  const manque: string[] = [];
  const conso: [keyof typeof STOCK_MAX, number][] = [["aileron", 1], ...(grave ? ([["fond", 1]] as [keyof typeof STOCK_MAX, number][]) : [])];
  for (const [t, n] of conso) {
    if (c.rechanges![t] >= n) c.rechanges![t] -= n;
    else {
      manque.push(t === "aileron" ? "aileron avant" : "fond plat");
      ecrire(c, `Fabrication en urgence : ${t === "aileron" ? "aileron" : "fond plat"}`, -COUT_PIECE[t] * 4, "R&D", true);
    }
  }
  if (manque.length) {
    c.retards!.push({ pilote, secondes: 0.08 * manque.length, jusqua: c.gpIndex + 1, raison: "pièces de rechange" });
    poster(c, "Directeur des opérations", "Plus de pièces de rechange", `L'accident de ${identite(pilote).nom} a vidé nos stocks (${manque.join(", ")}). Fabrication en urgence, et au prochain GP sa voiture aura une ancienne spécification (environ ${(0.08 * manque.length).toFixed(2)} s au tour).`, { important: true });
  }
}

// Une évolution validée : si l'usine est trop petite, la 2e voiture attend.
export function livrerEvolution(c: Carriere, gain: number, nomPiece: string): string {
  initProduction(c);
  if (c.installations.usine >= 3 || gain <= 0) return "";
  const pilotes = mesPilotesIds(c);
  const second = pilotes[1];
  if (!second) return "";
  c.retards!.push({ pilote: second, secondes: gain * 0.012, jusqua: c.gpIndex + 1, raison: nomPiece });
  return ` Capacité de fabrication limitée : seule la voiture de ${identite(pilotes[0]).nom} l'aura au prochain GP, celle de ${identite(second).nom} au suivant.`;
}

// Secondes perdues par un pilote à cause d'un retard de pièces.
export function retardPilote(c: Carriere, id: string): number {
  return (c.retards ?? []).filter((r) => r.pilote === id && c.gpIndex <= r.jusqua).reduce((s, r) => s + r.secondes, 0);
}
export function nettoyerRetards(c: Carriere): void {
  c.retards = (c.retards ?? []).filter((r) => c.gpIndex <= r.jusqua);
}

// ——— Partenariats techniques ———

// Écurie qui fournit des pièces « transférables » (boîte, suspension arrière).
export const PARTENAIRES: Record<string, string> = { haas: "ferrari", cadillac: "ferrari", racingbulls: "redbull", williams: "mercedes", alpine: "mercedes" };
export const PRIX_PACK = 6;

export function packDisponible(c: Carriere): string | null {
  const p = PARTENAIRES[c.ecurie];
  if (!p) return null;
  if (c.packAchete === c.annee) return null;
  return p;
}

export function acheterPack(c: Carriere): string {
  const p = packDisponible(c);
  if (!p) return "Pas de pack disponible";
  if (c.tresorerie < PRIX_PACK) return "Trésorerie insuffisante";
  const avant = c.pieces[c.ecurie].suspension;
  const cible = c.pieces[p].suspension - 1.5;
  c.pieces[c.ecurie].suspension = Math.max(avant, cible);
  c.packAchete = c.annee;
  ecrire(c, `Pièces transférables ${nomE(p)}`, -PRIX_PACK, "R&D", true);
  const gain = c.pieces[c.ecurie].suspension - avant;
  poster(c, "Direction technique", `Pack ${nomE(p)} reçu`, `${nomE(p)} nous livre sa boîte de vitesses et sa suspension arrière de l'année. ${gain > 0 ? `Gain : +${gain.toFixed(1)} sur la suspension.` : "Notre suspension était déjà meilleure : aucun gain."}`);
  return gain > 0 ? `+${gain.toFixed(1)} sur la suspension` : "Aucun gain, la nôtre était meilleure";
}

// Les écuries clientes profitent aussi des progrès de leur partenaire.
export function partenariatsRivaux(c: Carriere, f: number): void {
  for (const e of ECURIES) {
    const p = PARTENAIRES[e.id];
    if (!p || e.id === c.ecurie) continue;
    const cible = c.pieces[p].suspension - 1.5;
    if (c.pieces[e.id].suspension < cible) c.pieces[e.id].suspension += Math.min(cible - c.pieces[e.id].suspension, f * 0.15);
  }
}

export function texteStock(c: Carriere): string {
  initProduction(c);
  return `${Math.floor(c.rechanges!.aileron)} aileron${c.rechanges!.aileron >= 2 ? "s" : ""} avant · ${Math.floor(c.rechanges!.fond)} fond${c.rechanges!.fond >= 2 ? "s" : ""} plat${c.rechanges!.fond >= 2 ? "s" : ""}`;
}

export function prixPack(): string {
  return m$(PRIX_PACK);
}
