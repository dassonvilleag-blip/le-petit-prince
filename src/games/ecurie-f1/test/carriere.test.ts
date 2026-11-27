import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER, PIECES } from "../data.ts";
import { creerCourse, creerRng, qualifier, resultat, simulerJusquAuBout, tirerMeteo } from "../sim.ts";
import { agir, classementEcuries, continuer, enregistrerCourse, graineGP, nouvelleCarriere, optionsCourse, saisonFinie, saisonSuivante, type Carriere } from "../state.ts";
import { emplacements, lancerProjet, perfEquipe } from "../usine.ts";
import { setAlea } from "../outils.ts";
import { changerConfiance } from "../direction.ts";

function jouerSaison(c: Carriere, actif: boolean): void {
  const depart = c.ecurie;
  for (let garde = 0; garde < 400 && !saisonFinie(c); garde++) {
    const arret = continuer(c);
    for (const m of c.messages) if (m.actions && !m.fait && (c.licencie || !m.actions[0].code.startsWith("poste:"))) agir(c, m.id, m.actions[0].code);
    if (c.ecurie !== depart) throw new Error(`renvoyé de ${depart} (confiance ${c.confiance.toFixed(0)})`);
    if (actif) {
      const tri = [...PIECES].sort((a, b) => c.pieces[c.ecurie][a.id] - c.pieces[c.ecurie][b.id]);
      for (const p of tri) if (c.projets.length < emplacements(c) && c.tresorerie > 20) lancerProjet(c, p.id, "moyenne");
    }
    if (arret === "gp") {
      const gp = CALENDRIER[c.gpIndex];
      const rng = creerRng(graineGP(c, 1));
      const meteo = tirerMeteo(gp, rng);
      const opts = optionsCourse(c, gp);
      const grille = qualifier(gp, rng, meteo[1] > 0, opts).map((q) => q.pilote);
      const course = creerCourse(gp, grille, [], {}, meteo, graineGP(c, 3), opts);
      simulerJusquAuBout(course);
      enregistrerCourse(c, resultat(course), grille[0], course.record?.pilote ?? null);
    }
  }
}

test("une saison entière se joue, l'argent et le temps restent cohérents", () => {
  setAlea(creerRng(42));
  const c = nouvelleCarriere("williams");
  const tresoDepart = c.tresorerie;
  jouerSaison(c, true);
  assert.ok(saisonFinie(c));
  assert.equal(c.resultats.length, 24);
  assert.ok(c.date >= "2026-12-06");
  const rang = classementEcuries(c).findIndex((r) => r.ecurie === "williams") + 1;
  console.log({
    rang,
    tresorerie: c.tresorerie.toFixed(1),
    tresoDepart,
    plafondConsomme: c.depensesPlafond.toFixed(1),
    sponsors: c.sponsors.map((s) => `${s.nom} ${s.valeur} (${s.satisfaction.toFixed(0)})`),
    messages: c.messages.length,
    voiture: perfEquipe(c, "williams").voiture.toFixed(1),
    mercedes: perfEquipe(c, "mercedes").voiture.toFixed(1),
    installations: c.installations,
  });
  assert.ok(c.depensesPlafond > 120 && c.depensesPlafond < 260, `plafond ${c.depensesPlafond}`);
  assert.ok(c.tresorerie > -50 && c.tresorerie < 300);
  saisonSuivante(c);
  assert.equal(c.annee, 2027);
  assert.equal(c.date, "2027-01-12");
  assert.equal(c.depensesPlafond, 0);
});

test("développer sa voiture fait vraiment la différence", () => {
  const gains: number[] = [];
  for (const actif of [true, false]) {
    setAlea(creerRng(7));
    const c = nouvelleCarriere("haas");
    const avant = perfEquipe(c, "haas").voiture;
    jouerSaison(c, actif);
    gains.push(perfEquipe(c, "haas").voiture - avant);
  }
  console.log({ gainActif: gains[0].toFixed(2), gainPassif: gains[1].toFixed(2) });
  assert.ok(gains[0] > gains[1] + 1.5, "le joueur actif progresse nettement plus");
  assert.ok(gains[1] < 1, "sans R&D, seule la progression du motoriste joue");
});

test("trois saisons de suite : le mercato garde des grilles valides", () => {
  setAlea(creerRng(99));
  const c = nouvelleCarriere("williams"); // patron patient : le test porte sur le mercato, pas sur un renvoi
  for (let s = 0; s < 3; s++) {
    jouerSaison(c, true);
    saisonSuivante(c);
    const tous = Object.values(c.alignement).flat();
    assert.equal(tous.length, 22);
    assert.ok(tous.every((id) => id && c.pilotes[id] && !c.pilotes[id].retraite), "baquets remplis par des pilotes actifs");
    assert.equal(new Set(tous).size, 22, "pas de pilote dans deux écuries");
    for (const [e, ids] of Object.entries(c.alignement)) for (const id of ids) assert.equal(c.pilotes[id].contrat.ecurie, e);
    // chaque écurie a un team principal, et c'est le joueur dans la sienne
    assert.equal(Object.keys(c.directeurs).length, 11);
    if (!c.licencie) assert.equal(c.directeurs[c.ecurie].nom, c.joueur.nom);
    assert.ok(c.objectifs.length >= 2 && c.objectifs[0].type === "rang");
  }
  console.log({ annee: c.annee, williams: c.alignement.williams, retraites: Object.values(c.pilotes).filter((p) => p.retraite).length });
});

test("un team principal renvoyé reçoit des offres et repart ailleurs", () => {
  setAlea(creerRng(5));
  const c = nouvelleCarriere("mclaren");
  c.confiance = 20;
  changerConfiance(c, -30); // état de grâce : les coups sont amortis la première saison
  assert.ok(c.licencie);
  assert.equal(continuer(c), "message");
  const offre = c.messages.find((m) => m.actions?.some((a) => a.code.startsWith("poste:")) && !m.fait)!;
  assert.ok(offre, "au moins une offre d'emploi");
  agir(c, offre.id, offre.actions![0].code);
  assert.notEqual(c.ecurie, "mclaren");
  assert.equal(c.licencie, false);
  assert.equal(c.projets.length, 0);
  assert.equal(c.alignement[c.ecurie].length, 2);
});
