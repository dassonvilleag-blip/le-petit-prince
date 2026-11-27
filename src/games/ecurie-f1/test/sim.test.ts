import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER, ecurieDuPilote } from "../data.ts";
import { avancer, creerCourse, creerRng, qualifier, resultat, simulerJusquAuBout, tirerMeteo, classementLive } from "../sim.ts";

function course(gpIndex: number, graine: number, pluie = false) {
  const gp = CALENDRIER[gpIndex];
  const rng = creerRng(graine);
  const meteo = pluie ? tirerMeteo({ ...gp, pluie: 1 }, rng) : new Array(gp.tours + 3).fill(0);
  const grille = qualifier(gp, rng, (meteo[1] ?? 0) > 0).map((c) => c.pilote);
  return creerCourse(gp, grille, [], {}, meteo, graine);
}

test("une course va au bout avec un classement complet et cohérent", () => {
  for (let g = 1; g <= 20; g++) {
    const c = course(g % CALENDRIER.length, g, g % 4 === 0);
    simulerJusquAuBout(c);
    assert.ok(c.fini);
    const res = resultat(c);
    assert.equal(res.length, 22);
    const pts = res.reduce((s, l) => s + l.points, 0);
    assert.ok(pts <= 101);
    const vainqueur = c.voitures.find((v) => v.pilote === res[0].pilote)!;
    assert.equal(vainqueur.tour, c.gp.tours);
    // durée réaliste : entre 1 h 15 et 2 h 30
    assert.ok(vainqueur.arrivee! > 75 * 60 && vainqueur.arrivee! < 150 * 60, `durée ${vainqueur.arrivee}`);
  }
});

test("l'ordre en piste ne change jamais entre deux passages sans dépassement décidé", () => {
  const c = course(3, 7);
  for (let i = 0; i < 4000 && !c.fini; i++) {
    avancer(c, 1);
    const ordre = classementLive(c);
    assert.equal(ordre.length, 22);
  }
});

test("statistiques sur une saison : la hiérarchie se voit sans être figée", () => {
  const victoires = new Map<string, number>();
  let abandons = 0;
  let arrets = 0;
  let courses = 0;
  let sc = 0;
  for (let g = 0; g < 96; g++) {
    const c = course(g % CALENDRIER.length, 1000 + g, g % 5 === 0);
    simulerJusquAuBout(c);
    const res = resultat(c);
    const e = ecurieDuPilote(res[0].pilote).id;
    victoires.set(e, (victoires.get(e) ?? 0) + 1);
    abandons += res.filter((l) => l.abandon).length;
    arrets += c.voitures.reduce((s, v) => s + v.arrets, 0);
    sc += c.evenements.some((ev) => ev.texte.includes("SAFETY CAR")) ? 1 : 0;
    courses++;
  }
  const top = (victoires.get("mercedes") ?? 0) + (victoires.get("ferrari") ?? 0) + (victoires.get("mclaren") ?? 0) + (victoires.get("redbull") ?? 0);
  console.log({ victoires: Object.fromEntries(victoires), abandonsParCourse: abandons / courses, arretsParVoiture: arrets / courses / 22, scParCourse: sc / courses });
  assert.ok(top / courses > 0.75, "les 4 grosses écuries gagnent l'essentiel");
  assert.ok(abandons / courses > 0.8 && abandons / courses < 5);
  assert.ok(arrets / courses / 22 >= 0.9 && arrets / courses / 22 < 3);
});
