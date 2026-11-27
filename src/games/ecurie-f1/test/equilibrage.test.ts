import { test } from "node:test";
import assert from "node:assert/strict";
import { CALENDRIER, PILOTE_PAR_ID } from "../data.ts";
import { creerCourse, creerRng, qualifier, resultat, simulerJusquAuBout, tirerMeteo } from "../sim.ts";
import { agir, continuer, enregistrerCourse, graineGP, nouvelleCarriere, optionsCourse, saisonFinie, type Carriere } from "../state.ts";
import { demandeSalaire, noteGlobale } from "../equipe.ts";
import { setAlea } from "../outils.ts";

function saisonPassive(c: Carriere): Record<string, number> {
  const wins: Record<string, number> = {};
  for (let garde = 0; garde < 400 && !saisonFinie(c); garde++) {
    const arret = continuer(c);
    for (const m of c.messages) if (m.actions && !m.fait && !m.actions[0].code.startsWith("poste:")) agir(c, m.id, m.actions[0].code);
    if (arret === "gp") {
      const gp = CALENDRIER[c.gpIndex];
      const rng = creerRng(graineGP(c, 1));
      const meteo = tirerMeteo(gp, rng);
      const opts = optionsCourse(c, gp);
      const grille = qualifier(gp, rng, meteo[1] > 0, opts).map((q) => q.pilote);
      const course = creerCourse(gp, grille, [], {}, meteo, graineGP(c, 3), opts);
      simulerJusquAuBout(course);
      const lignes = resultat(course);
      const v = lignes.find((l) => l.position === 1);
      if (v) {
        const e = Object.entries(c.alignement).find(([, ids]) => ids.includes(v.pilote))![0];
        wins[e] = (wins[e] ?? 0) + 1;
      }
      enregistrerCourse(c, lignes, grille[0], course.record?.pilote ?? null);
    }
  }
  return wins;
}

test("le peloton reste compétitif : l'IA développe et plusieurs écuries gagnent", () => {
  setAlea(creerRng(42));
  const c = nouvelleCarriere("williams");
  const wins = saisonPassive(c);
  const vainqueurs = Object.keys(wins).length;
  const topWins = Math.max(...Object.values(wins));
  console.log({ vainqueurs, topWins, wins });
  assert.ok(vainqueurs >= 3, `au moins 3 écuries gagnent (vu : ${vainqueurs})`);
  assert.ok(topWins <= 18, `aucune écurie n'écrase tout en passif (max ${topWins}/24)`);
});

test("la courbe de salaire est progressive, sans effondrement du milieu de grille", () => {
  setAlea(creerRng(1));
  const c = nouvelleCarriere("williams");
  const demande = (id: string) => demandeSalaire(c, c.pilotes[id]);
  const ver = demande("verstappen"); // le plus fort
  const oco = demande("ocon"); // milieu de grille
  const lec = demande("leclerc"); // haut de grille
  console.log({ ver, lec, oco, noteVer: noteGlobale(c.pilotes.verstappen).toFixed(1), noteOco: noteGlobale(c.pilotes.ocon).toFixed(1) });
  void PILOTE_PAR_ID;
  assert.ok(ver > lec && lec > oco, "l'ordre des salaires suit le niveau");
  assert.ok(ver >= 35 && ver <= 60, `le meilleur pilote reste dans une fourchette réaliste (vu ${ver})`);
  assert.ok(oco >= 4, `un pilote de milieu de grille n'est pas quasi gratuit (vu ${oco})`);
  assert.ok(ver / oco < 9, "l'écart haut/bas n'explose plus comme avec l'exponentielle");
});
