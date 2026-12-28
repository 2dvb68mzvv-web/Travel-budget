# Dubaiii — Dubaï

Version séparée de V1. Contient les fichiers à déposer à la racine d’un dépôt GitHub Pages de TEST distinct (ou sur une branche de test). Ne remplace pas la V1 avant validation.

## Nouveautés
- 60 choix nourriture, un budget moyen indicatif par enseigne, personnalisable.
- Nombre de personnes global dans Bouffe ; prix × visites × personnes.
- Participants individuels par activité ; prix × visites × participants.
- Location facultative et carburant indépendant, suivi de paiement.
- Totaux et bilan actualisés.
- Heure à Dubaï et décalage avec l’heure locale, météo actuelle et prévisions 16 jours (Open-Meteo, gratuit, sans clé ; dernière météo gardée hors connexion).
- Convertisseur dirham ↔ euro sur l’accueil (taux du jour, dernier taux gardé hors ligne).
- Barre du bas en 6 onglets : Accueil, Planning, Envies (Activités + Bouffe), Carte, Budget (Prévu + Réel + Paiements + Épargne), Valise.
- Onglet Planning : activités, restos et notes jour par jour, avec heure, temps et distance de trajet entre chaque activité (depuis et vers l’hôtel), coût du jour, météo, jours spéciaux et lien vers la carte.
- Onglet Carte : carte 3D de Dubaï (OpenFreeMap), hôtel à placer, trajet voiture ou à pied jusqu’au lieu choisi (OSRM), recherche de lieux (Nominatim), lien Google Maps.
- Onglet Valise : apps utiles à Dubaï (transport, livraison, appels, sécurité) avec lien vers le store, et check-list par catégorie, éléments ajoutables et retirables.
- Sur place (`today.js`) : accueil « Aujourd’hui » avec prochaine étape et heure de départ, Autour de moi (position gardée sur le téléphone), retour à l’hôtel avec adresse en arabe, urgences, 31 décembre.
- Hors connexion (`sw.js`) : la dernière version est gardée sur le téléphone. À chaque publication, changer le numéro `?v=` dans `index.html` pour que tout le monde reçoive la mise à jour.
- La date et l’heure du planning suivent toujours Dubaï.
- Groupe (`groupe.js`) : planning partagé avec présences, votes, comptes et remboursements. Fonctionne hors connexion : les ajouts partent au retour du réseau.
- Bilan réel (`depenses.js`) : chaque dépense avec montant (AED ou €), catégorie et date, comparée au budget prévu. La part des comptes du groupe est ajoutée automatiquement (désactivable). Reste sur l’appareil.
- Tutoriel guidé en 8 étapes (`tutorial.js`) : bouton ? en haut, ou depuis la fenêtre des nouveautés.
- Carte : les 41 activités ont une position. Pour celles dont le départ dépend du prestataire (jet-ski, quad, hélicoptère, yacht, croisière), l'appli demande de vérifier ; chaque étape du planning peut avoir son lieu exact.
- Trajets : si le service ne répond pas, une durée estimée (≈) s'affiche.

## Service du groupe (`serveur/`)
Une fonction Netlify (`dubaiii-groupe.netlify.app/api/groupe`) garde un petit fichier par téléphone dans Netlify Blobs. L'appli fusionne ces fichiers ; pour un même élément, la modification la plus récente l'emporte. L'accès demande le code du groupe, dont seule l'empreinte (`GROUP_CODE_HASH`) est enregistrée sur Netlify. Ne jamais écrire le code dans ce dépôt, qui est public.

## Données
La V2 utilise `travel-budget-dubai-v2` et importe les données V1 `travel-budget-dubai-v1` si elles existent sur le **même navigateur et la même origine**. Le budget, la position et les numéros personnels restent sur l’appareil ; seuls le planning partagé, les votes, les comptes du groupe, l’hôtel et le point de rendez-vous sont synchronisés. Les tarifs sont des **estimations budgétaires**, pas des prix vérifiés en direct.

## Attention
Les dépenses payées sont déduites du reste à financer. L'épargne est supposée encore disponible : si elle a servi à payer, mettre à jour le montant épargné.
