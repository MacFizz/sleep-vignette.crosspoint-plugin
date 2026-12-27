# Sleep Vignette

Adds a vignette effect (darkened or lightened edges) to your sleep screen wallpapers. Works with the **Custom** sleep screen.

## Settings

All settings are in the web interface, **Plugins** tab, with a live preview on each wallpaper found:

- **Enable**
- **Edge tint**: white, light grey, mid grey, dark grey or black
- **Edge size**: where the vignette starts, from 5 to 75 %
- **Fade length**: 0 % gives a sharp edge, 100 % fades right up to the screen edge, up to 200 % for an even softer fade
- **Edge shape**: oval (default), round, rectangular or square
- **File name**: writes the image name, without its extension, in the corner of your choice
- **Custom text**: one line, up to 40 characters, placed the same way
- **Text colour**: white or light grey on dark edges, black or dark grey on light edges
- **Include /sleep.bmp**: untick it if another plugin (weather…) rewrites /sleep.bmp each time the reader sleeps

## How it works

CrossPoint never runs plugin code on the reader, so the vignette is applied to the wallpaper files themselves, from the browser, during File Transfer. It processes /sleep.bmp and the BMP images in /.sleep and /sleep, sized for the X3 (528 x 792) and X4 (480 x 800) screens.

Originals are kept in the plugin folder and are put back when the vignette is disabled. Changing a setting starts again from the originals, so effects never stack up.

Install the optional **Sleep Vignette (auto)** companion to process new wallpapers automatically when the File Manager is opened and after each upload.

## Credits

By macfizz. Developed with the help of an AI assistant (Claude, by Anthropic). MIT License.

# Vignettage veille

Ajoute un effet de vignettage aux fonds d'écran de veille (mode **Personnalisé**). Réglages dans l'onglet **Plugins** : activation, teinte, taille du bord, taille du dégradé, forme, nom du fichier et ligne de texte libre (40 caractères au plus) dans le coin de votre choix, et prise en compte de /sleep.bmp. L'aperçu montre chaque fond détecté. L'interface est en français si le navigateur l'est. Les originaux sont conservés et remis en place à la désactivation.
