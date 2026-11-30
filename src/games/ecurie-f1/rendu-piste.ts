// Écurie F1 — rendu de la course façon retransmission.
// Vraies voitures vues du dessus (une seule image blanche, peinte aux couleurs
// de chaque écurie), piste texturée (bitume, herbe, graviers, vibreurs), trois
// caméras : circuit entier, hélico, TV qui suit une voiture, plus une mini-carte.
// La simulation ne connaît pas la position latérale des voitures : on la met en
// scène (une voiture qui en rattrape une autre se décale pour la doubler).

import { pointA, type Trace } from "./circuits.ts";

export type Camera = "circuit" | "helico" | "tv";
export interface VoitureRendu {
  id: string;
  f: number; // fraction du tour
  couleur: string;
  lisere: string;
  gomme: string; // couleur du composé
  joueur: boolean;
  stand: { perte: number; duree: number; box: number } | null; // tour avec arrêt : temps perdu, durée du tour, garage
  code: string;
}
export interface Vue {
  camera: Camera;
  cible: string; // voiture suivie
  mouille: boolean;
  pluieForte: boolean;
  securite?: string | null; // safety car en piste : devant quelle voiture (le leader)
  garages?: string[]; // couleur de chaque garage, dans l'ordre des écuries
}

// La voiture de sécurité, vue du dessus (GT de série, rampe de gyrophares).
// Gyrophares de l'image (repère 0-1) : gauche et droite, en alternance.
const GYROS: [number, number, number, number][] = [
  [0.339, 0.6, 0.441, 0.649],
  [0.638, 0.6, 0.742, 0.649],
];
function dessinerSecurite(ctx: CanvasRenderingContext2D, long: number, temps: number): void {
  const im = IMG.securite;
  if (pret(im)) {
    const larg = long * (im.naturalWidth / im.naturalHeight);
    ctx.drawImage(im, -larg / 2, -long / 2, larg, long);
    ctx.shadowColor = "transparent";
    const allume = Math.floor(temps / 220) % 2;
    GYROS.forEach(([x0, y0, x1, y1], i) => {
      const x = -larg / 2 + x0 * larg;
      const y = -long / 2 + y0 * long;
      const w = (x1 - x0) * larg;
      const h = (y1 - y0) * long;
      if (i !== allume) {
        ctx.fillStyle = "rgba(45,28,0,.75)"; // éteint
        ctx.fillRect(x, y, w, h);
        return;
      }
      const cx = x + w / 2;
      const cy = y + h / 2;
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, long * 0.35);
      halo.addColorStop(0, "rgba(255,170,0,.55)");
      halo.addColorStop(1, "rgba(255,170,0,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(cx - long * 0.35, cy - long * 0.35, long * 0.7, long * 0.7);
    });
    return;
  }
  const l = long;
  const w = long * 0.42;
  ctx.fillStyle = "#11161c";
  for (const [x, y] of [[-w / 2, -l * 0.3], [w / 2, -l * 0.3], [-w / 2, l * 0.28], [w / 2, l * 0.28]]) ctx.fillRect(x - w * 0.09, y - l * 0.08, w * 0.18, l * 0.16); // roues
  ctx.fillStyle = "#0e5a49"; // carrosserie
  ctx.beginPath();
  ctx.roundRect(-w / 2, -l / 2, w, l, w * 0.32);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.16)"; // reflet du capot
  ctx.beginPath();
  ctx.roundRect(-w * 0.32, -l * 0.46, w * 0.64, l * 0.22, w * 0.2);
  ctx.fill();
  ctx.fillStyle = "#1b2a33"; // pare-brise, toit, lunette
  ctx.beginPath();
  ctx.roundRect(-w * 0.4, -l * 0.18, w * 0.8, l * 0.5, w * 0.16);
  ctx.fill();
  ctx.fillStyle = "#0b4a3c";
  ctx.fillRect(-w * 0.36, -l * 0.04, w * 0.72, l * 0.22);
  const on = Math.floor(temps / 250) % 2 === 0; // rampe de gyrophares
  ctx.fillStyle = "#222";
  ctx.fillRect(-w * 0.38, -l * 0.02, w * 0.76, l * 0.06);
  ctx.fillStyle = on ? "#ffb000" : "#6b4a00";
  ctx.fillRect(-w * 0.36, -l * 0.015, w * 0.22, l * 0.05);
  ctx.fillStyle = on ? "#6b4a00" : "#ffb000";
  ctx.fillRect(w * 0.14, -l * 0.015, w * 0.22, l * 0.05);
  if (on) {
    const h = ctx.createRadialGradient(0, l * 0.01, 0, 0, l * 0.01, l * 0.5);
    h.addColorStop(0, "rgba(255,176,0,.35)");
    h.addColorStop(1, "rgba(255,176,0,0)");
    ctx.fillStyle = h;
    ctx.fillRect(-l / 2, -l / 2, l, l);
  }
}

const BASE = `${import.meta.env.BASE_URL}ecurie-f1/`;
function charger(n: string): HTMLImageElement {
  const i = new Image();
  i.src = BASE + n;
  return i;
}
const IMG = { voiture: charger("voiture.webp"), bitume: charger("bitume.webp"), herbe: charger("herbe.webp"), gravier: charger("gravier.webp"), securite: charger("securite.webp") };
const pret = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;

// ——— Livrées ———

const livrees = new Map<string, HTMLCanvasElement>();
function hex(h: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}
function livree(couleur: string, lisere: string): HTMLCanvasElement | null {
  const cle = couleur + lisere;
  const deja = livrees.get(cle);
  if (deja) return deja;
  if (!pret(IMG.voiture)) return null;
  const w = IMG.voiture.naturalWidth;
  const h = IMG.voiture.naturalHeight;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const x = cv.getContext("2d")!;
  x.drawImage(IMG.voiture, 0, 0);
  const d = x.getImageData(0, 0, w, h);
  const p = d.data;
  const c1 = hex(couleur);
  const c2 = hex(lisere);
  for (let y = 0; y < h; y++) {
    const c = y < 0.15 * h || y > 0.87 * h ? c2 : c1; // ailerons au liseré
    for (let i = y * w * 4, fin = i + w * 4; i < fin; i += 4) {
      if (!p[i + 3]) continue;
      const mx = Math.max(p[i], p[i + 1], p[i + 2]);
      const mn = Math.min(p[i], p[i + 1], p[i + 2]);
      const l = mx / 255;
      if ((mx - mn) / 255 >= 0.15) continue;
      const m = Math.max(0, Math.min(1, (l - 0.55) / 0.25));
      if (!m) continue;
      for (let k = 0; k < 3; k++) p[i + k] = p[i + k] * (1 - m) + Math.min(255, c[k] * (0.35 + 0.75 * l)) * m;
    }
  }
  x.putImageData(d, 0, 0);
  livrees.set(cle, cv);
  return cv;
}

// Flancs des pneus (repère de l'image : 0-1), pour la couleur du composé.
const PNEUS: [number, number, number, number][] = [
  [0.0, 0.14, 0.19, 0.27],
  [0.81, 0.14, 1.0, 0.27],
  [0.0, 0.745, 0.245, 0.87],
  [0.755, 0.745, 1.0, 0.87],
];

// ——— Géométrie de la piste ———

interface Geo {
  tr: Trace; // tracé lissé
  long: number; // longueur du tour (unités du repère 0-100)
  virage: boolean[]; // le point i est-il dans un virage ?
  sens: number[]; // sens du virage (+1 / -1)
  normales: [number, number][];
  stands: { sortie: number; cote: number; rampe: number }; // voie des stands : de f = 0 à sortie, côté de la normale
}
const geos = new WeakMap<Trace, Geo>();

// Le tracé d'origine est une ligne brisée (un point tous les ~2 unités) : de
// près, les virages feraient des angles. On le lisse (Catmull-Rom).
function lisser(src: Trace): Trace {
  const P = src.pts.slice(0, -1);
  const n = P.length;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]];
    for (let k = 0; k < 4; k++) {
      const s = k / 4;
      const s2 = s * s;
      const s3 = s2 * s;
      const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * s + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * s2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * s3);
      pts.push([f(0), f(1)]);
    }
  }
  pts.push(pts[0]);
  const cumul = [0];
  for (let i = 1; i < pts.length; i++) cumul.push(cumul[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = cumul[cumul.length - 1];
  return { pts, cumul: cumul.map((x) => x / tot) };
}

function geo(src: Trace): Geo {
  const deja = geos.get(src);
  if (deja) return deja;
  const tr = lisser(src);
  const n = tr.pts.length;
  let long = 0;
  for (let i = 1; i < n; i++) long += Math.hypot(tr.pts[i][0] - tr.pts[i - 1][0], tr.pts[i][1] - tr.pts[i - 1][1]);
  const normales: [number, number][] = [];
  const virage: boolean[] = [];
  const sens: number[] = [];
  for (let i = 0; i < n; i++) {
    const f = tr.cumul[i];
    const e = 1.2 / long;
    const a = pointA(tr, f - e);
    const b = pointA(tr, f + e);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    normales.push([-Math.sin(ang), Math.cos(ang)]);
    const a2 = pointA(tr, f - 3 * e);
    const b2 = pointA(tr, f + 3 * e);
    let dθ = Math.atan2(b2.y - b.y, b2.x - b.x) - Math.atan2(a.y - a2.y, a.x - a2.x);
    dθ = Math.atan2(Math.sin(dθ), Math.cos(dθ));
    virage.push(Math.abs(dθ) > 0.32);
    sens.push(Math.sign(dθ));
  }
  // un virage isolé d'un point ne compte pas ; on élargit d'un point de chaque côté
  const v2 = virage.map((v, i) => v || virage[(i + 1) % n] || virage[(i - 1 + n) % n]);
  // La voie des stands part de la ligne et rejoint la piste à l'entrée du
  // premier virage, à l'intérieur (les graviers sont à l'extérieur), sauf si
  // une autre portion de la piste passe trop près de ce côté.
  const iV = tr.cumul.findIndex((f, i) => f > 0.02 && v2[i]);
  const fV = iV < 0 ? 0.09 : tr.cumul[iV];
  const sortie = Math.min(0.09, Math.max(0.04, fV + 1 / long));
  const rampe = Math.min(3.5 / long, sortie * 0.14);
  let somme = 0;
  for (let i = Math.max(0, iV); iV >= 0 && i < n && v2[i]; i++) somme += sens[i];
  const interieur = Math.sign(somme) || 1;
  const degagement = (cote: number): number => {
    let m = Infinity;
    for (let i = 0; i < n && tr.cumul[i] <= sortie; i += 2) {
      const d = 1.9 * 2.5 * cote; // écart de la voie en vue circuit (la plus large)
      const x = tr.pts[i][0] + normales[i][0] * d;
      const y = tr.pts[i][1] + normales[i][1] * d;
      for (let j = 0; j < n; j += 2) {
        const df = Math.abs(tr.cumul[j] - tr.cumul[i]);
        if (Math.min(df, 1 - df) < 0.04) continue;
        m = Math.min(m, Math.hypot(tr.pts[j][0] - x, tr.pts[j][1] - y));
      }
    }
    return m;
  };
  const dI = degagement(interieur);
  const stands = { sortie, cote: dI < 2.5 && degagement(-interieur) > dI ? -interieur : interieur, rampe };
  const g = { tr, long, virage: v2, sens, normales, stands };
  geos.set(src, g);
  return g;
}

// ——— Voie des stands ———
const ECART_STANDS = 1.9; // axe de la voie, en largeurs de piste
const NB_GARAGES = 11;
// Écart latéral (0-1) de la voie à la fraction f : rampes d'entrée et de sortie.
function ecartStands(g: Geo, f: number): number {
  const s = g.stands;
  return Math.max(0, Math.min(1, f / s.rampe, (s.sortie - f) / s.rampe));
}
function fGarage(g: Geo, box: number): number {
  const s = g.stands;
  return 1.5 * s.rampe + ((box % NB_GARAGES) + 0.5) * ((s.sortie - 3 * s.rampe) / NB_GARAGES);
}
// Le tour avec arrêt : la voiture passe d'abord par la voie des stands (au
// limiteur, puis immobile devant son garage), le temps perdu est là ; le reste
// du tour est couru à l'allure normale.
function placerStand(g: Geo, a: VoitureRendu): { f: number; pit: number } {
  if (!a.stand || a.stand.duree <= 0) return { f: a.f, pit: 0 };
  const { perte, duree, box } = a.stand;
  const s = g.stands;
  const tPit = Math.min(duree * 0.9, Math.max(0, perte) + s.sortie * (duree - perte));
  const t = a.f * duree;
  if (t >= tPit) return { f: s.sortie + ((t - tPit) / (duree - tPit)) * (1 - s.sortie), pit: 0 };
  const fb = fGarage(g, box);
  const arret = Math.min(3, tPit * 0.25);
  const roule = tPit - arret;
  const tA = (roule * fb) / s.sortie;
  const f = t < tA ? (t / tA) * fb : t < tA + arret ? fb : fb + ((t - tA - arret) / (roule - tA)) * (s.sortie - fb);
  return { f, pit: ecartStands(g, f) || 0.0001 };
}

// Angle lissé (le tracé est une ligne brisée).
function cap(tr: Trace, g: Geo, f: number): number {
  const e = 0.5 / g.long;
  const a = pointA(tr, f - e);
  const b = pointA(tr, f + e);
  return Math.atan2(b.y - a.y, b.x - a.x);
}

// ——— État de la mise en scène ———

export interface Scene {
  decalages: Map<string, number>; // décalage latéral (en largeurs de piste)
  voies: Map<string, number>; // voie occupée (-1, 0, +1)
  cx: number;
  cy: number;
  init: boolean;
  suivi: string; // voiture suivie à l'image précédente
  transition: number; // 0-1 : glissement vers une nouvelle voiture suivie
}
export function nouvelleScene(): Scene {
  return { decalages: new Map(), voies: new Map(), cx: 50, cy: 50, init: false, suivi: "", transition: 1 };
}

const VUES: Record<Camera, { champ: number; piste: number; auto: number; joueur: number }> = {
  circuit: { champ: 0, piste: 2.5, auto: 3.1, joueur: 3.9 },
  helico: { champ: 20, piste: 1.0, auto: 0.62, joueur: 0.62 },
  tv: { champ: 5.2, piste: 1.0, auto: 0.6, joueur: 0.6 },
};

// Les motifs de canvas n'ont pas de mipmaps : une texture très réduite
// scintille. On prend une version déjà réduite à la bonne taille.
const reduites = new Map<string, HTMLCanvasElement>();
function reduite(i: HTMLImageElement, px: number): CanvasImageSource {
  let taille = i.naturalWidth;
  while (taille / 2 >= px && taille > 32) taille /= 2;
  if (taille === i.naturalWidth) return i;
  const cle = i.src + taille;
  let cv = reduites.get(cle);
  if (!cv) {
    cv = document.createElement("canvas");
    cv.width = cv.height = taille;
    const x = cv.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.drawImage(i, 0, 0, taille, taille);
    reduites.set(cle, cv);
  }
  return cv;
}
function motif(ctx: CanvasRenderingContext2D, i: HTMLImageElement, unites: number, z: number): CanvasPattern | string {
  if (!pret(i)) return "#3b3d48";
  const src = reduite(i, unites * z);
  const p = ctx.createPattern(src, "repeat")!;
  p.setTransform(new DOMMatrix().scale(unites / (src as HTMLCanvasElement).width));
  return p;
}

function chemin(ctx: CanvasRenderingContext2D, tr: Trace, g: Geo, decal = 0, de = 0, a = tr.pts.length - 1): void {
  ctx.beginPath();
  for (let i = de; i <= a; i++) {
    const [x, y] = tr.pts[i];
    const [nx, ny] = g.normales[i];
    if (i === de) ctx.moveTo(x + nx * decal, y + ny * decal);
    else ctx.lineTo(x + nx * decal, y + ny * decal);
  }
}

// Segments [début, fin] des virages, pour les vibreurs et les bacs à graviers.
function segmentsVirage(g: Geo): [number, number][] {
  const s: [number, number][] = [];
  let d = -1;
  g.virage.forEach((v, i) => {
    if (v && d < 0) d = Math.max(0, i - 1);
    if (!v && d >= 0) {
      s.push([d, i]);
      d = -1;
    }
  });
  if (d >= 0) s.push([d, g.virage.length - 1]);
  return s;
}

export function dessinerCourse(ctx: CanvasRenderingContext2D, lw: number, lh: number, dpr: number, brut: Trace, voitures: VoitureRendu[], vue: Vue, sc: Scene, dt: number): void {
  const g = geo(brut);
  const tr = g.tr;
  const V = VUES[vue.camera];
  const W = V.piste;
  const autos = voitures.map((a) => ({ ...a, ...placerStand(g, a) }));
  const ecartPit = (a: { pit: number }) => a.pit * ECART_STANDS * g.stands.cote; // en largeurs de piste

  // 1. Mise en scène des dépassements : chaque voiture roule dans une « voie »
  // (-1, 0, +1). Deux voitures qui se chevauchent dans la longueur ne peuvent
  // pas partager la même voie ; on garde sa voie tant qu'on peut (pas de
  // zigzag), sinon on prend la voie libre la plus proche ; une fois seule, on
  // revient au milieu. Calculé à l'échelle
  // réelle (caméra TV), donc indépendant de la caméra choisie.
  const tri = autos.filter((a) => !a.pit).sort((a, b) => b.f - a.f); // de la tête à la queue
  const portee = (VUES.tv.auto * 1.2) / g.long; // chevauchement : moins d'une longueur de voiture
  const placees: { f: number; voie: number }[] = [];
  for (const a of tri) {
    const genes = placees.filter((p) => {
      const d = Math.abs(p.f - a.f);
      return Math.min(d, 1 - d) < portee;
    });
    const actuelle = sc.voies.get(a.id) ?? 0;
    // seule sur sa portion de piste, la voiture revient sur la trajectoire idéale
    const entouree = tri.some((x) => {
      const d = Math.abs(x.f - a.f);
      return x !== a && Math.min(d, 1 - d) < 2 * portee;
    });
    const ordre = [entouree ? actuelle : 0, entouree ? 0 : actuelle, Math.sign(sc.decalages.get(a.id) ?? 0) || 1, -(Math.sign(sc.decalages.get(a.id) ?? 0) || 1)];
    const libre = ordre.find((v) => !genes.some((p) => p.voie === v));
    const voie = libre ?? [-1, 0, 1].sort((x, y) => genes.filter((p) => p.voie === x).length - genes.filter((p) => p.voie === y).length)[0];
    sc.voies.set(a.id, voie);
    placees.push({ f: a.f, voie });
  }
  const largeurVoie = Math.min(0.3, (V.auto * 0.381 * 1.2) / W); // en largeurs de piste
  for (const a of tri) {
    const cible = (sc.voies.get(a.id) ?? 0) * largeurVoie;
    const o = sc.decalages.get(a.id) ?? 0;
    sc.decalages.set(a.id, o + (cible - o) * Math.min(1, dt * 5));
  }

  // 2. Caméra
  let z: number;
  if (vue.camera === "circuit") {
    z = (Math.min(lw, lh) / 100) * 0.92;
    sc.cx = 50;
    sc.cy = 50;
  } else {
    z = Math.min(lw, lh) / V.champ;
    const t = autos.find((a) => a.id === vue.cible) ?? autos[0];
    if (t) {
      const q = pointA(tr, t.f);
      const nn = g.normales[Math.min(tr.pts.length - 1, Math.max(0, tr.cumul.findIndex((c) => c >= t.f)))];
      const p = { x: q.x + nn[0] * ecartPit(t) * W, y: q.y + nn[1] * ecartPit(t) * W };
      // la caméra colle à la voiture ; quand on change de voiture, elle glisse
      if (sc.init && t.id !== sc.suivi) sc.transition = 0;
      sc.suivi = t.id;
      if (!sc.init || sc.transition >= 1) {
        sc.cx = p.x;
        sc.cy = p.y;
      } else {
        sc.transition = Math.min(1, sc.transition + dt * 1.5);
        const k = sc.transition * sc.transition;
        sc.cx += (p.x - sc.cx) * k;
        sc.cy += (p.y - sc.cy) * k;
      }
      sc.init = true;
    }
  }
  const ox = lw / 2 - sc.cx * z;
  const oy = lh / 2 - sc.cy * z;
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
  const x0 = -ox / z;
  const y0 = -oy / z;
  const champ = Math.max(lw, lh) / z;

  // 3. Herbe
  ctx.fillStyle = pret(IMG.herbe) ? motif(ctx, IMG.herbe, Math.max(1.6, champ / 6), z) : "#24492f";
  ctx.fillRect(x0, y0, lw / z, lh / z);
  if (vue.mouille) {
    ctx.fillStyle = "rgba(10,25,30,.28)";
    ctx.fillRect(x0, y0, lw / z, lh / z);
  }

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const virages = segmentsVirage(g);

  // 4. Bacs à graviers à l'extérieur des virages
  if (vue.camera !== "circuit") {
    ctx.strokeStyle = motif(ctx, IMG.gravier, 1.3, z);
    ctx.lineWidth = W * 1.6; // bouts arrondis (le bout côté piste passe sous le bitume)
    for (const [d, a] of virages) {
      const s = Math.sign(g.sens.slice(d, a + 1).reduce((x, y) => x + y, 0)) || 1;
      chemin(ctx, tr, g, -s * W * 1.2, Math.max(0, d - 2), Math.min(tr.pts.length - 1, a + 3));
      ctx.stroke();
    }
    ctx.lineCap = "round";
  }

  // 5. Lignes blanches de bord, puis bitume
  chemin(ctx, tr, g);
  ctx.strokeStyle = "#e9e9ee";
  ctx.lineWidth = W * 1.1;
  ctx.stroke();
  ctx.strokeStyle = motif(ctx, IMG.bitume, vue.camera === "circuit" ? 12 : 2.5, z);
  ctx.lineWidth = W;
  ctx.stroke();
  if (vue.mouille) {
    ctx.strokeStyle = vue.pluieForte ? "rgba(8,16,30,.5)" : "rgba(8,16,30,.35)";
    ctx.stroke();
    ctx.strokeStyle = "rgba(170,200,235,.10)"; // reflets
    ctx.lineWidth = W * 0.35;
    ctx.stroke();
  }

  // 5 bis. Voie des stands, muret et garages
  const S = g.stands;
  const lePit = (ecart: number, de: number, a: number): void => {
    ctx.beginPath();
    let premier = true;
    for (let i = 0; i < tr.pts.length && tr.cumul[i] <= a; i++) {
      const f = tr.cumul[i];
      if (f < de) continue;
      const d = (ecart < 0 ? ECART_STANDS * ecartStands(g, f) : ecart) * S.cote * W;
      const [x, y] = tr.pts[i];
      const [nx, ny] = g.normales[i];
      if (premier) ctx.moveTo(x + nx * d, y + ny * d);
      else ctx.lineTo(x + nx * d, y + ny * d);
      premier = false;
    }
  };
  lePit(-1, 0, S.sortie);
  ctx.strokeStyle = "#e9e9ee";
  ctx.lineWidth = W * 0.62;
  ctx.stroke();
  ctx.strokeStyle = motif(ctx, IMG.bitume, vue.camera === "circuit" ? 12 : 2.5, z);
  ctx.lineWidth = W * 0.52;
  ctx.stroke();
  if (vue.camera !== "circuit") {
    lePit(1.05, S.rampe * 1.6, S.sortie - S.rampe * 1.6); // muret des stands
    ctx.lineCap = "butt";
    ctx.strokeStyle = "#b9bcc4";
    ctx.lineWidth = W * 0.09;
    ctx.stroke();
    ctx.lineCap = "round";
    const prof = W * 0.5;
    const pas = ((S.sortie - 3 * S.rampe) / NB_GARAGES) * g.long;
    for (let i = 0; i < NB_GARAGES; i++) {
      const f = fGarage(g, i);
      const p = pointA(tr, f);
      const ang = cap(tr, g, f);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const d = (ECART_STANDS + 0.26) * S.cote * W + (S.cote * prof) / 2;
      ctx.save();
      ctx.translate(p.x + nx * d, p.y + ny * d);
      ctx.rotate(ang);
      ctx.fillStyle = "#2a2d35";
      ctx.fillRect(-pas * 0.46, -prof / 2, pas * 0.92, prof);
      ctx.fillStyle = vue.garages?.[i] ?? "#555";
      ctx.fillRect(-pas * 0.46, (S.cote > 0 ? -1 : 1) * (prof / 2) - (S.cote > 0 ? 0 : W * 0.08), pas * 0.92, W * 0.08);
      ctx.restore();
    }
  }

  // 6. Vibreurs rouge et blanc à la corde et à l'extérieur des virages
  ctx.lineCap = "butt";
  for (const cote of vue.camera === "circuit" ? [] : [-1, 1]) {
    for (const [d, a] of virages) {
      chemin(ctx, tr, g, cote * W * 0.5, d, a);
      ctx.lineWidth = W * 0.1;
      ctx.setLineDash([]);
      ctx.strokeStyle = "#f4f4f4";
      ctx.stroke();
      ctx.setLineDash([W * 0.22, W * 0.22]);
      ctx.strokeStyle = "#d81f26";
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.lineCap = "round";

  // 7. Ligne de départ en damier
  const d0 = pointA(tr, 0);
  ctx.save();
  ctx.translate(d0.x, d0.y);
  ctx.rotate(cap(tr, g, 0));
  const c4 = W / 6;
  for (let i = -3; i < 3; i++)
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? "#fff" : "#111";
      ctx.fillRect(j * c4 - c4, i * c4, c4, c4);
    }
  ctx.restore();

  // 8. Voitures (la nôtre par-dessus)
  const ordre = [...autos].sort((a, b) => Number(a.joueur) - Number(b.joueur));
  const pos = new Map<string, { x: number; y: number; ang: number }>();
  for (const a of ordre) {
    const p = pointA(tr, a.f);
    const ang = cap(tr, g, a.f);
    const n = [-Math.sin(ang), Math.cos(ang)];
    const dec = a.pit ? ecartPit(a) : (sc.decalages.get(a.id) ?? 0);
    const x = p.x + n[0] * dec * W;
    const y = p.y + n[1] * dec * W;
    pos.set(a.id, { x, y, ang });
    const long = a.joueur ? V.joueur : V.auto;
    const im = livree(a.couleur, a.lisere);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang + Math.PI / 2); // l'image pointe vers le haut
    if (vue.mouille && vue.camera !== "circuit" && !a.pit) {
      // gerbe d'eau derrière la voiture
      ctx.save();
      ctx.scale(1, 2);
      const gr = ctx.createRadialGradient(0, long * 0.5, 0, 0, long * 0.5, long * 0.5);
      gr.addColorStop(0, vue.pluieForte ? "rgba(225,232,240,.45)" : "rgba(225,232,240,.25)");
      gr.addColorStop(1, "rgba(225,232,240,0)");
      ctx.fillStyle = gr;
      ctx.fillRect(-long * 0.5, 0, long, long);
      ctx.restore();
    }
    if (im) {
      const larg = long * (im.width / im.height);
      if (vue.camera !== "circuit") {
        ctx.shadowColor = "rgba(0,0,0,.5)";
        ctx.shadowBlur = 5 * dpr;
        ctx.shadowOffsetX = 2 * dpr;
        ctx.shadowOffsetY = 2 * dpr;
      }
      ctx.drawImage(im, -larg / 2, -long / 2, larg, long);
      ctx.shadowColor = "transparent";
      if (vue.camera === "tv") {
        ctx.fillStyle = a.gomme;
        for (const [px0, py0, px1, py1] of PNEUS) {
          const ext = px0 < 0.5 ? px0 + 0.012 : px1 - 0.052;
          ctx.fillRect(-larg / 2 + ext * larg, -long / 2 + (py0 + 0.015) * long, 0.04 * larg, (py1 - py0 - 0.03) * long);
        }
      }
    } else {
      ctx.fillStyle = a.couleur;
      ctx.beginPath();
      ctx.arc(0, 0, long * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (a.joueur && vue.camera === "circuit") {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, long * 0.62, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8 bis. Safety car devant le leader
  let posSecu: { x: number; y: number; f: number } | null = null;
  const tete = vue.securite ? autos.find((a) => a.id === vue.securite) : undefined;
  if (tete) {
    const f = tete.f + (VUES.tv.auto * 2.6) / g.long;
    const p = pointA(tr, f);
    const ang = cap(tr, g, f);
    posSecu = { x: p.x, y: p.y, f };
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang + Math.PI / 2);
    if (vue.camera !== "circuit") {
      ctx.shadowColor = "rgba(0,0,0,.5)";
      ctx.shadowBlur = 5 * dpr;
      ctx.shadowOffsetX = 2 * dpr;
      ctx.shadowOffsetY = 2 * dpr;
    }
    dessinerSecurite(ctx, V.auto * 0.9, performance.now()); // une GT est un peu plus courte qu'une F1
    ctx.restore();
  }

  // 9. Étiquettes (en pixels écran)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (posSecu) {
    const sx = ox + posSecu.x * z;
    const sy = oy + posSecu.y * z - V.auto * z * 0.8 - 9;
    const txt = "SAFETY CAR";
    const tw = ctx.measureText(txt).width;
    ctx.fillStyle = "#ffd400";
    ctx.fillRect(sx - tw / 2 - 5, sy - 8, tw + 10, 16);
    ctx.fillStyle = "#111";
    ctx.fillText(txt, sx, sy + 1);
  }
  ctx.font = `700 ${vue.camera === "circuit" ? 11 : 12}px "Titillium Web", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const a of ordre) {
    if (vue.camera !== "tv" && !a.joueur && a.id !== vue.cible) continue;
    const p = pos.get(a.id)!;
    const sx = ox + p.x * z;
    const sy = oy + p.y * z - (vue.camera === "circuit" ? V.joueur * z * 0.75 : V.auto * z * 0.8) - 9;
    if (sx < -30 || sy < -30 || sx > lw + 30 || sy > lh + 30) continue;
    const tw = ctx.measureText(a.code).width;
    ctx.fillStyle = a.joueur ? "rgba(0,0,0,.8)" : "rgba(0,0,0,.55)";
    ctx.fillRect(sx - tw / 2 - 5, sy - 8, tw + 10, 16);
    ctx.fillStyle = a.couleur;
    ctx.fillRect(sx - tw / 2 - 5, sy - 8, 3, 16);
    ctx.fillStyle = "#fff";
    ctx.fillText(a.code, sx + 1, sy + 1);
  }

  // 10. Mini-carte
  if (vue.camera !== "circuit") {
    const t = Math.min(lw, lh) * 0.3;
    const mx = lw - t - 10;
    const my = 10;
    ctx.fillStyle = "rgba(10,12,16,.88)";
    ctx.beginPath();
    ctx.roundRect(mx - 6, my - 6, t + 12, t + 12, 10);
    ctx.fill();
    const k = t / 100;
    ctx.beginPath();
    tr.pts.forEach(([x, y], i) => (i ? ctx.lineTo(mx + x * k, my + y * k) : ctx.moveTo(mx + x * k, my + y * k)));
    ctx.strokeStyle = "#cfd2da";
    ctx.lineWidth = 2;
    ctx.stroke();
    if (posSecu) {
      ctx.beginPath();
      ctx.arc(mx + posSecu.x * k, my + posSecu.y * k, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffd400";
      ctx.fill();
    }
    for (const a of ordre) {
      const p = pointA(tr, a.f);
      ctx.beginPath();
      ctx.arc(mx + p.x * k, my + p.y * k, a.joueur ? 4 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = a.couleur;
      ctx.fill();
      if (a.joueur || a.id === vue.cible) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }
}
