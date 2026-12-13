# Flight Club Web — contexte pour Claude Code

## Le projet

Réécriture web du jeu **Flight Club** (Dan Burton, applets Java 2001–2003) : simulateur de vol
libre ultra minimaliste, low poly, monde blanc. Publié sur **GitHub Pages** :
https://robou.github.io/flightclub_reborn/

**Objectif : le jeu le plus à l'identique possible**, jouable dans le navigateur (clavier,
souris, tactile). Deux versions historiques, deux moteurs, un seul front :

| Version | Moteur | Jeu |
|---|---|---|
| **3.02** (2003, défaut) | `lib/sim` | circuit triangle de 48 km à balises, 9 IA, parapente / delta / planeur / montgolfière, 7 caméras |
| **3.01** (2002, `?v=3.01`) | `lib/sim301` | « ridge & flatlands » : course de 100 km vers le nord, collines et vol de pente, deltaplanes seuls (10 IA dont 2 rigides roses), 2 jets, 4 caméras |

Choix de Romain pour la 3.01 : coller à l'esprit de l'époque — **uniquement les aéronefs de
cette version** (deltaplane), ses touches (z/x, a, espace), son texte gris clair, son aide.

Hors périmètre : multijoueur réseau, éditeur de tâches, fichiers `.task` (aucun n'a survécu).

## Sources de référence Java

- 3.02 : https://github.com/Robou/flightclub2026 (`xc_src_3_02_09`)
- 3.01 : https://github.com/Turbo87/flight-club — **utiliser le commit `1c740bb`** (« Imported
  Flight Club v3.01 source code », l'archive d'origine de Dan) ; la suite du repo est une
  refonte de 2014–2020 qui modifie des détails (touches, longueur des traînées de jets…).

```bash
git clone --depth 1 https://github.com/Robou/flightclub2026 ../flightclub-java
git clone https://github.com/Turbo87/flight-club ../flightclub-301 && git -C ../flightclub-301 checkout 1c740bb
```

Le portage est une **traduction fidèle** : mêmes noms de classes et de méthodes, commentaires
d'origine conservés. Avant de modifier un comportement, relire le `.java` correspondant.

## Architecture

```
lib/math/       Tools3d (vecteurs), JavaRandom (port bit-exact de java.util.Random)
lib/data/       glider*.ts : paraglider/hangglider/sailplane/balloon.txt embarqués + parseur
lib/sim/        moteur 3.02, 1 fichier par classe Java ; Game.ts = XCModelViewer + XCModel + Clock
  playable.ts     interface PlayableGame commune aux deux moteurs (touches, HUD, primitives)
  render.ts       état 3.02 → polygones / ombres / fils
lib/sim301/     moteur 3.01 : Game301 (XCGame + ModelViewer + Clock), FlyingDot (+Tail),
                Glider (+GliderUser, Variometer, JetTrail), MovementManager (+Circuit),
                Hill, Landscape, Sky (+Cloud, ThermalTrigger), CameraMan
components/game/SceneRenderer.ts   rendu Three.js commun, paramétré par RenderStyle
components/game/GameLoop.tsx       useFrame → game.update(dt) → renderer.sync ; souris/molette
components/game/beeps.ts           décodage des WAV 8 bits d'origine + Web Audio
components/ui/  Hud (texte, vario, boussole), Controls (tactile, aide, choix de version)
components/GameApp.tsx             choix du moteur (?v=), clavier, son
stores/hud.ts   Zustand : état UI uniquement, rafraîchi à 10 Hz
scripts/        simcheck.ts / simcheck301.ts : simulations sans affichage
```

### Règles
1. **`lib/` n'importe jamais Three.js ni React.** Les simus tournent seules (cf. `simcheck`).
2. **Zustand = UI seulement.** Le rendu lit le jeu dans `useFrame` ; aucun re-render React par frame.
3. **Repère du Java partout** : x = est, y = nord, **z = haut** (`camera.up = (0,0,1)`).
   - 3.02 : 3 unités = 1500 m (plafond), distance / 2 = km, 1 unité de temps = 1 s de jeu.
   - 3.01 : 2 unités = 1500 m (plafond 2), distance / 2 = km, temps en minutes (0,5 min/s, 2,5 en accéléré), vent du sud 0,3.
4. **Horloges** : pas fixe 60 Hz. 3.02 : constantes « par tick » (30 Hz) × `TICK_SCALE`, avance
   rapide = sous-pas ×10. 3.01 : grandeurs « par frame » de l'applet à 25 Hz × `FRAME` (25/60),
   compteurs en frames convertis par `frames(n)`, avance rapide = pas plus grands (comme l'original).
   La caméra tourne même en pause (« bullet time »).
5. **Rendu fidèle** (`RenderStyle`) : normale = 2 premières arêtes, faces arrière éliminées sur
   CPU, lumière fixe (1,1,-3). 3.02 : ambiante 0,5, ombres au sol plat dessinées en premier.
   3.01 : ambiante 0,3 + « under lighting » 0,3 sous les nuages, normale de signe opposé,
   ombres posées sur le relief (après le terrain, polygon offset). Brouillard blanc qui commence
   au point visé. Les fils au sol (routes, marquages) sont dessinés d'abord, sans profondeur.
6. 3.02 : aléatoire des thermiques déterministe (`JavaRandom(0)`). 3.01 : `Math.random` partout, comme l'original.

### Écarts volontaires avec le Java
- 3.02 : `y` en vol ne bascule plus l'avance rapide (fallthrough du `switch`), l'arrivée n'est
  plus recomptée à chaque tick, les IA réinitialisent leur état au redécollage ; l'avance rapide
  accélère tout le modèle (le Java n'accélérait pas l'âge des nuages).
- 3.01 : au bout d'une crête, l'applet mettait `nextMoveUser` à vie (les planeurs tournaient en
  rond pour toujours) ; on applique le correctif de Dan dans la 3.02 (virage de 10 frames puis
  retour vers l'autre bout) → vol de pente en allers-retours, comme le décrit la doc de 2002.
  Touches de debug non documentées (h/l plafond, k/l/m/n caméra) non reprises.
- Ajouts communs : contrôles tactiles, aide (h), son (m), choix de version en haut à gauche.
  3.02 seulement : molette = zoom, clic sur le choix d'aile, indicateurs [paused]/[x10].
- Bugs d'origine conservés en 3.01 : les ailes rigides roses perdent leur ×1,5 de vitesse au
  décollage (`setPolarIndex`), les tuiles derrière le joueur disparaissent, les jets font un
  bond au premier tick, l'espace est sans effet tant que le pilote auto du décollage est actif
  (reprendre la main avec z/x d'abord).

## Commandes

```bash
npm install
npm run dev          # http://localhost:3000  (?v=3.01 pour la version 2002)
npm run typecheck    # doit rester vert
npm run simcheck     # simulation 3.02 sans affichage
npm run simcheck301  # simulation 3.01 sans affichage
npm run build        # export statique dans out/
npm run build:pages  # idem avec le sous-chemin /flightclub_reborn (GitHub Pages)
```

## Déploiement

`.github/workflows/pages.yml` : à chaque push sur `main`, build + publication dans la branche
`gh-pages` (Pages : « Deploy from a branch », `gh-pages` / root). `public/.nojekyll` est
indispensable (sinon le dossier `_next` est ignoré).

## Pistes
- Fichiers `.task` 3.02 (format WIND / NUM_TURNS / NUM_TRIGGERS / NUM_ROADS, cf. `task/TaskDesigner.java`)
- Classement / chronos enregistrés

## Façon de travailler avec Romain
- Réponses en **français**, claires et concises.
- Pour une correction, donner **les lignes à modifier**, pas le fichier entier régénéré.
- **Confirmer la direction avant une grosse génération** (plusieurs fichiers / module entier).
