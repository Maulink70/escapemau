# CLAUDE.md — EscapeMau

## 1. Règles de travail avec Mauro (à respecter en permanence)

- **Toujours et uniquement répondre en français**, du premier au dernier message, même pour une courte phrase entre deux outils, même après un changement de modèle. Si un message part en anglais, reprendre immédiatement en français.
- **Rien n'est modifié, commité, poussé ni déployé sans le « go » explicite de Mauro.**
- Les questions à Mauro se posent **sous forme de formulaire** (cases à cocher, avec « Autre » libre) : c'est plus simple à gérer pour lui.
- Chaque action que Mauro doit faire lui-même s'explique **clic par clic**. Il travaille sur un **PC Windows** et un **smartphone / une tablette Android**.
- **Tester avant d'annoncer** : une fonction n'est « faite » qu'après vérification (compilation, tests, contrôle dans le navigateur Playwright de la session, ordinateur et téléphone). La fluidité réelle se juge sur les appareils de Mauro : le navigateur de la session calcule la 3D sans carte graphique.
- Avant d'affirmer qu'un accès fonctionne ou non, le vérifier soi-même (curl, connecteur, lecture du dépôt).
- Secrets (clés API) : **jamais** dans le chat ni dans GitHub. Le jeu n'en a besoin d'aucun.
- **Aucune génération payante** (images, sons, vidéos par kie.ai ou autre) sans l'accord de Mauro sur le coût, avant chaque génération.
- **Vercel ne sert qu'aux vraies mises en production** (règle de Mauro du 29/11/2026, valable pour tous ses projets) :
  - tous les essais se font **en local** dans la session (compilation, tests, navigateur Playwright) ; on ne met pas en ligne pour « voir si ça marche » ;
  - les **branches de travail ne déploient jamais** : `vercel.json` → `git.deploymentEnabled` avec `ccr-*` et `claude/*` à `false` ;
  - **un lot terminé et testé = une seule fusion dans `main` = un seul déploiement** ; les retouches se regroupent, y compris pendant un diagnostic avec Mauro ;
  - avant de fusionner, compter les déploiements du jour (`list_deployments`) : **au-delà de 10 dans la journée pour un projet, s'arrêter et demander à Mauro** ; la limite de 100 par jour vaut pour tous les projets ensemble et bloque toute mise en ligne pendant 24 heures.
- Pour vérifier une mise en ligne : lire `list_deployments` (état READY, commit) et faire **un seul** contrôle du site. Pas de boucle de requêtes sur l'adresse de production (page « Vercel Security Checkpoint » sinon).
- Mettre à jour la section **« État du projet »** de ce fichier avant chaque push, et regrouper les pushes.
- Une session Claude Code par étape du cahier des charges, pas une par retouche.
- **Jeu original** : EscapeMau s'inspire du genre « boîtes à mécanismes » sans reprendre le nom, les objets, les énigmes, les niveaux ni l'aspect d'un jeu existant.

## 2. Structure du dépôt

```
escapemau/
├── CLAUDE.md          ← ce fichier
├── README.md          ← présentation courte pour Mauro
├── vercel.json        ← compilation Vite ; les branches de travail ne déploient pas
├── package.json       ← dépendances ; `npm run build` = vérif. TypeScript + compilation ; `npm test`
├── vite.config.ts     ← Vite (racine app/, sortie dist/), manifeste PWA, service worker, numéro de version
├── app/               ← le jeu (application web installable) : index.html, public/ (icônes), src/
│   └── src/           ← main.ts, style.css, sauvegarde.ts (joueurs de l'appareil, progression et partie en cours de chacun),
│                        moteur/ : jeu.ts (rendu, caméra, déplacement, zoom, halo, finesse, pièces manipulables, sac,
│                                  carnet, temps de jeu, reprise d'une partie, scène de fin),
│                                  chemin.ts (marche libre : où l'on peut se tenir, trajet qui contourne les meubles),
│                                  examen.ts (objet tenu « en lévitation » devant les yeux, qu'on tourne ou qu'on emporte sous le doigt ; vignettes du sac),
│                                  entrees.ts (doigt et souris), formes.ts (formes simples, matières, symboles),
│                                  sons.ts (bruitages et ambiance fabriqués par le navigateur, sans aucun fichier son) ;
│                        niveaux/ : types.ts (Niveau, Lieu, sol et obstacles, ObjetInteractif, pièces, articles, assemblages, utilisations,
│                                   carnet, état sauvegardé, étapes du menu de test, sortie),
│                                   niveau1.ts (décor, lieux, objets, lumières, pièces, objets du sac, énigme du coffret, porte du fond) ;
│                        interface/ : interface.ts (choix du joueur, accueil, niveaux, pause, carnet, fin de niveau, messages, menu de test),
│                                     sac.ts (icône du sac, rangée de carrés, carré glissé sur un autre ou sur le décor),
│                                     gestes.ts (apprentissage des gestes : petite animation et phrase au bon moment)
├── modeles/           ← (étape 2) objets 3D : sources Blender (.blend) et exports (.glb), un dossier par niveau
├── outils/            ← tests/socle.e2e.cjs, sac.e2e.cjs, niveau.e2e.cjs et aides.e2e.cjs (tests de bout en bout dans le navigateur de la session),
│                        niveaux-sonores.cjs (mesure du volume de chaque bruitage, faute de pouvoir les écouter dans la session)
└── docs/              ← schémas des niveaux validés par Mauro (niveau-1.md + plan), references/ (images de style)
```

## 3. Cahier des charges validé (11/12/2026)

### 3.1 Objectif
Un jeu d'escape room en 3D, **par niveaux** : finir un niveau débloque le suivant. On trouve des objets, on les assemble entre eux, et ils actionnent des mécanismes (engrenages, tiroirs, serrures, gadgets) qui ouvrent des portes. Style : objets et boîtes à mécanismes qu'on manipule.

### 3.2 Appareils et forme
- Jeu web installable (**PWA**) : tablette et téléphone Android (au doigt), PC Windows (à la souris). Un seul code.
- **Téléphone en paysage** : sur téléphone, le jeu demande de tourner l'appareil à l'horizontale.
- **Jouable sans Internet** après une première ouverture avec connexion.
- Interface **entièrement en français**.
- Pour Mauro et ses proches : une adresse à donner, **sans compte**.
- Nom provisoire : **EscapeMau** (le vrai nom sera choisi quand l'histoire se précisera, au niveau 3).

### 3.3 Gestes

| Action | Au doigt | À la souris |
|---|---|---|
| Regarder autour de soi (360°) | glisser | cliquer-glisser |
| Se déplacer (partout dans la pièce) | toucher le sol, un meuble ou un mur | cliquer |
| Zoomer sur un objet ou un groupe d'objets | double appui | double clic |
| Manipuler (tiroir, manivelle, cadran) | glisser sur la pièce | cliquer-glisser |
| Revenir en arrière | bouton retour | bouton retour ou Échap |

- **Marche libre** (demande de Mauro du 11/12/2026) : on peut aller partout dans la pièce, même là où il n'y a rien à faire ; on va voir s'il y a un halo, et s'il n'y en a pas on repart.
- **Halo** : quand on s'approche d'un objet avec lequel on peut interagir, il se met légèrement en surbrillance, avec un halo autour de lui.
- **Vibration** brève du téléphone ou de la tablette quand un mécanisme s'enclenche (sans effet sur PC).

### 3.4 Le sac
(Refait à la demande de Mauro le 11/12/2026, après la livraison 3 : plus de grand panneau, plus de bouton « Prendre en main ».)
- Une **petite icône de sac en bas à gauche** ; un appui ouvre **une rangée de carrés à sa droite**, un par objet (un autre appui la referme). Le sac ouvert prend très peu de place : on continue de regarder, de marcher et de manipuler derrière.
- Tout objet ramassé va dans le sac et peut être récupéré plus tard.
- **Un appui sur un carré** : le sac se referme et l'objet vient **devant les yeux, en lévitation** (nom, description, bouton « Remettre dans le sac »). On le tourne en glissant **à côté** de lui, on le grossit en écartant deux doigts.
- **Tenir un objet = pouvoir l'emporter** : glisser **en partant de l'objet** tenu devant les yeux (sorti du sac, ou tout juste pris dans le décor) l'emporte sous le doigt ; on le lâche à l'endroit où l'on veut s'en servir. S'il ne sert pas là, il file dans le sac.
- On peut aussi **glisser un carré directement sur le décor** pour s'en servir, sans passer par la lévitation.
- **Glisser un carré sur un autre les assemble** : le **nouvel objet recomposé apparaît devant les yeux, en 3D**, prêt à être emporté.

### 3.5 Niveau 1 — le cabinet de curiosités
- Ambiance : **cabinet de curiosités mystérieux** (vieux manoir, objets étranges, symboles gravés, pénombre).
- Durée visée : **10 à 15 minutes**, accessible ; la difficulté monte aux niveaux suivants.
- **Schéma détaillé validé par Mauro le 11/12/2026 : `docs/niveau-1.md` et `docs/niveau-1-plan.png`** (à suivre pour coder le niveau). En résumé :
  1. On entre dans une **pièce en pénombre** : une faible lueur (fenêtre) laisse deviner les meubles et une table au centre. **On peut aller partout et tout manipuler dès le début, même dans le noir** (choix de Mauro du 11/12/2026, qui remplace le blocage prévu au schéma).
  2. **L'interrupteur** n'a pas de manette : poignée en bois (tiroir du bureau) + tige en laiton (étagère) s'assemblent dans le sac en **manette**, à poser dessus.
  3. L'interrupteur **allume le spot** qui éclaire la table au centre de la pièce : il sert à bien voir (les symboles surtout), il ne débloque plus rien.
  4. Sur la table, un **coffret allongé** : cadran à trois anneaux réglé sur **trois symboles cachés** (au fond d'une tasse, sur un tableau, sur le t-shirt d'une peluche posée sur l'étagère : idée de Mauro), tiroir qui donne un petit engrenage, grand engrenage dans la vitrine, les deux engrenages à poser à l'arrière, manivelle qui lève le couvercle.
  5. Le coffret cache **la clé** qui ouvre la porte du fond : niveau 2 débloqué.

### 3.6 Autres éléments du jeu
- **Écrans** : choix du joueur, accueil (Jouer / Continuer, niveaux avec cadenas), jeu, sac, carnet, pause (son, qualité, recommencer le niveau), fin de niveau.
- **Indices progressifs sur demande** : un bouton, trois paliers par étape (piste vague, piste précise, solution).
- **Carnet des indices vus** : symboles, lettres et documents déjà examinés, relisibles à tout moment.
- **Apprentissage des gestes** : dans la première minute, de petites animations montrent chaque geste au bon moment.
- **Énigmes lisibles par tous** (règle de conception pour tous les niveaux) : aucune énigme ne repose uniquement sur une couleur ou uniquement sur un son ; il y a toujours une forme ou un signe en plus.
- **Son** : bruitages des mécanismes + fond d'ambiance discret ; bouton pour couper.
- **Histoire** : volontairement floue aux niveaux 1 et 2 ; le scénario se précise et commence au niveau 3.
- **Sauvegarde sur l'appareil**, automatique (niveau atteint, sac, étapes résolues) ; pas de synchronisation entre appareils.
- **Plusieurs joueurs par appareil** : on choisit son prénom au lancement, chacun a sa progression.
- **Temps et indices par niveau** : affichés en fin de niveau et gardés dans l'écran des niveaux ; chronomètre discret pendant le jeu.
- **Rejouer un niveau terminé** depuis l'écran des niveaux, sans perdre l'accès aux suivants.
- **Scène de fin de niveau** : la clé tourne, la porte s'ouvre, la caméra avance.
- **Réglage de qualité** Basse / Moyenne / Haute, en plus de l'adaptation automatique à l'appareil.
- **Menu de test caché** (pour Mauro et Claude) : sauter directement à une étape d'un niveau.

## 4. Technique

- **Three.js** (3D dans le navigateur), **Vite + TypeScript**, PWA (`vite-plugin-pwa` : manifeste, service worker, hors ligne). **Aucun serveur**, aucune clé.
- Sauvegarde dans le stockage du navigateur (par joueur).
- Sons : Web Audio (bruitages courts + boucle d'ambiance).
- Objets 3D au format **glTF binaire (`.glb`)**, exportés de Blender, rangés dans `modeles/`.
- Chaque niveau est décrit à part (décor, points où l'on peut se rendre, objets, étapes, indices), pour qu'ajouter un niveau ne touche pas au moteur.
- La maquette de l'étape 1 est faite de **formes simples** (cubes, cylindres, couleurs unies) ; chaque objet de la maquette doit pouvoir être remplacé plus tard par son `.glb` sans changer l'énigme.
- Finesse de l'image adaptée à l'appareil (résolution, ombres), avec réglage manuel.

### Blender (étape 2)
- Les beaux objets se font dans **Blender sur le PC de Mauro**, dans une **session Claude Code locale** (extension « MCP for Blender », pilotée depuis la tablette par Remote Control) : même montage que pour Maison 3D.
- La session locale travaille dans une copie du dépôt sur le PC et pousse les `.blend` et les `.glb` dans `modeles/` ; la session cloud les intègre au jeu.
- Une session cloud ne voit pas le Blender ouvert sur le PC : ne pas chercher à piloter Blender depuis le cloud.
- Chaque pièce mobile (tiroir, couvercle, engrenage, manivelle) est un objet séparé, nommé, avec son origine sur son axe de mouvement ; les mouvements sont joués par le jeu.
- **Style visé pour le coffret** (quatre images de référence de Mauro, faites par lui avec un générateur d'images, rangées dans `docs/references/` ; forme retenue : **coffre allongé**, images 1 et 3) : coffre en laiton vieilli, cornières rivetées aux angles, engrenages apparents, cadrans gravés de symboles, serrure ouvragée, manivelle, petits tiroirs, posé sur une table en vieux bois sous une lampe chaude. Consigne de Mauro : **dans ce style, mais en plus simple** (ses images ont trop de détails). Règle retenue : seuls les mécanismes qui servent à une énigme sont de vraies pièces 3D mobiles ; les gravures, rayures et petits ornements passent par les textures ; pas de mécanisme décoratif qui ait l'air manipulable.

## 5. Comment tester

- `npm run build` (vérification TypeScript + compilation dans `dist/`).
- `npm test` : lance `outils/tests/socle.e2e.cjs`, `outils/tests/sac.e2e.cjs`, `outils/tests/niveau.e2e.cjs` puis `outils/tests/aides.e2e.cjs`. Chacun démarre lui-même `vite preview` (port 4173, qui doit être libre) et joue dans le navigateur Playwright de la session. Socle : ordinateur à la souris, téléphone en paysage au doigt, relance hors ligne. Sac : du tiroir à la lumière à la souris (objet tenu qu'on tourne ou qu'on emporte, rangée de carrés, assemblage, carré glissé sur le décor), puis au doigt sur tablette (double appui, pincement, tiroir tiré, objet attrapé du doigt, assemblage), téléphone et tablette à la verticale. Niveau : le niveau 1 joué du début à la fin à la souris (carnet, cadran, engrenages, manivelle, clé, scène de fin), sauvegarde et reprise après rechargement, écran des niveaux, rejouer, second joueur, étapes du menu de test, tablette et téléphone au doigt. Aides : indices (trois pistes, question avant la solution, compte gardé avec la partie et affiché à la fin), sons (journal des bruitages demandés, ambiance, bouton pour couper), réglage de qualité, apprentissage des gestes à la souris et au doigt, pause et indices sur téléphone. `node outils/tests/<test>.e2e.cjs <url> <dossier de captures>` pour viser un serveur déjà lancé. Durée : une demi-heure en tout (la 3D est calculée sans carte graphique).
- Chaque test commence par créer un joueur sur l'écran « Qui joue ? » (`#champ-prenom`, `#btn-creer-joueur`), puis `#btn-jouer`.
- Les tests pilotent le jeu par `window.__jeu` (`etat()`, `aLEcran(id ou [x, y, z])`, `allerA`, `allerAuPoint(x, z)`, `zoomerSur`, `revenir`, `allumer`, `recommencer`, `lancer(partie ou null)`, `partie()`, `sauterA(idEtape)`, `listeEtapes`, `listeObjets`, `listeLieux`, `listePieces`, `listeArticles`, `actionner(idPiece)`, `donner(idArticle)`, `ouvrirSac`, `fermerSac`, `montrerArticle(idArticle)`, `assembler(a, b)`, `utiliserA(idArticle, x, y)`, `indice()` (aide de l'étape en cours, sans rien compter), `demanderIndice()` (piste suivante, comptée), `reglerQualite('auto' | 'basse' | 'moyenne' | 'haute')`, `sons.activer(oui)`, `sons.jouer(nom)`). `etat()` donne aussi `lieu` (identifiant du lieu marqué où l'on se tient, `null` ailleurs), `position` [x, z], `camera`, `examen` (pièce du décor tenue devant les yeux), `montre` (objet du sac tenu devant les yeux), `porte` (objet emporté sous le doigt), `sac`, `sacOuvert`, `pieces` (valeur de chaque pièce : ouverture d'un tiroir, cran d'un anneau, état d'une bascule), `halos`, `carnet` (identifiants des notes), `propre` (avancée de l'énigme : `manette`, `cadran`, `petit`, `grand`, `couvercle`, `vitrine`, `cle`), `temps`, `chrono`, `fini`, `indices` (pistes demandées), `paliers` (pistes vues par étape), `qualite`, `ombres`, `ratioPixels` et `sons` (`actif`, `enMarche`, `ambiance`, `derniers` : les quarante derniers bruitages demandés, même quand le son est coupé).
- **Les sons ne s'entendent pas dans la session** : les tests vérifient qu'ils sont demandés au bon moment, pas qu'ils sont agréables. Après toute retouche de `sons.ts`, lancer `node outils/niveaux-sonores.cjs http://localhost:4173/` (jeu compilé servi par `npx vite preview --port 4173`) : il calcule chaque bruitage hors temps réel et donne sa crête, son niveau moyen et sa durée. Un bruit filtré dans les graves perd presque tout son volume (les premiers pas, grincements et tiroirs sortaient à moins de 0,06 de crête, donc inaudibles). C'est Mauro qui juge le résultat à l'oreille sur ses appareils.
- Écran de la leçon de geste : `#geste` (`hidden` quand rien n'est montré, `data-geste` = `regarder`, `marcher`, `zoomer`, `approcher` ou `retour`). Les gestes connus d'un joueur sont dans sa fiche (`gestes`) ; les réglages de l'appareil (`reglages` : `son`, `qualite`) sont communs à tous les joueurs.
- `aLEcran(idPiece)` donne le milieu de la pièce, sauf pour un tiroir : sa façade (son milieu est caché dans le meuble). Une pièce ne se touche pas à travers une surface pleine du décor (un couvercle, un plateau) ; une vitre laisse passer l'appui et la pièce répond par son refus (« La porte vitrée est fermée par un loquet. »).
- **Objet tenu devant les yeux dans les tests** : il est au milieu de l'écran ; un glissement qui part du milieu l'emporte (`etat().porte`), un glissement qui part d'un coin le fait tourner. Pour porter un objet du sac : appui sur son carré (`.case[data-article="…"]`), attendre `montre`, puis glisser du milieu de l'écran jusqu'à la cible (aide `porter` de `niveau.e2e.cjs`).
- **Gestes au doigt dans les tests** : le navigateur de la session met plus d'une demi-seconde à répondre à chaque commande tactile. Un appui ou un double appui doit donc partir **d'un bloc** (`Promise.all` des commandes `Input.dispatchTouchEvent`, comme le fait `touchscreen.tap`), sinon il dure trop longtemps pour être reconnu par le jeu.
- **Menu de test caché** : ajouter `?test` à l'adresse, ou 5 appuis rapides sur le numéro de version (écran « Qui joue ? », accueil ou pause ; mémorisé sur l'appareil). Un panneau « Menu de test » s'affiche alors dans le jeu (`?test=0` ou « Quitter le mode test » l'enlève) : **sauter à une étape** du niveau (début, manette assemblée, lumière, cadran résolu, deux engrenages dans le sac, engrenages posés, clé dans le sac, clé dans la serrure), allumer / éteindre, aller à un lieu, zoomer sur un objet, mettre un objet dans le sac, recommencer, images par seconde.
- Chromium préinstallé, WebGL 2 en rendu logiciel (`--enable-unsafe-swiftshader`) : lent (10 à 17 images par seconde) mais fidèle ; la fluidité réelle se juge sur les appareils de Mauro.
- Mauro teste ensuite chaque lot mis en ligne sur sa tablette, son téléphone et son PC, et fait son retour.

## 6. Hébergement

- **Vercel**, projet `escapemau` créé par Mauro le 11/12/2026, relié au dépôt GitHub `Maulink70/escapemau` (dépôt **public**), équipe « Mauro's projects » (`team_Er2uxC1VwpMmUIBqUmN1MbjV`), branche de production `main`.
- URL : **https://escapemau.vercel.app**
- Identifiant du projet Vercel : `prj_yWIkd4SV4z0wD73Z319c3SRKQr04`.
- Limite : 100 déploiements par jour, tous projets de Mauro confondus (voir la règle Vercel en section 1).

## 7. Environnement Claude Code

- Travailler en session **cloud** dans l'environnement **Maulink** (réseau sans restriction).
- Test réseau du 11/12/2026 : joignables registry.npmjs.org, cdn.jsdelivr.net, unpkg.com, fonts.googleapis.com, fonts.gstatic.com, github.com, api.github.com, api.vercel.com, escapemau.vercel.app, api.kie.ai, api.polyhaven.com, ambientcg.com, freesound.org, download.blender.org.
- Règle : **un domaine ou une variable ajouté(e) à l'environnement ne s'applique qu'aux sessions ouvertes après l'enregistrement.**
- Connecteurs utiles : GitHub, Vercel, kie.ai (images et textures, avec accord sur le coût), MBrain (mémoire des projets de Mauro : `contexte_projet`, décisions).
- Blender : uniquement en session locale sur le PC de Mauro (voir section 4).

## 8. Ordre de construction

### Étape 1 — Maquette jouable du niveau 1, en formes simples (session cloud)
1. **Socle** : projet, application installable, hors ligne, téléphone en paysage ; pièce, regard à 360°, déplacement par appui, zoom par double appui, halo ; menu de test caché.
2. **Manipulation et sac** : tirer, tourner, basculer ; icône du sac, ouverture en grand, examen en 3D, assemblage en un nouvel objet 3D, utilisation sur le décor ; vibration aux déclics.
3. **Niveau 1 complet** : interrupteur, spot, coffret, clé, porte ; sauvegarde, plusieurs joueurs, écran des niveaux, rejouer, temps et indices par niveau, carnet, scène de fin.
4. **Indices et sons** : indices à trois paliers, bruitages et ambiance, apprentissage des gestes, réglage de qualité.

Puis une mise en ligne, et essai par Mauro sur tablette, téléphone et PC.

### Étape 2 — Habillage Blender du niveau 1 (session locale sur le PC)
Un objet témoin pour fixer le style (matières, lumière), puis le coffret, la pièce, l'éclairage ; intégration des `.glb` par la session cloud.

### Étape 3 — Niveau 2
Contenu à définir avec Mauro.

### Étape 4 — Scénario
À partir du niveau 3.

## 9. À prévoir du côté de Mauro (guidé clic par clic le moment venu)
- Projet Vercel relié au dépôt (fait le 11/12/2026).
- Essayer chaque lot sur ses appareils et faire son retour.
- Étape 2 : ouvrir une session locale avec Blender sur son PC, dans une copie du dépôt.

## 10. État du projet

- 11/12/2026 : cahier des charges validé (questionnaire, trois ajouts de Mauro : halo, sac en icône qui s'ouvre en grand, objet assemblé visible en 3D ; 12 améliorations retenues). Projet Vercel créé par Mauro et vérifié (READY, escapemau.vercel.app, page vide tant que rien n'est fusionné dans `main`). Dépôt mis en état : `CLAUDE.md`, `README.md`, `.gitignore`, `vercel.json` sur la branche de travail. Décision : on reste en session cloud pour le jeu, session locale sur le PC seulement pour Blender (étape 2).
- 11/12/2026 (suite) : schéma du niveau 1 validé par Mauro (`docs/niveau-1.md`, plan en image) avec sa modification : les trois symboles sont au fond d'une tasse, sur un tableau et sur le t-shirt d'une peluche. Forme du coffret : coffre allongé. Ses quatre images de style rangées dans `docs/references/` (allégées à 1400 px).
- 11/12/2026 (moteur) : question de Mauro sur Unreal Engine (possible, mais pas de version navigateur : programme à installer, tout en local sur le PC). Son choix : **web maintenant (Three.js), on tranche après la maquette** entre « Blender + web » et « refaire dans Unreal » pour la version habillée.
- **Livraison 1 (socle) codée et testée le 11/12/2026** :
  - Application installable (manifeste plein écran en paysage, icônes provisoires « trou de serrure »), jouable hors ligne (service worker, bouton « Nouvelle version disponible » à l'accueil), écran « tourne ton téléphone » à la verticale sur téléphone.
  - Pièce du niveau 1 en formes simples (6 × 5 m : bureau, étagère, vitrine, tableau, table et lampe, coffret allongé, deux portes, interrupteur), en pénombre au départ. Les symboles (lune dans la tasse, étoile sur la peluche, œil sur le tableau) sont déjà posés.
  - Gestes : glisser = regarder à 360°, appui sur une marque au sol ou sur un meuble = s'y rendre, double appui = vue rapprochée (on tourne autour de l'objet en glissant, pincement ou molette pour s'approcher), bouton Retour ou Échap. Halo sur les objets du lieu où l'on se trouve. Dans le noir, seuls l'entrée, le bureau, l'étagère et l'interrupteur sont accessibles (« Il fait trop sombre pour aller par là. »).
  - Lieux : A Entrée, B Bureau, C Étagère, D Interrupteur ; après la lumière : E Table, F Vitrine, G Porte du fond, T Tableau (lieu ajouté par rapport au plan, pour voir le tableau de près).
  - Pas encore : manipulation, sac, énigmes (l'interrupteur ne s'actionne que par le menu de test), sauvegarde, sons, indices.
  - Finesse de l'image ajustée toute seule selon les images par seconde. Défaut trouvé et corrigé pendant les tests : l'écran clignotait en noir une image à chaque ajustement.
  - Tests : `npm run build` ; `npm test` = 32 vérifications réussies sur 32 (ordinateur, téléphone, hors ligne).
- **Livraison 1 en ligne le 11/12/2026** (commit `9d1d510` fusionné dans `main` par avance rapide, sans pull request ; 2e déploiement du jour pour ce projet, les pushes de la branche de travail n'en ont déclenché aucun). Vérifiée en production par un seul contrôle : page servie, version affichée, pièce en pénombre puis éclairée, manifeste et service worker en place, aucune erreur JS.
- **Retour de Mauro sur la livraison 1 (11/12/2026, tablette)** : il ne pouvait pas dézoomer « correctement » (seul le bouton Retour, trop discret en haut à gauche, le permettait) ; il veut voir la tasse « en lévitation » devant ses yeux quand il la prend ; le tiroir du bureau ne s'ouvrait pas ; pas de sac en bas à gauche ; la tige ne se prenait pas. Ses choix (formulaire) : **go pour la livraison 2 avec mise en ligne dès qu'elle est testée** ; bouton Retour **en haut à gauche, plus gros**, et dézoom à deux doigts qui ramène dans la pièce ; tasse et peluche **reposées à leur place** après examen (seuls les objets utiles vont dans le sac) ; tiroir : **un appui l'ouvre, et on peut aussi le tirer**.
- **Livraison 2 (manipulation et sac) codée et testée le 11/12/2026** :
  - **Pièces manipulables** (`types.ts` : `Glissiere`, `Bascule`, `Rotatif`, `Ramassable`, marquées par `userData.piece`, rattachées à un objet interactif) : elles se manipulent en vue rapprochée, par un appui ou en glissant. Tiroir du bureau (un appui l'ouvre ou le referme, on peut le tirer ; lâché en route, il finit sa course du côté le plus proche), trois anneaux du cadran (un appui = un cran, ou on les tourne ; ils s'alignent sur le cran le plus proche ; pas encore d'énigme derrière), manette de l'interrupteur (appui ou glissement → lumière).
  - **Objet tenu en lévitation** (`moteur/examen.ts`) : un appui sur la poignée, la tige, la tasse ou la peluche les amène devant les yeux, sur un voile sombre, bien éclairés ; on les tourne en glissant, on les grossit en écartant deux doigts (ou molette). Bouton « Mettre dans le sac » (poignée, tige : l'objet file vers l'icône du sac, puis retour automatique dans la pièce quand il n'y a plus rien à faire là) ou « Reposer » (tasse, peluche : elles retournent à leur place). Retour et Échap font la même chose que ce bouton. La lune se lit au fond de la tasse en la penchant.
  - **Sac** (`interface/sac.ts`) : icône en bas à gauche avec le nombre d'objets ; un appui l'ouvre en grand (panneau à gauche, en bas sur une tablette tenue à la verticale) : vignettes 3D des objets, objet choisi en 3D à droite (on le tourne), nom et description. Glisser un objet sur un autre les assemble (poignée + tige = **manette**, montrée en 3D avec un éclat) ; refus : « Ces deux objets ne vont pas ensemble. ». Glisser un objet hors du panneau referme le sac et le pose sur le décor là où on le lâche ; ou bouton « Prendre en main » puis un appui sur le décor. Refus : « Ça ne va pas ici. », « Approche-toi d'abord. ».
  - **Interrupteur** : la manette glissée dessus s'y emboîte ; un appui (ou un glissement) la bascule → « Clac ! », le spot s'allume.
  - **Sortie de la vue rapprochée** : bouton Retour plus gros (60 px de haut, couleur laiton), Échap, et **dézoom** (resserrer deux doigts ou molette vers l'arrière au-delà du recul maximal).
  - Phrases d'aide en arrivant devant un objet (« Appuie sur le tiroir pour l'ouvrir, ou tire-le vers toi. »…), deux fois au plus chacune. Halo en vue rapprochée sur ce qu'on peut prendre. Vibration brève à chaque déclic (téléphone et tablette).
  - « Recommencer » reconstruit tout le niveau (`Jeu` reçoit une fabrique de niveau). Menu de test : « Mettre dans le sac ».
  - Technique : l'objet tenu est dessiné par une passe à part (`PasseExamen`), après le halo et par-dessus la pièce ; la profondeur est effacée entre les deux (le réglage `clearDepth` de la passe standard de Three.js l'efface au mauvais moment).
  - Pas encore : énigme du coffret (anneaux sans effet, tiroir du coffret, engrenages, manivelle, clé, porte), vitrine, carnet, sauvegarde, joueurs, sons, indices.
  - Tests : `npm run build` ; `npm test` = socle 32 sur 32 + sac 56 sur 56 (ordinateur, tablette au doigt, téléphone, tablette à la verticale).
- **Livraison 2 en ligne le 11/12/2026** (commit `548fa96` fusionné dans `main` par avance rapide, sans pull request ; 3e déploiement du jour pour ce projet). Vérifiée en production par un seul contrôle, au doigt en taille tablette : version affichée, icône du sac, tiroir ouvert d'un appui, poignée en lévitation puis rangée dans le sac, aucune erreur JS.
- **Retour de Mauro sur la livraison 2 (11/12/2026)** : « Je dois pouvoir me bouger partout dans la pièce, même s'il n'y a rien à faire. Partout où il y a un objet, une étagère ou quelque chose, je dois pouvoir aller voir s'il y a une surbrillance. » Ses choix (formulaire) : **marche libre + meubles** ; **partout et tout actif, même dans le noir** (l'interrupteur ne sert plus qu'à mieux voir) ; **go pour coder, mise en ligne avec la livraison 3** (un seul déploiement).
- **Marche libre codée et testée le 11/12/2026 (pas encore en ligne : part avec la livraison 3)** :
  - Le joueur a une position libre (x, z) ; les lieux marqués (A à G, T) restent de bons points de vue où l'on va en touchant leur marque ou leur meuble.
  - Un appui sur le **sol** : on marche jusqu'à ce point, sans changer la direction du regard. Un appui sur un **mur ou un élément du décor** sans lieu (fenêtre, lampe…) : on va se placer à 0,95 m devant et on le regarde. Un appui sur un meuble ou un objet éloigné : on va à son lieu, comme avant.
  - `moteur/chemin.ts` : `contraindre` (on reste à 0,4 m des murs et des meubles ; un point dans un meuble est ramené au bord le plus proche) et `chemin` (ligne droite si rien ne gêne, sinon plus court trajet par les coins des meubles). Le niveau déclare `sol` et `obstacles` (emprise au sol de la table, du bureau, de l'étagère, de la vitrine). Avant, on traversait la table en allant de l'entrée à la porte du fond.
  - **À portée** : un objet a son halo, se regarde de près (double appui) et reçoit un objet du sac dès qu'on est à moins de 1,4 m de lui (ou sur son lieu). Un objet dont on peut faire le tour (le coffret) se regarde d'abord du côté où l'on se tient.
  - **Plus de blocage dans le noir** : `accessibleDansLeNoir` et « Il fait trop sombre pour aller par là. » supprimés.
  - À l'arrivée sur un point du sol, le regard garde sa direction mais se relève s'il plongeait vers le sol.
  - Réglage trouvé aux tests : à 1,6 m de portée, le coffret et le tiroir s'allumaient ensemble au milieu de la pièce ; ramené à 1,4 m.
  - Tests : vérifications de marche libre ajoutées à `socle.e2e.cjs` (sol à la souris et au doigt, contournement de la table, point dans un meuble ou un mur, fenêtre, table accessible dans le noir) ; `npm test` = socle 40 sur 40 + sac 56 sur 56. Le double appui au doigt du test téléphone part désormais d'un bloc, comme dans le test du sac (il avait échoué une fois par lenteur du navigateur de la session).
- **Livraison 3 (niveau 1 complet) codée et testée le 11/12/2026** (go de Mauro : « toute la livraison 3 », puis une seule mise en ligne avec la marche libre) :
  - **Énigme du coffret** (grossi de 30 % pour que le cadran se lise) : trois anneaux de six symboles gravés chacun ; un appui = un cran, ou on les tourne du doigt ; la lune (anneau extérieur), l'étoile (anneau du milieu) et l'œil (anneau du centre) n'existent chacun que sur un seul anneau ; les trois sous le repère → « Clic ! », le petit tiroir du côté droit se libère (verrouillé avant) → **petit engrenage**. **Vitrine** : loquet à soulever, la porte vitrée s'ouvre → **grand engrenage** (pas avant). **Arrière du coffret** : chaque engrenage glissé sur le coffret se pose tout seul sur son axe, à condition de regarder le coffret par l'arrière (« Fais-en le tour » sinon). **Manivelle** (côté gauche) : six appuis, ou on la tourne ; elle tourne dans le vide tant qu'il manque une roue ; les roues tournent, le couvercle se lève → **clé**. **Porte du fond** : la clé glissée sur la serrure, un appui la tourne.
  - **Scène de fin** : on se place devant la porte, elle s'ouvre sur un couloir éclairé, on avance au travers, fondu, puis écran « Niveau 1 terminé » (temps, indices utilisés, meilleur temps, niveau 2 débloqué « il arrive bientôt »).
  - **Carnet** (bouton en bas à droite) : le cadran, la lune (tasse penchée en main, ou vue de dessus de près), l'étoile (peluche vue de près ou prise) et l'œil (tableau vu de près) s'y notent tout seuls, avec le dessin du symbole ; bulle « Noté dans le carnet : … » et pastille « ! ».
  - **Joueurs** : écran « Qui joue ? » au premier lancement (prénom), puis accueil direct s'il n'y a qu'un joueur ; « Changer de joueur », ajout, suppression en deux appuis ; chaque joueur a sa progression. **Sauvegarde automatique** sur l'appareil (`localStorage`, clé `escapemau-sauvegarde-v1`) : après chaque action, toutes les 5 secondes et à la mise en arrière-plan ; « Continuer (temps) » reprend au même endroit avec le sac, les tiroirs, le cadran, la lumière et le carnet.
  - **Écran des niveaux** : niveau 1 avec meilleur temps et indices, niveau 2 sous cadenas jusqu'à la fin du 1 ; « Rejouer » repart de zéro sans perdre le meilleur temps. **Chronomètre discret** en haut à droite, arrêté pendant la pause. Pause : temps de jeu, « Recommencer le niveau » en deux appuis, « Retour à l'accueil ».
  - Technique : le niveau sait dire et reprendre son état (`sauver` / `restaurer`, `EtatNiveau`), le moteur compose une `Partie` (état + position + regard + temps + indices) ; les étapes du menu de test sont des états auxquels on saute ; vue rapprochée d'un objet allongé : `glissement` décale la vue vers le bout par lequel on le regarde (le tiroir du coffret sortait de l'image).
  - Défauts trouvés et corrigés pendant les tests : cadran trop petit ; tiroir du coffret hors de l'image vu de côté ; petit engrenage caché derrière la façade de son tiroir (il est maintenant debout) ; la lune n'était jamais notée quand on penchait la tasse tenue en main ; après la fin, la pièce restait sur le couloir derrière les menus.
  - Pas encore (livraison 4) : indices à trois paliers (le compteur affiche 0), sons, apprentissage des gestes, réglage de qualité dans la pause.
  - Tests : `npm run build` ; `npm test` = socle 41 sur 41 + sac 56 sur 56 + niveau 65 sur 65.
- **Livraison 3 et marche libre en ligne le 11/12/2026** (commit `43424eb` fusionné dans `main` par avance rapide, sans pull request ; 4e déploiement du jour pour ce projet). Vérifiée en production par un seul contrôle, au doigt en taille tablette : version affichée, écran « Qui joue ? », accueil, marche jusqu'à un point du sol, coffret vu de près (cadran noté dans le carnet), tiroir du coffret verrouillé, sac, carnet et chronomètre à l'écran, aucune erreur JS.
- **Retour de Mauro sur la livraison 3 (11/12/2026)** : « cliquer sur un objet ça veut dire le tenir en main, il lévite et je peux le placer dans l'endroit ad hoc ; c'est ennuyeux de cliquer sur "Prendre en main" et ensuite d'aller le chercher en bas à gauche » ; le sac ouvert prenait trop de place ; il veut des carrés qu'on glisse directement à l'endroit voulu, ou sur lesquels on appuie pour que l'objet apparaisse en face (le sac se referme) ; l'assemblage par glissement reste. Ses choix (formulaire) : **glisser en partant de l'objet = l'emporter** (glisser à côté = le tourner) ; **carrés en bas, à droite de l'icône** ; **go pour coder, mise en ligne avec la livraison 4** (un seul déploiement).
- **Sac refait, codé et testé le 11/12/2026 (pas encore en ligne : part avec la livraison 4)** :
  - Le grand panneau, la fiche, le bouton « Prendre en main » et la pastille « objet en main » sont supprimés. L'icône du sac ouvre et referme une **rangée de carrés** à sa droite (68 px, 58 px sur téléphone ; ils remontent sur une seconde rangée s'il y en a trop) ; sac vide : « Ton sac est vide. ». Sac ouvert, on regarde, on marche et on manipule comme d'habitude ; il se referme tout seul quand il est vide. Les messages remontent au-dessus de la rangée.
  - **Appui sur un carré** : le sac se referme, l'objet vient devant les yeux (voile sombre, nom, description sous le nom, bouton « Remettre dans le sac » ; Retour et Échap font pareil).
  - **Emporter** (`Jeu.emporter` / `deposer`, `Examen.surObjet` / `porter` / `adopter`) : un glissement qui part de l'objet tenu devant les yeux l'emporte : le voile s'efface, l'objet rapetisse et suit le doigt, les halos de la pièce reviennent. Lâché sur un élément du décor à portée : il sert (ou « Ça ne va pas ici. », ou le refus de l'énigme) ; trop loin : « Approche-toi d'abord. » ; sur rien, ou sur l'icône du sac : il file dans le sac. Vaut aussi pour un objet **tout juste pris dans le décor** (poignée, tige, engrenages, clé) : il entre dans le sac à l'instant où on l'attrape, puis sert directement s'il est lâché au bon endroit. Le milieu de l'objet compte toujours comme « sur l'objet », même s'il est creux (trou d'une roue). La tasse et la peluche (qu'on repose) tournent toujours, d'où que parte le doigt.
  - **Carré glissé** : sur un autre carré → assemblage, et le nouvel objet apparaît aussitôt devant les yeux (« Tu as assemblé : Manette. Fais glisser l'objet là où tu veux t'en servir. ») ; sur le décor → il sert, comme avant (image de l'objet sous le doigt).
  - Phrases d'aide (deux fois au plus chacune) : « Fais glisser l'objet pour l'emporter, ou glisse à côté pour le tourner. », « Fais glisser l'objet là où tu veux t'en servir. ».
  - `etat()` : `selection` et `enMain` disparaissent, `montre` et `porte` arrivent ; `prendreEnMain` et `selectionner` sont remplacés par `montrerArticle`.
  - Limite connue : un objet tenu devant les yeux cache ce qu'il y a derrière lui ; il faut le déplacer d'abord, la cible se découvre dès qu'on l'attrape.
  - Tests : `sac.e2e.cjs` réécrit pour ce nouveau sac, `niveau.e2e.cjs` adapté (aide `porter`) ; `npm run build` ; `npm test` = socle 41 sur 41 + sac 69 sur 69 + niveau 67 sur 67.
- **Livraison 4 (indices, sons, gestes, qualité) codée et testée le 11/12/2026** (choix de Mauro au formulaire : sons **fabriqués par le jeu**, **question avant la solution**) :
  - **Indices** : bouton ampoule en bas à droite, à gauche du carnet. Le panneau montre l'étape où l'on en est (y voir plus clair, le cadran, le mécanisme, ouvrir le coffret, la clé, la porte) et ses pistes déjà vues. Trois pistes par étape : une vague, une plus précise, puis la solution ; avant la solution le jeu demande « Voir la solution ? » (Non, je cherche encore / Oui, montre-la). Chaque piste demandée compte pour un indice (affiché à la fin du niveau et dans l'écran des niveaux) ; les pistes vues sont gardées avec la partie. Tant que la lumière est éteinte et le cadran pas réglé, l'aide conseille d'abord d'allumer. Textes dans `niveau1.ts` (`INDICES`) et `docs/niveau-1.md`.
  - **Sons** (`moteur/sons.ts`) : tout est calculé par le navigateur (souffle filtré et petites notes), aucun fichier, donc rien de payant et tout marche hors ligne. Bruitages : cran du cadran, déclic, claquement de la manette et du loquet, tiroir qui glisse, objet pris, rangé dans le sac, posé, assemblage, refus, cliquet de la manivelle, grincement de la vitrine, serrure, porte du fond, lampe, crayon du carnet, petite réussite (cadran réglé, couvercle levé), réussite du niveau, indice, pas sur le plancher. Fond d'ambiance : un souffle grave qui enfle et retombe, et un tic-tac très discret ; il ne joue que pendant la partie (pas en pause ni dans les menus). Le son démarre au premier geste (règle des navigateurs) et se met en veille quand l'application passe en arrière-plan.
  - **Pause** : « Son : Oui / Non » et « Qualité de l'image : Auto / Basse / Moyenne / Haute », gardés sur l'appareil pour tous les joueurs. Basse : image moins fine (0,75) et sans ombres ; Moyenne : finesse 1,25 au plus ; Haute : finesse de l'écran (2 au plus) ; Auto : comme avant, le jeu ajuste selon les images par seconde.
  - **Apprentissage des gestes** (`interface/gestes.ts`) : une carte en haut de l'écran, avec un petit dessin animé et une phrase adaptée au doigt ou à la souris, montre tour à tour : regarder autour de soi, se déplacer, double appui sur un objet qui brille, tourner autour et s'approcher, ressortir. Chaque leçon s'efface dès que le geste est fait, n'insiste pas au-delà de 14 secondes, se tait quand un panneau est ouvert ou qu'on tient un objet, et ne revient plus pour ce joueur. Sans animation si l'appareil demande de les réduire.
  - Le menu de test garde le temps **et les indices** quand on saute à une étape ; sa ligne d'état affiche la qualité et le dernier bruitage.
  - Non vérifiable dans la session : **l'agrément des sons** (on ne les entend pas ici) et la fluidité réelle selon la qualité choisie. À juger par Mauro sur ses appareils.
  - Volumes réglés par la mesure (`outils/niveaux-sonores.cjs`) : crêtes entre 0,13 (pas) et 0,55 (porte, serrure, objet posé) ; ambiance et tic-tac nettement en dessous des bruitages ; son coupé : plus rien ne sort.
  - Tests : `outils/tests/aides.e2e.cjs` (54 vérifications), ajouté à `npm test` ; `npm run build` ; `npm test` = socle 41 sur 41 + sac 69 sur 69 + niveau 67 sur 67 + aides 54 sur 54 (les trois premiers passés avant le dernier réglage des volumes, qui ne touche que des nombres dans `sons.ts` ; le test des aides repassé après).
- **Sac refait et livraison 4 en ligne le 11/12/2026** (commit `179a70b` fusionné dans `main` par avance rapide, sans pull request ; 5e déploiement du jour pour ce projet). Vérifiés en production par un seul contrôle, au doigt en taille tablette : version affichée, leçon « Fais glisser ton doigt… », son en marche avec l'ambiance, une piste demandée (« Indices utilisés : 1 »), qualité basse appliquée depuis la pause, sac ouvert en rangée de carrés, objet venu devant les yeux d'un appui sur son carré, aucune erreur JS.
- **L'étape 1 (maquette jouable du niveau 1) est complète.** Prochaine action : essai par Mauro sur tablette, téléphone et PC (surtout : les sons à l'oreille, le geste « attraper et emporter » au doigt, la fluidité selon la qualité), puis ses retouches en un lot ; ensuite l'étape 2 (habillage Blender, session locale sur le PC) et le choix web ou Unreal.
- À savoir pour les tests : `serveur.kill()` n'arrête que le lanceur `npx` ; le serveur `vite preview` qu'il a démarré reste ouvert sur le port 4173 après un test. Le test suivant s'en sert sans souci (il sert le même dossier `dist/`), mais il faut l'arrêter à la main en fin de session (`ps` puis `kill` de son numéro).

## 11. Problèmes connus

- Aucun pour l'instant.
