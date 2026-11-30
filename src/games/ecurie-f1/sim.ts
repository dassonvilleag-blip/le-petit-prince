// Écurie F1 — simulation d'une course, sans aucun affichage (testable sous Node).
//
// Principe : chaque voiture connaît l'heure à laquelle elle a commencé son tour
// (`debut`) et celle à laquelle elle le finira (`fin`). Le temps du tour suivant
// est calculé au moment où elle passe la ligne. L'affichage interpole entre les
// deux : comme la voiture de devant a toujours calculé son tour avant celle de
// derrière, on peut décider à ce moment-là si celle de derrière la double ou
// reste coincée, et les courbes ne se croisent jamais par erreur.

import { virage } from "./circuits.ts";
import { ECURIE_PAR_ID, PILOTE_PAR_ID, POINTS, POINTS_SPRINT, type GrandPrix } from "./data.ts";

export type Gomme = "S" | "M" | "H" | "I" | "W";
export type Mode = "attaque" | "normal" | "gestion";
export const SECS: Gomme[] = ["S", "M", "H"];

export const GOMMES: Record<Gomme, { nom: string; court: string; couleur: string; rythme: number; usure: number }> = {
  S: { nom: "Tendre", court: "T", couleur: "#e8312f", rythme: 0, usure: 0.04 },
  M: { nom: "Medium", court: "M", couleur: "#f5c518", rythme: 0.45, usure: 0.026 },
  H: { nom: "Dur", court: "D", couleur: "#f2f2f2", rythme: 0.85, usure: 0.018 },
  I: { nom: "Intermédiaire", court: "I", couleur: "#3cb043", rythme: 0, usure: 0.028 },
  W: { nom: "Pluie", court: "P", couleur: "#2f7de1", rythme: 0, usure: 0.02 },
};

// Pénalité au tour selon le pneu et la météo (0 sec, 1 pluie fine, 2 forte).
const PENALITE_METEO: Record<Gomme, [number, number, number]> = {
  S: [0, 5, 14],
  M: [0, 5, 14],
  H: [0, 5, 14],
  I: [2.5, 0, 4],
  W: [5, 1.5, 0],
};
const LENTEUR_PLUIE = [0, 6, 11];

export type Rng = () => number;

// Performance du moment de chaque écurie (voiture, fiabilité), calculée par
// la carrière à partir des pièces ; par défaut, les notes de data.ts.
export type Perf = Record<string, { voiture: number; fiabilite: number }>;
export function perfParDefaut(): Perf {
  const p: Perf = {};
  for (const e of ECURIE_PAR_ID.values()) p[e.id] = { voiture: e.voiture, fiabilite: e.fiabilite };
  return p;
}

// Attributs d'un pilote utiles en course (0-100) et bonus au tour (secondes,
// négatif = plus rapide : moral, ingénieur de course).
export interface AttrCourse {
  qualif: number;
  rythme: number;
  depassement: number;
  defense: number;
  pneus: number;
  pluie: number;
  departs: number;
  regularite: number;
  bonus: number;
  bonusQualif?: number; // secondes gagnées en qualif (essais)
  risque?: number; // qualif : -1 prudent, 0 normal, 1 à la limite
  usure?: number; // multiplicateur d'usure des pneus (longs relais en essais)
  moteur?: number; // multiplicateur du risque de casse (moteur en fin de vie)
  caractere?: number; // 0-1 : propension à râler à la radio et à refuser une consigne
}
export function attrsParDefaut(id: string): AttrCourse {
  const p = PILOTE_PAR_ID.get(id)!;
  const t = p.talent;
  return { qualif: t, rythme: t, depassement: t, defense: t, pneus: t, pluie: t, departs: t, regularite: p.regularite, bonus: 0 };
}

export interface OptionsCourse {
  perf?: Perf;
  pilotes?: Record<string, AttrCourse>;
  equipeDe?: Record<string, string>; // pilote → écurie
  stand?: Record<string, { base: number; ratage: number }>; // par écurie
  participants?: string[]; // qualif : pilotes encore en lice dans la séance
  sprint?: boolean;
}
function equipesParDefaut(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of ECURIE_PAR_ID.values()) for (const p of e.pilotes) out[p] = e.id;
  return out;
}

export function creerRng(graine: number): Rng {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng: Rng): number {
  const u = Math.max(rng(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}

export interface Voiture {
  pilote: string;
  ecurie: string;
  joueur: boolean;
  auto: boolean; // stratégie confiée à l'ingénieur
  grille: number; // 0 = pole
  tour: number; // tours terminés
  debut: number;
  fin: number;
  passages: number[]; // heure de passage à la ligne, index = tours terminés
  refus?: number; // consignes refusées (radio vivante)
  colere?: number; // coups de gueule à la radio
  blocages?: number; // tours consécutifs bloqué derrière quelqu'un
  modePrec?: Mode;
  journal?: { u: number; g: Gomme; s: boolean; sc: boolean }[]; // télémétrie : usure, gomme, arrêt, neutralisation à chaque tour
  gomme: Gomme;
  usure: number; // 0 = neuf, 1 = à bout
  gommesSeches: Gomme[];
  mode: Mode;
  demandeStand: Gomme | null;
  auStand: boolean; // le tour en cours comprend un arrêt
  perteStand?: number; // secondes perdues par cet arrêt (pour la mise en scène)
  arrets: number;
  abandonA: number | null; // heure prévue de l'abandon pendant le tour
  raison: string;
  abandon: string | null;
  arrivee: number | null;
  meilleurTour: number;
  dernierTour: number;
  rythme: number; // temps du tour en cours sans gêne
  seuil: number; // usure à laquelle l'IA rentre
  bloque: boolean;
  ceder: boolean; // consigne : laisser passer le coéquipier
  passeLibre: boolean;
  alerte: boolean; // radio « pneus à bout » déjà envoyée pour ce relais
  // règlement 2026
  batterie: number; // énergie électrique disponible (0 à 1)
  depassement: boolean; // mode dépassement armé (joueur)
  alerteBatterie: boolean;
  jeux: Record<Gomme, number>; // trains de pneus neufs restants
  avertissements: number; // limites de piste
  penalites: number; // secondes ajoutées au temps final
  permis: number; // points de pénalité sur le permis
}

export type TypeEvt = "info" | "incident" | "stand" | "meteo" | "sc" | "radio" | "depassement" | "damier";
export interface Evenement {
  tour: number;
  texte: string;
  type: TypeEvt;
  joueur: boolean;
}

export interface Course {
  gp: GrandPrix;
  voitures: Voiture[];
  horloge: number;
  rng: Rng;
  meteo: number[]; // météo pendant le tour i (1..tours)
  sc: { type: "SC" | "VSC"; finTour: number } | null;
  tourLeader: number;
  damier: boolean;
  fini: boolean;
  evenements: Evenement[];
  record: { pilote: string; temps: number } | null;
  perf: Perf;
  attrs: Record<string, AttrCourse>;
  stand: Record<string, { base: number; ratage: number }>;
  sprint: boolean;
}

const code = (id: string): string => PILOTE_PAR_ID.get(id)?.code ?? id;

function evt(c: Course, texte: string, type: TypeEvt, joueur = false): void {
  c.evenements.push({ tour: Math.min(c.tourLeader + 1, c.gp.tours), texte, type, joueur });
}

// ——— Météo ———

export function tirerMeteo(gp: GrandPrix, rng: Rng): number[] {
  const m = new Array<number>(gp.tours + 3).fill(0);
  if (rng() >= gp.pluie) return m;
  const debut = rng() < 0.3 ? 1 : 1 + Math.floor(rng() * gp.tours * 0.75);
  const duree = 6 + Math.floor(rng() * gp.tours * 0.5);
  const forte = rng() < 0.35;
  for (let i = debut; i < Math.min(debut + duree, m.length); i++) {
    const milieu = i > debut + duree / 3 && i < debut + (2 * duree) / 3;
    m[i] = forte && milieu ? 2 : 1;
  }
  return m;
}

export function prevision(meteo: number[], tours: number, bruit = 3): string {
  const debut = meteo.findIndex((w, i) => i >= 1 && i <= tours && w > 0);
  if (debut < 0) return "☀️ Temps sec toute la course";
  const forte = meteo.some((w) => w === 2);
  if (debut <= 1) return forte ? "🌧️ Départ sous une forte pluie" : "🌦️ Départ sous la pluie";
  const approx = Math.max(2, debut + Math.round((Math.random() - 0.5) * 2 * bruit));
  return `${forte ? "🌧️ Grosse averse" : "🌦️ Averse"} attendue vers le tour ${approx}`;
}

// ——— Qualifications ———

export interface Chrono {
  pilote: string;
  temps: number;
}

export function qualifier(gp: GrandPrix, rng: Rng, mouille: boolean, opts: OptionsCourse = {}): Chrono[] {
  const perf = opts.perf ?? perfParDefaut();
  const equipeDe = opts.equipeDe ?? equipesParDefaut();
  const res: Chrono[] = [];
  for (const [id, ecurie] of Object.entries(equipeDe)) {
    if (opts.participants && !opts.participants.includes(id)) continue;
    const p = opts.pilotes?.[id] ?? attrsParDefaut(id);
    const risque = p.risque ?? 0;
    const vitesse = mouille ? p.qualif * 0.4 + p.pluie * 0.6 : p.qualif;
    let t = gp.tempsTour * 0.93 + (95 - perf[ecurie].voiture) * 0.06 + (95 - vitesse) * 0.035 + p.bonus + (p.bonusQualif ?? 0) - risque * 0.12;
    t += gauss(rng) * (0.05 + (100 - p.regularite) * 0.004) * (mouille ? 2.5 : 1);
    if (mouille) t += 9;
    if (rng() < (0.02 + (100 - p.regularite) * 0.002) * (risque > 0 ? 3 : risque < 0 ? 0.4 : 1)) t += 0.6 + rng(); // petite faute
    res.push({ pilote: id, temps: t });
  }
  return res.sort((a, b) => a.temps - b.temps);
}

// ——— Mise en place ———

export function creerCourse(
  gp: GrandPrix,
  grille: string[],
  joueurs: string[],
  gommesJoueur: Record<string, Gomme>,
  meteo: number[],
  graine: number,
  opts: OptionsCourse = {},
): Course {
  const perf = opts.perf ?? perfParDefaut();
  const equipeDe = opts.equipeDe ?? equipesParDefaut();
  const rng = creerRng(graine);
  const c: Course = {
    gp,
    voitures: [],
    horloge: 0,
    rng,
    meteo,
    sc: null,
    tourLeader: 0,
    damier: false,
    fini: false,
    evenements: [],
    record: null,
    perf,
    attrs: Object.fromEntries(grille.map((id) => [id, opts.pilotes?.[id] ?? attrsParDefaut(id)])),
    stand: opts.stand ?? {},
    sprint: !!opts.sprint,
  };
  const w = meteo[1] ?? 0;
  grille.forEach((id, i) => {
    const joueur = joueurs.includes(id);
    let gomme: Gomme;
    if (joueur && gommesJoueur[id]) gomme = gommesJoueur[id];
    else if (w === 2) gomme = "W";
    else if (w === 1) gomme = "I";
    else {
      const r = rng();
      gomme = r < 0.6 ? "M" : r < 0.82 ? "H" : "S";
    }
    const debut = i * 0.3;
    // trains neufs restants après les qualifs (on en use plus quand on va loin en Q3)
    const jeux: Record<Gomme, number> = i < 10 ? { S: 1, M: 2, H: 2, I: 5, W: 3 } : i < 16 ? { S: 2, M: 2, H: 2, I: 5, W: 3 } : { S: 3, M: 2, H: 2, I: 5, W: 3 };
    const neuf = jeux[gomme] > 0;
    if (neuf) jeux[gomme]--;
    c.voitures.push({
      pilote: id,
      ecurie: equipeDe[id],
      joueur,
      auto: false,
      grille: i,
      tour: 0,
      debut,
      fin: debut,
      passages: [debut],
      gomme,
      usure: neuf ? 0 : 0.3,
      gommesSeches: SECS.includes(gomme) ? [gomme] : [],
      mode: "normal",
      demandeStand: null,
      auStand: false,
      arrets: 0,
      abandonA: null,
      raison: "",
      abandon: null,
      arrivee: null,
      meilleurTour: Infinity,
      dernierTour: 0,
      rythme: 0,
      seuil: 0.72 + rng() * 0.14,
      bloque: false,
      ceder: false,
      passeLibre: false,
      alerte: false,
      batterie: 1,
      depassement: false,
      alerteBatterie: false,
      jeux,
      avertissements: 0,
      penalites: 0,
      permis: 0,
    });
  });
  evt(c, `🚦 Extinction des feux au ${gp.nom} !`, "info");
  // premier tour, dans l'ordre de la grille
  for (const v of c.voitures) calculerTour(c, v, v.debut);
  return c;
}

// ——— Calcul d'un tour ———

function voitureDevant(c: Course, v: Voiture): Voiture | null {
  let meilleure: Voiture | null = null;
  for (const o of c.voitures) {
    if (o === v || o.abandon || o.tour !== v.tour) continue;
    const t = o.passages[v.tour];
    if (t === undefined || t > v.passages[v.tour]) continue;
    if (t === v.passages[v.tour] && o.grille > v.grille) continue;
    if (!meilleure || t > meilleure.passages[v.tour]) meilleure = o;
  }
  return meilleure;
}

function calculerTour(c: Course, v: Voiture, depart: number): void {
  const gp = c.gp;
  const rng = c.rng;
  const e = ECURIE_PAR_ID.get(v.ecurie)!;
  const p = c.attrs[v.pilote];
  const n = v.tour + 1; // tour qui commence
  const w = c.meteo[n] ?? 0;
  const g = GOMMES[v.gomme];
  const premier = v.tour === 0;

  const vitesse = w > 0 ? p.rythme * 0.4 + p.pluie * 0.6 : p.rythme;
  let t = gp.tempsTour + (95 - c.perf[e.id].voiture) * 0.06 + (95 - vitesse) * 0.03 + g.rythme + p.bonus;
  t += 1.6 * v.usure + Math.max(0, v.usure - 0.75) * 12;
  t += 2.5 * (1 - v.tour / gp.tours); // carburant
  t += PENALITE_METEO[v.gomme][w] + LENTEUR_PLUIE[w];
  if (v.mode === "attaque") {
    if (v.batterie >= 0.1) {
      t -= 0.35;
      v.batterie -= 0.1;
    } else {
      t -= 0.08;
      if (v.joueur && !v.alerteBatterie) {
        v.alerteBatterie = true;
        evt(c, `🔋 ${code(v.pilote)} : « Batterie à plat, je n'ai plus rien pour attaquer ! »`, "radio", true);
      }
    }
  } else v.batterie = Math.min(1, v.batterie + (v.mode === "gestion" ? 0.12 : 0.04) + (c.sc ? 0.1 : 0));
  if (v.batterie > 0.3) v.alerteBatterie = false;
  if (v.mode === "gestion") t += 0.45;
  t += gauss(rng) * (0.1 + (100 - p.regularite) * 0.006) * (w > 0 ? 1.8 : 1);
  if (premier) t += 2 + (75 - p.departs) * 0.02 + gauss(rng) * 0.5;

  // petites fautes, accidents, pannes
  const risque = (1 + (100 - p.regularite) / 25) * (v.mode === "attaque" ? 1.8 : 1) * (1 + w * 1.5) * (premier ? 4 : 1);
  const pAccident = 0.00035 * gp.safetyCar * risque;
  const pPanne = 0.00007 * Math.max(5, 100 - c.perf[e.id].fiabilite) * (p.moteur ?? 1);
  const r = rng();
  v.abandonA = null;
  if (!c.sc && r < pAccident) {
    v.abandonA = depart + t * (0.1 + rng() * 0.8);
    v.raison = "accident";
  } else if (r < pAccident + pPanne) {
    v.abandonA = depart + t * (0.1 + rng() * 0.8);
    v.raison = rng() < 0.5 ? "moteur" : rng() < 0.5 ? "hydraulique" : "boîte de vitesses";
  } else if (r < pAccident * 5 + pPanne) {
    const perte = 3 + rng() * 6;
    t += perte;
    if (v.joueur || v.tour < 3) evt(c, `🌀 Tête-à-queue de ${code(v.pilote)} ${virage(gp.id, rng())}, il perd ${perte.toFixed(0)} s`, "incident", v.joueur);
  }
  v.rythme = t;

  // limites de piste : 3 avertissements, puis 5 s de pénalité
  if (!c.sc && !premier && rng() < 0.003 * (v.mode === "attaque" ? 2 : 1) * (1 + (100 - p.regularite) / 50)) {
    v.avertissements++;
    if (v.avertissements === 3 && v.joueur) evt(c, `🏳️ Drapeau noir et blanc pour ${code(v.pilote)} : encore une fois et c'est la pénalité`, "incident", true);
    if (v.avertissements === 4) {
      v.penalites += 5;
      evt(c, `🚩 5 s de pénalité pour ${code(v.pilote)} (limites de piste)`, "incident", v.joueur);
    }
  }

  // usure du tour
  let mUsure = (v.mode === "attaque" ? 1.35 : v.mode === "gestion" ? 0.7 : 1) * (1 + (75 - p.pneus) / 150) * (p.usure ?? 1);
  if (v.gomme === "I" && w === 0) mUsure *= 2.5;
  if (v.gomme === "W" && w < 2) mUsure *= 2;
  if (v.bloque) mUsure *= 1.1;
  if (c.sc) mUsure *= 0.3;
  v.usure += g.usure * gp.usure * mUsure;

  // arrêt au stand (fait en passant la ligne, le temps perdu compte sur ce tour)
  let stand = 0;
  if (v.auStand) {
    const equipe = c.stand[v.ecurie] ?? { base: 2, ratage: 0.05 };
    let immobile = equipe.base + rng() * 0.9;
    if (rng() < equipe.ratage) {
      immobile += 3 + rng() * 6;
      evt(c, `😬 Arrêt raté pour ${code(v.pilote)} : ${immobile.toFixed(1)} s à l'arrêt`, "stand", v.joueur);
      if (v.joueur && rng() < (c.attrs[v.pilote]?.caractere ?? 0.3)) {
        v.colere = (v.colere ?? 0) + 1;
        evt(c, `📻 ${code(v.pilote)} : « C'était quoi cet arrêt ?! On vient de tout perdre ! »`, "radio", true);
      }
    }
    stand = gp.pertePit + immobile - 2.4;
    if (rng() < 0.004) {
      v.penalites += 5;
      evt(c, `⚠️ Sortie des stands dangereuse : 5 s de pénalité pour ${code(v.pilote)}`, "incident", v.joueur);
    }
    if (c.sc?.type === "SC") stand *= 0.5;
    else if (c.sc?.type === "VSC") stand *= 0.6;
  }
  v.perteStand = stand;

  const devant = premier ? null : voitureDevant(c, v);
  let fin: number;
  if (c.sc?.type === "SC") {
    fin = depart + (devant ? gp.tempsTour * 1.08 : gp.tempsTour * 1.45) + stand;
    if (devant && !devant.auStand) fin = Math.max(fin, devant.fin + 0.8);
    v.bloque = false;
  } else if (c.sc?.type === "VSC") {
    fin = depart + gp.tempsTour * 1.35 + stand;
    v.bloque = false;
  } else {
    fin = depart + t + stand;
    // au premier tour, la voiture de devant est celle de la grille juste avant
    const cible = premier ? c.voitures[v.grille - 1] ?? null : devant;
    if (cible && !v.auStand) fin = interaction(c, v, cible, fin, premier);
    else v.bloque = false;
  }
  v.ceder = false;
  v.debut = depart;
  v.fin = fin;
}

function interaction(c: Course, v: Voiture, devant: Voiture, fin: number, premier: boolean): number {
  const ecart = 0.3;
  if (fin >= devant.fin + ecart) {
    v.bloque = false;
    return fin;
  }
  let reussi = v.passeLibre || devant.auStand || devant.abandonA !== null;
  if (!reussi && fin < devant.fin) {
    const delta = devant.rythme - v.rythme;
    let p = c.gp.depassement * (0.15 + delta * 0.8);
    if (v.mode === "attaque") p += 0.08;
    if (devant.mode === "attaque") p -= 0.05;
    p += (c.attrs[v.pilote].depassement - c.attrs[devant.pilote].defense) / 200;
    if (premier) p += 0.2;
    // mode dépassement 2026 : énergie électrique en plus à moins d'une seconde
    const mom = !premier && v.batterie >= 0.2 && (v.joueur && !v.auto ? v.depassement : c.rng() < 0.5);
    if (mom) {
      p += 0.15;
      v.batterie -= 0.2;
      v.depassement = false;
      if (v.joueur) evt(c, `⚡ ${code(v.pilote)} déclenche le mode dépassement sur ${code(devant.pilote)}`, "radio", true);
    }
    reussi = c.rng() < Math.min(0.85, Math.max(0.01, p));
    // tentative ratée : parfois, c'est l'accrochage
    if (!reussi && c.rng() < 0.007 * (v.mode === "attaque" ? 1.6 : 1) * (premier ? 1.5 : 1)) {
      devant.fin += 2 + c.rng() * 2;
      devant.usure += 0.25;
      const fautif = c.rng() < 0.7;
      if (fautif) {
        v.penalites += 10;
        v.permis += 2;
      }
      evt(c, `💥 Contact entre ${code(v.pilote)} et ${code(devant.pilote)} ${virage(c.gp.id, c.rng())} !${fautif ? ` 10 s de pénalité et 2 points sur le permis pour ${code(v.pilote)}` : " Fait de course selon les commissaires"}`, "incident", v.joueur || devant.joueur);
      v.bloque = true;
      return devant.fin + 1.5;
    }
  }
  v.passeLibre = false;
  if (reussi && fin < devant.fin) {
    devant.fin += 0.35;
    v.bloque = false;
    if (!premier && !devant.auStand && (v.joueur || devant.joueur)) {
      const pos = positionDe(c, devant);
      evt(c, `⚔️ ${code(v.pilote)} dépasse ${code(devant.pilote)} pour la P${pos} ${virage(c.gp.id, c.rng())}`, "depassement", v.joueur || devant.joueur);
    }
    return fin;
  }
  v.bloque = true;
  return devant.fin + ecart + c.rng() * 0.15;
}

// ——— Passage de la ligne ———

function passerLaLigne(c: Course, v: Voiture): void {
  const gp = c.gp;
  v.tour++;
  v.passages.push(c.horloge);
  (v.journal ??= []).push({ u: v.usure, g: v.gomme, s: v.auStand, sc: !!c.sc });
  const temps = c.horloge - v.debut;
  v.dernierTour = temps;
  if (!v.auStand && !c.sc && v.tour > 1 && temps < v.meilleurTour) {
    v.meilleurTour = temps;
    if (!c.record || temps < c.record.temps) c.record = { pilote: v.pilote, temps };
  }
  v.auStand = false;

  if (v.tour > c.tourLeader) {
    c.tourLeader = v.tour;
    nouveauTourLeader(c);
  }
  if (c.damier) {
    v.arrivee = c.horloge;
    if (v.joueur) radioArrivee(c, v);
    return;
  }
  if (v.tour >= gp.tours) {
    c.damier = true;
    v.arrivee = c.horloge;
    evt(c, `🏁 Drapeau à damier ! Victoire de ${PILOTE_PAR_ID.get(v.pilote)!.nom}`, "damier", v.joueur);
    if (v.joueur) radioArrivee(c, v);
    return;
  }

  if (!v.joueur || v.auto) decisionIA(c, v);
  else radio(c, v);
  if (v.joueur) radioVivante(c, v);

  if (v.demandeStand) {
    const ancienne = v.gomme;
    v.gomme = v.demandeStand;
    v.demandeStand = null;
    if (v.jeux[v.gomme] > 0) {
      v.jeux[v.gomme]--;
      v.usure = 0;
    } else {
      v.usure = 0.3;
      if (v.joueur) evt(c, `♻️ Plus de train neuf en ${GOMMES[v.gomme].nom.toLowerCase()} pour ${code(v.pilote)} : on monte un train déjà utilisé`, "stand", true);
    }
    v.alerte = false;
    v.arrets++;
    v.auStand = true;
    if (SECS.includes(v.gomme) && !v.gommesSeches.includes(v.gomme)) v.gommesSeches.push(v.gomme);
    evt(c, `🔧 ${code(v.pilote)} au stand : ${GOMMES[ancienne].nom} → ${GOMMES[v.gomme].nom}`, "stand", v.joueur);
  }

  // consigne d'équipe : le coéquipier juste derrière (moins de 2 s) passe
  let cede = 0;
  if (v.ceder) {
    const equipier = c.voitures.find((o) => o !== v && o.ecurie === v.ecurie && !o.abandon);
    if (v.joueur && equipier && equipier.tour === v.tour - 1 && equipier.fin - c.horloge < 2 && c.rng() < (c.attrs[v.pilote]?.caractere ?? 0.3) * 0.6) {
      v.ceder = false;
      v.refus = (v.refus ?? 0) + 1;
      evt(c, `📻 ${code(v.pilote)} : « Non. Je ne le laisse pas passer, qu'il me double s'il est plus rapide. »`, "radio", true);
    } else if (equipier && equipier.tour === v.tour - 1 && equipier.fin - c.horloge < 2) {
      equipier.passeLibre = true;
      cede = equipier.fin - c.horloge + 0.8;
      evt(c, `📻 ${code(v.pilote)} laisse passer ${code(equipier.pilote)}`, "radio", true);
    } else if (v.joueur) evt(c, `📻 ${code(v.pilote)} : « Mon équipier n'est pas assez près »`, "radio", true);
  }
  calculerTour(c, v, c.horloge);
  v.fin += cede;
}

function nouveauTourLeader(c: Course): void {
  const n = c.tourLeader;
  if (c.sc && n >= c.sc.finTour) {
    evt(c, c.sc.type === "SC" ? "🟢 Le safety car rentre, la course est relancée !" : "🟢 Fin de la voiture de sécurité virtuelle", "sc");
    c.sc = null;
  }
  const w = c.meteo[n + 1] ?? 0;
  const avant = c.meteo[n] ?? 0;
  if ((c.meteo[n + 3] ?? 0) > 0 && avant === 0 && (c.meteo[n + 2] ?? 0) === 0)
    evt(c, "📡 Radar : la pluie arrive dans environ 3 tours", "meteo", true);
  if (w > avant) evt(c, w === 2 ? "🌧️ Il pleut fort maintenant !" : "🌦️ Les premières gouttes tombent", "meteo", true);
  if (w < avant) evt(c, w === 0 ? "☀️ La pluie a cessé, la piste sèche" : "🌦️ La pluie faiblit", "meteo", true);
}

// ——— Décisions de l'ingénieur (IA, ou joueur en mode auto) ———

function tauxUsure(c: Course, g: Gomme): number {
  return GOMMES[g].usure * c.gp.usure;
}

function regleDeuxGommes(c: Course): boolean {
  if (c.sprint) return false;
  return c.meteo.slice(1, c.tourLeader + 1).every((w) => w === 0);
}

export function gommeConseillee(c: Course, v: Voiture): Gomme {
  const w = c.meteo[v.tour + 1] ?? 0;
  if (w === 2) return "W";
  if (w === 1) return "I";
  const reste = c.gp.tours - v.tour;
  const interdite = regleDeuxGommes(c) && v.gommesSeches.length === 1 ? v.gommesSeches[0] : null;
  const choix = SECS.filter((g) => g !== interdite);
  const tient = choix.find((g) => v.seuil / tauxUsure(c, g) >= reste + 1);
  return tient ?? choix[choix.length - 1];
}

function decisionIA(c: Course, v: Voiture): void {
  const reste = c.gp.tours - v.tour;
  const w = c.meteo[v.tour + 1] ?? 0;
  const sec = SECS.includes(v.gomme);
  const rng = c.rng;
  v.mode = "normal";
  if (reste <= 1) return;

  if (w >= 1 && sec) {
    if (rng() < 0.75) v.demandeStand = w === 2 ? "W" : "I";
  } else if (w === 2 && v.gomme === "I") {
    if (rng() < 0.5) v.demandeStand = "W";
  } else if (w === 1 && v.gomme === "W") {
    if (rng() < 0.4) v.demandeStand = "I";
  } else if (w === 0 && !sec) {
    if (rng() < 0.6) v.demandeStand = gommeConseillee(c, v);
  } else if (sec) {
    const doitChanger = regleDeuxGommes(c) && v.gommesSeches.length < 2;
    if (v.usure + tauxUsure(c, v.gomme) >= v.seuil && reste > 3) v.demandeStand = gommeConseillee(c, v);
    else if (c.sc && v.usure > 0.35 && reste > 6 && rng() < 0.8) v.demandeStand = gommeConseillee(c, v);
    else if (doitChanger && reste <= 5) v.demandeStand = gommeConseillee(c, v);
  }
  if (!v.demandeStand && v.bloque && v.usure < 0.55 && rng() < 0.5) v.mode = "attaque";
}

// Radio vivante : le pilote a du caractère.
function radioVivante(c: Course, v: Voiture): void {
  const car = c.attrs[v.pilote]?.caractere ?? 0.3;
  v.blocages = v.bloque ? (v.blocages ?? 0) + 1 : 0;
  if (v.blocages === 4 && c.rng() < 0.4 + car * 0.5) {
    if (car > 0.4) v.colere = (v.colere ?? 0) + 1;
    evt(c, car > 0.4 ? `📻 ${code(v.pilote)} : « Je suis coincé depuis des tours ! Faites quelque chose, bon sang ! »` : `📻 ${code(v.pilote)} : « Je n'arrive pas à passer, il me faut une autre stratégie. »`, "radio", true);
  }
  const modeChange = v.modePrec !== undefined && v.modePrec !== v.mode;
  v.modePrec = v.mode;
  if (modeChange && v.tour > c.gp.tours - 12 && positionDe(c, v) <= 3 && c.rng() < car * 0.7) {
    v.colere = (v.colere ?? 0) + 1;
    evt(c, `📻 ${code(v.pilote)} : « Laissez-moi tranquille, je sais ce que je fais ! »`, "radio", true);
  }
}

function radioArrivee(c: Course, v: Voiture): void {
  const pos = positionDe(c, v);
  if (pos === 1) evt(c, `📻 ${code(v.pilote)} : « OUIIIII ! Merci les gars, merci à toute l'usine, quelle voiture ! »`, "radio", true);
  else if (pos <= 3) evt(c, `📻 ${code(v.pilote)} : « Podium ! Super boulot tout le monde ! »`, "radio", true);
  else if ((v.colere ?? 0) >= 2) evt(c, `📻 ${code(v.pilote)} : « … » (il a coupé la radio)`, "radio", true);
}

function radio(c: Course, v: Voiture): void {
  const w = c.meteo[v.tour + 1] ?? 0;
  const sec = SECS.includes(v.gomme);
  if (v.demandeStand) return;
  if (w > 0 && sec) evt(c, `📻 ${code(v.pilote)} : « Ça glisse, il faut des pneus pluie ! »`, "radio", true);
  else if (w === 0 && !sec && v.tour % 2 === 0) evt(c, `📻 ${code(v.pilote)} : « La piste sèche, on passe en slicks ? »`, "radio", true);
  else if (!v.alerte && v.usure > 0.72) {
    v.alerte = true;
    evt(c, `📻 ${code(v.pilote)} : « Mes pneus sont à bout ! »`, "radio", true);
  }
}

// ——— Boucle ———

export function avancer(c: Course, dt: number): void {
  const cible = c.horloge + dt;
  for (let garde = 0; garde < 10000; garde++) {
    let prochaine: Voiture | null = null;
    let quand = Infinity;
    for (const v of c.voitures) {
      if (v.abandon || v.arrivee !== null) continue;
      const t = v.abandonA ?? v.fin;
      if (t <= cible && t < quand) {
        quand = t;
        prochaine = v;
      }
    }
    if (!prochaine) break;
    c.horloge = quand;
    if (prochaine.abandonA !== null) abandonner(c, prochaine);
    else passerLaLigne(c, prochaine);
  }
  c.horloge = cible;
  c.fini = c.voitures.every((v) => v.abandon || v.arrivee !== null);
}

function abandonner(c: Course, v: Voiture): void {
  v.abandon = v.raison;
  v.abandonA = null;
  const accident = v.raison === "accident";
  evt(c, accident ? `💥 Accident ! ${PILOTE_PAR_ID.get(v.pilote)!.nom} est dans le mur` : `💨 Abandon de ${code(v.pilote)} (${v.raison})`, "incident", v.joueur);
  if (c.sc || c.damier || c.tourLeader >= c.gp.tours - 2) return;
  const r = c.rng();
  if (accident ? r < 0.45 : r < 0.05) {
    c.sc = { type: "SC", finTour: c.tourLeader + 3 + Math.floor(c.rng() * 3) };
    evt(c, "🚨 SAFETY CAR ! Le peloton se regroupe, arrêt moins cher", "sc", true);
  } else if (accident ? r < 0.75 : r < 0.2) {
    c.sc = { type: "VSC", finTour: c.tourLeader + 2 + Math.floor(c.rng() * 2) };
    evt(c, "🟡 Voiture de sécurité virtuelle", "sc", true);
  }
}

export function simulerJusquAuBout(c: Course): void {
  for (let i = 0; i < 100000 && !c.fini; i++) avancer(c, 30);
}

// ——— Lecture de l'état ———

export function progression(v: Voiture, horloge: number): number {
  if (v.arrivee !== null) return 0;
  const f = (horloge - v.debut) / (v.fin - v.debut);
  return Math.min(1, Math.max(0, f));
}

// Ordre en piste : tours + fraction ; les arrivés devant, les abandons à la fin.
export function classementLive(c: Course): Voiture[] {
  const cle = (v: Voiture): number => {
    if (v.abandon) return -1000 + v.tour;
    if (v.arrivee !== null) return 1e6 - v.arrivee;
    return v.tour + progression(v, c.horloge);
  };
  return [...c.voitures].sort((a, b) => cle(b) - cle(a));
}

function positionDe(c: Course, v: Voiture): number {
  return classementLive(c).indexOf(v) + 1;
}

export function ecartAuLeader(c: Course, v: Voiture, leader: Voiture): string {
  if (v === leader) return "Leader";
  if (v.abandon) return "ABANDON";
  const d = leader.tour + progression(leader, c.horloge) - v.tour - progression(v, c.horloge);
  if (d >= 1) return `+${Math.floor(d)} T`;
  const t = v.passages[v.tour] - leader.passages[v.tour];
  return `+${Math.max(0, t).toFixed(1)}`;
}

export interface Ligne {
  pilote: string;
  position: number | null;
  tours: number;
  ecart: string;
  points: number;
  penalite: number;
  abandon: string | null;
  meilleurTour: number;
  permis?: number; // points de pénalité sur le permis pendant la course
  refus?: number; // consignes refusées
  colere?: number; // coups de gueule à la radio
}

export function resultat(c: Course): Ligne[] {
  const pen = (v: Voiture): number =>
    (!c.sprint && !v.abandon && c.meteo.slice(1, c.gp.tours + 1).every((w) => w === 0) && v.gommesSeches.length < 2 ? 30 : 0) + v.penalites;
  const arrives = c.voitures
    .filter((v) => !v.abandon)
    .sort((a, b) => b.tour - a.tour || (a.arrivee ?? 0) + pen(a) - ((b.arrivee ?? 0) + pen(b)));
  const abandons = c.voitures.filter((v) => v.abandon).sort((a, b) => b.tour - a.tour);
  const vainqueur = arrives[0];
  const lignes: Ligne[] = arrives.map((v, i) => {
    const t = (v.arrivee ?? 0) + pen(v);
    let ecart: string;
    if (i === 0) ecart = formatDuree(t);
    else if (v.tour < vainqueur.tour) ecart = `+${vainqueur.tour - v.tour} tour${vainqueur.tour - v.tour > 1 ? "s" : ""}`;
    else ecart = `+${(t - (vainqueur.arrivee ?? 0) - pen(vainqueur)).toFixed(3)} s`;
    return { pilote: v.pilote, position: i + 1, tours: v.tour, ecart, points: (c.sprint ? POINTS_SPRINT : POINTS)[i] ?? 0, penalite: pen(v), abandon: null, meilleurTour: v.meilleurTour, permis: v.permis, refus: v.refus, colere: v.colere };
  });
  for (const v of abandons)
    lignes.push({ pilote: v.pilote, position: null, tours: v.tour, ecart: `Abandon (${v.abandon})`, points: 0, penalite: 0, abandon: v.abandon, meilleurTour: v.meilleurTour, permis: v.permis, refus: v.refus, colere: v.colere });
  return lignes;
}

export function formatDuree(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = (s % 60).toFixed(3).padStart(6, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function formatTour(s: number): string {
  if (!isFinite(s)) return "—";
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toFixed(3).padStart(6, "0")}`;
}
