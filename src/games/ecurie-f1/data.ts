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
