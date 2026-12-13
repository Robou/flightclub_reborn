# Flight Club Web — contexte pour Claude Code

## Le projet

Réécriture web du jeu **Flight Club** (Dan Burton, Java applet ~2002) : simulateur de vol libre
ultra minimaliste, low poly. But du jeu : vol de distance d'ascendance en ascendance, avec
chrono et circuit de balises. Parapente, deltaplane et planeur partagent **le même moteur
physique** — seule la polaire (et le rayon de virage) change.

**Objectif : faire revivre le jeu le plus à l'identique possible**, en Next.js + React Three
Fiber, hébergé sur **AWS Amplify**.

### Décisions de cadrage (validées)
- Architecture complète scaffoldée d'abord (tous les modules présents, logique à compléter)
- **Single player** uniquement (pas de réseau pour l'instant)
- Style **fidèle à l'original** : arcade rétro, minimal, low poly — pas de UI moderne type shadcn

## Source de référence Java

Repo : https://github.com/Robou/flightclub2026 (fork de Wingman4l7/flightclub, version `xc_src_3_02_09`)

```bash
git clone --depth 1 https://github.com/Robou/flightclub2026 ../flightclub-java
```

Avant de porter un fichier, **lire le `.java` correspondant**. Le portage est une traduction
fidèle, pas une refonte.

| Dossier Java | Rôle | Cible TS |
|---|---|---|
| `client/` | simulation, IA, tâche, caméra | `lib/physics`, `lib/ai`, `lib/task`, `lib/game` |
| `framework3d/` | moteur 3D maison, caméra, clock | remplacé par R3F (`components/game`) |
| `data/` + `*.txt` racine | formes 3D + polaires des engins | `lib/data` (loader à écrire) |
| `task/` | éditeur de tâches AWT | plus tard, composants React |
| `server/`, `XCNet.java` | multijoueur | hors périmètre |

Fichiers de données utiles à la racine Java : `paraglider.txt`, `hangglider.txt`,
`sailplane.txt`, `balloon.txt` (format : `TURN:`, `POLAR: speed sink , ...`, puis `OBJ3D:`
= liste de faces `f <t|f> "rrggbb" x y z, ...` — voir `framework3d/Obj3d.java`).
Sons : `beep0-3.wav` (copiés dans `public/sounds/`).

## Architecture

```
lib/types/      types partagés (Vec3 = [x,y,z], LiftSource, UIState, CameraMode…)
lib/math/       Tools3d.ts — port de framework3d/Tools3d.java
lib/physics/    Particle, Glider, Cloud, Trigger, LifeCycle — TS pur
lib/task/       TurnPoint, Task, (NodeManager)           — À FAIRE
lib/ai/         MovementManager, GliderAI                — À FAIRE
lib/game/       GameEngine (singleton, boucle de simu)   — À FAIRE
lib/data/       parsing des .txt (polaire + mesh)        — À FAIRE
stores/         Zustand — état UI uniquement             — À FAIRE
components/game Scene, GliderMesh, CloudMesh, Terrain, CameraRig — À FAIRE
components/ui   HUD : vario, boussole, messages          — À FAIRE
app/            pages Next (app router)
```

### Règles
1. **`lib/` n'importe jamais Three.js ni React.** La simu est du TS pur, testable seule.
2. **Zustand = état UI seulement** (HUD, mode caméra, pause). Les positions des planeurs /
   nuages ne passent jamais par le store : les composants R3F lisent le `GameEngine`
   directement dans `useFrame` et mutent les `ref` → zéro re-render React par frame.
3. `GameEngine.tick(dt)` est appelé depuis un seul `useFrame`. Le HUD est rafraîchi dans le
   store à fréquence réduite (~10 Hz).
4. **Repère** : la simu garde celui du Java (**Z vers le haut**, `p[2]` = altitude).
   Proposition à valider : `THREE.Object3D.DEFAULT_UP.set(0, 0, 1)` côté rendu pour éviter
   toute conversion. Ne jamais mélanger les deux conventions dans `lib/`.
5. Aléatoire déterministe via `SeededRandom` (équivalent du `new Random(0)` Java) pour que
   les thermiques soient identiques d'une partie à l'autre.
6. Composants R3F en `'use client'` ; le Canvas est chargé en `dynamic(..., { ssr: false })`.

## État d'avancement

| Fichier Java | Fichier TS | État |
|---|---|---|
| framework3d/Tools3d | lib/math/Tools3d.ts | ✅ |
| client/LiftSource | lib/types (interface) | ✅ |
| client/Particle | lib/physics/Particle.ts | ✅ |
| client/Glider + MovingBody | lib/physics/Glider.ts | ✅ |
| client/Cloud (+ LifeCycle) | lib/physics/Cloud.ts, LifeCycle.ts | ✅ |
| client/Trigger | lib/physics/Trigger.ts | ✅ |
| client/GliderType + *.txt | lib/data/ | ⬜ |
| client/TurnPoint, TurnPointManager, Task, Circuit | lib/task/ | ⬜ |
| client/Node, NodeManager | lib/task/ (simplifiable : carte unique) | ⬜ |
| client/Hill, Terrain, RoadManager | lib/physics/ + Terrain.tsx | ⬜ |
| client/MovementManager, GliderAI | lib/ai/ | ⬜ |
| client/GliderUser, GliderTask, GliderManager | lib/game/ | ⬜ |
| client/XCModel | lib/game/GameEngine.ts | ⬜ |
| client/XCCameraMan, framework3d/CameraMan | components/game/CameraRig.tsx | ⬜ |
| client/Variometer, Compass, DataSlider | components/ui/ | ⬜ |
| client/Tail | components/game/ (traînée) | ⬜ |

## Prochaines étapes (ordre conseillé)

1. `lib/data` : parser `*.txt` → `GliderTypeData` (polaire) + géométrie low poly
2. `lib/task` : TurnPoint, Task (vent, balises, triggers par défaut), circuit
3. `lib/ai` : MovementManager (aller vers un point, spiraler en thermique), GliderAI
4. `lib/game/GameEngine` : planeurs + nuages + triggers, temps de jeu, mode DEMO/USER
5. `stores/useUIStore` + HUD rétro
6. Composants R3F + CameraRig (7 modes, touches 1–7 comme l'original)
7. Clavier (cf. `INSTRUCTIONS.md` Java), page `app/game`
8. Déploiement Amplify (probablement `output: 'export'` : jeu 100 % client)

## Commandes

```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck  # tsc --noEmit — doit rester vert
```

## Façon de travailler avec Romain
- Réponses en **français**, claires et concises.
- Pour une correction, donner **les lignes à modifier**, pas le fichier entier régénéré.
- **Confirmer la direction avant une grosse génération** (plusieurs fichiers / module entier).
