// Écurie F1 — l'usine : performance des voitures, projets de R&D, soufflerie,
// installations, développement des rivaux et voiture de l'année suivante.

import { noteRival } from "./staff.ts";
import { cfdPour, livrerEvolution, partenariatsRivaux, semaineProduction } from "./production.ts";
import { ECONOMIE, ECURIES, ECURIE_PAR_ID, MOTORISTES, PIECES, PROFILS, type GrandPrix, type Piece } from "./data.ts";
import type { Perf } from "./sim.ts";
import type { Carriere, Projet } from "./state.ts";
import { choisir, ecrire, entre, hasard, poster } from "./outils.ts";
import { facteurFlop, facteurRD } from "./equipe.ts";
import { bonusZone } from "./politique.ts";
import { facteurSanctionATR } from "./enquetes.ts";

export type Ambition = "petite" | "moyenne" | "majeure";
export const AMBITIONS: Record<Ambition, { nom: string; semaines: number; cout: number; gain: [number, number]; flop: number; heures: number }> = {
  petite: { nom: "Petite évolution", semaines: 3, cout: 2.5, gain: [0.5, 2], flop: 0.05, heures: 20 },
  moyenne: { nom: "Évolution", semaines: 5, cout: 6, gain: [1.4, 4.2], flop: 0.1, heures: 50 },
  majeure: { nom: "Gros package", semaines: 9, cout: 13, gain: [2.8, 8], flop: 0.18, heures: 110 },
};

export type Installation = "soufflerie" | "simulateur" | "usine";
export const INSTALLATIONS: Record<Installation, { nom: string; effet: string }> = {
  soufflerie: { nom: "Soufflerie", effet: "gains aéro plus importants" },
  simulateur: { nom: "Simulateur", effet: "moins de ratés en R&D, évolutions mieux corrélées" },
  usine: { nom: "Usine (fabrication)", effet: "projets plus rapides, 3ᵉ projet en parallèle au niveau 4" },
};
export const coutInstallation = (niveau: number): number => 10 * niveau;
export const dureeInstallation = (niveau: number): number => 8 + 2 * niveau;

export const EFFORTS = [0, 0.25, 0.5, 0.75];

// ——— Mise en place ———

export function piecesInitiales(): Record<string, Record<Piece, number>> {
  const out: Record<string, Record<Piece, number>> = {};
  for (const e of ECURIES) {
    const m = MOTORISTES[e.moteur];
    const base = (3 * e.voiture - m.puissance) / 2;
    const p = {} as Record<Piece, number>;
    for (const x of PIECES) p[x.id] = x.id === "refroid" ? 2 * e.fiabilite - m.fiabilite : base + entre(-1.5, 1.5);
    out[e.id] = p;
  }
  return out;
}

// ——— Performance ———

export function notesVoiture(c: Carriere, id: string): { puissance: number; aero: number; meca: number; fiabilite: number } {
  const p = c.pieces[id];
  const m = c.moteurs[ECURIE_PAR_ID.get(id)!.moteur];
  return {
    puissance: m.puissance,
    aero: (p.aeroAv + p.aeroAr + 2 * p.plancher) / 4,
    meca: (p.chassis + p.suspension) / 2,
    fiabilite: (p.refroid + m.fiabilite) / 2,
  };
}

export function perfEquipe(c: Carriere, id: string, gp?: GrandPrix): { voiture: number; fiabilite: number } {
  const n = notesVoiture(c, id);
  const [wp, wa, wm] = gp ? PROFILS[gp.id] ?? [1 / 3, 1 / 3, 1 / 3] : [1 / 3, 1 / 3, 1 / 3];
  return { voiture: wp * n.puissance + wa * n.aero + wm * n.meca + bonusZone(c, id), fiabilite: n.fiabilite };
}

export function perfPour(c: Carriere, gp: GrandPrix): Perf {
  const out: Perf = {};
  for (const e of ECURIES) out[e.id] = perfEquipe(c, e.id, gp);
  return out;
}

// Classement des écuries sur une pièce (1 = meilleure).
export function rangPiece(c: Carriere, piece: Piece, id: string): number {
  const v = c.pieces[id][piece];
  return 1 + ECURIES.filter((e) => c.pieces[e.id][piece] > v).length;
}

// ——— Soufflerie (règle ATR : plus on est devant, moins on a d'heures) ———

export function facteurATR(rang: number): number {
  return 0.7 + (rang - 1) * 0.05;
}
export function heuresParSemaine(rang: number): number {
  return 40 * facteurATR(rang);
}
export const heuresMax = (rang: number): number => heuresParSemaine(rang) * 6;

// ——— Projets ———

export function emplacements(c: Carriere): number {
  return c.installations.usine >= 4 ? 3 : 2;
}

export function peutLancer(c: Carriere, piece: Piece, a: Ambition): string | null {
  const A = AMBITIONS[a];
  const aero = PIECES.find((x) => x.id === piece)!.famille === "aero";
  if (c.projets.length >= emplacements(c)) return "Tous les bureaux d'études sont occupés";
  if (c.projets.some((p) => p.piece === piece)) return "Un projet est déjà en cours sur cette pièce";
  if (c.tresorerie < A.cout) return "Trésorerie insuffisante";
  if (aero && c.heures < A.heures) return `Pas assez d'heures de soufflerie (${Math.floor(c.heures)} h / ${A.heures} h)`;
  const cfd = cfdPour(piece, a);
  if ((c.cfd ?? 0) < cfd) return `Pas assez de simulation numérique (${Math.floor(c.cfd ?? 0)} / ${cfd} unités CFD)`;
  return null;
}

export function lancerProjet(c: Carriere, piece: Piece, a: Ambition): string | null {
  const refus = peutLancer(c, piece, a);
  if (refus) return refus;
  const A = AMBITIONS[a];
  const def = PIECES.find((x) => x.id === piece)!;
  if (def.famille === "aero") c.heures -= A.heures;
  c.cfd = (c.cfd ?? 0) - cfdPour(piece, a);
  ecrire(c, `R&D : ${A.nom.toLowerCase()} ${def.nom.toLowerCase()}`, -A.cout, "R&D", true);
  c.projets.push({ id: c.prochainId++, piece, ambition: a, progression: 0, debut: c.date });
  return null;
}

export function annulerProjet(c: Carriere, id: number): void {
  c.projets = c.projets.filter((p) => p.id !== id);
}

export function vitesseProjets(c: Carriere): number {
  return (1 + 0.08 * (c.installations.usine - 3)) * (1 - c.effortFutur * 0.6);
}

export function semainesRestantes(c: Carriere, p: Projet): number {
  return Math.max(0, Math.ceil(((1 - p.progression) * AMBITIONS[p.ambition].semaines) / vitesseProjets(c)));
}

// Plateau de développement : quand notre voiture domine déjà nettement le
// plateau, les gains de R&D s'essoufflent (les concepts gagnants sont copiés,
// les derniers dixièmes coûtent cher). N'affecte que les équipes en tête : une
// voiture dans la moyenne ou derrière garde 100 % de ses gains.
function plateauDeveloppement(c: Carriere): number {
  const nous = perfEquipe(c, c.ecurie).voiture;
  const meilleurRival = Math.max(...ECURIES.filter((e) => e.id !== c.ecurie).map((e) => perfEquipe(c, e.id).voiture));
  const avance = Math.max(0, nous - meilleurRival);
  return 1 / (1 + avance * 0.3);
}

function terminerProjet(c: Carriere, p: Projet): void {
  const A = AMBITIONS[p.ambition];
  const def = PIECES.find((x) => x.id === p.piece)!;
  const aero = def.famille === "aero";
  const flop = A.flop * (1 - 0.12 * (c.installations.simulateur - 3)) * facteurFlop(c, aero);
  let gain: number;
  let texte: string;
  if (hasard() < flop) {
    gain = entre(-0.6, 0.3);
    texte = `Mauvaise nouvelle : la nouvelle pièce ne donne pas en piste ce que promettait la soufflerie. Corrélation ratée, gain mesuré ${gain >= 0 ? "+" : ""}${gain.toFixed(1)}.`;
  } else {
    const bonusSouff = def.famille === "aero" ? 1 + 0.06 * (c.installations.soufflerie - 3) : 1;
    gain = entre(A.gain[0], A.gain[1]) * bonusSouff * facteurRD(c, aero) * plateauDeveloppement(c);
    texte = `La nouvelle pièce est validée. Gain mesuré : +${gain.toFixed(1)} sur la note ${def.nom.toLowerCase()}.${livrerEvolution(c, gain, def.nom.toLowerCase()) || " Elle sera montée sur les deux voitures dès le prochain Grand Prix."}`;
  }
  c.pieces[c.ecurie][p.piece] += gain;
  poster(c, "Directeur technique", `${def.nom} : ${A.nom.toLowerCase()} terminée`, texte, { important: true });
}

// ——— Semaine à l'usine ———

const FACTEUR_TAILLE = { grande: 1.1, moyenne: 1, petite: 0.9 };

export function semaineUsine(c: Carriere, f: number, rangs: Record<string, number>): void {
  // projets du joueur
  const v = vitesseProjets(c);
  for (const p of [...c.projets]) {
    p.progression += (f * v) / AMBITIONS[p.ambition].semaines;
    if (p.progression >= 1) {
      c.projets = c.projets.filter((x) => x !== p);
      terminerProjet(c, p);
    }
  }
  // soufflerie
  const rang = rangs[c.ecurie];
  c.heures = Math.min(heuresMax(rang), c.heures + f * heuresParSemaine(rang) * facteurSanctionATR(c, c.ecurie));
  semaineProduction(c, f, rang);
  partenariatsRivaux(c, f);

  // rivaux
  const meilleure = Math.max(...ECURIES.map((e) => perfEquipe(c, e.id).voiture));
  for (const e of ECURIES) {
    if (e.id === c.ecurie) continue;
    const k = FACTEUR_TAILLE[ECONOMIE[e.id].taille] * facteurATR(rangs[e.id]) * (0.85 + noteRival(c, e.id, "dt") * 0.01) * facteurSanctionATR(c, e.id);
    // rattrapage : plus une écurie est distancée par la meilleure voiture, plus
    // elle développe vite (l'IA ne doit pas laisser filer un joueur qui pousse).
    const retard = Math.max(0, meilleure - perfEquipe(c, e.id).voiture);
    const rattrapage = 1 + Math.min(1.2, retard * 0.1);
    for (const x of PIECES) c.pieces[e.id][x.id] += f * 0.09 * k * rattrapage * entre(0.25, 1.75);
    if (hasard() < 0.015 * f) {
      const x = choisir(PIECES);
      const g = entre(1.2, 2.8);
      c.pieces[e.id][x.id] += g;
      poster(c, "Rumeurs du paddock", `${e.nom} prépare du nouveau`, `D'après nos sources, ${e.nom} amène une nouvelle évolution (${x.nom.toLowerCase()}) pour les prochaines courses. Il faudra suivre leur rythme.`);
    }
    c.futur[e.id] = (c.futur[e.id] ?? 0) + f * (rangs[e.id] >= 8 && c.gpIndex >= 10 ? 0.5 : rangs[e.id] >= 5 ? 0.25 : 0.15);
  }
  // motoristes
  for (const m of Object.values(c.moteurs)) {
    m.puissance += f * 0.04 * entre(0, 2);
    m.fiabilite = Math.min(97, m.fiabilite + f * 0.06);
  }
  // voiture de l'an prochain
  c.futur[c.ecurie] = (c.futur[c.ecurie] ?? 0) + f * c.effortFutur;

  // chantier d'installation
  if (c.chantier) {
    c.chantier.reste -= f;
    if (c.chantier.reste <= 0) {
      const t = c.chantier.type;
      c.installations[t]++;
      c.chantier = null;
      poster(c, "Directeur des opérations", `${INSTALLATIONS[t].nom} : travaux terminés`, `Notre ${INSTALLATIONS[t].nom.toLowerCase()} passe au niveau ${c.installations[t]}. Effet : ${INSTALLATIONS[t].effet}.`, { important: true });
    }
  }
}

export function lancerChantier(c: Carriere, t: Installation): string | null {
  const n = c.installations[t];
  if (c.chantier) return "Un chantier est déjà en cours";
  if (n >= 5) return "Déjà au niveau maximum";
  const cout = coutInstallation(n);
  if (c.tresorerie < cout) return "Trésorerie insuffisante";
  ecrire(c, `Travaux : ${INSTALLATIONS[t].nom.toLowerCase()} niveau ${n + 1}`, -cout, "Installations", false);
  c.chantier = { type: t, reste: dureeInstallation(n) };
  return null;
}

// ——— Nouvelle saison : la voiture de l'année suivante ———

export function nouvellesVoitures(c: Carriere, grandReglement = false): string {
  const moyenne: Record<Piece, number> = {} as Record<Piece, number>;
  for (const x of PIECES) moyenne[x.id] = ECURIES.reduce((s, e) => s + c.pieces[e.id][x.id], 0) / ECURIES.length;
  let bonusJoueur = 0;
  for (const e of ECURIES) {
    const bonus = Math.min(grandReglement ? 10 : 6, (c.futur[e.id] ?? 0) * (grandReglement ? 0.36 : 0.18));
    if (e.id === c.ecurie) bonusJoueur = bonus;
    const k = grandReglement ? 0.3 : 0.55;
    for (const x of PIECES) c.pieces[e.id][x.id] = k * c.pieces[e.id][x.id] + (1 - k) * moyenne[x.id] + bonus + entre(grandReglement ? -3 : -1.5, grandReglement ? 3 : 1.5);
  }
  c.futur = {};
  c.effortFutur = 0;
  return `Le travail fait l'an dernier sur cette voiture rapporte +${bonusJoueur.toFixed(1)} sur chaque pièce.`;
}
