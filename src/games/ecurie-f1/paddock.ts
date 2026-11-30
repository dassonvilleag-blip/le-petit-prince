// Écurie F1 — le paddock vivant, sur des décennies.
// La F1 change de visage : des écuries sont rachetées et rebaptisées (Racing
// Point devenu Aston Martin, Sauber devenue Audi), des motoristes s'en vont
// (Honda en 2021, Renault en 2026) et leurs clients doivent trouver un autre
// moteur, d'anciens pilotes deviennent team principals.
//
// Les données de base (data.ts, monde.ts) restent la référence : la carrière
// garde ses changements dans `c.paddock` et on les rejoue par-dessus au
// chargement (`appliquerPaddock`).

import { ECONOMIE, ECURIES, ECURIE_PAR_ID, PIECES, type Ecurie, type Taille } from "./data.ts";
import { PROFILS_ECURIES, type ProfilEcurie } from "./monde.ts";
import { identite } from "./equipe.ts";
import { choisir, hasard, poster } from "./outils.ts";
import type { Carriere } from "./state.ts";

type Identite = Partial<Pick<Ecurie, "nom" | "couleur" | "lisere" | "moteur">> & { ex?: string };
export interface Paddock {
  identites: Record<string, Identite>;
  profils: Record<string, Partial<ProfilEcurie>>;
  tailles: Record<string, Taille>;
  departs: { motoriste: string; annee: number }[]; // départs annoncés, effectifs au début de `annee`
  retraitesVues: string[];
  chronique: { annee: number; texte: string }[];
}

// ——— Rejouer les changements par-dessus la base ———

const ORIG_E = new Map(ECURIES.map((e) => [e.id, { ...e }]));
const ORIG_P = Object.fromEntries(Object.entries(PROFILS_ECURIES).map(([k, v]) => [k, { ...v }]));
const ORIG_T = Object.fromEntries(Object.entries(ECONOMIE).map(([k, v]) => [k, v.taille]));

export function appliquerPaddock(c?: Carriere): void {
  for (const e of ECURIES) Object.assign(e, ORIG_E.get(e.id));
  for (const [k, v] of Object.entries(ORIG_P)) PROFILS_ECURIES[k] = { ...v };
  for (const [k, t] of Object.entries(ORIG_T)) ECONOMIE[k].taille = t;
  const p = c?.paddock;
  if (!p) return;
  for (const [id, x] of Object.entries(p.identites)) {
    const { ex: _ex, ...reste } = x;
    Object.assign(ECURIE_PAR_ID.get(id)!, reste);
  }
  for (const [id, x] of Object.entries(p.profils)) PROFILS_ECURIES[id] = { ...PROFILS_ECURIES[id], ...x };
  for (const [id, t] of Object.entries(p.tailles)) ECONOMIE[id].taille = t;
}

export function initPaddock(c: Carriere): void {
  c.paddock ??= { identites: {}, profils: {}, tailles: {}, departs: [], retraitesVues: [], chronique: [] };
  c.paddock.retraitesVues ??= [];
}
function noter(c: Carriere, texte: string): void {
  c.paddock!.chronique.unshift({ annee: c.annee, texte });
  if (c.paddock!.chronique.length > 40) c.paddock!.chronique.length = 40;
}

// ——— Les acheteurs (fictifs : on n'invente rien sur de vraies entreprises) ———

const ACHETEURS = [
  { qui: "un fonds d'investissement américain", marque: "Meridian", couleur: "#1f3a93", lisere: "#e5e5e5", patron: "Le conseil d'administration de Meridian" },
  { qui: "un consortium du Golfe", marque: "Falcon", couleur: "#0b6e4f", lisere: "#d4af37", patron: "Le président du consortium Falcon" },
  { qui: "un constructeur automobile chinois", marque: "Longwei", couleur: "#b3001b", lisere: "#f2c14e", patron: "Le président de Longwei Motors" },
  { qui: "un milliardaire indien de la tech", marque: "Orion", couleur: "#5b2a86", lisere: "#f7f7f7", patron: "Le fondateur d'Orion" },
  { qui: "un groupe de luxe européen", marque: "Valmont", couleur: "#2b2b2b", lisere: "#c9a227", patron: "Le président du groupe Valmont" },
];
const PLUS_GRANDE: Record<Taille, Taille> = { petite: "moyenne", moyenne: "grande", grande: "grande" };

function clients(m: string): Ecurie[] {
  return ECURIES.filter((e) => e.moteur === m);
}

function rachat(c: Carriere, rangs: Record<string, number>): void {
  const p = c.paddock!;
  const deja = new Set(Object.values(p.identites).map((x) => x.nom));
  const acheteurs = ACHETEURS.filter((a) => !deja.has(a.marque));
  const cibles = ECURIES.filter((e) => (rangs[e.id] ?? 6) >= 6 && ECONOMIE[e.id].taille !== "grande" && !p.identites[e.id]?.ex);
  if (!acheteurs.length || !cibles.length) return;
  const e = choisir(cibles);
  const a = choisir(acheteurs);
  const ancien = e.nom;
  p.identites[e.id] = { ...p.identites[e.id], nom: a.marque, couleur: a.couleur, lisere: a.lisere, ex: ancien };
  p.profils[e.id] = { patron: a.patron, titrePatron: `nouveau propriétaire (${a.qui})`, actionnaires: `${a.qui} (100 %)`, patience: 0.9, exigence: 2 };
  p.tailles[e.id] = PLUS_GRANDE[ECONOMIE[e.id].taille];
  appliquerPaddock(c);
  for (const x of PIECES) c.pieces[e.id][x.id] += 1.2; // l'argent frais se voit sur la voiture
  noter(c, `${ancien} rachetée par ${a.qui} et rebaptisée ${a.marque}`);
  if (e.id === c.ecurie) {
    c.tresorerie += 40;
    c.confiance = 55;
    poster(c, a.patron, `Bienvenue chez ${a.marque}`, `Notre groupe a racheté ${ancien}. L'écurie s'appelle désormais ${a.marque}. Nous injectons 40 M$ tout de suite et nous voulons grandir vite : je compte sur toi, mais je jugerai sur pièces.`, { important: true });
  } else poster(c, "Paddock", `${ancien} change de mains`, `${a.qui[0].toUpperCase() + a.qui.slice(1)} rachète ${ancien}, qui devient ${a.marque} dès cette saison. Avec ses nouveaux moyens, l'écurie promet de jouer les premiers rôles d'ici quelques années.`, { important: true });
}

function annoncerDepart(c: Carriere): void {
  const p = c.paddock!;
  const motoristes = [...new Set(ECURIES.map((e) => e.moteur))].filter((m) => !p.departs.some((d) => d.motoriste === m));
  const candidats = motoristes.filter((m) => clients(m).length <= 2);
  if (!candidats.length || motoristes.length <= 3) return;
  const m = choisir(candidats);
  p.departs.push({ motoriste: m, annee: c.annee + 2 });
  const touches = clients(m).map((e) => e.nom).join(" et ");
  noter(c, `${m} annonce son départ de la F1 à la fin ${c.annee + 1}`);
  const nous = clients(m).some((e) => e.id === c.ecurie);
  poster(c, "Paddock", `${m} quittera la F1 fin ${c.annee + 1}`, `Coup de tonnerre : ${m} annonce son retrait de la F1 à la fin de la saison ${c.annee + 1}. ${touches} devr${clients(m).length > 1 ? "ont" : "a"} trouver un autre motoriste.${nous ? " C'est nous : il faudra un nouveau moteur pour " + (c.annee + 2) + ", et l'adaptation coûtera un peu de performance la première année." : ""}`, { important: nous });
}

function appliquerDeparts(c: Carriere): void {
  const p = c.paddock!;
  for (const d of p.departs.filter((x) => x.annee === c.annee)) {
    const restants = [...new Set(ECURIES.map((e) => e.moteur))].filter((m) => m !== d.motoriste && !p.departs.some((x) => x.motoriste === m && x.annee <= c.annee));
    for (const e of clients(d.motoriste)) {
      const m = [...restants].sort((a, b) => clients(a).length - clients(b).length || c.moteurs[b].puissance - c.moteurs[a].puissance)[0];
      if (!m) continue;
      p.identites[e.id] = { ...p.identites[e.id], moteur: m };
      appliquerPaddock(c);
      for (const x of PIECES) c.pieces[e.id][x.id] -= 0.8; // intégration d'un nouveau moteur
      noter(c, `${e.nom} passe au moteur ${m} après le départ de ${d.motoriste}`);
      if (e.id === c.ecurie) poster(c, "Direction technique", `Nous roulons désormais avec un moteur ${m}`, `${d.motoriste} est parti : notre nouveau partenaire est ${m}. Il faut adapter tout l'arrière de la voiture, on perd un peu de performance le temps de l'intégration.`, { important: true });
    }
  }
}

// D'anciens pilotes passent de l'autre côté du muret.
function reconversions(c: Carriere): void {
  const p = c.paddock!;
  for (const x of Object.values(c.pilotes)) {
    if (!x.retraite || p.retraitesVues.includes(x.id)) continue;
    p.retraitesVues.push(x.id);
    const nom = identite(x.id).nom;
    if ((x.naissance && c.annee - x.naissance >= 33) && hasard() < 0.3 && !c.tpLibres.includes(nom)) {
      c.tpLibres.push(nom);
      noter(c, `${nom} raccroche le casque et vise un poste de team principal`);
      poster(c, "Paddock", `${nom} veut diriger une écurie`, `À peine retraité, ${nom} annonce qu'il veut devenir team principal. Plusieurs écuries l'auraient déjà approché.`);
    }
  }
}

export function paddockFinDeSaison(c: Carriere, rangs: Record<string, number>): void {
  initPaddock(c);
  appliquerDeparts(c);
  reconversions(c);
  const r = hasard();
  if (r < 0.12) rachat(c, rangs);
  else if (r < 0.17) annoncerDepart(c);
}

// Pour l'onglet Paddock.
export function lignesMotoristes(c: Carriere): string[] {
  const p = c.paddock;
  return [...new Set(ECURIES.map((e) => e.moteur))].map((m) => {
    const d = p?.departs.find((x) => x.motoriste === m && x.annee > c.annee);
    return `${m} : ${clients(m).map((e) => e.nom).join(", ")}${d ? ` (part fin ${d.annee - 1})` : ""}`;
  });
}
export function exNom(c: Carriere, id: string): string | undefined {
  return c.paddock?.identites[id]?.ex;
}
