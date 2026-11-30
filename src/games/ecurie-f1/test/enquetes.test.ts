import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRng } from "../sim.ts";
import { setAlea } from "../outils.ts";
import { agir, classementEcuries, nouvelleCarriere, type Carriere } from "../state.ts";
import { GP_VERDICT, enquetesApresCourse, facteurSanctionATR, ouvrirAudit, penalitePoints, repondreDonnees, repondreFuite, sanctionPour } from "../enquetes.ts";
import { PIECES } from "../data.ts";

function carriere(ecurie = "williams", graine = 5): Carriere {
  setAlea(creerRng(graine));
  return nouvelleCarriere(ecurie);
}

test("sanctions graduées : rien, mineur sous 5 %, majeur au-delà", () => {
  assert.equal(sanctionPour(210, 215), null);
  const mineur = sanctionPour(220, 215)!;
  assert.equal(mineur.categorie, "mineur");
  assert.equal(mineur.points, 0);
  assert.equal(mineur.atr, 0.1);
  const majeur = sanctionPour(230, 215)!;
  assert.equal(majeur.categorie, "majeur");
  assert.ok(majeur.points > 0 && majeur.atr > mineur.atr && majeur.amende > mineur.amende);
});

test("audit : verdict au printemps, accord accepté → amende, soufflerie réduite, points retirés", () => {
  const c = carriere();
  ouvrirAudit(c, 240); // dépassement majeur
  c.annee++;
  c.gpIndex = GP_VERDICT;
  c.resultats.push({ gp: "t", pole: "", record: null, lignes: [{ pilote: "albon", ecurie: "williams", position: 1, points: 25 }] });
  enquetesApresCourse(c);
  const m = c.messages.find((x) => x.actions?.some((a) => a.code.startsWith("audit:")))!;
  assert.ok(m, "message de verdict avec choix");
  const tresor = c.tresorerie;
  agir(c, m.id, "audit:fia:oui");
  assert.ok(c.tresorerie < tresor);
  assert.ok(Math.abs(facteurSanctionATR(c, "williams") - 0.8) < 1e-9);
  assert.ok(penalitePoints(c, "williams") > 0);
  const w = classementEcuries(c).find((r) => r.ecurie === "williams")!;
  assert.equal(w.points, 25 - penalitePoints(c, "williams"));
});

test("comptes en règle : certificat de conformité, pas de sanction", () => {
  const c = carriere();
  ouvrirAudit(c, 200);
  c.gpIndex = GP_VERDICT;
  enquetesApresCourse(c);
  assert.ok(c.messages.some((m) => m.sujet.startsWith("Certificat de conformité")));
  assert.equal(facteurSanctionATR(c, "williams"), 1);
  assert.equal(c.enquetes!.audit, null);
});

test("données volées : on rattrape le rival sur ses points forts ; les rendre améliore la relation", () => {
  const c = carriere();
  const avant = PIECES.reduce((s, x) => s + c.pieces.williams[x.id], 0);
  repondreDonnees(c, "mercedes", "oui");
  assert.ok(PIECES.reduce((s, x) => s + c.pieces.williams[x.id], 0) > avant);
  const rel = c.politique!.relations.mercedes;
  repondreDonnees(c, "mercedes", "rendre");
  assert.ok(c.politique!.relations.mercedes > rel);
});

test("l'affaire des données éclate : lourde sanction", () => {
  const c = carriere();
  c.enquetes!.donnees = { ecurie: "mercedes", detection: 3 };
  c.gpIndex = 3;
  const conf = c.confiance;
  enquetesApresCourse(c);
  assert.ok(penalitePoints(c, "williams") >= 20);
  assert.ok(c.confiance < conf);
  assert.equal(c.enquetes!.donnees, null);
});

test("fuite de nos données : la FIA sanctionne le rival quand c'est prouvé", () => {
  const c = carriere();
  setAlea(() => 0.1); // preuve établie
  repondreFuite(c, "ferrari", true);
  assert.equal(penalitePoints(c, "ferrari"), 20);
  assert.ok(facteurSanctionATR(c, "ferrari") < 1);
  setAlea(creerRng(1));
});
