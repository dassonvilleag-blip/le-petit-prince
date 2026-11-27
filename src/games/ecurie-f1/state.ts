// Écurie F1 — la carrière : écurie choisie, saison, résultats, classements.

import { CALENDRIER, ECURIES, PILOTES, SAISON, ecurieDuPilote } from "./data.ts";
import type { Ligne } from "./sim.ts";

export const CLE = "ecurie-f1:carriere";

export interface ResultatGP {
  gp: string;
  pole: string;
  record: string | null;
  lignes: { pilote: string; ecurie: string; position: number | null; points: number }[];
}

export interface Saison {
  annee: number;
  champion: string;
  championEcurie: string;
  rangEcurie: number;
  pointsEcurie: number;
}

export interface Carriere {
  v: 1;
  ecurie: string;
  annee: number;
  gpIndex: number; // prochain Grand Prix à courir
  graine: number;
  resultats: ResultatGP[];
  palmares: Saison[];
}

export function nouvelleCarriere(ecurie: string): Carriere {
  return { v: 1, ecurie, annee: SAISON, gpIndex: 0, graine: Math.floor(Math.random() * 1e9), resultats: [], palmares: [] };
}

export function charger(): Carriere | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const c = JSON.parse(brut) as Carriere;
    return c.v === 1 && ECURIES.some((e) => e.id === c.ecurie) ? c : null;
  } catch {
    return null;
  }
}

export function sauver(c: Carriere): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(c));
  } catch {
    // stockage indisponible (navigation privée…) : la partie reste en mémoire
  }
}

export function effacer(): void {
  try {
    localStorage.removeItem(CLE);
  } catch {
    // rien
  }
}

// Graine propre à un Grand Prix, stable si on recharge la page.
export function graineGP(c: Carriere, salt = 0): number {
  return (c.graine + c.annee * 7919 + c.gpIndex * 104729 + salt * 15485863) >>> 0;
}

export function enregistrerCourse(c: Carriere, lignes: Ligne[], pole: string, record: string | null): void {
  c.resultats.push({
    gp: CALENDRIER[c.gpIndex].id,
    pole,
    record,
    lignes: lignes.map((l) => ({ pilote: l.pilote, ecurie: ecurieDuPilote(l.pilote).id, position: l.position, points: l.points })),
  });
  c.gpIndex++;
  sauver(c);
}

export interface RangPilote {
  pilote: string;
  ecurie: string;
  points: number;
  victoires: number;
  podiums: number;
  meilleur: number;
}

export interface RangEcurie {
  ecurie: string;
  points: number;
  victoires: number;
}

export function classementPilotes(c: Carriere): RangPilote[] {
  const m = new Map<string, RangPilote & { places: number[] }>();
  for (const p of PILOTES) m.set(p.id, { pilote: p.id, ecurie: ecurieDuPilote(p.id).id, points: 0, victoires: 0, podiums: 0, meilleur: 99, places: [] });
  for (const r of c.resultats)
    for (const l of r.lignes) {
      const x = m.get(l.pilote);
      if (!x) continue;
      x.points += l.points;
      if (l.position === 1) x.victoires++;
      if (l.position !== null && l.position <= 3) x.podiums++;
      if (l.position !== null) {
        x.meilleur = Math.min(x.meilleur, l.position);
        x.places.push(l.position);
      }
    }
  const compare = (a: number[], b: number[]): number => {
    const sa = [...a].sort((x, y) => x - y);
    const sb = [...b].sort((x, y) => x - y);
    for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
      const d = (sa[i] ?? 99) - (sb[i] ?? 99);
      if (d) return d;
    }
    return 0;
  };
  return [...m.values()].sort((a, b) => b.points - a.points || compare(a.places, b.places));
}

export function classementEcuries(c: Carriere): RangEcurie[] {
  const m = new Map<string, RangEcurie>(ECURIES.map((e) => [e.id, { ecurie: e.id, points: 0, victoires: 0 }]));
  for (const r of c.resultats)
    for (const l of r.lignes) {
      const x = m.get(l.ecurie);
      if (!x) continue;
      x.points += l.points;
      if (l.position === 1) x.victoires++;
    }
  return [...m.values()].sort((a, b) => b.points - a.points || b.victoires - a.victoires);
}

export function saisonFinie(c: Carriere): boolean {
  return c.gpIndex >= CALENDRIER.length;
}

export function saisonSuivante(c: Carriere): void {
  const pilotes = classementPilotes(c);
  const ecuries = classementEcuries(c);
  const rang = ecuries.findIndex((e) => e.ecurie === c.ecurie);
  c.palmares.push({
    annee: c.annee,
    champion: pilotes[0].pilote,
    championEcurie: ecuries[0].ecurie,
    rangEcurie: rang + 1,
    pointsEcurie: ecuries[rang].points,
  });
  c.annee++;
  c.gpIndex = 0;
  c.resultats = [];
  sauver(c);
}
