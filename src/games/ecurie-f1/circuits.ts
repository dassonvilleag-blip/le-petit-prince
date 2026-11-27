// Écurie F1 — tracés simplifiés des circuits : quelques points de contrôle
// (repère 0-100, y vers le bas) lissés en courbe fermée. Le premier point est
// la ligne de départ. Reconnaissables, pas au mètre près.

const POINTS: Record<string, string> = {
  australie: "30,78 55,82 78,80 90,68 88,52 76,44 72,30 58,18 40,16 28,24 20,38 12,52 16,68",
  chine: "20,72 55,76 72,72 74,62 62,58 52,62 46,54 58,44 76,48 88,40 86,26 70,22 30,22 16,30 26,42 34,50 22,58",
  japon: "12,58 30,60 44,52 52,40 48,28 58,18 72,24 68,40 56,52 50,64 58,80 78,84 90,72 84,58 64,48 48,40 30,32 16,40",
  bahrein: "70,80 30,80 18,72 22,62 40,58 44,46 30,38 34,26 50,22 62,30 58,44 72,50 86,42 90,58 84,72",
  arabie: "40,90 44,70 40,55 46,40 42,25 50,12 60,10 62,22 56,38 60,55 56,72 62,88 52,94",
  miami: "20,62 48,64 70,62 86,58 90,48 80,42 60,44 50,38 58,30 76,28 82,20 60,16 34,20 22,30 30,40 18,48",
  canada: "15,60 40,58 62,54 82,48 92,42 86,36 66,38 44,42 24,46 12,50",
  monaco: "30,70 52,72 60,62 72,58 82,48 78,38 64,40 56,32 46,30 40,40 30,46 24,38 14,42 16,56",
  espagne: "15,70 60,72 78,66 84,54 74,46 60,48 52,40 62,30 80,26 82,16 60,12 36,18 24,30 30,44 20,56",
  autriche: "20,70 60,74 86,60 78,48 60,40 72,20 58,16 40,30 30,44 18,56",
  silverstone: "40,80 62,82 70,72 82,70 88,58 78,46 84,34 72,24 56,30 44,20 30,16 20,26 28,40 18,52 24,66",
  belgique: "14,40 22,30 30,40 46,26 66,14 86,18 90,30 78,40 70,56 76,70 64,82 48,78 40,64 26,58 20,50",
  hongrie: "70,80 30,80 18,70 26,58 40,58 48,48 36,40 28,30 40,20 60,22 66,34 78,40 86,54 84,70",
  paysbas: "30,78 60,80 78,72 88,56 80,44 70,50 60,40 70,26 56,16 40,22 28,16 16,26 20,42 32,50 20,62",
  italie: "20,76 70,78 88,70 90,56 82,40 70,26 72,14 60,10 48,20 36,34 22,40 14,54 12,68",
  madrid: "18,64 46,66 64,58 80,62 90,50 82,38 66,40 58,28 70,18 52,12 34,20 38,34 26,42 14,50",
  bakou: "20,80 70,80 82,72 80,56 70,48 74,36 60,30 56,18 44,16 40,28 30,30 28,44 16,52 12,68",
  singapour: "20,72 50,74 66,70 70,58 84,56 88,42 74,36 72,24 56,22 50,32 38,30 32,20 18,24 20,40 12,54",
  austin: "20,74 40,76 62,70 78,72 90,60 84,48 70,46 62,36 72,26 60,16 42,20 46,32 32,38 22,30 12,44 16,60",
  mexique: "20,76 70,78 84,68 82,52 70,46 74,34 66,22 50,24 44,34 30,28 18,36 22,50 14,62",
  bresil: "60,82 34,78 22,66 30,54 46,56 52,44 40,34 28,36 22,24 36,14 62,16 78,26 86,44 82,64 74,76",
  lasvegas: "16,70 46,72 54,64 70,66 88,62 90,48 80,38 62,36 56,24 40,20 22,26 20,40 30,50 14,58",
  qatar: "30,80 62,82 80,72 88,56 78,44 84,30 70,18 50,16 36,24 42,36 28,44 16,56 18,70",
  abudhabi: "36,80 66,82 82,74 84,62 72,56 76,44 88,38 82,24 64,18 46,24 40,36 26,38 16,50 22,66",
};

export interface Trace {
  pts: [number, number][]; // points échantillonnés, repère 0-100
  cumul: number[]; // longueur cumulée normalisée 0-1, même taille que pts
}

const cache = new Map<string, Trace>();

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function trace(id: string): Trace {
  const deja = cache.get(id);
  if (deja) return deja;
  const ctrl = (POINTS[id] ?? POINTS.australie).split(" ").map((s) => s.split(",").map(Number) as [number, number]);
  const n = ctrl.length;
  const pts: [number, number][] = [];
  const PAS = 24;
  for (let i = 0; i < n; i++) {
    const a = ctrl[(i - 1 + n) % n];
    const b = ctrl[i];
    const c = ctrl[(i + 1) % n];
    const d = ctrl[(i + 2) % n];
    for (let k = 0; k < PAS; k++) {
      const t = k / PAS;
      pts.push([catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t)]);
    }
  }
  pts.push(pts[0]);
  const cumul = [0];
  for (let i = 1; i < pts.length; i++) cumul.push(cumul[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cumul[cumul.length - 1];
  const t: Trace = { pts, cumul: cumul.map((x) => x / total) };
  cache.set(id, t);
  return t;
}

// Position (repère 0-100) à la fraction f du tour, et direction.
export function pointA(tr: Trace, f: number): { x: number; y: number; angle: number } {
  f = ((f % 1) + 1) % 1;
  let lo = 0;
  let hi = tr.cumul.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tr.cumul[mid] <= f) lo = mid;
    else hi = mid;
  }
  const span = tr.cumul[hi] - tr.cumul[lo] || 1;
  const k = (f - tr.cumul[lo]) / span;
  const [x0, y0] = tr.pts[lo];
  const [x1, y1] = tr.pts[hi];
  return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, angle: Math.atan2(y1 - y0, x1 - x0) };
}
