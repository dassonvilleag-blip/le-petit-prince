import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRng } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { nouvelleCarriere } from "../state.ts";
import { hallOfFame, recordsApresCourse } from "../records.ts";

test("records : une série de victoires bat le record de Verstappen ; le Hall of Fame classe le joueur parmi les légendes", () => {
  setAlea(creerRng(1));
  const c = nouvelleCarriere("mclaren");
  assert.equal(c.records!.liste.serie.valeur, 10);
  for (let i = 0; i < 11; i++) {
    c.resultats.push({ gp: "x", pole: "norris", record: null, lignes: [{ pilote: "norris", ecurie: "mclaren", position: 1, points: 25 }] });
    recordsApresCourse(c);
  }
  assert.equal(c.records!.liste.serie.valeur, 11);
  assert.equal(c.records!.liste.serie.detenteur, "Lando Norris");
  assert.ok(c.messages.some((m) => m.sujet.startsWith("🏆 Record battu")));
  c.stats.titresConstructeurs = 8;
  const hof = hallOfFame(c);
  assert.equal(hof.findIndex((l) => l.moi), 2, "8 titres et 0 pilote : derrière Williams (9) et Wolff (8, départagé aux titres pilotes)");
});
