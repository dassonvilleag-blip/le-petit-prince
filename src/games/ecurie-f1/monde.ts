// Écurie F1 — la base de données du monde réel : qui possède et dirige chaque
// écurie, le caractère des propriétaires, le staff connu. Comme dans FM, elle
// porte un numéro de version : une mise à jour ne touche que les nouvelles
// carrières (les carrières en cours gardent leur monde, enregistré dans la
// sauvegarde).
//
// Les notes du staff (1-20) et les traits de caractère sont des estimations,
// inspirées de l'image publique de chacun.

import type { Role } from "./data.ts";

export const BASE = { version: "2026.1", libelle: "Base 2026 · MAJ 1" };

// Poids que le propriétaire donne à chaque critère quand il te juge.
export interface Priorites {
  resultats: number;
  finances: number;
  jeunes: number;
  image: number;
}

export interface ProfilEcurie {
  patron: string; // celui à qui tu rends des comptes (signe ses messages)
  titrePatron: string;
  actionnaires: string;
  pdg?: string; // un PDG au-dessus du team principal gère le commercial
  tp: string; // team principal en poste au début de la carrière
  tpAussiPdg?: boolean; // le team principal cumule avec la direction générale
  patience: number; // < 1 : juge vite et durement ; > 1 : laisse du temps
  exigence: number; // places à gagner par rapport à l'an dernier
  priorites: Priorites;
  garder?: string; // pilote qu'on ne touche pas
  jeunesMaison?: boolean; // veut voir des jeunes du programme titularisés
  devise: string; // sa philosophie, dite à l'arrivée
}

export const PROFILS_ECURIES: Record<string, ProfilEcurie> = {
  mercedes: {
    patron: "Toto Wolff",
    titrePatron: "PDG et copropriétaire de Mercedes F1",
    actionnaires: "Mercedes-Benz Group (Ola Källenius), INEOS (Jim Ratcliffe) et Toto Wolff, environ un tiers chacun",
    tp: "Toto Wolff",
    tpAussiPdg: true,
    patience: 1,
    exigence: 1,
    priorites: { resultats: 3, finances: 2, jeunes: 1, image: 1 },
    devise: "Je juge sur les faits et sur les données. Pas d'excuses, des solutions.",
  },
  ferrari: {
    patron: "John Elkann",
    titrePatron: "Président de Ferrari",
    actionnaires: "Ferrari N.V., cotée en Bourse et contrôlée par Exor, la holding de la famille Agnelli",
    tp: "Frédéric Vasseur",
    patience: 0.65,
    exigence: 2,
    priorites: { resultats: 4, finances: 1, jeunes: 0.5, image: 2 },
    devise: "Ferrari ne court pas pour participer. Toute l'Italie attend le titre, et elle n'est pas patiente.",
  },
  mclaren: {
    patron: "Zak Brown",
    titrePatron: "PDG de McLaren Racing",
    actionnaires: "Mumtalakat, le fonds souverain de Bahreïn, avec des investisseurs minoritaires",
    pdg: "Zak Brown",
    tp: "Andrea Stella",
    patience: 1,
    exigence: 1,
    priorites: { resultats: 3, finances: 1.5, jeunes: 1, image: 2 },
    devise: "Des résultats en piste et des partenaires heureux : c'est comme ça qu'on finance la victoire.",
  },
  redbull: {
    patron: "Oliver Mintzlaff",
    titrePatron: "Directeur des projets sportifs de Red Bull GmbH",
    actionnaires: "Red Bull GmbH : la famille Yoovidhya (51 %) et Mark Mateschitz (49 %)",
    tp: "Laurent Mekies",
    tpAussiPdg: true,
    patience: 0.8,
    exigence: 1,
    priorites: { resultats: 3.5, finances: 1, jeunes: 2, image: 1 },
    jeunesMaison: true,
    devise: "Chez Red Bull, on gagne, et on gagne avec nos jeunes. Le programme junior n'est pas une option.",
  },
  racingbulls: {
    patron: "Peter Bayer",
    titrePatron: "PDG de Racing Bulls",
    actionnaires: "Red Bull GmbH, comme l'écurie sœur",
    pdg: "Peter Bayer",
    tp: "Alan Permane",
    patience: 1.1,
    exigence: 0,
    priorites: { resultats: 1.5, finances: 1.5, jeunes: 3, image: 1 },
    jeunesMaison: true,
    devise: "Notre mission : préparer les futurs pilotes Red Bull. Et marquer des points en chemin.",
  },
  haas: {
    patron: "Gene Haas",
    titrePatron: "Propriétaire de Haas",
    actionnaires: "Gene Haas, seul propriétaire",
    tp: "Ayao Komatsu",
    patience: 1,
    exigence: 0,
    priorites: { resultats: 2, finances: 3.5, jeunes: 0.5, image: 1 },
    devise: "Je ne jette pas l'argent par les fenêtres. Des points, et des comptes à l'équilibre.",
  },
  alpine: {
    patron: "Flavio Briatore",
    titrePatron: "Conseiller exécutif, envoyé par Renault",
    actionnaires: "Renault Group (François Provost), avec des investisseurs minoritaires (Otro Capital)",
    tp: "Flavio Briatore",
    patience: 0.7,
    exigence: 1,
    priorites: { resultats: 3, finances: 2, jeunes: 1, image: 1 },
    devise: "Je n'ai pas de temps à perdre. Les résultats, c'est maintenant.",
  },
  williams: {
    patron: "Matthew Savage",
    titrePatron: "Président de Williams, pour Dorilton Capital",
    actionnaires: "Dorilton Capital, un fonds d'investissement américain",
    tp: "James Vowles",
    patience: 1.3,
    exigence: 0,
    priorites: { resultats: 2.5, finances: 2, jeunes: 1.5, image: 1 },
    devise: "On reconstruit Williams pour qu'elle redevienne championne. Je suis patient, mais je veux voir la progression.",
  },
  audi: {
    patron: "Mattia Binotto",
    titrePatron: "Directeur du projet F1 d'Audi",
    actionnaires: "Audi AG (groupe Volkswagen), avec une participation du fonds souverain du Qatar",
    pdg: "Mattia Binotto",
    tp: "Jonathan Wheatley",
    patience: 1.4,
    exigence: 0,
    priorites: { resultats: 2, finances: 1.5, jeunes: 1.5, image: 2 },
    devise: "Audi est là pour gagner, à l'horizon 2030. Construis l'équipe qui y arrivera.",
  },
  aston: {
    patron: "Lawrence Stroll",
    titrePatron: "Président exécutif d'Aston Martin F1",
    actionnaires: "Lawrence Stroll et un consortium d'investisseurs",
    tp: "Adrian Newey",
    patience: 0.8,
    exigence: 2,
    priorites: { resultats: 3, finances: 1, jeunes: 0.5, image: 2 },
    garder: "stroll",
    devise: "J'ai construit l'usine la plus moderne du plateau et attiré les meilleurs. Maintenant, je veux des victoires.",
  },
  cadillac: {
    patron: "Dan Towriss",
    titrePatron: "PDG de TWG Motorsports",
    actionnaires: "TWG Global (Mark Walter et Dan Towriss), associé à General Motors",
    tp: "Graeme Lowdon",
    patience: 1.5,
    exigence: 0,
    priorites: { resultats: 2, finances: 1.5, jeunes: 1, image: 2.5 },
    devise: "L'Amérique nous regarde. Sois crédible, fais-nous respecter, et les résultats suivront.",
  },
};

// Staff clé connu (le reste est complété par des profils générés).
// inge1 / inge2 = ingénieurs de course des voitures 1 et 2 (ordre de l'alignement).
export interface StaffReel {
  nom: string;
  note: number;
  naissance?: number;
}
export const STAFF_REEL: Record<string, Partial<Record<Role, StaffReel>>> = {
  mercedes: {
    dt: { nom: "James Allison", note: 18, naissance: 1968 },
    sportif: { nom: "Ron Meadows", note: 16 },
    aero: { nom: "Jarrod Murphy", note: 15 },
    inge1: { nom: "Marcus Dudley", note: 15 },
    inge2: { nom: "Peter Bonnington", note: 17 },
  },
  ferrari: {
    dt: { nom: "Loïc Serra", note: 16 },
    sportif: { nom: "Diego Ioverno", note: 15 },
    inge1: { nom: "Bryan Bozzi", note: 15 },
    inge2: { nom: "Riccardo Adami", note: 15 },
    stratege: { nom: "Ravin Jain", note: 14 },
  },
  mclaren: {
    dt: { nom: "Rob Marshall", note: 17, naissance: 1966 },
    aero: { nom: "Peter Prodromou", note: 18, naissance: 1966 },
    inge1: { nom: "Will Joseph", note: 16 },
    inge2: { nom: "Tom Stallard", note: 16, naissance: 1978 },
    stratege: { nom: "Randeep Singh", note: 16 },
  },
  redbull: {
    dt: { nom: "Pierre Waché", note: 17, naissance: 1974 },
    aero: { nom: "Enrico Balbo", note: 15 },
    inge1: { nom: "Gianpiero Lambiase", note: 18, naissance: 1980 },
    stratege: { nom: "Hannah Schmitz", note: 18 },
  },
  haas: {
    dt: { nom: "Andrea De Zordo", note: 13 },
    inge1: { nom: "Laura Müller", note: 13 },
    inge2: { nom: "Ronan O'Hare", note: 13 },
  },
  williams: {
    dt: { nom: "Pat Fry", note: 16, naissance: 1964 },
    inge1: { nom: "James Urwin", note: 14 },
    inge2: { nom: "Gaëtan Jego", note: 14 },
  },
  audi: {
    dt: { nom: "James Key", note: 15, naissance: 1972 },
  },
  aston: {
    dt: { nom: "Adrian Newey", note: 20, naissance: 1958 },
  },
  cadillac: {
    dt: { nom: "Nick Chester", note: 14, naissance: 1969 },
  },
};

// Quand un PDG est au-dessus du team principal, c'est lui qui gère les sponsors.
export const PDG_COMMERCIAL: Record<string, number> = { mclaren: 18, racingbulls: 14, audi: 15 };

// Délai avant qu'un membre du staff débauché chez un rival puisse travailler
// pour toi (« gardening leave »), en mois.
export const PREAVIS: Record<Role, number> = { dt: 9, aero: 9, inge1: 4, inge2: 4, stratege: 6, meca: 3, sportif: 6, commercial: 3, scout: 3 };

// Anciens team principals libres au début de la carrière : ils reviennent
// quand une écurie limoge son patron.
export const TP_LIBRES = ["Christian Horner", "Guenther Steiner", "Andreas Seidl", "Otmar Szafnauer", "Oliver Oakes", "Jost Capito", "Cyril Abiteboul"];

// Nationalités proposées pour le joueur.
export const NATIONALITES: [string, string][] = [
  ["🇫🇷", "France"],
  ["🇧🇪", "Belgique"],
  ["🇨🇭", "Suisse"],
  ["🇨🇦", "Canada"],
  ["🇮🇹", "Italie"],
  ["🇬🇧", "Royaume-Uni"],
  ["🇩🇪", "Allemagne"],
  ["🇪🇸", "Espagne"],
  ["🇳🇱", "Pays-Bas"],
  ["🇦🇹", "Autriche"],
  ["🇺🇸", "États-Unis"],
  ["🇧🇷", "Brésil"],
  ["🇯🇵", "Japon"],
  ["🇦🇺", "Australie"],
];
