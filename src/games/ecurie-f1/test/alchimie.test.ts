import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRng } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { nouvelleCarriere } from "../state.ts";
import { GAIN_MAX, alchimieApresCourse, coursesEnsemble, effetAlchimie } from "../alchimie.ts";
import { creerStaff, mesPilotesIds } from "../equipe.ts";

test("un duo qui dure va plus vite, un nouveau duo se rôde, et la séparation se paie", () => {
  setAlea(creerRng(9));
  const c = nouvelleCarriere("williams");
  const [a] = mesPilotesIds(c);
  assert.equal(coursesEnsemble(c, a), 24, "duo de départ déjà installé");
  const avant = effetAlchimie(c, a);
  for (let i = 0; i < 40; i++) alchimieApresCourse(c, [a]);
  assert.ok(effetAlchimie(c, a) < avant, "plus de complicité, plus de vitesse");
  assert.ok(effetAlchimie(c, a) >= -GAIN_MAX - 1e-9);
  const moral = c.pilotes[a].moral;
  c.staff.inge1 = creerStaff(c, "inge1", 14);
  alchimieApresCourse(c, []);
  assert.ok(effetAlchimie(c, a) > 0, "rodage : un peu plus lent");
  assert.ok(c.pilotes[a].moral < moral, "il regrette son ancien ingénieur");
});
