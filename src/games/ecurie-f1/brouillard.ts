// Écurie F1 — le brouillard de performance.
// Au début de chaque saison, la vraie hiérarchie des forces est inconnue. Les
// essais d'hiver à Bahreïn (trois jours à Sakhir) donnent une première lecture
// trompeuse : réservoirs plus ou moins remplis, programmes différents, et
// surtout des rivaux qui cachent volontairement leur jeu (sandbagging). Chaque
// Grand Prix dissipe le brouillard ; au bout de quatre courses, la hiérarchie
// réelle est connue.

import { ECURIES, ECURIE_PAR_ID } from "./data.ts";
import { creerRng } from "./sim.ts";
import { perfEquipe } from "./usine.ts";
import { poster } from "./outils.ts";
import type { Carriere } from "./state.ts";

export interface Essais {
  fait: boolean; // les trois jours de Sakhir ont eu lieu
  biais: Record<string, number>; // écart lecture − vraie note, par écurie
  caches: string[]; // rivaux qui cachent leur jeu
  reveles: boolean; // le paddock a démasqué les cachottiers
}

// Combien de brouillard reste-t-il après n courses jouées cette saison.
const PALIERS = [1, 0.6, 0.3, 0.12, 0];
export function facteurBrouillard(courses: number): number {
  return PALIERS[Math.min(courses, PALIERS.length - 1)];
}
export function brouillardActif(c: Carriere): boolean {
  return facteurBrouillard(c.resultats.length) > 0;
}
export function texteClarte(c: Carriere): string {
  if (!c.essais?.fait) return "avant les essais";
  const f = facteurBrouillard(c.resultats.length);
  if (f >= 0.6) return "brouillard épais";
  if (f >= 0.3) return "se dissipe";
  if (f > 0) return "presque clair";
  return "hiérarchie connue";
}

// Graine stable d'une saison à l'autre (rejouable à l'identique au rechargement).
function graineEssais(c: Carriere): number {
  return (c.graine + c.annee * 7919 + 500009) >>> 0;
}

// Tire les biais de perception de la saison : un bruit sur chaque rival, et
// deux ou trois d'entre eux qui cachent leur jeu (lecture nettement plus lente).
export function initEssais(c: Carriere, fait = false, reveles = false): void {
  const rng = creerRng(graineEssais(c));
  const biais: Record<string, number> = {};
  const caches: string[] = [];
  for (const e of ECURIES) {
    if (e.id === c.ecurie) {
      biais[e.id] = 0;
      continue;
    }
    let b = (rng() - 0.5) * 5; // ±2,5 notes de bruit de perception
    if (caches.length < 3 && rng() < 0.28) {
      caches.push(e.id);
      b -= 2 + rng() * 3.5; // le cachottier paraît nettement plus lent
    }
    biais[e.id] = b;
  }
  c.essais = { fait, biais, caches, reveles };
}

// Perf « neutre » telle qu'on la perçoit. On connaît notre propre voiture ; le
// brouillard ne porte que sur les rivaux et se dissipe au fil des courses.
export function perfEstimee(c: Carriere, id: string): number {
  const vraie = perfEquipe(c, id).voiture;
  if (id === c.ecurie || !c.essais) return vraie;
  return vraie + (c.essais.biais[id] ?? 0) * facteurBrouillard(c.resultats.length);
}

export function hierarchieEstimee(c: Carriere): { id: string; v: number }[] {
  return ECURIES.map((e) => ({ id: e.id, v: perfEstimee(c, e.id) })).sort((a, b) => b.v - a.v);
}
export function rangEstime(c: Carriere, id: string): number {
  return hierarchieEstimee(c).findIndex((x) => x.id === id) + 1;
}

// L'événement : trois jours d'essais d'hiver à Sakhir, au tout début de saison.
export function lancerEssais(c: Carriere): void {
  const e = c.essais;
  if (!e || e.fait) return;
  e.fait = true;
  const nom = (id: string) => ECURIE_PAR_ID.get(id)!.nom;
  const h = hierarchieEstimee(c);
  const notre = h.findIndex((x) => x.id === c.ecurie) + 1;
  const top = h.slice(0, 3).map((x, i) => `${i + 1}. ${nom(x.id)}`).join(" · ");
  const prudence = e.caches.length
    ? "Méfie-toi : plusieurs équipes semblent rouler les réservoirs pleins. On ne saura qu'en course qui cachait son jeu."
    : "Tout le monde a l'air d'avoir montré son vrai rythme, mais une lecture d'hiver reste une lecture d'hiver.";
  poster(
    c,
    "Directeur sportif",
    "Essais d'hiver à Bahreïn : premières impressions",
    `Trois jours de roulage à Sakhir, c'est maigre pour juger. Voici ce que nos chronos et nos observateurs en tirent, à prendre avec des pincettes :\n${top}\nNotre voiture pointe autour de la ${notre}ᵉ place du jour.\n${prudence}\nLe vrai classement se dessinera sur les premières courses.`,
    { important: true },
  );
}

// Après trois courses, le paddock a compris qui bridait ses essais d'hiver.
export function revelerCaches(c: Carriere): void {
  const e = c.essais;
  if (!e || e.reveles || !e.fait || c.resultats.length < 3) return;
  e.reveles = true;
  if (!e.caches.length) return;
  const nom = (id: string) => ECURIE_PAR_ID.get(id)!.nom;
  const lignes = e.caches.map((id) => `${nom(id)} : bien plus rapide que l'hiver ne le laissait croire.`).join("\n");
  poster(
    c,
    "Rumeurs du paddock",
    "Les cachottiers de l'hiver démasqués",
    `Les premières courses ont parlé. Certaines équipes avaient volontairement bridé leurs essais d'hiver :\n${lignes}\nLe brouillard de pré-saison est levé.`,
  );
}
