# Tool Packs — consultation de mémoire sans nouvelle découverte

Références : Octopus Engine `BIBLE.md`, `CONSTITUTION.md`, `constitutions/publisher.md` ; Poulpe Fiction ADR-0001 et ADR-0002 sobriété.

La capacité existante `tool.search` accepte désormais `mission.context.metadata.toolSearchPolicy = "memory-only"`.

Dans ce mode Publisher lit uniquement son Observatoire persistant pour classer les outils pertinents. Il ne consulte pas le catalogue public de pépites et ne lance pas de découverte Composio. Le mode historique reste inchangé pour les appelants qui n'ont pas demandé cette politique.

La réponse annonce `toolSearchPolicy`, `observatoryAvailable`, `executed: false` et `executable: false`. Un Observatoire indisponible renvoie des outils vides et son indisponibilité ; le consommateur ne doit pas assimiler cette réponse à une mémoire vérifiée. Aucune connexion active, recette ou application installée ne vaut une autorisation d'exécution.

Le classement corrige également une expression de normalisation qui supprimait des caractères ordinaires au lieu des seuls accents combinants. La confiance et les anciens scores ne suffisent plus à rendre un outil pertinent : un besoin formulé doit rencontrer le texte, les capacités ou le contexte. Un inventaire sans aucun filtre reste possible. Ce classement textuel reste heuristique, pas une preuve d'exécutabilité.

Validation locale : 191 tests Worker réussis, un ignoré ; TypeScript réussi. Les cas ajoutés vérifient la consultation mémoire sans découverte/réseau lorsque la base n'est pas configurée, la recherche de voix accentuée, l'exclusion d'un outil sans rapport et les décisions d'exclusion explicites. Le contrôle préalable au déploiement inclut le nouveau test de classement.

Livrer ce changement avant la PR Poulpe Fiction qui consomme le contrat. Aucun changement de Core, nouveau fournisseur, nouveau secret ni activation payante. Après déploiement, vérifier une trace de cycle existant ; les tests avec fixtures ne prouvent pas l'état des comptes de production.
