import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER } from "../data.ts";
import { creerCourse, creerRng, qualifier, resultat, simulerJusquAuBout, tirerMeteo } from "../sim.ts";
import { continuer, enregistrerCourse, graineGP, nouvelleCarriere, optionsCourse, saisonFinie } from "../state.ts";
import { setAlea } from "../outils.ts";
import { changementsMoteur, grilleAvecPenalites, unite } from "../reglement.ts";

test("pénalités de grille : 10 places pour la 5e unité, l'ordre reste complet", () => {
  setAlea(creerRng(4));
  const c = nouvelleCarriere("ferrari");
  const ordre = Object.values(c.alignement).flat();
  const id = ordre[0];
  Object.assign(unite(c, id), { n: 4, usure: 3 });
  const g = grilleAvecPenalites(c, ordre, { [id]: true });
  assert.equal(g.ordre.indexOf(id), 10);
  assert.equal(g.ordre.length, ordre.length);
  assert.equal(new Set(g.ordre).size, ordre.length);
});

test("une saison au règlement 2026 : moteurs usés, pénalités, permis", () => {
  setAlea(creerRng(12));
  const c = nouvelleCarriere("williams");
  let penalites = 0;
  let permis = 0;
  let grilles = 0;
  for (let garde = 0; garde < 400 && !saisonFinie(c); garde++) {
    if (continuer(c) !== "gp") continue;
    const gp = CALENDRIER[c.gpIndex];
    const rng = creerRng(graineGP(c, 1));
    const meteo = tirerMeteo(gp, rng);
    const opts = optionsCourse(c, gp);
    const changes = changementsMoteur(c, {});
    const g = grilleAvecPenalites(c, qualifier(gp, rng, meteo[1] > 0, opts).map((q) => q.pilote), changes);
    grilles += g.notes.length;
    const course = creerCourse(gp, g.ordre, [], {}, meteo, graineGP(c, 3), opts);
    simulerJusquAuBout(course);
    const lignes = resultat(course);
    penalites += lignes.filter((l) => l.penalite > 0 && l.penalite !== 30).length;
    permis += lignes.reduce((s, l) => s + (l.permis ?? 0), 0);
    enregistrerCourse(c, lignes, g.ordre[0], course.record?.pilote ?? null, undefined, changes);
  }
  const unites = Object.values(c.unites ?? {});
  console.log({ penalites, permis, grilles, maxUnites: Math.max(...unites.map((u) => u.n)) });
  assert.ok(Math.max(...unites.map((u) => u.n)) >= 4, "les moteurs s'usent et sont changés");
  assert.ok(penalites > 5 && penalites < 120, `pénalités en course : ${penalites}`);
  assert.ok(grilles >= 1, "au moins une pénalité de grille dans la saison");
});
