// Écurie F1 — la délégation, comme dans FM : chaque tâche peut être confiée
// au membre du staff concerné. Il agit selon son niveau, te demande ton
// accord pour les grosses décisions et t'envoie un rapport chaque mois.

import { PIECES, type Piece, type Role } from "./data.ts";
import { plafond } from "./politique.ts";
import type { Carriere } from "./state.ts";
import { MOIS } from "./outils.ts";
import { choisir, hasard, m$, poster } from "./outils.ts";
import { AMBITIONS, EFFORTS, emplacements, lancerProjet, peutLancer, type Ambition } from "./usine.ts";
import { PLACES_ACADEMIE, STATUTS, agePilote, demandeSalaire, faireOffre, mesPilotesIds, noteGlobale, recruterJeune, repondreContre, type Statut } from "./equipe.ts";
import { repondreSponsor } from "./argent.ts";
import { lancerMission, potentielEstime } from "./jeunes.ts";
import { PDG_COMMERCIAL, PROFILS_ECURIES } from "./monde.ts";
import { PILOTE_PAR_ID } from "./data.ts";

export type Tache = "rd" | "sponsors" | "contrats" | "academie" | "weekend" | "presse";
export const TACHES: { id: Tache; nom: string; role: Role | "attache"; aide: string }[] = [
  { id: "rd", nom: "Développement de la voiture", role: "dt", aide: "lance les projets de R&D et prépare la voiture de l'an prochain. Il te demande ton accord avant un gros package." },
  { id: "sponsors", nom: "Sponsors", role: "commercial", aide: "répond aux offres de sponsoring et choisit les meilleurs partenaires." },
  { id: "contrats", nom: "Contrats des pilotes", role: "sportif", aide: "propose les prolongations et les recrues, répond aux contre-offres. Il te demande ton accord avant toute offre." },
  { id: "academie", nom: "Académie et recrutement", role: "sportif", aide: "envoie le recruteur en mission et recrute les jeunes les plus prometteurs quand une place se libère." },
  { id: "weekend", nom: "Essais et qualifications", role: "stratege", aide: "choisit les programmes d'essais et la prise de risque en qualif, et met les ingénieurs en mode auto pendant la course. Tu peux toujours regarder et reprendre la main." },
  { id: "presse", nom: "Conférences de presse", role: "attache", aide: "l'attaché de presse répond à ta place, sans jamais rien promettre." },
];

export interface Demande {
  id: number;
  type: "rd" | "prolonger" | "recruter";
  piece?: Piece;
  ambition?: Ambition;
  pilote?: string;
  salaire?: number;
  annees?: number;
  statut?: Statut;
  remplace?: string | null;
}

export function delegue(c: Carriere, t: Tache): boolean {
  if (t === "sponsors" && PDG_COMMERCIAL[c.ecurie] !== undefined) return true;
  return !!c.delegation?.[t];
}

// Qui s'occupe de la tâche quand elle est déléguée.
export function responsable(c: Carriere, t: Tache): string {
  if (t === "sponsors" && PDG_COMMERCIAL[c.ecurie] !== undefined) return `${PROFILS_ECURIES[c.ecurie].pdg} (PDG)`;
  const role = TACHES.find((x) => x.id === t)!.role;
  if (role === "attache") return "l'attaché de presse";
  return c.staff[role]?.nom ?? "personne";
}

function note(c: Carriere, r: Role): number {
  return c.staff[r]?.note ?? 10;
}
function journal(c: Carriere, ligne: string): void {
  c.journalDeleg = [...(c.journalDeleg ?? []), ligne];
}
function demander(c: Carriere, d: Omit<Demande, "id">, de: string, sujet: string, corps: string): void {
  const dem: Demande = { ...d, id: c.prochainId++ };
  c.demandes = [...(c.demandes ?? []), dem];
  poster(c, de, sujet, corps, {
    important: true,
    actions: [
      { label: "Valider", code: `deleg:${dem.id}:oui` },
      { label: "Refuser", code: `deleg:${dem.id}:non` },
    ],
  });
}

// ——— Chaque semaine ———

export function semaineDelegation(c: Carriere): void {
  if (c.licencie) return;
  if (delegue(c, "rd")) deleguerRD(c);
  if (delegue(c, "sponsors")) deleguerSponsors(c);
  if (delegue(c, "contrats")) deleguerContrats(c);
  if (delegue(c, "academie") && hasard() < 0.3) deleguerAcademie(c);
  if (delegue(c, "academie") && !c.mission && c.staff.scout) {
    const serie = choisir(["F2", "F3", "regional"] as const);
    if (!lancerMission(c, serie, 4)) journal(c, `${c.staff.scout.nom} part observer ${serie === "regional" ? "les championnats régionaux" : `la ${serie}`} pendant 4 semaines.`);
  }
  // rapport mensuel
  const mois = c.date.slice(0, 7);
  if (c.moisRapport && c.moisRapport !== mois && c.journalDeleg?.length) {
    poster(c, "Ton staff", `Rapport du mois : ${MOIS[Number(c.moisRapport.slice(5, 7)) - 1]}`, c.journalDeleg.map((l) => `• ${l}`).join("\n"));
    c.journalDeleg = [];
  }
  c.moisRapport = mois;
}

function deleguerRD(c: Carriere): void {
  const dt = c.staff.dt;
  if (!dt) return;
  const n = note(c, "dt");
  const reste = plafond(c) - c.depensesPlafond;
  // voiture de l'an prochain : plus tôt et plus fort avant un nouveau règlement
  const grand = (c.annee + 1) % 4 === 2;
  const effort = grand ? (c.gpIndex >= 8 ? 0.5 : 0.25) : c.gpIndex >= 16 ? 0.25 : 0;
  if (EFFORTS.includes(effort) && c.effortFutur !== effort && c.gpIndex < 24) {
    c.effortFutur = effort;
    journal(c, `${dt.nom} consacre ${effort * 100} % de l'usine à la voiture ${c.annee + 1}.`);
  }
  if (c.projets.length >= emplacements(c)) return;
  if ((c.demandes ?? []).some((d) => d.type === "rd")) return;
  // les pièces les plus faibles d'abord ; un DT moyen se trompe parfois de priorité
  const tri = [...PIECES].sort((a, b) => c.pieces[c.ecurie][a.id] - c.pieces[c.ecurie][b.id]).filter((x) => !c.projets.some((p) => p.piece === x.id));
  const marge = n >= 16 ? 1 : n >= 12 ? 2 : 3;
  const candidates = [choisir(tri.slice(0, marge)), ...tri];
  const ambitions: Ambition[] = c.tresorerie > 45 && reste > 70 ? ["majeure", "moyenne", "petite"] : c.tresorerie > 18 && reste > 30 ? ["moyenne", "petite"] : c.tresorerie > 8 && reste > 12 ? ["petite"] : [];
  for (const piece of candidates) {
    for (const a of ambitions) {
      if (peutLancer(c, piece.id, a)) continue;
      if (a === "majeure") {
        demander(
          c,
          { type: "rd", piece: piece.id, ambition: a },
          dt.nom,
          `Gros package : ${piece.nom.toLowerCase()}`,
          `Je propose de lancer un gros package sur ${piece.nom.toLowerCase()} : ${AMBITIONS.majeure.semaines} semaines, ${m$(AMBITIONS.majeure.cout)}, gain potentiel important mais risque de corrélation ratée. J'ai besoin de ton accord.`,
        );
        return;
      }
      lancerProjet(c, piece.id, a);
      journal(c, `${dt.nom} lance : ${AMBITIONS[a].nom.toLowerCase()} sur ${piece.nom.toLowerCase()} (${m$(AMBITIONS[a].cout)}).`);
      return;
    }
  }
}

function deleguerSponsors(c: Carriere): void {
  const moyenne = c.sponsors.length ? c.sponsors.reduce((s, x) => s + x.valeur, 0) / c.sponsors.length : 0;
  for (const o of [...c.offres]) {
    const bonne = o.principal ? true : o.valeur >= moyenne * 0.5;
    repondreSponsor(c, o.id, bonne);
    journal(c, `${responsable(c, "sponsors")} ${bonne ? "signe" : "refuse"} ${o.nom} (${m$(o.valeur)}/an).`);
  }
}

function deleguerContrats(c: Carriere): void {
  const sportif = c.staff.sportif?.nom ?? "Le directeur sportif";
  // contre-propositions : acceptées si raisonnables
  for (const o of c.offresPilotes.filter((x) => x.contre)) {
    const ok = o.salaire <= demandeSalaire(c, c.pilotes[o.pilote]) * 1.35 && o.salaire <= c.tresorerie / 2;
    repondreContre(c, o.id, ok);
    for (const m of c.messages) if (!m.fait && m.actions?.some((a) => a.code === `contre:${o.id}:oui`)) m.fait = ok ? `Accepté par ${sportif}` : `Refusé par ${sportif}`;
    journal(c, `${sportif} ${ok ? "accepte" : "refuse"} la contre-proposition de ${PILOTE_PAR_ID.get(o.pilote)?.nom} (${m$(o.salaire)}/an).`);
  }
  if (c.gpIndex < 10) return;
  c.contratsVus = c.contratsVus ?? [];
  for (const id of mesPilotesIds(c)) {
    const p = c.pilotes[id];
    const cle = `${c.annee}:${id}`;
    if (p.contrat.fin > c.annee || c.contratsVus.includes(cle)) continue;
    if (c.precontrats.some((x) => x.remplace === id) || c.offresPilotes.some((o) => o.pilote === id)) continue;
    c.contratsVus.push(cle);
    const garder = noteGlobale(p) >= 14.5 || (agePilote(c, p) <= 23 && p.potentiel >= 15.5) || PROFILS_ECURIES[c.ecurie].garder === id;
    const nom = PILOTE_PAR_ID.get(id)?.nom ?? id;
    if (garder) {
      const salaire = Math.round(demandeSalaire(c, p) * 1.05 * 2) / 2;
      demander(c, { type: "prolonger", pilote: id, salaire, annees: 2, statut: p.contrat.statut }, sportif, `Prolonger ${nom} ?`, `Le contrat de ${nom} se termine en fin de saison. Je propose de le prolonger 2 ans à ${m$(salaire)}/an, statut « ${STATUTS[p.contrat.statut]} ».`);
      continue;
    }
    // sinon : trouver mieux sur le marché
    const libres = Object.values(c.pilotes)
      .filter((x) => !x.retraite && !x.academie && x.contrat.ecurie !== c.ecurie && (!x.contrat.ecurie || x.contrat.fin <= c.annee) && noteGlobale(x) > noteGlobale(p) && !c.offresPilotes.some((o) => o.pilote === x.id))
      .sort((a, b) => noteGlobale(b) - noteGlobale(a));
    const cible = libres.find((x) => demandeSalaire(c, x) <= Math.max(3, c.tresorerie / 3));
    if (!cible) {
      const salaire = Math.round(demandeSalaire(c, p) * 2) / 2;
      demander(c, { type: "prolonger", pilote: id, salaire, annees: 1, statut: p.contrat.statut }, sportif, `Prolonger ${nom} ?`, `Le contrat de ${nom} se termine. Je n'ai trouvé personne de mieux à un prix raisonnable : je propose de le garder 1 an à ${m$(salaire)}/an.`);
      continue;
    }
    const nomC = PILOTE_PAR_ID.get(cible.id)?.nom ?? cible.id;
    const salaire = Math.round(demandeSalaire(c, cible) * 1.1 * 2) / 2;
    demander(
      c,
      { type: "recruter", pilote: cible.id, salaire, annees: 2, statut: "egal", remplace: id },
      sportif,
      `Remplacer ${nom} par ${nomC} ?`,
      `Le contrat de ${nom} (note ${noteGlobale(p).toFixed(1)}) se termine. Je propose de le remplacer par ${nomC} (note ${noteGlobale(cible).toFixed(1)}, ${agePilote(c, cible)} ans) : 2 ans à ${m$(salaire)}/an.`,
    );
  }
}

function deleguerAcademie(c: Carriere): void {
  if (c.academie.length >= PLACES_ACADEMIE || c.tresorerie < 10) return;
  const dispo = Object.values(c.pilotes)
    .filter((p) => !p.retraite && !p.contrat.ecurie && !p.academie && agePilote(c, p) <= 22)
    .sort((a, b) => potentielEstime(c, b).max + potentielEstime(c, b).min - potentielEstime(c, a).max - potentielEstime(c, a).min);
  if (!dispo.length) return;
  const p = note(c, "sportif") >= 15 ? dispo[0] : choisir(dispo.slice(0, 3));
  if (recruterJeune(c, p.id)) return;
  journal(c, `${c.staff.sportif?.nom ?? "Le directeur sportif"} recrute ${PILOTE_PAR_ID.get(p.id)?.nom} à l'académie (potentiel estimé ${potentielEstime(c, p).texte}).`);
}

// Réponse du joueur à une demande d'accord.
export function repondreDemande(c: Carriere, id: number, oui: boolean): string {
  const d = (c.demandes ?? []).find((x) => x.id === id);
  c.demandes = (c.demandes ?? []).filter((x) => x.id !== id);
  if (!d) return "Sans objet";
  if (!oui) return "Refusé";
  if (d.type === "rd") return lancerProjet(c, d.piece!, d.ambition!) ?? "Projet lancé";
  const err = faireOffre(c, d.pilote!, d.salaire!, d.annees!, d.statut!, d.type === "recruter" ? (d.remplace ?? null) : null);
  return err ?? "Offre envoyée";
}

// Le stratège choisit les programmes d'essais.
export function programmeAuto(usure: number, sprint: boolean, pilote: number): "reglages" | "qualif" | "relais" {
  if (sprint) return "qualif";
  if (usure >= 1.2) return "relais";
  return pilote % 2 === 0 || hasard() < 0.6 ? "reglages" : "qualif";
}
