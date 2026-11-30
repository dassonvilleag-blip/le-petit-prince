import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRng } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { agir, nouvelleCarriere, saisonSuivante, type Carriere, type ResultatGP } from "../state.ts";
import { perfEquipe } from "../usine.ts";
import { BONUS_ZONE, changerAudace, disqualifier, plafond, politiqueApresCourse, primeFOM, repondreReclamation } from "../politique.ts";
import { PLAFOND, PRIMES, CALENDRIER } from "../data.ts";

function carriere(ecurie = "williams", graine = 3): Carriere {
  setAlea(creerRng(graine));
  return nouvelleCarriere(ecurie);
}

test("une carrière neuve a sa politique : règles de base et relations avec les 10 autres", () => {
  const c = carriere();
  assert.equal(plafond(c), PLAFOND);
  assert.equal(primeFOM(c, 1), PRIMES[0]);
  assert.equal(Object.keys(c.politique!.relations).length, 10);
  assert.ok(!("williams" in c.politique!.relations));
  assert.ok(c.politique!.relations.mercedes > 0, "client moteur Mercedes : bonnes relations de départ");
});

test("les primes resserrées gardent la même enveloppe totale", () => {
  const c = carriere();
  c.politique!.regles.primes = "egal";
  const total = PRIMES.reduce((s, _x, i) => s + primeFOM(c, i + 1), 0);
  assert.ok(Math.abs(total - PRIMES.reduce((s, x) => s + x, 0)) < 1e-6);
  assert.ok(primeFOM(c, 1) < PRIMES[0] && primeFOM(c, 11) > PRIMES[10]);
});

test("une zone grise rapporte de la performance, et se paie", () => {
  const c = carriere();
  const avant = perfEquipe(c, "williams").voiture;
  const tresor = c.tresorerie;
  changerAudace(c, 2);
  assert.ok(Math.abs(perfEquipe(c, "williams").voiture - avant - 2 * BONUS_ZONE) < 1e-9);
  assert.ok(c.tresorerie < tresor);
  changerAudace(c, 0);
  assert.equal(perfEquipe(c, "williams").voiture, avant);
});

test("une commission s'ouvre après le 4ᵉ GP et se clôt après le suivant", () => {
  const c = carriere();
  c.gpIndex = 4;
  politiqueApresCourse(c);
  const v = c.politique!.vote!;
  assert.ok(v, "vote ouvert");
  const m = c.messages.find((x) => x.id === v.msg)!;
  agir(c, m.id, "vote:pour:oui");
  assert.equal(c.politique!.vote!.choix, "pour");
  c.gpIndex = 5;
  politiqueApresCourse(c);
  assert.equal(c.politique!.vote, null);
  assert.ok(c.messages[0].sujet.includes("adopté") || c.messages[0].sujet.includes("rejeté") || c.messages.some((x) => /adopté|rejeté/.test(x.sujet)));
  assert.equal(c.politique!.historique.length >= 1, true);
});

test("une proposition adoptée entre en vigueur la saison suivante", () => {
  const c = carriere();
  c.politique!.enAttente.push("plafond-plus");
  c.gpIndex = CALENDRIER.length;
  saisonSuivante(c);
  assert.equal(plafond(c), PLAFOND + 10);
  assert.deepEqual(c.politique!.enAttente, []);
});

test("une disqualification redistribue places et points", () => {
  const c = carriere();
  const r: ResultatGP = {
    gp: "test",
    pole: "a",
    record: null,
    lignes: [
      { pilote: "a", ecurie: "mclaren", position: 1, points: 25 },
      { pilote: "b", ecurie: "williams", position: 2, points: 18 },
      { pilote: "c", ecurie: "mclaren", position: 3, points: 15 },
      { pilote: "d", ecurie: "ferrari", position: 4, points: 12 },
      { pilote: "e", ecurie: "haas", position: null, points: 0 },
    ],
  };
  c.resultats.push(r);
  disqualifier(c, "mclaren");
  assert.deepEqual(r.lignes.map((l) => [l.position, l.points]), [[null, 0], [1, 25], [null, 0], [2, 18], [null, 0]]);
  assert.equal(c.stats.victoires, 1);
  assert.equal(c.stats.points, 7);
});

test("réclamation fondée sur une zone grise agressive : la cible est presque toujours prise", () => {
  let prises = 0;
  for (let g = 0; g < 40; g++) {
    const c = carriere("williams", 100 + g);
    c.politique!.zones.ferrari = { domaine: "avant", niveau: 2 };
    c.resultats.push({ gp: "t", pole: "", record: null, lignes: [{ pilote: "x", ecurie: "ferrari", position: 1, points: 25 }] });
    if (repondreReclamation(c, "ferrari-avant", "oui").includes("acceptée")) prises++;
  }
  assert.ok(prises >= 32, `prises : ${prises}/40`);
});

test("réclamation sans fondement : rejetée, et la relation se dégrade", () => {
  const c = carriere();
  c.politique!.zones.haas = null;
  const avant = c.politique!.relations.haas;
  assert.ok(repondreReclamation(c, "haas-plancher", "oui").includes("rejetée"));
  assert.ok(c.politique!.relations.haas < avant);
});

test("une clarification ferme la zone grise pour tout le monde, nous compris", () => {
  const c = carriere();
  c.politique!.zones.ferrari = { domaine: "energie", niveau: 1 };
  c.politique!.zones.williams = { domaine: "energie", niveau: 1 };
  repondreReclamation(c, "ferrari-energie", "clarif");
  assert.equal(c.politique!.zones.ferrari, null);
  assert.equal(c.politique!.zones.williams, null);
  assert.ok(c.politique!.interdits.includes("energie"));
});
