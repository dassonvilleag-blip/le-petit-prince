// Écurie F1 — l'argent : rentrées et dépenses mensuelles, plafond budgétaire,
// sponsors (contrats, objectifs, satisfaction, offres).

import { noteCommercial } from "./staff.ts";
import { CALENDRIER, ECONOMIE, MARQUES } from "./data.ts";
import { plafond, primeFOM } from "./politique.ts";
import { COUT_ACADEMIE, salairePilotes, salairesStaff } from "./equipe.ts";
import type { Carriere, ContratSponsor } from "./state.ts";
import { ajouterJours, choisir, ecrire, entre, hasard, m$, poster } from "./outils.ts";

// Points et podiums « normaux » sur une saison selon le rang constructeurs.
const POINTS_ATTENDUS = [620, 500, 400, 320, 170, 120, 85, 60, 40, 25, 10];
const PODIUMS_ATTENDUS = [20, 14, 10, 6, 1, 0, 0, 0, 0, 0, 0];

export const EMPLACEMENTS_SPONSORS = 3;

export function texteObjectif(s: ContratSponsor): string {
  const o = s.objectif;
  return o.type === "rang" ? `finir P${o.rang} ou mieux chez les constructeurs` : o.type === "podiums" ? `${o.n} podiums dans la saison` : `${o.n} points dans la saison`;
}

export function genererSponsor(c: Carriere, rang: number, principal: boolean): ContratSponsor {
  const pris = new Set([...c.sponsors, ...c.offres].map((s) => s.nom));
  const libres = MARQUES.filter((m) => !pris.has(m.nom));
  const marque = choisir(libres.length ? libres : MARQUES);
  // un bon directeur commercial (ou le PDG) obtient de plus gros contrats
  const valeur = (principal ? 60 : 20) * (1.6 - rang * 0.08) * entre(0.8, 1.2) * (1 + (noteCommercial(c) - 12) * 0.02);
  const r = hasard();
  let objectif: ContratSponsor["objectif"];
  if (rang <= 4 && r < 0.35) objectif = { type: "podiums", n: Math.max(1, Math.round(PODIUMS_ATTENDUS[rang - 1] * entre(0.7, 1))) };
  else if (r < 0.65) objectif = { type: "points", n: Math.max(5, Math.round((POINTS_ATTENDUS[rang - 1] * entre(0.75, 1)) / 5) * 5) };
  else objectif = { type: "rang", rang: Math.max(1, Math.min(11, rang + Math.round(entre(-1, 1)))) };
  return {
    id: c.prochainId++,
    nom: marque.nom,
    secteur: marque.secteur,
    principal,
    valeur: Math.round(valeur * 10) / 10,
    objectif,
    bonusPodium: Math.round(valeur * 0.025 * 10) / 10,
    satisfaction: 60,
    fin: c.annee + Math.floor(entre(0, 2.99)),
  };
}

export function sponsorsInitiaux(c: Carriere, rang: number): void {
  // un emplacement reste libre : les premières offres arrivent dans les semaines qui suivent
  c.sponsors = [genererSponsor(c, rang, true), genererSponsor(c, rang, false)];
}

// ——— Flux mensuels ———

export function masseSalarialePilotes(c: Carriere): number {
  return salairePilotes(c);
}

export function finDeMois(c: Carriere, mois: string): void {
  const avant = c.tresorerie;
  for (const s of c.sponsors) ecrire(c, `Sponsor ${s.nom}`, s.valeur / 12, "Sponsors", false);
  ecrire(c, "Primes de la FOM", primeFOM(c, c.rangPrecedent) / 12, "Primes FOM", false);
  ecrire(c, "Salaires des pilotes", -masseSalarialePilotes(c) / 12, "Salaires pilotes", false);
  ecrire(c, "Salaires du staff clé", -salairesStaff(c) / 12, "Salaires staff", true);
  if (c.academie.length) ecrire(c, "Académie de jeunes pilotes", (-c.academie.length * COUT_ACADEMIE) / 12, "Académie", false);
  const solde = c.tresorerie - avant;
  poster(
    c,
    "Direction financière",
    `Bilan financier : ${mois}`,
    `Rentrées du mois (sponsors, primes) et salaires des pilotes : ${m$(solde, true)}.\nTrésorerie : ${m$(c.tresorerie)}.\nPlafond budgétaire consommé : ${m$(c.depensesPlafond)} sur ${plafond(c)} M$.`,
  );
}

export function semaineArgent(c: Carriere, f: number, rang: number): void {
  ecrire(c, "Salaires du personnel", -(ECONOMIE[c.ecurie].masseSalariale - 0.25) * f, "Salaires staff", true);

  if (!c.alertePlafond && c.depensesPlafond > plafond(c) * 0.9) {
    c.alertePlafond = true;
    poster(c, "Direction financière", "Attention au plafond budgétaire", `Nous avons déjà dépensé ${m$(c.depensesPlafond)} sur les ${plafond(c)} M$ autorisés cette saison. Au-delà, la FIA nous infligera une amende. Prudence sur les nouveaux projets.`, { important: true });
  }
  if (c.tresorerie < 0 && !c.alerteTresorerie) {
    c.alerteTresorerie = true;
    poster(c, "Direction financière", "Trésorerie dans le rouge", "Nous sommes à découvert. Plus aucun projet ne pourra être lancé tant que les comptes ne seront pas revenus dans le vert.", { important: true });
  }
  if (c.tresorerie > 5) c.alerteTresorerie = false;

  // offres de sponsors quand un emplacement est libre
  c.offres = c.offres.filter((o) => {
    const vivante = (o.expire ?? "9999") > c.date;
    if (!vivante) clore(c, `sponsor:${o.id}`, "Offre expirée");
    return vivante;
  });
  const libres = EMPLACEMENTS_SPONSORS - c.sponsors.length - c.offres.length;
  if (libres > 0 && hasard() < 0.15 * f) {
    const principal = !c.sponsors.some((s) => s.principal);
    const o = genererSponsor(c, rang, principal);
    o.expire = ajouterJours(c.date, 21);
    c.offres.push(o);
    poster(
      c,
      "Service partenariats",
      `Offre de sponsoring : ${o.nom}`,
      `${o.nom} (${o.secteur}) propose de devenir ${o.principal ? "sponsor principal" : "partenaire"} de l'écurie.\n• ${m$(o.valeur)} par an jusqu'à fin ${o.fin}\n• Objectif : ${texteObjectif(o)}\n• Bonus de ${m$(o.bonusPodium)} par podium\nL'offre est valable 3 semaines.`,
      { important: true, actions: [{ label: "Signer", code: `sponsor:${o.id}:oui` }, { label: "Refuser", code: `sponsor:${o.id}:non` }] },
    );
  }
}

function clore(c: Carriere, prefixe: string, texte: string): void {
  for (const m of c.messages) if (m.actions?.some((a) => a.code.startsWith(prefixe + ":")) && !m.fait) m.fait = texte;
}

export function repondreSponsor(c: Carriere, id: number, oui: boolean): void {
  const o = c.offres.find((x) => x.id === id);
  if (!o) return;
  c.offres = c.offres.filter((x) => x !== o);
  if (oui && c.sponsors.length < EMPLACEMENTS_SPONSORS) {
    delete o.expire;
    c.sponsors.push(o);
    clore(c, `sponsor:${id}`, "Contrat signé ✔");
  } else clore(c, `sponsor:${id}`, oui ? "Plus de place sur la voiture" : "Offre refusée");
}

export function rompreSponsor(c: Carriere, id: number): void {
  c.sponsors = c.sponsors.filter((s) => s.id !== id);
}

// ——— Après une course ———

export function argentApresCourse(c: Carriere, podiums: number, accidents: number, rang: number, points: number): void {
  ecrire(c, "Logistique du Grand Prix", -1.1, "Logistique", true);
  for (let i = 0; i < accidents; i++) ecrire(c, "Réparations après accident", -entre(1.5, 4), "Réparations", true);
  if (podiums) for (const s of c.sponsors) ecrire(c, `Bonus podium ${s.nom}`, s.bonusPodium * podiums, "Sponsors", false);

  const avancement = c.gpIndex / CALENDRIER.length;
  for (const s of [...c.sponsors]) {
    const o = s.objectif;
    let d: number;
    if (o.type === "rang") d = Math.max(-5, Math.min(4, (o.rang - rang) * 2 + 1));
    else {
      const fait = o.type === "points" ? points : c.podiumsSaison;
      const attendu = Math.max(0.5, o.n * avancement);
      d = Math.max(-5, Math.min(4, (fait / attendu - 1) * 8));
    }
    s.satisfaction = Math.max(0, Math.min(100, s.satisfaction + d));
    if (s.satisfaction <= 0) {
      rompreSponsor(c, s.id);
      poster(c, "Service partenariats", `${s.nom} rompt son contrat`, `Déçu par nos résultats (objectif : ${texteObjectif(s)}), ${s.nom} met fin au partenariat. Un emplacement se libère sur la voiture.`, { important: true });
    } else if (s.satisfaction < 25 && !s.alerte) {
      s.alerte = true;
      poster(c, "Service partenariats", `${s.nom} s'impatiente`, `${s.nom} n'est pas satisfait de nos résultats. Objectif du contrat : ${texteObjectif(s)}. S'ils continuent à baisser, ils partiront.`, { important: true });
    } else if (s.satisfaction > 40) s.alerte = false;
  }
}

// ——— Fin de saison ———

export function argentFinDeSaison(c: Carriere, rangFinal: number, points: number): void {
  // contrôle du plafond
  if (c.depensesPlafond > plafond(c)) {
    const depassement = c.depensesPlafond - plafond(c);
    const amende = depassement * 2;
    ecrire(c, "Amende FIA (plafond budgétaire)", -amende, "Amende", false);
    poster(c, "FIA", "Dépassement du plafond budgétaire", `L'écurie a dépensé ${m$(c.depensesPlafond)} pour un plafond de ${plafond(c)} M$. Amende : ${m$(amende)}.`, { important: true });
  }
  // sponsors en fin de contrat
  for (const s of [...c.sponsors]) {
    if (s.fin > c.annee) continue;
    const o = s.objectif;
    const atteint = o.type === "rang" ? rangFinal <= o.rang : o.type === "points" ? points >= o.n : c.podiumsSaison >= o.n;
    if (atteint || s.satisfaction >= 55) {
      s.valeur = Math.round(s.valeur * (atteint ? 1.12 : 1.02) * 10) / 10;
      s.fin = c.annee + 1 + Math.floor(entre(0, 1.99));
      s.satisfaction = 60;
      poster(c, "Service partenariats", `${s.nom} prolonge`, `${s.nom} renouvelle son partenariat jusqu'à fin ${s.fin}, pour ${m$(s.valeur)} par an.`);
    } else {
      rompreSponsor(c, s.id);
      poster(c, "Service partenariats", `${s.nom} ne prolonge pas`, `Le contrat de ${s.nom} arrive à son terme et ils ne souhaitent pas continuer.`, { important: true });
    }
  }
  c.depensesPlafond = 0;
  c.alertePlafond = false;
}
