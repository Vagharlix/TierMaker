# CLAUDE.md — TierMaker

> Fichier lu automatiquement par Claude Code. Il donne la carte du projet, les
> règles impératives, l'état **fait / à faire**, et comment vérifier une modif.
> Site web de **tierlists personnelles** pour quatre catégories : anime, manga,
> manhwa / manhua / webtoon, light novel / web novel. « TierMaker » est un nom provisoire.

---

## 0. Orientation express

- **Stack** : Nuxt 4 (Vue 3.5, TypeScript strict) + Nuxt UI 4 (Reka UI, Tailwind 4) + Pinia + VueUse, rendu par Nitro (`node-server`). Glisser-déposer : vue-draggable-plus (SortableJS). Tests : Vitest (unitaires) et Playwright (Chromium, bureau). **Site pour PC uniquement** (décision du 10 déc. 2026) : pas de mise en page ni de test téléphone.
- **Dépôt** : `Vagharlix/TierMaker`, branche d'intégration et **branche par défaut** du dépôt : **`dev`** (créée le 5 déc. 2026 depuis `main`, comme pour CardManager ; `main` ne garde que le commit initial). Commits conventionnels (`feat:`, `fix:`, `ci:`, `docs:`, `test:`, `refactor:`, `chore:`). Claude travaille sur des branches `claude/*`, committe et pousse lui-même, ouvre une PR **vers `dev`** et **la merge lui-même (squash) une fois la CI verte** (décision de Félix, 5 déc. 2026, comme sur ses autres projets) ; Félix peut relire avant et demander d'attendre. Jamais de push direct sur `dev` ni sur `main` : tout passe par une PR.
- **Langue** : répondre à Félix **en français**. **L'interface est en anglais uniquement** (décision Q10) : tout texte visible s'écrit en anglais. Commentaires de code en anglais ; ce fichier et les workflows sont commentés en français.
- **Décisions produit** (rapport validé, Q1–Q16) : une tierlist = **une seule catégorie** ; manhua dans « manhwa / webtoon » (les donghua restent en anime) ; doujinshi et OEL ignorés ; **aucun doublon** dans les résultats ni dans une liste, même venant de deux sources ; résumés en anglais ; contenu adulte affiché ; **aucun compte** : les listes restent dans le navigateur ; import par **pseudo** AniList (listes publiques, pas d'OAuth) et par **fichier XML** MyAnimeList ; à l'import, le choix est proposé, **réserve par défaut** ; gratuit, pas de pub.
- **Sources** : AniList GraphQL (appelé depuis le navigateur, CORS ouvert, ~30 req/min en mode dégradé) ; Kitsu (JSON:API, navigateur, CORS ouvert : anime absents d'AniList, ids MAL des imports ; couvertures via le proxy) ; MangaUpdates v1 et RanobeDB v0 via nos routes serveur (pas de CORS ; RanobeDB non commercial, ODbL, ≤ 60 req/min ; MangaUpdates demande un crédit). Rejetées : NovelUpdates (Cloudflare), WLNUpdates (HTTP 500), Novel-Index, Anime-Planet, MangaDex, Jikan.
- **Hébergement** : image Docker (`Dockerfile`, `compose.yaml`), probablement sur le serveur d'un ami. Pas de base de données côté serveur, pas de secret.
- **CI** : GitHub Actions. `checks` (lint + typecheck + Vitest + build, et build de l'image Docker) et `e2e` (Playwright sur le build de production) sur push `main` / `dev` + PR ; `release` = versions numérotées (tag `vX.Y.Z` → image `ghcr.io/vagharlix/tiermaker` amd64 + arm64 et release GitHub), cf. §5.

---

## 1. Commandes

```bash
pnpm install                 # Node 22 (≥ 22.22.3) ou 24, pnpm via Corepack
pnpm dev                     # http://localhost:3000 (éditeur : /editor)

pnpm lint                    # ESLint (@nuxt/eslint, règles stylistiques désactivées)
pnpm typecheck               # nuxt typecheck + vue-tsc sur tests/ (tests/tsconfig.json) — 0 erreur
pnpm test                    # Vitest, tests/unit/**
pnpm test:e2e                # Playwright ; démarre `nuxt dev` sauf si un serveur écoute déjà
E2E_PORT=3100 pnpm test:e2e  # contre un serveur déjà lancé sur ce port (ex. le conteneur)
E2E_PREVIEW=1 pnpm test:e2e  # contre le build de prod (pnpm build d'abord), comme la CI
E2E_LIVE=1 E2E_PORT=3100 pnpm test:e2e -g "real image CDNs"   # réseau : vrais CDN (serveur lancé avec NODE_USE_ENV_PROXY=1 en cloud)
pnpm exec playwright test -g "export"          # un seul test

pnpm build && pnpm preview   # build de prod (.output/), servi par node
docker compose up -d --build # image locale, http://localhost:3000
```

Dans une session cloud, `fetch` de Node ignore le proxy de l'agent : lancer le serveur avec
`NODE_USE_ENV_PROXY=1 pnpm dev` pour que `/api/img` et les routes MangaUpdates / RanobeDB
puissent sortir. Pour `docker build` derrière ce proxy : `--network host`,
`--build-arg HTTPS_PROXY=$HTTPS_PROXY` et `--secret id=extra_ca,src=/root/.ccr/ca-bundle.crt`.

---

## 2. Carte du repo (⚠️ pièges)

```
TierMaker/
├── app/                        # srcDir Nuxt 4
│   ├── pages/index.vue         # accueil (prérendu) ; pages/about.vue : données, crédits (prérendu)
│   ├── pages/lists/index.vue   # bibliothèque (ssr: false) : créer, renommer, dupliquer, exporter, supprimer, importer
│   ├── pages/lists/[id].vue    # éditeur d'une liste (ssr: false) ; /editor redirige vers /lists
│   ├── components/tier/        # TierBoard (menu contextuel), TierRow (label + popover d'édition),
│   │                           #   TierItemCard (couverture + raccourcis clavier), TierReserve,
│   │                           #   TierItemPreview (aperçu d'un item OU d'un résultat de recherche, résumé)
│   ├── components/search/      # SearchPanel (champ « / », résultats glissables en copie), SearchResultCard
│   ├── components/import/      # ImportModal : pseudo AniList ou export MAL → revue (statuts, placement) → ajout ;
│   │                           #   ImportWorkLinks (titres écartés, liés à leur page)
│   ├── components/library/     # LibraryCard, NewListModal (nommé LibraryNewListModal par Nuxt !)
│   ├── components/CoverImage.vue  # SEUL <img> de couverture autorisé (cf. pièges)
│   ├── composables/useLibrary.ts  # résumés des listes en direct (Dexie liveQuery)
│   ├── composables/useWorkSearch.ts  # recherche au fil de la frappe (350 ms), sources en parallèle, cache mémoire
│   ├── composables/useMediaDetails.ts  # détails de l'aperçu : fournis par le résultat, cache Dexie ou source
│   ├── stores/tierlist.ts      # store Pinia : liste ouverte (open(id)), sauvegarde auto 400 ms, annonces aria-live,
│   │                           #   candidate (résultat en aperçu), addResult / dragResult (dépôt d'un résultat)
│   └── utils/
│       ├── db.ts               # Dexie : tables lists et details ; plainList() avant toute écriture
│       ├── library.ts          # créer / dupliquer / renommer / supprimer / importer (testé avec fake-indexeddb)
│       ├── exportFile.ts       # export / lecture du fichier .json (la TierList elle-même), téléchargement .csv
│       ├── exportCsv.ts        # PUR : listToCsv (BOM + CRLF, cellules =+-@ neutralisées)
│       ├── import/plan.ts      # PUR : statuts, scoreBands (plage de notes de l'utilisateur ÷ tiers), planImport
│       ├── import/malXml.ts    # PUR : parseMalExport (regex, testable sous node) ; readMalFile (gzip via DecompressionStream)
│       ├── import/sources.ts   # MediaListCollection par blocs de 500 ; export MAL : AniList (idMal_in par 50, attente auto
│       │                       #   sur 429), puis Kitsu par id MAL, puis MangaUpdates par titre exact (manga)
│       ├── tierlistOps.ts      # opérations PURES sur une TierList (testées) : déplacer, ajouter, dédoublonner…
│       ├── exportImage.ts      # export image sur canvas 2D : PNG, ou JPEG (qualité 0,9) si le PNG dépasse 8 Mo
│       │                       #   (format « auto » du bouton ; Share propose les deux) ; computeExportLayout,
│       │                       #   wrapText, encodeExport, formatBytes testés
│       ├── dragOptions.ts      # options SortableJS partagées (forceFallback, délai tactile…)
│       ├── tierPresets.ts      # tiers par défaut, palette, tailles de couverture, libellés de catégories
│       ├── providers.ts        # noms des sources et liens vers leurs pages
│       ├── details.ts          # résumés : fetchDetails / loadDetails (cache Dexie 7 j, purge à 30 j)
│       ├── search/anilist.ts   # client GraphQL navigateur (requête par catégorie, 429 → pause jusqu'au reset)
│       ├── search/kitsu.ts     # client Kitsu (recherche anime, fiches, œuvres par id MAL : kitsuByMalIds)
│       ├── search/merge.ts     # PUR : sameWork, mergeResults (Q12), createWorkIndex, toMediaSummary, exactTitleMatch
│       ├── search/sources.ts   # sources par catégorie (anime = AniList + Kitsu ; manga, manhwa = AniList + MangaUpdates ;
│       │                       #   novel = AniList + RanobeDB + MangaUpdates), messages d'erreur
│       ├── manualWork.ts       # ajout manuel (dernier recours, sous les résultats) : fitWithin, manualWork, readCoverFile
│       │                       #   (image du PC réduite en data URL JPEG, gardée dans la liste ; provider « custom »)
│       ├── sampleData.ts       # 12 light novels réels (AniList, RanobeDB, MangaUpdates) pour « Load sample »
│       └── ids.ts              # newId() (repli si crypto.randomUUID absent : site en HTTP simple)
├── shared/                     # partagé app + serveur (auto-importé)
│   ├── types/tierlist.ts       # TierList, Tier, TierItem, MediaSummary, Category… (schemaVersion 1)
│   ├── schemas/tierlist.ts     # validation Zod + réparation (IndexedDB et fichiers importés)
│   ├── types/search.ts         # SearchResult (MediaSummary + altTitles + details?), MediaDetails
│   ├── utils/images.ts         # coverSrc() / isCanvasSafe() / liste blanche des CDN
│   ├── utils/text.ts           # plainText (HTML / Markdown → texte), normalizeTitle, stripFormatSuffix
│   └── utils/securityHeaders.ts  # CSP + en-têtes de sécurité (envoyés en prod via routeRules de nuxt.config)
├── server/
│   ├── api/img.get.ts          # proxy d'images (liste blanche, sans query string, 5 Mo, pas de redirection,
│   │                           #   cache disque 30 j plafonné : imageCache.ts)
│   ├── api/mangaupdates/       # search.get.ts (?q=, ?category=), series/[id].get.ts
│   ├── api/ranobedb/           # search.get.ts (?q=), series/[id].get.ts (ids AniList / MAL, résumé)
│   ├── middleware/rateLimit.ts # limites par visiteur sur /api/* (429 + Retry-After)
│   └── utils/                  # imageProxy (canonicalImageUrl), imageCache (purge : plus de 30 j, puis les plus
│                               #   anciennes au-delà du plafond), rateLimit (seau à jetons par IP, RATE_RULES),
│                               #   upstream (UA générique, timeout, budget/min par hôte),
│                               #   mangaupdates / ranobedb (mappers purs testés), searchQuery
├── tests/
│   ├── unit/                   # Vitest (env node) ; sourceFixtures.json = vraies réponses MU / RanobeDB réduites
│   ├── e2e/                    # Playwright ; helpers.ts sert des couvertures PNG générées (aucun réseau)
│   └── tsconfig.json           # typecheck des tests et des configs Vitest / Playwright
├── .github/workflows/          # checks.yml, e2e.yml, release.yml
├── .github/release-install.md  # bas des notes de release (comment lancer l'image)
├── .claude/hooks/session-start.sh  # sessions cloud : pnpm install si le lockfile a changé
├── Dockerfile, compose.yaml    # .dockerignore exclut docs/, deploy/, scripts/, tests/
├── deploy/                     # compose.yaml + Caddyfile (HTTPS auto), validés avec `caddy adapt --validate`
├── docs/                       # deployment.md, development.md, assets/ (captures du README)
├── scripts/readme-screens.mjs  # captures du README sur un serveur lancé, données réelles (réseau requis)
└── nuxt.config.ts              # routeRules : / prérendu, /editor en SPA ; stockage Nitro img-cache
```

Pièges connus :

- **vue-draggable-plus remplace le tableau** (émet `update:modelValue` avec une copie) au lieu de le muter : toujours un `v-model` sur un `computed` get/set qui passe par le store (`setContainerItems`), jamais `:model-value` seul.
- **Un composant rendu dans une liste SortableJS doit avoir UN seul élément racine et aucun commentaire HTML à la racine du template** : en dev, Vue en fait un fragment et ne sait plus retirer le nœud déplacé (doublons à l'écran alors que l'état est juste).
- SortableJS est en **`forceFallback`** (événements pointeur émulés) : même comportement souris / tactile / stylet, et pilotable par Playwright (le DnD HTML5 natif ne l'est pas). Il échantillonne la position toutes les 50 ms : dans un test, déplacer la souris par petits pas avec des pauses (`dragWithMouse`).
- **Images** : toute couverture s'affiche avec `<CoverImage :url>` (jamais un `<img>` à la main) : même URL = même mode CORS partout. Le CDN d'AniList n'envoie `Access-Control-Allow-Origin` que si la requête porte une origine ; une couverture chargée une fois sans `crossorigin` (bibliothèque) était ensuite resservie depuis le cache à l'éditeur, bloquée, et l'export PNG perdait ses images. Les tests hermétiques ne reproduisent pas ce piège (les réponses routées ignorent le cache) : `E2E_LIVE=1` lance la variante sur les vrais CDN. Une image sans en-têtes CORS « tache » le canvas et casse l'export. Ajouter un CDN = l'ajouter à `PROXY_ALLOWED_HOSTS` (ou `DIRECT_CORS_HOSTS` s'il envoie `Access-Control-Allow-Origin`, à vérifier avec curl).
- **Recherche** : AniList est appelé depuis le navigateur (CORS ouvert), MangaUpdates et RanobeDB via nos routes (pas de CORS chez eux ; `defineCachedFunction`, 1 h pour une recherche, 24 h pour une fiche). AniList n'expose pas `Retry-After` aux scripts : lire `X-RateLimit-Reset`. Les sources secondaires cherchent « large » : leurs résultats qui n'apportent pas une œuvre déjà trouvée ne sont gardés que s'ils contiennent tous les mots cherchés (`matchesTerms`). Un résultat glissé vers un tier arrive dans le `v-model` sous un id provisoire `result:…` (option `clone`) que `setContainerItems` remplace par un vrai item. Les détails RanobeDB (ids AniList / MAL) sont chargés après l'ajout et peuvent révéler un doublon, alors retiré.
- **Import** : une liste AniList contient toutes les catégories d'un type (MANGA = manga + manhwa + romans) : `categoryOf` trie, `planImport` écarte les autres catégories (comptées par catégorie : `otherCategories`), les statuts décochés (« Planning » par défaut) et les œuvres déjà présentes. Rien ne disparaît sans être nommé dans la revue : clips musicaux et BD hors Asie de l'Est (`uncoveredReason`), œuvres absentes d'AniList (lien vers MAL). Un export MAL d'anime dans une liste manga est refusé avant toute requête. Testé sur de vrais exports MAL (338 anime, 68 manga) : 7 requêtes AniList, ~2 s.
- **Sécurité (0.2.1)** : en production, chaque réponse porte une CSP (`shared/utils/securityHeaders.ts`). Un nouvel hôte appelé par le navigateur (API ou CDN d'images direct) doit y être ajouté, sinon il est bloqué en prod seulement (le serveur de dev n'envoie pas la CSP : lancer les E2E avec `E2E_PREVIEW=1` ou contre un build). Zod tourne en `jitless` (pas de `new Function`). Les couvertures d'une liste ne sont gardées que si `isProxyAllowed` (ou image intégrée). Limites par IP : `RATE_RULES` (`server/utils/rateLimit.ts`), couvertures en cache non limitées, imports qui attendent sur 429 / 503 (`patiently`) — testé avec des exports MAL de 1 000 anime et 1 000 manga ; l'IP vient de `X-Forwarded-For` seulement avec `NUXT_TRUST_PROXY=true` (derrière Caddy). Le cache des recherches (`cache`) est un LRU de 20 Mo (le stockage mémoire par défaut de Nitro ne purge jamais).
- `crypto.randomUUID` n'existe pas hors contexte sécurisé (HTTP simple) : utiliser `newId()`.
- Les items d'une liste sont un `Record` (sérialisable en JSON) : le `delete` dynamique y est voulu (règle ESLint désactivée localement).
- Le stockage `img-cache` (fs, `./.data/img-cache`) est relatif au **répertoire courant** du serveur : `/app/.data` dans l'image (volume).
- `@playwright/test` est **figé** (1.63.0) sur la version du Chromium préinstallé des sessions cloud ; ne pas lancer `playwright install` en local cloud. TypeScript est figé en 6.0.3 (TS 7, réécrit en Go, pas encore sûr avec vue-tsc).

---

## 3. Règles impératives

1. Interface en anglais ; aucune donnée personnelle envoyée à un service tiers ; pas de compte, pas de pistage.
2. Une liste = une catégorie ; pas de doublon (comparer `mediaKeys` : source + ids croisés).
3. Chaque fonctionnalité visible a son raccourci ou son alternative au clavier ; les déplacements sont annoncés (`store.announcement`).
4. Toute logique non triviale va dans une fonction pure testée (`app/utils/*`, `shared/utils/*`) ; les composants restent minces.
5. Avant de pousser : `pnpm lint && pnpm typecheck && pnpm test`, et `pnpm test:e2e` si l'éditeur ou l'export changent.
6. Crédits : AniList, MangaUpdates, RanobeDB (ODbL, non commercial) et MyAnimeList doivent rester crédités (export image + page About).
7. Git : branche `claude/*` → PR vers `dev` → CI verte (`checks` + `e2e`) → Claude merge en squash (`gh api -X PUT repos/Vagharlix/TierMaker/pulls/N/merge -f merge_method=squash`), titre au format des commits conventionnels suivi de « (#N) ». Si la PR publie une version, suivre le workflow `release` jusqu'au bout.

---

## 4. État

**Fait (phase 0)** : projet Nuxt, éditeur avec glisser-déposer (souris / tactile), clavier, menu contextuel, panneau d'aperçu ; tiers modifiables ; export PNG ; proxy d'images ; Docker ; CI.

**Fait (phase 1)** : persistance IndexedDB (Dexie) avec sauvegarde auto, bibliothèque de listes, export / import JSON avec validation et réparation, page About ; recherche AniList + RanobeDB + MangaUpdates sans doublon (ids croisés puis titres normalisés + année ±3), aperçu avec résumé, ajout par bouton, clavier ou glisser ; import AniList par pseudo et MAL par XML (Unranked par défaut, ou par score) ; export CSV ; README au format des autres projets, `docs/deployment.md` (Caddy), `docs/development.md`.

**Dernière version publiée : 0.3.0** (12 déc. 2026 : export JPEG plus léger pour les grosses listes ; 0.2.2 = PR n° 10, limites adaptées aux grosses listes ; 0.2.1 = PR n° 9, correctifs de sécurité pour un hébergement continu ; 0.2.0 = PR n° 8 : Kitsu + MangaUpdates, site PC uniquement, rangs déplaçables, ajout manuel, menu Share ; 0.1.1 = PR n° 4, 0.1.0 = PR n° 1) : release GitHub `vX.Y.Z` et image `ghcr.io/vagharlix/tiermaker` (`X.Y.Z`, `X.Y`, `latest` ; amd64 + arm64), **publique** (`docker pull` sans connexion vérifié). Si les captures changent, relancer `scripts/readme-screens.mjs`.

**Fait (phase 2, 0.2.0)** : Kitsu (recherche anime, repli des imports MAL par id MAL) et MangaUpdates (manga / manhwa, repli par titre exact) ; site **PC uniquement** (colonne latérale fixe : recherche, aperçu, Unranked) ; rangs déplaçables par poignée ; ajout manuel en dernier recours ; partage = fichier .json (menu Share, import par dépôt sur la bibliothèque) + image.

**Fait (0.2.1, audit de sécurité du 12 déc. 2026)** : cache d'images plafonné (`NUXT_IMAGE_CACHE_MAX_MB`, 1 Go) et sans doublons de query string ; cache des recherches en LRU ; limites de requêtes par visiteur ; en-têtes de sécurité (CSP…) + HSTS dans le Caddyfile ; couvertures des fichiers importées filtrées ; port 3000 publié sur 127.0.0.1 dans les exemples ; `mem_limit` dans `deploy/compose.yaml` ; reconstruction mensuelle de l'image. Reste chez l'hébergeur : `docker compose pull` chaque mois (cron dans `docs/deployment.md`).

**Fait (0.3.0)** : export JPEG (1 000 couvertures : 7,9 Mo au lieu de 44 Mo en PNG) ; le bouton *Export image* choisit seul (PNG jusqu'à 8 Mo, sinon JPEG, avec un toast qui le dit) et compte les couvertures chargées à partir de 50. La durée d'un gros export vient du téléchargement des couvertures : 8 ou 16 à la fois, c'est pareil (mesuré).

**Écarté (décisions du 10 déc. 2026)** : import MAL par pseudo (seulement les exports), WLNUpdates (HTTP 500), lien de partage (un fichier suffit), téléphones.

---

## 5. Release

Monter `version` dans `package.json`, réécrire `.github/release-notes.md` (sections `### Added` / `### Changed` / `### Fixed`, en anglais, seulement la nouvelle version) dans la même PR : au merge dans `dev`, `release.yml` publie `vX.Y.Z` (image GHCR + release GitHub ; rien si le tag existe déjà). Sinon : pousser un tag `vX.Y.Z`, ou « Run workflow » dans l'onglet Actions. Un suffixe `-beta.N` donne une pré-release sans l'étiquette `latest`. Le 3 de chaque mois (`schedule`), l'image de la dernière version stable est reconstruite sans cache et republiée sous les mêmes tags, sans release GitHub.
