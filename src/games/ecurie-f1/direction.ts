// Écurie F1 — la direction : objectif de la saison, confiance du propriétaire,
// réputation du team principal, licenciement et offres d'emploi.

import { CALENDRIER, ECONOMIE, ECURIES, ECURIE_PAR_ID } from "./data.ts";
import type { Carriere } from "./state.ts";
import { entre, hasard, poster } from "./outils.ts";
import { heuresParSemaine } from "./usine.ts";
import { sponsorsInitiaux } from "./argent.ts";
import { libererJeune, staffInitial } from "./equipe.ts";

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

export function texteConfiance(x: number): string {
  return x >= 80 ? "Totale" : x >= 60 ? "Solide" : x >= 40 ? "Fragile" : x >= 20 ? "En danger" : "Au bord du renvoi";
}
export function texteReputation(x: number): string {
  return x >= 85 ? "Légende du paddock" : x >= 70 ? "Très respecté" : x >= 55 ? "Reconnu" : x >= 40 ? "En devenir" : "Inconnu";
}

export function fixerObjectif(c: Carriere): void {
  const r = c.rangPrecedent;
  const ambitieux = ECONOMIE[c.ecurie].taille === "grande" && r > 2;
  c.objectifRang = clamp(ambitieux ? r - 1 : r, 1, 11);
}

export function changerConfiance(c: Carriere, d: number): void {
  const avant = c.confiance;
  c.confiance = clamp(c.confiance + d, 0, 100);
  const nom = ECURIE_PAR_ID.get(c.ecurie)!.nom;
  if (avant >= 45 && c.confiance < 45)
    poster(c, "Le propriétaire", "Je m'inquiète", `Les résultats ne sont pas au niveau. L'objectif reste de finir P${c.objectifRang}. Je compte sur toi pour redresser la barre.`, { important: true });
  if (avant >= 25 && c.confiance < 25)
    poster(c, "Le propriétaire", "Dernier avertissement", `Je vais être clair : si ça ne s'améliore pas très vite, ${nom} changera de team principal.`, { important: true });
  if (c.confiance <= 8 && !c.licencie) licencier(c);
}

// Après chaque Grand Prix.
export function directionApresCourse(c: Carriere, rang: number, meilleurePlace: number | null, points: number): void {
  const avancement = c.gpIndex / CALENDRIER.length;
  let d = clamp((c.objectifRang - rang) * 0.8 + 0.3, -3, 2) * (0.4 + 0.6 * avancement);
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
}

export function directionSemaine(c: Carriere, f: number): void {
  if (c.tresorerie < 0) changerConfiance(c, -1 * f);
}

// Fin de saison : bilan, réputation, éventuel renvoi, offres d'autres écuries.
export function directionFinDeSaison(c: Carriere, rangFinal: number, titrePilote: boolean): void {
  const ecart = c.objectifRang - rangFinal;
  c.reputation = clamp(c.reputation + ecart * 3 + (rangFinal === 1 ? 10 : 0) + (titrePilote ? 8 : 0), 0, 100);
  changerConfiance(c, ecart * 6);
  if (!c.licencie && c.confiance <= 15) licencier(c);
  else if (!c.licencie) {
    poster(c, "Le propriétaire", "Bilan de la saison", ecart >= 0 ? `Objectif atteint : P${rangFinal} pour un objectif de P${c.objectifRang}. Bravo, on continue ensemble.` : `P${rangFinal} pour un objectif de P${c.objectifRang}. Ce n'est pas suffisant, j'attends mieux l'an prochain.`, { important: true });
    if (c.reputation >= 62) proposerPostes(c, false);
  }
}

function licencier(c: Carriere): void {
  c.licencie = true;
  const nom = ECURIE_PAR_ID.get(c.ecurie)!.nom;
  poster(c, "Le propriétaire", "Fin de l'aventure", `La confiance n'est plus là. ${nom} se sépare de toi avec effet immédiat.\nD'autres écuries se sont renseignées sur toi : leurs propositions arrivent dans la messagerie.`, { important: true });
  c.reputation = clamp(c.reputation - 10, 0, 100);
  proposerPostes(c, true);
}

function proposerPostes(c: Carriere, urgence: boolean): void {
  const classement = c.rangsPrecedents;
  const candidats = ECURIES.filter((e) => e.id !== c.ecurie).sort((a, b) => classement[a.id] - classement[b.id]);
  // plus la réputation est haute, plus les grosses écuries s'intéressent à toi
  const accessibles = candidats.filter((e) => classement[e.id] >= 11 - Math.round(c.reputation / 9));
  const pool = accessibles.length ? accessibles : candidats.slice(-3);
  const n = urgence ? Math.min(3, pool.length) : hasard() < 0.6 ? 1 : 0;
  const choisis = [...pool].sort(() => hasard() - 0.5).slice(0, n);
  if (urgence && !choisis.length) choisis.push(candidats[candidats.length - 1]);
  for (const e of choisis) {
    poster(
      c,
      `Direction de ${e.nom}`,
      `${e.nom} te propose le poste de team principal`,
      `${e.nom} (P${classement[e.id]} l'an dernier) cherche un team principal${urgence ? " et veut quelqu'un tout de suite" : " pour la saison prochaine"}. Budget de départ : ${ECONOMIE[e.id].tresorerie} M$, installations ${ECONOMIE[e.id].taille === "grande" ? "de premier plan" : ECONOMIE[e.id].taille === "moyenne" ? "correctes" : "modestes"}.${urgence ? "" : "\nAccepter, c'est quitter ton écurie actuelle avant la reprise."}`,
      { important: true, actions: [{ label: "Accepter le poste", code: `poste:${e.id}:oui` }, ...(urgence ? [] : [{ label: "Refuser", code: `poste:${e.id}:non` }])] },
    );
  }
}

// Prise de poste dans une autre écurie : tout ce qui n'appartient qu'au
// joueur (argent, sponsors, staff, projets, installations) repart de zéro.
export function changerEcurie(c: Carriere, id: string): void {
  const avant = ECURIE_PAR_ID.get(c.ecurie)!.nom;
  for (const j of [...c.academie]) libererJeune(c, j);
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
  staffInitial(c);
  c.confiance = 60;
  c.licencie = false;
  c.alertePlafond = false;
  c.alerteTresorerie = false;
  c.alerteContrats = false;
  fixerObjectif(c);
  for (const m of c.messages) if (m.actions && !m.fait) m.fait = m.actions.some((a) => a.code === `poste:${id}:oui`) ? "Poste accepté" : "Sans objet";
  poster(c, "Le propriétaire", `Bienvenue chez ${ECURIE_PAR_ID.get(id)!.nom}`, `Après ${avant}, te voilà à la tête de ${ECURIE_PAR_ID.get(id)!.nom}. Objectif : finir P${c.objectifRang} chez les constructeurs.`, { important: true });
}

export function repondrePoste(c: Carriere, id: string, oui: boolean): void {
  if (oui) changerEcurie(c, id);
}

export function confianceInitiale(): number {
  return Math.round(entre(58, 66));
}
