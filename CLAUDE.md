# Flight Club Web — contexte pour Claude Code

## Le projet

Réécriture web du jeu **Flight Club** (Dan Burton, applet Java 2001–2003) : simulateur de vol
libre ultra minimaliste, low poly, monde blanc. Vol de distance d'ascendance en ascendance,
course contre 9 pilotes IA autour d'un circuit de balises. Parapente, deltaplane, planeur
(et montgolfière) partagent **le même moteur** — seules la polaire et le rayon de virage changent.

**Objectif : le jeu le plus à l'identique possible**, jouable dans le navigateur (clavier,
souris, tactile), publié sur **GitHub Pages** : https://robou.github.io/flightclub_reborn/

État : **jeu complet et jouable** (mode démo, décollage, IA, thermiques, 7 caméras, HUD,
vario sonore, contrôles tactiles). Hors périmètre : multijoueur réseau, éditeur de tâches,
fichiers `.task` (seule la tâche par défaut existe, comme dans le repo Java).

## Source de référence Java

https://github.com/Robou/flightclub2026 (version `xc_src_3_02_09`)

```bash
git clone --depth 1 https://github.com/Robou/flightclub2026 ../flightclub-java
```

Le portage est une **traduction fidèle** : mêmes noms de classes et de méthodes, commentaires
d'origine conservés. Avant de modifier un comportement, relire le `.java` correspondant.

## Architecture

```
lib/math/       Tools3d (vecteurs), JavaRandom (port bit-exact de java.util.Random)
lib/data/       gliderFiles.ts (paraglider/hangglider/sailplane/balloon.txt embarqués),
                gliderTypes.ts (parseur : polaire, rayon de virage, polygones)
lib/sim/        la simulation, 1 fichier par classe Java :
  Game.ts         XCModelViewer + XCModel + Clock : boucle à pas fixe, touches, HUD
  Particle, Glider (+MovingBody), GliderTask, GliderUser (+Variometer), GliderAI
  MovementManager (+Circuit), Cloud (+LifeCycle, forme), Trigger, Node, NodeManager
  TurnPoint (+Manager), Task, RoadManager, GliderManager, CameraMan (+XCCameraMan), Tail
  render.ts       état → primitives (polygones, ombres, fils) sans Three.js
components/game/SceneRenderer.ts   rendu Three.js : éclairage plat CPU, brouillard, fils
components/game/GameLoop.tsx       useFrame → game.update(dt) → renderer.sync ; souris/molette
components/game/beeps.ts           décodage des WAV 8 bits d'origine + Web Audio
components/ui/  Hud (lignes de texte, vario, boussole), Controls (tactile, aide)
stores/hud.ts   Zustand : état UI uniquement, rafraîchi à 10 Hz
app/            page unique, Canvas chargé côté client (ssr: false)
scripts/simcheck.ts   test sans affichage de la simulation (npm run simcheck)
```

### Règles
1. **`lib/` n'importe jamais Three.js ni React.** La simu tourne seule (cf. `simcheck`).
2. **Zustand = UI seulement.** Le rendu lit le `Game` dans `useFrame` ; aucun re-render React par frame.
3. **Repère du Java partout** : x = est, y = nord, **z = haut** (`camera.up = (0,0,1)`).
   Unités : 3 unités = 1500 m (plafond `CLOUDBASE`), distance / 2 = km, 1 unité de temps = 1 s de jeu.
4. **Horloge** : simulation à pas fixe 60 Hz (`SIM_DT`), caméra à 60 Hz même en pause
   (« bullet time »), x10 en avance rapide. Les constantes « par tick » du Java (30 Hz)
   sont multipliées par `TICK_SCALE`.
5. **Rendu fidèle à Obj3d** : normale = 2 premières arêtes, faces arrière éliminées sur CPU,
   lumière fixe (1,1,-3) + ambiante 0.5, brouillard blanc qui commence au point visé et est
   total `depthOfVision` plus loin, pas de sol dessiné. Ombres et marquages au sol sont
   dessinés en premier sans test de profondeur.
6. Aléatoire déterministe pour les thermiques (`JavaRandom(0)`, même ciel que l'applet) ;
   formes des nuages aléatoires (`Math.random`, comme l'original).

### Écarts volontaires avec le Java
- Corrections de bugs : `y` en vol ne bascule plus l'avance rapide (fallthrough du `switch`),
  l'arrivée n'est plus recomptée à chaque tick, les IA réinitialisent leur état au redécollage.
- Avance rapide : tout le modèle accélère (le Java n'accélérait pas l'âge des nuages).
- Ajouts : contrôles tactiles, molette = zoom, clic sur le choix d'aile, aide (h), son (m),
  indicateurs [paused]/[x10], champ de vision conservé en mode portrait.

## Commandes

```bash
npm install
npm run dev          # http://localhost:3000
npm run typecheck    # doit rester vert
npm run simcheck     # simulation sans affichage
npm run build        # export statique dans out/
npm run build:pages  # idem avec le sous-chemin /flightclub_reborn (GitHub Pages)
```

## Déploiement

`.github/workflows/pages.yml` : à chaque push sur `main`, build + publication dans la branche
`gh-pages`. Réglage GitHub : Settings → Pages → Source « Deploy from a branch », `gh-pages` / root.
`public/.nojekyll` est indispensable (sinon le dossier `_next` est ignoré).

## Pistes
- Fichiers `.task` (format WIND / NUM_TURNS / NUM_TRIGGERS / NUM_ROADS, cf. `task/TaskDesigner.java`)
- Collines et ascendance dynamique (`Hill.java` est vide dans l'original)
- Classement / chronos enregistrés

## Façon de travailler avec Romain
- Réponses en **français**, claires et concises.
- Pour une correction, donner **les lignes à modifier**, pas le fichier entier régénéré.
- **Confirmer la direction avant une grosse génération** (plusieurs fichiers / module entier).
