// Écurie F1 — le marché du staff : chaque écurie a son vrai staff, on peut
// débaucher les meilleurs ingénieurs des rivaux (ils n'arrivent qu'après leur
// préavis, le « gardening leave »), et les rivaux essaient aussi de piquer
// les nôtres.

import { ECONOMIE, ECURIES, ECURIE_PAR_ID, ROLES, type Role } from "./data.ts";
import type { Carriere } from "./state.ts";
import { NOTE_TAILLE, creerStaff, type Staff } from "./equipe.ts";
import { PDG_COMMERCIAL, PREAVIS, STAFF_REEL } from "./monde.ts";
import { ajouterJours, choisir, dateLongue, ecrire, entre, hasard, m$, poster } from "./outils.ts";
import { arriveeAvecDonnees, departAvecDonnees } from "./enquetes.ts";

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
const nomRole = (r: Role): string => ROLES.find((x) => x.id === r)!.nom;
const nomE = (id: string): string => ECURIE_PAR_ID.get(id)!.nom;

export interface Arrivee extends Staff {
  arrivee: string; // date de prise de fonctions
  depuis: string; // écurie quittée
}

// Le staff de toutes les écuries rivales, réel quand on le connaît.
export function staffRivauxInitial(c: Carriere): void {
  c.staffRivaux = {};
  for (const e of ECURIES) {
    if (e.id === c.ecurie) continue;
    const base = NOTE_TAILLE[ECONOMIE[e.id].taille];
    const equipe: Partial<Record<Role, Staff>> = {};
    for (const r of ROLES) equipe[r.id] = creerStaff(c, r.id, base + entre(-2, 2), false, STAFF_REEL[e.id]?.[r.id]);
    c.staffRivaux[e.id] = equipe;
  }
}

// Ajoute les postes manquants (sauvegardes d'avant les nouveaux rôles).
export function completerStaff(c: Carriere): void {
  if (!c.staffRivaux) staffRivauxInitial(c);
  if (!c.staffArrivees) c.staffArrivees = [];
  if (!c.tentatives) c.tentatives = [];
  const base = NOTE_TAILLE[ECONOMIE[c.ecurie].taille];
  for (const r of ROLES) if (!c.staff[r.id]) c.staff[r.id] = creerStaff(c, r.id, base + entre(-2, 2), false, STAFF_REEL[c.ecurie]?.[r.id]);
}

export function noteRival(c: Carriere, ecurie: string, r: Role): number {
  if (ecurie === c.ecurie) return c.staff[r]?.note ?? 10;
  return c.staffRivaux?.[ecurie]?.[r]?.note ?? NOTE_TAILLE[ECONOMIE[ecurie].taille];
}

// Note de celui qui gère les sponsors (le PDG quand il y en a un).
export function noteCommercial(c: Carriere): number {
  return PDG_COMMERCIAL[c.ecurie] ?? c.staff.commercial?.note ?? 10;
}

// Quand on change d'écurie : on laisse notre staff et on récupère le leur.
export function echangerStaff(c: Carriere, ancienne: string, nouvelle: string): void {
  if (!c.staffRivaux) staffRivauxInitial(c);
  const leur = c.staffRivaux[nouvelle] ?? {};
  c.staffRivaux[ancienne] = { ...c.staff };
  delete c.staffRivaux[nouvelle];
  c.staff = {};
  const base = NOTE_TAILLE[ECONOMIE[nouvelle].taille];
  for (const r of ROLES) c.staff[r.id] = leur[r.id] ?? creerStaff(c, r.id, base + entre(-2, 2));
  c.staffArrivees = [];
  c.tentatives = [];
}

// ——— Débaucher chez un rival ———

export function salaireDebauche(s: Staff): number {
  return Math.round(s.salaire * 1.35 * 10) / 10;
}
export function chanceDebauche(c: Carriere, ecurie: string): number {
  const r = c.rangsPrecedents;
  return clamp(0.3 + (r[ecurie] - r[c.ecurie]) * 0.07 + (c.reputation - 50) / 150, 0.05, 0.9);
}

export function debaucher(c: Carriere, ecurie: string, role: Role): string {
  const s = c.staffRivaux[ecurie]?.[role];
  if (!s) return "Personne à ce poste";
  if (c.tentatives.includes(s.id)) return `${s.nom} a déjà dit non cette saison`;
  if (c.staffArrivees.some((x) => x.role === role)) return "Quelqu'un arrive déjà à ce poste";
  if (hasard() >= chanceDebauche(c, ecurie)) {
    c.tentatives.push(s.id);
    poster(c, "Ressources humaines", `${s.nom} reste chez ${nomE(ecurie)}`, `${s.nom} a décliné notre proposition. ${nomE(ecurie)} lui offre un meilleur projet, à ses yeux. On pourra retenter la saison prochaine.`);
    return `${s.nom} a refusé`;
  }
  const mois = PREAVIS[role];
  const a: Arrivee = { ...s, salaire: salaireDebauche(s), fin: c.annee + 3, arrivee: ajouterJours(c.date, mois * 30), depuis: ecurie };
  c.staffArrivees.push(a);
  // l'écurie quittée promeut son adjoint
  c.staffRivaux[ecurie][role] = creerStaff(c, role, s.note - 2 - entre(0, 2));
  poster(
    c,
    "Ressources humaines",
    `${s.nom} a signé !`,
    `${s.nom} quitte ${nomE(ecurie)} pour devenir notre ${nomRole(role).toLowerCase()} (${m$(a.salaire)}/an). Mais ${nomE(ecurie)} le met en préavis (« gardening leave ») : il ne pourra commencer chez nous que le ${dateLongue(a.arrivee)}, dans ${mois} mois.`,
    { important: true },
  );
  poster(c, "Paddock", `${s.nom} quitte ${nomE(ecurie)}`, `Coup dur pour ${nomE(ecurie)} : ${s.nom}, son ${nomRole(role).toLowerCase()}, rejoindra notre écurie après son préavis.`);
  return `${s.nom} a accepté`;
}

// ——— Chaque semaine : arrivées, tentatives des rivaux ———

export function semaineStaff(c: Carriere, f: number, rangs: Record<string, number>): void {
  for (const a of [...c.staffArrivees]) {
    if (a.arrivee > c.date) continue;
    c.staffArrivees = c.staffArrivees.filter((x) => x !== a);
    const ancien = c.staff[a.role];
    if (ancien) ecrire(c, `Indemnité de départ : ${ancien.nom}`, -ancien.salaire * 0.5, "Salaires staff", true);
    const { arrivee: _a, depuis, ...s } = a;
    c.staff[a.role] = s;
    arriveeAvecDonnees(c, s.nom, a.role, depuis);
    poster(c, "Ressources humaines", `${s.nom} prend ses fonctions`, `Fin du préavis : ${s.nom} (ex-${nomE(depuis)}) est désormais notre ${nomRole(a.role).toLowerCase()}.${ancien ? ` ${ancien.nom} quitte l'écurie.` : ""}`, { important: true });
  }
  // une écurie mieux classée tente de débaucher l'un des nôtres
  if (hasard() < 0.02 * f && !c.messages.some((m) => !m.fait && m.actions?.some((x) => x.code.startsWith("retenir:")))) {
    const cibles = ROLES.map((r) => c.staff[r.id]).filter((s): s is Staff => !!s && s.note >= 15);
    const mieux = ECURIES.filter((e) => e.id !== c.ecurie && rangs[e.id] < rangs[c.ecurie]);
    if (cibles.length && mieux.length) {
      const s = choisir(cibles);
      const e = choisir(mieux);
      const hausse = Math.round(s.salaire * 1.4 * 10) / 10;
      poster(
        c,
        "Ressources humaines",
        `${nomE(e.id)} veut ${s.nom}`,
        `${nomE(e.id)} a fait une offre à ${s.nom}, notre ${nomRole(s.role).toLowerCase()}. On peut tenter de le retenir en passant son salaire à ${m$(hausse)}/an. S'il part, son adjoint prendra le relais.`,
        {
          important: true,
          actions: [
            { label: `Le retenir (${m$(hausse)}/an)`, code: `retenir:${s.role}-${e.id}:oui` },
            { label: "Le laisser partir", code: `retenir:${s.role}-${e.id}:non` },
          ],
        },
      );
    }
  }
}

export function repondreRetenir(c: Carriere, cle: string, oui: boolean): string {
  const [role, ecurie] = cle.split("-") as [Role, string];
  const s = c.staff[role];
  if (!s) return "Sans objet";
  if (oui && hasard() < 0.75) {
    s.salaire = Math.round(s.salaire * 1.4 * 10) / 10;
    s.fin = Math.max(s.fin, c.annee + 2);
    return `${s.nom} reste, avec un nouveau contrat`;
  }
  // il part : chez le rival, et notre adjoint prend sa place
  const ancienRival = c.staffRivaux[ecurie]?.[role];
  if (c.staffRivaux[ecurie]) c.staffRivaux[ecurie][role] = { ...s };
  if (ancienRival) c.marcheStaff.push({ ...ancienRival, salaire: Math.round(ancienRival.salaire * 1.1 * 10) / 10 });
  const adjoint = creerStaff(c, role, s.note - 3);
  c.staff[role] = adjoint;
  poster(c, "Paddock", `${s.nom} rejoint ${nomE(ecurie)}`, `${s.nom} quitte notre écurie pour ${nomE(ecurie)}. ${adjoint.nom}, son adjoint, prend le relais (note ${adjoint.note}/20).`);
  departAvecDonnees(c, s.nom, role, ecurie);
  return oui ? `Il est parti quand même chez ${nomE(ecurie)}` : `Parti chez ${nomE(ecurie)}`;
}
