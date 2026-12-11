# Niveau 1 — Le cabinet de curiosités

Schéma validé par Mauro le 11/12/2026. Plan de la pièce : [`niveau-1-plan.png`](niveau-1-plan.png).

Durée visée : 10 à 15 minutes, accessible. Aucune énigme ne repose seulement sur une couleur ou un son.

## La pièce

Pièce rectangulaire d'environ 6 m × 5 m, vue de dessus avec la porte d'entrée en bas.

| Repère | Lieu | Ce qu'on y trouve | Accessible |
|---|---|---|---|
| A | Entrée | Point de départ ; la porte d'entrée s'est refermée | dès le début |
| B | Bureau à tiroirs (angle bas gauche) | Tiroir → **poignée en bois** ; dessus, une **tasse** avec un symbole au fond | dès le début |
| C | Étagère (angle haut gauche, près de la fenêtre) | **Tige en laiton** ; une **peluche** avec un symbole sur son t-shirt | dès le début |
| D | Interrupteur (mur de droite, près de l'entrée) | Boîtier en laiton sans manette | dès le début |
| E | Table centrale, sous le spot | Le **coffret** | après la lumière |
| F | Vitrine (mur de droite, vers le fond) | Fermée par un loquet → **grand engrenage** | après la lumière |
| G | Porte du fond | Serrure → niveau 2 | après la lumière |
| T | Tableau (mur de droite) | Un symbole peint | visible après la lumière |
| — | Fenêtre (mur de gauche) | Faible lueur qui laisse deviner les meubles | — |

**Modifié par Mauro le 11/12/2026** : on se déplace librement partout dans la pièce (sol, meubles, murs), même là où il n'y a rien à faire, et tout est accessible et manipulable dès le début, même dans la pénombre. La colonne « Accessible » ci-dessus ne s'applique donc plus ; la lumière sert à bien voir, surtout les symboles.

## Les étapes

### 1. Faire la lumière
1. **Bureau** : tirer le tiroir → poignée en bois (dans le sac).
2. **Étagère** : prendre la tige en laiton (dans le sac).
3. **Sac** : glisser la poignée sur la tige → **manette**, nouvel objet visible et manipulable en 3D.
4. **Interrupteur** : poser la manette, la basculer → le spot s'allume sur la table, la pièce se révèle.

### 2. Le coffret
5. **Trois symboles cachés**, notés dans le carnet dès qu'ils sont vus :
   - au fond de la **tasse** (bureau) : il faut la regarder de dessus ;
   - sur le **tableau** au mur ;
   - sur le t-shirt de la **peluche** (étagère).
   Symboles proposés : lune, étoile, œil (des formes, pas des couleurs). Ils ne se lisent bien qu'une fois la pièce éclairée.
6. **Coffret, face avant** : cadran à trois anneaux ; régler chaque anneau sur son symbole → déclic. Chaque symbole n'existe que sur un seul anneau : il n'y a pas d'ordre à deviner.
7. **Coffret, face droite** : le tiroir est libéré, le tirer → **petit engrenage**.
8. **Vitrine** : soulever le loquet → **grand engrenage**.
9. **Coffret, face arrière** : poser chaque engrenage sur son axe (le grand sur le gros axe, le petit sur le fin).
10. **Coffret, face gauche** : tourner la manivelle → les engrenages tournent, le couvercle se lève → **clé**.

### 3. Sortir
11. **Porte du fond** : la clé dans la serrure, la tourner → scène de fin, niveau 2 débloqué.

## Objets du sac

Poignée en bois, tige en laiton → manette (assemblage) ; petit engrenage ; grand engrenage ; clé.

La tasse et la peluche ne vont pas dans le sac (choix de Mauro du 11/12/2026) : on les prend en main pour les regarder sous tous les angles, puis elles sont reposées à leur place.

## Le coffret

- Forme retenue par Mauro : **coffre allongé** (plus large que haut), comme ses images de référence 1 et 3 (`references/`).
- Style visé pour la version réaliste : laiton vieilli, cornières rivetées, engrenages apparents, cadran gravé, serrure ouvragée — **en plus simple** que les images. Seuls les mécanismes des étapes 6 à 10 sont de vraies pièces mobiles.
- Maquette : une boîte simple de la même forme, avec les mêmes faces et les mêmes mécanismes.

## Tel que codé (livraison 3, 11/12/2026)

- **Cadran** : six symboles par anneau, le premier sous le repère au départ. Anneau extérieur : carré, triangle, **lune**, croix, goutte, éclair. Anneau du milieu : losange, sablier, croix, carré, **étoile**, triangle. Anneau du centre : goutte, éclair, losange, **œil**, sablier, carré. Un appui fait avancer un anneau d'un cran (2, 4 et 3 appuis pour la solution) ; on peut aussi le tourner du doigt.
- **Engrenages** : glissés sur le coffret vu de l'arrière, ils se posent d'eux-mêmes sur le bon axe (pas de choix d'axe à faire) ; vus d'un autre côté : « Fais-en le tour ».
- **Manivelle** : un tour et demi (six appuis d'un quart de tour, ou on la tourne).
- **Coffret** grossi de 30 % par rapport à la première maquette, pour que les symboles se lisent sur téléphone.
- **Carnet** : quatre notes (le cadran, la lune, l'étoile, l'œil), prises automatiquement quand on voit l'élément de près.

## Indices (trois paliers par étape)

Rédigés à la livraison 4 (11/12/2026) ; le texte exact est dans `app/src/niveaux/niveau1.ts` (`INDICES`). Le jeu propose l'aide de l'étape où en est le joueur ; avant la solution, il demande « Voir la solution ? ».

| Étape (quand) | Piste vague | Piste précise | Solution |
|---|---|---|---|
| **Y voir plus clair** (lumière éteinte, cadran pas réglé) | Un interrupteur est au mur, à droite de l'entrée, mais il lui manque quelque chose. | Il manque sa manette, en deux morceaux : fouiller le bureau et l'étagère. | Poignée (tiroir du bureau) + tige (étagère), glissées l'une sur l'autre dans le sac → manette, à poser sur l'interrupteur, puis appuyer dessus. |
| **Le cadran du coffret** (cadran pas réglé) | Les bons symboles ne sont pas sur le coffret : ils sont cachés ailleurs dans la pièce. | Une tasse, une peluche et un tableau cachent chacun un symbole ; pour la tasse, regarder au fond. | Anneau extérieur : lune ; anneau du milieu : étoile ; anneau du centre : œil, sous la petite pointe. |
| **Le mécanisme du coffret** (cadran réglé, roues pas posées) | Le cadran a libéré quelque chose ; il manque des pièces à l'arrière. | Un engrenage dans le petit tiroir du côté droit du coffret, un autre dans la vitrine. | Prendre les deux engrenages (loquet de la vitrine à soulever), regarder le coffret par l'arrière et glisser chaque roue dessus. |
| **Ouvrir le coffret** (roues posées) | Le mécanisme est complet, il reste à le mettre en mouvement. | Une manivelle dépasse sur le côté gauche du coffret. | Tourner la manivelle jusqu'à ce que le couvercle soit levé. |
| **La clé** (couvercle levé) | Ce que contient le coffret ouvre autre chose. | Une clé va dans une serrure ; il y a une porte au fond de la pièce. | Prendre la clé, aller à la porte du fond, glisser la clé sur la serrure. |
| **La porte du fond** (clé dans la serrure) | La clé est en place, mais la porte est toujours fermée. | Une clé, ça se tourne. | Regarder la serrure de près et appuyer sur la clé. |
