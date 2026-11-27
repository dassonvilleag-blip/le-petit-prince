// Écurie F1 — écrans et interactions. Chaque écran reconstruit #app ; pendant
// la course, la piste est redessinée à chaque image et le reste (classement,
// panneaux des pilotes, fil des événements) cinq fois par seconde.

import { CALENDRIER, ECURIES, ECURIE_PAR_ID, PIECES, PILOTE_PAR_ID, PLAFOND, PRIMES, PROFILS, SALAIRES, ecurieDuPilote, type GrandPrix, type Piece } from "./data.ts";
import {
  GOMMES,
  SECS,
  avancer,
  classementLive,
  creerCourse,
  creerRng,
  ecartAuLeader,
  formatTour,
  prevision,
  progression,
  qualifier,
  resultat,
  simulerJusquAuBout,
  tirerMeteo,
  type Chrono,
  type Gomme,
  type Ligne,
  type Mode,
  type Perf,
} from "./sim.ts";
import { pointA, trace } from "./circuits.ts";
import {
  agir,
  auWeekEnd,
  charger,
  classementEcuries,
  classementPilotes,
  continuer,
  dateGP,
  effacer,
  enregistrerCourse,
  graineGP,
  nouvelleCarriere,
  rangsActuels,
  saisonFinie,
  saisonSuivante,
  sauver,
  type Carriere,
} from "./state.ts";
import {
  AMBITIONS,
  EFFORTS,
  INSTALLATIONS,
  annulerProjet,
  coutInstallation,
  dureeInstallation,
  emplacements,
  heuresMax,
  heuresParSemaine,
  lancerChantier,
  lancerProjet,
  notesVoiture,
  perfEquipe,
  perfPour,
  peutLancer,
  rangPiece,
  semainesRestantes,
  vitesseProjets,
  type Ambition,
  type Installation,
} from "./usine.ts";
import { EMPLACEMENTS_SPONSORS, texteObjectif } from "./argent.ts";
import { dateCourte, dateLongue, joursEntre, m$ } from "./outils.ts";

const app = document.getElementById("app")!;
let carriere: Carriere | null = charger();
let animation = 0;

interface WeekEnd {
  gp: GrandPrix;
  meteo: number[];
  prevision: string;
  qualif: Chrono[];
  gommes: Record<string, Gomme>;
  perf: Perf;
}
let we: WeekEnd | null = null;

// ——— Petits utilitaires ———

const pil = (id: string) => PILOTE_PAR_ID.get(id)!;
const eq = (id: string) => ECURIE_PAR_ID.get(id)!;
const mesPilotes = (c: Carriere): string[] => [...eq(c.ecurie).pilotes];

function etoiles(note: number): string {
  const n = Math.max(1, Math.min(5, Math.round((note - 68) / 5.5)));
  return "★".repeat(n) + "☆".repeat(5 - n);
}

function dateFr(iso: string): string {
  return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

function niveau(x: number, bas: number, haut: number, mots: [string, string, string]): string {
  return x < bas ? mots[0] : x < haut ? mots[1] : mots[2];
}

function stopAnimation(): void {
  cancelAnimationFrame(animation);
  animation = 0;
}

function pastille(g: Gomme): string {
  return `<span class="pneu" style="--g:${GOMMES[g].couleur}" title="${GOMMES[g].nom}">${GOMMES[g].court}</span>`;
}

// ——— Accueil ———

function ecranAccueil(): void {
  stopAnimation();
  const c = carriere;
  app.innerHTML = `
    <section class="accueil">
      <div class="logo"><span>ÉCURIE</span><b>F1</b></div>
      <p class="accroche">Prends les commandes d'une écurie de Formule 1 : qualifs, stratégie, arrêts au stand, et tout le championnat.</p>
      ${
        c
          ? `<button class="btn-go" data-act="continuer">Continuer · ${eq(c.ecurie).nom}, saison ${c.annee}</button>
             <button class="btn-sec" data-act="nouvelle">Nouvelle carrière</button>`
          : `<button class="btn-go" data-act="nouvelle">Nouvelle carrière</button>`
      }
    </section>`;
  app.querySelector('[data-act="continuer"]')?.addEventListener("click", () => ecranQG());
  app.querySelector('[data-act="nouvelle"]')?.addEventListener("click", () => {
    if (c && !confirm("Recommencer une carrière ? La partie en cours sera effacée.")) return;
    ecranChoixEcurie();
  });
}

function ecranChoixEcurie(): void {
  app.innerHTML = `
    <section class="choix">
      <h1>Choisis ton écurie</h1>
      <p class="sous">Plus la voiture est rapide, plus on attend des résultats.</p>
      <div class="grille-ecuries">
        ${ECURIES.map(
          (e) => `
          <button class="carte-ecurie" data-e="${e.id}" style="--eq:${e.couleur};--eq2:${e.lisere}">
            <span class="ce-bande"></span>
            <span class="ce-nom">${e.nom}</span>
            <span class="ce-moteur">moteur ${e.moteur}</span>
            <span class="ce-pilotes">${e.pilotes.map((p) => `${pil(p).pays} ${pil(p).nom}`).join("<br>")}</span>
            <span class="ce-note" title="Performance de la voiture">${etoiles(e.voiture)}</span>
          </button>`,
        ).join("")}
      </div>
      <button class="btn-sec" data-act="retour">← Retour</button>
    </section>`;
  app.querySelector('[data-act="retour"]')!.addEventListener("click", ecranAccueil);
  app.querySelectorAll<HTMLButtonElement>(".carte-ecurie").forEach((b) =>
    b.addEventListener("click", () => {
      effacer();
      carriere = nouvelleCarriere(b.dataset.e!);
      sauver(carriere);
      we = null;
      ecranQG();
    }),
  );
}

// ——— Le bureau (façon FM) ———

type Section = "accueil" | "messages" | "usine" | "finances" | "classements";
let section: Section = "accueil";
let onglet: "pilotes" | "ecuries" | "calendrier" = "pilotes";
let messageOuvert: number | null = null;
let pieceOuverte: Piece | null = null;
let toast = "";

function preparerWeekEnd(c: Carriere): WeekEnd {
  const gp = CALENDRIER[c.gpIndex];
  if (we && we.gp === gp) {
    if (!we.qualif.length) we.perf = perfPour(c, gp); // les évolutions arrivées depuis comptent
    return we;
  }
  const meteo = tirerMeteo(gp, creerRng(graineGP(c, 1)));
  we = { gp, meteo, prevision: prevision(meteo, gp.tours), qualif: [], gommes: {}, perf: perfPour(c, gp) };
  return we;
}

function barre(val: number, min: number, max: number, couleur = "var(--eq)"): string {
  const pc = Math.max(2, Math.min(100, ((val - min) / (max - min)) * 100));
  return `<span class="barre"><i style="width:${pc}%;background:${couleur}"></i></span>`;
}

function rangTexte(r: number): string {
  return r === 1 ? "1ᵉʳ" : `${r}ᵉ`;
}

function ecranQG(s: Section = section): void {
  stopAnimation();
  section = s;
  const c = carriere!;
  const e = eq(c.ecurie);
  const nonLus = c.messages.filter((m) => !m.lu).length;
  const libelle = saisonFinie(c) ? "Bilan de saison ▶" : auWeekEnd(c) ? "Week-end de course ▶" : "Continuer ▶";
  const contenu =
    s === "accueil" ? vueAccueil(c) : s === "messages" ? vueMessages(c) : s === "usine" ? vueUsine(c) : s === "finances" ? vueFinances(c) : vueClassements(c);
  const menu: [Section, string, string][] = [
    ["accueil", "🏠", "Accueil"],
    ["messages", "✉️", "Messages"],
    ["usine", "🔧", "Usine"],
    ["finances", "💰", "Finances"],
    ["classements", "🏆", "Classements"],
  ];
  app.innerHTML = `
    <section class="bureau" style="--eq:${e.couleur};--eq2:${e.lisere}">
      <header class="tete-bureau">
        <div class="tb-ecurie"><b>${e.nom}</b><small>${dateLongue(c.date)}</small></div>
        <div class="tb-argent"><small>Trésorerie</small><b class="${c.tresorerie < 0 ? "neg" : ""}">${m$(c.tresorerie)}</b></div>
        <button class="btn-continuer" data-act="continuer">${libelle}</button>
      </header>
      ${toast ? `<div class="toast">${toast}</div>` : ""}
      <nav class="menu">${menu
        .map(([id, ico, nom]) => `<button data-s="${id}" class="${s === id ? "actif" : ""}"><span>${ico}</span>${nom}${id === "messages" && nonLus ? `<em>${nonLus}</em>` : ""}</button>`)
        .join("")}</nav>
      <div class="contenu">${contenu}</div>
    </section>`;
  toast = "";

  app.querySelector('[data-act="continuer"]')!.addEventListener("click", () => {
    if (saisonFinie(c)) return ecranQG("accueil");
    if (auWeekEnd(c)) return ecranQualifs();
    const arret = continuer(c);
    if (arret === "message") {
      toast = "📩 Nouveau message important";
      messageOuvert = c.messages.find((m) => m.important && !m.lu)?.id ?? null;
      ecranQG("messages");
    } else ecranQG("accueil");
  });
  app.querySelectorAll<HTMLButtonElement>("[data-s]").forEach((b) => b.addEventListener("click", () => ecranQG(b.dataset.s as Section)));
  brancherVue(c);
  window.scrollTo(0, 0);
}

// ——— Accueil ———

function vueAccueil(c: Carriere): string {
  const e = eq(c.ecurie);
  const pilotes = classementPilotes(c);
  const ecuries = classementEcuries(c);
  const rangE = ecuries.findIndex((x) => x.ecurie === c.ecurie);
  let bloc: string;
  if (saisonFinie(c)) {
    const champion = pilotes[0];
    bloc = `
      <section class="carte-gp fin-saison">
        <h2>🏆 Fin de la saison ${c.annee}</h2>
        <p>Champion du monde : <b>${pil(champion.pilote).pays} ${pil(champion.pilote).nom}</b> (${eq(champion.ecurie).nom}, ${champion.points} pts)</p>
        <p>Champion constructeurs : <b>${eq(ecuries[0].ecurie).nom}</b></p>
        <p>${e.nom} termine <b>P${rangE + 1}</b> avec ${ecuries[rangE].points} points.</p>
        <button class="btn-go" data-act="suivante">Passer à la saison ${c.annee + 1} ▶</button>
      </section>`;
  } else {
    const w = preparerWeekEnd(c);
    const gp = w.gp;
    const [wp, wa, wm] = PROFILS[gp.id];
    const jours = joursEntre(c.date, dateGP(c, c.gpIndex));
    const rangsGP = ECURIES.map((x) => ({ id: x.id, v: w.perf[x.id].voiture })).sort((a, b) => b.v - a.v);
    const notreRang = rangsGP.findIndex((x) => x.id === c.ecurie) + 1;
    bloc = `
      <section class="carte-gp">
        <div class="cg-tete"><span class="drapeau">${gp.pays}</span>
          <div><h2>${gp.nom}</h2><p>${gp.lieu} · ${dateFr(dateGP(c, c.gpIndex))} · manche ${c.gpIndex + 1}/${CALENDRIER.length}${jours > 0 ? ` · dans ${jours} jour${jours > 1 ? "s" : ""}` : ""}</p></div>
        </div>
        <ul class="fiche">
          <li><span>Tours</span><b>${gp.tours}</b></li>
          <li><span>Dépassements</span><b>${niveau(gp.depassement, 0.3, 0.6, ["difficiles", "possibles", "faciles"])}</b></li>
          <li><span>Usure des pneus</span><b>${niveau(gp.usure, 0.9, 1.15, ["faible", "moyenne", "forte"])}</b></li>
          <li><span>Arrêt au stand</span><b>~${gp.pertePit} s perdues</b></li>
          <li class="large"><span>Ce qui compte ici</span>
            <div class="profil">
              <div>Moteur ${barre(wp, 0, 0.6, "#e8312f")}</div>
              <div>Aéro ${barre(wa, 0, 0.6, "#3c8ce7")}</div>
              <div>Mécanique ${barre(wm, 0, 0.6, "#3cb043")}</div>
            </div>
            <b>Sur ce tracé, notre voiture devrait être la ${notreRang}ᵉ plus rapide</b></li>
          <li class="large"><span>Météo</span><b>${w.prevision}</b></li>
        </ul>
        ${auWeekEnd(c) ? `<button class="btn-go" data-act="weekend">Week-end de course ▶</button>` : ""}
      </section>`;
  }

  const hierarchie = ECURIES.map((x) => ({ id: x.id, v: perfEquipe(c, x.id).voiture })).sort((a, b) => b.v - a.v);
  const max = hierarchie[0].v;
  const lignesH = hierarchie
    .map(
      (h, i) =>
        `<li class="${h.id === c.ecurie ? "moi" : ""}"><span class="pos">${i + 1}</span><span class="nom"><i class="trait" style="--eq:${eq(h.id).couleur}"></i>${eq(h.id).nom}</span>${barre(h.v, max - 12, max, eq(h.id).couleur)}<span class="ecart">${i ? `+${((max - h.v) * 0.06).toFixed(2)} s` : "réf."}</span></li>`,
    )
    .join("");

  const cartesPilotes = mesPilotes(c)
    .map((id) => {
      const p = pil(id);
      const rang = pilotes.findIndex((r) => r.pilote === id);
      const r = pilotes[rang];
      return `<div class="carte-pilote"><span class="num">${p.numero}</span><div><b>${p.pays} ${p.nom}</b>
        <small>P${rang + 1} au championnat · ${r.points} pts${r.victoires ? ` · ${r.victoires} victoire${r.victoires > 1 ? "s" : ""}` : ""}</small>
        <small>Vitesse ${etoiles(p.talent + 2)} · Régularité ${etoiles(p.regularite + 2)}</small></div></div>`;
    })
    .join("");

  const projets = c.projets.length
    ? c.projets
        .map((p) => `<li><span>${PIECES.find((x) => x.id === p.piece)!.nom} · ${AMBITIONS[p.ambition].nom}</span>${barre(p.progression, 0, 1)}<small>${semainesRestantes(c, p)} sem.</small></li>`)
        .join("")
    : `<li class="vide">Aucun projet en cours : l'usine tourne à vide !</li>`;

  const derniers = c.messages
    .slice(0, 4)
    .map((m) => `<li class="${m.lu ? "" : "nonlu"}" data-m="${m.id}"><small>${dateCourte(m.date)} · ${m.de}</small>${m.sujet}</li>`)
    .join("");

  const palmares = c.palmares.length
    ? `<section class="panneau"><h3>Palmarès</h3>${c.palmares.map((s) => `<p>${s.annee} : ${e.nom} P${s.rangEcurie} (${s.pointsEcurie} pts) · champion ${pil(s.champion).nom}</p>`).join("")}</section>`
    : "";

  return `
    ${bloc}
    <div class="grille-accueil">
      <section class="panneau"><h3>Classement <small>P${rangE + 1} · ${ecuries[rangE].points} pts</small></h3><div class="mes-pilotes">${cartesPilotes}</div></section>
      <section class="panneau"><h3>Hiérarchie estimée <small>écart au tour, circuit neutre</small></h3><ol class="hierarchie">${lignesH}</ol></section>
      <section class="panneau"><h3>À l'usine</h3><ul class="projets-mini">${projets}</ul><button class="btn-sec" data-s="usine">Aller à l'usine</button></section>
      <section class="panneau"><h3>Derniers messages</h3><ul class="messages-mini">${derniers}</ul></section>
    </div>
    ${palmares}
    <button class="btn-lien" data-act="reset">Recommencer une carrière</button>`;
}

// ——— Messages ———

function vueMessages(c: Carriere): string {
  if (!c.messages.length) return `<p class="sous">Aucun message.</p>`;
  return `<ul class="boite">${c.messages
    .map((m) => {
      const ouvert = m.id === messageOuvert;
      const actions =
        m.actions && !m.fait
          ? `<div class="actions">${m.actions.map((a) => `<button class="${a === m.actions![0] ? "btn-oui" : "btn-non"}" data-action="${a.code}" data-mid="${m.id}">${a.label}</button>`).join("")}</div>`
          : m.fait
            ? `<p class="fait">${m.fait}</p>`
            : "";
      return `<li class="${m.lu ? "" : "nonlu"} ${ouvert ? "ouvert" : ""} ${m.important ? "imp" : ""}">
        <button class="m-tete" data-m="${m.id}"><span class="m-de">${m.de}</span><span class="m-sujet">${m.sujet}</span><span class="m-date">${dateCourte(m.date)}</span>${m.actions && !m.fait ? '<em class="a-repondre">à traiter</em>' : ""}</button>
        ${ouvert ? `<div class="m-corps">${m.corps.split("\n").map((l) => `<p>${l}</p>`).join("")}${actions}</div>` : ""}
      </li>`;
    })
    .join("")}</ul>`;
}

// ——— Usine ———

function vueUsine(c: Carriere): string {
  const n = notesVoiture(c, c.ecurie);
  const rangs = rangsActuels(c);
  const rang = rangs[c.ecurie];
  const ATR = heuresParSemaine(rang);
  const lignesPieces = PIECES.map((x) => {
    const v = c.pieces[c.ecurie][x.id];
    const meilleur = Math.max(...ECURIES.map((e) => c.pieces[e.id][x.id]));
    const r = rangPiece(c, x.id, c.ecurie);
    const enCours = c.projets.find((p) => p.piece === x.id);
    const ouvert = pieceOuverte === x.id && !enCours;
    const choix = ouvert
      ? `<div class="ambitions">${(Object.keys(AMBITIONS) as Ambition[])
          .map((a) => {
            const A = AMBITIONS[a];
            const refus = peutLancer(c, x.id, a);
            const sem = Math.ceil(A.semaines / vitesseProjets(c));
            return `<button class="ambition" data-lancer="${a}" data-piece="${x.id}" ${refus ? "disabled" : ""}>
              <b>${A.nom}</b>
              <span>${m$(A.cout)} · ${sem} sem.${x.famille === "aero" ? ` · ${A.heures} h souff.` : ""}</span>
              <span>Gain espéré +${A.gain[0]} à +${A.gain[1]} · risque ${Math.round(A.flop * 100)} %</span>
              ${refus ? `<small>${refus}</small>` : ""}
            </button>`;
          })
          .join("")}</div>`
      : "";
    return `<li class="piece ${ouvert ? "ouvert" : ""}">
      <div class="p-ligne">
        <div class="p-nom"><b>${x.nom}</b><small>${x.aide}</small></div>
        <div class="p-note">${barre(v, 40, Math.max(100, meilleur))}<span>${v.toFixed(1)} · <em>${rangTexte(r)}</em></span></div>
        ${enCours ? `<span class="p-encours">en cours…</span>` : `<button class="btn-dev" data-piece="${x.id}">${ouvert ? "Fermer" : "Développer"}</button>`}
      </div>
      ${choix}
    </li>`;
  }).join("");

  const projets = c.projets.length
    ? c.projets
        .map(
          (p) =>
            `<li><span><b>${PIECES.find((x) => x.id === p.piece)!.nom}</b> · ${AMBITIONS[p.ambition].nom}</span>${barre(p.progression, 0, 1)}<small>${semainesRestantes(c, p)} sem.</small><button class="btn-x" data-annuler="${p.id}" title="Abandonner le projet (sans remboursement)">✕</button></li>`,
        )
        .join("")
    : `<li class="vide">Aucun projet en cours.</li>`;

  const installations = (Object.keys(INSTALLATIONS) as Installation[])
    .map((t) => {
      const niv = c.installations[t];
      const chantier = c.chantier?.type === t;
      return `<li><div><b>${INSTALLATIONS[t].nom}</b><small>${INSTALLATIONS[t].effet}</small></div>
        <span class="niveau">${"●".repeat(niv)}${"○".repeat(5 - niv)}</span>
        ${chantier ? `<small>travaux : ${Math.ceil(c.chantier!.reste)} sem.</small>` : niv < 5 ? `<button class="btn-sec petit" data-chantier="${t}" ${c.chantier ? "disabled" : ""}>Niveau ${niv + 1} · ${m$(coutInstallation(niv))} · ${dureeInstallation(niv)} sem.</button>` : "<small>max</small>"}</li>`;
    })
    .join("");

  return `
    <section class="panneau">
      <h3>La voiture <small>moteur ${eq(c.ecurie).moteur} : puissance ${n.puissance.toFixed(1)} · fiabilité ${n.fiabilite.toFixed(0)}</small></h3>
      <p class="sous">Clique sur « Développer » pour lancer un projet. La note et le rang comparent nos pièces à celles des 10 autres écuries.</p>
      <ul class="pieces">${lignesPieces}</ul>
    </section>
    <div class="grille-accueil">
      <section class="panneau">
        <h3>Projets en cours <small>${c.projets.length}/${emplacements(c)} bureaux d'études</small></h3>
        <ul class="projets-mini">${projets}</ul>
      </section>
      <section class="panneau">
        <h3>Soufflerie</h3>
        <p class="gros">${Math.floor(c.heures)} h <small>disponibles (max ${Math.floor(heuresMax(rang))} h)</small></p>
        <p class="sous">La FIA nous donne ${ATR.toFixed(0)} h par semaine. Règle de la soufflerie : plus on est haut au championnat, moins on a d'heures (P1 : 70 %, P11 : 120 %).</p>
      </section>
      <section class="panneau">
        <h3>Voiture ${c.annee + 1}</h3>
        <p class="sous">Part des ingénieurs qui travaillent déjà sur la voiture de l'an prochain. Plus elle est haute, plus les projets actuels sont lents, mais plus la prochaine voiture sera bonne.</p>
        <div class="efforts">${EFFORTS.map((x) => `<button data-effort="${x}" class="${c.effortFutur === x ? "actif" : ""}">${x * 100} %</button>`).join("")}</div>
        <p class="sous">Avance accumulée : +${Math.min(6, (c.futur[c.ecurie] ?? 0) * 0.18).toFixed(1)} sur la voiture ${c.annee + 1}</p>
      </section>
      <section class="panneau">
        <h3>Installations <small>hors plafond budgétaire</small></h3>
        <ul class="installations">${installations}</ul>
      </section>
    </div>`;
}

// ——— Finances ———

function vueFinances(c: Carriere): string {
  const parCat = new Map<string, number>();
  for (const j of c.journal) parCat.set(j.categorie, (parCat.get(j.categorie) ?? 0) + j.montant);
  const lignesCat = [...parCat.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([cat, v]) => `<tr><td>${cat}</td><td class="${v < 0 ? "neg" : "pos"}">${m$(v, true)}</td></tr>`)
    .join("");
  const sponsors = c.sponsors
    .map(
      (s) => `<li><div><b>${s.nom}</b> <small>${s.principal ? "sponsor principal" : "partenaire"} · ${s.secteur}</small>
        <small>${m$(s.valeur)}/an jusqu'à fin ${s.fin} · bonus ${m$(s.bonusPodium)} par podium</small>
        <small>Objectif : ${texteObjectif(s)}</small></div>
        <div class="satisf"><small>Satisfaction</small>${barre(s.satisfaction, 0, 100, s.satisfaction < 30 ? "#e8312f" : s.satisfaction < 55 ? "#f5a623" : "#3cb043")}</div></li>`,
    )
    .join("");
  const libres = EMPLACEMENTS_SPONSORS - c.sponsors.length;
  const derniers = [...c.journal]
    .slice(-14)
    .reverse()
    .map((j) => `<tr><td>${dateCourte(j.date)}</td><td>${j.libelle}${j.plafond ? ' <small class="plaf">plafond</small>' : ""}</td><td class="${j.montant < 0 ? "neg" : "pos"}">${m$(j.montant, true)}</td></tr>`)
    .join("");
  const salaires = mesPilotes(c)
    .map((id) => `<li>${pil(id).nom} <b>${m$(SALAIRES[id] ?? 3)}/an</b></li>`)
    .join("");
  const pcPlafond = (c.depensesPlafond / PLAFOND) * 100;
  return `
    <div class="grille-accueil">
      <section class="panneau">
        <h3>Trésorerie</h3>
        <p class="gros ${c.tresorerie < 0 ? "neg" : ""}">${m$(c.tresorerie)}</p>
        <h3>Plafond budgétaire ${c.annee}</h3>
        <p>${m$(c.depensesPlafond)} dépensés sur ${PLAFOND} M$ (${pcPlafond.toFixed(0)} %)</p>
        ${barre(c.depensesPlafond, 0, PLAFOND, pcPlafond > 90 ? "#e8312f" : "var(--eq)")}
        <p class="sous">Au-delà du plafond : amende de la FIA égale à deux fois le dépassement.</p>
      </section>
      <section class="panneau">
        <h3>Sponsors <small>${c.sponsors.length}/${EMPLACEMENTS_SPONSORS}</small></h3>
        <ul class="sponsors">${sponsors}${libres > 0 ? `<li class="vide">${libres} emplacement${libres > 1 ? "s" : ""} libre${libres > 1 ? "s" : ""} : les offres arrivent dans la messagerie.</li>` : ""}</ul>
      </section>
      <section class="panneau">
        <h3>Bilan de la saison par poste</h3>
        <table class="compta">${lignesCat || '<tr><td class="vide">Rien encore.</td></tr>'}</table>
      </section>
      <section class="panneau">
        <h3>Salaires des pilotes <small>hors plafond</small></h3>
        <ul class="simple">${salaires}</ul>
        <h3>Primes FOM</h3>
        <p class="sous">${m$(PRIMES[c.rangPrecedent - 1])} cette saison (P${c.rangPrecedent} l'an dernier), versés chaque mois.</p>
      </section>
    </div>
    <section class="panneau"><h3>Dernières opérations</h3><table class="compta">${derniers}</table></section>`;
}

// ——— Classements ———

function vueClassements(c: Carriere): string {
  const pilotes = classementPilotes(c);
  const ecuries = classementEcuries(c);
  const lignesPilotes = pilotes
    .map((r, i) => {
      const p = pil(r.pilote);
      return `<tr class="${r.ecurie === c.ecurie ? "moi" : ""}"><td>${i + 1}</td><td><i class="trait" style="--eq:${eq(r.ecurie).couleur}"></i>${p.pays} ${p.nom}</td><td class="disc">${eq(r.ecurie).nom}</td><td>${r.victoires || ""}</td><td><b>${r.points}</b></td></tr>`;
    })
    .join("");
  const lignesEcuries = ecuries
    .map((r, i) => `<tr class="${r.ecurie === c.ecurie ? "moi" : ""}"><td>${i + 1}</td><td><i class="trait" style="--eq:${eq(r.ecurie).couleur}"></i>${eq(r.ecurie).nom}</td><td>${r.victoires || ""}</td><td><b>${r.points}</b></td></tr>`)
    .join("");
  const lignesCal = CALENDRIER.map((gp, i) => {
    const r = c.resultats[i];
    const vainqueur = r?.lignes.find((l) => l.position === 1);
    const miens = r?.lignes.filter((l) => l.ecurie === c.ecurie).map((l) => (l.position ? `P${l.position}` : "Ab.")).join(" · ");
    const etat = r ? `${pil(vainqueur!.pilote).code} <span class="disc">· nous : ${miens}</span>` : i === c.gpIndex ? "<b>à venir</b>" : dateFr(dateGP(c, i));
    return `<tr class="${i === c.gpIndex ? "moi" : ""}"><td>${i + 1}</td><td>${gp.pays} ${gp.lieu}</td><td>${etat}</td></tr>`;
  }).join("");
  const tableau =
    onglet === "pilotes"
      ? `<table><thead><tr><th>#</th><th>Pilote</th><th class="disc">Écurie</th><th>V</th><th>Pts</th></tr></thead><tbody>${lignesPilotes}</tbody></table>`
      : onglet === "ecuries"
        ? `<table><thead><tr><th>#</th><th>Écurie</th><th>V</th><th>Pts</th></tr></thead><tbody>${lignesEcuries}</tbody></table>`
        : `<table><thead><tr><th>#</th><th>Grand Prix</th><th>Vainqueur</th></tr></thead><tbody>${lignesCal}</tbody></table>`;
  return `
    <nav class="onglets">
      <button data-o="pilotes" class="${onglet === "pilotes" ? "actif" : ""}">Pilotes</button>
      <button data-o="ecuries" class="${onglet === "ecuries" ? "actif" : ""}">Constructeurs</button>
      <button data-o="calendrier" class="${onglet === "calendrier" ? "actif" : ""}">Calendrier</button>
    </nav>
    <div class="tableau">${tableau}</div>`;
}

// ——— Interactions des vues ———

function brancherVue(c: Carriere): void {
  const clic = (sel: string, f: (b: HTMLElement) => void) => app.querySelectorAll<HTMLElement>(sel).forEach((b) => b.addEventListener("click", () => f(b)));
  clic('[data-act="suivante"]', () => {
    saisonSuivante(c);
    we = null;
    ecranQG("messages");
  });
  clic('[data-act="weekend"]', () => ecranQualifs());
  clic('[data-act="reset"]', () => {
    if (confirm("Recommencer une carrière ? La partie en cours sera effacée.")) ecranChoixEcurie();
  });
  clic("[data-m]", (b) => {
    const id = Number(b.dataset.m);
    messageOuvert = messageOuvert === id ? null : id;
    const m = c.messages.find((x) => x.id === id);
    if (m) m.lu = true;
    sauver(c);
    ecranQG("messages");
  });
  clic("[data-action]", (b) => {
    agir(c, Number(b.dataset.mid), b.dataset.action!);
    ecranQG("messages");
  });
  clic(".btn-dev", (b) => {
    const p = b.dataset.piece as Piece;
    pieceOuverte = pieceOuverte === p ? null : p;
    ecranQG("usine");
  });
  clic("[data-lancer]", (b) => {
    const refus = lancerProjet(c, b.dataset.piece as Piece, b.dataset.lancer as Ambition);
    if (refus) toast = refus;
    pieceOuverte = null;
    sauver(c);
    ecranQG("usine");
  });
  clic("[data-annuler]", (b) => {
    if (!confirm("Abandonner ce projet ? L'argent dépensé est perdu.")) return;
    annulerProjet(c, Number(b.dataset.annuler));
    sauver(c);
    ecranQG("usine");
  });
  clic("[data-effort]", (b) => {
    c.effortFutur = Number(b.dataset.effort);
    sauver(c);
    ecranQG("usine");
  });
  clic("[data-chantier]", (b) => {
    const refus = lancerChantier(c, b.dataset.chantier as Installation);
    if (refus) toast = refus;
    sauver(c);
    ecranQG("usine");
  });
  clic("[data-o]", (b) => {
    onglet = b.dataset.o as typeof onglet;
    ecranQG("classements");
  });
}

// ——— Qualifications ———

function ecranQualifs(): void {
  const c = carriere!;
  const w = preparerWeekEnd(c);
  const mouille = (w.meteo[1] ?? 0) > 0;
  if (!w.qualif.length) w.qualif = qualifier(w.gp, creerRng(graineGP(c, 2)), mouille, w.perf);
  const pole = w.qualif[0].temps;
  const miens = mesPilotes(c);
  const choix: Gomme[] = mouille ? ["I", "W"] : SECS;
  for (const id of miens) if (!w.gommes[id] || !choix.includes(w.gommes[id])) w.gommes[id] = mouille ? (w.meteo[1] === 2 ? "W" : "I") : "M";

  const lignes = w.qualif
    .map((q, i) => {
      const p = pil(q.pilote);
      const e = ecurieDuPilote(q.pilote);
      const sep = i === 10 ? ' class="coupe"' : i === 16 ? ' class="coupe"' : "";
      const moi = miens.includes(q.pilote) ? "moi" : "";
      const session = i < 10 ? "Q3" : i < 16 ? "Q2" : "Q1";
      return `<tr${sep}><td>${i + 1}</td><td class="${moi}"><i class="trait" style="--eq:${e.couleur}"></i>${p.code} <span class="disc">${p.nom}</span></td><td class="disc">${session}</td><td>${i === 0 ? formatTour(q.temps) : `+${(q.temps - pole).toFixed(3)}`}</td></tr>`;
    })
    .join("");

  const choixPneus = miens
    .map((id) => {
      const pos = w.qualif.findIndex((q) => q.pilote === id) + 1;
      return `<div class="choix-pneu" data-p="${id}"><span><b>${pil(id).code}</b> P${pos}</span>
        ${choix.map((g) => `<button data-g="${g}" class="${w.gommes[id] === g ? "actif" : ""}">${pastille(g)} ${GOMMES[g].nom}</button>`).join("")}</div>`;
    })
    .join("");

  app.innerHTML = `
    <section class="qualifs" style="--eq:${eq(c.ecurie).couleur}">
      <header class="bandeau"><div><h1>${w.gp.pays} Qualifications</h1><p>${w.gp.nom}${mouille ? " · piste mouillée 🌧️" : ""}</p></div></header>
      <div class="tableau"><table><thead><tr><th>#</th><th>Pilote</th><th class="disc">Session</th><th>Temps</th></tr></thead><tbody>${lignes}</tbody></table></div>
      <section class="depart">
        <h3>Pneus de départ</h3>
        <p class="sous">${mouille ? "La piste est mouillée : intermédiaires ou pneus pluie." : "Tendres = rapides mais s'usent vite. Durs = lents mais endurants. Sur piste sèche, il faut utiliser au moins 2 types de pneus secs pendant la course."}</p>
        ${choixPneus}
        <p class="meteo-rappel">${w.prevision}</p>
        <button class="btn-go" data-act="depart">🚦 Départ !</button>
        <button class="btn-sec" data-act="qg">← QG</button>
      </section>
    </section>`;

  app.querySelectorAll<HTMLElement>(".choix-pneu").forEach((d) =>
    d.querySelectorAll<HTMLButtonElement>("button").forEach((b) =>
      b.addEventListener("click", () => {
        w.gommes[d.dataset.p!] = b.dataset.g as Gomme;
        d.querySelectorAll("button").forEach((x) => x.classList.toggle("actif", x === b));
      }),
    ),
  );
  app.querySelector('[data-act="depart"]')!.addEventListener("click", ecranCourse);
  app.querySelector('[data-act="qg"]')!.addEventListener("click", () => ecranQG());
  window.scrollTo(0, 0);
}

// ——— Course ———

const VITESSES = [0, 1, 2, 4, 10];
const SEC_PAR_TOUR: Record<number, number> = { 1: 4, 2: 2, 4: 1, 10: 0.4 };

function ecranCourse(): void {
  const c = carriere!;
  const w = we!;
  const miens = mesPilotes(c);
  const course = creerCourse(w.gp, w.qualif.map((q) => q.pilote), miens, w.gommes, w.meteo, graineGP(c, 3), w.perf);
  const tr = trace(w.gp.id);
  let vitesse = 1;
  let vu = 0; // événements déjà traités
  let dernierMaj = 0;

  app.innerHTML = `
    <section class="course" style="--eq:${eq(c.ecurie).couleur}">
      <header class="barre-course">
        <span class="bc-gp">${w.gp.pays} <span class="disc">${w.gp.lieu}</span></span>
        <span class="bc-tour" id="c-tour"></span>
        <span id="c-meteo"></span>
        <span class="bc-drapeau" id="c-drapeau"></span>
        <span class="vitesses">${VITESSES.map((v) => `<button data-v="${v}">${v === 0 ? "⏸" : `×${v}`}</button>`).join("")}<button data-v="fin" title="L'ingénieur finit la course">⏭</button></span>
      </header>
      <div class="col-piste">
        <div class="zone-piste"><canvas id="piste"></canvas><div class="alerte-sc" id="alerte" hidden></div></div>
        <div class="mes-voitures" id="mes-voitures">
          ${miens
            .map(
              (id) => `
            <div class="pp" data-p="${id}">
              <div class="pp-tete"><b class="pp-pos"></b><span class="pp-nom">${pil(id).pays} ${pil(id).nom}</span><span class="pp-ecart"></span></div>
              <div class="pp-pneu"><span class="pp-gomme"></span><span class="jauge"><i></i></span><span class="pp-usure"></span></div>
              <div class="pp-infos"></div>
              <div class="pp-ligne pp-modes"><span class="lbl">Rythme</span>
                <button data-mode="attaque">🔥 Attaque</button><button data-mode="normal">Normal</button><button data-mode="gestion">🐢 Gestion</button></div>
              <div class="pp-ligne pp-box"><span class="lbl">Box</span>
                ${(["S", "M", "H", "I", "W"] as Gomme[]).map((g) => `<button data-box="${g}" title="${GOMMES[g].nom}">${pastille(g)}</button>`).join("")}
                <span class="pp-box-etat"></span></div>
              <div class="pp-ligne pp-ordres">
                <button data-ceder>Laisser passer l'équipier</button>
                <label><input type="checkbox" data-auto /> Ingénieur auto</label></div>
            </div>`,
            )
            .join("")}
        </div>
      </div>
      <div class="col-infos">
        <ol class="live" id="live"></ol>
        <ol class="fil" id="fil"></ol>
      </div>
    </section>`;

  const canvas = app.querySelector<HTMLCanvasElement>("#piste")!;
  const ctx = canvas.getContext("2d")!;
  const alerte = app.querySelector<HTMLElement>("#alerte")!;

  const voiture = (id: string) => course.voitures.find((v) => v.pilote === id)!;

  // commandes des pilotes
  app.querySelector("#mes-voitures")!.addEventListener("click", (ev) => {
    const cible = ev.target as HTMLElement;
    const pp = cible.closest<HTMLElement>(".pp");
    if (!pp) return;
    const v = voiture(pp.dataset.p!);
    if (v.abandon || v.arrivee !== null) return;
    const bMode = cible.closest<HTMLElement>("[data-mode]");
    const bBox = cible.closest<HTMLElement>("[data-box]");
    if (bMode) v.mode = bMode.dataset.mode as Mode;
    if (bBox) {
      const g = bBox.dataset.box as Gomme;
      v.demandeStand = v.demandeStand === g ? null : g;
    }
    if (cible.closest("[data-ceder]")) v.ceder = !v.ceder;
    majPanneaux();
  });
  app.querySelectorAll<HTMLInputElement>("[data-auto]").forEach((cb) =>
    cb.addEventListener("change", () => {
      const v = voiture(cb.closest<HTMLElement>(".pp")!.dataset.p!);
      v.auto = cb.checked;
    }),
  );
  app.querySelectorAll<HTMLButtonElement>("[data-v]").forEach((b) =>
    b.addEventListener("click", () => {
      if (b.dataset.v === "fin") {
        for (const id of miens) voiture(id).auto = true;
        simulerJusquAuBout(course);
        terminer();
        return;
      }
      vitesse = Number(b.dataset.v);
      alerte.hidden = true;
      majVitesse();
    }),
  );
  alerte.addEventListener("click", () => {
    alerte.hidden = true;
    vitesse = 1;
    majVitesse();
  });

  function majVitesse(): void {
    app.querySelectorAll<HTMLButtonElement>("[data-v]").forEach((b) => b.classList.toggle("actif", b.dataset.v === String(vitesse)));
  }

  function majPanneaux(): void {
    const ordre = classementLive(course);
    const leader = ordre[0];
    for (const id of miens) {
      const v = voiture(id);
      const pp = app.querySelector<HTMLElement>(`.pp[data-p="${id}"]`)!;
      const pos = ordre.indexOf(v) + 1;
      pp.querySelector(".pp-pos")!.textContent = v.abandon ? "AB" : `P${pos}`;
      pp.querySelector(".pp-ecart")!.textContent = v.abandon ? v.abandon : v.arrivee !== null ? "🏁" : ecartAuLeader(course, v, leader);
      pp.querySelector(".pp-gomme")!.innerHTML = `${pastille(v.gomme)} ${GOMMES[v.gomme].nom}`;
      const u = Math.min(1, v.usure);
      const jauge = pp.querySelector<HTMLElement>(".jauge i")!;
      jauge.style.width = `${(1 - u) * 100}%`;
      jauge.style.background = u > 0.75 ? "#e8312f" : u > 0.5 ? "#f5a623" : "#3cb043";
      pp.querySelector(".pp-usure")!.textContent = `${Math.round((1 - u) * 100)} %`;
      pp.querySelector(".pp-infos")!.textContent = `Dernier tour ${v.dernierTour ? formatTour(v.dernierTour) : "—"} · meilleur ${formatTour(v.meilleurTour)} · ${v.arrets} arrêt${v.arrets > 1 ? "s" : ""}${v.bloque ? " · coincé derrière" : ""}`;
      pp.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((b) => b.classList.toggle("actif", b.dataset.mode === v.mode));
      pp.querySelectorAll<HTMLButtonElement>("[data-box]").forEach((b) => b.classList.toggle("actif", b.dataset.box === v.demandeStand));
      pp.querySelector(".pp-box-etat")!.textContent = v.auStand ? "au stand…" : v.demandeStand ? `rentre au prochain passage` : "";
      pp.querySelector<HTMLButtonElement>("[data-ceder]")!.classList.toggle("actif", v.ceder);
      pp.classList.toggle("hors", !!v.abandon || v.arrivee !== null);
    }
  }

  function majInfos(): void {
    const ordre = classementLive(course);
    const leader = ordre[0];
    const n = Math.min(course.gp.tours, course.tourLeader + 1);
    app.querySelector("#c-tour")!.textContent = course.damier ? "🏁 Arrivée" : `Tour ${n}/${course.gp.tours}`;
    const m = course.meteo[n] ?? 0;
    app.querySelector("#c-meteo")!.textContent = m === 2 ? "🌧️" : m === 1 ? "🌦️" : "☀️";
    const d = app.querySelector<HTMLElement>("#c-drapeau")!;
    d.textContent = course.sc ? (course.sc.type === "SC" ? "SAFETY CAR" : "VSC") : "";
    d.hidden = !course.sc;
    app.querySelector("#live")!.innerHTML = ordre
      .map((v, i) => {
        const p = pil(v.pilote);
        const e = eq(v.ecurie);
        const moi = v.joueur ? " moi" : "";
        const etat = v.auStand ? '<span class="pit">PIT</span>' : pastille(v.gomme);
        return `<li class="${moi}${v.abandon ? " ab" : ""}"><span class="pos">${v.abandon ? "–" : i + 1}</span><i class="trait" style="--eq:${e.couleur}"></i><span class="code">${p.code}</span><span class="ecart">${ecartAuLeader(course, v, leader)}</span>${v.abandon ? "" : etat}</li>`;
      })
      .join("");
    const fil = course.evenements.slice(-30).reverse();
    app.querySelector("#fil")!.innerHTML = fil
      .map((ev) => `<li class="${ev.type}${ev.joueur ? " moi" : ""}"><span class="t">T${ev.tour}</span>${ev.texte}</li>`)
      .join("");
    majPanneaux();
  }

  function dessiner(): void {
    const dpr = window.devicePixelRatio || 1;
    const lw = canvas.clientWidth;
    const lh = canvas.clientHeight;
    if (canvas.width !== Math.round(lw * dpr) || canvas.height !== Math.round(lh * dpr)) {
      canvas.width = Math.round(lw * dpr);
      canvas.height = Math.round(lh * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mouille = (course.meteo[Math.min(course.gp.tours, course.tourLeader + 1)] ?? 0) > 0;
    ctx.fillStyle = mouille ? "#1d3a2c" : "#24492f";
    ctx.fillRect(0, 0, lw, lh);
    const s = (Math.min(lw, lh) / 100) * 0.92;
    const ox = (lw - 100 * s) / 2;
    const oy = (lh - 100 * s) / 2;
    const X = (x: number) => ox + x * s;
    const Y = (y: number) => oy + y * s;

    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    tr.pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    ctx.strokeStyle = "#e9e9ee";
    ctx.lineWidth = s * 4.2;
    ctx.stroke();
    ctx.strokeStyle = mouille ? "#2c3440" : "#3b3d48";
    ctx.lineWidth = s * 3.4;
    ctx.stroke();

    // ligne de départ en damier
    const d0 = pointA(tr, 0);
    ctx.save();
    ctx.translate(X(d0.x), Y(d0.y));
    ctx.rotate(d0.angle);
    const c4 = s * 0.85;
    for (let i = -2; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? "#fff" : "#111";
        ctx.fillRect(j * c4 - c4, i * c4, c4, c4);
      }
    ctx.restore();

    const enPiste = course.voitures.filter((v) => !v.abandon && v.arrivee === null).sort((a, b) => Number(a.joueur) - Number(b.joueur));
    for (const v of enPiste) {
      const f = progression(v, course.horloge);
      const p = pointA(tr, f);
      let x = X(p.x);
      let y = Y(p.y);
      if (v.auStand && (f < 0.06 || f > 0.94)) {
        x += Math.cos(p.angle + Math.PI / 2) * s * 3;
        y += Math.sin(p.angle + Math.PI / 2) * s * 3;
      }
      const e = eq(v.ecurie);
      const r = v.joueur ? s * 1.9 : s * 1.35;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = e.couleur;
      ctx.fill();
      ctx.lineWidth = v.joueur ? 2.5 : 1.5;
      ctx.strokeStyle = v.joueur ? "#fff" : e.lisere;
      ctx.stroke();
      if (v.joueur) {
        const txt = pil(v.pilote).code;
        ctx.font = `700 ${Math.max(10, s * 2.6)}px "Titillium Web", sans-serif`;
        const tw = ctx.measureText(txt).width;
        ctx.fillStyle = "rgba(0,0,0,.75)";
        ctx.fillRect(x - tw / 2 - 4, y - r - s * 3.6 - 2, tw + 8, s * 3 + 4);
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, x, y - r - s * 2.1);
      }
    }
  }

  let avant = performance.now();
  function image(maintenant: number): void {
    const dt = Math.min(0.1, (maintenant - avant) / 1000);
    avant = maintenant;
    if (vitesse > 0) avancer(course, dt * (course.gp.tempsTour / SEC_PAR_TOUR[vitesse]));

    // safety car : on met en pause pour laisser décider
    for (; vu < course.evenements.length; vu++) {
      const ev = course.evenements[vu];
      if (ev.type === "sc" && (ev.texte.includes("SAFETY") || ev.texte.includes("virtuelle"))) {
        vitesse = 0;
        majVitesse();
        alerte.innerHTML = `<b>${ev.texte}</b><span>Un arrêt au stand coûte moins cher maintenant. Choisis tes pneus (Box), puis touche ici ou ×1 pour reprendre</span>`;
        alerte.hidden = false;
        majInfos();
      }
    }
    dessiner();
    if (maintenant - dernierMaj > 200) {
      dernierMaj = maintenant;
      majInfos();
    }
    if (course.fini) {
      terminer();
      return;
    }
    animation = requestAnimationFrame(image);
  }

  function terminer(): void {
    stopAnimation();
    const lignes = resultat(course);
    enregistrerCourse(c, lignes, w.qualif[0].pilote, course.record?.pilote ?? null);
    const record = course.record;
    we = null;
    ecranResultats(w.gp, lignes, w.qualif[0].pilote, record);
  }

  majVitesse();
  majInfos();
  stopAnimation();
  animation = requestAnimationFrame(image);
  window.scrollTo(0, 0);
}

// ——— Résultats ———

function ecranResultats(gp: GrandPrix, lignes: Ligne[], pole: string, record: { pilote: string; temps: number } | null): void {
  const c = carriere!;
  const miens = mesPilotes(c);
  const total = lignes.filter((l) => miens.includes(l.pilote)).reduce((s, l) => s + l.points, 0);
  const rows = lignes
    .map((l) => {
      const p = pil(l.pilote);
      const e = ecurieDuPilote(l.pilote);
      return `<tr class="${miens.includes(l.pilote) ? "moi" : ""}"><td>${l.position ?? "AB"}</td><td><i class="trait" style="--eq:${e.couleur}"></i>${p.pays} ${p.nom}</td><td class="disc">${e.nom}</td><td>${l.ecart}${l.penalite ? ` <small title="Règle des deux gommes non respectée">(+${l.penalite} s pén.)</small>` : ""}</td><td><b>${l.points || ""}</b></td></tr>`;
    })
    .join("");
  const podium = lignes.slice(0, 3).map((l) => pil(l.pilote));
  app.innerHTML = `
    <section class="resultats" style="--eq:${eq(c.ecurie).couleur}">
      <header class="bandeau"><div><h1>${gp.pays} ${gp.nom}</h1><p>Résultat de la course</p></div><div class="rang"><b>+${total}</b><small>pts pour ${eq(c.ecurie).nom}</small></div></header>
      <div class="podium">
        <div class="p2"><span>${podium[1]?.code ?? ""}</span><i>2</i></div>
        <div class="p1"><span>${podium[0]?.code ?? ""}</span><i>1</i></div>
        <div class="p3"><span>${podium[2]?.code ?? ""}</span><i>3</i></div>
      </div>
      <p class="sous">Pole : ${pil(pole).nom}${record ? ` · Meilleur tour : ${pil(record.pilote).nom} en ${formatTour(record.temps)}` : ""}</p>
      <div class="tableau"><table><thead><tr><th>#</th><th>Pilote</th><th class="disc">Écurie</th><th>Écart</th><th>Pts</th></tr></thead><tbody>${rows}</tbody></table></div>
      <button class="btn-go" data-act="qg">Retour au QG ▶</button>
    </section>`;
  app.querySelector('[data-act="qg"]')!.addEventListener("click", () => ecranQG());
  window.scrollTo(0, 0);
}

// ——— Démarrage ———

if (carriere) ecranQG();
else ecranAccueil();
