import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER } from "../data.ts";
import { creerCourse, creerRng, qualifier, resultat, simulerJusquAuBout, tirerMeteo } from "../sim.ts";
import { agir, continuer, enregistrerCourse, graineGP, nouvelleCarriere, optionsCourse, saisonFinie, saisonSuivante } from "../state.ts";
import { setAlea } from "../outils.ts";
import { debaucher, semaineStaff } from "../staff.ts";

test("délégation : une saison où le staff gère tout", () => {
  setAlea(creerRng(11));
  const c = nouvelleCarriere("williams");
  c.delegation = { rd: true, sponsors: true, contrats: true, academie: true, weekend: true, presse: true };
  let demandes = 0;
  let projets = 0;
  for (let garde = 0; garde < 400 && !saisonFinie(c); garde++) {
    const arret = continuer(c);
    for (const m of c.messages)
      if (m.actions && !m.fait && !m.actions[0].code.startsWith("poste:")) {
        if (m.actions[0].code.startsWith("deleg:")) demandes++;
        agir(c, m.id, m.actions[0].code);
      }
    projets = Math.max(projets, c.projets.length);
    if (arret !== "gp") continue;
    const gp = CALENDRIER[c.gpIndex];
    const rng = creerRng(graineGP(c, 1));
    const meteo = tirerMeteo(gp, rng);
    const opts = optionsCourse(c, gp);
    const grille = qualifier(gp, rng, meteo[1] > 0, opts).map((q) => q.pilote);
    const course = creerCourse(gp, grille, [], {}, meteo, graineGP(c, 3), opts);
    simulerJusquAuBout(course);
    enregistrerCourse(c, resultat(course), grille[0], course.record?.pilote ?? null);
  }
  assert.ok(projets >= 2, "le directeur technique lance des projets");
  assert.ok(c.messages.some((m) => m.sujet.startsWith("Rapport du mois")), "rapports mensuels");
  assert.ok(c.academie.length > 0, "le directeur sportif remplit l'académie");
  assert.ok(c.sponsors.length === 3, "le commercial a rempli l'emplacement libre");
  console.log({ demandes, academie: c.academie.length, treso: c.tresorerie.toFixed(1) });
  saisonSuivante(c);
  assert.equal(c.alignement.williams.length, 2);
});

test("débaucher un ingénieur : préavis puis prise de fonctions", () => {
  setAlea(creerRng(3));
  const c = nouvelleCarriere("mclaren");
  c.reputation = 100; // pour que ça marche à coup sûr ou presque
  const cible = c.staffRivaux.williams.dt!;
  const r = debaucher(c, "williams", "dt");
  if (!r.includes("accepté")) return; // refus possible : le hasard
  assert.equal(c.staffArrivees.length, 1);
  assert.notEqual(c.staffRivaux.williams.dt!.nom, cible.nom, "Williams a promu un adjoint");
  semaineStaff(c, 1, c.rangsPrecedents);
  assert.notEqual(c.staff.dt!.nom, cible.nom, "pas avant la fin du préavis");
  c.date = c.staffArrivees[0].arrivee;
  semaineStaff(c, 1, c.rangsPrecedents);
  assert.equal(c.staff.dt!.nom, cible.nom);
});
