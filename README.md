# Scrabble en ligne

Jouez ici : **https://crousseau1.github.io/scrabble-en-ligne/**

Partie de Scrabble français à 2–4 joueurs, en temps réel, avec salles privées et robot optionnel. Tout tourne dans le navigateur (l'onglet de l'hôte doit rester ouvert).

## Fonctionnalités

- Plateau 15×15, cases bonus et sac de 102 tuiles (règles françaises)
- Salles avec code : créez une partie et envoyez le lien
- 2 à 4 joueurs, robots inclus
- Validation des mots (dictionnaire français ~300 000 formes, sans accents)
- Bingo +50, jokers, échange, passe, chat, 90 secondes par tour
- Partie solo contre l'ordinateur

## Lancer en local

```bash
npm install
npm start
```

Ouvrez [http://localhost:3000](http://localhost:3000).

## Comment jouer

1. Entrez un pseudo
2. **Créer une partie** et copiez le lien, ou **Rejoindre** avec un code
3. L'hôte peut ajouter des robots, puis **Lancer la partie**
4. Cliquez une tuile du chevalet, puis une case du plateau
5. **Valider** envoie le coup

Le dictionnaire est une liste libre (projet Gutenberg / Freelang), pas l'ODS officiel. Les accents sont ignorés (`été` → `ETE`).
