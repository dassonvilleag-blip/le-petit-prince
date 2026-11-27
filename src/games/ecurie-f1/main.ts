// Écurie F1 — écrans et interactions. Chaque écran reconstruit #app ; pendant
// la course, la piste est redessinée à chaque image et le reste (classement,
// panneaux des pilotes, fil des événements) cinq fois par seconde.

import { CALENDRIER, ECURIES, ECURIE_PAR_ID, PILOTE_PAR_ID, ecurieDuPilote, type GrandPrix } from "./data.ts";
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
} from "./sim.ts";
import { pointA, trace } from "./circuits.ts";
import {
  charger,
  classementEcuries,
  classementPilotes,
  effacer,
  enregistrerCourse,
  graineGP,
  nouvelleCarriere,
  saisonFinie,
  saisonSuivante,
  sauver,
  type Carriere,
} from "./state.ts";

const app = document.getElementById("app")!;
let carriere: Carriere | null = charger();
let animation = 0;

interface WeekEnd {
  gp: GrandPrix;
  meteo: number[];
  prevision: string;
  qualif: Chrono[];
  gommes: Record<string, Gomme>;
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

// ——— QG ———

let onglet: "pilotes" | "ecuries" | "calendrier" = "pilotes";

function preparerWeekEnd(c: Carriere): WeekEnd {
  const gp = CALENDRIER[c.gpIndex];
  if (we && we.gp === gp) return we;
  const meteo = tirerMeteo(gp, creerRng(graineGP(c, 1)));
  we = { gp, meteo, prevision: prevision(meteo, gp.tours), qualif: [], gommes: {} };
  return we;
}

function ecranQG(): void {
  stopAnimation();
  const c = carriere!;
  const e = eq(c.ecurie);
  const pilotes = classementPilotes(c);
  const ecuries = classementEcuries(c);
  const rangE = ecuries.findIndex((x) => x.ecurie === c.ecurie);
  const fin = saisonFinie(c);

  let bloc: string;
  if (fin) {
    const champion = pilotes[0];
    bloc = `
      <section class="carte-gp fin-saison">
        <h2>🏆 Fin de la saison ${c.annee}</h2>
        <p>Champion du monde : <b>${pil(champion.pilote).pays} ${pil(champion.pilote).nom}</b> (${eq(champion.ecurie).nom}, ${champion.points} pts)</p>
        <p>Champion constructeurs : <b>${eq(ecuries[0].ecurie).nom}</b></p>
        <p>${e.nom} termine <b>P${rangE + 1}</b> avec ${ecuries[rangE].points} points.</p>
        <button class="btn-go" data-act="suivante">Saison ${c.annee + 1} ▶</button>
      </section>`;
  } else {
    const w = preparerWeekEnd(c);
    const gp = w.gp;
    bloc = `
      <section class="carte-gp">
        <div class="cg-tete"><span class="drapeau">${gp.pays}</span>
          <div><h2>${gp.nom}</h2><p>${gp.lieu} · ${dateFr(gp.date)} · manche ${c.gpIndex + 1}/${CALENDRIER.length}</p></div>
        </div>
        <ul class="fiche">
          <li><span>Tours</span><b>${gp.tours}</b></li>
          <li><span>Dépassements</span><b>${niveau(gp.depassement, 0.3, 0.6, ["difficiles", "possibles", "faciles"])}</b></li>
          <li><span>Usure des pneus</span><b>${niveau(gp.usure, 0.9, 1.15, ["faible", "moyenne", "forte"])}</b></li>
          <li><span>Arrêt au stand</span><b>~${gp.pertePit} s perdues</b></li>
          <li class="large"><span>Météo</span><b>${w.prevision}</b></li>
        </ul>
        <button class="btn-go" data-act="qualifs">Qualifications ▶</button>
      </section>`;
  }

  const lignesPilotes = pilotes
    .map((r, i) => {
      const p = pil(r.pilote);
      const moi = r.ecurie === c.ecurie ? " moi" : "";
      return `<tr class="${moi}"><td>${i + 1}</td><td><i class="trait" style="--eq:${eq(r.ecurie).couleur}"></i>${p.pays} ${p.nom}</td><td class="disc">${eq(r.ecurie).nom}</td><td>${r.victoires || ""}</td><td><b>${r.points}</b></td></tr>`;
    })
    .join("");
  const lignesEcuries = ecuries
    .map(
      (r, i) =>
        `<tr class="${r.ecurie === c.ecurie ? "moi" : ""}"><td>${i + 1}</td><td><i class="trait" style="--eq:${eq(r.ecurie).couleur}"></i>${eq(r.ecurie).nom}</td><td>${r.victoires || ""}</td><td><b>${r.points}</b></td></tr>`,
    )
    .join("");
  const lignesCal = CALENDRIER.map((gp, i) => {
    const r = c.resultats[i];
    const vainqueur = r?.lignes.find((l) => l.position === 1);
    const miens = r?.lignes.filter((l) => l.ecurie === c.ecurie).map((l) => (l.position ? `P${l.position}` : "Ab.")).join(" · ");
    const etat = r ? `${pil(vainqueur!.pilote).code} <span class="disc">· vous : ${miens}</span>` : i === c.gpIndex ? "<b>à venir</b>" : dateFr(gp.date);
    return `<tr class="${i === c.gpIndex ? "moi" : ""}"><td>${i + 1}</td><td>${gp.pays} ${gp.lieu}</td><td>${etat}</td></tr>`;
  }).join("");

  const tableau =
    onglet === "pilotes"
      ? `<table><thead><tr><th>#</th><th>Pilote</th><th class="disc">Écurie</th><th>V</th><th>Pts</th></tr></thead><tbody>${lignesPilotes}</tbody></table>`
      : onglet === "ecuries"
        ? `<table><thead><tr><th>#</th><th>Écurie</th><th>V</th><th>Pts</th></tr></thead><tbody>${lignesEcuries}</tbody></table>`
        : `<table><thead><tr><th>#</th><th>Grand Prix</th><th>Vainqueur</th></tr></thead><tbody>${lignesCal}</tbody></table>`;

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

  const palmares = c.palmares.length
    ? `<section class="palmares"><h3>Palmarès</h3>${c.palmares
        .map((s) => `<p>${s.annee} : ${e.nom} P${s.rangEcurie} (${s.pointsEcurie} pts) · champion ${pil(s.champion).nom}</p>`)
        .join("")}</section>`
    : "";

  app.innerHTML = `
    <section class="qg" style="--eq:${e.couleur};--eq2:${e.lisere}">
      <header class="bandeau">
        <div><h1>${e.nom}</h1><p>Saison ${c.annee} · moteur ${e.moteur}</p></div>
        <div class="rang"><b>P${rangE + 1}</b><small>${ecuries[rangE].points} pts</small></div>
      </header>
      ${bloc}
      <section class="mes-pilotes">${cartesPilotes}</section>
      <nav class="onglets">
        <button data-o="pilotes" class="${onglet === "pilotes" ? "actif" : ""}">Pilotes</button>
        <button data-o="ecuries" class="${onglet === "ecuries" ? "actif" : ""}">Constructeurs</button>
        <button data-o="calendrier" class="${onglet === "calendrier" ? "actif" : ""}">Calendrier</button>
      </nav>
      <div class="tableau">${tableau}</div>
      ${palmares}
      <button class="btn-lien" data-act="reset">Recommencer une carrière</button>
    </section>`;

  app.querySelector('[data-act="qualifs"]')?.addEventListener("click", ecranQualifs);
  app.querySelector('[data-act="suivante"]')?.addEventListener("click", () => {
    saisonSuivante(c);
    we = null;
    ecranQG();
  });
  app.querySelector('[data-act="reset"]')!.addEventListener("click", () => {
    if (confirm("Recommencer une carrière ? La partie en cours sera effacée.")) ecranChoixEcurie();
  });
  app.querySelectorAll<HTMLButtonElement>("[data-o]").forEach((b) =>
    b.addEventListener("click", () => {
      onglet = b.dataset.o as typeof onglet;
      ecranQG();
    }),
  );
  window.scrollTo(0, 0);
}

// ——— Qualifications ———

function ecranQualifs(): void {
  const c = carriere!;
  const w = preparerWeekEnd(c);
  const mouille = (w.meteo[1] ?? 0) > 0;
  if (!w.qualif.length) w.qualif = qualifier(w.gp, creerRng(graineGP(c, 2)), mouille);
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
  app.querySelector('[data-act="qg"]')!.addEventListener("click", ecranQG);
  window.scrollTo(0, 0);
}

// ——— Course ———

const VITESSES = [0, 1, 2, 4, 10];
const SEC_PAR_TOUR: Record<number, number> = { 1: 4, 2: 2, 4: 1, 10: 0.4 };

function ecranCourse(): void {
  const c = carriere!;
  const w = we!;
  const miens = mesPilotes(c);
  const course = creerCourse(w.gp, w.qualif.map((q) => q.pilote), miens, w.gommes, w.meteo, graineGP(c, 3));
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
  app.querySelector('[data-act="qg"]')!.addEventListener("click", ecranQG);
  window.scrollTo(0, 0);
}

// ——— Démarrage ———

if (carriere) ecranQG();
else ecranAccueil();
