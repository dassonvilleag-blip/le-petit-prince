import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER } from "../data.ts";
import { creerCourse, creerRng, qualifier, resultat, simulerJusquAuBout, tirerMeteo } from "../sim.ts";
import { agir, continuer, enregistrerCourse, graineGP, nouvelleCarriere, optionsCourse, saisonFinie } from "../state.ts";
import { setAlea } from "../outils.ts";
import { appliquerReponse, questionsApresGP, questionsAvantGP } from "../presse.ts";

test("presse : une saison de conférences variées, sans redite immédiate", () => {
  setAlea(creerRng(7));
  const c = nouvelleCarriere("alpine");
  const textes = new Set<string>();
  let total = 0;
  let precedents: string[] = [];
  for (let garde = 0; garde < 400 && !saisonFinie(c); garde++) {
    const arret = continuer(c);
    for (const m of c.messages) if (m.actions && !m.fait && !m.actions[0].code.startsWith("poste:")) agir(c, m.id, m.actions[0].code);
    if (arret !== "gp") continue;
    const avant = questionsAvantGP(c);
    assert.ok(avant.length >= 2 && avant.length <= 3);
    // les sujets secondaires ne reviennent pas d'une conférence à la suivante
    for (const q of avant.slice(1)) assert.ok(!precedents.includes(q.texte), q.texte);
    for (const q of avant) {
      assert.ok(q.reponses.length >= 2 && !q.texte.includes("undefined"), q.texte);
      textes.add(q.texte.replace(/[A-ZÀ-Ü][\wà-ü'-]+/g, "X"));
      appliquerReponse(c, q.reponses[total % q.reponses.length]);
    }
    const gp = CALENDRIER[c.gpIndex];
    const rng = creerRng(graineGP(c, 1));
    const meteo = tirerMeteo(gp, rng);
    const opts = optionsCourse(c, gp);
    const grille = qualifier(gp, rng, meteo[1] > 0, opts).map((q) => q.pilote);
    const course = creerCourse(gp, grille, [], {}, meteo, graineGP(c, 3), opts);
    simulerJusquAuBout(course);
    const lignes = resultat(course);
    enregistrerCourse(c, lignes, grille[0], course.record?.pilote ?? null);
    const apres = questionsApresGP(c, lignes);
    assert.equal(apres.length, 2);
    for (const q of apres) {
      assert.ok(!q.texte.includes("undefined") && !q.reponses.some((r) => r.titre.includes("undefined")), q.texte);
      textes.add(q.texte.replace(/[A-ZÀ-Ü][\wà-ü'-]+/g, "X"));
      appliquerReponse(c, q.reponses[0]);
    }
    total += avant.length + apres.length;
    precedents = avant.slice(1).map((q) => q.texte);
  }
  console.log({ questions: total, differentes: textes.size });
  assert.ok(textes.size >= 30, `seulement ${textes.size} questions différentes`);
});
