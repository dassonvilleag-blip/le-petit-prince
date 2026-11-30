// Écurie F1 — la carrière : le temps qui passe (semaine après semaine jusqu'au
// Grand Prix suivant), les messages, les résultats et les classements.
// L'usine (usine.ts) et l'argent (argent.ts) branchent leur logique ici.

import { CALENDRIER, ECONOMIE, ECURIES, MOTORISTES, PILOTE_PAR_ID, SAISON, type GrandPrix, type Piece, type Role } from "./data.ts";
import type { Ligne, OptionsCourse } from "./sim.ts";
import { MOIS, ajouterJours, hasard, joursEntre, minuscule, poster } from "./outils.ts";
import { completerStaff, repondreRetenir, semaineStaff, staffRivauxInitial, type Arrivee } from "./staff.ts";
import { repondreDemande, semaineDelegation, type Demande, type Tache } from "./delegation.ts";
import { accidentProduction, initProduction, nettoyerRetards } from "./production.ts";
import { apresCourseMoteurs, changementsMoteur, nouvelleSaisonMoteurs, permisApresCourse, restaurerRivaux, type Unite } from "./reglement.ts";
import { blessureApresAccident, composerSeries, finAbsence, finSaisonJeunes, initJeunes, mancheJeunes, rappelEL1, semaineJeunes, verifierAbsences, type Juniors, type Mission } from "./jeunes.ts";
import { repondreGuide, semaineGuide } from "./guide.ts";
import { heuresParSemaine, nouvellesVoitures, perfEquipe, perfPour, piecesInitiales, semaineUsine, type Ambition, type Installation } from "./usine.ts";
import {
  attrsCourse,
  creerPilotes,
  enregistrerIdentites,
  moralApresCourse,
  personnelFinDeSaison,
  repondreContre,
  semainePersonnel,
  staffInitial,
  standEquipes,
  type EtatPilote,
  type OffrePilote,
  type PreContrat,
  type Staff,
} from "./equipe.ts";
import { confianceInitiale, directeursInitiaux, directionApresCourse, directionFinDeSaison, directionSemaine, fixerObjectif, patron, profil, repondrePoste, type Objectif } from "./direction.ts";
import { BASE } from "./monde.ts";
import { argentApresCourse, argentFinDeSaison, finDeMois, repondreSponsor, semaineArgent, sponsorsInitiaux } from "./argent.ts";
import { initEssais, lancerEssais, revelerCaches, type Essais } from "./brouillard.ts";
import { enquetesApresCourse, enquetesFinDeSaison, initEnquetes, penalitePoints, repondreAudit, repondreDonnees, repondreFuite, type Enquetes } from "./enquetes.ts";
import { alchimieApresCourse, initAlchimie, type Alchimie } from "./alchimie.ts";
import type { Telemetrie } from "./telemetrie.ts";
import { radioApresCourse, repondreRefus } from "./radio.ts";
import { appliquerPaddock, initPaddock, paddockFinDeSaison, type Paddock } from "./paddock.ts";
import { genererDocumentaire, type Episode } from "./documentaire.ts";
import { initRecords, recordsApresCourse, type Records } from "./records.ts";
import { initMarche, marcheApresCourse, repondreTension, type Marche } from "./marche.ts";
import { initPolitique, politiqueApresCourse, politiqueFinDeSaison, repondreReclamation, repondreVote, type Politique } from "./politique.ts";

export const CLE = "ecurie-f1:carriere";

export interface ResultatGP {
  gp: string;
  pole: string;
  record: string | null;
  lignes: { pilote: string; ecurie: string; position: number | null; points: number }[];
  sprint?: { pilote: string; ecurie: string; position: number | null; points: number }[];
}

export interface Stats {
  courses: number;
  victoires: number;
  podiums: number;
  poles: number;
  points: number;
  titresPilotes: number;
  titresConstructeurs: number;
  saisons: number;
}
const STATS_VIDES: Stats = { courses: 0, victoires: 0, podiums: 0, poles: 0, points: 0, titresPilotes: 0, titresConstructeurs: 0, saisons: 0 };

export interface Saison {
  annee: number;
  champion: string;
  championEcurie: string;
  rangEcurie: number;
  pointsEcurie: number;
  doc?: Episode[]; // le documentaire de la saison
}

export interface Message {
  id: number;
  date: string;
  de: string;
  sujet: string;
  corps: string;
  lu: boolean;
  important: boolean;
  actions?: { label: string; code: string }[];
  fait?: string; // réponse donnée (ou « offre expirée »)
}

export interface Projet {
  id: number;
  piece: Piece;
  ambition: Ambition;
  progression: number; // 0 → 1
  debut: string;
}

export interface Ecriture {
  date: string;
  libelle: string;
  montant: number; // M$, négatif = dépense
  categorie: string;
  plafond: boolean; // compte dans le plafond budgétaire
}

export interface ContratSponsor {
  id: number;
  nom: string;
  secteur: string;
  principal: boolean;
  valeur: number; // M$ par an
  objectif: { type: "rang"; rang: number } | { type: "podiums"; n: number } | { type: "points"; n: number };
  bonusPodium: number;
  satisfaction: number; // 0-100
  fin: number; // dernière saison du contrat
  expire?: string; // pour une offre : date limite de réponse
  alerte?: boolean;
}

export interface Carriere {
  v: 2;
  ecurie: string;
  annee: number;
  gpIndex: number; // prochain Grand Prix à courir
  graine: number;
  resultats: ResultatGP[];
  palmares: Saison[];
  date: string;
  prochainId: number;
  messages: Message[];
  // usine
  pieces: Record<string, Record<Piece, number>>; // toutes les écuries
  moteurs: Record<string, { puissance: number; fiabilite: number }>;
  projets: Projet[];
  heures: number; // heures de soufflerie disponibles
  effortFutur: number; // part des ressources sur la voiture de l'an prochain
  futur: Record<string, number>;
  installations: Record<Installation, number>;
  chantier: { type: Installation; reste: number } | null;
  // argent
  tresorerie: number;
  depensesPlafond: number;
  journal: Ecriture[];
  sponsors: ContratSponsor[];
  offres: ContratSponsor[];
  rangPrecedent: number;
  rangsPrecedents: Record<string, number>;
  alertePlafond: boolean;
  alerteTresorerie: boolean;
  podiumsSaison: number;
  // personnel
  pilotes: Record<string, EtatPilote>;
  alignement: Record<string, string[]>; // écurie → [voiture 1, voiture 2]
  staff: Partial<Record<Role, Staff>>;
  marcheStaff: Staff[];
  offresPilotes: OffrePilote[];
  precontrats: PreContrat[];
  academie: string[];
  alerteContrats: boolean;
  // direction
  confiance: number; // 0-100, confiance du propriétaire
  reputation: number; // 0-100, réputation du team principal
  objectifRang: number;
  objectifs: Objectif[];
  alerteGarder?: boolean;
  annonce: "victoire" | "podium" | "points" | null; // promesse faite à la presse
  presseVues?: string[]; // sujets de presse récents (évite les redites)
  guide?: number; // ancien guide par messages (carrières commencées avant le didacticiel)
  tuto?: { actif: boolean; vus: string[] }; // didacticiel : suivi ou non, chapitres déjà vus
  licencie: boolean;
  stats: Stats;
  // le monde
  joueur: Joueur;
  base: string; // version de la base de données au début de la carrière
  directeurs: Record<string, { nom: string; depuis: number; credit: number }>; // team principal de chaque écurie
  tpLibres: string[]; // team principals sans poste
  vacances?: string[]; // écuries qui viennent de limoger leur patron
  // staff des rivaux, débauchages, délégation
  staffRivaux: Record<string, Partial<Record<Role, Staff>>>;
  staffArrivees: Arrivee[]; // recrues en préavis
  tentatives: number[]; // staff qui a refusé nos avances cette saison
  delegation?: Partial<Record<Tache, boolean>>;
  demandes?: Demande[];
  journalDeleg?: string[];
  moisRapport?: string;
  contratsVus?: string[];
  // la filière des jeunes
  juniors: Juniors;
  connaissance: Record<string, number>; // ce qu'on sait du vrai potentiel (0-100)
  mission?: Mission;
  reserviste: string | null;
  absence: { titulaire: string; remplacant: string; jusqua: number; academie: boolean } | null;
  blessure?: { pilote: string; duree: number } | null;
  absenceVue?: string;
  fp1: number; // séances d'EL1 confiées à des débutants cette saison
  // règlement sportif
  unites?: Record<string, Unite>;
  compteurCourses?: number;
  suspensions?: string[];
  remplacementsRivaux?: { ecurie: string; titulaire: string; remplacant: string }[];
  // production
  cfd?: number; // unités de simulation numérique disponibles
  rechanges?: { aileron: number; fond: number };
  retards?: { pilote: string; secondes: number; jusqua: number; raison: string }[];
  packAchete?: number; // saison où le pack du partenaire a été acheté
  // brouillard de performance (essais d'hiver, hiérarchie floue en début de saison)
  essais?: Essais;
  // politique de la F1 (Commission, zones grises, réclamations, directives)
  politique?: Politique;
  // enquêtes de la FIA (audit du plafond, espionnage)
  enquetes?: Enquetes;
  // marché des pilotes : clauses de sortie, rivalité entre équipiers
  marche?: Marche;
  // complicité pilote – ingénieur de course
  alchimie?: Alchimie;
  // télémétrie du dernier Grand Prix
  telemetrie?: Telemetrie;
  // paddock vivant : rachats, motoristes, reconversions
  paddock?: Paddock;
  // records de la F1 (base réelle, battables)
  records?: Records;
}

export interface Joueur {
  nom: string;
  pays: string;
}
export const JOUEUR_DEFAUT: Joueur = { nom: "Toi", pays: "🇫🇷" };

// ——— Création, sauvegarde ———

function rangsInitiaux(): Record<string, number> {
  const tri = [...ECURIES].sort((a, b) => b.voiture - a.voiture);
  return Object.fromEntries(tri.map((e, i) => [e.id, i + 1]));
}

export function nouvelleCarriere(ecurie: string, joueur: Joueur = JOUEUR_DEFAUT): Carriere {
  appliquerPaddock(); // repartir du monde de base (écuries, patrons, tailles)
  const rangs = rangsInitiaux();
  const eco = ECONOMIE[ecurie];
  const c: Carriere = {
    v: 2,
    ecurie,
    annee: SAISON,
    gpIndex: 0,
    graine: Math.floor(hasard() * 1e9),
    resultats: [],
    palmares: [],
    date: `${SAISON}-01-12`,
    prochainId: 1,
    messages: [],
    pieces: piecesInitiales(),
    moteurs: Object.fromEntries(Object.entries(MOTORISTES).map(([k, m]) => [k, { puissance: m.puissance, fiabilite: m.fiabilite }])),
    projets: [],
    heures: 0,
    effortFutur: 0,
    futur: {},
    installations: { ...eco.installations },
    chantier: null,
    tresorerie: eco.tresorerie,
    depensesPlafond: 0,
    journal: [],
    sponsors: [],
    offres: [],
    rangPrecedent: rangs[ecurie],
    rangsPrecedents: rangs,
    alertePlafond: false,
    alerteTresorerie: false,
    podiumsSaison: 0,
    pilotes: {},
    alignement: {},
    staff: {},
    marcheStaff: [],
    offresPilotes: [],
    precontrats: [],
    academie: [],
    alerteContrats: false,
    confiance: confianceInitiale(),
    reputation: 50,
    objectifRang: rangs[ecurie],
    annonce: null,
    licencie: false,
    stats: { ...STATS_VIDES },
    joueur: { ...joueur },
    base: BASE.version,
    objectifs: [],
    directeurs: {},
    tpLibres: [],
    staffRivaux: {},
    staffArrivees: [],
    tentatives: [],
    juniors: { F2: [], F3: [], points: {}, victoires: {} },
    connaissance: {},
    reserviste: null,
    absence: null,
    fp1: 0,
  };
  fixerObjectif(c);
  directeursInitiaux(c);
  initialiserPersonnel(c);
  staffRivauxInitial(c);
  initJeunes(c);
  c.heures = heuresParSemaine(rangs[ecurie]) * 3;
  initProduction(c);
  sponsorsInitiaux(c, rangs[ecurie]);
  initEssais(c);
  initPolitique(c);
  initEnquetes(c);
  initMarche(c);
  initAlchimie(c);
  initPaddock(c);
  initRecords(c);
  messagesDeBienvenue(c);
  return c;
}

function initialiserPersonnel(c: Carriere): void {
  c.pilotes = creerPilotes(c.annee);
  c.alignement = Object.fromEntries(ECURIES.map((e) => [e.id, [...e.pilotes]]));
  staffInitial(c);
}

function messagesDeBienvenue(c: Carriere): void {
  const e = ECURIES.find((x) => x.id === c.ecurie)!;
  const r = c.rangPrecedent;
  poster(
    c,
    "Direction technique",
    "L'usine attend tes ordres",
    `Bienvenue à l'usine. La voiture est découpée en six grandes pièces : ailerons avant et arrière, fond plat, châssis, suspension et refroidissement. Chaque projet de R&D coûte de l'argent, prend des semaines et peut rater.\nLes pièces aéro consomment des heures de soufflerie : la FIA en donne moins aux écuries de tête qu'à celles du fond.\nLes rivaux développent aussi leur voiture. Si on ne fait rien, on recule.`,
    { important: true },
  );
  poster(
    c,
    "Direction financière",
    "Le budget de la saison",
    `Trésorerie de départ : ${c.tresorerie} M$. Le plafond budgétaire de la FIA est de 215 M$ : salaires du personnel, R&D, logistique et réparations comptent dedans. Les salaires des pilotes et les travaux dans les installations n'y comptent pas.\nChaque fin de mois, les sponsors et les primes de la FOM nous versent leur part.`,
  );
  poster(
    c,
    patron(c),
    `Bienvenue chez ${e.nom}`,
    `${c.joueur.nom === JOUEUR_DEFAUT.nom ? "Te" : `${c.joueur.nom}, te`} voilà team principal de ${e.nom}. Je suis ${profil(c.ecurie).patron}, ${minuscule(profil(c.ecurie).titrePatron)} : c'est à moi que tu rends des comptes.
« ${profil(c.ecurie).devise} »
On a fini P${r} chez les constructeurs l'an dernier. Tes objectifs pour cette saison :
${c.objectifs.map((o) => `• ${o.texte}`).join("\n")}
Je te jugerai sur l'ensemble, pas seulement sur le classement. Le premier Grand Prix est en Australie le 8 mars.`,
    { important: true },
  );
}

export function charger(): Carriere | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const c = JSON.parse(brut) as Carriere | (Omit<Carriere, "v"> & { v: 1 });
    if (!ECURIES.some((e) => e.id === c.ecurie)) return null;
    if (c.v === 2) {
      initPaddock(c);
      appliquerPaddock(c);
      if (!c.pilotes) {
        // sauvegarde de l'étape A : on ajoute le personnel
        Object.assign(c, { offresPilotes: [], precontrats: [], academie: [], alerteContrats: false, marcheStaff: [], staff: {} });
        initialiserPersonnel(c);
      }
      if (c.confiance === undefined) {
        Object.assign(c, { confiance: 60, reputation: 50, annonce: null, licencie: false });
        fixerObjectif(c);
      }
      if (!c.stats) c.stats = { ...STATS_VIDES };
      if (!c.joueur) {
        // sauvegarde d'avant la base du monde réel
        c.joueur = { ...JOUEUR_DEFAUT };
        c.base = "2026.0";
        directeursInitiaux(c);
      }
      if (!c.objectifs) fixerObjectif(c);
      completerStaff(c);
      if (!c.juniors) initJeunes(c);
      initProduction(c);
      if (!c.essais) {
        const encours = c.gpIndex > 0 || c.resultats.length > 0;
        initEssais(c, encours, encours && c.resultats.length >= 3);
      }
      initPolitique(c);
      initEnquetes(c);
      initAlchimie(c);
      initRecords(c);
      enregistrerIdentites(c);
      return c;
    }
    if (c.v === 1) return migrerV1(c);
    return null;
  } catch {
    return null;
  }
}

function migrerV1(vieille: { ecurie: string; annee: number; gpIndex: number; graine: number; resultats: ResultatGP[]; palmares: Saison[] }): Carriere {
  const c = nouvelleCarriere(vieille.ecurie);
  c.annee = vieille.annee;
  c.gpIndex = vieille.gpIndex;
  c.graine = vieille.graine;
  c.resultats = vieille.resultats;
  c.palmares = vieille.palmares;
  c.date = c.gpIndex > 0 ? ajouterJours(dateGP(c, c.gpIndex - 1), 1) : `${c.annee}-01-12`;
  c.podiumsSaison = c.resultats.reduce((s, r) => s + r.lignes.filter((l) => l.ecurie === c.ecurie && l.position !== null && l.position <= 3).length, 0);
  sauver(c);
  return c;
}

export function sauver(c: Carriere): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(c));
  } catch {
    // stockage indisponible (navigation privée…) : la partie reste en mémoire
  }
}

export function effacer(): void {
  try {
    localStorage.removeItem(CLE);
  } catch {
    // rien
  }
}

// Graine propre à un Grand Prix, stable si on recharge la page.
export function graineGP(c: Carriere, salt = 0): number {
  return (c.graine + c.annee * 7919 + c.gpIndex * 104729 + salt * 15485863) >>> 0;
}

// ——— Le temps ———

export function dateGP(c: Carriere, i: number): string {
  // même jour de la semaine que le calendrier 2026, au plus près de la même date
  const ref = CALENDRIER[i].date;
  const brut = `${c.annee}${ref.slice(4)}`;
  const jour = (iso: string) => new Date(iso + "T00:00:00Z").getUTCDay();
  const d = (((jour(ref) - jour(brut)) % 7) + 7) % 7;
  return ajouterJours(brut, d > 3 ? d - 7 : d);
}
export function vendrediGP(c: Carriere): string {
  return ajouterJours(dateGP(c, c.gpIndex), -2);
}

export function rangsActuels(c: Carriere): Record<string, number> {
  if (c.resultats.length < 3) return c.rangsPrecedents;
  return Object.fromEntries(classementEcuries(c).map((r, i) => [r.ecurie, i + 1]));
}


function avancerJours(c: Carriere, n: number): void {
  const moisAvant = c.date.slice(0, 7);
  c.date = ajouterJours(c.date, n);
  const f = n / 7;
  const rangs = rangsActuels(c);
  semaineUsine(c, f, rangs);
  semaineArgent(c, f, rangs[c.ecurie]);
  semainePersonnel(c, f, rangs);
  semaineStaff(c, f, rangs);
  semaineDelegation(c);
  semaineJeunes(c, f);
  directionSemaine(c, f);
  semaineGuide(c);
  if (c.date.slice(0, 7) !== moisAvant) finDeMois(c, MOIS[Number(moisAvant.slice(5, 7)) - 1]);
}

export type Arret = "gp" | "message" | "fin";

// Fait avancer le temps jusqu'au vendredi du prochain Grand Prix, en s'arrêtant
// dès qu'un message important arrive (comme le bouton « Continuer » de FM).
export function continuer(c: Carriere): Arret {
  if (c.licencie) return "message";
  if (saisonFinie(c)) return "fin";
  if (c.essais && !c.essais.fait && c.gpIndex === 0) {
    lancerEssais(c);
    sauver(c);
    return "message";
  }
  const cible = vendrediGP(c);
  for (let garde = 0; garde < 80 && c.date < cible; garde++) {
    const dernier = c.messages[0]?.id ?? 0;
    avancerJours(c, Math.min(7, joursEntre(c.date, cible)));
    if (c.messages.some((m) => m.id > dernier && m.important)) {
      sauver(c);
      return "message";
    }
  }
  verifierAbsences(c);
  rappelEL1(c);
  sauver(c);
  return "gp";
}

export function auWeekEnd(c: Carriere): boolean {
  return !saisonFinie(c) && c.date >= vendrediGP(c);
}

export function agir(c: Carriere, idMessage: number, code: string): void {
  const m = c.messages.find((x) => x.id === idMessage);
  if (!m || m.fait) return;
  m.lu = true;
  const [type, id, choix] = code.split(":");
  if (type === "sponsor") repondreSponsor(c, Number(id), choix === "oui");
  if (type === "contre") repondreContre(c, Number(id), choix === "oui");
  if (type === "poste") repondrePoste(c, id, choix === "oui");
  if (type === "guide") repondreGuide(c, choix === "oui");
  if (type === "deleg") m.fait = repondreDemande(c, Number(id), choix === "oui");
  if (type === "retenir") m.fait = repondreRetenir(c, id, choix === "oui");
  if (type === "vote") repondreVote(c, id, choix === "oui");
  if (type === "reclam") m.fait = repondreReclamation(c, id, choix);
  if (type === "audit") m.fait = repondreAudit(c, choix === "oui");
  if (type === "donnees") m.fait = repondreDonnees(c, id, choix);
  if (type === "fuite") m.fait = repondreFuite(c, id, choix === "oui");
  if (type === "tension") m.fait = repondreTension(c, id, choix);
  if (type === "refus") m.fait = repondreRefus(c, id, choix);
  if (!m.fait) m.fait = m.actions?.find((a) => a.code === code)?.label ?? "fait";
  sauver(c);
}

// ——— Courses ———

export function enregistrerCourse(c: Carriere, lignes: Ligne[], pole: string, record: string | null, sprint?: Ligne[], moteurs?: Record<string, boolean>): void {
  const i = c.gpIndex;
  apresCourseMoteurs(c, lignes, moteurs ?? changementsMoteur(c, {}), !!sprint);
  permisApresCourse(c, [...lignes, ...(sprint ?? [])]);
  c.resultats.push({
    gp: CALENDRIER[i].id,
    pole,
    record,
    lignes: lignes.map((l) => ({ pilote: l.pilote, ecurie: equipeDe(c)[l.pilote], position: l.position, points: l.points })),
    sprint: sprint?.map((l) => ({ pilote: l.pilote, ecurie: equipeDe(c)[l.pilote], position: l.position, points: l.points })),
  });
  const miens = lignes.filter((l) => equipeDe(c)[l.pilote] === c.ecurie);
  const podiums = miens.filter((l) => l.position !== null && l.position <= 3).length;
  const accidents = miens.filter((l) => l.abandon === "accident").length;
  for (const l of miens) if (l.abandon === "accident") {
    blessureApresAccident(c, l.pilote);
    accidentProduction(c, l.pilote, hasard() < 0.5);
  }
  mancheJeunes(c, c.gpIndex);
  c.podiumsSaison += podiums;
  c.stats.courses++;
  c.stats.podiums += podiums;
  c.stats.victoires += miens.filter((l) => l.position === 1).length;
  c.stats.points += miens.reduce((s, l) => s + l.points, 0) + (sprint ?? []).filter((l) => equipeDe(c)[l.pilote] === c.ecurie).reduce((s, l) => s + l.points, 0);
  if (equipeDe(c)[pole] === c.ecurie) c.stats.poles++;
  c.gpIndex++;
  nettoyerRetards(c);
  c.date = ajouterJours(dateGP(c, i), 1);
  const ecuries = classementEcuries(c);
  const rang = ecuries.findIndex((r) => r.ecurie === c.ecurie) + 1;
  const points = ecuries[rang - 1].points;
  argentApresCourse(c, podiums, accidents, rang, points);
  const rangVoiture = 1 + ECURIES.filter((e) => perfEquipe(c, e.id).voiture > perfEquipe(c, c.ecurie).voiture).length;
  moralApresCourse(c, lignes, rangVoiture);
  const places = miens.filter((l) => l.position !== null).map((l) => l.position!);
  directionApresCourse(c, rang, places.length ? Math.min(...places) : null, miens.reduce((s, l) => s + l.points, 0));
  const bilan = miens.map((l) => `${PILOTE_PAR_ID.get(l.pilote)!.nom} : ${l.position ? `P${l.position}` : `abandon (${l.abandon})`}${l.points ? `, ${l.points} pts` : ""}`).join("\n");
  poster(c, "Débriefing", `${CALENDRIER[i].nom} : le bilan`, `${bilan}\nNous sommes P${rang} au championnat constructeurs avec ${points} points.${accidents ? "\nLes réparations après accident sont passées dans le budget." : ""}`);
  revelerCaches(c);
  politiqueApresCourse(c);
  enquetesApresCourse(c);
  marcheApresCourse(c, lignes, rangsActuels(c));
  alchimieApresCourse(c, miens.map((l) => l.pilote));
  radioApresCourse(c, lignes);
  recordsApresCourse(c);
  sauver(c);
}

// ——— Classements ———

export interface RangPilote {
  pilote: string;
  ecurie: string;
  points: number;
  victoires: number;
  podiums: number;
  meilleur: number;
}

export interface RangEcurie {
  ecurie: string;
  points: number;
  victoires: number;
}

export function classementPilotes(c: Carriere): RangPilote[] {
  const m = new Map<string, RangPilote & { places: number[] }>();
  const ajouter = (id: string, ecurie: string) => {
    if (!m.has(id)) m.set(id, { pilote: id, ecurie, points: 0, victoires: 0, podiums: 0, meilleur: 99, places: [] });
  };
  for (const [e, ids] of Object.entries(c.alignement)) for (const id of ids) if (id) ajouter(id, e);
  for (const r of c.resultats)
    for (const l of r.sprint ?? []) {
      ajouter(l.pilote, l.ecurie);
      m.get(l.pilote)!.points += l.points;
    }
  for (const r of c.resultats)
    for (const l of r.lignes) {
      ajouter(l.pilote, l.ecurie);
      const x = m.get(l.pilote)!;
      x.points += l.points;
      if (l.position === 1) x.victoires++;
      if (l.position !== null && l.position <= 3) x.podiums++;
      if (l.position !== null) {
        x.meilleur = Math.min(x.meilleur, l.position);
        x.places.push(l.position);
      }
    }
  const compare = (a: number[], b: number[]): number => {
    const sa = [...a].sort((x, y) => x - y);
    const sb = [...b].sort((x, y) => x - y);
    for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
      const d = (sa[i] ?? 99) - (sb[i] ?? 99);
      if (d) return d;
    }
    return 0;
  };
  return [...m.values()].sort((a, b) => b.points - a.points || compare(a.places, b.places));
}

export function classementEcuries(c: Carriere): RangEcurie[] {
  const m = new Map<string, RangEcurie>(ECURIES.map((e) => [e.id, { ecurie: e.id, points: 0, victoires: 0 }]));
  for (const r of c.resultats) for (const l of r.sprint ?? []) if (m.get(l.ecurie)) m.get(l.ecurie)!.points += l.points;
  for (const r of c.resultats)
    for (const l of r.lignes) {
      const x = m.get(l.ecurie);
      if (!x) continue;
      x.points += l.points;
      if (l.position === 1) x.victoires++;
    }
  for (const x of m.values()) x.points -= penalitePoints(c, x.ecurie);
  return [...m.values()].sort((a, b) => b.points - a.points || b.victoires - a.victoires);
}

export function saisonFinie(c: Carriere): boolean {
  return c.gpIndex >= CALENDRIER.length;
}

export function saisonSuivante(c: Carriere): void {
  const pilotes = classementPilotes(c);
  const ecuries = classementEcuries(c);
  const rang = ecuries.findIndex((e) => e.ecurie === c.ecurie);
  c.palmares.push({
    annee: c.annee,
    champion: pilotes[0].pilote,
    championEcurie: ecuries[0].ecurie,
    rangEcurie: rang + 1,
    pointsEcurie: ecuries[rang].points,
    doc: genererDocumentaire(c),
  });
  finAbsence(c);
  restaurerRivaux(c);
  nouvelleSaisonMoteurs(c);
  const jeunes = finSaisonJeunes(c);
  argentFinDeSaison(c, rang + 1, ecuries[rang].points);
  c.rangsPrecedents = Object.fromEntries(ecuries.map((r, i) => [r.ecurie, i + 1]));
  const mercato = [...personnelFinDeSaison(c, c.rangsPrecedents), ...jeunes];
  for (const ids of Object.values(c.alignement)) for (const id of ids) if (c.pilotes[id]) (c.pilotes[id].exF1 = true), (c.pilotes[id].licence = true);
  composerSeries(c);
  directionFinDeSaison(c, rang + 1, pilotes[0].ecurie === c.ecurie);
  c.stats.saisons++;
  if (pilotes[0].ecurie === c.ecurie) c.stats.titresPilotes++;
  if (rang === 0) c.stats.titresConstructeurs++;
  c.rangPrecedent = rang + 1;
  const grandReglement = (c.annee + 1) % 4 === 2;
  const texteVoiture = nouvellesVoitures(c, grandReglement);
  const reglesNouvelles = politiqueFinDeSaison(c, grandReglement);
  enquetesFinDeSaison(c);
  c.annee++;
  c.gpIndex = 0;
  c.resultats = [];
  c.podiumsSaison = 0;
  c.journal = [];
  c.tentatives = [];
  c.date = `${c.annee}-01-12`;
  initEssais(c); // nouveau brouillard de pré-saison : hiérarchie à redécouvrir
  paddockFinDeSaison(c, c.rangsPrecedents); // rachats, motoristes, reconversions
  poster(c, "Direction technique", grandReglement ? `Nouveau règlement technique ${c.annee}` : `La voiture ${c.annee} est prête`, grandReglement ? `La FIA a changé le règlement : toutes les voitures repartent presque de zéro, la hiérarchie peut être bouleversée. Le travail fait en avance compte double. ${texteVoiture}` : `Les écarts se resserrent avec la nouvelle voiture, comme chaque hiver. ${texteVoiture}`, { important: true });
  if (reglesNouvelles.length) poster(c, "FIA", `Le règlement ${c.annee}`, `Décisions de la Commission F1 qui entrent en vigueur :\n${reglesNouvelles.map((l) => `• ${l}`).join("\n")}`, { important: true });
  if (mercato.length) poster(c, "Ressources humaines", `L'équipe ${c.annee}`, mercato.join("\n"), { important: true });
  fixerObjectif(c);
  if (!c.licencie) poster(c, patron(c), `Saison ${c.annee}`, `On a fini P${rang + 1} l'an dernier. Tes objectifs pour cette saison :
${c.objectifs.map((o) => `• ${o.texte}`).join("\n")}`, { important: true });
  sauver(c);
}

// ——— Le personnel vu par la course ———

export function equipeDe(c: Carriere): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [e, ids] of Object.entries(c.alignement)) for (const id of ids) if (id) out[id] = e;
  return out;
}

export function optionsCourse(c: Carriere, gp: GrandPrix): OptionsCourse {
  const equipes = equipeDe(c);
  return {
    perf: perfPour(c, gp),
    equipeDe: equipes,
    pilotes: Object.fromEntries(Object.keys(equipes).map((id) => [id, attrsCourse(c, id)])),
    stand: standEquipes(c),
  };
}
