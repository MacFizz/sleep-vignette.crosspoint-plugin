# Sleep Vignette — CrossPoint plugin

Adds a vignette effect (darkened or lightened edges) to the sleep screen
wallpapers of [CrossPoint Reader](https://github.com/crosspoint-reader/crosspoint-reader).

![Oval and rectangular vignettes with different fade lengths](docs/preview.png)

*[Version française plus bas.](#français)*

## Features

- Settings in the web interface, **Plugins** tab, with a live preview on each wallpaper found:
  - **Enable**
  - **Edge tint**: white, light grey, mid grey, dark grey or black
  - **Edge size**: where the vignette starts (5–75 %)
  - **Fade length**: 0 % = sharp edge, 100 % = fades right up to the screen
    edge, up to 200 % for an even softer fade
  - **Edge shape**: oval (default), round, rectangular or square
  - **File name**: writes the image name, without its extension, top or bottom,
    left or right
  - **Custom text**: one line, up to 40 characters, placed the same way
  - **Text colour**: white or light grey on dark edges, black or dark grey on
    light edges, white or black on mid grey
  - **Include /sleep.bmp**: untick it if another plugin (weather…) rewrites
    `/sleep.bmp` each time the reader sleeps
- Processes `/sleep.bmp` and the BMP images in `/.sleep` and `/sleep`
  (1, 2, 4, 8, 16, 24 and 32-bit BMPs).
- Keeps the originals: changing a setting starts again from them (effects never
  stack up), and disabling the vignette puts them back.
- English or French interface, following the browser language.
- Optional companion, [Sleep Vignette (auto)](https://github.com/macfizz/sleep-vignette-auto.crosspoint-plugin),
  to process new wallpapers automatically from the File Manager.

## Installation

**From Plugin Hub**: install *Sleep Vignette*, and optionally *Sleep Vignette (auto)*.

**Manually**: copy the `sleep-vignette.crosspoint-plugin` folder to `/plugins/`
on the SD card and rename it `sleep-vignette`.

Then:

1. On the reader, enable plugins and set **Settings > Sleep Screen** to **Custom**.
2. Start **File Transfer** and open the **Plugins** tab in a browser.
3. Tick **Enabled**, adjust the vignette, then click **Save and apply**.

## How it works

CrossPoint never runs plugin code on the reader: `plugin.js` only runs in the
browser, during File Transfer. The vignette is therefore baked into the
wallpaper files themselves:

1. each wallpaper is downloaded, and its original is saved in
   `<plugin folder>/originals/`;
2. it is placed on the screen the way the reader does it (centred, scaled down
   only when larger, *Fit* or *Crop* following the reader's setting), at the
   screen size (X3: 528 × 792, X4: 480 × 800);
3. the vignette, then the file name and custom text, are applied and the result is written back as an 8-bit
   greyscale BMP, which the reader dithers like any other wallpaper.

`state.json` remembers which files were processed and with which settings, so
only new or changed wallpapers are processed. The plugin's own BMPs are tagged
(`VG` in the header's reserved bytes), so a lost `state.json` never causes a
double vignette. It also keeps a fingerprint of each result, so a renamed
wallpaper keeps its original and gets its new name written.

The main plugin processes wallpapers when the Plugins tab is opened and when
settings are saved. The companion, mounted on the File Manager, does it when
that page is opened and after each upload. Both are the same `plugin.js` and
share the main plugin's `config.json`, `state.json` and `originals/`.

## Limitations

- Long texts are shrunk, then cut with “…”. Two texts in the same half share a
  line if they fit, otherwise they are stacked.
- Update both plugins together: an older companion would remove the texts.
- Processing needs the browser page to be open; a large photo takes a few
  seconds to transfer over Wi-Fi.
- Only the X3 and X4 screen sizes are known. On other devices, the image keeps
  its own size, so the vignette follows the image edges rather than the screen.
- A plugin that rewrites `/sleep.bmp` at every sleep overwrites the vignette:
  untick **Include /sleep.bmp** in that case.

## Development

`tests/run_test.py` runs the plugin in Chrome against a mock CrossPoint that
serves the firmware's own `FilesPage.html`, `PluginsPage.html` and
`plugin-host.js`:

```sh
pip install playwright pillow
git clone --depth 1 https://github.com/crosspoint-reader/crosspoint-reader.git
CROSSPOINT_HTML=crosspoint-reader/src/network/html python3 tests/run_test.py
```

The companion's `plugin.js` must stay identical to this one.

## Credits

By macfizz. Developed with the help of an AI assistant (Claude, by Anthropic).

## License

[MIT](LICENSE)

---

## Français

Ajoute un effet de vignettage (bords assombris ou éclaircis) aux fonds d'écran
de veille de CrossPoint Reader.

- Réglages dans l'interface web, onglet **Plugins**, avec aperçu sur chaque fond : activation,
  teinte du bord (blanc, trois gris, noir), taille du bord, taille du dégradé
  (0 à 200 %), forme du bord (ovale, rond, rectangulaire, carré), nom du
  fichier et une ligne de texte libre (40 caractères au plus) en haut ou en bas,
  à gauche ou à droite, couleur des textes et
  **Inclure /sleep.bmp**.
- Traite `/sleep.bmp` et les images BMP de `/.sleep` et `/sleep`.
- Les originaux sont conservés : un changement de réglage repart des
  originaux, et la désactivation les remet en place.
- Interface en français si le navigateur l'est.
- Le compagnon facultatif *Sleep Vignette (auto)* traite automatiquement les
  nouveaux fonds depuis le Gestionnaire de fichiers.

**Installation** : depuis Plugin Hub, ou en copiant le dossier
`sleep-vignette.crosspoint-plugin` dans `/plugins/` sous le nom
`sleep-vignette`. Ensuite, écran de veille sur **Personnalisé**, Transfert de
fichiers, onglet **Plugins**, cocher **Activé** puis **Enregistrer et appliquer**.

Le traitement se fait dans le navigateur, page ouverte. Seules les tailles
d'écran des X3 et X4 sont connues.

Développé par macfizz avec l'aide d'une IA (Claude, d'Anthropic). Licence MIT.
