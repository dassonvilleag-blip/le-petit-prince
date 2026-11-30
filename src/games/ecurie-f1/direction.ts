// Écurie F1 — la direction : chaque écurie a son patron, avec son caractère
// (patience, exigence, priorités). Il fixe des objectifs multiples (résultats,
// finances, jeunes, image, contraintes) et te juge sur l'ensemble. Les team
// principals des écuries rivales vivent aussi : ils sont jugés, limogés et
// remplacés, et c'est souvent comme ça que des postes s'ouvrent pour toi.

import { CALENDRIER, ECONOMIE, ECURIES, ECURIE_PAR_ID, NOMS, PILOTE_PAR_ID, PRENOMS } from "./data.ts";
import { plafond } from "./politique.ts";
import type { Carriere } from "./state.ts";
import { choisir, entre, hasard, minuscule, poster } from "./outils.ts";
import { heuresParSemaine } from "./usine.ts";
import { sponsorsInitiaux } from "./argent.ts";
import { libererJeune, mesPilotesIds } from "./equipe.ts";
import { echangerStaff } from "./staff.ts";
import { PROFILS_ECURIES, TP_LIBRES, type ProfilEcurie } from "./monde.ts";

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
const nomE = (id: string): string => ECURIE_PAR_ID.get(id)!.nom;

export function profil(id: string): ProfilEcurie {
  return PROFILS_ECURIES[id];
}
// Signature des messages du patron (son vrai nom).
export function patron(c: Carriere): string {
  return profil(c.ecurie).patron;
}

export function texteConfiance(x: number): string {
  return x >= 80 ? "Totale" : x >= 60 ? "Solide" : x >= 40 ? "Fragile" : x >= 20 ? "En danger" : "Au bord du renvoi";
}
export function texteReputation(x: number): string {
  return x >= 85 ? "Légende du paddock" : x >= 70 ? "Très respecté" : x >= 55 ? "Reconnu" : x >= 40 ? "En devenir" : "Inconnu";
}

// ——— Objectifs de la saison ———

export type TypeObjectif = "rang" | "finances" | "jeunes" | "academie" | "image" | "garder";
export interface Objectif {
  type: TypeObjectif;
  texte: string;
  poids: number;
  cible: number;
}

export function fixerObjectif(c: Carriere): void {
  const p = profil(c.ecurie);
  const r = c.rangPrecedent;
  c.objectifRang = clamp(r - p.exigence, 1, 11);
  const o: Objectif[] = [
    {
      type: "rang",
      texte: c.objectifRang === 1 ? "Gagner le championnat constructeurs" : `Finir P${c.objectifRang} ou mieux chez les constructeurs`,
      poids: p.priorites.resultats,
      cible: c.objectifRang,
    },
  ];
  const cibleTreso = p.priorites.finances >= 3 ? Math.round(ECONOMIE[c.ecurie].tresorerie * 0.8) : 0;
  o.push({
    type: "finances",
    texte: cibleTreso > 0 ? `Finir l'année avec au moins ${cibleTreso} M$ en caisse, sans dépasser le plafond` : "Respecter le plafond budgétaire et garder une trésorerie positive",
    poids: p.priorites.finances,
    cible: cibleTreso,
  });
  if (p.jeunesMaison) o.push({ type: "jeunes", texte: "Faire rouler un jeune de 23 ans ou moins comme titulaire", poids: p.priorites.jeunes, cible: 23 });
  else if (p.priorites.jeunes >= 1.5) o.push({ type: "academie", texte: "Avoir au moins 2 jeunes en formation dans l'académie", poids: p.priorites.jeunes, cible: 2 });
  if (p.priorites.image >= 1.5) o.push({ type: "image", texte: "Garder les sponsors satisfaits (60 % en moyenne)", poids: p.priorites.image, cible: 60 });
  if (p.garder) o.push({ type: "garder", texte: `Garder ${PILOTE_PAR_ID.get(p.garder)?.nom ?? p.garder} comme titulaire`, poids: 3, cible: 0 });
  c.objectifs = o;
  c.alerteGarder = false;
}

function rangActuel(c: Carriere): number {
  if (c.resultats.length < 1) return c.rangPrecedent;
  const pts: Record<string, number> = {};
  for (const r of c.resultats) for (const l of [...r.lignes, ...(r.sprint ?? [])]) pts[l.ecurie] = (pts[l.ecurie] ?? 0) + l.points;
  return ECURIES.map((e) => e.id).sort((a, b) => (pts[b] ?? 0) - (pts[a] ?? 0)).indexOf(c.ecurie) + 1;
}

// Degré d'atteinte d'un objectif, de 0 à 1.
export function atteinte(c: Carriere, o: Objectif): number {
  switch (o.type) {
    case "rang": {
      // faire mieux que l'objectif compte aussi (jusqu'à +40 %)
      const r = rangActuel(c);
      return r <= o.cible ? Math.min(1.4, 1 + (o.cible - r) * 0.15) : Math.max(0, 1 - (r - o.cible) * 0.35);
    }
    case "finances":
      if (c.depensesPlafond > plafond(c)) return 0;
      return c.tresorerie >= o.cible ? 1 : Math.max(0, 1 - (o.cible - c.tresorerie) / 25);
    case "jeunes":
      return mesPilotesIds(c).some((id) => c.annee - c.pilotes[id].naissance <= o.cible) ? 1 : 0;
    case "academie":
      return Math.min(1, c.academie.length / o.cible);
    case "image": {
      const s = c.sponsors.length ? c.sponsors.reduce((t, x) => t + x.satisfaction, 0) / c.sponsors.length : 50;
      return Math.min(1, s / o.cible);
    }
    case "garder":
      return (c.alignement[c.ecurie] ?? []).includes(profil(c.ecurie).garder!) && !c.precontrats.some((x) => x.remplace === profil(c.ecurie).garder) ? 1 : 0;
  }
}

export function etatObjectif(c: Carriere, o: Objectif): "ok" | "limite" | "ko" {
  const a = atteinte(c, o);
  return a >= 0.99 ? "ok" : a >= 0.6 ? "limite" : "ko";
}

// Humeur du patron sur l'ensemble de ses objectifs (0 à ~1,2).
function bilan(c: Carriere): number {
  const total = c.objectifs.reduce((s, o) => s + o.poids, 0);
  return c.objectifs.reduce((s, o) => s + o.poids * atteinte(c, o), 0) / Math.max(1, total);
}
// La confiance que cette humeur justifie : tout atteint = 80, moitié = 25.
export function confianceVisee(c: Carriere): number {
  return clamp(110 * bilan(c) - 30, 0, 100);
}
// Nouveau team principal : état de grâce pendant sa première saison.
function enGrace(c: Carriere): boolean {
  return (c.directeurs[c.ecurie]?.depuis ?? 0) >= c.annee;
}

// ——— Confiance du patron ———

export function changerConfiance(c: Carriere, d: number): void {
  const avant = c.confiance;
  // un patron impatient réagit plus fort aux mauvaises nouvelles
  if (d < 0) d /= Math.sqrt(profil(c.ecurie).patience) * (enGrace(c) ? 1.5 : 1);
  c.confiance = clamp(c.confiance + d, 0, 100);
  const nom = nomE(c.ecurie);
  if (avant >= 45 && c.confiance < 45)
    poster(c, patron(c), "Je m'inquiète", `Les résultats ne sont pas au niveau. Je te rappelle tes objectifs :\n${c.objectifs.map((o) => `• ${o.texte}`).join("\n")}\nJe compte sur toi pour redresser la barre.`, { important: true });
  if (avant >= 25 && c.confiance < 25)
    poster(c, patron(c), "Dernier avertissement", `Je vais être clair : si ça ne s'améliore pas très vite, ${nom} changera de team principal.`, { important: true });
  if (c.confiance <= 8 && !c.licencie) licencier(c);
}

function poidsRelatif(c: Carriere, k: keyof ProfilEcurie["priorites"]): number {
  const p = profil(c.ecurie).priorites;
  return (p[k] * 2.5) / (p.resultats + p.finances + p.jeunes + p.image);
}

// Après chaque Grand Prix.
// La confiance glisse vers ce que justifie la situation, plus vite en fin de
// saison et chez un patron impatient ; les promesses à la presse s'y ajoutent.
export function directionApresCourse(c: Carriere, _rang: number, meilleurePlace: number | null, points: number): void {
  const avancement = c.gpIndex / CALENDRIER.length;
  const k = (0.08 * (0.5 + avancement)) / Math.sqrt(profil(c.ecurie).patience) * (enGrace(c) ? 0.6 : 1);
  let d = (confianceVisee(c) - c.confiance) * k;
  const a = c.annonce;
  if (a === "victoire") {
    if (meilleurePlace === 1) (d += 2), (c.reputation += 3);
    else if (!meilleurePlace || meilleurePlace > 3) (d -= 2), (c.reputation -= 3);
  } else if (a === "podium") {
    if (meilleurePlace && meilleurePlace <= 3) (d += 1), (c.reputation += 2);
    else if (!meilleurePlace || meilleurePlace > 6) (d -= 1), (c.reputation -= 2);
  } else if (a === "points") {
    if (points > 0) c.reputation += 1;
    else (d -= 1), (c.reputation -= 1);
  }
  c.annonce = null;
  if (meilleurePlace === 1) c.reputation += 1.5;
  c.reputation = clamp(c.reputation, 0, 100);
  changerConfiance(c, d);
  rivauxApresCourse(c);
}

export function directionSemaine(c: Carriere, f: number): void {
  if (c.licencie) return;
  if (c.tresorerie < 0) changerConfiance(c, -1 * f * poidsRelatif(c, "finances"));
  // contrainte : le pilote intouchable
  const g = c.objectifs.find((o) => o.type === "garder");
  if (g && !c.alerteGarder && atteinte(c, g) === 0) {
    c.alerteGarder = true;
    const nomP = PILOTE_PAR_ID.get(profil(c.ecurie).garder!)?.nom ?? "";
    poster(c, patron(c), `${nomP}, c'est non négociable`, `Je viens d'apprendre que tu comptes te passer de ${nomP}. Je te l'ai dit dès le premier jour : il reste. Tu as franchi une ligne.`, { important: true });
    changerConfiance(c, -20);
  }
}

// Fin de saison : bilan sur tous les objectifs, réputation, renvoi ou offres.
export function directionFinDeSaison(c: Carriere, rangFinal: number, titrePilote: boolean): void {
  const ecart = c.objectifRang - rangFinal;
  c.reputation = clamp(c.reputation + ecart * 3 + (rangFinal === 1 ? 10 : 0) + (titrePilote ? 8 : 0), 0, 100);
  const note = bilan(c);
  const visee = confianceVisee(c);
  const details = c.objectifs.map((o) => `${etatObjectif(c, o) === "ok" ? "✅" : etatObjectif(c, o) === "limite" ? "🟠" : "❌"} ${o.texte}`).join("\n");
  rivauxFinDeSaison(c);
  if (c.licencie) return;
  // le bilan de fin d'année pèse lourd : la confiance rejoint en grande partie ce qu'il justifie
  changerConfiance(c, (visee - c.confiance) * (enGrace(c) ? 0.45 : 0.6));
  if (!c.licencie && c.confiance <= 18) licencier(c);
  else if (!c.licencie) {
    poster(
      c,
      patron(c),
      "Bilan de la saison",
      `${note >= 0.85 ? "Saison réussie. Bravo, on continue ensemble." : note >= 0.6 ? "Une saison correcte, sans plus. J'attends mieux l'an prochain." : "Ce n'est pas suffisant. Ma patience a des limites."}\n${details}`,
      { important: true },
    );
    if (c.reputation >= 62) proposerPostes(c, false);
  }
}

function licencier(c: Carriere): void {
  c.licencie = true;
  const nom = nomE(c.ecurie);
  poster(c, patron(c), "Fin de l'aventure", `La confiance n'est plus là. ${nom} se sépare de toi avec effet immédiat.\nD'autres écuries se sont renseignées sur toi : leurs propositions arrivent dans la messagerie.`, { important: true });
  c.reputation = clamp(c.reputation - 10, 0, 100);
  nommerTP(c, c.ecurie, true);
  proposerPostes(c, true);
}

// ——— Le marché des team principals ———

function nouveauNom(): string {
  return `${choisir(PRENOMS)} ${choisir(NOMS)}`;
}

// Une écurie choisit un nouveau team principal (parmi les libres, sinon une
// promotion interne).
function nommerTP(c: Carriere, ecurie: string, interim: boolean): string {
  const libres = c.tpLibres.filter((n) => n !== profil(ecurie).patron);
  const nom = libres.length && hasard() < 0.75 ? choisir(libres) : nouveauNom();
  c.tpLibres = c.tpLibres.filter((n) => n !== nom);
  c.directeurs[ecurie] = { nom, depuis: c.annee, credit: 60 };
  poster(c, "Paddock", `${nom} prend la tête de ${nomE(ecurie)}`, `${nomE(ecurie)} annonce la nomination de ${nom} au poste de team principal${interim ? ", avec effet immédiat" : ""}.`);
  return nom;
}

function limogerRival(c: Carriere, ecurie: string): void {
  const d = c.directeurs[ecurie];
  const p = profil(ecurie);
  if (!d || d.nom === p.patron) {
    // le patron dirigeait lui-même : il nomme quelqu'un
    poster(c, "Paddock", `${p.patron} cède sa place à ${nomE(ecurie)}`, `${p.patron} reste ${minuscule(p.titrePatron)}, mais confie la direction de l'écurie à quelqu'un d'autre.`);
  } else {
    poster(c, "Paddock", `${d.nom} limogé par ${nomE(ecurie)}`, `Les résultats n'ont pas suivi : ${nomE(ecurie)} se sépare de son team principal, ${d.nom}.`);
    if (!c.tpLibres.includes(d.nom)) c.tpLibres.push(d.nom);
  }
  c.vacances = [...(c.vacances ?? []).filter((x) => x !== ecurie), ecurie];
  nommerTP(c, ecurie, c.gpIndex > 0 && c.gpIndex < CALENDRIER.length);
}

function rangsDuMoment(c: Carriere): Record<string, number> {
  const pts: Record<string, number> = {};
  for (const r of c.resultats) for (const l of [...r.lignes, ...(r.sprint ?? [])]) pts[l.ecurie] = (pts[l.ecurie] ?? 0) + l.points;
  return Object.fromEntries(
    ECURIES.map((e) => e.id)
      .sort((a, b) => (pts[b] ?? 0) - (pts[a] ?? 0))
      .map((id, i) => [id, i + 1]),
  );
}

function rivauxApresCourse(c: Carriere): void {
  if (c.resultats.length < 4) return;
  const rangs = rangsDuMoment(c);
  for (const e of ECURIES) {
    if (e.id === c.ecurie && !c.licencie) continue;
    const d = c.directeurs[e.id];
    if (!d) continue;
    const attendu = clamp(c.rangsPrecedents[e.id] - profil(e.id).exigence, 1, 11);
    d.credit = clamp(d.credit + clamp((attendu - rangs[e.id]) * 0.35, -1.5, 1) / (rangs[e.id] > attendu ? profil(e.id).patience : 1), 0, 100);
    // limogeage en cours de saison : rare, seulement en pleine crise
    if (d.credit < 12 && c.gpIndex >= 10 && d.depuis < c.annee && hasard() < 0.15) limogerRival(c, e.id);
  }
}

function rivauxFinDeSaison(c: Carriere): void {
  c.vacances = [];
  const rangs = rangsDuMoment(c);
  for (const e of ECURIES) {
    if (e.id === c.ecurie && !c.licencie) continue;
    const d = c.directeurs[e.id];
    if (!d) continue;
    const attendu = clamp(c.rangsPrecedents[e.id] - profil(e.id).exigence, 1, 11);
    const ecart = attendu - rangs[e.id];
    d.credit = clamp(d.credit + (ecart >= 0 ? ecart * 6 + 5 : (ecart * 9) / profil(e.id).patience), 0, 100);
    if (d.credit < 25 && d.depuis < c.annee && hasard() < 0.55) limogerRival(c, e.id);
  }
}

// ——— Offres d'emploi ———

function proposerPostes(c: Carriere, urgence: boolean): void {
  const classement = c.rangsPrecedents;
  const candidats = ECURIES.filter((e) => e.id !== c.ecurie).sort((a, b) => classement[a.id] - classement[b.id]);
  // plus la réputation est haute, plus les grosses écuries s'intéressent à toi
  const accessibles = candidats.filter((e) => classement[e.id] >= 11 - Math.round(c.reputation / 9));
  // les écuries qui viennent de limoger leur patron cherchent en priorité
  const vacantes = accessibles.filter((e) => (c.vacances ?? []).includes(e.id));
  const autres = accessibles.filter((e) => !(c.vacances ?? []).includes(e.id) && (c.directeurs[e.id]?.credit ?? 60) < 45);
  const pool = [...vacantes, ...autres].length ? [...vacantes, ...autres] : urgence ? candidats.slice(-3) : [];
  const n = urgence ? Math.min(3, pool.length) : hasard() < 0.6 ? 1 : 0;
  const choisis = [...vacantes.slice(0, n), ...[...pool.filter((e) => !vacantes.includes(e))].sort(() => hasard() - 0.5)].slice(0, n);
  if (urgence && !choisis.length) choisis.push(candidats[candidats.length - 1]);
  for (const e of choisis) {
    const p = profil(e.id);
    poster(
      c,
      p.patron,
      `${e.nom} te propose le poste de team principal`,
      `${p.patron} (${minuscule(p.titrePatron)}) te contacte : ${e.nom} (P${classement[e.id]} l'an dernier) cherche un team principal${urgence ? " et veut quelqu'un tout de suite" : " pour la saison prochaine"}.\n« ${p.devise} »\nBudget de départ : ${ECONOMIE[e.id].tresorerie} M$, installations ${ECONOMIE[e.id].taille === "grande" ? "de premier plan" : ECONOMIE[e.id].taille === "moyenne" ? "correctes" : "modestes"}.${urgence ? "" : "\nAccepter, c'est quitter ton écurie actuelle avant la reprise."}`,
      { important: true, actions: [{ label: "Accepter le poste", code: `poste:${e.id}:oui` }, ...(urgence ? [] : [{ label: "Refuser", code: `poste:${e.id}:non` }])] },
    );
  }
}

// Prise de poste dans une autre écurie : tout ce qui n'appartient qu'au
// joueur (argent, sponsors, staff, projets, installations) repart de zéro.
export function changerEcurie(c: Carriere, id: string): void {
  const ancienne = c.ecurie;
  const avant = nomE(ancienne);
  for (const j of [...c.academie]) libererJeune(c, j);
  // l'écurie quittée se trouve un nouveau patron (si ce n'est pas déjà fait)
  if (!c.licencie) nommerTP(c, ancienne, c.gpIndex > 0 && c.gpIndex < CALENDRIER.length);
  // celui qui dirigeait l'écurie qu'on rejoint s'en va
  const sortant = c.directeurs[id]?.nom;
  if (sortant && sortant !== profil(id).patron && !c.tpLibres.includes(sortant)) c.tpLibres.push(sortant);
  c.directeurs[id] = { nom: c.joueur.nom, depuis: c.annee, credit: 60 };
  c.ecurie = id;
  const eco = ECONOMIE[id];
  const enCours = c.gpIndex > 0 && c.gpIndex < CALENDRIER.length;
  c.tresorerie = eco.tresorerie * (enCours ? 0.6 : 1);
  c.depensesPlafond = enCours ? 215 * (c.gpIndex / CALENDRIER.length) * 0.85 : 0;
  c.projets = [];
  c.installations = { ...eco.installations };
  c.chantier = null;
  c.effortFutur = 0;
  c.offresPilotes = [];
  c.precontrats = [];
  c.offres = [];
  c.rangPrecedent = c.rangsPrecedents[id];
  c.heures = heuresParSemaine(c.rangPrecedent) * 2;
  sponsorsInitiaux(c, c.rangPrecedent);
  echangerStaff(c, ancienne, id);
  c.demandes = [];
  c.confiance = 60;
  c.licencie = false;
  c.alertePlafond = false;
  c.alerteTresorerie = false;
  c.alerteContrats = false;
  fixerObjectif(c);
  for (const m of c.messages) if (m.actions && !m.fait) m.fait = m.actions.some((a) => a.code === `poste:${id}:oui`) ? "Poste accepté" : "Sans objet";
  const p = profil(id);
  poster(c, p.patron, `Bienvenue chez ${nomE(id)}`, `Après ${avant}, te voilà à la tête de ${nomE(id)}.\n« ${p.devise} »\nTes objectifs :\n${c.objectifs.map((o) => `• ${o.texte}`).join("\n")}`, { important: true });
}

export function repondrePoste(c: Carriere, id: string, oui: boolean): void {
  if (oui) changerEcurie(c, id);
}

export function confianceInitiale(): number {
  return Math.round(entre(58, 66));
}

// Les team principals au début d'une carrière : les vrais, sauf dans
// l'écurie du joueur.
export function directeursInitiaux(c: Carriere): void {
  c.directeurs = {};
  c.tpLibres = [...TP_LIBRES];
  for (const e of ECURIES) {
    const p = profil(e.id);
    if (e.id === c.ecurie) {
      if (p.tp !== p.patron) c.tpLibres.push(p.tp);
      c.directeurs[e.id] = { nom: c.joueur.nom, depuis: c.annee, credit: 60 };
    } else c.directeurs[e.id] = { nom: p.tp, depuis: c.annee - 2, credit: 55 + entre(0, 15) };
  }
}
