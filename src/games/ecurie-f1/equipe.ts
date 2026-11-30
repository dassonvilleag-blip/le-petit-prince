// Écurie F1 — le personnel : pilotes (attributs 1-20, âge, potentiel, moral,
// contrats), mercato (offres, contre-offres, pré-contrats), académie de
// jeunes, staff clé de l'écurie et leurs effets sur la R&D et la course.

import {
  ATTRS,
  ECONOMIE,
  ECURIES,
  FICHES,
  NOMS,
  PILOTES,
  PILOTE_PAR_ID,
  PRENOMS,
  ROLES,
  SALAIRES,
  type Attr,
  type Pilote,
  type Role,
} from "./data.ts";
import type { AttrCourse } from "./sim.ts";
import { rangsActuels, type Carriere } from "./state.ts";
import { effetAlchimie } from "./alchimie.ts";
import { caractere } from "./radio.ts";
import { agentDe, bonusNegociation, facteurContre, signature } from "./marche.ts";
import { STAFF_REEL, type StaffReel } from "./monde.ts";
import { noteRival } from "./staff.ts";
import { aLaLicence, pointsSL } from "./jeunes.ts";
import { risqueMoteur, unite } from "./reglement.ts";
import { retardPilote } from "./production.ts";
import { ajouterJours, choisir, ecrire, entre, hasard, m$, poster } from "./outils.ts";

export type Statut = "n1" | "egal" | "n2";
export const STATUTS: Record<Statut, string> = { n1: "Pilote n°1", egal: "Égalité", n2: "Pilote n°2" };

export interface EtatPilote {
  id: string;
  naissance: number;
  attrs: Record<Attr, number>; // 1-20
  potentiel: number; // note globale qu'il peut atteindre
  moral: number; // 0-100
  contrat: { ecurie: string | null; salaire: number; fin: number; statut: Statut };
  academie?: boolean;
  retraite?: boolean;
  identite?: Pilote; // pour les jeunes générés en cours de carrière
  licence?: boolean; // super licence acquise (a déjà couru en F1, ou vétéran)
  exF1?: boolean; // a déjà eu un volant en F1
  sl?: number[]; // points de super licence des dernières saisons
  slEL1?: number; // points gagnés en EL1
  permis?: { course: number; pts: number }[]; // points de pénalité sur le permis
}

export interface Staff {
  id: number;
  nom: string;
  role: Role;
  note: number; // 1-20
  age: number;
  salaire: number; // M$ par an, dans le plafond
  fin: number;
}

export interface OffrePilote {
  id: number;
  pilote: string;
  salaire: number;
  annees: number;
  statut: Statut;
  remplace: string | null; // pilote de notre écurie qu'il remplace
  reponseLe: string;
  contre?: boolean;
}

export interface PreContrat {
  pilote: string;
  salaire: number;
  fin: number;
  statut: Statut;
  remplace: string;
}

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
const POIDS: Record<Attr, number> = { qualif: 0.15, rythme: 0.25, depassement: 0.1, defense: 0.08, pneus: 0.12, pluie: 0.07, departs: 0.05, regularite: 0.12, technique: 0.03, mental: 0.03 };

export function noteGlobale(p: EtatPilote): number {
  let s = 0;
  for (const a of ATTRS) s += p.attrs[a.id] * POIDS[a.id];
  return s;
}
export function agePilote(c: Carriere, p: EtatPilote): number {
  return c.annee - p.naissance;
}
export function identite(id: string): Pilote {
  return PILOTE_PAR_ID.get(id)!;
}

// ——— Création ———

function attrsDepuis(talent: number, regularite: number, traits: Partial<Record<Attr, number>> = {}): Record<Attr, number> {
  const base = talent / 5;
  const out = {} as Record<Attr, number>;
  for (const a of ATTRS) out[a.id] = clamp(Math.round((a.id === "regularite" ? regularite / 5 : base + entre(-1.2, 1.2)) * 10) / 10, 1, 20);
  for (const [k, v] of Object.entries(traits)) out[k as Attr] = v!;
  return out;
}

export function creerPilotes(annee: number): Record<string, EtatPilote> {
  const out: Record<string, EtatPilote> = {};
  for (const p of PILOTES) {
    const f = FICHES[p.id] ?? { naissance: annee - 25, fin: annee };
    const e = ECURIES.find((x) => x.pilotes.includes(p.id));
    const attrs = attrsDepuis(p.talent, p.regularite, f.traits);
    const etat: EtatPilote = {
      id: p.id,
      naissance: f.naissance,
      attrs,
      potentiel: 0,
      moral: 70,
      contrat: { ecurie: e?.id ?? null, salaire: SALAIRES[p.id] ?? 1, fin: f.fin, statut: "egal" },
    };
    etat.potentiel = Math.max(noteGlobale(etat), f.potentiel ?? 0);
    out[p.id] = etat;
  }
  // statut n°1 quand l'écart de niveau est net
  for (const e of ECURIES) {
    const [a, b] = e.pilotes.map((id) => out[id]);
    const d = noteGlobale(a) - noteGlobale(b);
    if (d > 1) [a.contrat.statut, b.contrat.statut] = ["n1", "n2"];
    if (d < -1) [a.contrat.statut, b.contrat.statut] = ["n2", "n1"];
  }
  return out;
}

export function enregistrerIdentites(c: Carriere): void {
  for (const p of Object.values(c.pilotes)) if (p.identite && !PILOTE_PAR_ID.has(p.id)) PILOTE_PAR_ID.set(p.id, p.identite);
}

function nomStaff(): string {
  return `${choisir(PRENOMS)} ${choisir(NOMS)}`;
}

export function creerStaff(c: Carriere, role: Role, note: number, marche = false, reel?: StaffReel): Staff {
  const r = ROLES.find((x) => x.id === role)!;
  const n = clamp(Math.round(reel?.note ?? note), 4, 20);
  return {
    id: c.prochainId++,
    nom: reel?.nom ?? nomStaff(),
    role,
    note: n,
    age: reel?.naissance ? c.annee - reel.naissance : Math.round(entre(32, 62)),
    salaire: Math.round(r.salaire * (n / 15) ** 2 * (marche ? 1.15 : 1) * 10) / 10,
    fin: c.annee + 1 + Math.floor(entre(0, 1.99)),
  };
}

export const NOTE_TAILLE = { grande: 16, moyenne: 13, petite: 11 };

export function staffInitial(c: Carriere): void {
  const base = NOTE_TAILLE[ECONOMIE[c.ecurie].taille];
  c.staff = {};
  // le vrai staff de l'écurie quand on le connaît, des profils générés sinon
  for (const r of ROLES) c.staff[r.id] = creerStaff(c, r.id, base + entre(-2, 2), false, STAFF_REEL[c.ecurie]?.[r.id]);
  renouvelerMarcheStaff(c);
}

export function renouvelerMarcheStaff(c: Carriere): void {
  c.marcheStaff = ROLES.flatMap((r) => [creerStaff(c, r.id, entre(8, 19), true), ...(hasard() < 0.5 ? [creerStaff(c, r.id, entre(8, 17), true)] : [])]);
}

export function salairesStaff(c: Carriere): number {
  return Object.values(c.staff).reduce((s, x) => s + (x?.salaire ?? 0), 0);
}

export function engagerStaff(c: Carriere, id: number): string | null {
  const s = c.marcheStaff.find((x) => x.id === id);
  if (!s) return "Candidat introuvable";
  const ancien = c.staff[s.role];
  if (ancien) ecrire(c, `Indemnité de départ : ${ancien.nom}`, -ancien.salaire * 0.5, "Salaires staff", true);
  c.staff[s.role] = { ...s, fin: c.annee + 2 };
  c.marcheStaff = c.marcheStaff.filter((x) => x !== s);
  poster(c, "Ressources humaines", `${s.nom} nous rejoint`, `${s.nom} devient ${ROLES.find((r) => r.id === s.role)!.nom.toLowerCase()} (note ${s.note}/20, ${m$(s.salaire)}/an).${ancien ? ` ${ancien.nom} quitte l'écurie.` : ""}`);
  return null;
}

// ——— Effets du staff et des pilotes ———

const noteStaff = (c: Carriere, r: Role): number => c.staff[r]?.note ?? 10;

export function facteurRD(c: Carriere, aero: boolean): number {
  const pilotes = mesPilotesIds(c).map((id) => c.pilotes[id]);
  const tech = pilotes.reduce((s, p) => s + p.attrs.technique, 0) / Math.max(1, pilotes.length);
  let f = (0.85 + noteStaff(c, "dt") * 0.01) * (1 + (tech - 13) * 0.01);
  if (aero) f *= 0.88 + noteStaff(c, "aero") * 0.008;
  return f;
}
export function facteurFlop(c: Carriere, aero: boolean): number {
  return aero ? clamp(1 - (noteStaff(c, "aero") - 12) * 0.03, 0.6, 1.3) : 1;
}
export function bruitMeteo(c: Carriere): number {
  return Math.max(1, (20 - noteStaff(c, "stratege")) / 2);
}

export function mesPilotesIds(c: Carriere): string[] {
  return c.alignement[c.ecurie] ?? [];
}

export function attrsCourse(c: Carriere, id: string): AttrCourse {
  const p = c.pilotes[id];
  const a = p.attrs;
  let bonus = 0;
  const siege = mesPilotesIds(c).indexOf(id);
  if (siege >= 0) {
    bonus += (65 - p.moral) * 0.004;
    bonus -= (noteStaff(c, siege === 0 ? "inge1" : "inge2") - 12) * 0.015;
    bonus += retardPilote(c, id); // évolution pas encore montée, pièces de rechange manquantes
    bonus += effetAlchimie(c, id); // complicité avec son ingénieur de course
  }
  return {
    qualif: a.qualif * 5,
    rythme: a.rythme * 5,
    depassement: a.depassement * 5,
    defense: a.defense * 5,
    pneus: a.pneus * 5,
    pluie: a.pluie * 5,
    departs: a.departs * 5,
    regularite: a.regularite * 5,
    bonus,
    moteur: risqueMoteur(unite(c, id)),
    caractere: caractere(c, id),
  };
}

export function standEquipes(c: Carriere): Record<string, { base: number; ratage: number }> {
  const out: Record<string, { base: number; ratage: number }> = {};
  for (const e of ECURIES) {
    const n = noteRival(c, e.id, "meca");
    out[e.id] = { base: 2 + (16 - n) * 0.05, ratage: 0.015 + (20 - n) * 0.004 };
  }
  return out;
}

// ——— Moral ———

export function moralApresCourse(c: Carriere, lignes: { pilote: string; position: number | null; abandon: string | null }[], rangVoiture: number): void {
  const miens = mesPilotesIds(c);
  const attendu = rangVoiture * 2 - 0.5;
  const pos = (id: string) => lignes.find((l) => l.pilote === id);
  for (const id of miens) {
    const p = c.pilotes[id];
    const l = pos(id);
    if (!l) continue;
    let d = l.position ? clamp((attendu - l.position) * 1.2, -6, 6) : l.abandon === "accident" ? -4 : -1;
    const equipier = miens.find((x) => x !== id);
    const le = equipier ? pos(equipier) : undefined;
    if (le && l.position && (!le.position || l.position < le.position)) d += 1.5;
    else if (le && le.position && (!l.position || le.position < l.position)) d -= 1.5;
    if (p.contrat.statut === "n2" && equipier && noteGlobale(p) >= noteGlobale(c.pilotes[equipier]) - 0.5) d -= 0.8;
    if (p.contrat.statut === "n1") d += 0.3;
    d *= 1 - (p.attrs.mental - 10) / 30;
    p.moral = clamp(p.moral + d, 5, 100);
  }
}

export function changerStatut(c: Carriere, id: string, statut: Statut): void {
  const p = c.pilotes[id];
  const avant = p.contrat.statut;
  if (avant === statut) return;
  p.contrat.statut = statut;
  const rang = { n1: 2, egal: 1, n2: 0 };
  p.moral = clamp(p.moral + (rang[statut] - rang[avant]) * 8, 5, 100);
  const equipier = mesPilotesIds(c).find((x) => x !== id);
  if (equipier && statut === "n1" && c.pilotes[equipier].contrat.statut === "n1") changerStatut(c, equipier, "egal");
}

// ——— Mercato ———

export function demandeSalaire(c: Carriere, p: EtatPilote): number {
  const n = noteGlobale(p);
  const age = agePilote(c, p);
  if (age < 22 && n < 15) return 1;
  // Courbe en puissance : progressive dans le milieu de grille, haute au sommet
  // sans exploser à la moindre décimale (l'exponentielle précédente faisait
  // s'effondrer les salaires dès qu'on descendait sous 18/20).
  const base = 0.7 * Math.pow(Math.max(0, n - 14), 2.5);
  return Math.round(Math.max(0.8, base) * 2) / 2;
}

export function indemnite(c: Carriere, p: EtatPilote): number {
  if (!p.contrat.ecurie || p.contrat.ecurie === c.ecurie || p.contrat.fin <= c.annee) return 0;
  return Math.round(p.contrat.salaire * (p.contrat.fin - c.annee) * 0.7 * 10) / 10;
}

export function faireOffre(c: Carriere, pilote: string, salaire: number, annees: number, statut: Statut, remplace: string | null): string | null {
  const p = c.pilotes[pilote];
  if (!p || p.retraite) return "Pilote introuvable";
  if (c.offresPilotes.some((o) => o.pilote === pilote)) return "Une offre est déjà en attente pour ce pilote";
  if (c.precontrats.some((x) => x.pilote === pilote)) return "Il a déjà signé chez nous pour l'an prochain";
  const notre = p.contrat.ecurie === c.ecurie;
  if (!notre && !remplace) return "Choisis le pilote qu'il remplacera";
  if (!notre && c.precontrats.some((x) => x.remplace === remplace)) return "Ce baquet est déjà promis pour l'an prochain";
  const ind = indemnite(c, p);
  if (ind > 0 && c.tresorerie < ind) return `Il faut ${m$(ind)} pour racheter son contrat`;
  if (!notre && !aLaLicence(p)) return `${identite(pilote).nom} n'a pas de super licence (${pointsSL(p)}/40 points) : il ne peut pas courir en F1`;
  c.offresPilotes.push({ id: c.prochainId++, pilote, salaire, annees, statut, remplace, reponseLe: ajouterJours(c.date, 6) });
  return null;
}

function rangDe(ecurie: string | null, rangs: Record<string, number>): number {
  return ecurie ? rangs[ecurie] ?? 11 : 12;
}

function scoreOffre(c: Carriere, o: OffrePilote, rangs: Record<string, number>): number {
  const p = c.pilotes[o.pilote];
  const age = agePilote(c, p);
  const notre = p.contrat.ecurie === c.ecurie;
  let s = 50;
  if (!notre) s += (rangDe(p.contrat.ecurie, rangs) - rangs[c.ecurie]) * 3;
  else s += p.moral > 60 ? 8 : p.moral < 35 ? -10 : 0;
  s += (o.salaire / Math.max(0.5, demandeSalaire(c, p)) - 1) * 70;
  const equipier = mesPilotesIds(c).find((x) => x !== o.pilote && x !== o.remplace);
  const fort = equipier ? noteGlobale(p) >= noteGlobale(c.pilotes[equipier]) - 1 : true;
  s += o.statut === "n1" ? 10 : o.statut === "n2" ? (fort ? -12 : -3) : 0;
  s += age < 25 ? (o.annees - 1) * 2 : age > 34 ? (1 - o.annees) * 3 : 0;
  if (!p.contrat.ecurie) s += 12; // sans volant : il saute sur l'occasion
  s += (noteStaff(c, "sportif") - 12) * 0.8; // un bon directeur sportif négocie mieux
  if (!notre) s += bonusNegociation(c, o.pilote, rangs[c.ecurie]);
  else s += agentDe(o.pilote) === "coriace" ? -5 : agentDe(o.pilote) === "conciliant" ? 3 : 0;
  return s + (hasard() - 0.5) * 12;
}

function repondre(c: Carriere, o: OffrePilote, rangs: Record<string, number>): void {
  const p = c.pilotes[o.pilote];
  const nom = identite(o.pilote).nom;
  const s = o.contre ? 100 : scoreOffre(c, o, rangs);
  if (s >= 55) return accepter(c, o);
  if (s >= 40) {
    const salaire = Math.round(o.salaire * (1 + (55 - s) / 50) * facteurContre(o.pilote) * 2) / 2 + 0.5;
    const contre: OffrePilote = { ...o, id: c.prochainId++, salaire, contre: true, reponseLe: "9999-12-31" };
    c.offresPilotes.push(contre);
    poster(c, `Agent de ${nom}`, `${nom} : contre-proposition`, `Mon client est intéressé, mais il demande ${m$(salaire)} par an (au lieu de ${m$(o.salaire)}) pour ${o.annees} an${o.annees > 1 ? "s" : ""}, statut « ${STATUTS[o.statut]} ».`, {
      important: true,
      actions: [
        { label: `Accepter à ${m$(salaire)}`, code: `contre:${contre.id}:oui` },
        { label: "Refuser", code: `contre:${contre.id}:non` },
      ],
    });
    return;
  }
  poster(c, `Agent de ${nom}`, `${nom} refuse notre offre`, `Merci pour votre offre, mais ${nom} ne donnera pas suite.${p.contrat.ecurie && p.contrat.ecurie !== c.ecurie ? " Il préfère rester où il est." : ""}`, { important: true });
}

export function repondreContre(c: Carriere, id: number, oui: boolean): void {
  const o = c.offresPilotes.find((x) => x.id === id);
  if (!o) return;
  c.offresPilotes = c.offresPilotes.filter((x) => x !== o);
  if (oui) accepter(c, o);
}

function accepter(c: Carriere, o: OffrePilote): void {
  const p = c.pilotes[o.pilote];
  const nom = identite(o.pilote).nom;
  const ind = indemnite(c, p);
  if (ind > 0 && c.tresorerie < ind) {
    poster(c, "Direction financière", `Transfert de ${nom} impossible`, `Il faudrait ${m$(ind)} pour racheter son contrat, nous ne les avons pas.`, { important: true });
    return;
  }
  // prolongation d'un de nos pilotes
  if (p.contrat.ecurie === c.ecurie) {
    const avant = p.contrat.statut;
    p.contrat = { ecurie: c.ecurie, salaire: o.salaire, fin: c.annee + o.annees, statut: avant };
    changerStatut(c, o.pilote, o.statut);
    p.moral = clamp(p.moral + 8, 5, 100);
    poster(c, "Ressources humaines", `${nom} prolonge`, `${nom} a signé jusqu'à fin ${p.contrat.fin} pour ${m$(o.salaire)} par an.`, { important: true });
    return;
  }
  const remplace = o.remplace!;
  // pilote libre : il arrive tout de suite
  if (!p.contrat.ecurie) {
    const parti = c.pilotes[remplace];
    const reste = parti.contrat.salaire * 0.5;
    ecrire(c, `Indemnité de départ : ${identite(remplace).nom}`, -reste, "Salaires pilotes", false);
    parti.contrat = { ecurie: null, salaire: parti.contrat.salaire, fin: c.annee, statut: "egal" };
    parti.moral = 50;
    const siege = c.alignement[c.ecurie].indexOf(remplace);
    c.alignement[c.ecurie][siege] = o.pilote;
    p.contrat = { ecurie: c.ecurie, salaire: o.salaire, fin: c.annee + o.annees - 1, statut: o.statut };
    p.academie = false;
    c.academie = c.academie.filter((x) => x !== o.pilote);
    p.moral = 75;
    const clauses = signature(c, o.pilote, rangsActuels(c)[c.ecurie]);
    poster(c, "Ressources humaines", `${nom} rejoint l'écurie`, `${nom} prend le volant de ${identite(remplace).nom} dès le prochain Grand Prix (${m$(o.salaire)}/an jusqu'à fin ${p.contrat.fin}). ${identite(remplace).nom} quitte l'écurie avec une indemnité de ${m$(reste)}.${clauses}`, { important: true });
    return;
  }
  // pilote sous contrat ailleurs : il arrive la saison prochaine
  if (ind > 0) ecrire(c, `Rachat du contrat de ${nom}`, -ind, "Transferts", false);
  c.precontrats.push({ pilote: o.pilote, salaire: o.salaire, fin: c.annee + o.annees, statut: o.statut, remplace });
  const clauses = signature(c, o.pilote, rangsActuels(c)[c.ecurie]);
  poster(c, "Ressources humaines", `${nom} signe pour ${c.annee + 1}`, `Accord trouvé : ${nom} rejoindra l'écurie en ${c.annee + 1} à la place de ${identite(remplace).nom} (${m$(o.salaire)}/an jusqu'à fin ${c.annee + o.annees}).${ind ? ` Rachat de contrat payé : ${m$(ind)}.` : ""}${clauses}`, { important: true });
}

// ——— Académie ———

export const PLACES_ACADEMIE = 3;
export const COUT_ACADEMIE = 0.6; // M$ par an et par jeune

export function recruterJeune(c: Carriere, id: string): string | null {
  const p = c.pilotes[id];
  if (!p || p.contrat.ecurie || p.academie) return "Ce pilote n'est pas disponible";
  if (c.academie.length >= PLACES_ACADEMIE) return "L'académie est pleine";
  p.academie = true;
  c.academie.push(id);
  return null;
}
export function libererJeune(c: Carriere, id: string): void {
  const p = c.pilotes[id];
  if (p) p.academie = false;
  c.academie = c.academie.filter((x) => x !== id);
}

// ——— Semaine ———

export function semainePersonnel(c: Carriere, f: number, rangs: Record<string, number>): void {
  for (const o of [...c.offresPilotes]) {
    if (o.contre || o.reponseLe > c.date) continue;
    c.offresPilotes = c.offresPilotes.filter((x) => x !== o);
    repondre(c, o, rangs);
  }
  // les jeunes de l'académie progressent
  for (const id of c.academie) progresser(c.pilotes[id], f * 0.04 * (0.8 + noteStaff(c, "sportif") / 50));
  // fin de contrat en vue
  if (c.gpIndex >= 14 && !c.alerteContrats) {
    const fins = mesPilotesIds(c).filter((id) => c.pilotes[id].contrat.fin <= c.annee && !c.precontrats.some((x) => x.remplace === id));
    if (fins.length) {
      c.alerteContrats = true;
      poster(c, "Ressources humaines", "Contrats en fin de saison", `Le contrat de ${fins.map((id) => identite(id).nom).join(" et de ")} se termine en fin de saison. Sans prolongation, il partira. Va dans Écurie > Pilotes pour lui faire une offre, ou recrute un remplaçant au mercato.`, { important: true });
    }
  }
  if (hasard() < 0.03 * f) {
    const r = choisir(ROLES);
    c.marcheStaff.push(creerStaff(c, r.id, entre(10, 19), true));
    if (c.marcheStaff.length > 14) c.marcheStaff.shift();
  }
}

function progresser(p: EtatPilote, pas: number): void {
  const n = noteGlobale(p);
  if (n >= p.potentiel) return;
  for (const a of ATTRS) p.attrs[a.id] = clamp(p.attrs[a.id] + pas * entre(0, 2) * Math.min(1, (p.potentiel - n) / 2), 1, 20);
}

// ——— Fin de saison : contrats, retraites, progression, mercato des rivaux ———

let compteurJeunes = 0;
export function creerJeune(c: Carriere): EtatPilote {
  const id = `jeune-${c.annee}-${++compteurJeunes}-${Math.floor(hasard() * 1e6)}`;
  const nom = `${choisir(PRENOMS)} ${choisir(NOMS)}`;
  const pays = choisir(["🇫🇷", "🇬🇧", "🇮🇹", "🇩🇪", "🇪🇸", "🇧🇷", "🇳🇱", "🇯🇵", "🇺🇸", "🇦🇺", "🇨🇦", "🇲🇽"]);
  const talent = entre(66, 76);
  const identite: Pilote = { id, nom, code: nom.split(" ")[1].slice(0, 3).toUpperCase(), numero: 50 + Math.floor(hasard() * 49), pays, talent, regularite: entre(64, 76) };
  PILOTE_PAR_ID.set(id, identite);
  const etat: EtatPilote = {
    id,
    naissance: c.annee + 1 - Math.round(entre(17, 20)),
    attrs: attrsDepuis(talent, identite.regularite),
    potentiel: 0,
    moral: 70,
    contrat: { ecurie: null, salaire: 1, fin: c.annee, statut: "egal" },
    identite,
  };
  etat.potentiel = clamp(noteGlobale(etat) + entre(2, 6), 1, 19.5);
  return etat;
}

export function personnelFinDeSaison(c: Carriere, rangs: Record<string, number>): string[] {
  const nouvelles: string[] = [];
  const annee = c.annee;
  const tous = Object.values(c.pilotes);
  const signes = new Set(c.precontrats.map((x) => x.pilote));

  // 1. nos pré-contrats prennent effet
  for (const pc of c.precontrats) {
    const p = c.pilotes[pc.pilote];
    const ancienne = p.contrat.ecurie;
    if (ancienne && ancienne !== c.ecurie) c.alignement[ancienne] = c.alignement[ancienne].map((x) => (x === pc.pilote ? "" : x));
    const parti = c.pilotes[pc.remplace];
    parti.contrat = { ...parti.contrat, ecurie: null, fin: annee };
    const siege = c.alignement[c.ecurie].indexOf(pc.remplace);
    c.alignement[c.ecurie][siege >= 0 ? siege : 0] = pc.pilote;
    p.contrat = { ecurie: c.ecurie, salaire: pc.salaire, fin: pc.fin, statut: pc.statut };
    p.academie = false;
    c.academie = c.academie.filter((x) => x !== pc.pilote);
    nouvelles.push(`${identite(pc.pilote).nom} arrive chez nous à la place de ${identite(pc.remplace).nom}.`);
  }
  c.precontrats = [];

  // 2. contrats qui se terminent
  for (const p of tous) {
    const e = p.contrat.ecurie;
    if (!e || p.contrat.fin > annee || signes.has(p.id)) continue;
    const n = noteGlobale(p);
    const age = agePilote(c, p) + 1;
    const garde = e !== c.ecurie && age < 39 && (n >= 16 || (n >= 13 && hasard() < 0.65));
    if (garde) p.contrat = { ...p.contrat, fin: annee + 1 + Math.floor(entre(0, 1.99)), salaire: Math.max(p.contrat.salaire, demandeSalaire(c, p)) };
    else {
      c.alignement[e] = c.alignement[e].map((x) => (x === p.id ? "" : x));
      p.contrat = { ...p.contrat, ecurie: null };
      if (e === c.ecurie) nouvelles.push(`${identite(p.id).nom} quitte l'écurie : son contrat est terminé.`);
    }
  }

  // 3. retraites et progression
  for (const p of tous) {
    const age = agePilote(c, p) + 1;
    if (!p.contrat.ecurie && !p.academie && !p.retraite && (age >= 41 || (age >= 35 && hasard() < 0.35))) {
      p.retraite = true;
      if (noteGlobale(p) >= 15) poster(c, "Rumeurs du paddock", `${identite(p.id).nom} prend sa retraite`, `À ${age} ans, ${identite(p.id).nom} raccroche le casque.`);
      continue;
    }
    if (p.retraite) continue;
    if (age <= 24) progresser(p, 0.6);
    else if (age >= 34) for (const a of ATTRS) p.attrs[a.id] = clamp(p.attrs[a.id] - entre(0, age >= 37 ? 1 : 0.5) * (a.id === "technique" || a.id === "mental" ? 0.3 : 1), 1, 20);
    else for (const a of ATTRS) p.attrs[a.id] = clamp(p.attrs[a.id] + entre(-0.3, 0.3), 1, 20);
    p.potentiel = Math.max(p.potentiel, noteGlobale(p));
    p.moral = clamp(p.moral * 0.5 + 35, 5, 100);
  }

  // 4. nouveaux jeunes
  for (let i = 0; i < 4; i++) {
    const j = creerJeune(c);
    c.pilotes[j.id] = j;
  }

  // 5. les rivaux complètent leurs baquets (les mieux classés choisissent d'abord)
  const libres = () =>
    Object.values(c.pilotes)
      .filter((p) => !p.retraite && !p.contrat.ecurie && !p.academie && aLaLicence(p))
      .sort((a, b) => noteGlobale(b) - noteGlobale(a));
  const ordre = [...ECURIES].sort((a, b) => rangs[a.id] - rangs[b.id]);
  for (const e of ordre) {
    if (e.id === c.ecurie) continue;
    c.alignement[e.id] = c.alignement[e.id].map((x) => {
      if (x) return x;
      const choix = libres()[Math.floor(hasard() * 2)] ?? libres()[0];
      choix.contrat = { ecurie: e.id, salaire: demandeSalaire(c, choix), fin: annee + 1 + Math.floor(entre(0, 2.99)), statut: "egal" };
      poster(c, "Mercato", `${identite(choix.id).nom} signe chez ${e.nom}`, `${e.nom} annonce l'arrivée de ${identite(choix.id).nom} pour la saison ${annee + 1}.`);
      return choix.id;
    });
  }
  // 6. notre baquet vide : la direction recrute en urgence
  c.alignement[c.ecurie] = c.alignement[c.ecurie].map((x) => {
    if (x) return x;
    const choix = c.academie.map((id) => c.pilotes[id]).filter(aLaLicence).sort((a, b) => noteGlobale(b) - noteGlobale(a))[0] ?? libres()[0];
    choix.academie = false;
    c.academie = c.academie.filter((id) => id !== choix.id);
    choix.contrat = { ecurie: c.ecurie, salaire: demandeSalaire(c, choix), fin: annee + 1, statut: "egal" };
    nouvelles.push(`Baquet vide : la direction a engagé ${identite(choix.id).nom} pour une saison.`);
    return choix.id;
  });

  // 7. staff : contrats prolongés, nouveau marché
  for (const s of Object.values(c.staff)) if (s && s.fin <= annee) s.fin = annee + 2;
  renouvelerMarcheStaff(c);
  c.alerteContrats = false;
  return nouvelles;
}

export function salairePilotes(c: Carriere): number {
  return mesPilotesIds(c).reduce((s, id) => s + c.pilotes[id].contrat.salaire, 0);
}
