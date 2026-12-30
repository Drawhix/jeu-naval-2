# Préférences du joueur

Quand il demande un patch, une version à jour ou un téléchargement du jeu :

- Donner **directement dans le tchat** le lien public du zip, du type
  `https://<hôte-aperçu>.grok-sandbox.com/Richelieu-Windows.zip`.
- L’hôte se lit dans `/tmp/preview-proxy.log` (en-tête `Host:` des requêtes récentes).
- Ne pas remplacer ce lien par un chemin de fichier, une carte de téléchargement, ni le bouton du menu : ça s’affiche comme du texte et ne télécharge rien.
- Le fichier servi est `public/Richelieu-Windows.zip`. Le reconstruire avant d’envoyer le lien s’il n’est pas à jour.
