// Sleep vignette / Vignettage veille — CrossPoint plugin (browser side)
// https://github.com/macfizz/sleep-vignette.crosspoint-plugin
// MIT License — Copyright (c) 2026 macfizz
// Developed with the help of an AI assistant (Claude, by Anthropic).
//
// Ajoute un effet de vignettage aux fonds d'écran de veille (/sleep.bmp,
// /.sleep/*.bmp et /sleep/*.bmp). CrossPoint n'exécute pas de code de plugin
// sur la liseuse : le vignettage est donc appliqué aux fichiers eux-mêmes, depuis
// le navigateur. L'interface suit la langue du navigateur (français ou anglais).
//
// Ce fichier sert à deux plugins :
//  - sleep-vignette (mount « settings ») : réglages et aperçu dans l'onglet
//    Plugins ; traite les fonds à l'ouverture de l'onglet et à l'enregistrement ;
//  - sleep-vignette-auto (mount « files », facultatif) : traite les fonds à
//    l'ouverture du Gestionnaire de fichiers et après chaque envoi de fichier.
// Les deux partagent config.json, state.json et le dossier originals du plugin
// principal. Les originaux permettent de changer les réglages sans cumuler les
// effets, et de tout restaurer quand le vignettage est désactivé.
(function () {
  'use strict';

  // ---------------------------------------------------------------- constantes
  const SCREENS = { X3: [528, 792], X4: [480, 800] };      // portrait, en pixels
  const TINTS = { white: 255, light: 192, mid: 128, dark: 64, black: 0 };
  const MAIN_NAME = 'sleep-vignette', AUTO_NAME = 'sleep-vignette-auto';
  const TINT_KEYS = ['white', 'light', 'mid', 'dark', 'black'];
  const SHAPE_KEYS = ['oval', 'round', 'rect', 'square'];

  // ------------------------------------------------- textes (français / anglais)
  const LANG = /^fr\b/i.test((typeof navigator !== 'undefined' && navigator.language) || '') ? 'fr' : 'en';
  const STRINGS = {
    fr: {
      tints: { white: 'Blanc', light: 'Gris clair', mid: 'Gris moyen', dark: 'Gris foncé', black: 'Noir' },
      shapes: { oval: 'Ovale', round: 'Rond', rect: 'Rectangulaire', square: 'Carré' },
      title: 'Vignettage du fond de veille',
      titleShort: 'Vignettage veille',
      enabled: 'Activation', on: 'Activé',
      sleepBmp: 'Inclure /sleep.bmp',
      sleepBmpHint: 'À décocher si un autre plugin (météo…) réécrit /sleep.bmp à chaque mise en veille.',
      tint: 'Teinte du bord', size: 'Taille du bord', gradient: 'Taille du dégradé', shape: 'Forme du bord',
      save: 'Enregistrer et appliquer',
      note: (root, auto, dir) => `S'applique aux images BMP de /.sleep et /sleep${root ? ' ainsi qu\'à /sleep.bmp' : ''}, ` +
        `à l'ouverture de cet onglet` + (auto
          ? `, à l'ouverture du Gestionnaire de fichiers et après chaque envoi de fichier (compagnon « ${AUTO_NAME} » installé).`
          : `. Pour un traitement automatique après chaque envoi de fichier, installe aussi le compagnon « ${AUTO_NAME} ».`) +
        ` Les originaux sont gardés dans ${dir}/originals ; désactiver le vignettage les remet en place.`,
      processing: (n, t, p) => `Traitement ${n}/${t} : ${p}`,
      restoring: (n, t, p) => `Restauration ${n}/${t} : ${p}`,
      changed: (n) => `${n} fond(s) vignetté(s)`,
      restored: (n) => `${n} original(aux) restauré(s)`,
      upToDate: 'Tout est à jour',
      off: 'Vignettage désactivé',
      withVignette: (n) => `${n} fond(s) avec vignettage.`,
      autoActive: (n) => `Activé — ${n} fond(s) avec vignettage.`,
      autoOff: 'Désactivé.',
      checking: 'Vérification des fonds d\'écran…',
      autoInfo: 'Les nouveaux fonds d\'écran sont traités automatiquement.',
      autoLink: 'Réglages dans l\'onglet Plugins',
      mainMissing: `Le plugin principal « ${MAIN_NAME} » est introuvable : installe-le aussi.`,
      errors: 'Erreurs : ', error: 'Erreur : ', sep: ' ; ',
      saveFailed: 'Enregistrement impossible : ',
      saved: 'Réglages enregistrés.',
      busy: 'Traitement en cours ; les nouveaux réglages seront appliqués juste après.',
      errAlready: (p) => `${p} : déjà vignetté, original introuvable`,
      errUnreadable: (p) => `${p} : image illisible`,
      errList: (d) => `liste de ${d} illisible`,
      errRead: (p, st) => `lecture de ${p} : HTTP ${st}`,
      errWrite: (p, t) => `écriture de ${p} : ${t}`
    },
    en: {
      tints: { white: 'White', light: 'Light grey', mid: 'Mid grey', dark: 'Dark grey', black: 'Black' },
      shapes: { oval: 'Oval', round: 'Round', rect: 'Rectangular', square: 'Square' },
      title: 'Sleep screen vignette',
      titleShort: 'Sleep vignette',
      enabled: 'Enable', on: 'Enabled',
      sleepBmp: 'Include /sleep.bmp',
      sleepBmpHint: 'Untick if another plugin (weather…) rewrites /sleep.bmp each time the reader sleeps.',
      tint: 'Edge tint', size: 'Edge size', gradient: 'Fade length', shape: 'Edge shape',
      save: 'Save and apply',
      note: (root, auto, dir) => `Applies to the BMP images in /.sleep and /sleep${root ? ' and to /sleep.bmp' : ''}, ` +
        `when this tab is opened` + (auto
          ? `, when the File Manager is opened and after each file upload (companion “${AUTO_NAME}” installed).`
          : `. To process new wallpapers automatically after each upload, also install the “${AUTO_NAME}” companion.`) +
        ` Originals are kept in ${dir}/originals; disabling the vignette puts them back.`,
      processing: (n, t, p) => `Processing ${n}/${t}: ${p}`,
      restoring: (n, t, p) => `Restoring ${n}/${t}: ${p}`,
      changed: (n) => `${n} wallpaper(s) vignetted`,
      restored: (n) => `${n} original(s) restored`,
      upToDate: 'Everything is up to date',
      off: 'Vignette disabled',
      withVignette: (n) => `${n} wallpaper(s) with a vignette.`,
      autoActive: (n) => `Enabled — ${n} wallpaper(s) with a vignette.`,
      autoOff: 'Disabled.',
      checking: 'Checking wallpapers…',
      autoInfo: 'New wallpapers are processed automatically.',
      autoLink: 'Settings in the Plugins tab',
      mainMissing: `The main plugin “${MAIN_NAME}” is not installed: please install it too.`,
      errors: 'Errors: ', error: 'Error: ', sep: '; ',
      saveFailed: 'Could not save: ',
      saved: 'Settings saved.',
      busy: 'Already processing; the new settings will be applied right after.',
      errAlready: (p) => `${p}: already vignetted, original not found`,
      errUnreadable: (p) => `${p}: unreadable image`,
      errList: (d) => `cannot list ${d}`,
      errRead: (p, st) => `reading ${p}: HTTP ${st}`,
      errWrite: (p, t) => `writing ${p}: ${t}`
    }
  };
  const T = STRINGS[LANG];
  const SIZE_MIN = 5, SIZE_MAX = 75;
  const GRAD_MIN = 0, GRAD_MAX = 200;
  const DEFAULTS = { enabled: false, sleepBmp: true, tint: 'black', size: 25, gradient: 100, shape: 'oval' };
  // Emplacements lus par l'écran de veille « Personnalisé ».
  const SOURCES = [
    { dir: '/', only: 'sleep.bmp', prefix: 'root' },
    { dir: '/.sleep', prefix: 'dot-sleep' },
    { dir: '/sleep', prefix: 'sleep' }
  ];
  const MARK0 = 0x56, MARK1 = 0x47;   // « VG » dans bfReserved1 : fichier produit par ce plugin

  function normalizeConfig(c) {
    c = Object.assign({}, DEFAULTS, c || {});
    c.enabled = c.enabled === true;
    c.sleepBmp = c.sleepBmp !== false;
    if (!(c.tint in TINTS)) c.tint = DEFAULTS.tint;
    if (!SHAPE_KEYS.includes(c.shape)) c.shape = DEFAULTS.shape;
    c.size = Math.round(Number(c.size));
    if (!Number.isFinite(c.size)) c.size = DEFAULTS.size;
    c.size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, c.size));
    c.gradient = Math.round(Number(c.gradient));
    if (!Number.isFinite(c.gradient)) c.gradient = DEFAULTS.gradient;
    c.gradient = Math.min(GRAD_MAX, Math.max(GRAD_MIN, c.gradient));
    return c;
  }

  // ------------------------------------------------------------ lecture BMP
  // Renvoie { w, h, gray } (luminance 8 bits, ligne du haut en premier), ou null
  // si le format n'est pas géré ici (le navigateur prend alors le relais).
  function decodeBmp(ab) {
    const u8 = new Uint8Array(ab);
    if (u8.length < 54 || u8[0] !== 0x42 || u8[1] !== 0x4D) return null;
    const dv = new DataView(ab);
    const off = dv.getUint32(10, true);
    const hs = dv.getUint32(14, true);
    if (hs < 40) return null;
    const w = dv.getInt32(18, true);
    let h = dv.getInt32(22, true);
    const bpp = dv.getUint16(28, true);
    const comp = dv.getUint32(30, true);
    const used = dv.getUint32(46, true);
    const topDown = h < 0;
    h = Math.abs(h);
    if (w <= 0 || h <= 0 || w > 8192 || h > 8192) return null;
    if (![1, 2, 4, 8, 16, 24, 32].includes(bpp)) return null;
    if (!(comp === 0 || (comp === 3 && (bpp === 16 || bpp === 32)))) return null;

    const lum = (r, g, b) => (r * 77 + g * 150 + b * 29 + 128) >> 8;
    let pal = null;
    if (bpp <= 8) {
      const n = Math.min(used || (1 << bpp), 256);
      const p0 = 14 + hs;
      if (p0 + n * 4 > u8.length) return null;
      pal = new Uint8Array(256);
      for (let i = 0; i < n; i++) pal[i] = lum(u8[p0 + i * 4 + 2], u8[p0 + i * 4 + 1], u8[p0 + i * 4]);
    }
    let masks = null;
    if (comp === 3) masks = [dv.getUint32(54, true), dv.getUint32(58, true), dv.getUint32(62, true)];
    else if (bpp === 16) masks = [0x7C00, 0x03E0, 0x001F];
    const chan = (v, m) => {
      if (!m) return 0;
      let s = 0;
      while (!((m >>> s) & 1)) s++;
      const max = m >>> s;
      return Math.round(((v & m) >>> s) * 255 / max);
    };

    const rowBytes = ((w * bpp + 31) >>> 5) << 2;
    if (off + rowBytes * h > u8.length) return null;
    const gray = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = off + (topDown ? y : h - 1 - y) * rowBytes;
      const o = y * w;
      switch (bpp) {
        case 1: case 2: case 4: case 8: {
          const per = 8 / bpp, mask = (1 << bpp) - 1;
          for (let x = 0; x < w; x++) {
            const byte = u8[row + ((x / per) | 0)];
            const shift = 8 - bpp * ((x % per) + 1);
            gray[o + x] = pal[(byte >> shift) & mask];
          }
          break;
        }
        case 16:
          for (let x = 0; x < w; x++) {
            const v = dv.getUint16(row + x * 2, true);
            gray[o + x] = lum(chan(v, masks[0]), chan(v, masks[1]), chan(v, masks[2]));
          }
          break;
        case 24:
          for (let x = 0; x < w; x++) {
            const p = row + x * 3;
            gray[o + x] = lum(u8[p + 2], u8[p + 1], u8[p]);
          }
          break;
        case 32:
          for (let x = 0; x < w; x++) {
            const p = row + x * 4;
            if (masks) {
              const v = dv.getUint32(p, true);
              gray[o + x] = lum(chan(v, masks[0]), chan(v, masks[1]), chan(v, masks[2]));
            } else {
              gray[o + x] = lum(u8[p + 2], u8[p + 1], u8[p]);
            }
          }
          break;
      }
    }
    return { w, h, gray };
  }

  function grayToCanvas(img) {
    const c = document.createElement('canvas');
    c.width = img.w; c.height = img.h;
    const ctx = c.getContext('2d');
    const id = ctx.createImageData(img.w, img.h);
    const d = id.data;
    for (let i = 0, j = 0; i < img.gray.length; i++, j += 4) {
      d[j] = d[j + 1] = d[j + 2] = img.gray[i];
      d[j + 3] = 255;
    }
    ctx.putImageData(id, 0, 0);
    return c;
  }

  function canvasToGray(c) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const gray = new Uint8Array(c.width * c.height);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
      gray[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29 + 128) >> 8;
    }
    return { w: c.width, h: c.height, gray };
  }

  async function decodeImage(ab) {
    const img = decodeBmp(ab);
    if (img) return img;
    // Formats que le décodeur ci-dessus ne gère pas (RLE, en-tête OS/2…).
    const bmp = await createImageBitmap(new Blob([ab], { type: 'image/bmp' }));
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0);
    return canvasToGray(c);
  }

  // Place l'image sur l'écran comme le fait la liseuse : centrée, réduite
  // seulement si elle dépasse (Ajuster ou Rogner selon le réglage), fond blanc.
  function toScreen(img, W, H, crop) {
    if (!W || !H) return img;
    if (img.w === W && img.h === H) return img;
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    let s = 1;
    if (img.w > W || img.h > H) s = crop ? Math.max(W / img.w, H / img.h) : Math.min(W / img.w, H / img.h);
    const dw = Math.round(img.w * s), dh = Math.round(img.h * s);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(grayToCanvas(img), Math.floor((W - dw) / 2), Math.floor((H - dh) / 2), dw, dh);
    return canvasToGray(out);
  }

  // --------------------------------------------------------------- vignettage
  function applyVignette(img, cfg) {
    const { w: W, h: H, gray } = img;
    const tint = TINTS[cfg.tint];
    const s = cfg.size / 100;
    const out = new Uint8Array(gray.length);
    // Courbe douce : démarrage très lent côté clair, arrivée adoucie côté bord.
    const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (3 - 2 * t));
    const cx = (W - 1) / 2, cy = (H - 1) / 2;
    const m = Math.min(W, H) / 2;
    const radial = cfg.shape === 'oval' || cfg.shape === 'round';
    // Demi-axes de la zone claire : l'écran entier (ovale, rectangulaire)
    // ou un carré / cercle centré sur la plus petite dimension (rond, carré).
    const ax = (cfg.shape === 'oval' || cfg.shape === 'rect') ? W / 2 : m;
    const ay = (cfg.shape === 'oval' || cfg.shape === 'rect') ? H / 2 : m;
    // Taille du bord : où commence le vignettage. Taille du dégradé : longueur du
    // fondu, en % de la bande. À 100 % il finit pile au bord de l'écran ; en
    // dessous, la fin de la bande est en teinte pleine ; au-dessus, le fondu se
    // prolonge au-delà de l'écran et le bord n'est pas totalement teinté.
    // Un minimum d'environ 1,5 px garde un bord lissé à 0 %.
    const g = cfg.gradient / 100;
    const band = s * Math.min(ax, ay);          // largeur de la bande, formes droites (px)
    const fadePx = Math.max(band * g, 1.5);     // largeur du fondu, formes droites (px)
    const inner = 1 - s;                        // début du vignettage, formes rondes
    const fade = Math.max(s * g, 1.5 / Math.min(ax, ay)); // largeur du fondu, formes rondes
    for (let y = 0; y < H; y++) {
      const dy = y - cy;
      for (let x = 0; x < W; x++) {
        const dx = x - cx;
        let t;
        if (radial) {
          const d = Math.sqrt((dx / ax) * (dx / ax) + (dy / ay) * (dy / ay));
          t = sm((d - inner) / fade);
        } else {
          const ex = ax - Math.abs(dx), ey = ay - Math.abs(dy);
          if (ex <= 0 || ey <= 0) t = 1;
          else {
            const tx = sm((band - ex) / fadePx), ty = sm((band - ey) / fadePx);
            t = 1 - (1 - tx) * (1 - ty);
          }
        }
        const i = y * W + x;
        const g = gray[i];
        out[i] = Math.round(g + (tint - g) * t);
      }
    }
    return { w: W, h: H, gray: out };
  }

  // ---------------------------------------------------- écriture BMP 8 bits
  function bmpSize(W, H) { return 14 + 40 + 1024 + ((W + 3) & ~3) * H; }

  function encodeBmp8(img) {
    const { w: W, h: H, gray } = img;
    const rowBytes = (W + 3) & ~3;
    const off = 14 + 40 + 1024;
    const size = off + rowBytes * H;
    const ab = new ArrayBuffer(size);
    const dv = new DataView(ab);
    const u8 = new Uint8Array(ab);
    u8[0] = 0x42; u8[1] = 0x4D;
    dv.setUint32(2, size, true);
    u8[6] = MARK0; u8[7] = MARK1;               // marqueur du plugin
    dv.setUint32(10, off, true);
    dv.setUint32(14, 40, true);
    dv.setInt32(18, W, true);
    dv.setInt32(22, H, true);                   // positif : lignes du bas vers le haut
    dv.setUint16(26, 1, true);
    dv.setUint16(28, 8, true);
    dv.setUint32(30, 0, true);
    dv.setUint32(34, rowBytes * H, true);
    dv.setInt32(38, 2835, true);
    dv.setInt32(42, 2835, true);
    dv.setUint32(46, 256, true);
    dv.setUint32(50, 0, true);
    for (let i = 0; i < 256; i++) { const p = 54 + i * 4; u8[p] = u8[p + 1] = u8[p + 2] = i; }
    for (let y = 0; y < H; y++) u8.set(gray.subarray(y * W, y * W + W), off + (H - 1 - y) * rowBytes);
    return u8;
  }

  const isOurs = (ab) => { const u8 = new Uint8Array(ab, 0, Math.min(8, ab.byteLength));
    return u8.length >= 8 && u8[0] === 0x42 && u8[1] === 0x4D && u8[6] === MARK0 && u8[7] === MARK1; };

  // ------------------------------------------------------------ accès liseuse
  const enc = encodeURIComponent;
  const joinPath = (dir, name) => (dir.endsWith('/') ? dir : dir + '/') + name;

  async function getJson(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(url + ' : HTTP ' + r.status);
    return r.json();
  }
  async function listDir(dir) {
    const a = await getJson('/api/files?path=' + enc(dir) + '&_=' + Date.now());
    if (!Array.isArray(a)) throw new Error(T.errList(dir));
    return a;
  }
  async function download(path) {
    const r = await fetch('/download?path=' + enc(path) + '&_=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) { const e = new Error(T.errRead(path, r.status)); e.status = r.status; throw e; }
    return r.arrayBuffer();
  }
  async function upload(dir, name, bytes, type) {
    const fd = new FormData();
    fd.append('file', new Blob([bytes], { type: type || 'image/bmp' }), name);
    const r = await fetch('/upload?path=' + enc(dir) + '&overwrite=1', { method: 'POST', body: fd });
    if (!r.ok) throw new Error(T.errWrite(joinPath(dir, name), await r.text()));
  }
  async function removeFile(path) {
    await fetch('/delete', { method: 'POST', body: new URLSearchParams({ path }) });
  }
  async function makeDir(parent, name) {
    // Échoue sans conséquence si le dossier existe déjà.
    await fetch('/mkdir', { method: 'POST', body: new URLSearchParams({ name, path: parent }) });
  }
  async function readEnv() {
    let device = null, crop = false;
    try { device = (await getJson('/api/status')).device || null; } catch (e) { /* inconnu */ }
    try {
      const list = await getJson('/api/settings?keys=sleepScreenCoverMode');
      const e = Array.isArray(list) && list.find((x) => x.key === 'sleepScreenCoverMode');
      crop = !!e && Number(e.value) === 1;
    } catch (e) { /* Ajuster par défaut */ }
    const dims = SCREENS[device] || [0, 0];
    return { device, W: dims[0], H: dims[1], crop };
  }
  const signature = (cfg, env) =>
    `${env.W}x${env.H}${env.crop ? 'c' : 'f'}|${cfg.tint}|${cfg.size}|${cfg.gradient}|${cfg.shape}`;

  // ==================================================================== plugin
  CrossPoint.registerPlugin(async (container, api) => {
    const page = location.pathname;
    // Le même fichier sert deux plugins : « sleep-vignette » (réglages, onglet
    // Plugins) et « sleep-vignette-auto » (compagnon facultatif du Gestionnaire
    // de fichiers). Tous deux partagent le dossier du plugin principal.
    const isAuto = api.name === AUTO_NAME;
    let plugins = [];
    try { plugins = await getJson('/api/plugins'); } catch (e) { /* liste indisponible */ }
    if (!Array.isArray(plugins)) plugins = [];
    const mainInfo = plugins.find((p) => p.name === MAIN_NAME);
    const autoInstalled = plugins.some((p) => p.name === AUTO_NAME);
    const dataDir = isAuto ? ((mainInfo && mainInfo.dir) || '/plugins/' + MAIN_NAME) : api.dir;
    const origDir = dataDir + '/originals';
    const enc8 = (t) => new TextEncoder().encode(t);

    async function readJson(file, fallback) {
      try {
        const r = await fetch('/download?path=' + enc(joinPath(dataDir, file)) + '&_=' + Date.now(), { cache: 'no-store' });
        return r.ok ? await r.json() : fallback;
      } catch (e) { return fallback; }
    }
    let cfg = normalizeConfig(await readJson('config.json', {}));
    let state = await readJson('state.json', {});
    if (!state || typeof state.files !== 'object' || !state.files) state = { files: {} };
    const saveConfig = () => upload(dataDir, 'config.json', enc8(JSON.stringify(cfg)), 'application/json');
    const saveState = () => upload(dataDir, 'state.json', enc8(JSON.stringify(state)), 'application/json');

    if (isAuto && !mainInfo) {
      container.innerHTML = `<h2>${T.titleShort}</h2><p style="color:var(--danger-color)">${T.mainMissing}</p>`;
      return;
    }

    // ------------------------------------------------------------ traitement
    const failed = new Set();    // fichiers illisibles : pas de nouvel essai pendant cette visite
    let busy = false, again = false;
    let onProgress = () => {};

    async function processAll() {
      if (busy) { again = true; return null; }
      busy = true;
      let total = { changed: 0, restored: 0, errors: [] };
      try {
        do {
          again = false;
          const r = await processOnce();
          total.changed += r.changed; total.restored += r.restored; total.errors.push(...r.errors);
        } while (again);
      } finally { busy = false; }
      return total;
    }

    async function processOnce() {
      const res = { changed: 0, restored: 0, errors: [] };
      const env = await readEnv();
      const sig = signature(cfg, env);
      const seen = new Set();
      const listedDirs = new Set();
      let dirReady = false;
      const todo = [];

      for (const src of SOURCES) {
        let files;
        try { files = await listDir(src.dir); } catch (e) { res.errors.push(e.message); continue; }
        listedDirs.add(src.dir);
        for (const f of files) {
          if (f.isDirectory || f.name.startsWith('.') || !/\.bmp$/i.test(f.name)) continue;
          if (src.only && f.name !== src.only) continue;
          const path = joinPath(src.dir, f.name);
          seen.add(path);
          todo.push({ src, f, path });
        }
      }

      let n = 0;
      for (const { src, f, path } of todo) {
        n++;
        const st = state.files[path];
        const origName = (st && st.orig) || src.prefix + '__' + f.name;
        try {
          // /sleep.bmp peut être exclu : il est alors traité comme si le vignettage était désactivé.
          const active = cfg.enabled && (src.prefix !== 'root' || cfg.sleepBmp);
          if (active) {
            if (st && st.size === f.size && st.sig === sig) continue;     // déjà à jour
            if (failed.has(path + '|' + f.size)) continue;
            onProgress(T.processing(n, todo.length, path));
            let original;
            if (st && st.size === f.size) {
              // Fichier produit par le plugin, réglages modifiés : on repart de l'original.
              original = await download(joinPath(origDir, origName));
            } else {
              const current = await download(path);
              if (isOurs(current)) {
                // Déjà vignetté (état perdu) : on récupère l'original s'il existe.
                try { original = await download(joinPath(origDir, origName)); }
                catch (e) { res.errors.push(T.errAlready(path)); failed.add(path + '|' + f.size); continue; }
              } else {
                original = current;
                if (!dirReady) { await makeDir(dataDir, 'originals'); dirReady = true; }
                await upload(origDir, origName, original);
              }
            }
            let img;
            try { img = await decodeImage(original); }
            catch (e) { res.errors.push(T.errUnreadable(path)); failed.add(path + '|' + f.size); continue; }
            const out = encodeBmp8(applyVignette(toScreen(img, env.W, env.H, env.crop), cfg));
            // L'état est enregistré avant l'écriture : si celle-ci échoue, la taille
            // ne correspondra pas et le fichier sera repris tel quel au prochain passage.
            state.files[path] = { orig: origName, size: out.length, sig };
            await saveState();
            await upload(src.dir, f.name, out);
            res.changed++;
          } else if (st) {
            onProgress(T.restoring(n, todo.length, path));
            if (st.size === f.size) {
              const original = await download(joinPath(origDir, origName));
              await upload(src.dir, f.name, original);
              res.restored++;
            }
            await removeFile(joinPath(origDir, origName));
            delete state.files[path];
            await saveState();
          }
        } catch (e) {
          res.errors.push(e.message || String(e));
        }
      }

      // Fonds d'écran supprimés entre-temps : on oublie leur original.
      let pruned = false;
      for (const path of Object.keys(state.files)) {
        const dir = path.slice(0, path.lastIndexOf('/')) || '/';
        if (seen.has(path) || !listedDirs.has(dir)) continue;
        try { await removeFile(joinPath(origDir, state.files[path].orig)); } catch (e) { /* déjà absent */ }
        delete state.files[path];
        pruned = true;
      }
      if (pruned) await saveState();
      return res;
    }

    if (!isAuto) api.registerAction('apply', async () => {
      const r = await processAll();
      return r ? { changed: r.changed, restored: r.restored, errors: r.errors.length } : { busy: true };
    });

    // Page d'exécution invisible : seules les actions de la file d'attente comptent.
    if (page === '/plugins-run') return;

    // ------------------------------------------- compagnon du Gestionnaire
    if (isAuto) {
      container.innerHTML = `
        <h2></h2>
        <p data-out style="color:var(--muted-color);margin:0"></p>
        <p style="color:var(--muted-color);font-size:0.9em;margin-bottom:0">
          <span data-info></span> <a href="/plugins" data-link></a>
        </p>`;
      container.querySelector('h2').textContent = T.titleShort;
      container.querySelector('[data-info]').textContent = T.autoInfo;
      container.querySelector('[data-link]').textContent = T.autoLink;
      const out = container.querySelector('[data-out]');
      const setOut = (t, color) => { out.textContent = t; out.style.color = color || 'var(--muted-color)'; };
      onProgress = (t) => setOut(t);
      const count = () => Object.keys(state.files).length;
      const idle = () => setOut(cfg.enabled ? T.autoActive(count()) : T.autoOff);
      const go = async () => {
        if (!(cfg.enabled || count())) return idle();
        try {
          const r = await processAll();
          if (!r) return;
          if (r.errors.length) return setOut(T.errors + r.errors.join(T.sep), 'var(--danger-color)');
          if (r.changed || r.restored) {
            setOut((r.changed ? T.changed(r.changed) : T.restored(r.restored)) + ' — ' + T.withVignette(count()),
                   'var(--success-color)');
          } else idle();
        } catch (e) { setOut(T.error + (e.message || e), 'var(--danger-color)'); }
      };
      setOut(T.checking);
      go();
      const table = document.getElementById('file-table');
      if (table && window.MutationObserver) {
        let t = null;
        new MutationObserver(() => { clearTimeout(t); t = setTimeout(go, 1500); }).observe(table, { childList: true });
      }
      return;
    }

    // -------------------------------------------------------------- interface
    const opts = (keys, labels, cur) => keys.map((k) =>
      `<option value="${k}"${k === cur ? ' selected' : ''}>${labels[k]}</option>`).join('');
    const row = (label, control) => `
      <div class="setting-row">
        <div class="setting-name">${label}</div>
        <div class="setting-control">${control}</div>
      </div>`;
    const slider = (k, min, max) =>
      `<input type="range" data-k="${k}" min="${min}" max="${max}" step="5" style="vertical-align:middle">` +
      `<span data-${k}-out style="margin-left:6px"></span>`;
    container.innerHTML = `
      <h2>${T.title}</h2>
      ${row(T.enabled, `<label><input type="checkbox" data-k="enabled"> ${T.on}</label>`)}
      ${row(T.tint, `<select data-k="tint">${opts(TINT_KEYS, T.tints, cfg.tint)}</select>`)}
      ${row(T.size, slider('size', SIZE_MIN, SIZE_MAX))}
      ${row(T.gradient, slider('gradient', GRAD_MIN, GRAD_MAX))}
      ${row(T.shape, `<select data-k="shape">${opts(SHAPE_KEYS, T.shapes, cfg.shape)}</select>`)}
      ${row(`${T.sleepBmp}<div style="font-weight:normal;font-size:0.85em;color:var(--muted-color)">${T.sleepBmpHint}</div>`,
            `<input type="checkbox" data-k="sleepBmp">`)}
      <div style="display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-top:10px">
        <canvas data-preview style="width:150px;border:1px solid var(--border-color);background:#fff"></canvas>
        <div style="flex:1;min-width:200px">
          <p style="margin-top:0"><button class="btn-small btn-add" data-act="save">${T.save}</button></p>
          <p data-out style="color:var(--muted-color)"></p>
          <p data-note style="color:var(--muted-color);font-size:0.9em"></p>
        </div>
      </div>`;
    const $ = (sel) => container.querySelector(sel);
    const out = $('[data-out]');
    const setOut = (t, color) => { out.textContent = t; out.style.color = color || 'var(--muted-color)'; };
    onProgress = (t) => setOut(t);
    const updateNote = () => { $('[data-note]').textContent = T.note(cfg.sleepBmp, autoInstalled, dataDir); };
    updateNote();

    const fields = {
      enabled: $('[data-k=enabled]'), sleepBmp: $('[data-k=sleepBmp]'), tint: $('[data-k=tint]'),
      size: $('[data-k=size]'), gradient: $('[data-k=gradient]'), shape: $('[data-k=shape]')
    };
    fields.enabled.checked = cfg.enabled;
    fields.sleepBmp.checked = cfg.sleepBmp;
    fields.size.value = cfg.size;
    fields.gradient.value = cfg.gradient;
    const readForm = () => normalizeConfig({
      enabled: fields.enabled.checked, sleepBmp: fields.sleepBmp.checked, tint: fields.tint.value,
      size: Number(fields.size.value), gradient: Number(fields.gradient.value), shape: fields.shape.value
    });
    const showValues = (c) => {
      $('[data-size-out]').textContent = c.size + ' %';
      $('[data-gradient-out]').textContent = c.gradient + ' %';
    };
    showValues(cfg);

    // ---------------------------------------------------------------- aperçu
    const canvas = $('[data-preview]');
    let previewEnv = null, previewSrc = null, previewTimer = null;
    function sampleImage(W, H) {
      const gray = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        gray[y * W + x] = ((x + y) >> 5) & 1 ? 175 : 215;
      }
      return { w: W, h: H, gray };
    }
    async function loadPreviewSource() {
      previewEnv = await readEnv();
      const W = previewEnv.W || 480, H = previewEnv.H || 800;
      try {
        const done = Object.entries(state.files)[0];
        let ab = null;
        if (done) ab = await download(joinPath(origDir, done[1].orig));
        else {
          for (const src of SOURCES) {
            const files = await listDir(src.dir).catch(() => []);
            const f = files.find((x) => !x.isDirectory && /\.bmp$/i.test(x.name) && !x.name.startsWith('.') &&
                                         (!src.only || x.name === src.only));
            if (f) { ab = await download(joinPath(src.dir, f.name)); break; }
          }
        }
        if (ab) { previewSrc = toScreen(await decodeImage(ab), W, H, previewEnv.crop); return; }
      } catch (e) { /* aperçu sur image d'exemple */ }
      previewSrc = sampleImage(W, H);
    }
    function drawPreview() {
      const c = readForm();
      showValues(c);
      if (!previewSrc) return;
      const img = applyVignette(previewSrc, c);
      canvas.width = img.w; canvas.height = img.h;
      const ctx = canvas.getContext('2d');
      const id = ctx.createImageData(img.w, img.h);
      for (let i = 0, j = 0; i < img.gray.length; i++, j += 4) {
        id.data[j] = id.data[j + 1] = id.data[j + 2] = img.gray[i]; id.data[j + 3] = 255;
      }
      ctx.putImageData(id, 0, 0);
    }
    const schedulePreview = () => { clearTimeout(previewTimer); previewTimer = setTimeout(drawPreview, 120); };
    for (const k of ['tint', 'size', 'gradient', 'shape']) {
      fields[k].addEventListener('input', schedulePreview);
      fields[k].addEventListener('change', schedulePreview);
    }

    // ------------------------------------------------------------ exécution
    const report = (r) => {
      const count = Object.keys(state.files).length;
      const parts = [];
      if (r.changed) parts.push(T.changed(r.changed));
      if (r.restored) parts.push(T.restored(r.restored));
      if (!parts.length) parts.push(cfg.enabled ? T.upToDate : T.off);
      const msg = parts.join(', ') + (cfg.enabled ? ' — ' + T.withVignette(count) : '.');
      if (r.errors.length) setOut(msg + ' ' + T.errors + r.errors.join(T.sep), 'var(--danger-color)');
      else setOut(msg, r.changed || r.restored ? 'var(--success-color)' : undefined);
    };
    const run = async () => {
      try {
        const r = await processAll();
        if (r) report(r);
        else setOut(T.busy);
      } catch (e) { setOut(T.error + (e.message || e), 'var(--danger-color)'); }
    };

    $('[data-act=save]').onclick = async () => {
      cfg = readForm();
      try { await saveConfig(); }
      catch (e) { setOut(T.saveFailed + e.message, 'var(--danger-color)'); return; }
      updateNote();
      setOut(T.saved);
      await run();
    };

    loadPreviewSource().then(drawPreview);
    if (cfg.enabled || Object.keys(state.files).length) run();
  });
})();
