// Écurie F1 — données de la saison : écuries, pilotes, calendrier.
// Tout est ici pour être mis à jour d'une saison à l'autre sans toucher au
// reste. Les notes (voiture, pilote, fiabilité) sont des valeurs de jeu,
// pas des statistiques officielles.

export interface Ecurie {
  id: string;
  nom: string;
  moteur: string;
  couleur: string; // couleur principale de la voiture
  lisere: string; // couleur secondaire (contour, accents)
  voiture: number; // performance 0-100
  fiabilite: number; // 0-100
  pilotes: [string, string];
}

export interface Pilote {
  id: string;
  nom: string; // nom complet affiché
  code: string; // trigramme officiel
  numero: number;
  pays: string; // drapeau emoji
  talent: number; // vitesse pure 0-100
  regularite: number; // 0-100 : moins d'erreurs et de dispersion
}

export interface GrandPrix {
  id: string;
  nom: string;
  lieu: string;
  pays: string; // drapeau emoji
  date: string; // AAAA-MM-JJ, jour de course
  tours: number;
  tempsTour: number; // tour de référence en course, secondes
  usure: number; // facteur d'usure des pneus (1 = moyen)
  depassement: number; // facilité de dépassement 0-1
  pertePit: number; // temps perdu par un passage au stand, secondes
  pluie: number; // probabilité de pluie pendant la course 0-1
  safetyCar: number; // multiplicateur du risque d'incident
}

export const SAISON = 2026;

export const ECURIES: Ecurie[] = [
  { id: "mercedes", nom: "Mercedes", moteur: "Mercedes", couleur: "#00d7b6", lisere: "#1b1b1b", voiture: 93, fiabilite: 90, pilotes: ["russell", "antonelli"] },
  { id: "ferrari", nom: "Ferrari", moteur: "Ferrari", couleur: "#e8002d", lisere: "#ffeb3b", voiture: 92, fiabilite: 86, pilotes: ["leclerc", "hamilton"] },
  { id: "mclaren", nom: "McLaren", moteur: "Mercedes", couleur: "#ff8000", lisere: "#1b1b1b", voiture: 92, fiabilite: 90, pilotes: ["norris", "piastri"] },
  { id: "redbull", nom: "Red Bull", moteur: "Red Bull Ford", couleur: "#3671c6", lisere: "#ffd200", voiture: 90, fiabilite: 82, pilotes: ["verstappen", "hadjar"] },
  { id: "haas", nom: "Haas", moteur: "Ferrari", couleur: "#eeeeee", lisere: "#d0021b", voiture: 82, fiabilite: 84, pilotes: ["ocon", "bearman"] },
  { id: "alpine", nom: "Alpine", moteur: "Mercedes", couleur: "#0093cc", lisere: "#ff87bc", voiture: 82, fiabilite: 86, pilotes: ["gasly", "colapinto"] },
  { id: "racingbulls", nom: "Racing Bulls", moteur: "Red Bull Ford", couleur: "#6692ff", lisere: "#ffffff", voiture: 81, fiabilite: 82, pilotes: ["lawson", "lindblad"] },
  { id: "williams", nom: "Williams", moteur: "Mercedes", couleur: "#1868db", lisere: "#ffffff", voiture: 80, fiabilite: 86, pilotes: ["albon", "sainz"] },
  { id: "audi", nom: "Audi", moteur: "Audi", couleur: "#8e9aa5", lisere: "#ff2d2d", voiture: 79, fiabilite: 78, pilotes: ["hulkenberg", "bortoleto"] },
  { id: "aston", nom: "Aston Martin", moteur: "Honda", couleur: "#229971", lisere: "#cedc00", voiture: 76, fiabilite: 74, pilotes: ["alonso", "stroll"] },
  { id: "cadillac", nom: "Cadillac", moteur: "Ferrari", couleur: "#c9b27c", lisere: "#1a1a1a", voiture: 72, fiabilite: 80, pilotes: ["perez", "bottas"] },
];

export const PILOTES: Pilote[] = [
  { id: "russell", nom: "George Russell", code: "RUS", numero: 63, pays: "🇬🇧", talent: 92, regularite: 90 },
  { id: "antonelli", nom: "Kimi Antonelli", code: "ANT", numero: 12, pays: "🇮🇹", talent: 87, regularite: 78 },
  { id: "leclerc", nom: "Charles Leclerc", code: "LEC", numero: 16, pays: "🇲🇨", talent: 94, regularite: 86 },
  { id: "hamilton", nom: "Lewis Hamilton", code: "HAM", numero: 44, pays: "🇬🇧", talent: 90, regularite: 90 },
  { id: "norris", nom: "Lando Norris", code: "NOR", numero: 1, pays: "🇬🇧", talent: 93, regularite: 86 },
  { id: "piastri", nom: "Oscar Piastri", code: "PIA", numero: 81, pays: "🇦🇺", talent: 92, regularite: 90 },
  { id: "verstappen", nom: "Max Verstappen", code: "VER", numero: 3, pays: "🇳🇱", talent: 98, regularite: 95 },
  { id: "hadjar", nom: "Isack Hadjar", code: "HAD", numero: 6, pays: "🇫🇷", talent: 85, regularite: 80 },
  { id: "ocon", nom: "Esteban Ocon", code: "OCO", numero: 31, pays: "🇫🇷", talent: 82, regularite: 84 },
  { id: "bearman", nom: "Oliver Bearman", code: "BEA", numero: 87, pays: "🇬🇧", talent: 83, regularite: 79 },
  { id: "gasly", nom: "Pierre Gasly", code: "GAS", numero: 10, pays: "🇫🇷", talent: 86, regularite: 86 },
  { id: "colapinto", nom: "Franco Colapinto", code: "COL", numero: 43, pays: "🇦🇷", talent: 78, regularite: 74 },
  { id: "lawson", nom: "Liam Lawson", code: "LAW", numero: 30, pays: "🇳🇿", talent: 80, regularite: 78 },
  { id: "lindblad", nom: "Arvid Lindblad", code: "LIN", numero: 41, pays: "🇬🇧", talent: 79, regularite: 74 },
  { id: "albon", nom: "Alexander Albon", code: "ALB", numero: 23, pays: "🇹🇭", talent: 86, regularite: 87 },
  { id: "sainz", nom: "Carlos Sainz", code: "SAI", numero: 55, pays: "🇪🇸", talent: 88, regularite: 89 },
  { id: "hulkenberg", nom: "Nico Hülkenberg", code: "HUL", numero: 27, pays: "🇩🇪", talent: 84, regularite: 88 },
  { id: "bortoleto", nom: "Gabriel Bortoleto", code: "BOR", numero: 5, pays: "🇧🇷", talent: 82, regularite: 80 },
  { id: "alonso", nom: "Fernando Alonso", code: "ALO", numero: 14, pays: "🇪🇸", talent: 90, regularite: 92 },
  { id: "stroll", nom: "Lance Stroll", code: "STR", numero: 18, pays: "🇨🇦", talent: 78, regularite: 76 },
  { id: "perez", nom: "Sergio Pérez", code: "PER", numero: 11, pays: "🇲🇽", talent: 84, regularite: 82 },
  { id: "bottas", nom: "Valtteri Bottas", code: "BOT", numero: 77, pays: "🇫🇮", talent: 83, regularite: 87 },
];

// Calendrier 2026 (24 Grands Prix). Tours et temps au tour proches du réel.
export const CALENDRIER: GrandPrix[] = [
  { id: "australie", nom: "GP d'Australie", lieu: "Melbourne", pays: "🇦🇺", date: "2026-03-08", tours: 58, tempsTour: 81, usure: 0.9, depassement: 0.55, pertePit: 19, pluie: 0.15, safetyCar: 1.4 },
  { id: "chine", nom: "GP de Chine", lieu: "Shanghai", pays: "🇨🇳", date: "2026-03-15", tours: 56, tempsTour: 96, usure: 1.1, depassement: 0.65, pertePit: 22, pluie: 0.2, safetyCar: 1 },
  { id: "japon", nom: "GP du Japon", lieu: "Suzuka", pays: "🇯🇵", date: "2026-03-29", tours: 53, tempsTour: 94, usure: 1.2, depassement: 0.35, pertePit: 22, pluie: 0.25, safetyCar: 0.9 },
  { id: "bahrein", nom: "GP de Bahreïn", lieu: "Sakhir", pays: "🇧🇭", date: "2026-04-12", tours: 57, tempsTour: 96, usure: 1.4, depassement: 0.75, pertePit: 23, pluie: 0, safetyCar: 0.8 },
  { id: "arabie", nom: "GP d'Arabie saoudite", lieu: "Djeddah", pays: "🇸🇦", date: "2026-04-19", tours: 50, tempsTour: 92, usure: 0.8, depassement: 0.6, pertePit: 20, pluie: 0, safetyCar: 1.6 },
  { id: "miami", nom: "GP de Miami", lieu: "Miami", pays: "🇺🇸", date: "2026-05-03", tours: 57, tempsTour: 91, usure: 1, depassement: 0.5, pertePit: 20, pluie: 0.2, safetyCar: 1.1 },
  { id: "canada", nom: "GP du Canada", lieu: "Montréal", pays: "🇨🇦", date: "2026-05-24", tours: 70, tempsTour: 76, usure: 0.9, depassement: 0.6, pertePit: 19, pluie: 0.25, safetyCar: 1.5 },
  { id: "monaco", nom: "GP de Monaco", lieu: "Monte-Carlo", pays: "🇲🇨", date: "2026-06-07", tours: 78, tempsTour: 75, usure: 0.5, depassement: 0.05, pertePit: 20, pluie: 0.15, safetyCar: 1.3 },
  { id: "espagne", nom: "GP d'Espagne", lieu: "Barcelone", pays: "🇪🇸", date: "2026-06-14", tours: 66, tempsTour: 78, usure: 1.3, depassement: 0.4, pertePit: 21, pluie: 0.1, safetyCar: 0.7 },
  { id: "autriche", nom: "GP d'Autriche", lieu: "Spielberg", pays: "🇦🇹", date: "2026-06-28", tours: 71, tempsTour: 68, usure: 1, depassement: 0.65, pertePit: 20, pluie: 0.25, safetyCar: 0.8 },
  { id: "silverstone", nom: "GP de Grande-Bretagne", lieu: "Silverstone", pays: "🇬🇧", date: "2026-07-05", tours: 52, tempsTour: 91, usure: 1.25, depassement: 0.55, pertePit: 20, pluie: 0.35, safetyCar: 0.9 },
  { id: "belgique", nom: "GP de Belgique", lieu: "Spa-Francorchamps", pays: "🇧🇪", date: "2026-07-19", tours: 44, tempsTour: 108, usure: 1, depassement: 0.7, pertePit: 19, pluie: 0.4, safetyCar: 1 },
  { id: "hongrie", nom: "GP de Hongrie", lieu: "Budapest", pays: "🇭🇺", date: "2026-07-26", tours: 70, tempsTour: 81, usure: 1.1, depassement: 0.2, pertePit: 20, pluie: 0.15, safetyCar: 0.7 },
  { id: "paysbas", nom: "GP des Pays-Bas", lieu: "Zandvoort", pays: "🇳🇱", date: "2026-08-23", tours: 72, tempsTour: 74, usure: 1, depassement: 0.2, pertePit: 22, pluie: 0.3, safetyCar: 1.1 },
  { id: "italie", nom: "GP d'Italie", lieu: "Monza", pays: "🇮🇹", date: "2026-09-06", tours: 53, tempsTour: 83, usure: 0.8, depassement: 0.7, pertePit: 24, pluie: 0.15, safetyCar: 0.9 },
  { id: "madrid", nom: "GP d'Espagne (Madrid)", lieu: "Madrid", pays: "🇪🇸", date: "2026-09-13", tours: 57, tempsTour: 90, usure: 1, depassement: 0.45, pertePit: 21, pluie: 0.1, safetyCar: 1.3 },
  { id: "bakou", nom: "GP d'Azerbaïdjan", lieu: "Bakou", pays: "🇦🇿", date: "2026-09-26", tours: 51, tempsTour: 106, usure: 0.8, depassement: 0.7, pertePit: 20, pluie: 0.05, safetyCar: 1.6 },
  { id: "singapour", nom: "GP de Singapour", lieu: "Marina Bay", pays: "🇸🇬", date: "2026-10-11", tours: 62, tempsTour: 96, usure: 1, depassement: 0.25, pertePit: 27, pluie: 0.3, safetyCar: 1.8 },
  { id: "austin", nom: "GP des États-Unis", lieu: "Austin", pays: "🇺🇸", date: "2026-10-25", tours: 56, tempsTour: 99, usure: 1.15, depassement: 0.6, pertePit: 20, pluie: 0.1, safetyCar: 0.9 },
  { id: "mexique", nom: "GP de Mexico", lieu: "Mexico", pays: "🇲🇽", date: "2026-11-01", tours: 71, tempsTour: 81, usure: 0.9, depassement: 0.5, pertePit: 22, pluie: 0.05, safetyCar: 1 },
  { id: "bresil", nom: "GP du Brésil", lieu: "Interlagos", pays: "🇧🇷", date: "2026-11-08", tours: 71, tempsTour: 74, usure: 1, depassement: 0.7, pertePit: 21, pluie: 0.4, safetyCar: 1.4 },
  { id: "lasvegas", nom: "GP de Las Vegas", lieu: "Las Vegas", pays: "🇺🇸", date: "2026-11-21", tours: 50, tempsTour: 97, usure: 0.7, depassement: 0.7, pertePit: 21, pluie: 0, safetyCar: 1.2 },
  { id: "qatar", nom: "GP du Qatar", lieu: "Lusail", pays: "🇶🇦", date: "2026-11-29", tours: 57, tempsTour: 85, usure: 1.4, depassement: 0.45, pertePit: 25, pluie: 0, safetyCar: 0.9 },
  { id: "abudhabi", nom: "GP d'Abou Dhabi", lieu: "Yas Marina", pays: "🇦🇪", date: "2026-12-06", tours: 58, tempsTour: 89, usure: 0.9, depassement: 0.45, pertePit: 21, pluie: 0, safetyCar: 0.8 },
];

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export const ECURIE_PAR_ID = new Map(ECURIES.map((e) => [e.id, e]));
export const PILOTE_PAR_ID = new Map(PILOTES.map((p) => [p.id, p]));
export function ecurieDuPilote(piloteId: string): Ecurie {
  const e = ECURIES.find((x) => x.pilotes.includes(piloteId));
  if (!e) throw new Error(`pilote sans écurie : ${piloteId}`);
  return e;
}

// ——— Étape A : usine, argent, sponsors ———

// Profil d'un circuit : part de la puissance moteur, de l'appui aéro et de la
// mécanique (châssis, suspension) dans la performance. Somme = 1.
export const PROFILS: Record<string, [number, number, number]> = {
  australie: [0.35, 0.35, 0.3],
  chine: [0.35, 0.4, 0.25],
  japon: [0.25, 0.5, 0.25],
  bahrein: [0.4, 0.3, 0.3],
  arabie: [0.5, 0.25, 0.25],
  miami: [0.4, 0.3, 0.3],
  canada: [0.45, 0.2, 0.35],
  monaco: [0.05, 0.5, 0.45],
  espagne: [0.25, 0.5, 0.25],
  autriche: [0.45, 0.3, 0.25],
  silverstone: [0.3, 0.5, 0.2],
  belgique: [0.45, 0.35, 0.2],
  hongrie: [0.15, 0.5, 0.35],
  paysbas: [0.2, 0.5, 0.3],
  italie: [0.6, 0.15, 0.25],
  madrid: [0.35, 0.35, 0.3],
  bakou: [0.55, 0.2, 0.25],
  singapour: [0.1, 0.5, 0.4],
  austin: [0.35, 0.4, 0.25],
  mexique: [0.35, 0.4, 0.25],
  bresil: [0.35, 0.35, 0.3],
  lasvegas: [0.6, 0.15, 0.25],
  qatar: [0.3, 0.5, 0.2],
  abudhabi: [0.4, 0.35, 0.25],
};

export type Piece = "aeroAv" | "aeroAr" | "plancher" | "chassis" | "suspension" | "refroid";
export const PIECES: { id: Piece; nom: string; famille: "aero" | "meca" | "fiab"; aide: string }[] = [
  { id: "aeroAv", nom: "Aileron avant", famille: "aero", aide: "appui dans les virages lents et moyens" },
  { id: "aeroAr", nom: "Aileron arrière", famille: "aero", aide: "appui et traînée en ligne droite" },
  { id: "plancher", nom: "Fond plat", famille: "aero", aide: "la plus grosse source d'appui de la voiture" },
  { id: "chassis", nom: "Châssis", famille: "meca", aide: "rigidité, poids, comportement général" },
  { id: "suspension", nom: "Suspension", famille: "meca", aide: "motricité, vibreurs, usure des pneus" },
  { id: "refroid", nom: "Refroidissement", famille: "fiab", aide: "fiabilité et tenue dans la chaleur" },
];

export interface Motoriste {
  nom: string;
  puissance: number;
  fiabilite: number;
}
export const MOTORISTES: Record<string, Motoriste> = {
  Mercedes: { nom: "Mercedes", puissance: 94, fiabilite: 90 },
  Ferrari: { nom: "Ferrari", puissance: 92, fiabilite: 86 },
  "Red Bull Ford": { nom: "Red Bull Ford", puissance: 89, fiabilite: 80 },
  Audi: { nom: "Audi", puissance: 86, fiabilite: 78 },
  Honda: { nom: "Honda", puissance: 84, fiabilite: 74 },
};

export type Taille = "grande" | "moyenne" | "petite";
export interface Economie {
  taille: Taille;
  tresorerie: number; // M$ au départ
  masseSalariale: number; // M$ par semaine, staff (dans le plafond)
  installations: { soufflerie: number; simulateur: number; usine: number }; // niveaux 1-5
}
export const ECONOMIE: Record<string, Economie> = {
  mercedes: { taille: "grande", tresorerie: 90, masseSalariale: 2.3, installations: { soufflerie: 5, simulateur: 5, usine: 4 } },
  ferrari: { taille: "grande", tresorerie: 95, masseSalariale: 2.3, installations: { soufflerie: 4, simulateur: 5, usine: 5 } },
  mclaren: { taille: "grande", tresorerie: 80, masseSalariale: 2.3, installations: { soufflerie: 5, simulateur: 4, usine: 4 } },
  redbull: { taille: "grande", tresorerie: 90, masseSalariale: 2.3, installations: { soufflerie: 4, simulateur: 5, usine: 5 } },
  haas: { taille: "petite", tresorerie: 30, masseSalariale: 1.4, installations: { soufflerie: 2, simulateur: 2, usine: 2 } },
  alpine: { taille: "moyenne", tresorerie: 55, masseSalariale: 1.9, installations: { soufflerie: 3, simulateur: 3, usine: 4 } },
  racingbulls: { taille: "moyenne", tresorerie: 45, masseSalariale: 1.7, installations: { soufflerie: 3, simulateur: 4, usine: 3 } },
  williams: { taille: "moyenne", tresorerie: 50, masseSalariale: 1.8, installations: { soufflerie: 3, simulateur: 3, usine: 3 } },
  audi: { taille: "moyenne", tresorerie: 70, masseSalariale: 2, installations: { soufflerie: 3, simulateur: 3, usine: 4 } },
  aston: { taille: "grande", tresorerie: 85, masseSalariale: 2.2, installations: { soufflerie: 5, simulateur: 4, usine: 5 } },
  cadillac: { taille: "petite", tresorerie: 60, masseSalariale: 1.6, installations: { soufflerie: 2, simulateur: 3, usine: 3 } },
};

// Salaires annuels des pilotes (M$, hors plafond). Valeurs de jeu.
export const SALAIRES: Record<string, number> = {
  verstappen: 55, hamilton: 50, leclerc: 34, norris: 30, russell: 25, piastri: 20, alonso: 20, sainz: 12,
  stroll: 10, gasly: 10, albon: 10, ocon: 8, perez: 8, antonelli: 5, hulkenberg: 6, bottas: 6,
  hadjar: 3, bearman: 3, lawson: 3, colapinto: 2, bortoleto: 2, lindblad: 1,
};

export const PLAFOND = 215; // M$ par saison

// Primes de la FOM selon le classement constructeurs (M$ par saison).
export const PRIMES = [140, 128, 118, 108, 100, 92, 85, 78, 72, 66, 60];

// Marques de sponsors (fictives).
export const MARQUES: { nom: string; secteur: string }[] = [
  { nom: "Voltara Énergie", secteur: "énergie" },
  { nom: "NovaBank", secteur: "banque" },
  { nom: "Kestrel Montres", secteur: "horlogerie" },
  { nom: "Arcadia Cloud", secteur: "informatique" },
  { nom: "Solenne Parfums", secteur: "luxe" },
  { nom: "Brava Cola", secteur: "boisson" },
  { nom: "Helix Telecom", secteur: "télécoms" },
  { nom: "Orbis Airlines", secteur: "aérien" },
  { nom: "Quartzline", secteur: "électronique" },
  { nom: "Pneumatix Lubrifiants", secteur: "lubrifiants" },
  { nom: "Lumen Crypto", secteur: "crypto" },
  { nom: "Altavia Assurances", secteur: "assurance" },
  { nom: "Tempo Logistique", secteur: "transport" },
  { nom: "Mistral Eaux", secteur: "boisson" },
  { nom: "Vantage Gaming", secteur: "jeux vidéo" },
  { nom: "Corsa Pneus Route", secteur: "automobile" },
];

// ——— Étape B : pilotes détaillés, agents libres, jeunes, staff ———

export type Attr = "qualif" | "rythme" | "depassement" | "defense" | "pneus" | "pluie" | "departs" | "regularite" | "technique" | "mental";
export const ATTRS: { id: Attr; nom: string; aide: string }[] = [
  { id: "qualif", nom: "Qualification", aide: "vitesse pure sur un tour" },
  { id: "rythme", nom: "Rythme course", aide: "vitesse sur la durée d'un Grand Prix" },
  { id: "depassement", nom: "Dépassement", aide: "réussir à passer la voiture de devant" },
  { id: "defense", nom: "Défense", aide: "garder sa place quand on est attaqué" },
  { id: "pneus", nom: "Gestion des pneus", aide: "fait durer les gommes" },
  { id: "pluie", nom: "Pluie", aide: "à l'aise sur piste mouillée" },
  { id: "departs", nom: "Départs", aide: "gagne des places au premier tour" },
  { id: "regularite", nom: "Régularité", aide: "peu d'erreurs, tours constants" },
  { id: "technique", nom: "Retour technique", aide: "aide les ingénieurs à développer la voiture" },
  { id: "mental", nom: "Mental", aide: "résiste à la pression, garde le moral" },
];

// Pilotes sans volant au départ : réservistes et espoirs de F2.
export const AGENTS_LIBRES: Pilote[] = [
  { id: "zhou", nom: "Guanyu Zhou", code: "ZHO", numero: 24, pays: "🇨🇳", talent: 80, regularite: 83 },
  { id: "doohan", nom: "Jack Doohan", code: "DOO", numero: 7, pays: "🇦🇺", talent: 77, regularite: 73 },
  { id: "drugovich", nom: "Felipe Drugovich", code: "DRU", numero: 34, pays: "🇧🇷", talent: 79, regularite: 80 },
  { id: "vesti", nom: "Frederik Vesti", code: "VES", numero: 36, pays: "🇩🇰", talent: 76, regularite: 78 },
  { id: "aron", nom: "Paul Aron", code: "ARO", numero: 61, pays: "🇪🇪", talent: 78, regularite: 76 },
  { id: "iwasa", nom: "Ayumu Iwasa", code: "IWA", numero: 40, pays: "🇯🇵", talent: 79, regularite: 76 },
  { id: "hirakawa", nom: "Ryo Hirakawa", code: "HIR", numero: 20, pays: "🇯🇵", talent: 77, regularite: 81 },
  { id: "martins", nom: "Victor Martins", code: "MAR", numero: 97, pays: "🇫🇷", talent: 76, regularite: 74 },
];
export const JEUNES: Pilote[] = [
  { id: "fornaroli", nom: "Leonardo Fornaroli", code: "FOR", numero: 38, pays: "🇮🇹", talent: 75, regularite: 78 },
  { id: "browning", nom: "Luke Browning", code: "BRO", numero: 39, pays: "🇬🇧", talent: 74, regularite: 75 },
  { id: "dunne", nom: "Alex Dunne", code: "DUN", numero: 33, pays: "🇮🇪", talent: 74, regularite: 71 },
  { id: "beganovic", nom: "Dino Beganovic", code: "BEG", numero: 35, pays: "🇸🇪", talent: 72, regularite: 73 },
  { id: "mini", nom: "Gabriele Minì", code: "MIN", numero: 46, pays: "🇮🇹", talent: 72, regularite: 74 },
  { id: "tsolov", nom: "Nikola Tsolov", code: "TSO", numero: 47, pays: "🇧🇬", talent: 71, regularite: 70 },
];

// Les espoirs des formules de promotion (F2, F3) : vrais noms, niveau estimé.
export const ESPOIRS: Pilote[] = [
  { id: "verschoor", nom: "Richard Verschoor", code: "VRS", numero: 60, pays: "🇳🇱", talent: 75, regularite: 73 },
  { id: "crawford", nom: "Jak Crawford", code: "CRA", numero: 61, pays: "🇺🇸", talent: 74, regularite: 72 },
  { id: "montoya", nom: "Sebastián Montoya", code: "MON", numero: 62, pays: "🇨🇴", talent: 71, regularite: 69 },
  { id: "stanek", nom: "Roman Staněk", code: "STA", numero: 63, pays: "🇨🇿", talent: 70, regularite: 68 },
  { id: "maini", nom: "Kush Maini", code: "MAI", numero: 64, pays: "🇮🇳", talent: 71, regularite: 69 },
  { id: "durksen", nom: "Joshua Dürksen", code: "DUR", numero: 65, pays: "🇵🇾", talent: 72, regularite: 70 },
  { id: "marti", nom: "Pepe Martí", code: "MRT", numero: 66, pays: "🇪🇸", talent: 72, regularite: 70 },
  { id: "goethe", nom: "Oliver Goethe", code: "GOE", numero: 67, pays: "🇩🇪", talent: 70, regularite: 68 },
  { id: "miyata", nom: "Ritomo Miyata", code: "MIY", numero: 68, pays: "🇯🇵", talent: 71, regularite: 69 },
  { id: "cordeel", nom: "Amaury Cordeel", code: "COR", numero: 69, pays: "🇧🇪", talent: 67, regularite: 65 },
  { id: "villagomez", nom: "Rafael Villagómez", code: "VIL", numero: 70, pays: "🇲🇽", talent: 67, regularite: 65 },
  { id: "bennett", nom: "John Bennett", code: "BEN", numero: 71, pays: "🇬🇧", talent: 68, regularite: 66 },
  { id: "shields", nom: "Cian Shields", code: "SHI", numero: 72, pays: "🇬🇧", talent: 66, regularite: 64 },
  { id: "meguetounif", nom: "Sami Meguetounif", code: "MEG", numero: 73, pays: "🇫🇷", talent: 68, regularite: 66 },
  { id: "camara", nom: "Rafael Câmara", code: "CÂM", numero: 74, pays: "🇧🇷", talent: 72, regularite: 70 },
  { id: "ugochukwu", nom: "Ugo Ugochukwu", code: "UGO", numero: 75, pays: "🇺🇸", talent: 70, regularite: 68 },
  { id: "taponen", nom: "Tuukka Taponen", code: "TAP", numero: 76, pays: "🇫🇮", talent: 70, regularite: 68 },
  { id: "boya", nom: "Mari Boya", code: "BOY", numero: 77, pays: "🇪🇸", talent: 68, regularite: 66 },
  { id: "leon", nom: "Noel León", code: "LEÓ", numero: 78, pays: "🇲🇽", talent: 69, regularite: 67 },
  { id: "wurz", nom: "Charlie Wurz", code: "WUR", numero: 79, pays: "🇦🇹", talent: 67, regularite: 65 },
  { id: "badoer", nom: "Brando Badoer", code: "BAD", numero: 80, pays: "🇮🇹", talent: 66, regularite: 64 },
  { id: "tramnitz", nom: "Tim Tramnitz", code: "TRA", numero: 81, pays: "🇩🇪", talent: 69, regularite: 67 },
  { id: "stenshorne", nom: "Martinius Stenshorne", code: "STE", numero: 82, pays: "🇳🇴", talent: 69, regularite: 67 },
  { id: "vanhoepen", nom: "Laurens van Hoepen", code: "HOE", numero: 83, pays: "🇳🇱", talent: 68, regularite: 66 },
  { id: "bedrin", nom: "Nikita Bedrin", code: "BED", numero: 84, pays: "🇮🇹", talent: 67, regularite: 65 },
  { id: "voisin", nom: "Callum Voisin", code: "VOI", numero: 85, pays: "🇬🇧", talent: 67, regularite: 65 },
  { id: "ramos", nom: "Santiago Ramos", code: "RAM", numero: 86, pays: "🇲🇽", talent: 66, regularite: 64 },
  { id: "nael", nom: "Théophile Naël", code: "NAE", numero: 87, pays: "🇫🇷", talent: 67, regularite: 65 },
  { id: "giusti", nom: "Alessandro Giusti", code: "GIU", numero: 88, pays: "🇫🇷", talent: 68, regularite: 66 },
  { id: "wharton", nom: "James Wharton", code: "WHA", numero: 89, pays: "🇦🇺", talent: 69, regularite: 67 },
  { id: "ho", nom: "Christian Ho", code: "HO", numero: 90, pays: "🇸🇬", talent: 66, regularite: 64 },
  { id: "inthraphuvasak", nom: "Tasanapol Inthraphuvasak", code: "INT", numero: 91, pays: "🇹🇭", talent: 66, regularite: 64 },
  { id: "slater", nom: "Freddie Slater", code: "SLA", numero: 92, pays: "🇬🇧", talent: 71, regularite: 69 },
  { id: "nakamura", nom: "Kean Nakamura-Berta", code: "NAK", numero: 93, pays: "🇯🇵", talent: 66, regularite: 64 },
];

// Année de naissance, fin de contrat et traits marquants (attributs 1-20
// qui s'écartent du profil de base calculé à partir du talent).
export const FICHES: Record<string, { naissance: number; fin: number; potentiel?: number; traits?: Partial<Record<Attr, number>> }> = {
  russell: { naissance: 1998, fin: 2027, traits: { qualif: 19, departs: 16 } },
  antonelli: { naissance: 2006, fin: 2026, potentiel: 19, traits: { mental: 13, regularite: 14 } },
  leclerc: { naissance: 1997, fin: 2029, traits: { qualif: 20, pneus: 15 } },
  hamilton: { naissance: 1985, fin: 2026, traits: { pluie: 20, pneus: 19, mental: 18, qualif: 17 } },
  norris: { naissance: 1999, fin: 2027, traits: { qualif: 19, mental: 15 } },
  piastri: { naissance: 2001, fin: 2028, traits: { mental: 19, defense: 18 } },
  verstappen: { naissance: 1997, fin: 2028, traits: { pluie: 20, depassement: 20, defense: 20, mental: 20, departs: 18 } },
  hadjar: { naissance: 2004, fin: 2026, potentiel: 18 },
  ocon: { naissance: 1996, fin: 2026, traits: { defense: 18 } },
  bearman: { naissance: 2005, fin: 2026, potentiel: 18 },
  gasly: { naissance: 1996, fin: 2028 },
  colapinto: { naissance: 2003, fin: 2026, potentiel: 16, traits: { regularite: 12 } },
  lawson: { naissance: 2002, fin: 2026, traits: { depassement: 17 } },
  lindblad: { naissance: 2007, fin: 2026, potentiel: 19 },
  albon: { naissance: 1996, fin: 2027, traits: { technique: 18 } },
  sainz: { naissance: 1994, fin: 2027, traits: { technique: 19, pneus: 17 } },
  hulkenberg: { naissance: 1987, fin: 2026, traits: { qualif: 17, technique: 17 } },
  bortoleto: { naissance: 2004, fin: 2027, potentiel: 18 },
  alonso: { naissance: 1981, fin: 2026, traits: { departs: 20, defense: 20, technique: 19, mental: 19 } },
  stroll: { naissance: 1998, fin: 2027, traits: { pluie: 17, departs: 17 } },
  perez: { naissance: 1990, fin: 2027, traits: { pneus: 18, qualif: 14 } },
  bottas: { naissance: 1989, fin: 2027, traits: { qualif: 17, technique: 17 } },
  zhou: { naissance: 1999, fin: 2026 },
  doohan: { naissance: 2003, fin: 2026, potentiel: 16 },
  drugovich: { naissance: 2000, fin: 2026 },
  vesti: { naissance: 2002, fin: 2026 },
  aron: { naissance: 2004, fin: 2026, potentiel: 17 },
  iwasa: { naissance: 2001, fin: 2026 },
  hirakawa: { naissance: 1994, fin: 2026 },
  martins: { naissance: 2001, fin: 2026 },
  fornaroli: { naissance: 2004, fin: 2026, potentiel: 18 },
  browning: { naissance: 2002, fin: 2026, potentiel: 17 },
  dunne: { naissance: 2005, fin: 2026, potentiel: 18 },
  beganovic: { naissance: 2004, fin: 2026, potentiel: 17 },
  mini: { naissance: 2005, fin: 2026, potentiel: 17 },
  tsolov: { naissance: 2006, fin: 2026, potentiel: 18 },
  verschoor: { naissance: 2000, fin: 2026 },
  crawford: { naissance: 2005, fin: 2026 },
  montoya: { naissance: 2005, fin: 2026 },
  stanek: { naissance: 2004, fin: 2026 },
  maini: { naissance: 2000, fin: 2026 },
  durksen: { naissance: 2003, fin: 2026 },
  marti: { naissance: 2005, fin: 2026 },
  goethe: { naissance: 2004, fin: 2026 },
  miyata: { naissance: 1999, fin: 2026 },
  cordeel: { naissance: 2002, fin: 2026 },
  villagomez: { naissance: 2001, fin: 2026 },
  bennett: { naissance: 2005, fin: 2026 },
  shields: { naissance: 2005, fin: 2026 },
  meguetounif: { naissance: 2004, fin: 2026 },
  camara: { naissance: 2005, fin: 2026 },
  ugochukwu: { naissance: 2007, fin: 2026 },
  taponen: { naissance: 2006, fin: 2026 },
  boya: { naissance: 2005, fin: 2026 },
  leon: { naissance: 2004, fin: 2026 },
  wurz: { naissance: 2005, fin: 2026 },
  badoer: { naissance: 2007, fin: 2026 },
  tramnitz: { naissance: 2004, fin: 2026 },
  stenshorne: { naissance: 2005, fin: 2026 },
  vanhoepen: { naissance: 2005, fin: 2026 },
  bedrin: { naissance: 2006, fin: 2026 },
  voisin: { naissance: 2006, fin: 2026 },
  ramos: { naissance: 2005, fin: 2026 },
  nael: { naissance: 2005, fin: 2026 },
  giusti: { naissance: 2006, fin: 2026 },
  wharton: { naissance: 2006, fin: 2026 },
  ho: { naissance: 2006, fin: 2026 },
  inthraphuvasak: { naissance: 2005, fin: 2026 },
  slater: { naissance: 2008, fin: 2026 },
  nakamura: { naissance: 2006, fin: 2026 },
};

PILOTES.push(...AGENTS_LIBRES, ...JEUNES, ...ESPOIRS);
for (const p of [...AGENTS_LIBRES, ...JEUNES, ...ESPOIRS]) PILOTE_PAR_ID.set(p.id, p);

// ——— Staff ———

export type Role = "dt" | "aero" | "inge1" | "inge2" | "stratege" | "meca" | "sportif" | "commercial" | "scout";
export const ROLES: { id: Role; nom: string; effet: string; salaire: number }[] = [
  { id: "dt", nom: "Directeur technique", effet: "multiplie les gains de tous les projets de R&D", salaire: 6 },
  { id: "aero", nom: "Chef aérodynamicien", effet: "gains aéro plus gros, moins de corrélations ratées", salaire: 3 },
  { id: "inge1", nom: "Ingénieur de course (voiture 1)", effet: "réglages : fait gagner du temps au tour au pilote 1", salaire: 1.2 },
  { id: "inge2", nom: "Ingénieur de course (voiture 2)", effet: "réglages : fait gagner du temps au tour au pilote 2", salaire: 1.2 },
  { id: "stratege", nom: "Chef stratège", effet: "prévisions météo plus fiables, meilleure stratégie en mode auto", salaire: 1.2 },
  { id: "meca", nom: "Chef mécanicien", effet: "arrêts au stand plus rapides et moins ratés", salaire: 1 },
  { id: "sportif", nom: "Directeur sportif", effet: "négocie les contrats, gère l'académie et le règlement", salaire: 1.5 },
  { id: "commercial", nom: "Directeur commercial", effet: "contrats de sponsors plus gros, partenaires plus patients", salaire: 1.5 },
  { id: "scout", nom: "Chef recruteur", effet: "évalue le vrai potentiel des jeunes, plus vite et plus juste", salaire: 0.8 },
];

export const PRENOMS = ["Marc", "Julien", "Sophie", "Andrea", "James", "Laura", "Pierre", "Hannah", "Luca", "Tom", "Elena", "Simon", "Clara", "Rob", "Giulia", "Ben", "Nadia", "Paolo", "Kate", "Hugo", "Ines", "Matteo", "Oliver", "Sven"];
export const NOMS = ["Moreau", "Fischer", "Bianchi", "Clarke", "Dubois", "Keller", "Rossi", "Hughes", "Lindqvist", "Marchetti", "Walsh", "Girard", "Brandt", "Costa", "Fletcher", "Weber", "Lambert", "Ferrara", "Hale", "Novak", "Ortega", "Petit", "Reyes", "Sato"];

// ——— Étape D : week-ends sprint ———
export const SPRINTS = new Set(["chine", "miami", "canada", "silverstone", "paysbas", "singapour"]);
export const POINTS_SPRINT = [8, 7, 6, 5, 4, 3, 2, 1];
