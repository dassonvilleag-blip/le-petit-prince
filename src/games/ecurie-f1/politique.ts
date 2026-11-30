// Écurie F1 — la politique de la F1.
// Trois volets, comme dans le vrai paddock :
// • la Commission F1 : trois fois par saison, une proposition de règlement est
//   mise au vote. Il faut la FIA, la F1 et au moins 6 écuries sur 11 pour
//   l'adopter. On peut faire campagne, mais une écurie qu'on a convaincue
//   attendra qu'on lui rende la pareille ;
// • les zones grises : certaines écuries exploitent le flou du règlement
//   (ailerons qui fléchissent, plancher, logiciel d'énergie). Nos ingénieurs
//   repèrent parfois quelque chose : on peut déposer une réclamation, demander
//   une clarification à la FIA, ou laisser courir. On peut aussi jouer avec le
//   feu soi-même… et subir les réclamations des autres ;
// • les directives techniques : la FIA referme régulièrement une zone grise,
//   et ceux qui en profitaient perdent leur avantage du jour au lendemain.

import { ECONOMIE, ECURIES, ECURIE_PAR_ID, PLAFOND, POINTS, PRIMES } from "./data.ts";
import { choisir, ecrire, entre, hasard, m$, poster } from "./outils.ts";
import type { Carriere } from "./state.ts";

// ——— Les zones grises ———

export type Domaine = "avant" | "arriere" | "plancher" | "energie";
export const DOMAINES: Record<Domaine, { nom: string; indices: [string, string, string] }> = {
  avant: {
    nom: "l'aileron avant flexible",
    indices: [
      "Certains dans le garage pensent que l'aileron avant de {E} s'abaisse à haute vitesse. Rien de net sur nos images.",
      "Sur les caméras embarquées, l'aileron avant de {E} semble s'affaisser dans les lignes droites. À confirmer.",
      "Les images embarquées sont édifiantes : l'aileron avant de {E} plie franchement à pleine vitesse.",
    ],
  },
  arriere: {
    nom: "l'aileron arrière flexible",
    indices: [
      "On murmure que l'aileron arrière de {E} « respire » en ligne droite. Nos images ne montrent pas grand-chose.",
      "L'aileron arrière de {E} paraît s'ouvrir au-delà de 300 km/h. Notre aéro est intrigué.",
      "Nos mesures sont claires : l'aileron arrière de {E} s'ouvre d'un bon centimètre à pleine vitesse.",
    ],
  },
  plancher: {
    nom: "les patins du plancher",
    indices: [
      "Un mécanicien a cru voir une usure bizarre sous la voiture de {E}. Probablement rien.",
      "Les étincelles sous la voiture de {E} ne collent pas avec leur hauteur de caisse. Leurs patins de plancher interrogent.",
      "Il n'y a pas de doute : {E} roule plus bas que ce que les patins du plancher autorisent, on le voit sur toutes les images.",
    ],
  },
  energie: {
    nom: "le logiciel de gestion de l'énergie",
    indices: [
      "Des bruits courent sur le déploiement électrique de {E}. Rien de mesurable de notre côté.",
      "Les GPS montrent que {E} déploie son énergie d'une façon qui ressemble à du contournement du règlement.",
      "Nos données GPS sont formelles : {E} récupère et déploie plus d'énergie que la limite de 2026 ne le permet.",
    ],
  },
};
const LISTE_DOMAINES = Object.keys(DOMAINES) as Domaine[];

export interface Zone {
  domaine: Domaine;
  niveau: number; // 1 = à la limite, 2 = agressif
}

// Ce qu'une zone grise rapporte en note voiture (0,06 s/tour par point).
export const BONUS_ZONE = 0.5;
export function bonusZone(c: Carriere, id: string): number {
  return (c.politique?.zones[id]?.niveau ?? 0) * BONUS_ZONE;
}

// ——— La Commission F1 ———

type Position = "pour" | "contre";
export interface Vote {
  prop: string;
  msg: number;
  gpClos: number; // vote clos après ce Grand Prix
  base: Record<string, number>; // penchant de chaque écurie (> 0 : pour)
  choix?: Position | "abst";
  campagne?: boolean;
}

export interface Politique {
  ecurie: string; // écurie du joueur quand les relations ont été posées
  relations: Record<string, number>; // -50 (hostile) … +50 (allié)
  regles: { plafond: number; primes: "normal" | "egal" | "merite" };
  renforces: Domaine[]; // zones grises fermées par le règlement (tests renforcés)
  interdits: Domaine[]; // fermées cette saison par une directive technique
  enAttente: string[]; // propositions adoptées, en vigueur la saison prochaine
  vote: Vote | null;
  proposees: string[]; // propositions déjà votées cette saison
  historique: { annee: number; texte: string }[];
  zones: Record<string, Zone | null>;
  signales: string[]; // écuries déjà signalées par nos ingénieurs cette saison
  dettes: string[]; // écuries à qui on doit un service
  tds: number[]; // Grands Prix après lesquels tombe une directive technique
  numTD: number;
}

// Liens historiques entre écuries (équipe sœur, client moteur, vieilles rancœurs).
const LIENS: [string, string, number][] = [
  ["redbull", "racingbulls", 28],
  ["ferrari", "haas", 22],
  ["ferrari", "cadillac", 14],
  ["mercedes", "williams", 12],
  ["mercedes", "alpine", 10],
  ["mercedes", "mclaren", 6],
  ["mercedes", "redbull", -15],
  ["mclaren", "redbull", -10],
  ["ferrari", "redbull", -6],
  ["mclaren", "ferrari", -4],
];
function lien(a: string, b: string): number {
  const l = LIENS.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return l ? l[2] : 0;
}
// Écurie « grande sœur » dont une équipe suit souvent les votes.
function tutelle(id: string): string | null {
  const l = LIENS.find(([, y, v]) => y === id && v >= 20);
  return l ? l[0] : null;
}

export const COMMISSIONS = [4, 11, 18]; // après ces Grands Prix

interface Proposition {
  id: string;
  titre: string;
  expose: string;
  effet: string;
  fia: boolean; // soutenue par la FIA et la F1
  dispo: (c: Carriere, p: Politique) => boolean;
  interet: (c: Carriere, id: string) => number;
  appliquer: (c: Carriere, p: Politique) => string;
}

const taille = (id: string): number => ({ grande: 1, moyenne: 0, petite: -1 })[ECONOMIE[id].taille];
const rangOf = (c: Carriere, id: string): number => c.rangsPrecedents[id] ?? 6;
function retardMoteur(c: Carriere, id: string): number {
  const best = Math.max(...Object.values(c.moteurs).map((m) => m.puissance));
  return best - c.moteurs[ECURIE_PAR_ID.get(id)!.moteur].puissance;
}

function propTests(d: Domaine): Proposition {
  return {
    id: `tests-${d}`,
    titre: `Tests renforcés sur ${DOMAINES[d].nom}`,
    expose: `La FIA veut des tests de charge et de mesure bien plus sévères sur ${DOMAINES[d].nom}. Fini les interprétations créatives sur ce point.`,
    effet: `plus aucune écurie ne pourra exploiter ${DOMAINES[d].nom}`,
    fia: true,
    dispo: (_c, p) => !p.renforces.includes(d),
    interet: (c, id) => (c.politique?.zones[id]?.domaine === d ? -0.5 - 0.3 * c.politique.zones[id]!.niveau : 0.25),
    appliquer: (_c, p) => {
      p.renforces.push(d);
      return `Tests renforcés sur ${DOMAINES[d].nom} : cette zone grise est fermée.`;
    },
  };
}

export const PROPOSITIONS: Proposition[] = [
  {
    id: "plafond-plus",
    titre: "Relever le plafond budgétaire de 10 M$",
    expose: "Les grandes écuries invoquent l'inflation et les coûts du règlement 2026 pour relever le plafond.",
    effet: "plafond budgétaire +10 M$",
    fia: true,
    dispo: (_c, p) => p.regles.plafond < 255,
    interet: (_c, id) => taille(id) * 0.6 - 0.05,
    appliquer: (_c, p) => {
      p.regles.plafond += 10;
      return `Plafond budgétaire relevé à ${p.regles.plafond} M$.`;
    },
  },
  {
    id: "plafond-moins",
    titre: "Abaisser le plafond budgétaire de 10 M$",
    expose: "Les petites écuries réclament un plafond plus bas pour resserrer le plateau et assainir leurs comptes.",
    effet: "plafond budgétaire −10 M$",
    fia: false,
    dispo: (_c, p) => p.regles.plafond > 175,
    interet: (_c, id) => -taille(id) * 0.6 - 0.1,
    appliquer: (_c, p) => {
      p.regles.plafond -= 10;
      return `Plafond budgétaire abaissé à ${p.regles.plafond} M$.`;
    },
  },
  {
    id: "primes-egal",
    titre: "Répartir les primes de la F1 plus équitablement",
    expose: "Proposition de resserrer l'écart de primes entre le champion et le dernier du championnat constructeurs.",
    effet: "primes resserrées (écart −40 %)",
    fia: true,
    dispo: (_c, p) => p.regles.primes !== "egal",
    interet: (c, id) => (rangOf(c, id) - 6) / 5,
    appliquer: (_c, p) => {
      p.regles.primes = p.regles.primes === "merite" ? "normal" : "egal";
      return "Les primes de la F1 sont réparties plus équitablement.";
    },
  },
  {
    id: "primes-merite",
    titre: "Récompenser davantage les résultats dans les primes",
    expose: "Les écuries de tête veulent creuser l'écart de primes : « la F1, c'est la méritocratie ».",
    effet: "primes plus étalées (écart +40 %)",
    fia: false,
    dispo: (_c, p) => p.regles.primes !== "merite",
    interet: (c, id) => (6 - rangOf(c, id)) / 5,
    appliquer: (_c, p) => {
      p.regles.primes = p.regles.primes === "egal" ? "normal" : "merite";
      return "Les primes de la F1 récompensent davantage les résultats.";
    },
  },
  {
    id: "aduo",
    titre: "Rattrapage pour les motoristes en retard",
    expose: "Comme prévu par le règlement 2026, les motoristes nettement distancés obtiendraient des développements supplémentaires.",
    effet: "les moteurs en retard rattrapent une partie de leur écart",
    fia: true,
    dispo: (c) => Object.keys(c.moteurs).some((k) => Math.max(...Object.values(c.moteurs).map((m) => m.puissance)) - c.moteurs[k].puissance > 4),
    interet: (c, id) => Math.max(-1, Math.min(1, (retardMoteur(c, id) - 3) / 4)),
    appliquer: (c) => {
      const best = Math.max(...Object.values(c.moteurs).map((m) => m.puissance));
      const aides: string[] = [];
      for (const [k, m] of Object.entries(c.moteurs))
        if (best - m.puissance > 3) {
          m.puissance += (best - m.puissance - 3) * 0.5;
          aides.push(k);
        }
      return aides.length ? `Rattrapage moteur accordé à : ${aides.join(", ")}.` : "Aucun motoriste n'a eu besoin du rattrapage.";
    },
  },
  ...LISTE_DOMAINES.map(propTests),
];
const PROP_PAR_ID = new Map(PROPOSITIONS.map((p) => [p.id, p]));

// ——— Mise en place ———

function tirerZones(c: Carriere, p: Politique): void {
  for (const e of ECURIES) {
    if (e.id === c.ecurie) continue;
    const r = hasard();
    const possibles = LISTE_DOMAINES.filter((d) => !p.renforces.includes(d));
    p.zones[e.id] = possibles.length && r < 0.35 ? { domaine: choisir(possibles), niveau: r < 0.12 ? 2 : 1 } : null;
  }
}
function tirerTDs(p: Politique): void {
  p.tds = [];
  if (hasard() < 0.7) p.tds.push(5 + Math.floor(hasard() * 5));
  if (hasard() < 0.5) p.tds.push(14 + Math.floor(hasard() * 6));
}
function poserRelations(c: Carriere, p: Politique): void {
  p.ecurie = c.ecurie;
  p.relations = Object.fromEntries(ECURIES.filter((e) => e.id !== c.ecurie).map((e) => [e.id, lien(c.ecurie, e.id) + Math.round(entre(-5, 5))]));
  p.dettes = [];
  if (p.zones[c.ecurie] === undefined) p.zones[c.ecurie] = null;
}

export function initPolitique(c: Carriere): void {
  if (c.politique) {
    if (c.politique.ecurie !== c.ecurie) poserRelations(c, c.politique); // nouveau poste
    return;
  }
  const p: Politique = {
    ecurie: c.ecurie,
    relations: {},
    regles: { plafond: PLAFOND, primes: "normal" },
    renforces: [],
    interdits: [],
    enAttente: [],
    vote: null,
    proposees: [],
    historique: [],
    zones: {},
    signales: [],
    dettes: [],
    tds: [],
    numTD: 1,
  };
  tirerZones(c, p);
  tirerTDs(p);
  poserRelations(c, p);
  c.politique = p;
}

// ——— Règles en vigueur ———

export function plafond(c: Carriere): number {
  return c.politique?.regles.plafond ?? PLAFOND;
}
export function primeFOM(c: Carriere, rang: number): number {
  const base = PRIMES[Math.max(0, Math.min(PRIMES.length - 1, rang - 1))];
  const mode = c.politique?.regles.primes ?? "normal";
  if (mode === "normal") return base;
  const moy = PRIMES.reduce((s, x) => s + x, 0) / PRIMES.length;
  return moy + (base - moy) * (mode === "egal" ? 0.6 : 1.4);
}

export function texteRelation(v: number): string {
  return v >= 25 ? "Alliés" : v >= 8 ? "Bonnes" : v > -8 ? "Neutres" : v > -25 ? "Tendues" : "Hostiles";
}
export function changerRelation(p: Politique, id: string, d: number): void {
  if (p.relations[id] === undefined) return;
  p.relations[id] = Math.max(-50, Math.min(50, p.relations[id] + d));
}
const nomEq = (id: string): string => ECURIE_PAR_ID.get(id)!.nom;

// ——— Commission : ouverture et clôture ———

function penchant(c: Carriere, prop: Proposition, id: string): number {
  const propre = prop.interet(c, id);
  const t = tutelle(id);
  return t ? 0.5 * propre + 0.5 * prop.interet(c, t) : propre;
}

export function tendance(v: number): Position | "indecis" {
  return v > 0.3 ? "pour" : v < -0.3 ? "contre" : "indecis";
}

function ouvrirCommission(c: Carriere, p: Politique): void {
  const dispo = PROPOSITIONS.filter((x) => x.dispo(c, p) && !p.enAttente.includes(x.id) && !p.proposees.includes(x.id));
  if (!dispo.length) return;
  const prop = choisir(dispo);
  p.proposees.push(prop.id);
  const base: Record<string, number> = {};
  for (const e of ECURIES) if (e.id !== c.ecurie) base[e.id] = penchant(c, prop, e.id) + entre(-0.25, 0.25);
  const groupe = (t: string) => Object.keys(base).filter((id) => tendance(base[id]) === t).map(nomEq);
  const nous = penchant(c, prop, c.ecurie);
  const conseil = nous > 0.3 ? "À première vue, c'est plutôt bon pour nous." : nous < -0.3 ? "À première vue, ça nous dessert." : "Pour nous, l'enjeu est modeste.";
  const creanciers = p.dettes.filter((id) => Math.abs(base[id] ?? 0) > 0.3);
  const rappel = creanciers.length ? `\nOn leur doit un service : ${creanciers.map((id) => `${nomEq(id)} attend que tu votes ${tendance(base[id])}`).join(" ; ")}.` : "";
  const m = poster(
    c,
    "Commission F1",
    `Vote : ${prop.titre}`,
    `${prop.expose}\nEffet si adopté (saison prochaine) : ${prop.effet}.\n${prop.fia ? "La FIA et la F1 soutiennent le texte : il faut 6 écuries sur 11." : "La FIA et la F1 sont réservées : il faudra 8 écuries sur 11 pour passer outre."}\nTendance du paddock :\n• pour : ${groupe("pour").join(", ") || "personne"}\n• contre : ${groupe("contre").join(", ") || "personne"}\n• indécis : ${groupe("indecis").join(", ") || "personne"}\n${conseil}${rappel}\nFaire campagne peut rallier des indécis qui nous apprécient, mais ils attendront qu'on leur rende la pareille. Vote clos après le prochain Grand Prix.`,
    {
      important: true,
      actions: [
        { label: "Voter pour", code: "vote:pour:non" },
        { label: "Voter contre", code: "vote:contre:non" },
        { label: "Pour, et faire campagne", code: "vote:pour:oui" },
        { label: "Contre, et faire campagne", code: "vote:contre:oui" },
        { label: "S'abstenir", code: "vote:abst:non" },
      ],
    },
  );
  p.vote = { prop: prop.id, msg: m.id, gpClos: c.gpIndex + 1, base };
}

export function repondreVote(c: Carriere, choix: string, campagne: boolean): void {
  const v = c.politique?.vote;
  if (!v || v.choix) return;
  v.choix = choix === "pour" || choix === "contre" ? choix : "abst";
  v.campagne = campagne && v.choix !== "abst";
}

function clore(c: Carriere, p: Politique): void {
  const v = p.vote!;
  p.vote = null;
  const prop = PROP_PAR_ID.get(v.prop)!;
  const m = c.messages.find((x) => x.id === v.msg);
  if (m && !m.fait) m.fait = "Pas de vote (abstention)";
  const choix = v.choix ?? "abst";
  const signe = choix === "pour" ? 1 : choix === "contre" ? -1 : 0;
  const votes: Record<string, Position> = {};
  const rallies: string[] = [];
  for (const [id, b] of Object.entries(v.base)) {
    const rel = p.relations[id] ?? 0;
    let x = b;
    if (signe && Math.abs(b) < 0.35) x += signe * (0.08 + rel / 250); // notre position pèse un peu
    if (signe && v.campagne && Math.abs(b) < 0.45 && rel >= -10) x += signe * (0.3 + rel / 100);
    votes[id] = x > 0 ? "pour" : "contre";
    if (v.campagne && (b > 0 ? "pour" : "contre") !== votes[id] && votes[id] === choix) rallies.push(id);
  }
  if (signe) votes[c.ecurie] = choix as Position;
  const pour = Object.values(votes).filter((x) => x === "pour").length;
  const adopte = pour >= (prop.fia ? 6 : 8);
  // relations : on se souvient de qui a voté avec qui
  if (signe)
    for (const [id, b] of Object.entries(v.base)) {
      if (Math.abs(b) <= 0.3) continue;
      changerRelation(p, id, (b > 0 ? 1 : -1) === signe ? 3 : -3);
    }
  // les services rendus ou refusés
  const notes: string[] = [];
  for (const id of [...p.dettes]) {
    const b = v.base[id];
    if (b === undefined || Math.abs(b) <= 0.3) continue;
    p.dettes = p.dettes.filter((x) => x !== id);
    if ((b > 0 ? 1 : -1) === signe) {
      changerRelation(p, id, 4);
      notes.push(`${nomEq(id)} apprécie : on est quittes.`);
    } else {
      changerRelation(p, id, -15);
      notes.push(`${nomEq(id)} attendait notre soutien. Ils ne l'oublieront pas.`);
    }
  }
  for (const id of rallies) if (!p.dettes.includes(id)) p.dettes.push(id);
  if (rallies.length) notes.push(`Notre campagne a rallié ${rallies.map(nomEq).join(", ")}. On leur doit un service.`);
  if (adopte) p.enAttente.push(prop.id);
  const nous = choix === "abst" ? "abstention" : choix;
  p.historique.unshift({ annee: c.annee, texte: `${prop.titre} : ${adopte ? "adopté" : "rejeté"} (${pour} pour), nous : ${nous}` });
  if (p.historique.length > 40) p.historique.length = 40;
  const liste = (t: Position) => Object.keys(votes).filter((id) => votes[id] === t).map(nomEq).join(", ") || "personne";
  poster(
    c,
    "Commission F1",
    `${prop.titre} : ${adopte ? "adopté" : "rejeté"}`,
    `${pour} écuries pour, ${Object.keys(votes).length - pour} contre${choix === "abst" ? " (nous nous sommes abstenus)" : ""}.\nPour : ${liste("pour")}\nContre : ${liste("contre")}\n${adopte ? `Effet dès la saison prochaine : ${prop.effet}.` : "Le texte est enterré pour cette saison."}${notes.length ? "\n" + notes.join("\n") : ""}`,
    { important: true },
  );
}

// ——— Réclamations et disqualifications ———

// Disqualifie une écurie du dernier Grand Prix : ses voitures perdent leur
// place et leurs points, ceux qui étaient derrière remontent.
export function disqualifier(c: Carriere, id: string): string | null {
  const r = c.resultats[c.resultats.length - 1];
  if (!r) return null;
  const mesPoints = () => r.lignes.filter((l) => l.ecurie === c.ecurie).reduce((s, l) => s + l.points, 0);
  const mesPlaces = () => r.lignes.filter((l) => l.ecurie === c.ecurie && l.position !== null).map((l) => l.position!);
  const avantPts = mesPoints();
  const avantPl = mesPlaces();
  const classes = r.lignes.filter((l) => l.position !== null).sort((a, b) => a.position! - b.position!);
  let pos = 1;
  for (const l of classes) {
    if (l.ecurie === id) {
      l.position = null;
      l.points = 0;
      continue;
    }
    l.position = pos;
    l.points = POINTS[pos - 1] ?? 0;
    pos++;
  }
  const apresPl = mesPlaces();
  c.stats.points += mesPoints() - avantPts;
  c.stats.victoires += apresPl.filter((x) => x === 1).length - avantPl.filter((x) => x === 1).length;
  const dPodiums = apresPl.filter((x) => x <= 3).length - avantPl.filter((x) => x <= 3).length;
  c.stats.podiums += dPodiums;
  c.podiumsSaison += dPodiums;
  return r.gp;
}

export function repondreReclamation(c: Carriere, cible: string, choix: string): string {
  const p = c.politique!;
  const [id, dom] = cible.split("-") as [string, Domaine];
  if (choix === "non") return "On laisse courir";
  if (choix === "clarif") {
    directive(c, dom, "à notre demande");
    return "Clarification demandée à la FIA";
  }
  const z = p.zones[id];
  const fondee = !!z && z.domaine === dom && z.niveau > 0;
  if (fondee && hasard() < 0.45 + 0.25 * z!.niveau) {
    disqualifier(c, id);
    p.zones[id] = null;
    changerRelation(p, id, -20);
    c.reputation = Math.min(100, c.reputation + 3);
    p.historique.unshift({ annee: c.annee, texte: `Notre réclamation contre ${nomEq(id)} (${DOMAINES[dom].nom}) : acceptée, ${nomEq(id)} disqualifiée` });
    poster(c, "FIA", `Réclamation acceptée : ${nomEq(id)} disqualifiée`, `Après démontage et mesures, les commissaires jugent ${DOMAINES[dom].nom} de ${nomEq(id)} non conforme. Ses deux voitures sont disqualifiées de la dernière course et les points redistribués. La pièce devra être modifiée.\nLe paddock salue un coup bien joué, mais ${nomEq(id)} fulmine.`, { important: true });
    return "Réclamation déposée : acceptée";
  }
  changerRelation(p, id, -10);
  c.reputation = Math.max(0, c.reputation - 2);
  p.historique.unshift({ annee: c.annee, texte: `Notre réclamation contre ${nomEq(id)} (${DOMAINES[dom].nom}) : rejetée` });
  poster(c, "FIA", `Réclamation contre ${nomEq(id)} rejetée`, `Les commissaires n'ont rien trouvé de non conforme sur ${DOMAINES[dom].nom} de ${nomEq(id)}. La caution est perdue, et ${nomEq(id)} n'a pas apprécié d'être accusée.`, { important: true });
  return "Réclamation déposée : rejetée";
}

// La FIA publie une directive technique qui ferme une zone grise pour la saison.
function directive(c: Carriere, dom: Domaine, origine: string): void {
  const p = c.politique!;
  if (!p.interdits.includes(dom)) p.interdits.push(dom);
  const touches: string[] = [];
  for (const [id, z] of Object.entries(p.zones))
    if (z?.domaine === dom) {
      p.zones[id] = null;
      if (id !== c.ecurie) {
        touches.push(nomEq(id));
        if (origine) changerRelation(p, id, -4);
      }
    }
  const num = String(p.numTD++).padStart(3, "0");
  p.historique.unshift({ annee: c.annee, texte: `Directive technique TD${num} sur ${DOMAINES[dom].nom}${origine ? ` (${origine})` : ""}` });
  poster(
    c,
    "FIA",
    `Directive technique TD${num} : ${DOMAINES[dom].nom}`,
    `La FIA durcit les contrôles sur ${DOMAINES[dom].nom}${origine ? `, ${origine}` : ""}, avec effet immédiat.\n${touches.length ? `Dans le paddock, on dit que ${touches.join(", ")} vont perdre du temps.` : "Personne ne semble touché, officiellement."}`,
    { important: !!origine },
  );
}

// ——— Notre propre interprétation du règlement ———

export function niveauAudace(c: Carriere): number {
  return c.politique?.zones[c.ecurie]?.niveau ?? 0;
}
export function domaineAudace(c: Carriere): Domaine | null {
  return c.politique?.zones[c.ecurie]?.domaine ?? null;
}
export function changerAudace(c: Carriere, niveau: number): string {
  const p = c.politique!;
  const avant = p.zones[c.ecurie];
  const n = Math.max(0, Math.min(2, niveau));
  if (n === (avant?.niveau ?? 0)) return "C'est déjà notre ligne.";
  if (n === 0) {
    p.zones[c.ecurie] = null;
    return "On revient à une lecture stricte du règlement.";
  }
  const libres = LISTE_DOMAINES.filter((d) => !p.renforces.includes(d) && !p.interdits.includes(d));
  const dom = avant && libres.includes(avant.domaine) ? avant.domaine : libres.length ? choisir(libres) : null;
  if (!dom) return "Le règlement est verrouillé partout : plus aucune zone grise à exploiter cette saison.";
  const cout = 2 * (n - (avant?.niveau ?? 0));
  if (cout > 0) ecrire(c, `Développement en zone grise (${DOMAINES[dom].nom})`, -cout, "Développement", true);
  p.zones[c.ecurie] = { domaine: dom, niveau: n };
  return `Le bureau d'études travaille sur ${DOMAINES[dom].nom}${cout > 0 ? ` (${m$(cout)})` : ""}.`;
}

// ——— Après chaque course ———

export function politiqueApresCourse(c: Carriere): void {
  initPolitique(c);
  const p = c.politique!;
  if (p.vote && c.gpIndex >= p.vote.gpClos) clore(c, p);
  if (COMMISSIONS.includes(c.gpIndex) && !p.vote) ouvrirCommission(c, p);
  // une réclamation contre nous ?
  const n = niveauAudace(c);
  const rivaux = Object.keys(p.relations);
  if (n > 0 && rivaux.length) {
    const pire = Math.min(...rivaux.map((id) => p.relations[id]));
    if (hasard() < 0.02 * n * (1 + Math.max(0, -pire) / 25)) {
      const plaignant = choisir(rivaux.filter((id) => p.relations[id] <= pire + 5));
      const dom = p.zones[c.ecurie]!.domaine;
      if (hasard() < 0.1 + 0.25 * n) {
        disqualifier(c, c.ecurie);
        p.zones[c.ecurie] = null;
        ecrire(c, "Amende FIA (non-conformité technique)", -0.5, "Amende", false);
        c.reputation = Math.max(0, c.reputation - 6);
        p.historique.unshift({ annee: c.annee, texte: `Réclamation de ${nomEq(plaignant)} contre nous (${DOMAINES[dom].nom}) : acceptée, nous sommes disqualifiés` });
        poster(c, "FIA", "Disqualifiés après une réclamation", `${nomEq(plaignant)} a déposé une réclamation contre ${DOMAINES[dom].nom} de nos voitures. Les commissaires l'ont jugée fondée : nos deux voitures sont disqualifiées de la dernière course, et l'écurie écope d'une amende de 0,5 M$. Il faut revenir à une pièce conforme.`, { important: true });
      } else {
        changerRelation(p, plaignant, -8);
        p.historique.unshift({ annee: c.annee, texte: `Réclamation de ${nomEq(plaignant)} contre nous (${DOMAINES[dom].nom}) : rejetée` });
        poster(c, "FIA", `Réclamation de ${nomEq(plaignant)} rejetée`, `${nomEq(plaignant)} contestait ${DOMAINES[dom].nom} de nos voitures. Les commissaires n'ont rien trouvé à redire. On est passés près : notre interprétation reste risquée.`, { important: true });
      }
    }
  }
  // une directive technique programmée
  if (p.tds.includes(c.gpIndex)) {
    const actives = Object.values(p.zones).filter((z): z is Zone => !!z).map((z) => z.domaine);
    const libres = LISTE_DOMAINES.filter((d) => !p.interdits.includes(d) && !p.renforces.includes(d));
    const dom = actives.length && hasard() < 0.7 ? choisir(actives) : libres.length ? choisir(libres) : null;
    if (dom) directive(c, dom, "");
  }
  // nos ingénieurs repèrent quelque chose chez un rival
  for (const e of ECURIES) {
    if (e.id === c.ecurie || p.signales.includes(e.id)) continue;
    const z = p.zones[e.id];
    const proba = z ? 0.04 + 0.05 * z.niveau : 0.005;
    if (hasard() >= proba) continue;
    const libres = LISTE_DOMAINES.filter((d) => !p.renforces.includes(d) && !p.interdits.includes(d));
    const dom = z ? z.domaine : libres.length ? choisir(libres) : null;
    if (!dom) continue;
    p.signales.push(e.id);
    const indice = DOMAINES[dom].indices[z ? z.niveau : 0].replace("{E}", e.nom);
    poster(c, "Direction technique", `${e.nom} : ${DOMAINES[dom].nom} suspect`, `${indice}\nOn peut déposer une réclamation (si elle est rejetée, on perd la face et ${e.nom} nous en voudra), demander discrètement une clarification à la FIA (une directive technique fermerait la zone grise pour tout le monde, nous compris), ou laisser courir.`, {
      important: true,
      actions: [
        { label: "Déposer une réclamation", code: `reclam:${e.id}-${dom}:oui` },
        { label: "Demander une clarification", code: `reclam:${e.id}-${dom}:clarif` },
        { label: "Laisser courir", code: `reclam:${e.id}-${dom}:non` },
      ],
    });
    break;
  }
}

// ——— Fin de saison ———

export function politiqueFinDeSaison(c: Carriere, grandReglement: boolean): string[] {
  initPolitique(c);
  const p = c.politique!;
  if (p.vote) clore(c, p);
  const lignes = p.enAttente.map((id) => PROP_PAR_ID.get(id)!.appliquer(c, p));
  p.enAttente = [];
  if (grandReglement) {
    p.renforces = [];
    p.zones = {};
    lignes.push("Nouveau règlement technique : toutes les zones grises sont à redécouvrir.");
  }
  p.interdits = [];
  p.signales = [];
  p.proposees = [];
  if (p.zones[c.ecurie] && p.renforces.includes(p.zones[c.ecurie]!.domaine)) p.zones[c.ecurie] = null;
  if (p.zones[c.ecurie] === undefined) p.zones[c.ecurie] = null;
  tirerZones(c, p);
  tirerTDs(p);
  // les rancœurs s'estompent un peu chaque hiver
  for (const id of Object.keys(p.relations)) p.relations[id] = Math.round(p.relations[id] * 0.8 + lien(c.ecurie, id) * 0.2);
  return lignes;
}
