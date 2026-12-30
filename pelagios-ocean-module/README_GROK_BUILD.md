# Pelagios — Guide d'intégration pour Grok Build (`OceanSystem`)

Ce module fournit un moteur d'océan **WebGL natif temps réel (60 FPS)** sans aucune dépendance externe ni texture image pré-existante, conçu pour les jeux de combat naval tactiques 2D en vue de dessus (`top-down`), du zoom rapproché sur un destroyer jusqu'à la vue carte stratégique complète de **50 km × 50 km**.

---

## 1. Structure des fichiers à copier dans votre projet

Copiez ces 4 fichiers en conservant leurs chemins relatifs (ES6 modules purs) :

```text
src/
├── ocean/
│   ├── OceanTextureGenerator.js   # Génère 2 textures 1024×1024 100% raccordables (< 15 ms) + export PNG
│   ├── OceanSystem.js             # Moteur WebGL principal + SDF euclidien exact des côtes
│   └── WakeSystem.js              # Sillages physiques (bras de Kelvin + panache d'hélices en virage)
└── shaders/
    └── ocean.glsl.js              # Shaders GLSL (zoom log2 infini, Fresnel, SSS, caustiques, ressac)
```

Aucune bibliothèque externe (`three`, `pixi`, etc.) n'est requise.

---

## 2. Architecture d'empilement dans un moteur 2D existant

La méthode la plus propre consiste à placer le `<canvas>` WebGL d'`OceanSystem` **juste derrière** votre `<canvas>` 2D (ou PixiJS / Phaser) transparent qui dessine les navires, projectiles et HUD :

```html
<div id="game-stage" style="position: relative; width: 100vw; height: 100vh;">
  <!-- Couche 0 : Océan WebGL + lagons + sillages physiques -->
  <canvas id="ocean-canvas" style="position: absolute; inset: 0; width: 100%; height: 100%;"></canvas>

  <!-- Couche 1 : Votre moteur 2D (navires, avions, obus, icônes tactiques) -->
  <canvas id="game-canvas" style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: auto;"></canvas>
</div>
```

> **Astuce si votre moteur 2D dessine déjà ses propres sprites d'îles** : passez `renderIslands: false` dans les options d'`OceanSystem`. Le shader rendra alors uniquement la mer, le dégradé lagon turquoise, les caustiques et le ressac autour des îles, en laissant vos propres visuels d'îles s'afficher au-dessus !

---

## 3. Convention de coordonnées et de caméra

Le moteur utilise les conventions standard des moteurs 2D :
- **Unités monde** : mètres (par exemple de `-25000` à `+25000` pour une carte de `50 km × 50 km`).
- **Axes** : `+X` vers la droite (Est), `+Y` vers le bas (Sud).
- **Angle navire (`angle`)** : radians (`0` = pointe vers `+X` / Est, `Math.PI / 2` = vers `+Y` / Sud).
- **Caméra (`{ x, y, zoom }`)** :
  - `x, y` : position monde (mètres) du centre de l'écran.
  - `zoom` : nombre de **pixels CSS par mètre** :
    - `zoom = 3.5` : gros plan tactique sur un destroyer de 110 m (~385 px à l'écran).
    - `zoom = 0.4` : vue escadre / lagon (~3 km de largeur).
    - `zoom = 0.025` : vue stratégique complète (~50 km × 50 km).

Synchronisation exacte avec un contexte Canvas2D :

```js
// Dans votre boucle de rendu 2D (au-dessus d'OceanSystem) :
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
ctx.clearRect(0, 0, width, height);
ctx.translate(width * 0.5, height * 0.5);
ctx.scale(camera.zoom, camera.zoom);
ctx.translate(-camera.x, -camera.y);
// Dessinez vos navires directement en coordonnées monde (mètres) !
```

---

## 4. Intégration complète en 20 lignes de code

```js
import { OceanSystem } from './src/ocean/OceanSystem.js';

// 1. Initialisation (accepte un <canvas> ou un <div> conteneur)
const ocean = new OceanSystem(document.getElementById('ocean-canvas'), {
  waveIntensity: 1.0,              // 0.3 (mer calme) à 1.8 (mer formée)
  cloudOpacity: 0.36,              // Intensité des ombres de nuages en altitude
  sunAzimuth: 38,                  // Direction solaire (degrés)
  sunElevation: 42,                // Hauteur solaire (degrés)
  currentVel: { x: 1.3, y: 0.55 }, // Courant marin en m/s (dérive des sillages)
  renderIslands: true,             // false si votre moteur dessine déjà les îles
});

// 2. Déclaration des îles (circulaires ET polygonales supportées)
ocean.setIslands(
  [
    { x: -1200, y: -450, radius: 520 },
    {
      polygon: [
        { x: 650, y: -620 },
        { x: 1480, y: -410 },
        { x: 1620, y: 310 },
        { x: 890, y: 540 },
        { x: 420, y: 60 },
      ],
    },
  ],
  {
    worldBounds: { minX: -25000, minY: -25000, maxX: 25000, maxY: 25000 },
    maxBeachDist: 650, // Largeur du dégradé lagon / hauts-fonds en mètres
    resolution: 768,   // Résolution du SDF euclidien exact (512 ou 768 recommandé)
  }
);

// 3. Boucle 60 FPS
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  // Transmettre les navires actifs (id unique obligatoire pour le suivi de trajectoire)
  ocean.setShips(
    myGame.ships.map((s) => ({
      id: s.id,
      x: s.x,
      y: s.y,
      angle: s.headingRad,
      speed: s.speedMetersPerSec, // ex: 15 m/s ≈ 30 nœuds
      length: s.lengthMeters,     // ex: 115 (destroyer) ou 260 (cuirassé)
      width: s.beamMeters,        // ex: 13 (destroyer) ou 33 (cuirassé)
    }))
  );

  ocean.update(dt);
  ocean.render({ x: camera.x, y: camera.y, zoom: camera.zoom });

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// 4. Redimensionnement fenêtre
window.addEventListener('resize', () => ocean.resize());
```

---

## 5. Référence API rapide

| Méthode | Description |
| :--- | :--- |
| `new OceanSystem(canvasOrContainer, options)` | Crée le contexte WebGL, génère les 2 textures 1024×1024 raccordables sur GPU (< 15 ms) et initialise `WakeSystem`. |
| `ocean.setIslands(islands, { worldBounds, maxBeachDist, resolution })` | Calcule la transformée de distance euclidienne exacte (SDF) pour les îles circulaires `{ x, y, radius }` et polygonales `{ polygon: [{x, y}] }`. |
| `ocean.setShips(ships)` | Met à jour les navires actifs. Un navire retiré du tableau laisse naturellement son sillage se dissoudre. |
| `ocean.update(dt)` | Avance la houle, les nuages, le ressac et la physique des rubans de sillages (`dt` en secondes). |
| `ocean.render({ x, y, zoom })` | Effectue le rendu complet (Passe 1 : océan + côtes SDF, Passe 2 : tous les sillages en un seul draw call). |
| `ocean.setOptions(partial)` | Modifie à chaud `waveIntensity`, `cloudOpacity`, `sunAzimuth`, `sunElevation`, `currentVel`, `renderIslands`. |
| `ocean.screenToWorld(sx, sy, camera)` | Convertit un clic écran (px CSS) en coordonnée monde (mètres). |
| `ocean.worldToScreen(wx, wy, camera)` | Convertit une coordonnée monde (mètres) en px CSS. |
| `ocean.exportTexturePNG('heightNormal' \| 'foamCaustics')` | Exporte `ocean_height_normal.png` ou `ocean_foam_caustics.png` en 1024×1024 sans perte. |
| `ocean.resize(w?, h?, dpr?)` | Synchronise le framebuffer WebGL avec la taille réelle du canvas. |
| `ocean.destroy()` | Libère proprement les programmes, buffers, textures WebGL et listeners. |

---

## 6. Bonnes pratiques de performance (60 FPS constants)

1. **Ne recréez pas le SDF à chaque frame** : appelez `ocean.setIslands(...)` uniquement au chargement d'une carte (ou lors d'une modification d'archipel).
2. **Identifiants stables (`id`)** : chaque navire doit conserver un `id` constant entre les frames afin que `WakeSystem` enregistre fidèlement sa courbe en virage.
3. **Rescaling DPR automatique** : `maxDpr: 2` (défaut) garantit une netteté Retina tout en évitant les surcharges fragment-shader sur écrans 4K/5K à DPR 3+.
4. **Perte de contexte WebGL** : gérée automatiquement (`webglcontextlost` / `webglcontextrestored`) avec régénération transparente des textures et du SDF.
