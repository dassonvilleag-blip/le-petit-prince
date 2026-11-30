import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRng } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { nouvelleCarriere, saisonSuivante } from "../state.ts";
import { ECURIE_PAR_ID, CALENDRIER, ECONOMIE } from "../data.ts";
import { appliquerPaddock, paddockFinDeSaison } from "../paddock.ts";
import { profil } from "../direction.ts";

test("rachat : l'écurie change de nom, de couleurs, de patron et grandit ; une nouvelle carrière repart du monde de base", () => {
  setAlea(creerRng(2));
  const c = nouvelleCarriere("ferrari");
  setAlea(() => 0.05); // tirage < 0,12 : rachat
  const rangs = { haas: 9, cadillac: 11, aston: 10, ferrari: 2 } as Record<string, number>;
  paddockFinDeSaison(c, rangs);
  const rachetee = Object.keys(c.paddock!.identites)[0];
  assert.ok(rachetee, "une écurie a été rachetée");
  const ex = c.paddock!.identites[rachetee].ex!;
  assert.notEqual(ECURIE_PAR_ID.get(rachetee)!.nom, ex);
  assert.match(profil(rachetee).titrePatron, /propriétaire/);
  setAlea(creerRng(3));
  nouvelleCarriere("ferrari");
  assert.equal(ECURIE_PAR_ID.get(rachetee)!.nom, ex, "monde de base restauré");
  appliquerPaddock(c);
  assert.notEqual(ECURIE_PAR_ID.get(rachetee)!.nom, ex, "rejoué par-dessus au chargement");
  appliquerPaddock();
});

test("départ d'un motoriste : annoncé deux ans avant, ses clients changent de moteur", () => {
  setAlea(creerRng(2));
  const c = nouvelleCarriere("aston"); // moteur Honda, seul client
  c.paddock!.departs.push({ motoriste: "Honda", annee: c.annee + 1 });
  c.gpIndex = CALENDRIER.length;
  saisonSuivante(c);
  assert.notEqual(ECURIE_PAR_ID.get("aston")!.moteur, "Honda");
  assert.ok(c.messages.some((m) => m.sujet.includes("moteur")));
  appliquerPaddock();
  assert.equal(ECURIE_PAR_ID.get("aston")!.moteur, "Honda");
  assert.ok(ECONOMIE.aston.taille);
});
