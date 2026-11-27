// Écurie F1 — conférences de presse avant et après chaque Grand Prix.
// Les questions dépendent de la situation ; chaque réponse a des effets
// (moral des pilotes, confiance du propriétaire, réputation, sponsors) et
// donne un titre dans la presse.

import { CALENDRIER, ECURIES, ECURIE_PAR_ID, PILOTE_PAR_ID } from "./data.ts";
import type { Carriere } from "./state.ts";
import { choisir, hasard, poster } from "./outils.ts";
import { mesPilotesIds } from "./equipe.ts";
import { changerConfiance } from "./direction.ts";

export interface Effets {
  moral?: Record<string, number>; // id pilote (ou "tous") → variation
  confiance?: number;
  reputation?: number;
  sponsors?: number;
  annonce?: "victoire" | "podium" | "points" | "prudent";
}
export interface Reponse {
  texte: string;
  effets: Effets;
  titre: string; // manchette dans la presse
}
export interface Question {
  journaliste: string;
  texte: string;
  reponses: Reponse[];
}

const MEDIAS = ["L'Équipe", "Auto Hebdo", "Motorsport.com", "Sky Sports F1", "La Gazzetta dello Sport", "The Race", "Canal+", "AS", "Marca"];
const nomP = (id: string): string => PILOTE_PAR_ID.get(id)?.nom ?? id;
const court = (id: string): string => nomP(id).split(" ").slice(-1)[0];

function journaliste(): string {
  return choisir(MEDIAS);
}

export function questionsAvantGP(c: Carriere): Question[] {
  const gp = CALENDRIER[c.gpIndex];
  const nom = ECURIE_PAR_ID.get(c.ecurie)!.nom;
  const qs: Question[] = [];
  qs.push({
    journaliste: journaliste(),
    texte: `Quel est l'objectif de ${nom} pour ce ${gp.nom} ?`,
    reponses: [
      { texte: "On vient pour gagner, rien d'autre.", effets: { annonce: "victoire", moral: { tous: 3 } }, titre: `« On vient pour gagner » : ${nom} affiche ses ambitions` },
      { texte: "Un podium serait un très bon résultat.", effets: { annonce: "podium" }, titre: `${nom} vise le podium à ${gp.lieu}` },
      { texte: "Marquer des points avec les deux voitures.", effets: { annonce: "points" }, titre: `${nom} veut des points, sans s'enflammer` },
      { texte: "On avance course par course, sans pression.", effets: { annonce: "prudent", confiance: -0.5 }, titre: `${nom} joue la prudence` },
    ],
  });

  const pilotes = mesPilotesIds(c);
  const fin = pilotes.find((id) => c.pilotes[id].contrat.fin <= c.annee && !c.precontrats.some((x) => x.remplace === id));
  const [a, b] = pilotes;
  const ptsA = c.resultats.reduce((s, r) => s + (r.lignes.find((l) => l.pilote === a)?.points ?? 0), 0);
  const ptsB = c.resultats.reduce((s, r) => s + (r.lignes.find((l) => l.pilote === b)?.points ?? 0), 0);
  const derriere = c.resultats.length >= 3 && Math.abs(ptsA - ptsB) >= 15 ? (ptsA < ptsB ? a : b) : null;

  if (fin && c.gpIndex >= 8 && hasard() < 0.6) {
    qs.push({
      journaliste: journaliste(),
      texte: `Le contrat de ${nomP(fin)} se termine en fin de saison. Va-t-il rester ?`,
      reponses: [
        { texte: "Les discussions avancent bien, on veut le garder.", effets: { moral: { [fin]: 6 }, confiance: 0.5 }, titre: `${nom} veut prolonger ${court(fin)}` },
        { texte: "On regarde toutes les options sur le marché.", effets: { moral: { [fin]: -8 } }, titre: `L'avenir de ${court(fin)} chez ${nom} s'assombrit` },
        { texte: "Pas de commentaire sur les contrats.", effets: {}, titre: `${nom} reste muet sur l'avenir de ${court(fin)}` },
      ],
    });
  } else if (derriere) {
    qs.push({
      journaliste: journaliste(),
      texte: `${nomP(derriere)} est nettement battu par son équipier. Sa place est-elle menacée ?`,
      reponses: [
        { texte: "Il a toute ma confiance, les résultats vont venir.", effets: { moral: { [derriere]: 7 } }, titre: `${nom} soutient ${court(derriere)}` },
        { texte: "Il sait qu'il doit réagir, et vite.", effets: { moral: { [derriere]: -6 }, confiance: 1 }, titre: `Ultimatum pour ${court(derriere)} chez ${nom}` },
        { texte: "Je ne parle pas de ça en public.", effets: {}, titre: `${nom} botte en touche au sujet de ${court(derriere)}` },
      ],
    });
  } else {
    const rival = choisir(ECURIES.filter((e) => e.id !== c.ecurie));
    qs.push({
      journaliste: journaliste(),
      texte: `Le patron de ${rival.nom} dit que votre voiture ressemble beaucoup à la sienne. Une réaction ?`,
      reponses: [
        { texte: "Qu'il s'occupe de sa voiture, il a du travail.", effets: { moral: { tous: 2 }, reputation: 1, confiance: -0.5 }, titre: `Le ton monte entre ${nom} et ${rival.nom}` },
        { texte: "La FIA a validé la voiture, le sujet est clos.", effets: { reputation: 0.5 }, titre: `${nom} renvoie ${rival.nom} vers la FIA` },
        { texte: "C'est flatteur, ça veut dire qu'on fait du bon travail.", effets: { moral: { tous: 1 }, reputation: 1 }, titre: `${nom} s'amuse des accusations de ${rival.nom}` },
      ],
    });
  }

  const inquiet = c.sponsors.find((s) => s.satisfaction < 40);
  if (inquiet) {
    qs.push({
      journaliste: journaliste(),
      texte: `On dit que ${inquiet.nom} est déçu des résultats. Craignez-vous de perdre ce partenaire ?`,
      reponses: [
        { texte: "Ils nous font confiance, les résultats vont arriver.", effets: { sponsors: 4, annonce: "points" }, titre: `${nom} rassure ${inquiet.nom}` },
        { texte: "Ils ont raison d'être exigeants, nous aussi.", effets: { sponsors: 2, confiance: 0.5 }, titre: `${nom} partage la frustration de ses partenaires` },
        { texte: "Je ne commente pas nos relations commerciales.", effets: { sponsors: -2 }, titre: `Malaise entre ${nom} et ${inquiet.nom}` },
      ],
    });
  }
  return qs;
}

export function questionsApresGP(c: Carriere, lignes: { pilote: string; position: number | null; abandon: string | null }[]): Question[] {
  const nom = ECURIE_PAR_ID.get(c.ecurie)!.nom;
  const miens = mesPilotesIds(c);
  const nos = lignes.filter((l) => miens.includes(l.pilote));
  const meilleur = nos.filter((l) => l.position).sort((a, b) => a.position! - b.position!)[0];
  const qs: Question[] = [];
  if (meilleur?.position === 1) {
    qs.push({
      journaliste: journaliste(),
      texte: `Victoire de ${nomP(meilleur.pilote)} ! À qui la dois-tu ?`,
      reponses: [
        { texte: "À toute l'équipe, à l'usine comme sur le circuit.", effets: { moral: { tous: 3 }, reputation: 1 }, titre: `${nom} célèbre une victoire collective` },
        { texte: `À ${court(meilleur.pilote)}, il a été exceptionnel.`, effets: { moral: { [meilleur.pilote]: 7, ...Object.fromEntries(miens.filter((x) => x !== meilleur.pilote).map((x) => [x, -2])) } }, titre: `${court(meilleur.pilote)} porté aux nues par ${nom}` },
        { texte: "À la voiture : nos ingénieurs ont fait un travail énorme.", effets: { confiance: 1.5, moral: { tous: -1 } }, titre: `${nom} salue le travail de son usine` },
      ],
    });
  } else if (meilleur && meilleur.position! <= 3) {
    qs.push({
      journaliste: journaliste(),
      texte: `Un podium pour ${nomP(meilleur.pilote)}. Satisfait ?`,
      reponses: [
        { texte: "Très, c'est la récompense du travail de tous.", effets: { moral: { tous: 2 } }, titre: `${nom} savoure son podium` },
        { texte: "Content, mais on veut plus : la victoire.", effets: { confiance: 1, reputation: 0.5 }, titre: `${nom} en veut encore plus` },
      ],
    });
  } else if (!nos.some((l) => l.position && l.position <= 10)) {
    const fautif = nos.find((l) => l.abandon === "accident");
    qs.push({
      journaliste: journaliste(),
      texte: "Aucun point ce week-end. Que s'est-il passé ?",
      reponses: [
        { texte: "On n'a pas été assez bons. On va réagir.", effets: { confiance: 0.5 }, titre: `${nom} fait son mea culpa` },
        { texte: "La malchance, tout simplement.", effets: { confiance: -1, moral: { tous: 1 } }, titre: `${nom} accuse la malchance` },
        fautif
          ? { texte: `${court(fautif.pilote)} a commis une faute qui nous coûte cher.`, effets: { moral: { [fautif.pilote]: -8 }, confiance: 1 }, titre: `${nom} recadre ${court(fautif.pilote)}` }
          : { texte: "Mes pilotes doivent faire mieux.", effets: { moral: { tous: -5 }, confiance: 1 }, titre: `${nom} met la pression sur ses pilotes` },
      ],
    });
  } else {
    qs.push({
      journaliste: journaliste(),
      texte: "Des points ce week-end. Quel bilan ?",
      reponses: [
        { texte: "Solide. On progresse course après course.", effets: { moral: { tous: 1 } }, titre: `${nom} satisfait de sa régularité` },
        { texte: "Insuffisant, ce n'est pas notre place.", effets: { confiance: 0.5, moral: { tous: -2 } }, titre: `${nom} pas content malgré les points` },
      ],
    });
  }
  return qs;
}

export function appliquerReponse(c: Carriere, r: Reponse): void {
  const e = r.effets;
  for (const [id, d] of Object.entries(e.moral ?? {})) {
    const cibles = id === "tous" ? mesPilotesIds(c) : [id];
    for (const x of cibles) if (c.pilotes[x]) c.pilotes[x].moral = Math.max(5, Math.min(100, c.pilotes[x].moral + d * (1 - (c.pilotes[x].attrs.mental - 10) / 30)));
  }
  if (e.confiance) changerConfiance(c, e.confiance);
  if (e.reputation) c.reputation = Math.max(0, Math.min(100, c.reputation + e.reputation));
  if (e.sponsors) for (const s of c.sponsors) s.satisfaction = Math.max(0, Math.min(100, s.satisfaction + e.sponsors));
  if (e.annonce) c.annonce = e.annonce === "prudent" ? null : e.annonce;
}

export function revueDePresse(c: Carriere, titres: string[]): void {
  if (!titres.length) return;
  poster(c, "Revue de presse", titres[0], titres.map((t) => `« ${t} »`).join("\n"));
}
