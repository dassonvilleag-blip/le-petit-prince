// Écurie F1 — records et Hall of Fame.
// Les records de la F1 (valeurs réelles connues à fin 2025) peuvent tomber au
// fil de la carrière. Et le palmarès du joueur se mesure aux plus grands
// directeurs d'écurie de l'histoire.

import { ECURIE_PAR_ID } from "./data.ts";
import { agePilote, identite } from "./equipe.ts";
import { poster } from "./outils.ts";
import type { Carriere } from "./state.ts";

export interface Record_ {
  titre: string;
  valeur: number;
  detenteur: string; // nom (vraie personne ou pilote de la carrière)
  annee: number;
  unite: string;
  plusPetit?: boolean; // record du « plus jeune »
}
export interface Records {
  liste: Record<string, Record_>;
  serie: { pilote: string; n: number }; // série de victoires en cours
}

const BASE: Record<string, Record_> = {
  jeune: { titre: "Plus jeune vainqueur d'un Grand Prix", valeur: 18, detenteur: "Max Verstappen", annee: 2016, unite: "ans", plusPetit: true },
  victoiresSaison: { titre: "Victoires en une saison", valeur: 19, detenteur: "Max Verstappen", annee: 2023, unite: "victoires" },
  serie: { titre: "Victoires consécutives", valeur: 10, detenteur: "Max Verstappen", annee: 2023, unite: "victoires" },
  polesSaison: { titre: "Poles en une saison", valeur: 15, detenteur: "Sebastian Vettel", annee: 2011, unite: "poles" },
  pointsSaison: { titre: "Points en une saison", valeur: 575, detenteur: "Max Verstappen", annee: 2023, unite: "points" },
  ecurieSaison: { titre: "Victoires d'une écurie en une saison", valeur: 21, detenteur: "Red Bull", annee: 2023, unite: "victoires" },
};

export function initRecords(c: Carriere): void {
  c.records ??= { liste: Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, { ...v }])), serie: { pilote: "", n: 0 } };
}

function battre(c: Carriere, cle: string, valeur: number, detenteur: string): void {
  const r = c.records!.liste[cle];
  const mieux = r.plusPetit ? valeur < r.valeur : valeur > r.valeur;
  if (!mieux) return;
  const ancien = r.detenteur;
  const deja = ancien === detenteur && r.annee === c.annee;
  Object.assign(r, { valeur, detenteur, annee: c.annee });
  if (!deja) poster(c, "Statistiques F1", `🏆 Record battu : ${r.titre.toLowerCase()}`, `${detenteur} établit un nouveau record : ${valeur} ${r.unite}. L'ancien record appartenait à ${ancien}.`);
}

export function recordsApresCourse(c: Carriere): void {
  initRecords(c);
  const R = c.records!;
  const dernier = c.resultats[c.resultats.length - 1];
  const v = dernier?.lignes.find((l) => l.position === 1);
  if (!v) return;
  const p = c.pilotes[v.pilote];
  if (p) battre(c, "jeune", agePilote(c, p), identite(v.pilote).nom);
  R.serie = R.serie.pilote === v.pilote ? { pilote: v.pilote, n: R.serie.n + 1 } : { pilote: v.pilote, n: 1 };
  battre(c, "serie", R.serie.n, identite(v.pilote).nom);
  const vict: Record<string, number> = {};
  const poles: Record<string, number> = {};
  const points: Record<string, number> = {};
  const ecuries: Record<string, number> = {};
  for (const r of c.resultats) {
    poles[r.pole] = (poles[r.pole] ?? 0) + 1;
    for (const l of [...r.lignes, ...(r.sprint ?? [])]) points[l.pilote] = (points[l.pilote] ?? 0) + l.points;
    const w = r.lignes.find((l) => l.position === 1);
    if (w) {
      vict[w.pilote] = (vict[w.pilote] ?? 0) + 1;
      ecuries[w.ecurie] = (ecuries[w.ecurie] ?? 0) + 1;
    }
  }
  const top = (m: Record<string, number>) => Object.entries(m).sort((a, b) => b[1] - a[1])[0];
  const [pv, nv] = top(vict) ?? ["", 0];
  if (pv) battre(c, "victoiresSaison", nv, identite(pv).nom);
  const [pp, np] = top(poles) ?? ["", 0];
  if (pp && c.pilotes[pp]) battre(c, "polesSaison", np, identite(pp).nom);
  const [pt, nt] = top(points) ?? ["", 0];
  if (pt) battre(c, "pointsSaison", nt, identite(pt).nom);
  const [e, ne] = top(ecuries) ?? ["", 0];
  if (e) battre(c, "ecurieSaison", ne, nomEcurie(e));
}
function nomEcurie(id: string): string {
  return ECURIE_PAR_ID.get(id)?.nom ?? id;
}

// ——— Hall of Fame des directeurs d'écurie ———

export interface Legende {
  nom: string;
  ecurie: string;
  periode: string;
  constructeurs: number;
  pilotes: number;
}
// Titres remportés pendant leur mandat de team principal.
export const LEGENDES: Legende[] = [
  { nom: "Frank Williams", ecurie: "Williams", periode: "1977-2012", constructeurs: 9, pilotes: 7 },
  { nom: "Toto Wolff", ecurie: "Mercedes", periode: "depuis 2013", constructeurs: 8, pilotes: 7 },
  { nom: "Ron Dennis", ecurie: "McLaren", periode: "1981-2009", constructeurs: 7, pilotes: 10 },
  { nom: "Jean Todt", ecurie: "Ferrari", periode: "1993-2007", constructeurs: 7, pilotes: 6 },
  { nom: "Christian Horner", ecurie: "Red Bull", periode: "2005-2025", constructeurs: 6, pilotes: 8 },
];

export function hallOfFame(c: Carriere, st: { saisons: number; titresConstructeurs: number; titresPilotes: number } = c.stats): { nom: string; ecurie: string; periode: string; constructeurs: number; pilotes: number; moi: boolean }[] {
  const moi = {
    nom: c.joueur.nom && c.joueur.nom !== "Toi" ? c.joueur.nom : "Toi",
    ecurie: "ta carrière",
    periode: `depuis ${c.annee - c.stats.saisons}`,
    constructeurs: st.titresConstructeurs,
    pilotes: st.titresPilotes,
    moi: true,
  };
  return [...LEGENDES.map((l) => ({ ...l, moi: false })), moi].sort((a, b) => b.constructeurs - a.constructeurs || b.pilotes - a.pilotes || Number(b.moi) - Number(a.moi));
}
