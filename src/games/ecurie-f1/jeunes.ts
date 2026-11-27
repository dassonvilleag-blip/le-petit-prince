// Écurie F1 — la filière des jeunes : F2 et F3 simulées pendant la saison,
// points de super licence (40 sur 3 ans pour courir en F1), recruteurs qui
// évaluent le vrai potentiel des espoirs, pilote de réserve qui remplace un
// titulaire malade ou blessé, roulage obligatoire des débutants en EL1.

import { AGENTS_LIBRES, CALENDRIER, ECURIES, ESPOIRS, JEUNES } from "./data.ts";
import type { Carriere } from "./state.ts";
import { agePilote, creerJeune, identite, mesPilotesIds, noteGlobale, type EtatPilote } from "./equipe.ts";
import { suspensionsRivaux } from "./reglement.ts";
import { ajouterJours, choisir, dateLongue, ecrire, entre, hasard, m$, poster } from "./outils.ts";

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

export type Serie = "F2" | "F3";
export const SERIES: Serie[] = ["F2", "F3"];
const PLACES: Record<Serie, number> = { F2: 22, F3: 30 };
// manches disputées en lever de rideau de certains Grands Prix (index au calendrier)
const MANCHES: Record<Serie, number[]> = { F2: [0, 3, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 21, 23], F3: [0, 3, 5, 7, 8, 9, 10, 11, 12, 14] };
const POINTS_COURSE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
// barème FIA des points de super licence selon le classement final
const SL: Record<Serie, number[]> = { F2: [40, 40, 40, 30, 20, 10, 8, 6, 4, 3], F3: [30, 25, 20, 15, 12, 9, 7, 5, 3, 2] };
export const SL_REQUIS = 40;
export const EL1_REQUIS = 4; // 2 séances par voiture et par saison

export interface Juniors {
  F2: string[];
  F3: string[];
  points: Record<string, number>;
  victoires: Record<string, number>;
}
export interface Mission {
  serie: Serie | "regional";
  fin: string;
}

// ——— Super licence ———

export function pointsSL(p: EtatPilote): number {
  return (p.sl ?? []).slice(-3).reduce((s, x) => s + x, 0) + Math.min(10, p.slEL1 ?? 0);
}
export function aLaLicence(p: EtatPilote): boolean {
  return !!p.licence || pointsSL(p) >= SL_REQUIS;
}

// ——— Mise en place ———

export function initJeunes(c: Carriere): void {
  const f1 = new Set(ECURIES.flatMap((e) => e.pilotes));
  const veterans = new Set(AGENTS_LIBRES.map((p) => p.id));
  const espoirsF2 = new Set(ESPOIRS.slice(0, 14).map((p) => p.id));
  for (const p of Object.values(c.pilotes)) {
    if (f1.has(p.id) || veterans.has(p.id)) {
      p.licence = true;
      if (f1.has(p.id) || p.id === "zhou" || p.id === "doohan") p.exF1 = true;
    }
  }
  for (const j of JEUNES) {
    const p = c.pilotes[j.id];
    if (p) p.sl = [j.id === "fornaroli" ? 40 : Math.round(entre(15, 35))];
  }
  for (const e of ESPOIRS) {
    const p = c.pilotes[e.id];
    if (!p) continue;
    p.potentiel = clamp(noteGlobale(p) + entre(0.5, 6), 1, 19.5);
    p.sl = [Math.round(espoirsF2.has(e.id) ? entre(5, 30) : entre(0, 15))];
  }
  c.connaissance = {};
  for (const p of Object.values(c.pilotes)) c.connaissance[p.id] = p.licence ? 100 : JEUNES.some((j) => j.id === p.id) ? 60 : espoirsF2.has(p.id) ? 40 : 25;
  c.fp1 = 0;
  c.reserviste = null;
  c.absence = null;
  composerSeries(c);
}

// Les plateaux de F2 et F3 de la saison, selon le niveau des pilotes sans volant.
export function composerSeries(c: Carriere): void {
  // les vétérans et le champion de F2 sortant ne reviennent pas ; la F3 est réservée aux plus jeunes
  const eligibles = Object.values(c.pilotes)
    .filter((p) => !p.retraite && !p.contrat.ecurie && !p.exF1 && !p.licence && (p.sl ?? []).at(-1) !== 40 && agePilote(c, p) <= 26)
    .sort((a, b) => noteGlobale(b) - noteGlobale(a));
  const f2 = eligibles.slice(0, PLACES.F2);
  const f3 = eligibles.filter((p) => !f2.includes(p) && agePilote(c, p) <= 21).slice(0, PLACES.F3);
  // plateau de F3 complété par des inconnus venus des formules de base
  while (f3.length < PLACES.F3) {
    const j = creerJeune(c);
    j.naissance = c.annee - Math.round(entre(17, 20));
    c.pilotes[j.id] = j;
    c.connaissance = c.connaissance ?? {};
    c.connaissance[j.id] = 15;
    f3.push(j);
  }
  c.juniors = {
    F2: f2.map((p) => p.id),
    F3: f3.map((p) => p.id),
    points: {},
    victoires: {},
  };
}

export function serieDe(c: Carriere, id: string): Serie | null {
  if (c.juniors?.F2.includes(id)) return "F2";
  if (c.juniors?.F3.includes(id)) return "F3";
  return null;
}

export function classementSerie(c: Carriere, s: Serie): { id: string; points: number; victoires: number }[] {
  return c.juniors[s].map((id) => ({ id, points: c.juniors.points[id] ?? 0, victoires: c.juniors.victoires[id] ?? 0 })).sort((a, b) => b.points - a.points || b.victoires - a.victoires);
}

// ——— Potentiel estimé (brouillard du recrutement) ———

function biais(c: Carriere, id: string): number {
  let h = c.graine;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
  return ((h % 2001) / 1000) - 1;
}
export function connaissance(c: Carriere, id: string): number {
  if (c.academie.includes(id) || mesPilotesIds(c).includes(id)) return 100;
  return c.connaissance?.[id] ?? 10;
}
export function potentielEstime(c: Carriere, p: EtatPilote): { min: number; max: number; texte: string; sur: boolean } {
  const k = connaissance(c, p.id);
  const flou = (100 - k) / 100;
  const centre = p.potentiel + biais(c, p.id) * flou * 2.5;
  const min = clamp(centre - flou * 3.5, 1, 20);
  const max = clamp(centre + flou * 3.5, 1, 20);
  const sur = k >= 95;
  return { min, max, sur, texte: sur ? p.potentiel.toFixed(1) : `${Math.floor(min)}–${Math.ceil(max)}` };
}

// ——— Les manches de F2/F3 ———

export function mancheJeunes(c: Carriere, gp: number): void {
  if (!c.juniors) return;
  const lieu = CALENDRIER[gp]?.lieu ?? "";
  for (const s of SERIES) {
    if (!MANCHES[s].includes(gp)) continue;
    const ordre = c.juniors[s]
      .map((id) => ({ id, perf: noteGlobale(c.pilotes[id]) + entre(-2.2, 2.2) + (hasard() < 0.08 ? -6 : 0) }))
      .sort((a, b) => b.perf - a.perf);
    ordre.forEach((x, i) => {
      if (i < POINTS_COURSE.length) c.juniors.points[x.id] = (c.juniors.points[x.id] ?? 0) + POINTS_COURSE[i];
      if (i === 0) c.juniors.victoires[x.id] = (c.juniors.victoires[x.id] ?? 0) + 1;
      // les bons résultats se voient : on connaît mieux ceux qui gagnent
      if (i < 3) c.connaissance[x.id] = Math.min(90, (c.connaissance[x.id] ?? 10) + 4);
      if (c.academie.includes(x.id) && i < 3) poster(c, "Académie", `${s} à ${lieu} : ${identite(x.id).nom} ${i === 0 ? "gagne !" : `P${i + 1}`}`, `${identite(x.id).nom}, de notre académie, termine ${i === 0 ? "vainqueur" : `${i + 1}e`} de la course de ${s} à ${lieu}.`);
    });
  }
}

// Fin de saison : titres, points de super licence, nouveaux plateaux.
export function finSaisonJeunes(c: Carriere): string[] {
  const nouvelles: string[] = [];
  if (!c.juniors) return nouvelles;
  for (const s of SERIES) {
    const cl = classementSerie(c, s);
    cl.forEach((x, i) => {
      const p = c.pilotes[x.id];
      p.sl = [...(p.sl ?? []), SL[s][i] ?? 0].slice(-3);
    });
    if (cl[0]) {
      const champ = identite(cl[0].id).nom;
      nouvelles.push(`${champ} est champion de ${s} (${cl[0].points} pts).`);
      poster(c, "Paddock", `${champ} champion de ${s}`, `${champ} remporte le championnat de ${s} avec ${cl[0].points} points et ${cl[0].victoires} victoire${cl[0].victoires > 1 ? "s" : ""}.${aLaLicence(c.pilotes[cl[0].id]) ? " Il a désormais les points de super licence pour la F1." : ""}`);
      c.connaissance[cl[0].id] = Math.max(c.connaissance[cl[0].id] ?? 0, 75);
    }
  }
  // roulage des débutants en EL1 : la règle n'a pas été respectée
  const manque = EL1_REQUIS - (c.fp1 ?? 0);
  if (manque > 0) {
    ecrire(c, "Amende FIA : roulage des débutants", -0.25 * manque, "Divers", false);
    poster(c, "FIA", "Roulage des débutants non respecté", `Le règlement impose ${EL1_REQUIS} séances d'essais libres 1 confiées à des débutants par saison (2 par voiture). Nous n'en avons fait que ${c.fp1 ?? 0}. Amende : ${m$(0.25 * manque)}.`, { important: true });
  }
  c.fp1 = 0;
  // les inconnus qui n'ont pas percé à 26 ans arrêtent (et quittent la base)
  const champions = new Set(c.palmares.map((x) => x.champion));
  for (const p of Object.values(c.pilotes)) {
    if (!p.id.startsWith("jeune-") || p.exF1 || p.contrat.ecurie || c.academie.includes(p.id) || champions.has(p.id) || c.reserviste === p.id) continue;
    if (c.precontrats.some((x) => x.pilote === p.id) || c.offresPilotes.some((o) => o.pilote === p.id)) continue;
    if (p.retraite || agePilote(c, p) >= 26) {
      delete c.pilotes[p.id];
      delete c.connaissance[p.id];
    }
  }
  return nouvelles;
}

// ——— Recruteurs ———

export function lancerMission(c: Carriere, serie: Serie | "regional", semaines: number): string | null {
  if (!c.staff.scout) return "Il nous faut d'abord un chef recruteur (Écurie > Staff)";
  if (c.mission) return "Une mission est déjà en cours";
  c.mission = { serie, fin: ajouterJours(c.date, semaines * 7) };
  ecrire(c, `Mission de recrutement (${serie === "regional" ? "championnats régionaux" : serie})`, -0.04 * semaines, "Staff", true);
  return null;
}

function suivis(c: Carriere, serie: Serie | "regional"): EtatPilote[] {
  if (serie !== "regional") return (c.juniors?.[serie] ?? []).map((id) => c.pilotes[id]);
  return Object.values(c.pilotes).filter((p) => !p.retraite && !p.contrat.ecurie && !p.exF1 && !serieDe(c, p.id) && agePilote(c, p) <= 20);
}

export function semaineJeunes(c: Carriere, f: number): void {
  const m = c.mission;
  if (!m) return;
  const note = c.staff.scout?.note ?? 8;
  for (const p of suivis(c, m.serie)) c.connaissance[p.id] = Math.min(98, (c.connaissance[p.id] ?? 10) + f * (4 + note * 0.8));
  // dans les championnats régionaux, on déniche des inconnus
  if (m.serie === "regional" && hasard() < 0.45 * f) {
    const j = creerJeune(c);
    j.naissance = c.annee - Math.round(entre(15, 17));
    c.pilotes[j.id] = j;
    c.connaissance[j.id] = 35 + note;
  }
  if (c.date < m.fin) return;
  c.mission = undefined;
  const liste = suivis(c, m.serie)
    .map((p) => ({ p, e: potentielEstime(c, p) }))
    .sort((a, b) => b.e.max + b.e.min - (a.e.max + a.e.min))
    .slice(0, 5);
  poster(
    c,
    c.staff.scout?.nom ?? "Chef recruteur",
    `Rapport de recrutement : ${m.serie === "regional" ? "championnats régionaux" : m.serie}`,
    `Les ${liste.length} jeunes les plus prometteurs que j'ai observés :\n${liste.map(({ p, e }) => `• ${identite(p.id).pays} ${identite(p.id).nom}, ${agePilote(c, p)} ans : niveau ${noteGlobale(p).toFixed(1)}, potentiel ${e.texte}${aLaLicence(p) ? "" : ` (super licence ${pointsSL(p)}/40)`}`).join("\n")}\nTu les retrouves dans Écurie > Académie.`,
    { important: true },
  );
}

// ——— Réserviste, maladies, blessures ———

function libresLicencies(c: Carriere, sauf: string[]): EtatPilote[] {
  return Object.values(c.pilotes)
    .filter((p) => !p.retraite && !p.contrat.ecurie && aLaLicence(p) && !sauf.includes(p.id))
    .sort((a, b) => noteGlobale(b) - noteGlobale(a));
}

function rendreLeVolant(c: Carriere): void {
  const a = c.absence;
  if (!a) return;
  c.alignement[c.ecurie] = c.alignement[c.ecurie].map((x) => (x === a.remplacant ? a.titulaire : x));
  const r = c.pilotes[a.remplacant];
  if (r) r.contrat = { ...r.contrat, ecurie: null };
  if (a.academie && r) {
    r.academie = true;
    if (!c.academie.includes(r.id)) c.academie.push(r.id);
  }
  c.absence = null;
}

export function finAbsence(c: Carriere): void {
  rendreLeVolant(c);
  c.blessure = null;
}

// Avant chaque Grand Prix : retour de l'absent, ou nouvelle absence.
export function verifierAbsences(c: Carriere): void {
  if (c.absenceVue === `${c.annee}:${c.gpIndex}`) return;
  c.absenceVue = `${c.annee}:${c.gpIndex}`;
  if (c.absence && c.gpIndex > c.absence.jusqua) {
    const nom = identite(c.absence.titulaire).nom;
    rendreLeVolant(c);
    poster(c, "Médecin de l'équipe", `${nom} est de retour`, `${nom} est rétabli et reprend son volant pour ce Grand Prix.`);
  }
  suspensionsRivaux(c);
  if (c.absence) return;
  const titulaires = mesPilotesIds(c);
  let absent: string | null = null;
  let duree = 1;
  let raison = "";
  const suspendu = titulaires.find((id) => c.suspensions?.includes(id));
  if (suspendu) {
    absent = suspendu;
    raison = "suspendu (12 points sur son permis)";
    c.suspensions = (c.suspensions ?? []).filter((x) => x !== suspendu);
  } else if (c.blessure && titulaires.includes(c.blessure.pilote)) {
    absent = c.blessure.pilote;
    duree = c.blessure.duree;
    raison = "blessé lors de son accident";
    c.blessure = null;
  } else
    for (const id of titulaires)
      if (hasard() < 0.005) {
        absent = id;
        raison = choisir(["malade (intoxication alimentaire)", "malade (forte fièvre)", "touché par une appendicite"]);
        duree = raison.includes("appendicite") ? 2 : 1;
        break;
      }
  if (!absent) return;
  const r = c.reserviste && c.pilotes[c.reserviste] && aLaLicence(c.pilotes[c.reserviste]) && !titulaires.includes(c.reserviste) ? c.pilotes[c.reserviste] : libresLicencies(c, titulaires)[0];
  if (!r) return;
  const academie = c.academie.includes(r.id);
  if (academie) {
    r.academie = false;
    c.academie = c.academie.filter((x) => x !== r.id);
  }
  r.contrat = { ...r.contrat, ecurie: c.ecurie };
  r.exF1 = true;
  r.licence = true;
  c.alignement[c.ecurie] = titulaires.map((x) => (x === absent ? r.id : x));
  c.absence = { titulaire: absent, remplacant: r.id, jusqua: c.gpIndex + duree - 1, academie };
  const deReserve = r.id === c.reserviste;
  poster(
    c,
    "Médecin de l'équipe",
    `${identite(absent).nom} forfait`,
    `${identite(absent).nom} est ${raison} et ne pourra pas courir${duree > 1 ? ` les ${duree} prochains Grands Prix` : " ce week-end"}. ${deReserve ? `Notre pilote de réserve, ${identite(r.id).nom}, prend sa place.` : `${c.reserviste ? "Notre réserviste n'a pas de super licence : " : "Nous n'avons pas de pilote de réserve : "}on a appelé en urgence ${identite(r.id).nom}.`}`,
    { important: true },
  );
}

// Un accident peut blesser le pilote.
export function blessureApresAccident(c: Carriere, id: string): void {
  if (hasard() >= 0.05) return;
  const duree = Math.ceil(entre(0.01, 3));
  c.blessure = { pilote: id, duree };
  poster(c, "Médecin de l'équipe", `${identite(id).nom} blessé`, `Après son accident, les examens révèlent une blessure : ${identite(id).nom} devrait manquer ${duree} Grand${duree > 1 ? "s" : ""} Prix.`, { important: true });
}

// ——— Roulage des débutants en EL1 ———

export function candidatsEL1(c: Carriere): string[] {
  const out = [...c.academie];
  if (c.reserviste && !out.includes(c.reserviste)) out.push(c.reserviste);
  return out.filter((id) => c.pilotes[id] && !c.pilotes[id].exF1);
}

export function rouleEL1(c: Carriere, id: string): void {
  const p = c.pilotes[id];
  c.fp1 = (c.fp1 ?? 0) + 1;
  p.slEL1 = (p.slEL1 ?? 0) + 1;
  for (const a of Object.keys(p.attrs) as (keyof typeof p.attrs)[]) if (noteGlobale(p) < p.potentiel) p.attrs[a] = Math.min(20, p.attrs[a] + 0.03);
}

export function rappelEL1(c: Carriere): void {
  if (c.gpIndex === 16 && (c.fp1 ?? 0) < 2)
    poster(c, "Directeur sportif", "Roulage des débutants en retard", `Le règlement impose ${EL1_REQUIS} séances d'EL1 confiées à des débutants cette saison, et on n'en a fait que ${c.fp1 ?? 0}. Pense à faire rouler un jeune de l'académie ou ton réserviste en essais (amende sinon). Dates des prochains GP : ${CALENDRIER.slice(c.gpIndex, c.gpIndex + 3).map((g) => g.lieu).join(", ")}.`, { important: true });
}

export function texteDate(iso: string): string {
  return dateLongue(iso);
}
