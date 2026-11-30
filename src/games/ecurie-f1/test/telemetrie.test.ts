import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER } from "../data.ts";
import { creerCourse, creerRng, qualifier, simulerJusquAuBout, tirerMeteo } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { graineGP, nouvelleCarriere, optionsCourse } from "../state.ts";
import { mesPilotesIds } from "../equipe.ts";
import { analyse, extraireTelemetrie, relais, svgTelemetrie } from "../telemetrie.ts";

export function courseTest(graine = 11, gpIndex = 0) {
  setAlea(creerRng(graine));
  const c = nouvelleCarriere("ferrari");
  c.gpIndex = gpIndex;
  const gp = CALENDRIER[gpIndex];
  const rng = creerRng(graineGP(c, 1));
  const meteo = tirerMeteo(gp, rng);
  const opts = optionsCourse(c, gp);
  const grille = qualifier(gp, rng, meteo[1] > 0, opts).map((q) => q.pilote);
  const course = creerCourse(gp, grille, [], {}, meteo, graineGP(c, 3), opts);
  simulerJusquAuBout(course);
  return { c, course };
}

test("la télémétrie d'une course : un temps, une usure et une gomme par tour ; analyse et graphique", () => {
  const { c, course } = courseTest();
  const t = extraireTelemetrie(course, mesPilotesIds(c));
  assert.ok(t.traces.length >= 2);
  for (const p of t.traces) {
    assert.equal(p.temps.length, p.usure.length);
    assert.equal(p.temps.length, p.gommes.length);
    const r = relais(p);
    assert.equal(r.reduce((s, x) => s + x.fin - x.debut + 1, 0), p.temps.length, "les relais couvrent tous les tours");
    if (!p.abandon) assert.equal(r.length, p.arrets.length + 1);
  }
  const a = analyse(t, (id) => id);
  assert.ok(a.length > 0);
  assert.match(svgTelemetrie(t, () => "#f00", (id) => id), /<polyline/);
});
