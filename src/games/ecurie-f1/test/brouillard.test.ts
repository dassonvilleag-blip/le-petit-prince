import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRng } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { continuer, nouvelleCarriere, type Carriere, type ResultatGP } from "../state.ts";
import { perfEquipe } from "../usine.ts";
import { brouillardActif, facteurBrouillard, lancerEssais, perfEstimee, revelerCaches } from "../brouillard.ts";
import { ECURIES } from "../data.ts";

function faussesCourses(c: Carriere, n: number): void {
  const vide: ResultatGP = { gp: "test", pole: "", record: null, lignes: [] };
  for (let i = 0; i < n; i++) c.resultats.push({ ...vide });
}

test("le brouillard se dissipe course après course, puis disparaît", () => {
  assert.equal(facteurBrouillard(0), 1);
  assert.ok(facteurBrouillard(1) < 1 && facteurBrouillard(1) > facteurBrouillard(2));
  assert.equal(facteurBrouillard(4), 0);
  assert.equal(facteurBrouillard(24), 0, "reste nul passé la 4ᵉ course");
});

test("en pré-saison on connaît notre voiture mais pas celle des rivaux", () => {
  setAlea(creerRng(1));
  const c = nouvelleCarriere("williams");
  assert.equal(perfEstimee(c, "williams"), perfEquipe(c, "williams").voiture, "notre propre perf est exacte");
  const rivalFausse = ECURIES.filter((e) => e.id !== "williams").some((e) => Math.abs(perfEstimee(c, e.id) - perfEquipe(c, e.id).voiture) > 0.01);
  assert.ok(rivalFausse, "au moins un rival est perçu de travers");
  assert.ok(brouillardActif(c));
});

test("après quatre courses, l'estimation colle à la vérité", () => {
  setAlea(creerRng(2));
  const c = nouvelleCarriere("haas");
  faussesCourses(c, 4);
  assert.ok(!brouillardActif(c));
  for (const e of ECURIES) assert.equal(perfEstimee(c, e.id), perfEquipe(c, e.id).voiture);
});

test("la lecture d'hiver est rejouable : même graine, mêmes biais", () => {
  setAlea(creerRng(3));
  const a = nouvelleCarriere("alpine");
  setAlea(creerRng(3));
  const b = nouvelleCarriere("alpine");
  assert.deepEqual(a.essais!.biais, b.essais!.biais);
  assert.deepEqual(a.essais!.caches, b.essais!.caches);
});

test("continuer déclenche les essais d'hiver et pose un message important", () => {
  setAlea(creerRng(4));
  const c = nouvelleCarriere("ferrari");
  assert.equal(c.essais!.fait, false);
  const avant = c.messages.length;
  assert.equal(continuer(c), "message");
  assert.equal(c.essais!.fait, true);
  const nouveau = c.messages[0];
  assert.ok(nouveau.important && nouveau.sujet.includes("Essais d'hiver") && c.messages.length > avant);
});

test("les cachottiers ne sont démasqués qu'après trois courses", () => {
  setAlea(creerRng(5));
  const c = nouvelleCarriere("mclaren");
  lancerEssais(c);
  faussesCourses(c, 2);
  revelerCaches(c);
  assert.equal(c.essais!.reveles, false, "trop tôt");
  faussesCourses(c, 1); // 3 courses
  revelerCaches(c);
  assert.equal(c.essais!.reveles, true);
  revelerCaches(c); // idempotent : pas de second message
  if (c.essais!.caches.length) {
    const demasques = c.messages.filter((m) => m.sujet.includes("cachottiers")).length;
    assert.equal(demasques, 1);
  }
});
