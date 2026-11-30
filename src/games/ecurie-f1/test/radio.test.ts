import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER } from "../data.ts";
import { creerCourse, creerRng, qualifier, resultat, simulerJusquAuBout, tirerMeteo, type Ligne } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { agir, graineGP, nouvelleCarriere, optionsCourse } from "../state.ts";
import { mesPilotesIds } from "../equipe.ts";
import { caractere, radioApresCourse, temperament } from "../radio.ts";

test("tempérament : Verstappen sanguin, Piastri imperturbable ; un n°2 au moral bas râle plus", () => {
  setAlea(creerRng(4));
  const c = nouvelleCarriere("redbull");
  assert.ok(temperament("verstappen") > temperament("piastri"));
  const [, b] = mesPilotesIds(c);
  const avant = caractere(c, b);
  c.pilotes[b].moral = 20;
  c.pilotes[b].contrat.statut = "n2";
  assert.ok(caractere(c, b) > avant);
});

test("une consigne refusée fait un feuilleton : tension, moral, et une décision à prendre", () => {
  setAlea(creerRng(4));
  const c = nouvelleCarriere("redbull");
  const [a, b] = mesPilotesIds(c);
  const moralB = c.pilotes[b].moral;
  const tension = c.marche!.tension;
  const l = (pilote: string, position: number, refus?: number): Ligne => ({ pilote, position, tours: 57, ecart: "", points: 0, penalite: 0, abandon: null, meilleurTour: 90, refus });
  radioApresCourse(c, [l(a, 4, 1), l(b, 5)]);
  assert.ok(c.marche!.tension > tension);
  assert.ok(c.pilotes[b].moral < moralB);
  const m = c.messages.find((x) => x.actions?.some((y) => y.code.startsWith("refus:")))!;
  const moralA = c.pilotes[a].moral;
  agir(c, m.id, `refus:${a}:sanction`);
  assert.ok(c.pilotes[a].moral < moralA);
});

test("la course avec nos pilotes à la radio tourne jusqu'au bout", () => {
  setAlea(creerRng(8));
  const c = nouvelleCarriere("redbull");
  const gp = CALENDRIER[0];
  const rng = creerRng(graineGP(c, 1));
  const meteo = tirerMeteo(gp, rng);
  const opts = optionsCourse(c, gp);
  const grille = qualifier(gp, rng, meteo[1] > 0, opts).map((q) => q.pilote);
  const course = creerCourse(gp, grille, mesPilotesIds(c), {}, meteo, graineGP(c, 3), opts);
  for (const v of course.voitures) if (v.joueur) (v.auto = true), (v.ceder = true);
  simulerJusquAuBout(course);
  assert.ok(course.fini);
  assert.equal(resultat(course).length, course.voitures.length);
});
