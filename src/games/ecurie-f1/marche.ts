// Écurie F1 — le marché des pilotes, version paddock réel.
// • Les agents : certains sont durs en affaires (ils font monter les enchères),
//   d'autres arrangeants.
// • Les pilotes payants : certains arrivent avec un soutien (sponsor personnel,
//   pays, constructeur) qui verse chaque mois de l'argent à l'écurie.
// • Les clauses de sortie : un pilote vedette qui rejoint une écurie modeste
//   exige de pouvoir partir si elle n'est pas dans le top 4 à la trêve estivale.
// • La rivalité entre équipiers : deux pilotes proches qui se battent en piste
//   font monter la tension, et il faut la gérer avant qu'elle n'explose.

import { identite, mesPilotesIds, noteGlobale } from "./equipe.ts";
import { ecrire, hasard, m$, poster } from "./outils.ts";
import type { Carriere } from "./state.ts";

export type Agent = "coriace" | "standard" | "conciliant";
const AGENTS_CONNUS: Record<string, Agent> = {
  verstappen: "coriace", hamilton: "coriace", alonso: "coriace", sainz: "coriace", leclerc: "coriace", norris: "coriace", russell: "coriace",
  antonelli: "conciliant", bearman: "conciliant", hadjar: "conciliant", lindblad: "conciliant", bortoleto: "conciliant",
};
function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}
export function agentDe(id: string): Agent {
  if (AGENTS_CONNUS[id]) return AGENTS_CONNUS[id];
  const h = hash(id + "agent");
  return h < 0.25 ? "coriace" : h < 0.8 ? "standard" : "conciliant";
}
export const NOMS_AGENT: Record<Agent, string> = { coriace: "Agent coriace", standard: "Agent", conciliant: "Agent arrangeant" };

// Soutiens financiers (M$ par an versés à l'écurie qui l'aligne).
const SOUTIENS_CONNUS: Record<string, { montant: number; source: string }> = {
  stroll: { montant: 12, source: "soutien familial" },
  perez: { montant: 10, source: "sponsors mexicains" },
  zhou: { montant: 8, source: "sponsors chinois" },
  colapinto: { montant: 5, source: "sponsors argentins" },
  hirakawa: { montant: 4, source: "Toyota" },
  iwasa: { montant: 3, source: "Honda" },
  drugovich: { montant: 3, source: "sponsors brésiliens" },
};
export function soutienDe(c: Carriere, id: string): { montant: number; source: string } | null {
  if (SOUTIENS_CONNUS[id]) return SOUTIENS_CONNUS[id];
  if (!c.pilotes[id]?.identite) return null; // seuls les jeunes générés en cours de carrière en tirent un
  const h = hash(id + "soutien");
  return h < 0.2 ? { montant: Math.round(2 + h * 25), source: "sponsor personnel" } : null;
}

export interface Marche {
  clauses: Record<string, { ecurie: string; top: number }>; // clause de sortie, par pilote
  tension: number; // 0-100 entre nos deux pilotes
  duo: string; // la paire concernée (pour remettre à zéro si elle change)
  alerte: boolean; // un message de tension attend une réponse
}
export function initMarche(c: Carriere): Marche {
  c.marche ??= { clauses: {}, tension: 15, duo: "", alerte: false };
  return c.marche;
}

// ——— Négociations ———

// Bonus au score d'une offre (voir scoreOffre dans equipe.ts).
export function bonusNegociation(c: Carriere, id: string, rangNous: number): number {
  let s = { coriace: -8, standard: 0, conciliant: 5 }[agentDe(id)];
  if (soutienDe(c, id)) s += 6; // un pilote payant veut un baquet
  if (clauseExigee(c, id, rangNous)) s += 8; // la clause le rassure
  return s;
}
export function facteurContre(id: string): number {
  return agentDe(id) === "coriace" ? 1.15 : agentDe(id) === "conciliant" ? 0.95 : 1;
}
export function clauseExigee(c: Carriere, id: string, rangNous: number): boolean {
  return noteGlobale(c.pilotes[id]) >= 16.5 && rangNous >= 5;
}

// À la signature : clause de sortie éventuelle. Retourne une phrase pour le message.
export function signature(c: Carriere, id: string, rangNous: number): string {
  const m = initMarche(c);
  const textes: string[] = [];
  if (clauseExigee(c, id, rangNous)) {
    m.clauses[id] = { ecurie: c.ecurie, top: 4 };
    textes.push("Son agent a obtenu une clause de sortie : si nous ne sommes pas dans le top 4 à la trêve estivale, il pourra partir en fin de saison.");
  }
  const s = soutienDe(c, id);
  if (s) textes.push(`Il apporte ${m$(s.montant)} par an (${s.source}).`);
  return textes.length ? " " + textes.join(" ") : "";
}

// Chaque mois : l'argent des pilotes payants.
export function revenusSoutiens(c: Carriere): void {
  for (const id of mesPilotesIds(c)) {
    const s = soutienDe(c, id);
    if (s) ecrire(c, `Soutien de ${identite(id).nom} (${s.source})`, s.montant / 12, "Sponsors", false);
  }
}

// ——— Après chaque course ———

export function marcheApresCourse(c: Carriere, lignes: { pilote: string; position: number | null; abandon: string | null }[], rangs: Record<string, number>): void {
  const m = initMarche(c);
  // clauses de sortie : vérification à la trêve estivale (après le 12ᵉ GP)
  if (c.gpIndex === 12)
    for (const [id, cl] of Object.entries(m.clauses)) {
      const p = c.pilotes[id];
      if (!p || p.contrat.ecurie !== cl.ecurie) {
        delete m.clauses[id];
        continue;
      }
      if (cl.ecurie !== c.ecurie || (rangs[cl.ecurie] ?? 11) <= cl.top) continue;
      delete m.clauses[id];
      if (hasard() < 0.6) {
        p.contrat.fin = c.annee;
        poster(c, `Agent de ${identite(id).nom}`, `${identite(id).nom} active sa clause de sortie`, `Nous ne sommes que P${rangs[cl.ecurie]} à la trêve. ${identite(id).nom} fait jouer sa clause : il quittera l'écurie à la fin de la saison, sauf si on le reconvainc avec une nouvelle offre.`, { important: true });
      } else poster(c, `Agent de ${identite(id).nom}`, `${identite(id).nom} reste malgré tout`, `Sa clause de sortie aurait pu jouer (nous sommes P${rangs[cl.ecurie]}), mais ${identite(id).nom} croit au projet et reste.`);
    }
  // rivalité entre équipiers
  const duo = mesPilotesIds(c);
  if (duo.length < 2) return;
  const cle = [...duo].sort().join("+");
  if (m.duo !== cle) {
    m.duo = cle;
    m.tension = 15;
  }
  const [a, b] = duo.map((id) => lignes.find((l) => l.pilote === id));
  if (!a || !b) return;
  let d = -3;
  if (a.position && b.position && Math.abs(a.position - b.position) <= 2) d += 7; // ils se sont battus
  if (a.abandon === "accident" && b.abandon === "accident") d += 15; // accrochage entre eux, probablement
  const [pa, pb] = duo.map((id) => c.pilotes[id]);
  if (pa.contrat.statut === "egal" && pb.contrat.statut === "egal") d += 2;
  if (Math.abs(noteGlobale(pa) - noteGlobale(pb)) < 1) d += 2;
  const n2 = duo.find((id) => c.pilotes[id].contrat.statut === "n2");
  if (n2) {
    const autre = duo.find((x) => x !== n2)!;
    const ln2 = lignes.find((l) => l.pilote === n2)!;
    const lau = lignes.find((l) => l.pilote === autre)!;
    if (ln2.position && (!lau.position || ln2.position < lau.position)) d += 4; // le n°2 bat le n°1
  }
  m.tension = Math.max(0, Math.min(100, m.tension + d));
  if (m.tension > 70) for (const p of [pa, pb]) p.moral = Math.max(5, p.moral - 1.5);
  if (m.tension >= 60 && !m.alerte) {
    m.alerte = true;
    const [na, nb] = duo.map((id) => identite(id).nom);
    poster(c, "Directeur sportif", `Ça chauffe entre ${na} et ${nb}`, `L'ambiance s'est dégradée entre nos deux pilotes : ils ne se parlent plus au briefing et chacun accuse l'autre en interne. La presse commence à flairer l'affaire.\nOn peut les recadrer tous les deux, soutenir publiquement l'un d'eux (l'autre le vivra mal), ou laisser faire.`, {
      important: true,
      actions: [
        { label: "Les recadrer tous les deux", code: "tension:recadrer:oui" },
        { label: `Soutenir ${na}`, code: `tension:${duo[0]}:soutenir` },
        { label: `Soutenir ${nb}`, code: `tension:${duo[1]}:soutenir` },
        { label: "Laisser faire", code: "tension:rien:non" },
      ],
    });
  }
}

export function repondreTension(c: Carriere, cible: string, choix: string): string {
  const m = initMarche(c);
  m.alerte = false;
  const duo = mesPilotesIds(c);
  if (choix === "oui") {
    m.tension = Math.max(0, m.tension - 35);
    for (const id of duo) c.pilotes[id].moral = Math.max(5, c.pilotes[id].moral - 4);
    return "Recadrés tous les deux";
  }
  if (choix === "soutenir" && duo.includes(cible)) {
    m.tension = Math.max(0, m.tension - 15);
    for (const id of duo) c.pilotes[id].moral = Math.max(5, Math.min(100, c.pilotes[id].moral + (id === cible ? 6 : -10)));
    return `${identite(cible).nom} soutenu`;
  }
  m.tension = Math.max(0, m.tension - 5);
  c.reputation = Math.max(0, c.reputation - 1);
  return "On laisse faire";
}

export function texteTension(c: Carriere): string {
  const t = c.marche?.tension ?? 15;
  return t >= 70 ? "explosive" : t >= 45 ? "tendue" : t >= 25 ? "correcte" : "bonne";
}
