// Écurie F1 — didacticiel : une visite guidée qui met en lumière les vrais
// éléments de l'écran. Proposé au début de la carrière (on peut refuser), puis
// un chapitre au premier passage sur chaque écran du week-end. Le bouton ❓ du
// bureau le relance.

import type { Carriere } from "./state.ts";

export type Chapitre = "bureau" | "presse" | "essais" | "qualifs" | "grille" | "course";

interface Etape {
  cible?: string; // sélecteur CSS, ou « panneau:Titre » (le panneau dont le h3 commence par Titre)
  aller?: string; // rubrique du bureau à ouvrir avant l'étape
  facultatif?: boolean; // étape sautée si la cible n'est pas à l'écran
  titre: string;
  texte: string;
}

const CHAPITRES: Record<Chapitre, Etape[]> = {
  bureau: [
    {
      titre: "Bienvenue, patron",
      texte: `Tu es le directeur de l'écurie. Tu ne pilotes pas : tu décides. La voiture, les pilotes, l'argent, la stratégie en course.
Je te montre l'écran en quelques étapes. Le temps est arrêté pendant le didacticiel.`,
    },
    {
      cible: ".btn-continuer",
      titre: "Le temps qui passe",
      texte: `« Continuer » avance le temps semaine par semaine jusqu'au prochain Grand Prix. Il s'arrête tout seul dès qu'un message important arrive.
Tant que tu ne cliques pas, rien ne bouge. La partie est sauvegardée automatiquement.`,
    },
    { cible: ".tb-argent", titre: "La trésorerie", texte: "L'argent disponible. Les sponsors et les primes la remplissent, les salaires et la R&D la vident. Si elle passe dans le rouge, ralentis le développement." },
    { cible: ".menu", titre: "Le menu", texte: "Tout le jeu tient dans ces six rubriques. On va les visiter une par une." },
    {
      aller: "accueil",
      cible: ".carte-gp",
      titre: "Le prochain Grand Prix",
      texte: "La date, le circuit et la météo prévue. Chaque circuit favorise le moteur, l'aéro ou la mécanique : prépare ta voiture en conséquence.",
    },
    {
      aller: "accueil",
      cible: "panneau:Direction",
      facultatif: true,
      titre: "Ton patron",
      texte: `Le propriétaire te fixe des objectifs : un classement, mais aussi les finances, les jeunes ou l'image, selon l'écurie. Chez Ferrari on exige le titre, chez Haas on surveille chaque dollar.
Sa confiance monte et descend avec tes résultats. Si elle s'effondre, tu es renvoyé.`,
    },
    {
      aller: "accueil",
      cible: "panneau:Hiérarchie",
      facultatif: true,
      titre: "La hiérarchie estimée",
      texte: "Avant la saison, personne ne connaît la vraie vitesse des voitures : les écuries cachent leur jeu. Les écarts se précisent au fil des courses.",
    },
    {
      aller: "messages",
      cible: ".contenu",
      titre: "La messagerie",
      texte: `Comme dans Football Manager, tout passe par ici : offres de sponsors, négociations, demandes du patron, rumeurs, rapports du staff.
Certains messages ont des boutons de réponse. Une offre ignorée finit par expirer.`,
    },
    {
      aller: "ecurie",
      cible: ".onglets",
      titre: "L'écurie",
      texte: `Pilotes : 10 attributs notés de 1 à 20 et un moral. Un pilote heureux va plus vite.
Staff : le directeur technique, les ingénieurs et le stratège ont un vrai effet.
Mercato : offres, contre-offres et fins de contrat. Académie : les jeunes de demain.
Délégation : confie des tâches à ton staff si tu ne veux pas tout gérer.`,
    },
    {
      aller: "usine",
      cible: "panneau:La voiture",
      titre: "Développer la voiture",
      texte: `Chaque pièce a une note. « Développer » lance un projet : petite évolution (3 semaines), évolution (5 semaines) ou gros package (9 semaines, cher et risqué). Un projet peut rater.
Commence par les pièces les plus faibles, et vite : les rivaux ne s'arrêtent jamais.`,
    },
    {
      aller: "usine",
      cible: "panneau:Soufflerie",
      facultatif: true,
      titre: "Soufflerie et simulation",
      texte: "Les pièces aéro consomment des heures de soufflerie et de CFD. La FIA en donne plus aux écuries mal classées.",
    },
    {
      aller: "usine",
      cible: "panneau:Voiture ",
      facultatif: true,
      titre: "La voiture de l'an prochain",
      texte: "Ici, tu choisis la part du travail consacrée à la voiture suivante. Utile en fin de saison, et surtout l'année d'un nouveau règlement (tous les 4 ans).",
    },
    {
      aller: "finances",
      cible: "panneau:Trésorerie",
      titre: "Le plafond budgétaire",
      texte: "Les dépenses de l'écurie sont plafonnées par la FIA à 215 M$ par saison. Le dépasser coûte une grosse amende et peut déclencher une enquête. Les installations et les salaires des pilotes sont hors plafond.",
    },
    {
      aller: "finances",
      cible: "panneau:Sponsors",
      titre: "Les sponsors",
      texte: "Ils paient chaque mois et ont un objectif (points, podiums, classement). Déçus, ils ne renouvellent pas. Un emplacement est libre : des offres arriveront dans ta messagerie.",
    },
    {
      aller: "classements",
      cible: ".onglets",
      titre: "Le monde de la F1",
      texte: `Les championnats et le calendrier, mais pas seulement :
Paddock : rachats d'écuries, nouveaux entrants, rumeurs.
Politique : la Commission F1, les votes, les zones grises du règlement, les réclamations et les enquêtes de la FIA.
Télémétrie : le débrief de la dernière course. F2 / F3 : les espoirs.`,
    },
    {
      aller: "accueil",
      cible: ".btn-continuer",
      titre: "À toi de jouer",
      texte: `Clique sur « Continuer » pour avancer jusqu'au premier Grand Prix. Je te retrouve au week-end pour les essais, les qualifs, la grille et la course.
Le bouton ❓ en haut relance ce didacticiel quand tu veux.`,
    },
  ],
  presse: [
    {
      cible: ".presse",
      titre: "La presse",
      texte: `Avant et après chaque course, les journalistes te questionnent. Tes réponses jouent sur le moral des pilotes, la confiance du patron, ta réputation et les sponsors.
Attention aux promesses : si tu annonces une victoire et que tu finis loin, on te le fera payer.`,
    },
  ],
  essais: [
    {
      cible: ".depart",
      titre: "Les essais libres",
      texte: `Choisis un programme pour chaque pilote :
Réglages course : plus rapide dimanche.
Simulation de qualif : plus rapide sur un tour.
Longs relais : moins d'usure, et tu connais la durée de vie des pneus.`,
    },
    {
      cible: ".el1",
      facultatif: true,
      titre: "Les débutants en EL1",
      texte: "Le règlement oblige à confier la voiture à un jeune pilote pendant les premiers essais, 2 fois par voiture et par saison. Coche la case quand ça t'arrange.",
    },
    { cible: '[data-act="lancer"]', titre: "C'est parti", texte: "Lance les essais : les ingénieurs te diront ce qu'ils ont gagné." },
  ],
  qualifs: [
    {
      cible: ".depart",
      titre: "Les qualifications",
      texte: `Trois séances : Q1 et Q2 éliminent les 6 derniers, Q3 donne la pole.
Pour chaque pilote, choisis la prise de risque. « À la limite » est plus rapide mais provoque plus de fautes, surtout sous la pluie.`,
    },
    {
      cible: '[data-act="tout"]',
      titre: "Séance par séance, ou tout d'un coup",
      texte: "Tu peux lancer chaque séance et ajuster le risque entre deux, ou simuler les trois d'un coup.",
    },
  ],
  grille: [
    {
      cible: ".depart",
      titre: "Les pneus de départ",
      texte: `Tendres : rapides mais ils s'usent vite. Durs : l'inverse. Moyens : entre les deux.
Sur le sec, chaque pilote doit utiliser au moins deux types de pneus secs dans la course, sinon il est pénalisé.`,
    },
    { cible: '[data-act="depart"]', titre: "Départ", texte: "Quand tout est prêt, lance la course." },
  ],
  course: [
    {
      cible: ".zone-piste",
      titre: "La course en direct",
      texte: "La course se joue ici, en vitesse réelle de retransmission (« Direct », environ 30 secondes par tour). Elle est en pause pendant le didacticiel.",
    },
    {
      cible: "#camera",
      titre: "Les caméras",
      texte: "Caméra TV, hélico ou vue du circuit entier. Au-dessus de ×1, on passe automatiquement sur le circuit entier.",
    },
    {
      cible: ".vitesses",
      titre: "La vitesse",
      texte: "⏸ pause, 🎥 Direct, puis ×1 à ×10 pour accélérer. ⏭ laisse ton ingénieur finir la course à ta place.",
    },
    { cible: "#live", titre: "Le classement en direct", texte: "Touche un pilote dans le classement : la caméra le suit." },
    {
      cible: ".pp",
      titre: "Tes ordres",
      texte: `Chaque pilote a son panneau :
Rythme : 🔥 Attaque va plus vite, 🐢 Gestion use moins les pneus.
Box : choisis les pneus, il rentre au tour suivant.
⚡ Mode dépassement : de l'énergie en plus pour attaquer.
Laisser passer l'équipier, ou cocher « Ingénieur auto » pour qu'il gère les arrêts.`,
    },
    {
      cible: "#fil",
      titre: "La radio et les incidents",
      texte: `Les messages radio, les dépassements, les accidents. Sous safety car, la course se met en pause et te prévient.
C'est souvent le bon moment pour s'arrêter : un arrêt coûte beaucoup moins de temps. S'il pleut, passe en intermédiaires ou en pneus pluie.`,
    },
    { titre: "Bonne course !", texte: "La course démarre en Direct dès que tu fermes ce message. C'était la dernière étape du didacticiel." },
  ],
};

type Aller = (rubrique: string) => void;

// Au début de la carrière : on propose le didacticiel.
export function proposerDidacticiel(c: Carriere, aller: Aller, fin: () => void): void {
  const fond = calque();
  fond.classList.add("sombre");
  fond.innerHTML = `<div class="tuto-bulle tuto-accueil">
    <h3>🏁 Premier jour au bureau</h3>
    <p>Veux-tu suivre le didacticiel ? Je te montre chaque partie de l'écran, puis je t'accompagne pendant ton premier week-end de course : essais, qualifs, grille et course.</p>
    <p class="sous">Environ 3 minutes. Tu peux l'arrêter à tout moment et le revoir avec le bouton ❓.</p>
    <div class="tuto-btns"><button class="btn-sec" data-t="non">Non merci, je connais</button><button class="btn-go" data-t="oui">Oui, montre-moi ▶</button></div>
  </div>`;
  fond.querySelector('[data-t="non"]')!.addEventListener("click", () => {
    c.tuto = { actif: false, vus: [] };
    fond.remove();
    fin();
  });
  fond.querySelector('[data-t="oui"]')!.addEventListener("click", () => {
    c.tuto = { actif: true, vus: [] };
    fond.remove();
    chapitre(c, "bureau", { aller, fin });
  });
}

// Le bouton ❓ : on recommence tout, chapitres du week-end compris.
export function revoirDidacticiel(c: Carriere, aller: Aller, fin: () => void): void {
  c.tuto = { actif: true, vus: [] };
  chapitre(c, "bureau", { aller, fin });
}

// Lance le chapitre s'il n'a pas encore été vu. Renvoie true s'il s'affiche.
export function chapitre(c: Carriere, ch: Chapitre, o: { aller?: Aller; fin?: () => void } = {}): boolean {
  if (!c.tuto?.actif || c.tuto.vus.includes(ch) || document.querySelector(".tuto")) return false;
  c.tuto.vus.push(ch);
  const etapes = CHAPITRES[ch];
  const fond = calque();
  let i = 0;
  let sens = 1;
  let cible: HTMLElement | null = null;

  const fermer = (arreter: boolean): void => {
    if (arreter) c.tuto!.actif = false;
    fond.remove();
    window.removeEventListener("resize", placer);
    window.removeEventListener("keydown", touche);
    o.fin?.();
  };
  const montrer = (): void => {
    const e = etapes[i];
    if (e.aller && o.aller) o.aller(e.aller);
    cible = e.cible ? trouver(e.cible) : null;
    if (!cible && e.facultatif) {
      i += sens;
      if (i < 0) i = 0;
      return i >= etapes.length ? fermer(false) : montrer();
    }
    const derniere = i === etapes.length - 1;
    fond.innerHTML = `<div class="tuto-halo"></div><div class="tuto-bulle">
      <small>${ch === "bureau" ? "Didacticiel" : "Didacticiel · week-end"} · ${i + 1}/${etapes.length}</small>
      <h3>${e.titre}</h3>${e.texte.split("\n").map((l) => `<p>${l}</p>`).join("")}
      <div class="tuto-btns">
        <button class="tuto-stop" data-t="stop">Arrêter le didacticiel</button>
        ${i > 0 ? `<button class="btn-sec" data-t="prec">◀</button>` : ""}
        <button class="btn-go" data-t="suiv">${derniere ? "Terminer ✓" : "Suivant ▶"}</button>
      </div></div>`;
    fond.querySelector('[data-t="stop"]')!.addEventListener("click", () => fermer(true));
    fond.querySelector('[data-t="prec"]')?.addEventListener("click", () => ((sens = -1), i--, montrer()));
    fond.querySelector('[data-t="suiv"]')!.addEventListener("click", () => (derniere ? fermer(false) : ((sens = 1), i++, montrer())));
    cible?.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
    requestAnimationFrame(placer);
  };
  function placer(): void {
    const halo = fond.querySelector<HTMLElement>(".tuto-halo");
    const bulle = fond.querySelector<HTMLElement>(".tuto-bulle");
    if (!halo || !bulle) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    fond.classList.toggle("sombre", !cible);
    halo.hidden = !cible;
    if (!cible) return void bulle.removeAttribute("style");
    const r = cible.getBoundingClientRect();
    const m = 6;
    const haut = Math.max(4, r.top - m);
    const bas = Math.min(vh - 4, r.bottom + m);
    Object.assign(halo.style, { left: `${r.left - m}px`, top: `${haut}px`, width: `${r.width + 2 * m}px`, height: `${Math.max(0, bas - haut)}px` });
    const w = Math.min(380, vw - 24);
    bulle.style.width = `${w}px`;
    const h = bulle.offsetHeight;
    let top: number;
    if (vh - bas > h + 14) top = bas + 10;
    else if (haut > h + 14) top = haut - h - 10;
    else top = vh - h - 12; // la cible prend tout l'écran : bulle en bas
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), vw - w - 12);
    Object.assign(bulle.style, { position: "fixed", top: `${Math.max(12, top)}px`, left: `${left}px`, transform: "none" });
  }
  function touche(ev: KeyboardEvent): void {
    if (ev.key === "Escape") fermer(true);
    else if (ev.key === "ArrowRight" || ev.key === "Enter") fond.querySelector<HTMLButtonElement>('[data-t="suiv"]')?.click();
    else if (ev.key === "ArrowLeft") fond.querySelector<HTMLButtonElement>('[data-t="prec"]')?.click();
    else return;
    ev.preventDefault();
  }
  window.addEventListener("resize", placer);
  window.addEventListener("keydown", touche);
  montrer();
  return true;
}

function calque(): HTMLElement {
  const d = document.createElement("div");
  d.className = "tuto";
  document.body.append(d);
  return d;
}

function trouver(sel: string): HTMLElement | null {
  if (!sel.startsWith("panneau:")) return document.querySelector<HTMLElement>(sel);
  const titre = sel.slice(8);
  return [...document.querySelectorAll<HTMLElement>(".panneau")].find((p) => p.querySelector("h3")?.textContent?.trim().startsWith(titre)) ?? null;
}
