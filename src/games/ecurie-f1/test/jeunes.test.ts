import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER } from "../data.ts";
import { creerCourse, creerRng, qualifier, resultat, simulerJusquAuBout, tirerMeteo } from "../sim.ts";
import { continuer, enregistrerCourse, graineGP, nouvelleCarriere, optionsCourse, saisonFinie, saisonSuivante } from "../state.ts";
import { setAlea } from "../outils.ts";
import { classementSerie, lancerMission, potentielEstime, semaineJeunes } from "../jeunes.ts";
import { faireOffre } from "../equipe.ts";

test("jeunes : F2 et F3 courent, les champions gagnent leurs points de super licence", () => {
  setAlea(creerRng(21));
  const c = nouvelleCarriere("racingbulls");
  assert.equal(c.juniors.F2.length, 22);
  assert.ok(c.juniors.F3.length >= 15);
  // sans super licence, impossible de le faire monter en F1
  const sansLicence = c.juniors.F3.find((id) => !c.pilotes[id].licence)!;
  assert.match(faireOffre(c, sansLicence, 1, 1, "egal", c.alignement.racingbulls[0]) ?? "", /super licence/);
  for (let garde = 0; garde < 400 && !saisonFinie(c); garde++) {
    if (continuer(c) !== "gp") continue;
    const gp = CALENDRIER[c.gpIndex];
    const rng = creerRng(graineGP(c, 1));
    const meteo = tirerMeteo(gp, rng);
    const opts = optionsCourse(c, gp);
    const grille = qualifier(gp, rng, meteo[1] > 0, opts).map((q) => q.pilote);
    const course = creerCourse(gp, grille, [], {}, meteo, graineGP(c, 3), opts);
    simulerJusquAuBout(course);
    enregistrerCourse(c, resultat(course), grille[0], course.record?.pilote ?? null);
  }
  const champF2 = classementSerie(c, "F2")[0];
  assert.ok(champF2.points > 100);
  saisonSuivante(c);
  assert.equal(c.pilotes[champF2.id].sl!.at(-1), 40, "le champion de F2 marque 40 points");
  assert.equal(c.juniors.F2.length, 22, "nouveau plateau de F2");
  for (const ids of Object.values(c.alignement)) for (const id of ids) assert.ok(c.pilotes[id].licence, `${id} titulaire sans licence`);
});

test("recruteur : une mission resserre l'estimation du potentiel", () => {
  setAlea(creerRng(8));
  const c = nouvelleCarriere("haas");
  const id = c.juniors.F3[5];
  const avant = potentielEstime(c, c.pilotes[id]);
  assert.equal(lancerMission(c, "F3", 4), null);
  for (let i = 0; i < 4; i++) {
    c.date = new Date(Date.parse(c.date) + 7 * 864e5).toISOString().slice(0, 10);
    semaineJeunes(c, 1);
  }
  const apres = potentielEstime(c, c.pilotes[id]);
  assert.ok(apres.max - apres.min < avant.max - avant.min, "fourchette plus étroite");
  assert.ok(c.messages.some((m) => m.sujet.startsWith("Rapport de recrutement")));
});
