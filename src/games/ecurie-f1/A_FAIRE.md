# Écurie F1 : passation (état au 30/11/2026, toutes les idées « sensationnelles » faites)

## Contexte
- Jeu de gestion d'écurie F1 « comme Football Manager », fait pour le beau-père de l'utilisateur (fan de F1). Jouable sur PC et téléphone.
- Il est hébergé sur le hub perso « Le Petit Prince » :
  - dépôt GitHub `dassonvilleag-blip/le-petit-prince` ;
  - site `https://dassonvilleag-blip.github.io/le-petit-prince/games/ecurie-f1/`.
- Stack : Vite 6 + TypeScript strict, Canvas 2D, aucune dépendance à l'exécution.
- Code dans `src/games/ecurie-f1/`, page dans `games/ecurie-f1/index.html`.
- Tests : `npm test` (node --experimental-strip-types --test), 298 tests verts.
- Build : `npm run build`.
- Pour vérifier les types du jeu sans le bruit des autres jeux :
  `npx tsc --noEmit -p . | grep ecurie-f1 | grep -v /test/`
  (les fichiers de test des autres jeux remontent des erreurs connues, à ignorer).

## Façon de travailler (importante)
- Toujours répondre en français et tutoyer, ton décontracté. Donner un avis franc quand il le demande.
- Tu es **co-concepteur**, pas juste exécutant. Anticipe et ajoute de toi-même tout ce qui est réaliste et enrichit le jeu, en le signalant dans le récap. Ne demande que pour les gros virages ou ce qui coûte (comptes, hébergement).
- Vision : « le plus proche possible de la réalité de la F1 d'aujourd'hui, très immersif, comme FM, avec délégation ». Ambition : « que F1 Manager à côté soit un jeu pour bébé ». On ne bat pas F1 Manager sur la 3D (il s'en occupera peut-être lui-même), on le bat sur la profondeur de gestion.
- Consigne : « enchaîne tout ». Livrer après chaque bloc, faire un récap court.
- Livraison : branche `feat/...`, puis `git merge --no-ff` en local dans master, puis `git push`. Pas de PR. Pousser master déploie GitHub Pages.
- Vraies personnes partout : pilotes, patrons, team principals, staff. Les sponsors restent fictifs.
- **Aucun éditeur dans le jeu.** Les corrections de noms passent par des mises à jour de la base « comme FM » :
  - la base est dans `monde.ts`, avec `BASE.version` ;
  - une carrière en cours garde sa base d'origine.
- Les images et assets : c'est lui qui les fournit. Tu lui donnes une liste précise (formats, tailles, noms de fichiers).
- Hébergement privé décidé mais **reporté** : dépôt privé + Cloudflare Pages + Access. Les sauvegardes localStorage ne suivront pas le changement de domaine.
- Économiser les tokens : lectures ciblées, pas d'agents en masse.

## Architecture (src/games/ecurie-f1/)
- `data.ts` : écuries, pilotes, agents libres, jeunes, ESPOIRS (34 vrais pilotes F2/F3), calendrier 2026 (24 GP, Madrid compris), rôles du staff.
- `monde.ts` : base versionnée.
  - PROFILS_ECURIES : patron, actionnaires, PDG, team principal, patience, exigence, priorités, pilote intouchable.
  - STAFF_REEL (partiel), PDG_COMMERCIAL, PREAVIS, TP_LIBRES, NATIONALITES.
- `sim.ts` : la course (fonctions pures).
  - Batterie et mode dépassement, trains de pneus, limites de piste, accrochages, sorties des stands dangereuses, permis, voiture de sécurité, pluie.
- `circuits.ts` : vrais tracés issus de bacinger/f1-circuits (licence MIT, avis inclus), VIRAGES nommés.
- `state.ts` : la carrière.
  - Type Carriere, continuer(), agir() avec les actions `type:id:choix`, enregistrerCourse, saisonSuivante.
  - Migrations dans charger().
- `direction.ts` : objectifs multiples, confiance qui tend vers confianceVisee, renvoi, team principals rivaux (c.directeurs), offres d'emploi.
- `delegation.ts` : 6 tâches déléguables, demandes `deleg:id`, rapport mensuel.
- `staff.ts` : staff des rivaux, débauchage avec préavis, rivaux qui débauchent le tien (`retenir:role-ecurie`).
- `jeunes.ts` : F2 et F3 simulées, super licence, recruteur et missions, potentiel flou, réserviste, absences et blessures, roulage des débutants en EL1.
- `reglement.ts` : 4 moteurs par saison, pénalités de grille, permis à 12 points, suspensions.
- `production.ts` : CFD et ATR, pièces de rechange, livraison des évolutions, partenariats techniques.
- `usine.ts`, `argent.ts`, `equipe.ts`, `presse.ts` (~25 sujets sans redite), `didacticiel.ts` (visite guidée proposée au début de la carrière, halo sur les vrais éléments de l'écran, chapitres bureau / presse / essais / qualifs / grille / course au premier passage, bouton ❓ pour le revoir ; `c.tuto`), `guide.ts` (ancien guide en 7 messages, gardé pour les carrières commencées avant).
- `brouillard.ts` : le brouillard de performance. Biais de perception par écurie tirés d'une graine stable (rejouable), essais d'hiver à Bahreïn, rivaux qui cachent leur jeu, estimation qui converge vers la vérité en 4 courses. `perfEstimee` / `hierarchieEstimee` sont ce que l'accueil affiche ; `perfEquipe` reste la vérité.
- `politique.ts` : la politique de la F1.
  - Commission F1 après les GP 4, 11 et 18 : proposition tirée de PROPOSITIONS (plafond ±10, primes resserrées/au mérite, rattrapage moteur, tests renforcés par domaine). Adoptée si FIA+F1 et 6 écuries sur 11 (8 si la FIA est réservée). Effet à la saison suivante (`enAttente` → `politiqueFinDeSaison`).
  - Campagne : rallie les indécis qui nous apprécient → `dettes` (ils attendent notre vote plus tard, −15 si on les lâche).
  - Zones grises (`zones[ecurie]`, domaines avant/arrière/plancher/énergie, niveau 1-2) : +0,5 note voiture par niveau via `bonusZone` dans `perfEquipe`. Le joueur règle la sienne (Stricte/À la limite/Agressive).
  - Indices de nos ingénieurs → réclamation (disqualification du dernier GP via `disqualifier`), clarification (directive technique pour tous) ou rien. Réclamations des rivaux contre nous selon notre audace et nos relations. Directives spontanées (`tds`).
  - Règles dynamiques : utiliser `plafond(c)` et `primeFOM(c, rang)`, jamais PLAFOND/PRIMES en direct.
- `enquetes.ts` : enquêtes de la FIA.
  - Plafond : `argentFinDeSaison` → `ouvrirAudit` (plus d'amende immédiate) ; verdict après `GP_VERDICT` (6) : `sanctionPour` (mineur < 5 % : 2× le dépassement + soufflerie −10 % ; majeur : 3× + −20 % + points). Accepter l'accord ou contester (35 % allégé, sinon alourdi).
  - Sanctions : `facteurSanctionATR` (appliqué dans `semaineUsine` au joueur et aux rivaux), `penalitePoints` (soustrait dans `classementEcuries`, remis à zéro chaque saison).
  - Espionnage : `arriveeAvecDonnees` (recrue dt/aéro débauchée, 30 %) → exploiter (40 % de scandale : moitié des points + 20, 15 M$), prévenir le rival, ou détruire ; `departAvecDonnees` (25 %) → saisir la FIA (60 % prouvé) ou s'arranger.
- `marche.ts` : marché des pilotes. `agentDe` (AGENTS_CONNUS + hachage), `soutienDe` (SOUTIENS_CONNUS + jeunes générés), `bonusNegociation`/`facteurContre` branchés dans `scoreOffre`/`repondre` (equipe.ts), `signature` dans `accepter`, `revenusSoutiens` dans `finDeMois`, `marcheApresCourse` (clauses au GP 12, tension), message `tension:*`.
- `main.ts` : tous les écrans (~1900 lignes).

## Déjà fait (en ligne)
- Le socle :
  - course 2D commentée ;
  - bureau à la FM (bouton Continuer, messagerie) ;
  - usine et R&D ;
  - finances (plafond 215 M$, sponsors) ;
  - pilotes, staff et mercato ;
  - presse et direction ;
  - week-end complet (essais, Q1/Q2/Q3, sprints).
- Les phases 1 à 6 ajoutées le 27/11 : monde réel, délégation et marché du staff, filière des jeunes, règlement 2026, vrais circuits, usine réaliste.
- Brouillard de performance (27/11) : essais d'hiver à Bahreïn, hiérarchie floue en début de saison qui se précise course après course, rivaux qui cachent leur jeu puis sont démasqués après 3 GP. Accueil (panneau Hiérarchie + carte GP) basé sur l'estimation, pas sur la vérité.

## Reste à faire
### A. Idées « sensationnelles » (promises au joueur, à faire dans cet ordre)
- ✅ **Brouillard de performance** (fait le 27/11) : essais d'hiver à Bahreïn, hiérarchie floue qui se dissipe en 4 courses, rivaux qui cachent leur jeu. Voir `brouillard.ts`.
- ✅ **Politique de la F1** (fait le 30/11) : Commission F1 (3 votes/saison, campagne + dettes de service), zones grises (rivaux et nous), réclamations, directives techniques, relations. Voir `politique.ts` et l'onglet Classements › Politique.
- ✅ **Enquêtes de la FIA** (fait le 30/11) : audit du plafond l'hiver, verdict après le 6ᵉ GP (mineur/majeur, accord ou panel), rivaux audités aussi, espionnage dans les deux sens. Voir `enquetes.ts`.
- ✅ **Marché des pilotes enrichi** (fait le 30/11) : agents (coriace/standard/arrangeant), pilotes payants, clauses de sortie (vedette dans une écurie hors top 4, vérifiée après le 12ᵉ GP), tension entre équipiers. Voir `marche.ts`.
- ✅ **Alchimie pilote–ingénieur** (fait le 30/11) : `alchimie.ts`, rodage +0,03 s/tour sur 3 courses, puis jusqu'à −0,06 s/tour après 2 saisons ; séparer un duo de 24+ courses coûte du moral. Branché dans `attrsCourse`.
- ✅ **Débriefing télémétrie** (fait le 30/11) : `telemetrie.ts` (sim.ts note un `journal` par tour : usure, gomme, arrêt, neutralisation), graphique SVG des temps au tour, relais, analyse du stratège (rythme pur vs vainqueur, équipiers, dégradation hors pluie, timing des arrêts vs neutralisations). Écran de résultats + onglet Classements › Télémétrie (`c.telemetrie` = dernier GP).
- ✅ **Radio vivante** (fait le 30/11) : sim.ts (`radioVivante`, `radioArrivee`, refus de consigne selon `AttrCourse.caractere`, colère après arrêt raté / blocage / micro-management en fin de course), `radio.ts` (tempérament par pilote, `caractere` = tempérament + moral bas + n°2 + tension, feuilleton après une consigne refusée : sanctionner / défendre / fermer les yeux).
- ✅ **Paddock vivant** (fait le 30/11) : `paddock.ts`. Les changements de la carrière (`c.paddock` : identités, profils, tailles) sont rejoués par-dessus data.ts/monde.ts via `appliquerPaddock(c)` (au chargement ; `appliquerPaddock()` sans argument restaure la base, appelé par `nouvelleCarriere` et l'écran de choix). Chaque hiver : 12 % rachat d'une écurie modeste (acheteurs fictifs, renommée, plus grande, +1,2 sur les pièces), 5 % annonce de départ d'un motoriste (≤ 2 clients, effectif 2 ans après, clients basculés), anciens pilotes de 33 ans et plus → `tpLibres` (30 %). Onglet Paddock : ex-nom, motoristes, chronique.
- ✅ **Documentaire de fin de saison** (fait le 30/11) : `documentaire.ts` (`genererDocumentaire` : 7 épisodes max tirés des résultats, historiques politique/FIA, tension, chronique du paddock, confiance). Bouton 🎬 sur la carte de fin de saison, gardé dans `palmares[].doc` (bouton 🎬 dans Historique).
- ✅ **Records et Hall of Fame** (fait le 30/11) : `records.ts` (6 records réels de base : plus jeune vainqueur, victoires/poles/points en une saison, série, victoires d'une écurie ; battables, message à chaque nouveau détenteur) ; Hall of Fame des TP (Williams, Wolff, Dennis, Todt, Horner : titres pendant leur mandat) avec le joueur classé dedans. Onglet Classements › Historique.

**La liste A est entièrement faite.** Pistes suivantes : équilibrage sur retours du beau-père (B), base de données (C), vérification visuelle : ✅ faite le 30/11 (saison complète jouée en headless, PC 1280 px + téléphone 390 px, tous les écrans ; corrigés : télémétrie 2e pilote invisible, tableaux et rangées de boutons qui débordaient sur téléphone, titres de la saison finie). Observé pendant cette passe : un joueur PASSIF chez Mercedes (aucun projet R&D de la saison) gagne les deux titres avec 15 à 20 victoires → confirme la domination résiduelle du point B.

### D. Design (chantier ouvert le 30/11)
Le joueur veut une course « comme F1 Manager ». Images générées par l'utilisateur avec Gemini (prompts : voiture vue du dessus blanche sur fond vert, textures, décors 16:9 ; sans logo ni texte), préparées par moi (détourage, WebP, textures rendues raccordables) dans `public/ecurie-f1/`.
- ✅ Vue de course (`rendu-piste.ts`) : voiture blanche peinte en code aux couleurs de l'écurie (carrosserie = couleur, ailerons = liseré, suit les rachats du paddock), flancs des pneus à la couleur du composé, piste lissée (Catmull-Rom) texturée, vibreurs et bacs à graviers dans les virages détectés, pluie (bitume assombri + gerbes d'eau), 3 caméras (TV qui suit une voiture, hélico, circuit) + mini-carte ; clic sur le classement = suivre ce pilote. Vitesse « 🎥 Direct » (30 s/tour, par défaut) : au-delà, vue circuit forcée (×1 = 4 s/tour, trop rapide pour une caméra). Position latérale mise en scène (la sim ne la connaît pas).
- ✅ Décors (`fond()` dans main.ts, classes `.bandeau.photo` / `.carte-gp.photo`) : bureau = carte du prochain GP (accueil), soufflerie = bandeau Usine, garage = essais/qualifs/grille, muret = résultats. `voiture-3-4.webp` gardée comme référence pour une future 3D (Meshy).
- ✅ Didacticiel (`didacticiel.ts`) : proposé dès la création de la carrière (oui / non), remplace la proposition du guide par messages. Course en pause pendant le chapitre course. Vérifié en headless PC et téléphone (390 px).
- Pistes : habillage façon retransmission (bandeau pilotes), piste qui sèche progressivement, 3D (Three.js) plus tard.

### B. Équilibrage (passe du 28/11 — banc de mesure jetable `mesure.ts`, supprimé)
- ✅ **IA qui développe** : dans `semaineUsine`, base de dév rivale 0.075→0.09 + **rattrapage** (plus une écurie est distancée par la meilleure voiture, plus elle développe vite). En passif, les victoires se répartissent maintenant sur 3-5 écuries au lieu d'un dominateur solitaire.
- ✅ **Plateau de développement** (`plateauDeveloppement` dans `usine.ts`) : quand notre voiture domine déjà le plateau, les gains de R&D s'essoufflent (1/(1+avance·0.3)). Ne touche que les équipes en tête, jamais celles qui remontent. Réduit l'écart d'un top team actif.
- ⚠️ **Domination résiduelle** : un top team parfaitement développé peut encore gagner ~18/24 sur une bonne série. C'est **intrinsèque au moteur** : dans `sim.ts` (ligne ~210) la voiture pèse `(95-voiture)·0.06` s/tour, donc ~2 pts d'écart = ~0.12 s/tour = dominant (réaliste). Le vrai correctif (et le point #3 Williams-P5-9e-voiture) demande une passe dédiée sur la pondération voiture/pilote/aléa du sim, avec ses propres mesures — risqué (262 tests encodent le comportement actuel). **À faire à part.**
- ✅ **Messages** : rumeurs du paddock 0.05→0.015/sem → ~72 messages/saison tombés à ~55 (rumeurs 20→7). Débriefings (24) et bilans financiers (12) restent, ils sont utiles.
- ✅ **Salaires** : formule exponentielle remplacée par une courbe en puissance `0.7·(note-14)^2.5`. Avant : effondrement du milieu (Leclerc 18.0→13, Ocon 16.7→4.5) et explosion au sommet. Après : Verstappen ~48, Russell ~33, Leclerc ~22, Ocon ~8. Progressif, calibré sur les salaires réels. Effet de bord bienvenu : masse salariale plus lourde → freine le gonflement de trésorerie.
- ⚠️ **Trésorerie passive** : nettement amélioré (salaires plus lourds + la passivité fait désormais reculer la voiture, Williams passive chute P5→P11 en 3 saisons) mais une écurie passive qui réussit reste modérément bénéficiaire (~+22 M$ saison 1). Défendable (Williams/Haas réels sont rentables en ne sur-dépensant pas). Si on veut un vrai quasi-équilibre, lever les coûts fixes sans casser l'économie d'un joueur actif (garde-fou : test « une saison entière », tréso active ∈ [-50, 300]).

### C. Base de données à compléter ou faire vérifier
- Staff réel manquant : Racing Bulls, Alpine, Aston Martin (en dehors de Newey), stratèges et chefs mécaniciens.
- Noms à confirmer : Riccardo Adami (Hamilton), Ronan O'Hare (Bearman), Gaëtan Jego (Sainz), James Urwin (Albon), Jarrod Murphy, Enrico Balbo.
- Les infos de Claude s'arrêtent à mi-2026. Les notes du staff sont des estimations.

## Pièges techniques
- Les heredocs bash qui contiennent des apostrophes plantent. Écrire les scripts Python dans un fichier, puis l'exécuter.
- `curl` vers raw.githubusercontent et jsDelivr peut être bloqué. L'API GitHub fonctionne (`-H "Accept: application/vnd.github.raw"`).
- Captures et playtests : Chrome headless piloté en CDP (WebSocket, `--remote-debugging-port`, `--user-data-dir` en chemin **absolu**) contre `npx vite --port 5181`. Les scripts étaient dans un dossier temporaire, ils sont à réécrire.
- Toute modification de sauvegarde doit être migrée dans `charger()`, avec des champs optionnels et un `init…()` idempotent.
- La branche `feat/ecurie-f1` n'a jamais été poussée : partir de `master` et recréer une branche `feat/...`.
