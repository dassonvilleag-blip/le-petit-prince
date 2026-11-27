// Écurie F1 — guide de démarrage : une série de messages de l'équipe pendant
// la pré-saison de la première carrière, un par semaine. Le joueur peut le
// refuser dès le premier message.

import type { Carriere } from "./state.ts";
import { poster } from "./outils.ts";
import { patron } from "./direction.ts";

const ETAPES: { de: string; sujet: string; corps: string }[] = [
  {
    de: "Ton assistante",
    sujet: "Guide 1/7 : le temps qui passe",
    corps: `Le bouton rouge en haut, « Continuer », fait avancer le temps semaine par semaine jusqu'au prochain Grand Prix. Il s'arrête tout seul dès qu'un message important arrive : lis-le, réponds s'il y a des boutons, puis continue.
Le menu te donne accès à tout : ✉️ Messages, 👥 Écurie (pilotes, staff, mercato, académie), 🔧 Usine, 💰 Finances et 🏆 Classements.
Rien ne presse : tant que tu ne cliques pas sur « Continuer », le temps est figé. Ta partie est sauvegardée automatiquement.`,
  },
  {
    de: "Direction technique",
    sujet: "Guide 2/7 : développer la voiture",
    corps: `Dans 🔧 Usine, chaque pièce a une note. Clique sur « Développer » pour lancer un projet : petite évolution (3 semaines, pas chère), évolution (5 semaines) ou gros package (9 semaines, cher, plus risqué). Un projet peut rater.
Commence par les pièces les plus faibles, et lance des projets dès maintenant : les rivaux, eux, ne s'arrêtent jamais.
Les pièces aéro consomment des heures de soufflerie : moins tu es bien classé, plus la FIA t'en donne.
Chaque circuit favorise le moteur, l'aéro ou la mécanique : regarde le profil du prochain GP sur l'accueil.
En bas de l'usine, tu choisis la part du travail consacrée à la voiture de l'an prochain. C'est utile en fin de saison, et surtout l'année d'un nouveau règlement (tous les 4 ans).`,
  },
  {
    de: "Direction financière",
    sujet: "Guide 3/7 : l'argent",
    corps: `💰 Finances montre la trésorerie et le plafond budgétaire (215 M$ par saison). Le dépasser coûte une grosse amende.
Les sponsors paient chaque mois et ont un objectif (classement, podiums, points). S'ils sont déçus, ils ne renouvellent pas.
Un emplacement de sponsor est libre : des offres vont arriver dans ta messagerie. Compare le montant et l'objectif avant de signer, une offre expire au bout de 3 semaines.
Si la trésorerie passe dans le rouge, ralentis la R&D.`,
  },
  {
    de: "Directeur sportif",
    sujet: "Guide 4/7 : les pilotes et le staff",
    corps: `Dans 👥 Écurie, chaque pilote a 10 attributs notés de 1 à 20 (qualif, rythme, dépassement, pneus, pluie…) et un moral. Un pilote heureux va plus vite.
Le statut (n°1, égalité, n°2) joue sur le moral : un n°2 presque aussi fort que son équipier finit par râler.
Surveille la fin des contrats. Pour prolonger ou recruter, fais une offre dans « Mercato » ; l'agent peut accepter, refuser ou faire une contre-proposition.
Le staff clé (directeur technique, aérodynamicien, ingénieurs de course, stratège, chef mécanicien) a un vrai effet sur la R&D, les arrêts au stand et les prévisions météo.
L'académie forme des jeunes : certains deviendront peut-être des champions.`,
  },
  {
    de: "Le propriétaire",
    sujet: "Guide 5/7 : la direction et la presse",
    corps: `Sur l'accueil, tu vois ma confiance en toi et tes objectifs de la saison : classement, mais aussi finances, jeunes ou image selon ce qui compte pour moi. Je te juge sur l'ensemble. Si ça ne va pas, je finirai par chercher quelqu'un d'autre.
Chaque écurie a son patron et ses attentes : chez Ferrari on exige le titre, chez Haas on surveille chaque dollar.
Avant et après chaque course, la presse te pose des questions. Tes réponses jouent sur le moral des pilotes, sur ma confiance, sur ta réputation et sur les sponsors.
Attention aux promesses : si tu annonces une victoire et que tu finis loin, on te le fera payer. Une bonne réputation attire les offres des grandes écuries.`,
  },
  {
    de: "Ingénieur de course",
    sujet: "Guide 6/7 : le week-end de course",
    corps: `Quand le bouton affiche « Week-end de course », c'est parti :
1. Essais libres : choisis un programme par pilote. « Réglages course » rend la voiture plus rapide le dimanche, « Simulation de qualif » fait gagner du temps sur un tour, « Longs relais » use moins les pneus.
2. Qualifications Q1, Q2 et Q3 : pour chaque séance, choisis la prise de risque. « À la limite » est plus rapide mais provoque plus de fautes.
3. Grille : choisis les pneus de départ. Tendres = rapides mais s'usent vite. Durs = l'inverse.
6 week-ends ont aussi une course sprint le samedi (un tiers de la distance, points pour les 8 premiers).`,
  },
  {
    de: "Stratège",
    sujet: "Guide 7/7 : pendant la course",
    corps: `Pendant la course, chacun de tes pilotes a son panneau d'ordres :
• Rythme 🔥 Attaque / Normal / 🐢 Gestion : plus vite, ou moins d'usure des pneus.
• Box : choisis les pneus et il rentre au stand au tour suivant.
• « Laisser passer l'équipier » si celui qui est juste derrière est plus rapide.
• « Ingénieur auto » : l'ingénieur gère les arrêts à ta place.
Sur le sec, il faut utiliser au moins deux types de pneus secs, sinon pénalité. Sous voiture de sécurité, un arrêt coûte beaucoup moins de temps : c'est souvent le moment de rentrer. S'il pleut, passe en intermédiaires ou en pneus pluie.
Tu peux accélérer le temps (×2, ×4, ×10), faire pause (⏸) ou toucher ⏭ pour laisser l'ingénieur finir la course.
C'est tout pour le guide. Bonne saison, patron !`,
  },
];

// Message d'accueil qui propose le guide.
export function proposerGuide(c: Carriere): void {
  poster(c, "Ton assistante", "Bienvenue ! Veux-tu un guide ?", "Première fois à la tête d'une écurie ? Je peux t'envoyer quelques conseils, un message par semaine jusqu'au premier Grand Prix.", {
    important: true,
    actions: [
      { label: "Oui, guide-moi", code: "guide:0:oui" },
      { label: "Non merci, je connais", code: "guide:0:non" },
    ],
  });
}

export function repondreGuide(c: Carriere, oui: boolean): void {
  c.guide = oui ? 0 : -1;
  if (oui) envoyerEtape(c);
}

// Chaque semaine : l'étape suivante du guide.
export function semaineGuide(c: Carriere): void {
  if (c.guide !== undefined && c.guide > 0) envoyerEtape(c);
}

function envoyerEtape(c: Carriere): void {
  const e = ETAPES[c.guide!];
  if (!e) return void (c.guide = -1);
  poster(c, e.de === "Le propriétaire" ? patron(c) : e.de, e.sujet, e.corps, { important: true });
  c.guide = c.guide! + 1 < ETAPES.length ? c.guide! + 1 : -1;
}
