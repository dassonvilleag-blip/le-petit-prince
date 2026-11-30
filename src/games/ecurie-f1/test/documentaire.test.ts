import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRng } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { nouvelleCarriere, saisonSuivante } from "../state.ts";
import { CALENDRIER } from "../data.ts";
import { mesPilotesIds } from "../equipe.ts";
import { genererDocumentaire } from "../documentaire.ts";

test("le documentaire raconte la saison : victoire, week-end noir, duel, verdict ; il est gardé au palmarès", () => {
  setAlea(creerRng(6));
  const c = nouvelleCarriere("williams");
  const [a, b] = mesPilotesIds(c);
  c.resultats.push({ gp: "bahrein", pole: a, record: null, lignes: [{ pilote: a, ecurie: "williams", position: 1, points: 25 }, { pilote: b, ecurie: "williams", position: 4, points: 12 }] });
  c.resultats.push({ gp: "arabie", pole: a, record: null, lignes: [{ pilote: a, ecurie: "williams", position: null, points: 0 }, { pilote: b, ecurie: "williams", position: null, points: 0 }] });
  const eps = genererDocumentaire(c);
  assert.ok(eps.length >= 5);
  assert.ok(eps.some((e) => e.titre.includes("gloire")));
  assert.ok(eps.some((e) => e.titre.includes("week-end noir")));
  assert.ok(eps.some((e) => e.texte.includes("2 à 0") || e.texte.includes("1 à 0")));
  c.gpIndex = CALENDRIER.length;
  saisonSuivante(c);
  assert.ok(c.palmares[0].doc && c.palmares[0].doc.length >= 5);
});
