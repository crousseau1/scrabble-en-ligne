# Scrabble en ligne

Partie de Scrabble français à 2–4 joueurs, en temps réel, avec salles privées et robot optionnel.

## Fonctionnalités

- Plateau 15×15, cases bonus et sac de 102 tuiles (règles françaises)
- Salles avec code à 5 lettres : créez une partie et envoyez le code
- 2 à 4 joueurs, robots inclus
- Validation des mots (dictionnaire français ~300 000 formes, sans accents)
- Bingo +50, jokers, échange, passe, chat, 90 secondes par tour
- Partie solo contre l'ordinateur

## Lancer en local

Prérequis : [Node.js](https://nodejs.org/) 18 ou plus.

```bash
npm install
npm start
```

Ouvrez [http://localhost:3000](http://localhost:3000). Pour une vraie partie en ligne chez vous, lancez le serveur puis ouvrez l'adresse `http://VOTRE-IP:3000` sur les autres appareils.

## Mettre en ligne depuis GitHub

Le code vit sur GitHub ; le serveur Node (Socket.io) doit tourner quelque part. L'option la plus simple est [Render](https://render.com) :

1. Poussez ce dépôt sur GitHub
2. Créez un *Web Service* Render branché sur le dépôt
3. Build : `npm install` · Start : `npm start`
4. Render fournit une URL publique du type `https://scrabble-xxxx.onrender.com`

Vous pouvez aussi déployer avec Docker (`Dockerfile` inclus) sur Railway, Fly.io, etc.

## Comment jouer

1. Entrez un pseudo
2. **Créer une partie** et partager le code, ou **Rejoindre** avec un code
3. L'hôte peut ajouter des robots, puis **Lancer la partie**
4. Cliquez une tuile du chevalet, puis une case du plateau. Recliquez une tuile posée pour l'enlever
5. **Valider** envoie le coup. Tous les mots formés doivent être dans le dictionnaire

Le dictionnaire est une liste libre (projet Gutenberg / Freelang), pas l'ODS officiel. Les accents sont ignorés, comme au Scrabble (`été` → `ETE`).

## Recréer le dictionnaire

```bash
npm run prepare-dict
```
