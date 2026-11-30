// Écurie F1 — conférences de presse avant et après chaque Grand Prix.
// Une question principale (objectif avant, résultat après), puis des sujets
// tirés selon la situation (contrat, crise, GP à domicile, rumeurs…), sans
// reprendre les sujets des dernières conférences. Chaque réponse a des effets
// (moral des pilotes, confiance du propriétaire, réputation, sponsors) et
// donne un titre dans la presse.

import { CALENDRIER, ECURIES, ECURIE_PAR_ID, PILOTE_PAR_ID, SPRINTS } from "./data.ts";
import { plafond } from "./politique.ts";
import { classementEcuries, type Carriere } from "./state.ts";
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
type Rien = false | "" | 0 | null | undefined;
// Un sujet possible : clé (pour ne pas le reposer trop tôt), poids, question.
interface Sujet {
  cle: string;
  poids: number;
  q: () => Omit<Question, "journaliste">;
}

const MEDIAS = ["L'Équipe", "Auto Hebdo", "Motorsport.com", "Sky Sports F1", "La Gazzetta dello Sport", "The Race", "Canal+", "AS", "Marca", "Autosport", "RTBF", "Le Figaro", "Auto Motor und Sport", "F1 Racing"];
const nomP = (id: string): string => PILOTE_PAR_ID.get(id)?.nom ?? id;
const court = (id: string): string => nomP(id).split(" ").slice(-1)[0];
const MEMOIRE = 10; // nombre de sujets récents qu'on évite de reposer

// Tire n sujets au hasard (pondéré), en évitant ceux posés récemment.
function tirer(c: Carriere, sujets: (Sujet | Rien)[], n: number): Question[] {
  const tous = sujets.filter((s): s is Sujet => !!s);
  const vues = c.presseVues ?? [];
  let dispo = tous.filter((s) => !vues.includes(s.cle));
  // tout a déjà été vu récemment : on évite au moins les derniers sujets posés
  if (dispo.length < n) dispo = tous.filter((s) => !vues.slice(0, 4).includes(s.cle));
  if (dispo.length < n) dispo = tous;
  const out: Question[] = [];
  const medias = [...MEDIAS];
  while (out.length < n && dispo.length) {
    let r = hasard() * dispo.reduce((t, s) => t + s.poids, 0);
    const i = Math.max(0, dispo.findIndex((s) => (r -= s.poids) < 0));
    const s = dispo.splice(i, 1)[0];
    const media = medias.splice(Math.floor(hasard() * medias.length), 1)[0];
    out.push({ journaliste: media, ...s.q() });
    c.presseVues = [s.cle, ...(c.presseVues ?? []).filter((x) => x !== s.cle)].slice(0, MEMOIRE);
  }
  return out;
}

function pointsPilote(c: Carriere, id: string): number {
  return c.resultats.reduce((s, r) => s + (r.lignes.find((l) => l.pilote === id)?.points ?? 0) + (r.sprint?.find((l) => l.pilote === id)?.points ?? 0), 0);
}
function pointsEcurieGP(c: Carriere, i: number): number {
  const r = c.resultats[i];
  return r ? r.lignes.filter((l) => l.ecurie === c.ecurie).reduce((s, l) => s + l.points, 0) : 0;
}

// ——— Avant le Grand Prix ———

export function questionsAvantGP(c: Carriere): Question[] {
  const gp = CALENDRIER[c.gpIndex];
  const nom = ECURIE_PAR_ID.get(c.ecurie)!.nom;
  const pilotes = mesPilotesIds(c);
  const [a, b] = pilotes;
  const nbCourses = c.resultats.length;
  const rangE = nbCourses ? classementEcuries(c).findIndex((r) => r.ecurie === c.ecurie) + 1 : c.rangPrecedent;

  const objectif: Question = {
    journaliste: choisir(MEDIAS),
    texte: choisir([
      `Quel est l'objectif de ${nom} pour ce ${gp.nom} ?`,
      `${gp.lieu}, nouveau rendez-vous. Qu'est-ce qu'on peut attendre de ${nom} ce week-end ?`,
      `${gp.nom} : tu signes pour quel résultat dimanche ?`,
      `On a beaucoup parlé de vos progrès. Ça doit se traduire comment à ${gp.lieu} ?`,
    ]),
    reponses: [
      { texte: choisir(["On vient pour gagner, rien d'autre.", "La victoire. On n'est pas là pour faire de la figuration."]), effets: { annonce: "victoire", moral: { tous: 3 } }, titre: `« On vient pour gagner » : ${nom} affiche ses ambitions` },
      { texte: choisir(["Un podium serait un très bon résultat.", "On vise le podium, c'est réaliste."]), effets: { annonce: "podium" }, titre: `${nom} vise le podium à ${gp.lieu}` },
      { texte: choisir(["Marquer des points avec les deux voitures.", "Des points, et les deux voitures à l'arrivée."]), effets: { annonce: "points" }, titre: `${nom} veut des points, sans s'enflammer` },
      { texte: choisir(["On avance course par course, sans pression.", "Pas de pronostic. On fait notre travail et on verra."]), effets: { annonce: "prudent", confiance: -0.5 }, titre: `${nom} joue la prudence` },
    ],
  };

  const fin = pilotes.find((id) => c.pilotes[id].contrat.fin <= c.annee && !c.precontrats.some((x) => x.remplace === id));
  const ptsA = pointsPilote(c, a);
  const ptsB = pointsPilote(c, b);
  const derriere = nbCourses >= 3 && Math.abs(ptsA - ptsB) >= 15 ? (ptsA < ptsB ? a : b) : null;
  const inquiet = c.sponsors.find((s) => s.satisfaction < 40);
  const local = pilotes.find((id) => PILOTE_PAR_ID.get(id)?.pays === gp.pays);
  const crise = nbCourses >= 3 && [1, 2, 3].every((k) => pointsEcurieGP(c, nbCourses - k) === 0);
  const deprime = pilotes.find((id) => c.pilotes[id].moral < 35);
  const junior = c.academie[0];
  const rivaux = ECURIES.filter((e) => e.id !== c.ecurie);
  const rival = choisir(rivaux);
  const cible = Object.values(c.pilotes).find((p) => p.contrat.ecurie && p.contrat.ecurie !== c.ecurie && p.contrat.fin <= c.annee && !p.retraite && p.attrs.rythme >= 16);
  const grosse = choisir(rivaux.filter((e) => e.voiture >= 90));

  const sujets: (Sujet | Rien)[] = [
    fin && c.gpIndex >= 8 && {
      cle: "contrat",
      poids: 3,
      q: () => ({
        texte: choisir([`Le contrat de ${nomP(fin)} se termine en fin de saison. Va-t-il rester ?`, `${court(fin)} n'a toujours pas prolongé. Faut-il s'inquiéter pour son avenir chez ${nom} ?`]),
        reponses: [
          { texte: "Les discussions avancent bien, on veut le garder.", effets: { moral: { [fin]: 6 }, confiance: 0.5 }, titre: `${nom} veut prolonger ${court(fin)}` },
          { texte: "On regarde toutes les options sur le marché.", effets: { moral: { [fin]: -8 } }, titre: `L'avenir de ${court(fin)} chez ${nom} s'assombrit` },
          { texte: "Pas de commentaire sur les contrats.", effets: {}, titre: `${nom} reste muet sur l'avenir de ${court(fin)}` },
        ],
      }),
    },
    derriere && {
      cle: "equipier",
      poids: 3,
      q: () => ({
        texte: choisir([`${nomP(derriere)} est nettement battu par son équipier. Sa place est-elle menacée ?`, `${pointsPilote(c, derriere)} points pour ${court(derriere)}, bien moins que son équipier. Que lui manque-t-il ?`]),
        reponses: [
          { texte: "Il a toute ma confiance, les résultats vont venir.", effets: { moral: { [derriere]: 7 } }, titre: `${nom} soutient ${court(derriere)}` },
          { texte: "Il sait qu'il doit réagir, et vite.", effets: { moral: { [derriere]: -6 }, confiance: 1 }, titre: `Ultimatum pour ${court(derriere)} chez ${nom}` },
          { texte: "Je ne parle pas de ça en public.", effets: {}, titre: `${nom} botte en touche au sujet de ${court(derriere)}` },
        ],
      }),
    },
    inquiet && {
      cle: "sponsor",
      poids: 4,
      q: () => ({
        texte: `On dit que ${inquiet.nom} est déçu des résultats. Craignez-vous de perdre ce partenaire ?`,
        reponses: [
          { texte: "Ils nous font confiance, les résultats vont arriver.", effets: { sponsors: 4, annonce: "points" }, titre: `${nom} rassure ${inquiet.nom}` },
          { texte: "Ils ont raison d'être exigeants, nous aussi.", effets: { sponsors: 2, confiance: 0.5 }, titre: `${nom} partage la frustration de ses partenaires` },
          { texte: "Je ne commente pas nos relations commerciales.", effets: { sponsors: -2 }, titre: `Malaise entre ${nom} et ${inquiet.nom}` },
        ],
      }),
    },
    local && {
      cle: "domicile",
      poids: 6,
      q: () => ({
        texte: `${nomP(local)} court à domicile ce week-end. Trop de pression sur ses épaules ?`,
        reponses: [
          { texte: "Le public va le porter, il va être énorme.", effets: { moral: { [local]: 6 }, sponsors: 1 }, titre: `${court(local)}, l'enfant du pays, attendu au tournant` },
          { texte: "On le protège : c'est une course comme les autres.", effets: { moral: { [local]: 2 } }, titre: `${nom} protège ${court(local)} avant son GP à domicile` },
          { texte: "Il doit gérer, c'est ça le haut niveau.", effets: { moral: { [local]: -3 }, confiance: 0.5 }, titre: `Pas de traitement de faveur pour ${court(local)}` },
        ],
      }),
    },
    nbCourses >= 3 && rangE === 1 && {
      cle: "leader",
      poids: 3,
      q: () => ({
        texte: choisir([`${nom} est en tête du championnat. La pression monte ?`, "Vous êtes leaders. Peut-on déjà parler du titre ?"]),
        reponses: [
          { texte: "Aucune pression, on prend du plaisir.", effets: { moral: { tous: 2 } }, titre: `${nom}, leader décontracté` },
          { texte: "On ne regarde pas le classement avant la dernière course.", effets: { confiance: 0.5 }, titre: `${nom} refuse de s'emballer` },
          { texte: "Ce titre, on va le chercher.", effets: { annonce: "victoire", reputation: 1, moral: { tous: 2 } }, titre: `${nom} : « Ce titre, on va le chercher »` },
        ],
      }),
    },
    crise && {
      cle: "crise",
      poids: 5,
      q: () => ({
        texte: choisir([`Trois courses sans le moindre point. ${nom} est-il en crise ?`, "Les résultats ne viennent plus. Comment l'expliquer ?"]),
        reponses: [
          { texte: "Il n'y a pas de crise, juste une mauvaise passe.", effets: { moral: { tous: 2 }, confiance: -0.5 }, titre: `${nom} nie toute crise` },
          { texte: "J'assume. C'est à moi de trouver des solutions.", effets: { confiance: 1, reputation: 0.5 }, titre: `Le patron de ${nom} prend ses responsabilités` },
          { texte: "Tout le monde doit se remettre en question, pilotes compris.", effets: { moral: { tous: -4 }, confiance: 1 }, titre: `${nom} secoue ses troupes` },
        ],
      }),
    },
    c.confiance < 45 && {
      cle: "poste",
      poids: 4,
      q: () => ({
        texte: "On dit que le propriétaire s'impatiente. Ton poste est-il menacé ?",
        reponses: [
          { texte: "J'ai sa confiance, on se parle tous les jours.", effets: { confiance: -0.5, moral: { tous: 1 } }, titre: `Le patron de ${nom} se dit soutenu` },
          { texte: "Je ne pense qu'au travail, pas à mon avenir.", effets: { reputation: 0.5 }, titre: `Le patron de ${nom} reste concentré` },
          { texte: "Si les résultats ne viennent pas, j'en tirerai les conséquences.", effets: { confiance: 1.5, reputation: -1 }, titre: `Le patron de ${nom} met son poste en jeu` },
        ],
      }),
    },
    c.reputation > 70 && {
      cle: "courtise",
      poids: 2,
      q: () => ({
        texte: `Ton nom circule pour prendre la tête de ${grosse.nom}. Tu peux nous en dire plus ?`,
        reponses: [
          { texte: `Je suis bien chez ${nom}, mon projet est ici.`, effets: { confiance: 2, moral: { tous: 1 } }, titre: `Fidélité totale à ${nom}` },
          { texte: "Il ne faut jamais dire jamais.", effets: { confiance: -3, reputation: 1 }, titre: `Le patron de ${nom} entretient le flou` },
          { texte: "C'est flatteur, mais je ne commente pas les rumeurs.", effets: {}, titre: `${grosse.nom} : le patron de ${nom} ne dément pas` },
        ],
      }),
    },
    deprime && {
      cle: "moral",
      poids: 4,
      q: () => ({
        texte: `${nomP(deprime)} paraît frustré ces derniers temps. Le courant passe-t-il encore ?`,
        reponses: [
          { texte: "Bien sûr. On va passer du temps ensemble pour remettre les choses à plat.", effets: { moral: { [deprime]: 8 } }, titre: `${nom} au chevet de ${court(deprime)}` },
          { texte: "Un pilote frustré, c'est un pilote qui a faim.", effets: { moral: { [deprime]: 2 }, reputation: 0.5 }, titre: `${nom} relativise la frustration de ${court(deprime)}` },
          { texte: "Personne n'est plus grand que l'équipe.", effets: { moral: { [deprime]: -5 }, confiance: 1 }, titre: `${nom} recadre ${court(deprime)}` },
        ],
      }),
    },
    cible && {
      cle: "rumeur",
      poids: 2,
      q: () => ({
        texte: `On annonce ${nomP(cible.id)} chez ${nom} la saison prochaine. Info ou intox ?`,
        reponses: [
          { texte: "Intox. Je suis très content de mes deux pilotes.", effets: { moral: { tous: 3 } }, titre: `${nom} dément pour ${court(cible.id)}` },
          { texte: "On parle à tout le monde, c'est normal.", effets: { moral: { tous: -3 }, reputation: 1 }, titre: `${nom} ne ferme pas la porte à ${court(cible.id)}` },
          { texte: "Il serait le bienvenu, c'est un très grand pilote.", effets: { moral: { tous: -6 }, reputation: 1.5 }, titre: `${nom} drague ouvertement ${court(cible.id)}` },
        ],
      }),
    },
    c.depensesPlafond > plafond(c) * 0.8 && {
      cle: "plafond",
      poids: 2,
      q: () => ({
        texte: "Vous approchez du plafond budgétaire. Allez-vous devoir freiner le développement ?",
        reponses: [
          { texte: "On a tout prévu, il n'y a aucun souci.", effets: { reputation: 0.5 }, titre: `${nom} assure maîtriser son budget` },
          { texte: "Oui, il faudra faire des choix.", effets: { moral: { tous: -1 }, confiance: 0.5 }, titre: `${nom} contraint de lever le pied` },
          { texte: "Ce plafond pénalise ceux qui travaillent bien.", effets: { reputation: -0.5, confiance: 0.5 }, titre: `${nom} tacle le plafond budgétaire` },
        ],
      }),
    },
    c.projets.length > 0 && {
      cle: "evolutions",
      poids: 2,
      q: () => ({
        texte: choisir(["Des évolutions sur la voiture ce week-end ?", "L'usine tourne à plein régime, paraît-il. On verra quoi en piste ?"]),
        reponses: [
          { texte: "Un gros paquet arrive, vous allez voir la différence.", effets: { moral: { tous: 2 }, reputation: 0.5, confiance: 0.5 }, titre: `${nom} promet du nouveau` },
          { texte: "Quelques retouches, rien de spectaculaire.", effets: {}, titre: `${nom} avance à petits pas` },
          { texte: "Je ne vais pas aider nos concurrents.", effets: { reputation: -0.5 }, titre: `${nom} cultive le secret` },
        ],
      }),
    },
    nbCourses >= 5 && Math.abs(ptsA - ptsB) <= 10 && ptsA + ptsB > 0 && {
      cle: "consignes",
      poids: 2,
      q: () => ({
        texte: `${court(a)} et ${court(b)} sont au coude-à-coude. Y aura-t-il des consignes d'équipe ?`,
        reponses: [
          { texte: "Ils sont libres de se battre, tant qu'ils restent propres.", effets: { moral: { tous: 3 }, confiance: -0.5 }, titre: `Liberté totale chez ${nom}` },
          { texte: "L'équipe passe avant tout.", effets: { moral: { tous: -2 }, confiance: 1 }, titre: `${nom} n'exclut pas les consignes` },
          { texte: "On verra le moment venu.", effets: {}, titre: `${nom} garde ses cartes en main` },
        ],
      }),
    },
    junior && {
      cle: "academie",
      poids: 1.5,
      q: () => ({
        texte: `Quand verra-t-on ${nomP(junior)}, de votre académie, au volant d'une F1 ?`,
        reponses: [
          { texte: "Bientôt, il est presque prêt.", effets: { moral: { tous: -3 }, reputation: 1 }, titre: `${court(junior)} frappe à la porte de ${nom}` },
          { texte: "Il doit encore apprendre, on ne brûlera pas les étapes.", effets: { reputation: 0.5 }, titre: `${nom} prend son temps avec ${court(junior)}` },
        ],
      }),
    },
    SPRINTS.has(gp.id) && {
      cle: "sprint",
      poids: 2,
      q: () => ({
        texte: "Week-end sprint : bonne nouvelle pour vous ?",
        reponses: [
          { texte: "Plus de courses, plus de points à prendre.", effets: { moral: { tous: 1 } }, titre: `${nom} se frotte les mains avant le sprint` },
          { texte: "Ça complique la préparation, une seule séance d'essais.", effets: {}, titre: `${nom} se méfie du format sprint` },
          { texte: "Le sprint, c'est du spectacle, pas du sport.", effets: { reputation: -0.5, moral: { tous: -1 } }, titre: `${nom} n'aime pas le sprint` },
        ],
      }),
    },
    c.gpIndex === 0 && {
      cle: "premiere",
      poids: 8,
      q: () => ({
        texte: "Premier Grand Prix de la saison. Que vaut vraiment votre voiture ?",
        reponses: [
          { texte: "Elle est née sous une bonne étoile.", effets: { moral: { tous: 2 }, reputation: 0.5 }, titre: `${nom} croit en sa nouvelle voiture` },
          { texte: "Trop tôt pour le dire, on en saura plus dimanche soir.", effets: {}, titre: `${nom} attend le verdict de la piste` },
          { texte: "On a du retard, il faudra être patient.", effets: { confiance: -1, reputation: 0.5 }, titre: `${nom} avoue un début d'hiver difficile` },
        ],
      }),
    },
    c.gpIndex === CALENDRIER.length - 1 && {
      cle: "finale",
      poids: 8,
      q: () => ({
        texte: "Dernière course de la saison. Un mot sur cette année ?",
        reponses: [
          { texte: "Je suis fier de toute l'équipe.", effets: { moral: { tous: 3 } }, titre: `${nom} fier de sa saison` },
          { texte: "On peut mieux faire, et on fera mieux l'an prochain.", effets: { confiance: 1 }, titre: `${nom} pense déjà à l'an prochain` },
        ],
      }),
    },
    gp.pluie >= 0.3 && {
      cle: "pluie",
      poids: 2,
      q: () => ({
        texte: `La pluie pourrait s'inviter à ${gp.lieu}. Une bonne nouvelle pour vous ?`,
        reponses: [
          { texte: "Mes pilotes adorent la pluie.", effets: { moral: { tous: 2 } }, titre: `${nom} prie pour la pluie` },
          { texte: "C'est une loterie, on préfère le sec.", effets: {}, titre: `${nom} redoute la pluie` },
          { texte: "La pluie, c'est là qu'on voit les grands stratèges.", effets: { reputation: 0.5 }, titre: `${nom} attend la pluie de pied ferme` },
        ],
      }),
    },
    rangE >= 7 && {
      cle: "budget",
      poids: 1.5,
      q: () => ({
        texte: "Peut-on encore rivaliser avec les grosses écuries quand on a moins de moyens ?",
        reponses: [
          { texte: "Oui. Les idées comptent plus que l'argent.", effets: { moral: { tous: 2 }, reputation: 0.5 }, titre: `${nom} croit au génie plutôt qu'au budget` },
          { texte: "Soyons honnêtes : non, pas encore.", effets: { confiance: -0.5 }, titre: `${nom} lucide sur ses moyens` },
          { texte: "Il nous faut plus d'investissement, le propriétaire le sait.", effets: { confiance: -1.5, reputation: 1 }, titre: `${nom} réclame plus de moyens` },
        ],
      }),
    },
    {
      cle: "copie",
      poids: 1,
      q: () => ({
        texte: `Le patron de ${rival.nom} dit que votre voiture ressemble beaucoup à la sienne. Une réaction ?`,
        reponses: [
          { texte: "Qu'il s'occupe de sa voiture, il a du travail.", effets: { moral: { tous: 2 }, reputation: 1, confiance: -0.5 }, titre: `Le ton monte entre ${nom} et ${rival.nom}` },
          { texte: "La FIA a validé la voiture, le sujet est clos.", effets: { reputation: 0.5 }, titre: `${nom} renvoie ${rival.nom} vers la FIA` },
          { texte: "C'est flatteur, ça veut dire qu'on fait du bon travail.", effets: { moral: { tous: 1 }, reputation: 1 }, titre: `${nom} s'amuse des accusations de ${rival.nom}` },
        ],
      }),
    },
    {
      cle: "limites",
      poids: 1,
      q: () => ({
        texte: "Les limites de piste font encore polémique. Ton avis ?",
        reponses: [
          { texte: "La règle est la même pour tous, il faut la respecter.", effets: { reputation: 0.5 }, titre: `${nom} défend les commissaires` },
          { texte: "Ça devient ridicule, laissez les pilotes courir.", effets: { moral: { tous: 2 }, reputation: -0.5 }, titre: `${nom} s'agace des limites de piste` },
        ],
      }),
    },
    {
      cle: "motoriste",
      poids: 1,
      q: () => ({
        texte: "Êtes-vous satisfaits de votre moteur ?",
        reponses: [
          { texte: "Totalement, notre motoriste fait un travail remarquable.", effets: { reputation: 0.5 }, titre: `${nom} encense son motoriste` },
          { texte: "Il y a encore du travail, et ils le savent.", effets: { confiance: 0.5 }, titre: `${nom} met la pression sur son motoriste` },
        ],
      }),
    },
    {
      cle: "rival-pique",
      poids: 1,
      q: () => ({
        texte: `${rival.nom} affirme être devant vous dès ce week-end. Ça vous fait peur ?`,
        reponses: [
          { texte: "On répondra en piste.", effets: { moral: { tous: 2 } }, titre: `${nom} répond à ${rival.nom} : « rendez-vous en piste »` },
          { texte: "Qu'ils parlent, on travaille.", effets: { reputation: 0.5 }, titre: `${nom} ignore les piques de ${rival.nom}` },
          { texte: "Ils rêvent. On a une marge confortable.", effets: { moral: { tous: 1 }, reputation: 1, annonce: "points" }, titre: `${nom} se moque de ${rival.nom}` },
        ],
      }),
    },
  ];
  return [objectif, ...tirer(c, sujets, c.gpIndex === 0 || hasard() < 0.6 ? 2 : 1)];
}

// ——— Après le Grand Prix ———

export function questionsApresGP(c: Carriere, lignes: { pilote: string; position: number | null; abandon: string | null }[]): Question[] {
  const nom = ECURIE_PAR_ID.get(c.ecurie)!.nom;
  const miens = mesPilotesIds(c);
  const nos = lignes.filter((l) => miens.includes(l.pilote));
  const classes = nos.filter((l) => l.position).sort((a, b) => a.position! - b.position!);
  const meilleur = classes[0];
  const qs: Question[] = [];
  const j = (): string => choisir(MEDIAS);
  if (classes.length === 2 && classes[0].position === 1 && classes[1].position === 2) {
    qs.push({
      journaliste: j(),
      texte: `Doublé pour ${nom} ! Il y a eu bagarre entre vos pilotes ?`,
      reponses: [
        { texte: "Une bagarre propre, comme je les aime.", effets: { moral: { tous: 4 }, reputation: 1 }, titre: `Doublé historique pour ${nom}` },
        { texte: "On a géré la fin de course, l'équipe d'abord.", effets: { moral: { [classes[1].pilote]: -3, [classes[0].pilote]: 2 }, confiance: 1.5 }, titre: `${nom} orchestre son doublé` },
      ],
    });
  } else if (meilleur?.position === 1) {
    qs.push({
      journaliste: j(),
      texte: choisir([`Victoire de ${nomP(meilleur.pilote)} ! À qui la dois-tu ?`, `${court(meilleur.pilote)} s'impose ! C'est la plus belle de la saison ?`, `Quelle course de ${court(meilleur.pilote)}. Qu'est-ce qui a fait la différence ?`]),
      reponses: [
        { texte: "À toute l'équipe, à l'usine comme sur le circuit.", effets: { moral: { tous: 3 }, reputation: 1 }, titre: `${nom} célèbre une victoire collective` },
        { texte: `À ${court(meilleur.pilote)}, il a été exceptionnel.`, effets: { moral: { [meilleur.pilote]: 7, ...Object.fromEntries(miens.filter((x) => x !== meilleur.pilote).map((x) => [x, -2])) } }, titre: `${court(meilleur.pilote)} porté aux nues par ${nom}` },
        { texte: "À la voiture : nos ingénieurs ont fait un travail énorme.", effets: { confiance: 1.5, moral: { tous: -1 } }, titre: `${nom} salue le travail de son usine` },
      ],
    });
  } else if (meilleur && meilleur.position! <= 3) {
    qs.push({
      journaliste: j(),
      texte: choisir([`Un podium pour ${nomP(meilleur.pilote)}. Satisfait ?`, `P${meilleur.position} pour ${court(meilleur.pilote)}. Il manquait quoi pour gagner ?`, `${court(meilleur.pilote)} sur le podium : la récompense de votre travail ?`]),
      reponses: [
        { texte: "Très, c'est la récompense du travail de tous.", effets: { moral: { tous: 2 } }, titre: `${nom} savoure son podium` },
        { texte: "Content, mais on veut plus : la victoire.", effets: { confiance: 1, reputation: 0.5 }, titre: `${nom} en veut encore plus` },
        { texte: "Il manquait un peu de rythme, on va le trouver.", effets: { confiance: 0.5 }, titre: `${nom} cherche les derniers dixièmes` },
      ],
    });
  } else if (!nos.some((l) => l.position && l.position <= 10)) {
    const fautif = nos.find((l) => l.abandon === "accident");
    qs.push({
      journaliste: j(),
      texte: choisir(["Aucun point ce week-end. Que s'est-il passé ?", "Un dimanche à oublier pour vous ?", `Zéro point pour ${nom}. Comment l'expliques-tu ?`]),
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
      journaliste: j(),
      texte: choisir(["Des points ce week-end. Quel bilan ?", `P${meilleur!.position} pour ${court(meilleur!.pilote)}. Content de ce résultat ?`, "Un week-end correct, sans plus ?"]),
      reponses: [
        { texte: "Solide. On progresse course après course.", effets: { moral: { tous: 1 } }, titre: `${nom} satisfait de sa régularité` },
        { texte: "Insuffisant, ce n'est pas notre place.", effets: { confiance: 0.5, moral: { tous: -2 } }, titre: `${nom} pas content malgré les points` },
        { texte: "Ce sont des points précieux pour le championnat.", effets: { sponsors: 1 }, titre: `${nom} engrange` },
      ],
    });
  }

  const casse = nos.find((l) => l.abandon && l.abandon !== "accident");
  const crash = nos.find((l) => l.abandon === "accident");
  const ecart = classes.length === 2 ? classes[1].position! - classes[0].position! : 0;
  const lent = classes[1]?.pilote;
  const rangE = classementEcuries(c).findIndex((r) => r.ecurie === c.ecurie) + 1;
  const vainqueur = lignes.find((l) => l.position === 1);
  const ecV = vainqueur ? ECURIE_PAR_ID.get(c.pilotes[vainqueur.pilote]?.contrat.ecurie ?? "") : undefined;
  const prochain = CALENDRIER[c.gpIndex];

  qs.push(
    ...tirer(
      c,
      [
        casse && {
          cle: "fiabilite",
          poids: 5,
          q: () => ({
            texte: `Abandon de ${court(casse.pilote)} sur problème de ${casse.abandon}. La fiabilité vous inquiète ?`,
            reponses: [
              { texte: "Nos fournisseurs doivent nous donner des réponses.", effets: { confiance: 0.5, reputation: -0.5 }, titre: `${nom} pointe ses fournisseurs` },
              { texte: "C'est à nous de travailler, je prends ça pour moi.", effets: { confiance: -0.5, moral: { tous: 1 }, reputation: 0.5 }, titre: `${nom} assume la casse` },
              { texte: "Ça arrive en course, on passe à autre chose.", effets: {}, titre: `${nom} relativise l'abandon de ${court(casse.pilote)}` },
            ],
          }),
        },
        crash &&
          meilleur?.position &&
          meilleur.position <= 10 && {
            cle: "accrochage",
            poids: 3,
            q: () => ({
              texte: `${court(crash.pilote)} a fini dans le mur. Erreur de pilotage ?`,
              reponses: [
                { texte: "Ce sont des choses qui arrivent quand on attaque.", effets: { moral: { [crash.pilote]: 4 } }, titre: `${nom} couvre ${court(crash.pilote)}` },
                { texte: "Oui, et il le sait.", effets: { moral: { [crash.pilote]: -5 }, confiance: 0.5 }, titre: `${nom} pointe l'erreur de ${court(crash.pilote)}` },
              ],
            }),
          },
        lent &&
          ecart >= 6 && {
            cle: "ecart-pilotes",
            poids: 2,
            q: () => ({
              texte: `${court(lent)} a fini loin derrière son équipier. Une explication ?`,
              reponses: [
                { texte: "Une stratégie différente, rien d'inquiétant.", effets: { moral: { [lent]: 3 } }, titre: `${nom} défend ${court(lent)}` },
                { texte: "Il n'avait pas le rythme aujourd'hui.", effets: { moral: { [lent]: -3 }, confiance: 0.5 }, titre: `${court(lent)} à la peine chez ${nom}` },
              ],
            }),
          },
        ecV &&
          ecV.id !== c.ecurie && {
            cle: "dominateur",
            poids: 1,
            q: () => ({
              texte: `${ecV.nom} a gagné aujourd'hui. Sont-ils imbattables ?`,
              reponses: [
                { texte: "Personne n'est imbattable.", effets: { moral: { tous: 2 } }, titre: `${nom} ne s'avoue pas vaincu face à ${ecV.nom}` },
                { texte: "Ils ont fait une course parfaite, chapeau.", effets: { reputation: 0.5 }, titre: `${nom} beau joueur face à ${ecV.nom}` },
              ],
            }),
          },
        {
          cle: "strategie",
          poids: 1.5,
          q: () => ({
            texte: "Avec le recul, la stratégie était-elle la bonne ?",
            reponses: [
              { texte: "Oui, on a tiré le maximum de la voiture.", effets: { moral: { tous: 1 } }, titre: `${nom} défend sa stratégie` },
              { texte: "On a été trop prudents, on en tirera les leçons.", effets: { confiance: 0.5 }, titre: `${nom} fait son autocritique` },
            ],
          }),
        },
        {
          cle: "classement",
          poids: 1,
          q: () => ({
            texte: `${nom} pointe au ${rangE === 1 ? "1er" : `${rangE}e`} rang des constructeurs. Conforme à vos attentes ?`,
            reponses: [
              rangE <= c.objectifRang
                ? { texte: "Oui, on est là où on doit être.", effets: { confiance: 0.5 }, titre: `${nom} dans les clous` }
                : { texte: "Non, on doit remonter, et vite.", effets: { confiance: 0.5, moral: { tous: -1 } }, titre: `${nom} veut remonter au classement` },
              { texte: "Le classement, on le regardera à la fin.", effets: {}, titre: `${nom} ne regarde pas le classement` },
            ],
          }),
        },
        prochain && {
          cle: "prochain",
          poids: 1,
          q: () => ({
            texte: `Prochaine étape : ${prochain.lieu}. Ce circuit vous convient ?`,
            reponses: [
              { texte: "On l'aime bien, on y va avec confiance.", effets: { moral: { tous: 2 } }, titre: `${nom} attend ${prochain.lieu} avec impatience` },
              { texte: "On verra sur place.", effets: {}, titre: `${nom} prudent avant ${prochain.lieu}` },
            ],
          }),
        },
        {
          cle: "fans",
          poids: 1,
          q: () => ({
            texte: "Un mot pour les supporters qui étaient là ce week-end ?",
            reponses: [
              { texte: "Merci à eux, ils nous portent.", effets: { moral: { tous: 1 }, sponsors: 1 }, titre: `${nom} remercie ses supporters` },
              { texte: "On leur doit plus que ça. On va leur offrir mieux.", effets: { confiance: 0.5 }, titre: `${nom} promet mieux à ses fans` },
            ],
          }),
        },
      ],
      1,
    ),
  );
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
