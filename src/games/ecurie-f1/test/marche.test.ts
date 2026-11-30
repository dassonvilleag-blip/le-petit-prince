import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRng } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { agir, nouvelleCarriere, type Carriere } from "../state.ts";
import { agentDe, bonusNegociation, marcheApresCourse, revenusSoutiens, signature, soutienDe } from "../marche.ts";
import { mesPilotesIds } from "../equipe.ts";

function carriere(ecurie = "williams", graine = 7): Carriere {
  setAlea(creerRng(graine));
  return nouvelleCarriere(ecurie);
}
const rangs = (r: number): Record<string, number> => ({ williams: r, aston: r, mclaren: 1 });

test("agents : Verstappen est coriace, un jeune arrangeant, et ça pèse sur la négociation", () => {
  const c = carriere();
  assert.equal(agentDe("verstappen"), "coriace");
  assert.equal(agentDe("antonelli"), "conciliant");
  assert.ok(bonusNegociation(c, "antonelli", 3) > bonusNegociation(c, "sainz", 3));
});

test("pilote payant : son soutien est versé chaque mois", () => {
  const c = carriere("aston");
  assert.ok(soutienDe(c, "stroll"));
  const avant = c.tresorerie;
  revenusSoutiens(c);
  assert.ok(Math.abs(c.tresorerie - avant - soutienDe(c, "stroll")!.montant / 12) < 1e-9);
});

test("clause de sortie : exigée par une vedette dans une écurie modeste, activée hors du top 4 à la trêve", () => {
  const c = carriere();
  const [moi] = mesPilotesIds(c);
  c.pilotes[moi].attrs = Object.fromEntries(Object.keys(c.pilotes[moi].attrs).map((k) => [k, 19])) as typeof c.pilotes[typeof moi]["attrs"];
  assert.match(signature(c, moi, 8), /clause de sortie/);
  setAlea(() => 0.1);
  c.gpIndex = 12;
  marcheApresCourse(c, [], rangs(8));
  assert.equal(c.pilotes[moi].contrat.fin, c.annee);
  assert.equal(c.marche!.clauses[moi], undefined);
});

test("rivalité : des duels répétés font exploser la tension, recadrer la fait retomber", () => {
  const c = carriere();
  const [a, b] = mesPilotesIds(c);
  for (let i = 0; i < 12 && !c.marche!.alerte; i++)
    marcheApresCourse(c, [{ pilote: a, position: 7, abandon: null }, { pilote: b, position: 8, abandon: null }], rangs(7));
  assert.ok(c.marche!.alerte, "message d'alerte");
  const m = c.messages.find((x) => x.actions?.some((y) => y.code.startsWith("tension:")))!;
  const t = c.marche!.tension;
  agir(c, m.id, "tension:recadrer:oui");
  assert.ok(c.marche!.tension < t - 30);
  assert.equal(c.marche!.alerte, false);
});
