// Écurie F1 — les enquêtes de la FIA.
// • Le contrôle du plafond budgétaire : les comptes d'une saison sont audités
//   pendant l'hiver et le verdict tombe au printemps suivant, comme pour Red Bull
//   en 2022. Infraction mineure (< 5 %) ou majeure (≥ 5 %), sanctions graduées :
//   amende, heures de soufflerie retirées pendant un an, points constructeurs.
//   On peut accepter l'accord proposé par la FIA ou tenter sa chance devant le
//   panel d'arbitrage.
// • L'espionnage : un ingénieur débauché arrive parfois avec des données de son
//   ancienne écurie (McLaren 2007, Racing Point 2020). Les exploiter fait gagner
//   du temps… jusqu'à ce que la FIA s'en mêle. Et l'inverse peut nous arriver.

import { ECURIES, ECURIE_PAR_ID, PIECES, type Role } from "./data.ts";
import { ajouterJours, ecrire, entre, hasard, m$, poster } from "./outils.ts";
import { changerRelation, initPolitique, plafond } from "./politique.ts";
import type { Carriere } from "./state.ts";

export interface Sanction {
  categorie: "mineur" | "majeur";
  depassement: number; // M$
  amende: number; // M$, hors plafond
  atr: number; // part des heures de soufflerie retirée (0,1 = 10 %)
  points: number; // points constructeurs retirés
}

export interface Enquetes {
  audit: { annee: number; depense: number; plafond: number } | null; // comptes en cours d'examen
  verdict: Sanction | null; // accord proposé, en attente de notre réponse
  sanctionsATR: Record<string, { facteur: number; jusqua: string }>;
  penalites: Record<string, number>; // points retirés cette saison, par écurie
  donnees: { ecurie: string; detection: number } | null; // données volées exploitées, et GP de la découverte éventuelle
  historique: { annee: number; texte: string }[];
}

export const GP_VERDICT = 6; // le verdict de l'audit tombe après ce Grand Prix
const ROLES_TECHNIQUES: Role[] = ["dt", "aero"];
const nomE = (id: string): string => ECURIE_PAR_ID.get(id)!.nom;

export function initEnquetes(c: Carriere): void {
  c.enquetes ??= { audit: null, verdict: null, sanctionsATR: {}, penalites: {}, donnees: null, historique: [] };
}
function noter(c: Carriere, texte: string): void {
  const e = c.enquetes!;
  e.historique.unshift({ annee: c.annee, texte });
  if (e.historique.length > 30) e.historique.length = 30;
}

// ——— Effets des sanctions ———

export function facteurSanctionATR(c: Carriere, id: string): number {
  const s = c.enquetes?.sanctionsATR[id];
  return s && s.jusqua > c.date ? 1 - s.facteur : 1;
}
export function penalitePoints(c: Carriere, id: string): number {
  return c.enquetes?.penalites[id] ?? 0;
}
function retirerPoints(c: Carriere, id: string, n: number): void {
  const e = c.enquetes!;
  e.penalites[id] = (e.penalites[id] ?? 0) + n;
}
function sanctionATR(c: Carriere, id: string, facteur: number): void {
  if (facteur <= 0) return;
  c.enquetes!.sanctionsATR[id] = { facteur, jusqua: ajouterJours(c.date, 365) };
}

// ——— Le plafond budgétaire ———

// Fin de saison : les comptes partent à l'audit (le verdict viendra au printemps).
export function ouvrirAudit(c: Carriere, depense: number): void {
  initEnquetes(c);
  const p = plafond(c);
  c.enquetes!.audit = { annee: c.annee, depense, plafond: p };
  if (depense > p)
    poster(
      c,
      "Direction financière",
      `Audit FIA des comptes ${c.annee}`,
      `Nous avons dépensé ${m$(depense)} pour un plafond de ${p} M$, soit ${m$(depense - p)} de trop (${(((depense - p) / p) * 100).toFixed(1).replace(".", ",")} %). La FIA va passer nos comptes au crible cet hiver. Verdict attendu au printemps, vers le ${GP_VERDICT}ᵉ Grand Prix.\nEn dessous de 5 % de dépassement, c'est une infraction mineure. Au-delà, c'est majeur : amende lourde, soufflerie réduite et points retirés.`,
      { important: true },
    );
}

export function sanctionPour(depense: number, plafondSaison: number): Sanction | null {
  const d = depense - plafondSaison;
  if (d <= 0) return null;
  const ratio = d / plafondSaison;
  if (ratio < 0.05) return { categorie: "mineur", depassement: d, amende: Math.max(1, 2 * d), atr: 0.1, points: 0 };
  return { categorie: "majeur", depassement: d, amende: 3 * d, atr: 0.2, points: Math.round(10 + ratio * 300) };
}

function texteSanction(s: Sanction): string {
  return [`amende de ${m$(s.amende)}`, s.atr ? `${Math.round(s.atr * 100)} % d'heures de soufflerie en moins pendant un an` : "", s.points ? `${s.points} points retirés au championnat constructeurs` : ""].filter(Boolean).join(", ");
}

function appliquer(c: Carriere, id: string, s: Sanction): void {
  if (id === c.ecurie) ecrire(c, `Amende FIA (plafond budgétaire ${c.annee - 1})`, -s.amende, "Amende", false);
  sanctionATR(c, id, s.atr);
  if (s.points) retirerPoints(c, id, s.points);
}

function verdictAudit(c: Carriere): void {
  const e = c.enquetes!;
  const a = e.audit;
  e.audit = null;
  if (a) {
    const s = sanctionPour(a.depense, a.plafond);
    if (!s)
      poster(c, "FIA", `Certificat de conformité ${a.annee}`, `La FIA a terminé l'audit des comptes ${a.annee} : ${m$(a.depense)} dépensés pour un plafond de ${a.plafond} M$. Rien à signaler.`);
    else {
      e.verdict = s;
      poster(
        c,
        "FIA",
        `Plafond budgétaire ${a.annee} : infraction ${s.categorie}`,
        `L'audit a établi un dépassement de ${m$(s.depassement)} sur la saison ${a.annee}. La FIA nous propose un accord : ${texteSanction(s)}.\nOn peut l'accepter, ou contester devant le panel d'arbitrage. Le panel peut réduire la peine… ou l'alourdir, et l'affaire ferait les gros titres.`,
        {
          important: true,
          actions: [
            { label: "Accepter l'accord", code: "audit:fia:oui" },
            { label: "Contester devant le panel", code: "audit:fia:non" },
          ],
        },
      );
    }
  }
  // les rivaux aussi passent à l'audit
  for (const eq of ECURIES) {
    if (eq.id === c.ecurie) continue;
    const r = hasard();
    if (r < 0.01) {
      const s = sanctionPour(a?.plafond ? a.plafond * entre(1.05, 1.07) : 230, a?.plafond ?? 215)!;
      appliquer(c, eq.id, s);
      noter(c, `${eq.nom} : dépassement majeur du plafond (${texteSanction(s)})`);
      poster(c, "Paddock", `Séisme : ${eq.nom} lourdement sanctionnée`, `La FIA a établi un dépassement majeur du plafond budgétaire chez ${eq.nom} : ${texteSanction(s)}.`, { important: true });
    } else if (r < 0.05) {
      const s = sanctionPour((a?.plafond ?? 215) * entre(1.005, 1.03), a?.plafond ?? 215)!;
      appliquer(c, eq.id, s);
      noter(c, `${eq.nom} : dépassement mineur du plafond (${texteSanction(s)})`);
      poster(c, "Paddock", `${eq.nom} sanctionnée pour le plafond budgétaire`, `Dépassement mineur chez ${eq.nom} : ${texteSanction(s)}. Leur développement va ralentir.`);
    } else if (r < 0.13) {
      noter(c, `${eq.nom} : infraction de procédure (amende de 0,4 M$)`);
      poster(c, "Paddock", `${eq.nom} : infraction de procédure`, `${eq.nom} a rendu des comptes incomplets. Simple amende de 0,4 M$, pas de dépassement constaté.`);
    }
  }
}

export function repondreAudit(c: Carriere, accepter: boolean): string {
  const e = c.enquetes;
  const s = e?.verdict;
  if (!e || !s) return "Sans objet";
  e.verdict = null;
  if (accepter) {
    appliquer(c, c.ecurie, s);
    c.reputation = Math.max(0, c.reputation - (s.categorie === "majeur" ? 6 : 2));
    if (s.categorie === "majeur") c.confiance = Math.max(0, c.confiance - 8);
    noter(c, `Nous : plafond dépassé de ${m$(s.depassement)}, accord accepté (${texteSanction(s)})`);
    return "Accord accepté";
  }
  if (hasard() < 0.35) {
    const allege: Sanction = { ...s, amende: s.amende * 0.5, atr: s.atr / 2, points: 0 };
    appliquer(c, c.ecurie, allege);
    noter(c, `Nous : plafond dépassé, peine allégée par le panel (${texteSanction(allege)})`);
    poster(c, "FIA", "Le panel d'arbitrage nous donne en partie raison", `Nos avocats ont convaincu le panel qu'une partie des dépenses était hors périmètre. Peine allégée : ${texteSanction(allege)}.`, { important: true });
    return "Contesté : peine allégée";
  }
  const lourde: Sanction = { ...s, amende: s.amende * 1.5, atr: Math.min(0.3, s.atr * 1.5), points: Math.max(10, Math.round(s.points * 1.5)) };
  appliquer(c, c.ecurie, lourde);
  c.reputation = Math.max(0, c.reputation - 8);
  c.confiance = Math.max(0, c.confiance - 10);
  noter(c, `Nous : plafond dépassé, peine alourdie par le panel (${texteSanction(lourde)})`);
  poster(c, "FIA", "Le panel d'arbitrage alourdit la sanction", `Le panel a rejeté nos arguments et sanctionne notre manque de coopération : ${texteSanction(lourde)}. La presse se régale, la direction beaucoup moins.`, { important: true });
  return "Contesté : peine alourdie";
}

// ——— L'espionnage ———

// Un technicien débauché prend ses fonctions : arrive-t-il les poches pleines ?
export function arriveeAvecDonnees(c: Carriere, nom: string, role: Role, depuis: string): void {
  if (!ROLES_TECHNIQUES.includes(role) || hasard() >= 0.3) return;
  initEnquetes(c);
  poster(
    c,
    "Direction technique",
    `${nom} est arrivé avec des données de ${nomE(depuis)}`,
    `En toute discrétion, ${nom} nous a fait savoir qu'il avait gardé des plans et des données de soufflerie de ${nomE(depuis)}. Ce serait un raccourci précieux sur les pièces où ils sont devant nous.\nMais si la FIA l'apprend, on risque une très lourde sanction (McLaren avait perdu tous ses points constructeurs en 2007). On peut aussi prévenir ${nomE(depuis)} et la FIA : ils nous en sauraient gré.`,
    {
      important: true,
      actions: [
        { label: "Exploiter les données", code: `donnees:${depuis}:oui` },
        { label: `Prévenir ${nomE(depuis)}`, code: `donnees:${depuis}:rendre` },
        { label: "Refuser et tout détruire", code: `donnees:${depuis}:non` },
      ],
    },
  );
}

export function repondreDonnees(c: Carriere, ecurie: string, choix: string): string {
  initEnquetes(c);
  initPolitique(c);
  if (choix === "non") return "Données détruites";
  if (choix === "rendre") {
    changerRelation(c.politique!, ecurie, 15);
    c.reputation = Math.min(100, c.reputation + 3);
    noter(c, `Nous avons rendu à ${nomE(ecurie)} des données apportées par une recrue`);
    return `${nomE(ecurie)} prévenue, elle apprécie`;
  }
  const gains: string[] = [];
  for (const x of PIECES) {
    const ecart = c.pieces[ecurie][x.id] - c.pieces[c.ecurie][x.id];
    if (ecart <= 0) continue;
    const g = Math.min(1.5, ecart * 0.4);
    c.pieces[c.ecurie][x.id] += g;
    gains.push(x.nom.toLowerCase());
  }
  // 40 % de risque que l'affaire éclate, quelques courses plus tard
  c.enquetes!.donnees = hasard() < 0.4 ? { ecurie, detection: Math.min(c.gpIndex + 2 + Math.floor(hasard() * 8), 23) } : null;
  return gains.length ? `Données exploitées (${gains.slice(0, 3).join(", ")}${gains.length > 3 ? "…" : ""})` : "Données exploitées, mais rien d'utile : ils n'étaient devant nous nulle part";
}

function scandale(c: Carriere): void {
  const e = c.enquetes!;
  const d = e.donnees!;
  e.donnees = null;
  const pts = c.resultats.reduce((s, r) => s + [...r.lignes, ...(r.sprint ?? [])].filter((l) => l.ecurie === c.ecurie).reduce((t, l) => t + l.points, 0), 0);
  const retire = Math.round(pts / 2) + 20;
  retirerPoints(c, c.ecurie, retire);
  ecrire(c, "Amende FIA (affaire des données)", -15, "Amende", false);
  c.reputation = Math.max(0, c.reputation - 15);
  c.confiance = Math.max(0, c.confiance - 15);
  changerRelation(c.politique!, d.ecurie, -30);
  noter(c, `Affaire des données de ${nomE(d.ecurie)} : ${retire} points retirés et 15 M$ d'amende`);
  poster(c, "FIA", `Affaire d'espionnage : ${retire} points retirés`, `Saisie par ${nomE(d.ecurie)}, la FIA a établi que nous avons utilisé des données techniques qui leur appartenaient. Sanction : ${retire} points retirés au championnat constructeurs et 15 M$ d'amende. Le paddock nous regarde de travers et le propriétaire est furieux.`, { important: true });
}

// Un des nôtres part chez un rival : a-t-il emporté des fichiers ?
export function departAvecDonnees(c: Carriere, nom: string, role: Role, vers: string): void {
  if (!ROLES_TECHNIQUES.includes(role) || hasard() >= 0.25) return;
  initEnquetes(c);
  poster(
    c,
    "Service informatique",
    `${nom} a copié des fichiers avant de partir`,
    `Nos journaux informatiques montrent que ${nom} a téléchargé des milliers de fichiers techniques juste avant de rejoindre ${nomE(vers)}. On peut saisir la FIA (il faudra le prouver), ou régler ça à l'amiable avec ${nomE(vers)}.`,
    {
      important: true,
      actions: [
        { label: "Saisir la FIA", code: `fuite:${vers}:oui` },
        { label: "Régler ça à l'amiable", code: `fuite:${vers}:non` },
      ],
    },
  );
}

export function repondreFuite(c: Carriere, ecurie: string, saisir: boolean): string {
  initEnquetes(c);
  initPolitique(c);
  if (!saisir) {
    changerRelation(c.politique!, ecurie, 5);
    return "Réglé à l'amiable";
  }
  if (hasard() < 0.6) {
    retirerPoints(c, ecurie, 20);
    sanctionATR(c, ecurie, 0.15);
    changerRelation(c.politique!, ecurie, -15);
    noter(c, `${nomE(ecurie)} sanctionnée pour avoir utilisé nos données (20 points, soufflerie −15 %)`);
    poster(c, "FIA", `${nomE(ecurie)} sanctionnée`, `La FIA confirme que ${nomE(ecurie)} a utilisé des données qui nous appartenaient : 20 points retirés au championnat constructeurs et 15 % de soufflerie en moins pendant un an.`, { important: true });
    return "FIA saisie : rival sanctionné";
  }
  changerRelation(c.politique!, ecurie, -10);
  noter(c, `Plainte contre ${nomE(ecurie)} pour vol de données : non prouvée`);
  poster(c, "FIA", "Plainte classée sans suite", `La FIA n'a pas trouvé de preuve que ${nomE(ecurie)} a utilisé nos fichiers. Affaire classée, et l'ambiance avec ${nomE(ecurie)} s'est refroidie.`, { important: true });
  return "FIA saisie : pas de preuve";
}

// ——— Rythme ———

export function enquetesApresCourse(c: Carriere): void {
  initEnquetes(c);
  const e = c.enquetes!;
  if (c.gpIndex === GP_VERDICT && e.audit) verdictAudit(c);
  if (e.donnees && c.gpIndex >= e.donnees.detection) scandale(c);
}

export function enquetesFinDeSaison(c: Carriere): void {
  initEnquetes(c);
  const e = c.enquetes!;
  e.penalites = {};
  if (e.donnees) scandale(c); // l'affaire éclate pendant l'hiver : les points sautent sur la saison suivante
  for (const [id, s] of Object.entries(e.sanctionsATR)) if (s.jusqua <= c.date) delete e.sanctionsATR[id];
}

// Pour l'onglet Politique.
export function resumeSanctions(c: Carriere): string[] {
  const e = c.enquetes;
  if (!e) return [];
  const out: string[] = [];
  for (const [id, s] of Object.entries(e.sanctionsATR)) if (s.jusqua > c.date) out.push(`${nomE(id)} : soufflerie −${Math.round(s.facteur * 100)} % jusqu'au ${s.jusqua.split("-").reverse().join("/")}`);
  for (const [id, n] of Object.entries(e.penalites)) if (n) out.push(`${nomE(id)} : −${n} points constructeurs cette saison`);
  if (e.audit) out.push(`Nos comptes ${e.audit.annee} sont en cours d'audit (verdict après le ${GP_VERDICT}ᵉ Grand Prix)`);
  return out;
}

