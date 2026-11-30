// Écurie F1 — écrans et interactions. Chaque écran reconstruit #app ; pendant
// la course, la piste est redessinée à chaque image et le reste (classement,
// panneaux des pilotes, fil des événements) cinq fois par seconde.

import { ATTRS, SPRINTS, CALENDRIER, ECURIES, ECURIE_PAR_ID, PIECES, PILOTE_PAR_ID, PROFILS, ROLES, type GrandPrix, type Piece, type Role } from "./data.ts";
import { texteTemperament } from "./radio.ts";
import { hallOfFame } from "./records.ts";
import { chapitre, proposerDidacticiel, revoirDidacticiel } from "./didacticiel.ts";
import { genererDocumentaire, type Episode } from "./documentaire.ts";
import { appliquerPaddock, exNom, lignesMotoristes } from "./paddock.ts";
import { analyse, extraireTelemetrie, relais, svgTelemetrie } from "./telemetrie.ts";
import { effetAlchimie, texteAlchimie } from "./alchimie.ts";
import { NOMS_AGENT, agentDe, soutienDe, texteTension } from "./marche.ts";
import { facteurSanctionATR, penalitePoints, resumeSanctions } from "./enquetes.ts";
import { BONUS_ZONE, COMMISSIONS, DOMAINES, PROPOSITIONS, changerAudace, domaineAudace, niveauAudace, plafond, primeFOM, texteRelation } from "./politique.ts";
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
  type OptionsCourse,
} from "./sim.ts";
import { trace } from "./circuits.ts";
import { dessinerCourse, nouvelleScene, type Camera } from "./rendu-piste.ts";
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
  equipeDe,
  optionsCourse,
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
  peutLancer,
  rangPiece,
  semainesRestantes,
  vitesseProjets,
  type Ambition,
  type Installation,
} from "./usine.ts";
import { EMPLACEMENTS_SPONSORS, texteObjectif } from "./argent.ts";
import { brouillardActif, hierarchieEstimee, rangEstime, texteClarte } from "./brouillard.ts";
import { dateCourte, dateLongue, joursEntre, m$, minuscule } from "./outils.ts";
import { etatObjectif, profil, texteConfiance, texteReputation } from "./direction.ts";
import { BASE, NATIONALITES, PREAVIS, type ProfilEcurie } from "./monde.ts";
import { chanceDebauche, debaucher, salaireDebauche } from "./staff.ts";
import { PARTENAIRES, acheterPack, cfdMax, cfdParSemaine, cfdPour, packDisponible, prixPack, texteStock } from "./production.ts";
import { UNITES_SAISON, changementsMoteur, grilleAvecPenalites, placesPenalite, pointsPermis, unite } from "./reglement.ts";
import { TACHES, delegue, programmeAuto, responsable, type Tache } from "./delegation.ts";
import { EL1_REQUIS, SERIES, aLaLicence, candidatsEL1, classementSerie, lancerMission, pointsSL, potentielEstime, rouleEL1, serieDe, type Serie } from "./jeunes.ts";
import { appliquerReponse, questionsApresGP, questionsAvantGP, revueDePresse, type Question } from "./presse.ts";
import {
  COUT_ACADEMIE,
  PLACES_ACADEMIE,
  STATUTS,
  agePilote,
  bruitMeteo,
  changerStatut,
  demandeSalaire,
  engagerStaff,
  faireOffre,
  indemnite,
  libererJeune,
  mesPilotesIds,
  noteGlobale,
  recruterJeune,
  salairesStaff,
  type EtatPilote,
  type Statut,
} from "./equipe.ts";

const app = document.getElementById("app")!;
let carriere: Carriere | null = charger();
let animation = 0;

interface WeekEnd {
  gp: GrandPrix;
  meteo: number[];
  prevision: string;
  qualif: Chrono[];
  gommes: Record<string, Gomme>;
  opts: OptionsCourse;
  presse?: boolean;
  essais?: Record<string, "reglages" | "qualif" | "relais">;
  essaisFaits?: boolean;
  rookies?: Record<string, string>; // voiture → débutant qui roule en EL1
  moteurs?: Record<string, boolean>; // nos pilotes qui montent un moteur neuf
  qualifBrut?: Chrono[]; // ordre des qualifs avant pénalités de grille
  notesGrille?: string[];
  seance: number; // séances de qualif déjà courues (0 à 3)
  sessions: Chrono[][];
  enLice: string[];
  risques: Record<string, number>;
  sprintLignes?: Ligne[];
}
let we: WeekEnd | null = null;

// ——— Petits utilitaires ———

const pil = (id: string) => PILOTE_PAR_ID.get(id)!;
const eq = (id: string) => ECURIE_PAR_ID.get(id)!;
const mesPilotes = (c: Carriere): string[] => mesPilotesIds(c);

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
      <p class="version">${BASE.libelle}${c && c.base !== BASE.version ? ` · ta carrière en cours garde sa base d'origine (${c.base})` : ""}</p>
    </section>`;
  app.querySelector('[data-act="continuer"]')?.addEventListener("click", () => ecranQG());
  app.querySelector('[data-act="nouvelle"]')?.addEventListener("click", () => {
    if (c && !confirm("Recommencer une carrière ? La partie en cours sera effacée.")) return;
    ecranChoixEcurie();
  });
}

const CLE_JOUEUR = "ecurie-f1:joueur";
function attentes(p: ProfilEcurie): string {
  return `${p.exigence >= 2 ? "très exigeant" : p.exigence === 1 ? "exigeant" : "raisonnable"}, ${p.patience < 0.8 ? "peu patient" : p.patience > 1.2 ? "patient" : "patience normale"}`;
}

function ecranChoixEcurie(): void {
  appliquerPaddock(); // le choix se fait sur le monde de base
  let joueur = { nom: "", pays: "🇫🇷" };
  try {
    joueur = { ...joueur, ...JSON.parse(localStorage.getItem(CLE_JOUEUR) ?? "{}") };
  } catch {
    /* rien */
  }
  app.innerHTML = `
    <section class="choix">
      <h1>Nouvelle carrière</h1>
      <div class="identite">
        <label>Ton nom de team principal<input id="nom-joueur" maxlength="30" placeholder="Prénom Nom" value="${joueur.nom.replace(/"/g, "&quot;")}" /></label>
        <label>Nationalité<select id="pays-joueur">${NATIONALITES.map(([d, n]) => `<option value="${d}" ${d === joueur.pays ? "selected" : ""}>${d} ${n}</option>`).join("")}</select></label>
      </div>
      <h2>Choisis ton écurie</h2>
      <p class="sous">Chaque écurie a son patron et ses attentes : plus la voiture est rapide, plus on attend des résultats.</p>
      <div class="grille-ecuries">
        ${ECURIES.map(
          (e) => `
          <button class="carte-ecurie" data-e="${e.id}" style="--eq:${e.couleur};--eq2:${e.lisere}">
            <span class="ce-bande"></span>
            <span class="ce-nom">${e.nom}</span>
            <span class="ce-moteur">moteur ${e.moteur}</span>
            <span class="ce-pilotes">${e.pilotes.map((p) => `${pil(p).pays} ${pil(p).nom}`).join("<br>")}</span>
            <span class="ce-patron">Patron : <b>${profil(e.id).patron}</b><br><small>${attentes(profil(e.id))}</small></span>
            <span class="ce-note" title="Performance de la voiture">${etoiles(e.voiture)}</span>
          </button>`,
        ).join("")}
      </div>
      <button class="btn-sec" data-act="retour">← Retour</button>
    </section>`;
  app.querySelector('[data-act="retour"]')!.addEventListener("click", ecranAccueil);
  app.querySelectorAll<HTMLButtonElement>(".carte-ecurie").forEach((b) =>
    b.addEventListener("click", () => {
      const nom = (app.querySelector<HTMLInputElement>("#nom-joueur")!.value.trim() || "Toi").slice(0, 30);
      const pays = app.querySelector<HTMLSelectElement>("#pays-joueur")!.value;
      try {
        localStorage.setItem(CLE_JOUEUR, JSON.stringify({ nom, pays }));
      } catch {
        /* rien */
      }
      effacer();
      carriere = nouvelleCarriere(b.dataset.e!, { nom, pays });
      sauver(carriere);
      we = null;
      ecranQG("accueil");
      proposerDidacticiel(carriere, allerTuto, () => sauver(carriere!));
    }),
  );
}

// ——— Le bureau (façon FM) ———

type Section = "accueil" | "messages" | "ecurie" | "usine" | "finances" | "classements";
let section: Section = "accueil";
let onglet: "pilotes" | "ecuries" | "calendrier" | "historique" | "paddock" | "politique" | "telemetrie" | "jeunes" = "pilotes";
let messageOuvert: number | null = null;
let pieceOuverte: Piece | null = null;
let toast = "";

function preparerWeekEnd(c: Carriere): WeekEnd {
  const gp = CALENDRIER[c.gpIndex];
  if (we && we.gp === gp) {
    if (!we.qualif.length && !we.seance) we.opts = optionsWeekEnd(c, we); // évolutions, moral, transferts arrivés depuis
    return we;
  }
  const meteo = tirerMeteo(gp, creerRng(graineGP(c, 1)));
  we = { gp, meteo, prevision: prevision(meteo, gp.tours, bruitMeteo(c)), qualif: [], gommes: {}, opts: optionsCourse(c, gp), seance: 0, sessions: [], enLice: [], risques: {} };
  return we;
}

function barre(val: number, min: number, max: number, couleur = "var(--eq)"): string {
  const pc = Math.max(2, Math.min(100, ((val - min) / (max - min)) * 100));
  return `<span class="barre"><i style="width:${pc}%;background:${couleur}"></i></span>`;
}

function rangTexte(r: number): string {
  return r === 1 ? "1ᵉʳ" : `${r}ᵉ`;
}

// Le didacticiel ouvre les rubriques du bureau qu'il présente.
const allerTuto = (s: string): void => ecranQG(s as Section);

function ecranQG(s: Section = section): void {
  stopAnimation();
  section = s;
  const c = carriere!;
  const e = eq(c.ecurie);
  const nonLus = c.messages.filter((m) => !m.lu).length;
  const libelle = c.licencie ? "Choisis ta nouvelle écurie ✉️" : saisonFinie(c) ? "Bilan de saison ▶" : auWeekEnd(c) ? "Week-end de course ▶" : "Continuer ▶";
  const contenu =
    s === "accueil" ? vueAccueil(c) : s === "messages" ? vueMessages(c) : s === "ecurie" ? vueEcurie(c) : s === "usine" ? vueUsine(c) : s === "finances" ? vueFinances(c) : vueClassements(c);
  const menu: [Section, string, string][] = [
    ["accueil", "🏠", "Accueil"],
    ["messages", "✉️", "Messages"],
    ["ecurie", "👥", "Écurie"],
    ["usine", "🔧", "Usine"],
    ["finances", "💰", "Finances"],
    ["classements", "🏆", "Classements"],
  ];
  app.innerHTML = `
    <section class="bureau" style="--eq:${e.couleur};--eq2:${e.lisere}">
      <header class="tete-bureau">
        <div class="tb-ecurie"><b>${e.nom}</b><small>${dateLongue(c.date)}</small></div>
        <div class="tb-argent"><small>Trésorerie</small><b class="${c.tresorerie < 0 ? "neg" : ""}">${m$(c.tresorerie)}</b></div>
        <button class="btn-aide" data-act="tuto" title="Revoir le didacticiel" aria-label="Revoir le didacticiel">❓</button>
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
    if (c.licencie) return ecranQG("messages");
    if (saisonFinie(c)) return ecranQG("accueil");
    if (auWeekEnd(c)) return lancerWeekEnd();
    const arret = continuer(c);
    if (arret === "message") {
      toast = "📩 Nouveau message important";
      messageOuvert = c.messages.find((m) => m.important && !m.lu)?.id ?? null;
      ecranQG("messages");
    } else ecranQG("accueil");
  });
  app.querySelectorAll<HTMLButtonElement>("[data-s]").forEach((b) => b.addEventListener("click", () => ecranQG(b.dataset.s as Section)));
  app.querySelector('[data-act="tuto"]')!.addEventListener("click", () => revoirDidacticiel(c, allerTuto, () => sauver(c)));
  brancherVue(c);
  if (s === "ecurie") brancherEcurie(c);
  window.scrollTo(0, 0);
}

// ——— Accueil ———

// Décors (images générées par l'utilisateur, dans public/ecurie-f1).
const fond = (n: string): string => `--fond:url(${import.meta.env.BASE_URL}ecurie-f1/${n}.webp)`;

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
        <button class="btn-sec" data-act="doc">🎬 Le documentaire de la saison</button>
        <button class="btn-go" data-act="suivante">Passer à la saison ${c.annee + 1} ▶</button>
      </section>`;
  } else {
    const w = preparerWeekEnd(c);
    const gp = w.gp;
    const [wp, wa, wm] = PROFILS[gp.id];
    const jours = joursEntre(c.date, dateGP(c, c.gpIndex));
    const fog = brouillardActif(c);
    const notreRang = fog
      ? rangEstime(c, c.ecurie)
      : ECURIES.map((x) => ({ id: x.id, v: w.opts.perf![x.id].voiture })).sort((a, b) => b.v - a.v).findIndex((x) => x.id === c.ecurie) + 1;
    bloc = `
      <section class="carte-gp photo" style="${fond("bureau")}">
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
            <b>${fog ? `D'après les essais, on viserait la ${notreRang}ᵉ place — à confirmer en piste.` : `Sur ce tracé, notre voiture devrait être la ${notreRang}ᵉ plus rapide`}</b></li>
          <li class="large"><span>Météo</span><b>${w.prevision}</b></li>
        </ul>
        ${auWeekEnd(c) ? `<button class="btn-go" data-act="weekend">Week-end de course ▶</button>` : ""}
      </section>`;
  }

  const hierarchie = hierarchieEstimee(c);
  const max = hierarchie[0].v;
  const fogH = brouillardActif(c);
  const caches = c.essais?.reveles ? c.essais.caches : [];
  const lignesH = hierarchie
    .map(
      (h, i) =>
        `<li class="${h.id === c.ecurie ? "moi" : ""}"><span class="pos">${i + 1}</span><span class="nom"><i class="trait" style="--eq:${eq(h.id).couleur}"></i>${eq(h.id).nom}${caches.includes(h.id) ? `<em class="cache">cachait son jeu</em>` : ""}</span>${barre(h.v, max - 12, max, eq(h.id).couleur)}<span class="ecart">${i ? `${fogH ? "≈ " : ""}+${((max - h.v) * 0.06).toFixed(2)} s` : "réf."}</span></li>`,
    )
    .join("");

  const cartesPilotes = mesPilotes(c)
    .map((id) => {
      const p = pil(id);
      const rang = pilotes.findIndex((r) => r.pilote === id);
      const r = pilotes[rang];
      return `<div class="carte-pilote"><span class="num">${p.numero}</span><div><b>${p.pays} ${p.nom}</b>
        <small>P${rang + 1} au championnat · ${r.points} pts${r.victoires ? ` · ${r.victoires} victoire${r.victoires > 1 ? "s" : ""}` : ""}</small>
        <small>Note ${noteGlobale(c.pilotes[id]).toFixed(1)}/20 · moral ${texteMoral(c.pilotes[id].moral).toLowerCase()}</small></div></div>`;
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
    ${c.licencie ? `<div class="toast">Tu as été renvoyé. Les offres des autres écuries t'attendent dans la messagerie.</div>` : ""}
    <div class="grille-accueil">
      <section class="panneau"><h3>Direction <small>${profil(c.ecurie).patron}, ${minuscule(profil(c.ecurie).titrePatron)}</small></h3>
        <div class="ligne-moral"><span>Confiance de ${profil(c.ecurie).patron.split(" ").slice(-1)[0]} : <b>${texteConfiance(c.confiance)}</b></span>${barre(c.confiance, 0, 100, c.confiance < 25 ? "#e8312f" : c.confiance < 45 ? "#f5a623" : "#3cb043")}</div>
        <ul class="objectifs">${c.objectifs
          .map((o) => {
            const e = etatObjectif(c, o);
            return `<li class="${e}"><span>${e === "ok" ? "✅" : e === "limite" ? "🟠" : "❌"}</span>${o.texte}</li>`;
          })
          .join("")}</ul>
        <p class="sous">Ta réputation : <b>${texteReputation(c.reputation)}</b> (${Math.round(c.reputation)}/100). Elle attire les offres des grosses écuries.${c.annonce ? ` Promesse faite à la presse : ${c.annonce === "victoire" ? "la victoire" : c.annonce === "podium" ? "un podium" : "des points"}.` : ""}</p>
      </section>
      <section class="panneau"><h3>Classement <small>P${rangE + 1} · ${ecuries[rangE].points} pts</small></h3><div class="mes-pilotes">${cartesPilotes}</div></section>
      <section class="panneau"><h3>Hiérarchie estimée <small>${texteClarte(c)}</small></h3>${fogH ? `<p class="brouillard">Brouillard de pré-saison : les écarts se préciseront au fil des courses.</p>` : ""}<ol class="hierarchie">${lignesH}</ol></section>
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
              <span>${m$(A.cout)} · ${sem} sem.${x.famille === "aero" ? ` · ${A.heures} h souff.` : ""} · ${cfdPour(x.id, a)} CFD</span>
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
    <header class="bandeau photo" style="${fond("soufflerie")}"><div><h1>L'usine</h1><p>Bureau d'études, CFD et soufflerie : c'est ici que se gagne la saison prochaine.</p></div></header>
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
        <h3>Soufflerie et simulation</h3>
        <p class="gros">${Math.floor(c.heures)} h <small>de soufflerie (max ${Math.floor(heuresMax(rang))} h)${facteurSanctionATR(c, c.ecurie) < 1 ? ` · sanction FIA : −${Math.round((1 - facteurSanctionATR(c, c.ecurie)) * 100)} % d'heures` : ""}</small></p>
        <p class="gros">${Math.floor(c.cfd ?? 0)} <small>unités de simulation numérique CFD (max ${Math.floor(cfdMax(rang))})</small></p>
        <p class="sous">Chaque semaine, la FIA nous donne ${ATR.toFixed(0)} h de soufflerie et ${cfdParSemaine(rang).toFixed(0)} unités CFD. Règle ATR : plus on est haut au championnat, moins on en a (P1 : 70 %, P11 : 120 %). Les pièces aéro consomment les deux, les pièces mécaniques seulement du CFD.</p>
      </section>
      <section class="panneau">
        <h3>Fabrication</h3>
        <p class="gros">${texteStock(c)} <small>de rechange</small></p>
        <p class="sous">Chaque accident coûte un aileron, parfois un fond plat. Sans stock, fabrication en urgence (chère) et la voiture repart avec une ancienne spécification. ${c.installations.usine >= 3 ? "Notre usine peut produire chaque évolution pour les deux voitures à la fois." : "Usine de niveau 1-2 : une nouvelle évolution n'arrive d'abord que sur la voiture 1."}</p>
      </section>
      ${(() => {
        const p = PARTENAIRES[c.ecurie];
        if (!p) return "";
        const dispo = packDisponible(c);
        return `<section class="panneau">
        <h3>Partenariat technique <small>${eq(p).nom}</small></h3>
        <p class="sous">${eq(p).nom} peut nous vendre ses pièces « transférables » de l'année (boîte de vitesses, suspension arrière). Notre suspension monterait au niveau de la leur, moins un peu.</p>
        ${dispo ? `<button class="btn-sec" data-pack>Acheter le pack ${eq(p).nom} · ${prixPack()}</button>` : "<p class=\"sous\">Pack déjà acheté cette saison.</p>"}
      </section>`;
      })()}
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
    .map((id) => `<li>${pil(id).nom} <b>${m$(c.pilotes[id].contrat.salaire)}/an</b></li>`)
    .join("");
  const pcPlafond = (c.depensesPlafond / plafond(c)) * 100;
  return `
    <div class="grille-accueil">
      <section class="panneau">
        <h3>Trésorerie</h3>
        <p class="gros ${c.tresorerie < 0 ? "neg" : ""}">${m$(c.tresorerie)}</p>
        <h3>Plafond budgétaire ${c.annee}</h3>
        <p>${m$(c.depensesPlafond)} dépensés sur ${plafond(c)} M$ (${pcPlafond.toFixed(0)} %)</p>
        ${barre(c.depensesPlafond, 0, plafond(c), pcPlafond > 90 ? "#e8312f" : "var(--eq)")}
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
        <h3>Salaires <small>pilotes hors plafond</small></h3>
        <ul class="simple">${salaires}<li>Staff clé (dans le plafond) <b>${m$(salairesStaff(c))}/an</b></li>${c.academie.length ? `<li>Académie <b>${m$(c.academie.length * COUT_ACADEMIE)}/an</b></li>` : ""}</ul>
        <h3>Primes FOM</h3>
        <p class="sous">${m$(primeFOM(c, c.rangPrecedent))} cette saison (P${c.rangPrecedent} l'an dernier), versés chaque mois.</p>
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
    .map((r, i) => `<tr class="${r.ecurie === c.ecurie ? "moi" : ""}"><td>${i + 1}</td><td><i class="trait" style="--eq:${eq(r.ecurie).couleur}"></i>${eq(r.ecurie).nom}</td><td>${r.victoires || ""}</td><td><b>${r.points}</b>${penalitePoints(c, r.ecurie) ? ` <small class="disc" title="points retirés par la FIA">(−${penalitePoints(c, r.ecurie)})</small>` : ""}</td></tr>`)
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
        : onglet === "calendrier"
          ? `<table><thead><tr><th>#</th><th>Grand Prix</th><th>Vainqueur</th></tr></thead><tbody>${lignesCal}</tbody></table>`
          : onglet === "historique"
            ? historique(c)
            : onglet === "paddock"
              ? paddock(c)
              : onglet === "politique"
                ? vuePolitique(c)
                : onglet === "telemetrie"
                  ? c.telemetrie ? vueTelemetrie(c) : `<p class="vide">La télémétrie sera disponible après le premier Grand Prix.</p>`
                : seriesJeunes(c);
  return `
    <nav class="onglets">
      <button data-o="pilotes" class="${onglet === "pilotes" ? "actif" : ""}">Pilotes</button>
      <button data-o="ecuries" class="${onglet === "ecuries" ? "actif" : ""}">Constructeurs</button>
      <button data-o="calendrier" class="${onglet === "calendrier" ? "actif" : ""}">Calendrier</button>
      <button data-o="historique" class="${onglet === "historique" ? "actif" : ""}">Historique</button>
      <button data-o="paddock" class="${onglet === "paddock" ? "actif" : ""}">Paddock</button>
      <button data-o="politique" class="${onglet === "politique" ? "actif" : ""}">Politique</button>
      <button data-o="telemetrie" class="${onglet === "telemetrie" ? "actif" : ""}">Télémétrie</button>
      <button data-o="jeunes" class="${onglet === "jeunes" ? "actif" : ""}">F2 / F3</button>
    </nav>
    <div class="tableau">${tableau}</div>`;
}

// ——— Écurie : pilotes, staff, mercato, académie ———

type SousOnglet = "pilotes" | "staff" | "mercato" | "academie" | "delegation";
let sousOnglet: SousOnglet = "pilotes";
let offreCible: string | null = null;
let roleOuvert: Role | null = null;
let filtreMercato: "tous" | "libres" | "jeunes" = "tous";

function couleurAttr(v: number): string {
  return v < 8 ? "#e8312f" : v < 12 ? "#f5a623" : v < 15 ? "#d4d43a" : v < 17 ? "#7ccf55" : "#2fbf71";
}
function pastilleNote(v: number): string {
  return `<b class="note20" style="--c:${couleurAttr(v)}">${v.toFixed(1)}</b>`;
}
function texteMoral(m: number): string {
  return m >= 80 ? "Excellent" : m >= 60 ? "Bon" : m >= 40 ? "Moyen" : m >= 20 ? "Mauvais" : "Au plus bas";
}

function vueEcurie(c: Carriere): string {
  const onglets: [SousOnglet, string][] = [
    ["pilotes", "Pilotes"],
    ["staff", "Staff"],
    ["mercato", "Mercato"],
    ["academie", "Académie"],
    ["delegation", "Délégation"],
  ];
  const corps = sousOnglet === "pilotes" ? vuePilotes(c) : sousOnglet === "staff" ? vueStaff(c) : sousOnglet === "mercato" ? vueMercato(c) : sousOnglet === "academie" ? vueAcademie(c) : vueDelegation(c);
  return `
    <nav class="onglets">${onglets.map(([id, nom]) => `<button data-so="${id}" class="${sousOnglet === id ? "actif" : ""}">${nom}</button>`).join("")}</nav>
    ${offreCible ? formulaireOffre(c, offreCible) : ""}
    ${corps}`;
}

function vuePilotes(c: Carriere): string {
  return `<div class="grille-accueil">${mesPilotes(c)
    .map((id, siege) => {
      const p = c.pilotes[id];
      const ident = pil(id);
      const n = noteGlobale(p);
      const age = agePilote(c, p);
      const signe = c.precontrats.find((x) => x.remplace === id);
      const attrs = ATTRS.map((a) => `<li title="${a.aide}"><span>${a.nom}</span>${pastilleNote(p.attrs[a.id])}</li>`).join("");
      return `<section class="panneau fiche-pilote">
        <header><span class="num">${ident.numero}</span><div><b>${ident.pays} ${ident.nom}</b>
          <small>Voiture ${siege + 1} · ${age} ans · note ${n.toFixed(1)}/20${p.potentiel > n + 0.3 ? ` · potentiel ${p.potentiel.toFixed(1)}` : ""}</small></div></header>
        <div class="ligne-moral"><span>Moral : <b>${texteMoral(p.moral)}</b></span>${barre(p.moral, 0, 100, p.moral < 35 ? "#e8312f" : p.moral < 60 ? "#f5a623" : "#3cb043")}</div>
        <p class="sous">Tempérament : ${texteTemperament(id)} · Ingénieur : ${texteAlchimie(c, id)}${effetAlchimie(c, id) ? ` (${effetAlchimie(c, id) > 0 ? "+" : "−"}${Math.abs(effetAlchimie(c, id)).toFixed(2).replace(".", ",")} s/tour)` : ""}</p>
        <p class="sous">Permis : ${pointsPermis(c, id)}/12 points de pénalité${pointsPermis(c, id) >= 8 ? " ⚠️ proche de la suspension" : ""}</p>
        <p class="sous">Contrat : ${m$(p.contrat.salaire)}/an jusqu'à fin ${p.contrat.fin}${p.contrat.fin <= c.annee ? " · <b class='neg'>se termine cette saison</b>" : ""}${signe ? ` · remplacé en ${c.annee + 1} par ${pil(signe.pilote).nom}` : ""}${c.marche?.clauses[id] ? " · clause de sortie (top 4 à la trêve)" : ""}${soutienDe(c, id) ? ` · apporte ${m$(soutienDe(c, id)!.montant)}/an` : ""} · ${NOMS_AGENT[agentDe(id)].toLowerCase()}</p>
        <div class="statuts">${(Object.keys(STATUTS) as Statut[]).map((s) => `<button data-statut="${s}" data-p="${id}" class="${p.contrat.statut === s ? "actif" : ""}">${STATUTS[s]}</button>`).join("")}</div>
        <ul class="attrs">${attrs}</ul>
        <button class="btn-sec" data-offre="${id}">Prolonger le contrat</button>
      </section>`;
    })
    .join("")}</div>
    ${c.absence ? `<div class="toast">🏥 ${pil(c.absence.titulaire).nom} est absent : ${pil(c.absence.remplacant).nom} le remplace${c.absence.jusqua > c.gpIndex ? ` jusqu'au GP n°${c.absence.jusqua + 1}` : " ce week-end"}.</div>` : ""}
    <section class="panneau"><h3>Pilote de réserve <small>il remplace un titulaire malade ou blessé</small></h3>
      <p class="sous">Il doit avoir sa super licence pour courir. Sans réserviste, on appelle en urgence le meilleur pilote libre.</p>
      <div class="efforts">${[null, ...c.academie, ...Object.values(c.pilotes).filter((p) => !p.retraite && !p.contrat.ecurie && !p.academie && aLaLicence(p)).sort((a, b) => noteGlobale(b) - noteGlobale(a)).slice(0, 4).map((p) => p.id)]
        .map((id) => `<button data-reserviste="${id ?? ""}" class="${(c.reserviste ?? null) === id ? "actif" : ""}">${id ? `${pil(id).nom}${aLaLicence(c.pilotes[id]) ? "" : " ⚠️"}` : "Aucun"}</button>`)
        .join("")}</div>
      ${c.reserviste && !aLaLicence(c.pilotes[c.reserviste]) ? `<p class="sous">⚠️ ${pil(c.reserviste).nom} n'a que ${pointsSL(c.pilotes[c.reserviste])}/40 points de super licence : il ne pourra pas courir.</p>` : ""}
    </section>
    <p class="sous">Ambiance entre nos pilotes : <b>${texteTension(c)}</b>. Deux pilotes proches qui se battent en piste font monter la tension, surtout à égalité de statut.</p>
    <p class="sous">Le statut décide qui est prioritaire. Un bon pilote classé n°2 perd le moral au fil des courses. Le moral joue sur le rythme : jusqu'à 0,15 s au tour.</p>`;
}

function vueStaff(c: Carriere): string {
  const lignes = ROLES.map((r) => {
    const s = c.staff[r.id];
    const candidats = c.marcheStaff.filter((x) => x.role === r.id).sort((a, b) => b.note - a.note);
    const ouvert = roleOuvert === r.id;
    const arrive = c.staffArrivees.find((x) => x.role === r.id);
    const rivaux = ECURIES.filter((e) => e.id !== c.ecurie && c.staffRivaux[e.id]?.[r.id])
      .map((e) => ({ e, x: c.staffRivaux[e.id][r.id]! }))
      .sort((a, b) => b.x.note - a.x.note)
      .slice(0, 6);
    return `<li class="staff">
      <div class="st-ligne">
        <div><b>${r.nom}</b><small>${r.effet}</small></div>
        <div>${s ? `${s.nom} · ${s.age} ans<small>${m$(s.salaire)}/an · contrat fin ${s.fin}</small>` : "<i>poste vacant</i>"}${arrive ? `<small class="preavis">➜ ${arrive.nom} (${arrive.note}/20) arrive le ${dateCourte(arrive.arrivee)}</small>` : ""}</div>
        ${s ? pastilleNote(s.note) : ""}
        <button class="btn-dev" data-role="${r.id}">${ouvert ? "Fermer" : `Remplacer (${candidats.length})`}</button>
      </div>
      ${
        ouvert
          ? `<ul class="candidats">${
              candidats.length
                ? candidats.map((x) => `<li><span>${x.nom} · ${x.age} ans</span>${pastilleNote(x.note)}<span>${m$(x.salaire)}/an</span><button class="btn-oui" data-engager="${x.id}">Engager</button></li>`).join("")
                : "<li class='vide'>Aucun candidat libre pour l'instant, d'autres arriveront.</li>"
            }</ul>
            <h4 class="sous-titre">Chez les rivaux <small>préavis de ${PREAVIS[r.id]} mois avant de commencer</small></h4>
            <ul class="candidats">${rivaux
              .map(({ e, x }) => {
                const refuse = c.tentatives.includes(x.id);
                return `<li><span>${x.nom} <small>${e.nom}</small></span>${pastilleNote(x.note)}<span>${m$(salaireDebauche(x))}/an · ${Math.round(chanceDebauche(c, e.id) * 100)} % de chances</span>${refuse || arrive ? `<small>${refuse ? "a refusé" : "—"}</small>` : `<button class="btn-oui" data-debaucher="${e.id}:${r.id}">Débaucher</button>`}</li>`;
              })
              .join("")}</ul>`
          : ""
      }
    </li>`;
  }).join("");
  return `<section class="panneau"><h3>Le staff clé <small>${m$(salairesStaff(c))}/an, dans le plafond</small></h3>
    <p class="sous">Remplacer quelqu'un coûte la moitié de son salaire annuel en indemnité. Un candidat libre commence tout de suite ; un membre du staff débauché chez un rival doit d'abord faire son préavis (« gardening leave »). Plus ton écurie est mieux classée que la sienne, plus il a de chances d'accepter.</p>
    <ul class="liste-staff">${lignes}</ul></section>`;
}

function vueDelegation(c: Carriere): string {
  const lignes = TACHES.map((t) => {
    const force = t.id === "sponsors" && !!profil(c.ecurie).pdg;
    const on = delegue(c, t.id);
    const qui = responsable(c, t.id);
    const n = t.role !== "attache" ? c.staff[t.role]?.note : undefined;
    return `<li class="staff">
      <div class="st-ligne">
        <div><b>${t.nom}</b><small>${on ? `Délégué à ${qui}` : "Tu t'en occupes"} · ${t.aide}</small></div>
        ${n !== undefined && !force ? pastilleNote(n) : ""}
        ${force ? `<small>Géré par ${qui}</small>` : `<span class="bascule"><button data-deleguer="${t.id}:0" class="${on ? "" : "actif"}">Moi</button><button data-deleguer="${t.id}:1" class="${on ? "actif" : ""}">Déléguer</button></span>`}
      </div>
    </li>`;
  }).join("");
  const attente = (c.demandes ?? []).length;
  return `<section class="panneau"><h3>Délégation <small>confie des tâches à ton staff</small></h3>
    <p class="sous">Chacun agit selon son niveau (sa note sur 20). Pour les grosses décisions, ils te demandent ton accord dans la messagerie${attente ? ` : <b>${attente} demande${attente > 1 ? "s" : ""} en attente</b>` : ""}. Chaque mois, tu reçois un rapport de ce qu'ils ont fait.</p>
    <ul class="liste-staff">${lignes}</ul></section>`;
}

function vueMercato(c: Carriere): string {
  const eqDe = equipeDe(c);
  const miens = new Set(mesPilotes(c));
  const liste = Object.values(c.pilotes)
    .filter((p) => !p.retraite && !miens.has(p.id) && !c.academie.includes(p.id))
    .filter((p) => (filtreMercato === "libres" ? !p.contrat.ecurie : filtreMercato === "jeunes" ? agePilote(c, p) <= 21 : true))
    .sort((a, b) => noteGlobale(b) - noteGlobale(a));
  const lignes = liste
    .map((p) => {
      const ident = pil(p.id);
      const e = eqDe[p.id];
      const enAttente = c.offresPilotes.some((o) => o.pilote === p.id);
      return `<tr>
        <td><i class="trait" style="--eq:${e ? eq(e).couleur : "#555"}"></i>${ident.pays} ${ident.nom}${agentDe(p.id) !== "standard" ? ` <small class="disc">${NOMS_AGENT[agentDe(p.id)]}</small>` : ""}${soutienDe(c, p.id) ? ` <small class="pot" title="${soutienDe(c, p.id)!.source}">💰 ${m$(soutienDe(c, p.id)!.montant)}/an</small>` : ""}</td>
        <td class="disc">${e ? eq(e).nom : (serieDe(c, p.id) ?? "Libre")}${aLaLicence(p) ? "" : ` <small class="neg">SL ${pointsSL(p)}/40</small>`}</td>
        <td>${agePilote(c, p)}</td>
        <td>${pastilleNote(noteGlobale(p))}${agePilote(c, p) <= 24 ? `<small class="pot">pot. ${potentielEstime(c, p).texte}</small>` : ""}</td>
        <td class="disc">${e ? `fin ${p.contrat.fin}` : "—"}</td>
        <td>${m$(demandeSalaire(c, p))}</td>
        <td>${enAttente ? "<small>en attente</small>" : `<button class="btn-dev" data-offre="${p.id}">Offre</button>`}</td>
      </tr>`;
    })
    .join("");
  const attente = c.offresPilotes
    .map((o) => `<li>${pil(o.pilote).nom} : ${m$(o.salaire)}/an, ${o.annees} an${o.annees > 1 ? "s" : ""}${o.contre ? " · <b>contre-proposition à traiter</b>" : ` · réponse vers le ${dateCourte(o.reponseLe)}`}</li>`)
    .join("");
  const signes = c.precontrats.map((x) => `<li>${pil(x.pilote).nom} arrive en ${c.annee + 1} (remplace ${pil(x.remplace).nom})</li>`).join("");
  return `
    ${attente || signes ? `<section class="panneau"><h3>Négociations</h3><ul class="simple">${attente}${signes}</ul></section>` : ""}
    <section class="panneau">
      <h3>Pilotes <small>un pilote sous contrat ailleurs ne viendra que la saison prochaine ; il faut 40 points de super licence (SL) pour courir en F1</small></h3>
      <div class="efforts">${(["tous", "libres", "jeunes"] as const).map((f) => `<button data-filtre="${f}" class="${filtreMercato === f ? "actif" : ""}">${f === "tous" ? "Tous" : f === "libres" ? "Sans volant" : "Jeunes"}</button>`).join("")}</div>
      <div class="tableau"><table><thead><tr><th>Pilote</th><th class="disc">Écurie</th><th>Âge</th><th>Note</th><th class="disc">Contrat</th><th>Demande</th><th></th></tr></thead><tbody>${lignes}</tbody></table></div>
    </section>`;
}

function vueAcademie(c: Carriere): string {
  const ligneJeune = (p: EtatPilote, bouton: string): string => {
    const serie = serieDe(c, p.id);
    const pos = serie ? classementSerie(c, serie).findIndex((x) => x.id === p.id) + 1 : 0;
    const est = potentielEstime(c, p);
    return `<li><span>${pil(p.id).pays} <b>${pil(p.id).nom}</b> · ${agePilote(c, p)} ans<small>${serie ? `${serie}, P${pos} (${c.juniors.points[p.id] ?? 0} pts)` : "championnats régionaux"} · SL ${pointsSL(p)}/40${aLaLicence(p) ? " ✅" : ""}</small></span>
        <span>note ${pastilleNote(noteGlobale(p))} → potentiel ${est.sur ? pastilleNote(p.potentiel) : `<b class="fourchette">${est.texte}</b>`}</span>
        ${bouton}</li>`;
  };
  const miens = c.academie.map((id) => ligneJeune(c.pilotes[id], `<span><button class="btn-dev" data-offre="${id}">Promouvoir en F1</button> <button class="btn-x" data-liberer="${id}" title="Libérer">✕</button></span>`)).join("");
  const dispo = Object.values(c.pilotes)
    .filter((p) => !p.retraite && !p.contrat.ecurie && !p.academie && !p.exF1 && agePilote(c, p) <= 22)
    .sort((a, b) => potentielEstime(c, b).max + potentielEstime(c, b).min - potentielEstime(c, a).max - potentielEstime(c, a).min)
    .slice(0, 25)
    .map((p) => ligneJeune(p, `<button class="btn-dev" data-recruter="${p.id}" ${c.academie.length >= PLACES_ACADEMIE ? "disabled" : ""}>Recruter</button>`))
    .join("");
  const scout = c.staff.scout;
  const mission = c.mission
    ? `<p>🔭 ${scout?.nom ?? "Le recruteur"} observe ${c.mission.serie === "regional" ? "les championnats régionaux" : `la ${c.mission.serie}`} jusqu'au ${dateCourte(c.mission.fin)}.</p>`
    : `<div class="efforts">${(["F2", "F3", "regional"] as const).map((x) => `<button data-mission="${x}">${x === "regional" ? "Régionaux (4 sem.)" : `${x} (3 sem.)`}</button>`).join("")}</div>`;
  return `
    <section class="panneau"><h3>Recrutement <small>${scout ? `${scout.nom}, chef recruteur ${scout.note}/20` : "pas de chef recruteur"}</small></h3>
      <p class="sous">Le vrai potentiel d'un jeune est caché : on n'en voit qu'une fourchette, qui se resserre quand on l'observe. Envoie ton recruteur en mission pour mieux connaître une série, ou en championnats régionaux pour dénicher des inconnus.</p>
      ${mission}
    </section>
    <section class="panneau"><h3>Notre académie <small>${c.academie.length}/${PLACES_ACADEMIE} places · ${m$(COUT_ACADEMIE)}/an par jeune</small></h3>
      <p class="sous">Les jeunes progressent chaque semaine et courent en F2 ou F3. Pour monter en F1, il leur faut 40 points de super licence sur 3 ans (champion de F2 : 40, champion de F3 : 30, EL1 : 1 par séance). EL1 cette saison : ${c.fp1 ?? 0}/${EL1_REQUIS} séances obligatoires.</p>
      <ul class="liste-jeunes">${miens || "<li class='vide'>Aucun jeune pour l'instant.</li>"}</ul></section>
    <section class="panneau"><h3>Jeunes disponibles</h3><ul class="liste-jeunes">${dispo || "<li class='vide'>Personne pour l'instant.</li>"}</ul></section>`;
}

function formulaireOffre(c: Carriere, id: string): string {
  const p = c.pilotes[id];
  const notre = p.contrat.ecurie === c.ecurie;
  const ind = indemnite(c, p);
  const quand = notre ? "prolongation" : p.contrat.ecurie ? `arrivée en ${c.annee + 1}` : "arrivée immédiate";
  const remplace = notre
    ? ""
    : `<div class="champ"><span>Il remplace</span>${mesPilotes(c)
        .map((x, i) => `<label><input type="radio" name="o-remplace" value="${x}" ${i === 1 ? "checked" : ""}/> ${pil(x).nom}</label>`)
        .join("")}</div>`;
  return `<section class="panneau offre">
    <h3>Offre à ${pil(id).nom} <small>${quand}</small></h3>
    <p class="sous">Demande estimée : ${m$(demandeSalaire(c, p))}/an.${ind ? ` Rachat de contrat à payer : ${m$(ind)}.` : ""} Il répondra dans la semaine.</p>
    <div class="champ"><span>Salaire (M$/an)</span><input type="number" id="o-salaire" min="0.5" step="0.5" value="${demandeSalaire(c, p)}"/></div>
    <div class="champ"><span>Durée</span>${[1, 2, 3].map((n) => `<label><input type="radio" name="o-annees" value="${n}" ${n === 2 ? "checked" : ""}/> ${n} an${n > 1 ? "s" : ""}</label>`).join("")}</div>
    <div class="champ"><span>Statut</span>${(Object.keys(STATUTS) as Statut[]).map((s) => `<label><input type="radio" name="o-statut" value="${s}" ${s === p.contrat.statut || (!notre && s === "egal") ? "checked" : ""}/> ${STATUTS[s]}</label>`).join("")}</div>
    ${remplace}
    <div class="actions"><button class="btn-oui" data-envoyer="${id}">Envoyer l'offre</button><button class="btn-non" data-fermer-offre>Annuler</button></div>
  </section>`;
}

function brancherEcurie(c: Carriere): void {
  const clic = (sel: string, f: (b: HTMLElement) => void) => app.querySelectorAll<HTMLElement>(sel).forEach((b) => b.addEventListener("click", () => f(b)));
  const re = () => {
    sauver(c);
    ecranQG("ecurie");
  };
  clic("[data-so]", (b) => {
    sousOnglet = b.dataset.so as SousOnglet;
    re();
  });
  clic("[data-statut]", (b) => {
    changerStatut(c, b.dataset.p!, b.dataset.statut as Statut);
    re();
  });
  clic("[data-offre]", (b) => {
    offreCible = b.dataset.offre!;
    re();
  });
  clic("[data-fermer-offre]", () => {
    offreCible = null;
    re();
  });
  clic("[data-envoyer]", (b) => {
    const val = (name: string) => app.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value ?? null;
    const salaire = Number(app.querySelector<HTMLInputElement>("#o-salaire")!.value) || 0.5;
    const refus = faireOffre(c, b.dataset.envoyer!, Math.max(0.5, salaire), Number(val("o-annees") ?? 2), (val("o-statut") ?? "egal") as Statut, val("o-remplace"));
    toast = refus ?? "📨 Offre envoyée, réponse dans la semaine (bouton Continuer)";
    if (!refus) offreCible = null;
    re();
  });
  clic("[data-role]", (b) => {
    roleOuvert = roleOuvert === b.dataset.role ? null : (b.dataset.role as Role);
    re();
  });
  clic("[data-engager]", (b) => {
    const refus = engagerStaff(c, Number(b.dataset.engager));
    if (refus) toast = refus;
    roleOuvert = null;
    re();
  });
  clic("[data-reserviste]", (b) => {
    c.reserviste = b.dataset.reserviste || null;
    re();
  });
  clic("[data-mission]", (b) => {
    const x = b.dataset.mission as Serie | "regional";
    toast = lancerMission(c, x, x === "regional" ? 4 : 3) ?? "🔭 Mission lancée, rapport à la fin";
    re();
  });
  clic("[data-debaucher]", (b) => {
    const [e, r] = b.dataset.debaucher!.split(":");
    toast = debaucher(c, e, r as Role);
    re();
  });
  clic("[data-deleguer]", (b) => {
    const [t, v] = b.dataset.deleguer!.split(":");
    c.delegation = { ...(c.delegation ?? {}), [t as Tache]: v === "1" };
    re();
  });
  clic("[data-filtre]", (b) => {
    filtreMercato = b.dataset.filtre as typeof filtreMercato;
    re();
  });
  clic("[data-recruter]", (b) => {
    const refus = recruterJeune(c, b.dataset.recruter!);
    if (refus) toast = refus;
    re();
  });
  clic("[data-liberer]", (b) => {
    libererJeune(c, b.dataset.liberer!);
    re();
  });
}

function seriesJeunes(c: Carriere): string {
  return SERIES.map((x: Serie) => {
    const lignes = classementSerie(c, x)
      .slice(0, 12)
      .map((r, i) => `<tr class="${c.academie.includes(r.id) ? "moi" : ""}"><td>${i + 1}</td><td>${pil(r.id).pays} ${pil(r.id).nom}${c.academie.includes(r.id) ? " 🎓" : ""}</td><td class="disc">${agePilote(c, c.pilotes[r.id])} ans</td><td>${r.victoires}</td><td>${r.points}</td></tr>`)
      .join("");
    return `<h3 class="titre-serie">${x}</h3><table><thead><tr><th>#</th><th>Pilote</th><th class="disc">Âge</th><th>Vict.</th><th>Pts</th></tr></thead><tbody>${lignes}</tbody></table>`;
  }).join("") + `<p class="sous">🎓 : pilote de notre académie.</p>`;
}

function vueTelemetrie(c: Carriere): string {
  const t = c.telemetrie!;
  // 2e pilote : le liseré de l'écurie s'il se voit sur le fond sombre, sinon blanc (gris si la 1re couleur est déjà claire)
  const lum = (h: string) => {
    const n = parseInt(h.replace("#", ""), 16);
    return (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
  };
  const { couleur: c1, lisere } = eq(c.ecurie);
  const couleurs = [c1, lum(lisere) > 0.35 && lisere.toLowerCase() !== c1.toLowerCase() ? lisere : lum(c1) > 0.8 ? "#9aa3b2" : "#f1f1f6"];
  const nous = mesPilotes(c);
  const couleur = (id: string) => (nous.includes(id) ? couleurs[t.traces.filter((p) => p.nous).findIndex((p) => p.id === id)] ?? couleurs[0] : "#888");
  const usure = t.traces.filter((p) => p.nous).map((p) => `<li><b>${pil(p.id).code}</b><span>${p.arrets.length} arrêt${p.arrets.length > 1 ? "s" : ""}${p.arrets.length ? ` (tour${p.arrets.length > 1 ? "s" : ""} ${p.arrets.join(", ")})` : ""} · relais ${relais(p).map((r) => `${r.gomme} ${r.fin - r.debut + 1} t.`).join(" → ")}${p.abandon ? ` · abandon (${p.abandon})` : ""}</span></li>`).join("");
  return `<section class="panneau"><h3>Télémétrie <small>${t.gp} · temps au tour</small></h3>
      ${svgTelemetrie(t, couleur, (id) => pil(id).code)}
      <ul class="simple">${usure}</ul>
    </section>
    <section class="panneau"><h3>L'analyse du stratège</h3><ul class="simple">${analyse(t, (id) => pil(id).nom).map((x) => `<li>${x}</li>`).join("")}</ul></section>`;
}

function vuePolitique(c: Carriere): string {
  const p = c.politique;
  if (!p) return `<p class="vide">La politique de la F1 s'ouvre après le premier Grand Prix.</p>`;
  const primes = { normal: "standard", egal: "resserrées (plus équitables)", merite: "étalées (au mérite)" }[p.regles.primes];
  const fermees = [...p.renforces.map((d) => `${DOMAINES[d].nom} (règlement)`), ...p.interdits.map((d) => `${DOMAINES[d].nom} (directive, cette saison)`)];
  const attente = p.enAttente.map((id) => PROPOSITIONS.find((x) => x.id === id)!.effet);
  const vote = p.vote ? PROPOSITIONS.find((x) => x.id === p.vote!.prop)! : null;
  const prochaine = COMMISSIONS.find((g) => g >= c.gpIndex);
  const n = niveauAudace(c);
  const dom = domaineAudace(c);
  const NIVEAUX = ["Stricte", "À la limite", "Agressive"];
  const risque = ["Aucun risque de réclamation, aucun gain.", `+${BONUS_ZONE.toFixed(1).replace(".", ",")} de note voiture, risque de réclamation modéré.`, `+${(2 * BONUS_ZONE).toFixed(1).replace(".", ",")} de note voiture, risque de réclamation élevé et disqualification probable si on est pris.`][n];
  const relations = Object.entries(p.relations)
    .sort((a, b) => b[1] - a[1])
    .map(([id, v]) => `<tr><td><i class="pastille-eq" style="background:${eq(id).couleur}"></i>${eq(id).nom}${p.dettes.includes(id) ? ` <small class="disc">(on leur doit un service)</small>` : ""}</td><td>${barre(v, -50, 50, v >= 8 ? "#2fbf71" : v > -8 ? "#d4d43a" : "#e8312f")}</td><td>${texteRelation(v)}</td></tr>`)
    .join("");
  const sanctions = resumeSanctions(c);
  const affaires = (c.enquetes?.historique ?? []).slice(0, 8).map((h) => `<li><b>${h.annee}</b> · ${h.texte}</li>`).join("");
  const histo = p.historique.slice(0, 12).map((h) => `<li><b>${h.annee}</b> · ${h.texte}</li>`).join("");
  return `
    <section class="panneau"><h3>Règlement en vigueur</h3>
      <p>Plafond budgétaire : <b>${plafond(c)} M$</b> · Primes de la F1 : <b>${primes}</b></p>
      <p class="sous">Zones grises fermées : ${fermees.length ? fermees.join(", ") : "aucune"}.</p>
      ${attente.length ? `<p class="sous">Adopté, en vigueur la saison prochaine : ${attente.join(" ; ")}.</p>` : ""}
    </section>
    <section class="panneau"><h3>Commission F1</h3>
      ${vote ? `<p>Vote en cours : <b>${vote.titre}</b>${p.vote!.choix ? ` · notre vote : ${p.vote!.choix === "abst" ? "abstention" : p.vote!.choix}${p.vote!.campagne ? " (campagne en cours)" : ""}` : " · à voter dans la messagerie"}</p>` : `<p class="sous">${prochaine !== undefined ? `Prochaine réunion après le ${prochaine}ᵉ Grand Prix.` : "Plus de réunion cette saison."} Trois votes par saison : la FIA, la F1 et au moins 6 écuries sur 11.</p>`}
    </section>
    <section class="panneau"><h3>Notre lecture du règlement <small>${dom ? DOMAINES[dom].nom : "aucune zone grise exploitée"}</small></h3>
      <div class="efforts">${NIVEAUX.map((x, i) => `<button data-audace="${i}" class="${n === i ? "actif" : ""}">${x}</button>`).join("")}</div>
      <p class="sous">${risque} Chaque cran coûte 2 M$ de développement (dans le plafond). Une directive technique peut tout effacer.</p>
    </section>
    <section class="panneau"><h3>Relations avec les autres écuries</h3>
      <table><tbody>${relations}</tbody></table>
      <p class="sous">Elles pèsent sur les votes et sur le risque de réclamations contre nous. On se souvient des votes, des réclamations et des services rendus.</p>
    </section>
    <section class="panneau"><h3>Enquêtes et sanctions de la FIA</h3>
      ${sanctions.length ? `<ul>${sanctions.map((s) => `<li>${s}</li>`).join("")}</ul>` : `<p class="vide">Aucune sanction en cours.</p>`}
      ${affaires ? `<ul class="sous">${affaires}</ul>` : ""}
      <p class="sous">Le plafond de chaque saison est audité l'hiver suivant : moins de 5 % de dépassement, c'est mineur (amende, soufflerie −10 %) ; au-delà, c'est majeur (amende lourde, soufflerie −20 %, points retirés).</p>
    </section>
    <section class="panneau"><h3>Historique</h3>${histo ?`<ul>${histo}</ul>` : `<p class="vide">Rien pour l'instant.</p>`}</section>`;
}

function paddock(c: Carriere): string {
  const lignes = ECURIES.map((e) => {
    const p = profil(e.id);
    const tp = c.directeurs[e.id]?.nom ?? p.tp;
    const moi = e.id === c.ecurie && !c.licencie;
    const dt = moi ? c.staff.dt?.nom : c.staffRivaux[e.id]?.dt?.nom;
    return `<tr class="${moi ? "moi" : ""}"><td><i class="pastille-eq" style="background:${e.couleur}"></i>${e.nom}${exNom(c, e.id) ? `<small class="disc">ex-${exNom(c, e.id)}</small>` : ""}</td>
      <td data-l="Patron">${p.patron}<small class="disc">${p.titrePatron}</small></td>
      <td data-l="Team principal">${moi ? `${c.joueur.pays} <b>${c.joueur.nom}</b>${c.joueur.nom === "Toi" ? "" : " (toi)"}` : tp}${p.pdg && p.pdg !== tp ? `<small class="disc">sous ${p.pdg}</small>` : ""}</td>
      <td class="disc" data-l="Dir. technique">${dt ?? "—"}</td><td class="disc" data-l="Moteur">${e.moteur}</td></tr>`;
  }).join("");
  return `<table class="paddock"><thead><tr><th>Écurie</th><th>Patron</th><th>Team principal</th><th class="disc">Dir. technique</th><th class="disc">Moteur</th></tr></thead><tbody>${lignes}</tbody></table>
    <p class="sous">${c.tpLibres.length ? `Sans poste : ${c.tpLibres.join(", ")}.` : ""} Base de données : ${c.base}.</p>
    <section class="panneau"><h3>Motoristes</h3><ul class="simple">${lignesMotoristes(c).map((x) => `<li>${x}</li>`).join("")}</ul></section>
    ${c.paddock?.chronique.length ? `<section class="panneau"><h3>Chronique du paddock</h3><ul class="simple">${c.paddock.chronique.slice(0, 15).map((h) => `<li><b>${h.annee}</b> · ${h.texte}</li>`).join("")}</ul></section>` : ""}`;
}

function historique(c: Carriere): string {
  // Saison terminée mais pas encore close : ses titres comptent déjà à l'écran.
  const finie = saisonFinie(c);
  const st = {
    ...c.stats,
    saisons: c.stats.saisons + (finie ? 1 : 0),
    titresPilotes: c.stats.titresPilotes + (finie && classementPilotes(c)[0]?.ecurie === c.ecurie ? 1 : 0),
    titresConstructeurs: c.stats.titresConstructeurs + (finie && classementEcuries(c)[0]?.ecurie === c.ecurie ? 1 : 0),
  };
  const saisons = c.palmares
    .map((s) => `<tr><td>${s.annee}</td><td>${pil(s.champion).pays} ${pil(s.champion).nom}</td><td class="disc">${eq(s.championEcurie).nom}</td><td>P${s.rangEcurie} · ${s.pointsEcurie} pts${s.doc ? ` <button class="btn-dev" data-doc="${s.annee}" title="Le documentaire">🎬</button>` : ""}</td></tr>`)
    .join("");
  return `<div class="stats-carriere">
      ${[["Saisons", st.saisons], ["Courses", st.courses], ["Victoires", st.victoires], ["Podiums", st.podiums], ["Poles", st.poles], ["Points", st.points], ["Titres pilotes", st.titresPilotes], ["Titres constructeurs", st.titresConstructeurs]]
        .map(([n, v]) => `<div><b>${v}</b><small>${n}</small></div>`)
        .join("")}
    </div>
    ${c.records ? `<h3 class="titre-serie">Records de la F1</h3><table class="records"><thead><tr><th>Record</th><th>Valeur</th><th>Détenteur</th></tr></thead><tbody>${Object.values(c.records.liste).map((r) => `<tr class="${r.annee >= 2026 ? "moi" : ""}"><td>${r.titre}</td><td><b>${r.valeur}</b> ${r.unite}</td><td>${r.detenteur} <small class="disc">${r.annee}</small></td></tr>`).join("")}</tbody></table>` : ""}
    <h3 class="titre-serie">Hall of Fame des directeurs d'écurie</h3><table><thead><tr><th>#</th><th>Directeur</th><th>Constructeurs</th><th>Pilotes</th></tr></thead><tbody>${hallOfFame(c, st).map((l, i) => `<tr class="${l.moi ? "moi" : ""}"><td>${i + 1}</td><td>${l.nom} <small class="disc">${l.ecurie}, ${l.periode}</small></td><td><b>${l.constructeurs}</b></td><td>${l.pilotes}</td></tr>`).join("")}</tbody></table>
    <p class="sous">Titres remportés pendant leur mandat de team principal. Les records battus pendant ta carrière sont surlignés.</p>
    <h3 class="titre-serie">Palmarès</h3>
    <table><thead><tr><th>Année</th><th>Champion du monde</th><th class="disc">Constructeurs</th><th>Nous</th></tr></thead><tbody>${saisons || `<tr><td colspan="4" class="vide">Aucune saison terminée pour l'instant.</td></tr>`}</tbody></table>`;
}

// ——— Interactions des vues ———

function brancherVue(c: Carriere): void {
  const clic = (sel: string, f: (b: HTMLElement) => void) => app.querySelectorAll<HTMLElement>(sel).forEach((b) => b.addEventListener("click", () => f(b)));
  clic('[data-act="suivante"]', () => {
    saisonSuivante(c);
    we = null;
    ecranQG("messages");
  });
  clic('[data-act="weekend"]', () => lancerWeekEnd());
  clic('[data-act="doc"]', () => ecranDocumentaire(c.annee, genererDocumentaire(c)));
  clic("[data-doc]", (b) => {
    const s = c.palmares.find((x) => x.annee === Number(b.dataset.doc));
    if (s?.doc) ecranDocumentaire(s.annee, s.doc);
  });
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
    if (b.dataset.action!.startsWith("poste:")) we = null;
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
  clic("[data-pack]", () => {
    toast = acheterPack(c);
    sauver(c);
    ecranQG("usine");
  });
  clic("[data-chantier]", (b) => {
    const refus = lancerChantier(c, b.dataset.chantier as Installation);
    if (refus) toast = refus;
    sauver(c);
    ecranQG("usine");
  });
  clic("[data-audace]", (b) => {
    toast = changerAudace(c, Number(b.dataset.audace));
    sauver(c);
    ecranQG("classements");
  });
  clic("[data-o]", (b) => {
    onglet = b.dataset.o as typeof onglet;
    ecranQG("classements");
  });
}

// ——— Conférences de presse ———

function ecranPresse(titre: string, questions: Question[], suite: () => void): void {
  stopAnimation();
  const c = carriere!;
  let i = 0;
  const titres: string[] = [];
  const rendre = (): void => {
    if (i >= questions.length) {
      revueDePresse(c, titres);
      sauver(c);
      suite();
      return;
    }
    const q = questions[i];
    app.innerHTML = `
      <section class="presse" style="--eq:${eq(c.ecurie).couleur}">
        <header class="bandeau"><div><h1>🎤 ${titre}</h1><p>Question ${i + 1} sur ${questions.length}</p></div></header>
        <div class="question"><small>${q.journaliste}</small><p>« ${q.texte} »</p></div>
        <div class="reponses">${q.reponses.map((r, k) => `<button data-r="${k}">${r.texte}</button>`).join("")}</div>
        <button class="btn-lien" data-passer>Laisser l'attaché de presse répondre à ma place</button>
      </section>`;
    app.querySelectorAll<HTMLButtonElement>("[data-r]").forEach((b) =>
      b.addEventListener("click", () => {
        const r = q.reponses[Number(b.dataset.r)];
        appliquerReponse(c, r);
        titres.push(r.titre);
        i++;
        rendre();
      }),
    );
    app.querySelector("[data-passer]")!.addEventListener("click", () => {
      i = questions.length;
      rendre();
    });
    window.scrollTo(0, 0);
  };
  rendre();
  chapitre(c, "presse", { fin: () => sauver(c) });
}

function lancerWeekEnd(): void {
  const c = carriere!;
  const w = preparerWeekEnd(c);
  if (w.presse) return w.essaisFaits ? ecranQualifs() : ecranEssais();
  w.presse = true;
  const suite = delegue(c, "weekend") ? weekEndDelegue : ecranEssais;
  if (delegue(c, "presse")) return suite();
  ecranPresse("Conférence d'avant-course", questionsAvantGP(c), suite);
}

// Le stratège gère essais et qualifs : on arrive directement sur la grille.
function weekEndDelegue(): void {
  const c = carriere!;
  const w = preparerWeekEnd(c);
  const sprint = SPRINTS.has(w.gp.id);
  w.essais = Object.fromEntries(mesPilotes(c).map((id, i) => [id, programmeAuto(w.gp.usure, sprint, i)]));
  const debutants = candidatsEL1(c);
  if (!sprint && debutants.length && [2, 6, 11, 15].includes(c.gpIndex)) {
    const id = mesPilotes(c)[c.gpIndex % 2];
    w.rookies = { [id]: debutants[0] };
    rouleEL1(c, debutants[0]);
  }
  w.essaisFaits = true;
  w.opts = optionsWeekEnd(c, w);
  const prudent = (c.staff.stratege?.note ?? 10) < 13;
  for (const id of mesPilotes(c)) w.risques[id] = prudent || noteGlobale(c.pilotes[id]) >= 15 ? 0 : 1;
  while (w.seance < 3) lancerSeance(c, w);
  toast = `🧠 ${c.staff.stratege?.nom ?? "Le stratège"} a géré les essais et les qualifications.`;
  ecranGrille();
}

// ——— Essais libres ———

type Programme = "reglages" | "qualif" | "relais";
const PROGRAMMES: Record<Programme, { nom: string; aide: string }> = {
  reglages: { nom: "Réglages course", aide: "la voiture va plus vite le dimanche" },
  qualif: { nom: "Simulation de qualif", aide: "on gagne du temps sur un tour en qualif" },
  relais: { nom: "Longs relais", aide: "on use moins les pneus, et on sait combien de tours ils tiennent" },
};

function noteInge(c: Carriere, id: string): number {
  return c.staff[mesPilotes(c).indexOf(id) === 0 ? "inge1" : "inge2"]?.note ?? 10;
}

function optionsWeekEnd(c: Carriere, w: WeekEnd): OptionsCourse {
  const o = optionsCourse(c, w.gp);
  if (!w.essaisFaits || !w.essais) return o;
  for (const [id, prog] of Object.entries(w.essais)) {
    const p = o.pilotes?.[id];
    if (!p) continue;
    const k = (0.6 + noteInge(c, id) / 25) * (w.rookies?.[id] ? 0.6 : 1);
    if (prog === "reglages") p.bonus -= 0.12 * k;
    if (prog === "qualif") p.bonusQualif = -0.15 * k;
    if (prog === "relais") p.usure = 0.92;
  }
  return o;
}

function toursAvantUsure(c: Carriere, w: WeekEnd, g: Gomme): number {
  const pneus = mesPilotes(c).reduce((s, id) => s + c.pilotes[id].attrs.pneus * 5, 0) / 2;
  return Math.round(0.75 / (GOMMES[g].usure * w.gp.usure * (1 + (75 - pneus) / 150) * 0.92));
}

function ecranEssais(): void {
  stopAnimation();
  const c = carriere!;
  const w = preparerWeekEnd(c);
  const essais: Record<string, Programme> = (w.essais ??= Object.fromEntries(mesPilotes(c).map((id) => [id, "reglages" as Programme])));
  const sprint = SPRINTS.has(w.gp.id);
  const debutants = candidatsEL1(c);
  w.rookies ??= {};
  const choix = mesPilotes(c)
    .map(
      (id) => `<div class="choix-pneu" data-p="${id}"><span><b>${pil(id).code}</b></span>
        ${(Object.keys(PROGRAMMES) as Programme[]).map((p) => `<button data-prog="${p}" class="${essais[id] === p ? "actif" : ""}" title="${PROGRAMMES[p].aide}">${PROGRAMMES[p].nom}</button>`).join("")}
        ${mesPilotes(c).indexOf(id) < debutants.length && !w.essaisFaits && !sprint ? `<label class="el1"><input type="checkbox" data-el1="${id}" ${w.rookies![id] ? "checked" : ""} /> EL1 : confier la voiture à ${pil(debutants[mesPilotes(c).indexOf(id) % debutants.length]).nom}</label>` : w.rookies![id] ? `<small>EL1 : ${pil(w.rookies![id]).nom}</small>` : ""}</div>`,
    )
    .join("");
  const bilan = w.essaisFaits
    ? `<section class="depart"><h3>Ce que disent les ingénieurs</h3><ul class="simple">${mesPilotes(c)
        .map((id) => {
          const k = 0.6 + noteInge(c, id) / 25;
          const p = essais[id];
          return `<li>${pil(id).nom} <b>${p === "reglages" ? `−${(0.12 * k).toFixed(2)} s/tour en course` : p === "qualif" ? `−${(0.15 * k).toFixed(2)} s en qualif` : "−8 % d'usure des pneus"}</b></li>`;
        })
        .join("")}</ul>
        ${Object.values(essais).includes("relais") ? `<p class="sous">Durée de vie estimée des pneus ici : ${SECS.map((g) => `${pastille(g)} ~${toursAvantUsure(c, w, g)} tours`).join(" · ")} (sur ${w.gp.tours} tours).</p>` : ""}
        <button class="btn-go" data-act="qualifs">Qualifications ▶</button></section>`
    : `<button class="btn-go" data-act="lancer">Lancer les essais ▶</button>`;
  app.innerHTML = `
    <section class="qualifs" style="--eq:${eq(c.ecurie).couleur}">
      <header class="bandeau photo" style="${fond("garage")}"><div><h1>${w.gp.pays} Essais libres</h1><p class="sous">Débutants en EL1 cette saison : ${c.fp1 ?? 0}/${EL1_REQUIS} (obligatoire, 2 par voiture)</p><p>${w.gp.nom}${sprint ? " · week-end SPRINT" : ""} · ${w.prevision}</p></div></header>
      <section class="depart">
        <h3>Programme de chaque pilote</h3>
        <p class="sous">Réglages course : plus rapide le dimanche. Simulation de qualif : plus rapide sur un tour. Longs relais : moins d'usure, et on connaît la durée de vie des pneus. Un bon ingénieur de course rend chaque programme plus efficace.</p>
        ${choix}
      </section>
      ${bilan}
    </section>`;
  app.querySelectorAll<HTMLElement>(".choix-pneu").forEach((d) =>
    d.querySelectorAll<HTMLButtonElement>("[data-prog]").forEach((b) =>
      b.addEventListener("click", () => {
        essais[d.dataset.p!] = b.dataset.prog as Programme;
        if (w.essaisFaits) w.opts = optionsWeekEnd(c, w);
        ecranEssais();
      }),
    ),
  );
  app.querySelectorAll<HTMLInputElement>("[data-el1]").forEach((cb) =>
    cb.addEventListener("change", () => {
      const id = cb.dataset.el1!;
      if (cb.checked) w.rookies![id] = debutants[mesPilotes(c).indexOf(id) % debutants.length];
      else delete w.rookies![id];
    }),
  );
  app.querySelector('[data-act="lancer"]')?.addEventListener("click", () => {
    for (const j of Object.values(w.rookies ?? {})) rouleEL1(c, j);
    w.essaisFaits = true;
    w.opts = optionsWeekEnd(c, w);
    ecranEssais();
  });
  app.querySelector('[data-act="qualifs"]')?.addEventListener("click", ecranQualifs);
  window.scrollTo(0, 0);
  chapitre(c, "essais", { fin: () => sauver(c) });
}

// ——— Qualifications : Q1, Q2, Q3 ———

const SEANCES = [
  { nom: "Q1", garde: 16 },
  { nom: "Q2", garde: 10 },
  { nom: "Q3", garde: 0 },
];
const RISQUES: [number, string, string][] = [
  [-1, "Prudent", "peu de risque de faute"],
  [0, "Normal", ""],
  [1, "À la limite", "+0,12 s mais 3× plus de fautes"],
];

function lancerSeance(c: Carriere, w: WeekEnd): void {
  const n = w.seance;
  const mouille = (w.meteo[1] ?? 0) > 0;
  const participants = n === 0 ? Object.keys(equipeDe(c)) : w.enLice;
  const pilotes = { ...w.opts.pilotes };
  for (const id of mesPilotes(c)) if (pilotes[id]) pilotes[id] = { ...pilotes[id], risque: w.risques[id] ?? 0 };
  const res = qualifier(w.gp, creerRng(graineGP(c, 20 + n)), mouille, { ...w.opts, pilotes, participants });
  w.sessions[n] = res;
  w.enLice = SEANCES[n].garde ? res.slice(0, SEANCES[n].garde).map((r) => r.pilote) : [];
  w.seance = n + 1;
  if (w.seance === 3) {
    w.qualifBrut = [...w.sessions[2], ...w.sessions[1].slice(10), ...w.sessions[0].slice(16)];
    appliquerGrille(c, w);
  }
}

// Pénalités de grille (moteurs) appliquées à l'ordre des qualifs.
function appliquerGrille(c: Carriere, w: WeekEnd): void {
  if (!w.qualifBrut) return;
  const g = grilleAvecPenalites(c, w.qualifBrut.map((q) => q.pilote), changementsMoteur(c, w.moteurs ?? {}));
  w.qualif = g.ordre.map((id) => w.qualifBrut!.find((q) => q.pilote === id)!);
  w.notesGrille = g.notes;
}

function ecranQualifs(): void {
  stopAnimation();
  const c = carriere!;
  const w = preparerWeekEnd(c);
  if (w.seance >= 3) return ecranGrille();
  const miens = mesPilotes(c);
  const n = w.seance;
  const derniere = n > 0 ? w.sessions[n - 1] : [];
  const elimines = n >= 2 ? [...w.sessions[1].slice(10), ...w.sessions[0].slice(16)] : n === 1 ? w.sessions[0].slice(16) : [];
  const ordre = n === 0 ? Object.keys(equipeDe(c)).map((pilote) => ({ pilote, temps: 0 })) : [...derniere.slice(0, SEANCES[n - 1].garde || 99), ...elimines];
  const ref = ordre[0]?.temps ?? 0;
  const lignes = ordre
    .map((q, i) => {
      const e = eq(equipeDe(c)[q.pilote]);
      const out = n > 0 && i >= SEANCES[n - 1].garde;
      return `<tr class="${miens.includes(q.pilote) ? "moi" : ""} ${out ? "elimine" : ""}${n > 0 && i === SEANCES[n - 1].garde ? " coupe" : ""}"><td>${i + 1}</td><td><i class="trait" style="--eq:${e.couleur}"></i>${pil(q.pilote).code} <span class="disc">${pil(q.pilote).nom}</span></td><td>${q.temps ? (i === 0 ? formatTour(q.temps) : `+${(q.temps - ref).toFixed(3)}`) : "—"}</td></tr>`;
    })
    .join("");
  const enLice = n === 0 ? miens : miens.filter((id) => w.enLice.includes(id));
  const choixRisque = enLice
    .map(
      (id) => `<div class="choix-pneu" data-p="${id}"><span><b>${pil(id).code}</b></span>
        ${RISQUES.map(([r, nom, aide]) => `<button data-risque="${r}" class="${(w.risques[id] ?? 0) === r ? "actif" : ""}" title="${aide}">${nom}</button>`).join("")}</div>`,
    )
    .join("");
  app.innerHTML = `
    <section class="qualifs" style="--eq:${eq(c.ecurie).couleur}">
      <header class="bandeau photo" style="${fond("garage")}"><div><h1>${w.gp.pays} Qualifications · ${SEANCES[n].nom}</h1><p>${w.gp.nom}${(w.meteo[1] ?? 0) > 0 ? " · piste mouillée 🌧️" : ""} · ${n === 0 ? "les 6 derniers sont éliminés" : n === 1 ? "encore 6 éliminés" : "les 10 meilleurs se battent pour la pole"}</p></div></header>
      <section class="depart">
        ${enLice.length ? `<h3>Prise de risque en ${SEANCES[n].nom}</h3><p class="sous">« À la limite » fait gagner un peu plus d'un dixième, mais une faute coûte la séance.</p>${choixRisque}` : `<h3>Nos deux pilotes sont éliminés</h3>`}
        <button class="btn-go" data-act="seance">Lancer la ${SEANCES[n].nom} ▶</button>
        <button class="btn-sec" data-act="tout">Simuler toutes les qualifs ⏭</button>
      </section>
      <div class="tableau"><table><thead><tr><th>#</th><th>Pilote</th><th>Temps</th></tr></thead><tbody>${lignes}</tbody></table></div>
    </section>`;
  app.querySelectorAll<HTMLElement>(".choix-pneu").forEach((d) =>
    d.querySelectorAll<HTMLButtonElement>("[data-risque]").forEach((b) =>
      b.addEventListener("click", () => {
        w.risques[d.dataset.p!] = Number(b.dataset.risque);
        ecranQualifs();
      }),
    ),
  );
  app.querySelector('[data-act="seance"]')!.addEventListener("click", () => {
    lancerSeance(c, w);
    ecranQualifs();
  });
  app.querySelector('[data-act="tout"]')!.addEventListener("click", () => {
    while (w.seance < 3) lancerSeance(c, w);
    ecranQualifs();
  });
  window.scrollTo(0, 0);
  chapitre(c, "qualifs", { fin: () => sauver(c) });
}

// ——— Grille de départ et pneus ———

function ecranGrille(): void {
  const c = carriere!;
  const w = preparerWeekEnd(c);
  const mouille = (w.meteo[1] ?? 0) > 0;
  const pole = w.qualif[0].temps;
  const miens = mesPilotes(c);
  const sprint = SPRINTS.has(w.gp.id) && !w.sprintLignes;
  const choix: Gomme[] = mouille ? ["I", "W"] : SECS;
  for (const id of miens) if (!w.gommes[id] || !choix.includes(w.gommes[id])) w.gommes[id] = mouille ? (w.meteo[1] === 2 ? "W" : "I") : sprint ? "S" : "M";

  const lignes = w.qualif
    .map((q, i) => {
      const p = pil(q.pilote);
      const e = eq(equipeDe(c)[q.pilote]);
      const sep = i === 10 || i === 16 ? ' class="coupe"' : "";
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
      <header class="bandeau photo" style="${fond("garage")}"><div><h1>${w.gp.pays} Grille de départ${sprint ? " du sprint" : ""}</h1><p>${w.gp.nom}${mouille ? " · piste mouillée 🌧️" : ""}${sprint ? ` · sprint de ${Math.ceil(w.gp.tours / 3)} tours, points aux 8 premiers` : ""}</p></div></header>
      <section class="depart">
        <h3>Pneus de départ</h3>
        <p class="sous">${mouille ? "La piste est mouillée : intermédiaires ou pneus pluie." : sprint ? "Course courte, pas d'arrêt obligatoire : les tendres sont souvent le bon choix." : "Tendres = rapides mais s'usent vite. Durs = lents mais endurants. Sur piste sèche, il faut utiliser au moins 2 types de pneus secs pendant la course."}</p>
        ${choixPneus}
        <h3>Moteurs <small>${UNITES_SAISON} unités par pilote et par saison</small></h3>
        <p class="sous">Un moteur s'use : au-delà de 6 courses, il casse de plus en plus souvent. Monter une unité au-delà de la ${UNITES_SAISON}e coûte des places sur la grille (10, puis 5).</p>
        ${miens
          .map((id) => {
            const u = unite(c, id);
            const neuf = !!w.moteurs?.[id] || u.casse;
            const pen = placesPenalite(u);
            const verrou = u.casse || !!w.sprintLignes;
            return `<div class="choix-pneu"><span><b>${pil(id).code}</b> unité ${u.n}/${UNITES_SAISON} · ${u.usure.toFixed(u.usure % 1 ? 1 : 0)} course${u.usure > 1 ? "s" : ""}${u.usure >= 6 ? " ⚠️" : ""}</span>
              ${u.casse ? `<small class="neg">moteur cassé : unité neuve obligatoire${pen ? `, ${pen} places de pénalité` : ""}</small>` : `<button data-moteur="${id}" class="${neuf ? "actif" : ""}" ${verrou ? "disabled" : ""}>${neuf ? "✔ Moteur neuf" : "Monter un moteur neuf"}${pen ? ` (−${pen} places)` : ""}</button>`}</div>`;
          })
          .join("")}
        ${w.notesGrille?.length ? `<p class="sous">🚨 Pénalités de grille : ${w.notesGrille.join(" · ")}</p>` : ""}
        <p class="meteo-rappel">${w.prevision}</p>
        <button class="btn-go" data-act="depart">🚦 ${sprint ? "Départ du sprint" : "Départ !"}</button>
        <button class="btn-sec" data-act="qg">← QG</button>
      </section>
      <div class="tableau"><table><thead><tr><th>#</th><th>Pilote</th><th class="disc">Séance</th><th>Temps</th></tr></thead><tbody>${lignes}</tbody></table></div>
    </section>`;

  app.querySelectorAll<HTMLElement>(".choix-pneu[data-p]").forEach((d) =>
    d.querySelectorAll<HTMLButtonElement>("button[data-g]").forEach((b) =>
      b.addEventListener("click", () => {
        w.gommes[d.dataset.p!] = b.dataset.g as Gomme;
        d.querySelectorAll("button").forEach((x) => x.classList.toggle("actif", x === b));
      }),
    ),
  );
  app.querySelectorAll<HTMLButtonElement>("[data-moteur]").forEach((b) =>
    b.addEventListener("click", () => {
      const id = b.dataset.moteur!;
      w.moteurs = { ...(w.moteurs ?? {}), [id]: !w.moteurs?.[id] };
      appliquerGrille(c, w);
      ecranGrille();
    }),
  );
  app.querySelector('[data-act="depart"]')!.addEventListener("click", () => ecranCourse(sprint));
  app.querySelector('[data-act="qg"]')!.addEventListener("click", () => ecranQG());
  window.scrollTo(0, 0);
  chapitre(c, "grille", { fin: () => sauver(c) });
}

// ——— Course ———

// 0.1 = « Direct » : la course se regarde comme à la télé (caméras TV/hélico).
const VITESSES = [0, 0.1, 1, 2, 4, 10];
const SEC_PAR_TOUR: Record<number, number> = { 0.1: 30, 1: 4, 2: 2, 4: 1, 10: 0.4 };

function ecranCourse(sprint = false): void {
  const c = carriere!;
  const w = we!;
  const miens = mesPilotes(c);
  const gpCourse = sprint ? { ...w.gp, tours: Math.ceil(w.gp.tours / 3) } : w.gp;
  const course = creerCourse(gpCourse, w.qualif.map((q) => q.pilote), miens, w.gommes, w.meteo, graineGP(c, sprint ? 4 : 3), { ...w.opts, sprint });
  const tr = trace(w.gp.id);
  let vitesse = 0.1;
  let reprise = 0.1; // vitesse à reprendre après une pause safety car
  let vu = 0; // événements déjà traités
  let dernierMaj = 0;

  app.innerHTML = `
    <section class="course" style="--eq:${eq(c.ecurie).couleur}">
      <header class="barre-course">
        <span class="bc-gp">${w.gp.pays} <span class="disc">${w.gp.lieu}</span>${sprint ? " · SPRINT" : ""}</span>
        <span class="bc-tour" id="c-tour"></span>
        <span id="c-meteo"></span>
        <span class="bc-drapeau" id="c-drapeau"></span>
        <button class="btn-cam" id="camera"></button>
        <span class="vitesses">${VITESSES.map((v) => `<button data-v="${v}"${v === 0.1 ? ' title="Vitesse réelle de retransmission, pour les caméras TV et hélico"' : ""}>${v === 0 ? "⏸" : v === 0.1 ? "🎥 Direct" : `×${v}`}</button>`).join("")}<button data-v="fin" title="L'ingénieur finit la course">⏭</button></span>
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
                <button data-mom title="Énergie électrique en plus pour la prochaine tentative de dépassement (vide 20 % de batterie)">⚡ Mode dépassement</button>
                <button data-ceder>Laisser passer l'équipier</button>
                <label><input type="checkbox" data-auto ${delegue(c, "weekend") ? "checked" : ""} /> Ingénieur auto</label></div>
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
  if (delegue(c, "weekend")) for (const id of miens) voiture(id).auto = true;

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
    if (cible.closest("[data-mom]")) v.depassement = !v.depassement;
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
    vitesse = reprise;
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
      pp.querySelector(".pp-infos")!.textContent = `🔋 ${Math.round(v.batterie * 100)} % · dernier tour ${v.dernierTour ? formatTour(v.dernierTour) : "—"} · ${v.arrets} arrêt${v.arrets > 1 ? "s" : ""}${v.penalites ? ` · +${v.penalites} s de pénalité` : ""}${v.bloque ? " · coincé derrière" : ""} · trains neufs ${SECS.map((g) => `${GOMMES[g].court}${v.jeux[g]}`).join(" ")}`;
      pp.querySelector<HTMLButtonElement>("[data-mom]")!.classList.toggle("actif", v.depassement);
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
        // PIT tant que la voiture est dans la voie des stands (début du tour avec arrêt)
        const dansLaVoie = v.auStand && progression(v, course.horloge) < ((v.perteStand ?? 0) + 0.09 * (v.fin - v.debut)) / (v.fin - v.debut);
        const etat = dansLaVoie ? '<span class="pit">PIT</span>' : pastille(v.gomme);
        return `<li data-p="${v.pilote}" class="${moi}${v.abandon ? " ab" : ""}${v.pilote === suivie ? " suivie" : ""}"><span class="pos">${v.abandon ? "–" : i + 1}</span><i class="trait" style="--eq:${e.couleur}"></i><span class="code">${p.code}</span><span class="ecart">${ecartAuLeader(course, v, leader)}</span>${v.abandon ? "" : etat}</li>`;
      })
      .join("");
    const fil = course.evenements.slice(-30).reverse();
    app.querySelector("#fil")!.innerHTML = fil
      .map((ev) => `<li class="${ev.type}${ev.joueur ? " moi" : ""}"><span class="t">T${ev.tour}</span>${ev.texte}</li>`)
      .join("");
    majPanneaux();
  }

  const scene = nouvelleScene();
  let camera: Camera = (localStorage.getItem("ecurie-f1-camera") as Camera) || "tv";
  let suivie = miens[0];
  const NOMS_CAM: Record<Camera, string> = { tv: "🎥 Caméra TV", helico: "🚁 Hélico", circuit: "🗺️ Circuit" };
  const btnCam = app.querySelector<HTMLButtonElement>("#camera")!;
  btnCam.textContent = NOMS_CAM[camera];
  btnCam.addEventListener("click", () => {
    camera = camera === "tv" ? "helico" : camera === "helico" ? "circuit" : "tv";
    localStorage.setItem("ecurie-f1-camera", camera);
    btnCam.textContent = NOMS_CAM[camera];
  });
  app.querySelector("#live")!.addEventListener("click", (ev) => {
    const li = (ev.target as HTMLElement).closest<HTMLElement>("li[data-p]");
    if (!li) return;
    suivie = li.dataset.p!;
    if (camera === "circuit") {
      camera = "tv";
      btnCam.textContent = NOMS_CAM[camera];
    }
    majInfos();
  });

  const garages = ECURIES.map((e) => e.couleur);
  function dessiner(dt: number): void {
    const dpr = window.devicePixelRatio || 1;
    const lw = canvas.clientWidth;
    const lh = canvas.clientHeight;
    if (canvas.width !== Math.round(lw * dpr) || canvas.height !== Math.round(lh * dpr)) {
      canvas.width = Math.round(lw * dpr);
      canvas.height = Math.round(lh * dpr);
    }
    const n = Math.min(course.gp.tours, course.tourLeader + 1);
    const m = course.meteo[n] ?? 0;
    const sv = voiture(suivie);
    if (sv && (sv.abandon || sv.arrivee !== null)) suivie = classementLive(course).find((v) => !v.abandon && v.arrivee === null)?.pilote ?? suivie;
    const autos = course.voitures
      .filter((v) => !v.abandon && v.arrivee === null)
      .map((v) => {
        const e = eq(v.ecurie);
        const f = progression(v, course.horloge);
        return { id: v.pilote, f, couleur: e.couleur, lisere: e.lisere, gomme: GOMMES[v.gomme].couleur, joueur: v.joueur, stand: v.auStand ? { perte: v.perteStand ?? 0, duree: v.fin - v.debut, box: Math.max(0, ECURIES.findIndex((x) => x.id === v.ecurie)) } : null, code: pil(v.pilote).code };
      });
    // au-delà du direct, les voitures vont trop vite pour une caméra embarquée
    const vueCam: Camera = vitesse >= 1 ? "circuit" : camera;
    btnCam.classList.toggle("auto", vueCam !== camera);
    btnCam.title = vueCam !== camera ? "En accéléré, vue circuit automatique : repasse en 🎥 Direct pour la caméra" : "Changer de caméra";
    dessinerCourse(ctx, lw, lh, dpr, tr, autos, { camera: vueCam, cible: suivie, mouille: m > 0, pluieForte: m === 2, securite: course.sc?.type === "SC" ? classementLive(course).find((v) => !v.abandon && v.arrivee === null)?.pilote : null, garages }, scene, dt);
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
        if (vitesse) reprise = vitesse;
        vitesse = 0;
        majVitesse();
        alerte.innerHTML = `<b>${ev.texte}</b><span>Un arrêt au stand coûte moins cher maintenant. Choisis tes pneus (Box), puis touche ici pour reprendre</span>`;
        alerte.hidden = false;
        majInfos();
      }
    }
    dessiner(dt);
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
    const record = course.record;
    if (sprint) {
      w.sprintLignes = lignes;
      w.gommes = {};
      return ecranResultats(w.gp, lignes, w.qualif[0].pilote, record, true);
    }
    c.telemetrie = extraireTelemetrie(course, mesPilotes(c));
    enregistrerCourse(c, lignes, w.qualifBrut?.[0]?.pilote ?? w.qualif[0].pilote, course.record?.pilote ?? null, w.sprintLignes, changementsMoteur(c, w.moteurs ?? {}));
    we = null;
    ecranResultats(w.gp, lignes, w.qualif[0].pilote, record);
  }

  majVitesse();
  majInfos();
  stopAnimation();
  animation = requestAnimationFrame(image);
  window.scrollTo(0, 0);
  // Premier départ avec le didacticiel : course en pause pendant la visite.
  const finTuto = (): void => {
    vitesse = 0.1;
    majVitesse();
    sauver(c);
  };
  if (chapitre(c, "course", { fin: finTuto })) {
    vitesse = 0;
    majVitesse();
  }
}

// ——— Le documentaire ———

function ecranDocumentaire(annee: number, eps: Episode[]): void {
  stopAnimation();
  const c = carriere!;
  app.innerHTML = `
    <section class="documentaire" style="--eq:${eq(c.ecurie).couleur}">
      <header class="bandeau"><div><h1>🎬 ${eq(c.ecurie).nom} : la saison ${annee}</h1><p>Un documentaire en ${eps.length} épisodes</p></div></header>
      ${eps.map((e) => `<article class="episode"><h3>${e.titre}</h3><p class="accroche">${e.accroche}</p><p>${e.texte}</p></article>`).join("")}
      <button class="btn-go" data-act="retour">Retour au QG ▶</button>
    </section>`;
  app.querySelector('[data-act="retour"]')!.addEventListener("click", () => ecranQG());
  window.scrollTo(0, 0);
}

// ——— Résultats ———

function ecranResultats(gp: GrandPrix, lignes: Ligne[], pole: string, record: { pilote: string; temps: number } | null, sprint = false): void {
  const c = carriere!;
  const miens = mesPilotes(c);
  const total = lignes.filter((l) => miens.includes(l.pilote)).reduce((s, l) => s + l.points, 0);
  const rows = lignes
    .map((l) => {
      const p = pil(l.pilote);
      const e = eq(equipeDe(c)[l.pilote]);
      return `<tr class="${miens.includes(l.pilote) ? "moi" : ""}"><td>${l.position ?? "AB"}</td><td><i class="trait" style="--eq:${e.couleur}"></i>${p.pays} ${p.nom}</td><td class="disc">${e.nom}</td><td>${l.ecart}${l.penalite ? ` <small title="Règle des deux gommes non respectée">(+${l.penalite} s pén.)</small>` : ""}</td><td><b>${l.points || ""}</b></td></tr>`;
    })
    .join("");
  const podium = lignes.slice(0, 3).map((l) => pil(l.pilote));
  app.innerHTML = `
    <section class="resultats" style="--eq:${eq(c.ecurie).couleur}">
      <header class="bandeau photo" style="${fond("muret")}"><div><h1>${gp.pays} ${gp.nom}</h1><p>${sprint ? "Résultat du sprint" : "Résultat de la course"}</p></div><div class="rang"><b>+${total}</b><small>pts pour ${eq(c.ecurie).nom}</small></div></header>
      <div class="podium">
        <div class="p2"><span>${podium[1]?.code ?? ""}</span><i>2</i></div>
        <div class="p1"><span>${podium[0]?.code ?? ""}</span><i>1</i></div>
        <div class="p3"><span>${podium[2]?.code ?? ""}</span><i>3</i></div>
      </div>
      <p class="sous">Pole : ${pil(pole).nom}${record ? ` · Meilleur tour : ${pil(record.pilote).nom} en ${formatTour(record.temps)}` : ""}</p>
      <div class="tableau"><table><thead><tr><th>#</th><th>Pilote</th><th class="disc">Écurie</th><th>Écart</th><th>Pts</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${sprint || !c.telemetrie ? "" : vueTelemetrie(c)}
      <button class="btn-go" data-act="qg">${sprint ? "Vers la course du dimanche ▶" : "Conférence de presse ▶"}</button>
    </section>`;
  app.querySelector('[data-act="qg"]')!.addEventListener("click", () => (sprint ? ecranGrille() : (delegue(c, "presse") ? ecranQG("accueil") : ecranPresse("Conférence d'après-course", questionsApresGP(c, lignes), () => ecranQG("accueil")))));
  window.scrollTo(0, 0);
}

// ——— Démarrage ———

if (carriere) ecranQG();
else ecranAccueil();
