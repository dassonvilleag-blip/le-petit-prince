// Écurie F1 — le débriefing avec télémétrie.
// Après la course, on récupère les temps au tour, l'usure des pneus et les
// arrêts de nos deux pilotes (et du vainqueur pour référence). Le stratège en
// tire une analyse : rythme pur, écart entre équipiers, dégradation des pneus,
// timing des arrêts par rapport aux neutralisations.

import type { Course, Gomme } from "./sim.ts";

export interface TracePilote {
  id: string;
  temps: number[]; // temps du tour i+1
  usure: number[]; // usure en fin de tour (0-1)
  gommes: Gomme[];
  arrets: number[]; // tours (1..n) comprenant un arrêt
  abandon: string | null;
  nous: boolean;
}
export interface Telemetrie {
  gp: string;
  tours: number;
  traces: TracePilote[];
  sc: number[]; // tours neutralisés
}

export function extraireTelemetrie(course: Course, nous: string[]): Telemetrie {
  const classes = course.voitures.filter((v) => !v.abandon).sort((a, b) => b.tour - a.tour || (a.arrivee ?? 0) - (b.arrivee ?? 0));
  const vainqueur = classes[0]?.pilote;
  const ids = [...nous, ...(vainqueur && !nous.includes(vainqueur) ? [vainqueur] : [])];
  const sc = new Set<number>();
  const traces = ids
    .map((id) => course.voitures.find((v) => v.pilote === id))
    .filter((v): v is NonNullable<typeof v> => !!v)
    .map((v) => {
      const j = v.journal ?? [];
      j.forEach((x, i) => x.sc && sc.add(i + 1));
      return {
        id: v.pilote,
        temps: v.passages.slice(1).map((t, i) => Math.round((t - v.passages[i]) * 1000) / 1000),
        usure: j.map((x) => Math.round(x.u * 100) / 100),
        gommes: j.map((x) => x.g),
        arrets: j.flatMap((x, i) => (x.s ? [i + 1] : [])),
        abandon: v.abandon,
        nous: nous.includes(v.pilote),
      };
    });
  return { gp: course.gp.nom, tours: course.gp.tours, traces, sc: [...sc].sort((a, b) => a - b) };
}

// ——— Analyse ———

const mediane = (xs: number[]): number => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const virg = (x: number, d = 2): string => x.toFixed(d).replace(".", ",");
const NOM_GOMME: Record<Gomme, string> = { S: "tendres", M: "mediums", H: "durs", I: "intermédiaires", W: "pluie" };

// Tours « propres » : ni départ, ni arrêt, ni neutralisation.
function propres(t: Telemetrie, p: TracePilote): number[] {
  return p.temps.flatMap((_x, i) => (i === 0 || p.arrets.includes(i + 1) || t.sc.includes(i + 1) ? [] : [i]));
}
export function rythmePur(t: Telemetrie, p: TracePilote): number {
  return mediane(propres(t, p).map((i) => p.temps[i]));
}

// Relais = suite de tours avec la même gomme, entre deux arrêts.
export function relais(p: TracePilote): { gomme: Gomme; debut: number; fin: number }[] {
  const out: { gomme: Gomme; debut: number; fin: number }[] = [];
  let debut = 0;
  for (let i = 0; i < p.temps.length; i++) {
    if (p.arrets.includes(i + 1) || i === p.temps.length - 1) {
      out.push({ gomme: p.gommes[Math.max(debut, i - 1)] ?? p.gommes[debut], debut, fin: i });
      debut = i + 1;
    }
  }
  return out;
}

// Pente des temps au tour (s/tour) sur un relais, tours propres seulement.
export function degradation(t: Telemetrie, p: TracePilote, r: { debut: number; fin: number }): number | null {
  const ok = new Set(propres(t, p));
  const pts = [];
  for (let i = r.debut; i <= r.fin; i++) if (ok.has(i)) pts.push([i, p.temps[i]]);
  if (pts.length < 6) return null;
  const mx = pts.reduce((s, [x]) => s + x, 0) / pts.length;
  const my = pts.reduce((s, [, y]) => s + y, 0) / pts.length;
  const num = pts.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0);
  const den = pts.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  return den ? num / den : null;
}

export function analyse(t: Telemetrie, nom: (id: string) => string): string[] {
  const out: string[] = [];
  const nous = t.traces.filter((p) => p.nous && p.temps.length > 3);
  const ref = t.traces.find((p) => !p.nous) ?? null;
  const rRef = ref ? rythmePur(t, ref) : NaN;
  for (const p of nous) {
    const r = rythmePur(t, p);
    if (ref && Number.isFinite(r) && Number.isFinite(rRef)) out.push(`${nom(p.id)} : rythme pur ${virg(r - rRef)} s/tour ${r >= rRef ? "plus lent" : "plus rapide"} que ${nom(ref.id)}, le vainqueur.`);
  }
  if (nous.length === 2) {
    const [a, b] = nous;
    const d = rythmePur(t, a) - rythmePur(t, b);
    if (Number.isFinite(d)) out.push(Math.abs(d) < 0.05 ? `Nos deux pilotes avaient le même rythme, à quelques centièmes près.` : `${nom(d < 0 ? a.id : b.id)} a été ${virg(Math.abs(d))} s/tour plus rapide que ${nom(d < 0 ? b.id : a.id)}.`);
  }
  for (const p of nous) {
    const rel = relais(p).filter((r) => r.fin - r.debut >= 8 && r.gomme !== "I" && r.gomme !== "W"); // sous la pluie, la météo brouille la dégradation
    const pire = rel.map((r) => ({ r, d: degradation(t, p, r) })).filter((x) => x.d !== null).sort((x, y) => y.d! - x.d!)[0];
    if (pire && pire.d! > 0.04) out.push(`${nom(p.id)} : ${virg(pire.d!)} s perdus par tour sur son relais en ${NOM_GOMME[pire.r.gomme]} (tours ${pire.r.debut + 1} à ${pire.r.fin + 1}) : la gomme a souffert.`);
    const fin = p.usure[p.usure.length - 1];
    if (!p.abandon && fin > 0.85) out.push(`${nom(p.id)} a fini avec des pneus usés à ${Math.round(fin * 100)} % : un relais de trop, ou un arrêt trop tôt.`);
    for (const a of p.arrets) {
      if (t.sc.includes(a)) out.push(`${nom(p.id)} s'est arrêté au tour ${a} sous neutralisation : arrêt à moindre coût, bien joué.`);
      else if (t.sc.some((s) => s > a && s <= a + 4) && !t.sc.includes(a - 1)) out.push(`${nom(p.id)} s'est arrêté au tour ${a}, juste avant une neutralisation : pas de chance, l'arrêt aurait coûté moitié moins.`);
    }
  }
  if (!out.length) out.push("Course sans enseignement particulier : pas assez de tours propres pour une analyse fiable.");
  return out;
}

// ——— Graphique (SVG) ———

export function svgTelemetrie(t: Telemetrie, couleur: (id: string) => string, code: (id: string) => string): string {
  const L = 640;
  const H = 220;
  const m = { g: 44, d: 10, h: 10, b: 24 };
  const tous = t.traces.flatMap((p) => p.temps.filter((_, i) => i > 0));
  if (tous.length < 3) return "";
  const base = mediane(tous);
  const ymin = Math.min(...tous.filter((x) => x < base + 20)) - 0.3;
  const ymax = base + 3;
  const n = Math.max(...t.traces.map((p) => p.temps.length));
  const x = (i: number) => m.g + (i / Math.max(1, n - 1)) * (L - m.g - m.d);
  const y = (v: number) => m.h + ((Math.min(v, ymax) - ymin) / (ymax - ymin)) * (H - m.h - m.b);
  const bandes = t.sc.map((s) => `<rect x="${x(s - 1.5)}" y="${m.h}" width="${x(1) - x(0)}" height="${H - m.h - m.b}" fill="#f5a623" opacity=".18"/>`).join("");
  const lignes = t.traces
    .map((p, k) => {
      const pts = p.temps.map((v, i) => (i === 0 ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(" ");
      const arrets = p.arrets.map((a) => `<circle cx="${x(a - 1)}" cy="${m.h + 4}" r="3.5" fill="${couleur(p.id)}"/>`).join("");
      return `<polyline points="${pts}" fill="none" stroke="${p.nous ? couleur(p.id) : "#888"}" stroke-width="${p.nous ? 2 : 1.4}" ${k === 1 && p.nous ? 'stroke-dasharray="5 3"' : ""} opacity="${p.nous ? 1 : 0.7}"/>${arrets}`;
    })
    .join("");
  const graduations = [ymin + 0.3, (ymin + ymax) / 2, ymax]
    .map((v) => `<text x="${m.g - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="currentColor" opacity=".7">${virg(v, 1)}</text>`)
    .join("");
  const tours = [1, Math.round(n / 2), n].map((i) => `<text x="${x(i - 1)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".7">T${i}</text>`).join("");
  const legende = t.traces.map((p, k) => `<span><i style="background:${p.nous ? couleur(p.id) : "#888"}${k === 1 && p.nous ? ";opacity:.6" : ""}"></i>${code(p.id)}${p.nous ? "" : " (vainqueur)"}</span>`).join("");
  return `<svg viewBox="0 0 ${L} ${H}" class="telemetrie" role="img" aria-label="Temps au tour">${bandes}${graduations}${tours}${lignes}</svg>
    <p class="legende-telem">${legende}<span><i style="background:#f5a623;opacity:.4"></i>neutralisation</span><span>● arrêt</span><span>plus haut = plus rapide</span></p>`;
}
