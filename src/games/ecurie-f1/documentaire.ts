// Écurie F1 — le documentaire de fin de saison, façon Drive to Survive.
// On met en scène la saison écoulée en épisodes : l'hiver et les promesses, le
// plus beau moment, la descente aux enfers, le duel dans le garage, les
// coulisses politiques, le paddock, et le verdict du propriétaire.

import { CALENDRIER, ECURIE_PAR_ID } from "./data.ts";
import { identite, mesPilotesIds } from "./equipe.ts";
import { patron, texteConfiance } from "./direction.ts";
import { classementEcuries, classementPilotes, type Carriere } from "./state.ts";

export interface Episode {
  titre: string;
  accroche: string; // la réplique qui ouvre l'épisode
  texte: string;
}

const nomP = (id: string): string => identite(id).nom;
const nomE = (id: string): string => ECURIE_PAR_ID.get(id)!.nom;
const nomGP = (gp: string): string => CALENDRIER.find((g) => g.id === gp)?.nom ?? gp;

export function genererDocumentaire(c: Carriere): Episode[] {
  const eps: Episode[] = [];
  const equipe = nomE(c.ecurie);
  const moi = c.joueur.nom && c.joueur.nom !== "Toi" ? c.joueur.nom : "le team principal";
  const ecuries = classementEcuries(c);
  const pilotes = classementPilotes(c);
  const rang = ecuries.findIndex((r) => r.ecurie === c.ecurie) + 1;
  const miens = (r: (typeof c.resultats)[number]) => r.lignes.filter((l) => l.ecurie === c.ecurie);

  // 1. L'hiver
  eps.push({
    titre: "Épisode 1 · Tout est possible",
    accroche: `« Cette année, on n'est pas là pour faire de la figuration. »`,
    texte: `Hiver ${c.annee}. Dans l'usine ${equipe}, ${moi} connaît la feuille de route : ${c.objectifs.map((o) => o.texte.toLowerCase()).join(", ") || "faire mieux que l'an dernier"}. À Sakhir, pendant les essais, personne ne sait vraiment qui cache son jeu.`,
  });

  // 2. Le plus beau moment
  let meilleur: { gp: string; pilote: string; pos: number } | null = null;
  for (const r of c.resultats)
    for (const l of miens(r)) if (l.position && (!meilleur || l.position < meilleur.pos)) meilleur = { gp: r.gp, pilote: l.pilote, pos: l.position };
  if (meilleur)
    eps.push(
      meilleur.pos === 1
        ? { titre: "Épisode 2 · Le jour de gloire", accroche: "« OUIIIII ! Merci les gars, quelle voiture ! »", texte: `${nomGP(meilleur.gp)}. ${nomP(meilleur.pilote)} franchit la ligne en vainqueur. Dans le garage ${equipe}, les mécaniciens pleurent, ${moi} serre les poings. Ce soir-là, tout le paddock parle de nous.` }
        : meilleur.pos <= 3
          ? { titre: "Épisode 2 · Sur la boîte", accroche: "« Podium ! Super boulot tout le monde ! »", texte: `${nomGP(meilleur.gp)}. ${nomP(meilleur.pilote)} arrache la P${meilleur.pos}. Pas une victoire, mais le champagne a le même goût quand on ne l'attendait pas.` }
          : { titre: "Épisode 2 · Les petites victoires", accroche: "« Ce point-là, il vaut de l'or. »", texte: `Notre meilleur résultat : P${meilleur.pos} pour ${nomP(meilleur.pilote)} au ${nomGP(meilleur.gp)}. Au milieu de grille, chaque point se gagne au couteau.` },
    );

  // 3. La descente aux enfers
  const noire = c.resultats.find((r) => miens(r).length >= 2 && miens(r).every((l) => l.position === null));
  const dsq = (c.politique?.historique ?? []).find((h) => h.annee === c.annee && /nous sommes disqualifiés/.test(h.texte));
  if (dsq) eps.push({ titre: "Épisode 3 · Non conforme", accroche: "« Les commissaires ont rendu leur décision. »", texte: `${dsq.texte}. Dans le motorhome, on cherche un coupable. ${moi} assume devant les caméras, mais en privé, ça hurle.` });
  else if (noire) eps.push({ titre: "Épisode 3 · Le week-end noir", accroche: "« On a tout perdu. Tout. »", texte: `${nomGP(noire.gp)} : nos deux voitures abandonnent. Zéro point, des pièces cassées, un budget qui fond. Le téléphone de ${moi} sonne : c'est ${patron(c)}.` });

  // 4. Le duel dans le garage
  const [a, b] = mesPilotesIds(c);
  if (a && b) {
    let devantA = 0;
    let devantB = 0;
    for (const r of c.resultats) {
      const la = r.lignes.find((l) => l.pilote === a);
      const lb = r.lignes.find((l) => l.pilote === b);
      if (!la || !lb) continue;
      if (la.position && (!lb.position || la.position < lb.position)) devantA++;
      else if (lb.position && (!la.position || lb.position < la.position)) devantB++;
    }
    const refus = c.messages.find((m) => m.date.startsWith(String(c.annee)) && m.sujet.startsWith("Consigne refusée"));
    const tendu = (c.marche?.tension ?? 0) >= 45;
    eps.push({
      titre: refus ? "Épisode 4 · « Non. »" : tendu ? "Épisode 4 · Ennemis intimes" : "Épisode 4 · Le même garage",
      accroche: refus ? "« Je ne le laisse pas passer. »" : tendu ? "« On ne se parle plus. C'est mieux comme ça. »" : "« C'est mon premier adversaire, et mon meilleur allié. »",
      texte: `${nomP(a)} contre ${nomP(b)} : ${devantA} à ${devantB} en course.${refus ? ` Et puis il y a eu ce message radio. ${refus.sujet}.` : ""} ${tendu ? "L'ambiance dans le garage est devenue irrespirable." : Math.max(devantA, devantB) >= 3 * Math.max(1, Math.min(devantA, devantB)) ? `La hiérarchie est claire : ${nomP(devantA > devantB ? a : b)} a écrasé son équipier.` : "La rivalité reste saine, pour l'instant."}`,
    });
  }

  // 5. Les coulisses
  const coulisses = [...(c.enquetes?.historique ?? []), ...(c.politique?.historique ?? [])].filter((h) => h.annee === c.annee);
  const fort = coulisses.find((h) => /espionnage|données|points retirés|peine/.test(h.texte)) ?? coulisses.find((h) => /réclamation/i.test(h.texte)) ?? coulisses.find((h) => /adopté/.test(h.texte));
  if (fort) eps.push({ titre: "Épisode 5 · Les coulisses", accroche: "« En F1, la course se gagne aussi dans les bureaux de la FIA. »", texte: `Loin des caméras, la saison s'est aussi jouée en réunion. ${fort.texte}. Chacun compte ses alliés, et ses ennemis.` });

  // 6. Le paddock
  const chronique = (c.paddock?.chronique ?? []).find((h) => h.annee === c.annee || h.annee === c.annee - 1);
  const p1 = pilotes[0];
  const p2 = pilotes[1];
  if (chronique) eps.push({ titre: "Épisode 6 · Le monde change", accroche: "« Rien n'est éternel en F1. »", texte: `${chronique.texte}. Le paddock ne sera plus jamais tout à fait le même.` });
  else if (p1 && p2)
    eps.push({
      titre: "Épisode 6 · La couronne",
      accroche: p1.points - p2.points < 15 ? "« Jusqu'au dernier tour. »" : "« Personne ne pouvait l'arrêter. »",
      texte: `${nomP(p1.pilote)} est champion du monde avec ${p1.points} points, ${p1.points - p2.points} de plus que ${nomP(p2.pilote)}. ${nomE(ecuries[0].ecurie)} remporte le titre constructeurs.`,
    });

  // 7. Le verdict
  const objectif = c.objectifRang;
  const reussi = rang <= objectif;
  eps.push({
    titre: "Épisode 7 · Le verdict",
    accroche: reussi ? `« On a fait ce qu'on avait promis. »` : `« Ce n'est pas assez. »`,
    texte: `${equipe} termine P${rang} au championnat constructeurs (objectif : P${objectif}). Dans son bureau, ${patron(c)} referme le dossier. Sa confiance en ${moi} : ${texteConfiance(c.confiance).toLowerCase()}. ${reussi ? "Il y aura une suite." : "L'hiver sera long."}`,
  });
  return eps;
}
