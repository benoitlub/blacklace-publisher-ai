# Opération Lecteurs — 30 novembre 2026

Cette modification prépare les campagnes littéraires à partir de données éditoriales vérifiées. Elle ne réactive pas la diffusion et ne programme aucun contenu.

## Catalogue et autorité éditoriale

`publisher-worker/src/book-destinations-catalog.json` contient huit ouvrages et une neuvième référence hors campagne (La crotte de nez magique). Chaque fiche conserve son identifiant, ses alias, sa source Notion datée, ses textes approuvés, sa destination, son état de disponibilité et ses médias autorisés. `verifiedMapping` établit la correspondance déclarée par l'auteur entre livre et destination ; `availability.independentlyVerified` distingue la vérification commerciale indépendante, non acquise pendant cet audit.

TERRA, Gérard & Gérard et désormais FLÛTE disposent de couvertures officielles réellement téléchargées. Celle de FLÛTE a été ajoutée à main Poulpe le 1er décembre (PR #269) ; sa destination et sa disponibilité Amazon restent non confirmées. Les six autres livres restent soumis à leurs données manquantes : aucune couverture n'est inventée. Sur instruction de l’auteur du 30 novembre, Kif & Molla et Les Vacances Interdites sont désormais disponibles et autorisés à la promotion dans Notion et dans les deux copies du catalogue. Leurs médias et la destination des Vacances Interdites restent à confirmer indépendamment. La crotte de nez magique reste hors périmètre, malgré un ancien statut « Disponible » dans Notion.

Ajouter un livre ne demande plus de modifier la liste de deux titres dans le code : renseigner une fiche complète, revue par l'auteur, dans le catalogue. Le catalogue exposé par Publisher est relu par Gérard ; sa copie validée locale reste disponible en secours. Les modifications de données et de textes sont soumises à revue, jamais approuvées par une simple réponse HTTP 200.

## Lecture Notion par Publisher

- `GET /api/social/books/catalog` : inventaire validé, raisons de blocage et données de référence.
- `GET /api/social/books/catalog/flute-et-reflute` : lecture de la page et de ses blocs imbriqués avec la propre liaison `NOTION_API_KEY` du Worker. Aucune clé ne figure dans la réponse.
- Une lecture valide identifie la page et retrouve les métadonnées approuvées ; un titre, résumé ou lien modifié exige une revue. Une page archivée ou une décision de retrait interdit la promotion. Un 429 ou une lecture incomplète produit un secours daté et explicitement non vérifié en direct, sans répétition des appels.
- Gérard conserve le résultat restrictif dans son cache privé. Un veto constaté n'est pas effacé par une panne ultérieure de Notion. Ce cache est sauvegardé même si aucun candidat n'est finalement prêt.

La lecture réelle du 30 novembre par le connecteur Notion de l'utilisateur a retrouvé « Le monde était parfait. Puis Ema a éternué. ». Cela ne prouve pas l'accès de l'intégration Publisher. La nouvelle route n'est pas déployée par cette PR. Aucun `NOTION_API_KEY` n'est disponible dans cet environnement de développement. Le contrôle réel du 1er décembre de `/api/connectors/knowledge-source/preview` répond HTTP 200 : le jeton du Worker fonctionne, mais aucune page n’est partagée avec cette intégration (`connected:false`, `source:mock`). Il faut partager la fiche et le catalogue avec cette intégration ; aucun changement de secret n’est nécessaire pour ce constat.

Après déploiement manuel autorisé, une lecture seule de la nouvelle route doit montrer `source.integrationVerified:true`, l'identifiant `419391197253818db8aec2cac86f991e`, `hookFound:true` et les éventuelles incohérences. `integrationVerified:true` établit l'accès, pas l'autorisation éditoriale ni la disponibilité commerciale. Un HTTP 200 sur une page vide échoue au contrôle des métadonnées.

## Médias, autorisations et continuité

Les livres sont exclus de la sélection avant tout appel de génération lorsque leurs métadonnées ou leurs médias approuvés manquent. Couverture officielle, puis photographie approuvée ; une publication sans média exige un réseau et un connecteur dont cette capacité est effectivement vérifiée. Le circuit littéraire Buffer actuellement contrôlé utilise Instagram, donc exige un média. Les campagnes de jeux conservent leurs circuits existants.

Gérard contrôle les octets du média, puis Publisher vérifie indépendamment son accessibilité avant exécution. Le catalogue refuse un média appartenant à un autre livre ou un lien non validé. Un candidat bloqué n'empêche pas l'examen du suivant.

Le veto humain est conservé dans les enveloppes Gérard/Octopus/Publisher et vérifié avant les mutations sociales HTTP, le transfert Node et l'exécuteur Buffer. Une autorisation de ressource ne l'annule pas. Les livres préparés par cette campagne portent `requires-human-approval`. Le mode `dryRun:true` permet une prévisualisation ; il n'accorde aucune permission de publication réelle.

## Endpoints

Les anciens défauts Render de l'API sont remplacés par les URLs Cloudflare déjà utilisées. Les surcharges de déploiement et le développement local restent possibles. Le callback Composio exige `COMPOSIO_CALLBACK_URL` ou `PUBLISHER_FRONTEND_URL` explicitement configuré en HTTPS ; aucune URL OAuth n'a été inventée et aucune connexion de compte n'a été changée.

Le rapport de Claude (PDF et Markdown) et ses deux patchs ont été reçus puis lus après l’ouverture des PR. La centralisation et les suppressions Render recouvrent les corrections déjà présentes ; leurs contextes empêchent une application intégrale automatique. Les compléments vérifiés ont été intégrés : priorité existante de `PUBLISHER_URL`, refus HTTP 503 explicite d’un callback absent ou invalide avant toute initiation Composio, et mise à jour du contrat de déploiement Poulpe directement depuis le patch. La comparaison et les empreintes des fichiers reçus figurent dans le rapport central ; aucun `git am` intégral n’est revendiqué.

## Reproduction hors ligne

Installer avec la version déclarée `pnpm@10.32.1`, puis `npm ci` dans `publisher-worker`. Construire la branche Opération Lecteurs d'Octopus avec `npm ci` puis `npm run build`. Fournir les chemins absolus des deux autres dépôts :

```bash
pnpm --filter @workspace/api-server test
npm --prefix publisher-worker test
npm --prefix publisher-worker run typecheck
pnpm typecheck
OCTOPUS_APP_PATH=/chemin/octopus-engine/dist/app.js \
GERARD_BOOK_CLIENT_PATH=/chemin/poulpe-fiction/scripts/gerard-metricool-publication.mjs \
GERARD_CLIENT_PATH=/chemin/poulpe-fiction/scripts/gerard-metricool-publication.mjs \
LECTEURS_PROOF_PATH=/tmp/operation-lecteurs-proof.json \
pnpm --filter @workspace/scripts exec tsx --test \
  ./gerard-metricool-e2e.test.mts ./gerard-buffer-e2e.test.mts ./operation-lecteurs-e2e.test.mts
```

Les appels externes, les réponses SQL, Notion, Composio, Metricool et Buffer sont tous simulés dans ces scénarios ; toute destination réseau inattendue fait échouer le test. Le nouveau scénario importe les trois implémentations réelles et exige zéro mutation de publication, zéro appel payant et un veto opérationnel. Les anciennes simulations Buffer et Metricool vérifient aussi la conservation des circuits de jeux et du dédoublonnage.

Résultats locaux : API 106/106 ; Worker 185 réussis, 1 ignoré préexistant (186 au total) ; scénarios entre dépôts 4/4 ; vérifications TypeScript séparées. Poulpe actualisé : 272/272. Voir le [contrôle différentiel du 1er décembre](https://github.com/benoitlub/poulpe-fiction/blob/fix/operation-lecteurs-20261130/docs/audits/operation-lecteurs-2026-12-01.md) pour les preuves réelles, les blocages et les trois brouillons.

Le dryRun réel a récupéré le média TERRA, passé le précontrôle Publisher et atteint Octopus ; le finaliseur a refusé la suite avec `BUFFER_UNAUTHORIZED`, sans programmation. La preuve réelle bloquée est distincte du scénario simulé complet. Reprendre cette validation, après les intégrations autorisées, depuis le parcours possédant l'authentification existante ; ne jamais supprimer ce contrôle ni placer une clé dans les métadonnées publiques des missions.

## Comparer l'intégration Notion avec le partage de la fiche

Une recherche Notion vide ne prouve pas que la fiche n'est pas partagée. Le diagnostic indique maintenant qu'aucune page n'est **visible** pour ce jeton. L'absence de visibilité peut venir d'un autre jeton/espace de travail, de la connexion sélectionnée ou des droits de lecture ; aucune de ces causes n'est déclarée certaine sur le seul statut 404.

Une lecture explicite de `GET /api/connectors/knowledge-source/preview?includeIdentity=true` ajoute `integration.status`, `integration.id` et `integration.name`, obtenus par le Worker avec son propre `NOTION_API_KEY` via `GET /v1/users/me`. Comparer cette identité avec la connexion affichée dans la fiche Notion. La route sans paramètre conserve son contrat ; elle ne lit pas ce profil. Le diagnostic ne renvoie ni clé, ni courriel, ni propriétaire, ni nom d'espace de travail. Aucun secret ou partage n'est modifié et une erreur/limitation n'est pas retentée.
