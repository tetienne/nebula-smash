# Nebula Smash

Casse-briques spatial en HTML5 Canvas, sans dépendance ni build.

- Jouer en local : double-cliquer sur `index.html`.
- Héberger : copier le dossier tel quel sur n'importe quel hébergeur statique (GitHub Pages, Netlify, S3).

Contrôles : souris, flèches ou tactile pour bouger ; clic ou Espace pour lancer ; P pause ; M son ; S hangar (menu).

Code : `js/core.js` (boucle, physique, états), puis un fichier par module branché sur `window.G` :
`fx.js`, `bg.js`, `audio.js`, `levels.js`, `powerups.js`, `ui.js`.
