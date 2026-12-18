# `zotero-lescribeaudio-srt-fr` — Plugin Zotero 7 (MIT) : Nettoyage `.SRT`/`.VTT`/`.TXT`, Typographie Française & Corpus IRaMuTeQ / Atlas.ti / NVivo

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](./LICENSE)
[![Zotero 7](https://img.shields.io/badge/Zotero-7.0%2B-cc2936.svg)](https://www.zotero.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-1e3a8a.svg)](./manifest.json)
[![Zotero 中文社区 · 已收录](https://zotero-chinese.com/badges/listed.svg)](https://zotero-chinese.com/plugins/)

Extension libre (**licence MIT**, **zéro dépendance**, **100 % hors-ligne**, aucun appel réseau) pour **Zotero 7**, conçue pour les chercheurs en sciences humaines et sociales (SHS), doctorants, ingénieurs d'études et équipes qualitatives utilisant **Zotero** avec **IRaMuTeQ**, **Atlas.ti**, **NVivo**, **MAXQDA** ou **TXM**.

---

## Fonctionnalités (100 % local dans Zotero 7)

Depuis le clic droit sur n'importe quelle pièce jointe **`.srt`**, **`.vtt`** ou **`.txt`** (ou directement sur sa référence parente) dans votre bibliothèque Zotero 7, deux actions apparaissent :

1. **Créer une note enfant propre FR (Atlas.ti / NVivo)** :
   - Supprime les en-têtes `WEBVTT`, commentaires `NOTE`, numéros de séquences, balises inline (`<c>`, `<i>`, `{\an8}`) et déduplique les sous-titres glissants (*rolling captions* YouTube / Teams).
   - Fusionne les répliques consécutives d'un même locuteur (`<v Mme Dubois>`, `Enquêté P1 :`, etc.) en conservant l'horodatage initial `[hh:mm:ss]`.
   - Applique la **typographie française insécable** (espace fine insécable `\u202F` avant `; ? ! %`, espace insécable `\u00A0` avant `:`, dans `« … »` et avant `€`) **sans casser les URLs (`https://...`) ni les horaires (`14:30`)**.
   - Crée automatiquement une **Note enfant Zotero** prête à annoter ou exporter vers **Atlas.ti / NVivo**.

2. **Créer une note corpus IRaMuTeQ (`****`)** :
   - Génère un bloc UTF-8 étoilé conforme **IRaMuTeQ / Alceste / TXM** (`**** *entretien_<slug>` + variables locuteurs `-*loc_<intervenant>`), en supprimant tout astérisque `*` parasite dans le corps du texte.

---

## Installation dans Zotero 7

1. Téléchargez la dernière archive `zotero-lescribeaudio-srt-fr-1.0.0.xpi` depuis les *Releases* GitHub (ou générez-la localement via `./build_xpi.sh`).
2. Dans **Zotero 7** : **Outils → Extensions** (*Tools → Plugins*).
3. Cliquez sur l'icône roue crantée (⚙) → **Installer une extension depuis un fichier…** (*Install Plugin From File…*) et sélectionnez `zotero-lescribeaudio-srt-fr-1.0.0.xpi`.

---

## Développement, Tests & Empaquetage `.xpi`

```bash
# Exécuter la suite de tests unitaires (Node.js >= 18, zéro dépendance)
node --test test/cleaner.test.mjs

# Construire l'archive Zotero 7 (.xpi)
chmod +x build_xpi.sh
./build_xpi.sh
```

## Soumission au Zotero Plugin Registry (`zotero-plugin-dev/zotero-plugin-registry`)

1. Publier le dépôt public `github.com/lescribeaudio/zotero-lescribeaudio-srt-fr` et créer la Release `v1.0.0` contenant `zotero-lescribeaudio-srt-fr-1.0.0.xpi`.
2. Forker `https://github.com/zotero-plugin-dev/zotero-plugin-registry`.
3. Copier `zotero-plugin-registry-meta.json` vers `plugins/srt-cleaner-fr@lescribeaudio.com/meta.json` et ouvrir la Pull Request.

---

## Ressources Open-Science & Documentation Associées

- **Guide & outils d'analyse textuelle IRaMuTeQ / Atlas.ti / NVivo :** [lescribeaudio.com/transcription-audio-iramuteq-atlasti-analyse-textuelle](https://lescribeaudio.com/transcription-audio-iramuteq-atlasti-analyse-textuelle)
- **Librairie CLI MIT (`npm` / `PyPI`, CERN Zenodo DOI `10.5281/zenodo.24087394`) :** [`srt-vtt-cleaner-fr`](https://doi.org/10.5281/zenodo.24087394)
- **Benchmark ouvert français v2.0 (20 IA, 60 PDF Word, DOI `10.5281/zenodo.24087382`) :** N°1/20 avec `82,0` vrais mots à corriger en moyenne sur 10 minutes d'enregistrement — [Consulter le banc d'essai](https://lescribeaudio.com/benchmarks-precision-transcription-ia-francais).
- **Confidentialité & double moteur sur Le Scribe Audio :** stockage chiffré AES-256 en France chez OVHcloud (suppression 1 clic) + choix entre *Précision maximale* (Google Cloud Vertex AI *Zero Data Retention*, éditeur américain soumis au Cloud Act) et *Option 100 % Souverain France / UE* hors Cloud Act (Mistral AI + OVHcloud AI Endpoints).
- **Éditeur :** LE SCRIBE AUDIO (EURL, SIREN `890 049 927`, Le Rheu — Rennes Métropole, tél. `09 61 44 46 64`).

## License

MIT © 2026 LE SCRIBE AUDIO
