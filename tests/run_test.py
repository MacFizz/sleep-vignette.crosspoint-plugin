"""End-to-end test of the plugin in a real browser, against a mock CrossPoint.

The mock serves the firmware's own FilesPage.html, PluginsPage.html and
plugin-host.js, and emulates the endpoints the plugin uses on a local folder
that plays the SD card.

    pip install playwright pillow
    CROSSPOINT_HTML=/path/to/crosspoint-reader/src/network/html python3 tests/run_test.py

Optional: CHROME=/path/to/chrome (else Playwright's Chromium), and
AUTO_PAYLOAD=/path/to/sleep-vignette-auto.crosspoint-plugin (the companion's
payload folder; by default the sibling repository is used).
"""
import hashlib, json, os, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
MAIN_PAYLOAD = os.path.join(REPO, "sleep-vignette.crosspoint-plugin")
AUTO_PAYLOAD = os.environ.get("AUTO_PAYLOAD") or os.path.join(
    os.path.dirname(REPO), "sleep-vignette-auto.crosspoint-plugin", "sleep-vignette-auto.crosspoint-plugin")
HTML = os.environ["CROSSPOINT_HTML"]
WORK = tempfile.mkdtemp(prefix="sleep-vignette-test-")
SD = os.path.join(WORK, "sd")
INIT = os.path.join(WORK, "sd_initial")
OUT = os.path.join(WORK, "out")
PORT = 8765
BASE = f"http://127.0.0.1:{PORT}"
WALL = ["sleep.bmp", ".sleep/a.bmp", ".sleep/b.bmp", "sleep/c.bmp", "sleep/d.bmp"]
ORIG = {"sleep.bmp": "root__sleep.bmp", ".sleep/a.bmp": "dot-sleep__a.bmp", ".sleep/b.bmp": "dot-sleep__b.bmp",
        "sleep/c.bmp": "sleep__c.bmp", "sleep/d.bmp": "sleep__d.bmp"}
PDIR = SD + "/plugins/sleep-vignette"
OUT_SIZE = 14 + 40 + 1024 + 528 * 792

os.makedirs(OUT)
subprocess.run([sys.executable, os.path.join(HERE, "make_images.py"), INIT], check=True)
shutil.copytree(INIT, SD)
shutil.copytree(MAIN_PAYLOAD, PDIR)
srv = subprocess.Popen([sys.executable, os.path.join(HERE, "mock_server.py"), HTML, SD, str(PORT), "X3"])
time.sleep(1)

def md5(p): return hashlib.md5(open(p, "rb").read()).hexdigest()
def ours(p):
    b = open(p, "rb").read(8); return b[6:8] == b"VG"
def log(): return json.loads(urllib.request.urlopen(BASE + "/__log").read())
init = {w: md5(INIT + "/" + w) for w in WALL}
fails = []
def check(cond, msg):
    print(("OK   " if cond else "FAIL ") + msg)
    if not cond: fails.append(msg)

with sync_playwright() as p:
    chrome = os.environ.get("CHROME")
    b = p.chromium.launch(executable_path=chrome, args=["--no-sandbox"]) if chrome else p.chromium.launch()
    pg = b.new_page(locale="fr-FR")
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))

    def open_settings():
        pg.goto(BASE + "/plugins")
        pg.wait_for_selector("#plugin-sleep-vignette [data-act=save]", timeout=15000)

    def open_files(path="/", auto=True):
        pg.goto(BASE + "/files?path=" + path)
        if auto: pg.wait_for_selector("#plugin-sleep-vignette-auto [data-out]", timeout=15000)
        else: time.sleep(3)

    def save():
        pg.evaluate("document.querySelector('#plugin-sleep-vignette [data-out]').textContent = ''")
        pg.click("#plugin-sleep-vignette [data-act=save]")

    def wait_done(timeout=60, card=None):
        if card is None:
            card = "sleep-vignette-auto" if "/files" in pg.url else "sleep-vignette"
        sel = f"#plugin-{card} [data-out]"
        t0 = time.time()
        while time.time() - t0 < timeout:
            t = pg.inner_text(sel)
            if t and not t.startswith(("Traitement", "Restauration", "Réglages", "Vérification")):
                return t
            time.sleep(0.3)
        return "TIMEOUT " + pg.inner_text(sel)

    # 1. Désactivé par défaut : rien ne bouge
    open_settings(); time.sleep(3)
    check(all(md5(SD + "/" + w) == init[w] for w in WALL), "désactivé par défaut : aucun fichier modifié")
    pg.screenshot(path=OUT + "/shot_ui.png", full_page=True)
    check("installe aussi le compagnon" in pg.inner_text("#plugin-sleep-vignette"), "note : compagnon absent signalé")
    open_files("/", auto=False)
    check(pg.query_selector("#plugin-sleep-vignette") is None and pg.query_selector("#plugin-sleep-vignette-auto") is None,
          "Gestionnaire sans compagnon : pas de carte")
    open_settings()

    # 2. Activation (défaut : noir, 25 %, ovale)
    pg.check("#plugin-sleep-vignette [data-k=enabled]")
    save()
    print("  ->", wait_done())
    check(all(ours(SD + "/" + w) and os.path.getsize(SD + "/" + w) == OUT_SIZE for w in WALL), "tous vignettés, 528x792 8 bits")
    check(all(md5(PDIR + "/originals/" + ORIG[w]) == init[w] for w in WALL), "originaux sauvegardés à l'identique")
    check(not ours(SD + "/.sleep/notes.txt") and open(SD + "/.sleep/notes.txt").read() == "x", "fichier non-BMP ignoré")
    st = json.load(open(PDIR + "/state.json")); check(len(st["files"]) == 5, "state.json : 5 entrées")
    shutil.copy(SD + "/sleep/c.bmp", OUT + "/out_oval_black_25.bmp")
    shutil.copy(SD + "/sleep.bmp", OUT + "/out_sleepbmp_oval.bmp")
    shutil.copy(SD + "/.sleep/b.bmp", OUT + "/out_small_oval.bmp")
    shutil.copy(SD + "/sleep/d.bmp", OUT + "/out_2bit_oval.bmp")

    # 3. Rechargement sans changement : aucune écriture
    n0 = len(log()); open_settings(); time.sleep(4)
    writes = [e for e in log()[n0:] if e[0] == "PUT"]
    check(not writes, "rechargement : aucune réécriture (%d)" % len(writes))

    # 4. Changement de réglages : repart des originaux (pas de cumul)
    for shape, tint, size in [("round", "dark", 30), ("rect", "white", 20), ("square", "light", 40), ("oval", "mid", 50)]:
        pg.select_option("#plugin-sleep-vignette [data-k=shape]", shape)
        pg.select_option("#plugin-sleep-vignette [data-k=tint]", tint)
        pg.fill("#plugin-sleep-vignette [data-k=size]", str(size))
        save()
        print("  ->", wait_done())
        shutil.copy(SD + "/sleep/c.bmp", f"{OUT}/out_{shape}_{tint}_{size}.bmp")
    for shape in ["oval", "rect"]:
        for grad in [50, 100, 150, 200]:
            pg.select_option("#plugin-sleep-vignette [data-k=shape]", shape)
            pg.select_option("#plugin-sleep-vignette [data-k=tint]", "black")
            pg.fill("#plugin-sleep-vignette [data-k=size]", "30")
            pg.fill("#plugin-sleep-vignette [data-k=gradient]", str(grad))
            save(); r = wait_done(); print("  ->", r)
            check(r.startswith("5 fond"), f"dégradé {grad} % ({shape}) : retraitement")
            shutil.copy(SD + "/sleep/c.bmp", f"{OUT}/grad_{shape}_{grad}.bmp")
    check(json.load(open(PDIR + "/config.json")).get("gradient") == 200, "config.json : gradient enregistré")
    check(all(md5(PDIR + "/originals/" + ORIG[w]) == init[w] for w in WALL), "originaux intacts après changements")
    # Refaire la même config depuis zéro doit donner le même fichier -> pas de cumul
    a = md5(SD + "/sleep/c.bmp")
    pg.select_option("#plugin-sleep-vignette [data-k=shape]", "oval"); save(); wait_done()
    pg.select_option("#plugin-sleep-vignette [data-k=shape]", "rect"); save(); wait_done()
    check(md5(SD + "/sleep/c.bmp") == a, "aller-retour de réglage : résultat identique (pas de cumul)")

    # 4c. Textes : nom du fichier et texte libre
    from PIL import Image, ImageChops
    C = "#plugin-sleep-vignette "
    def diff_box(ref, path=SD + "/sleep/c.bmp"):
        return ImageChops.difference(Image.open(ref).convert("L"), Image.open(path).convert("L")).getbbox()
    def corner(box):
        cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        return ("top" if cy < 396 else "bottom", "left" if cx < 264 else "right")
    pg.fill(C + "[data-k=gradient]", "100"); save(); wait_done()
    ref = OUT + "/no_text.bmp"; shutil.copy(SD + "/sleep/c.bmp", ref)
    pg.check(C + "[data-k=name]")
    for v in ("top", "bottom"):
        for h in ("left", "right"):
            pg.select_option(C + "[data-k=nameV]", v); pg.select_option(C + "[data-k=nameH]", h)
            save(); wait_done()
            box = diff_box(ref)
            check(box and corner(box) == (v, h), f"nom du fichier en {v}/{h} : {box}")
    pg.uncheck(C + "[data-k=name]"); pg.fill(C + "[data-k=text]", "Été à Séville <b>")
    for v in ("top", "bottom"):
        for h in ("left", "right"):
            pg.select_option(C + "[data-k=textV]", v); pg.select_option(C + "[data-k=textH]", h)
            save(); wait_done()
            box = diff_box(ref)
            check(box and corner(box) == (v, h), f"texte libre en {v}/{h} : {box}")
    check(json.load(open(PDIR + "/config.json"))["text"] == "Été à Séville <b>", "config.json : texte enregistré tel quel")
    # Couleurs : claires sur bord sombre, sombres sur bord clair
    for tint, inks, vals in [("black", ["Blanc", "Gris clair"], (255, 170)), ("dark", ["Blanc", "Gris clair"], (255, 170)),
                             ("mid", ["Blanc", "Noir"], (255, 0)), ("light", ["Noir", "Gris foncé"], (0, 85)),
                             ("white", ["Noir", "Gris foncé"], (0, 85))]:
        pg.select_option(C + "[data-k=tint]", tint)
        check(pg.locator(C + "[data-k=ink] option").all_inner_texts() == inks, f"couleurs proposées sur {tint} : {inks}")
        for ink, val in zip(("strong", "soft"), vals):
            pg.select_option(C + "[data-k=ink]", ink); save(); wait_done()
            shutil.copy(SD + "/sleep/c.bmp", f"{OUT}/text_{tint}_{ink}.bmp")
            im = Image.open(SD + "/sleep/c.bmp").convert("L").crop((264, 740, 528, 780))
            n = sum(1 for q in im.tobytes() if q == val)
            check(n > 300, f"texte {ink} sur {tint} : niveau {val} présent ({n} px)")
    # Limite de longueur, textes longs et superposition
    pg.fill(C + "[data-k=text]", ""); pg.click(C + "[data-k=text]"); pg.keyboard.type("W" * 60)
    check(len(pg.input_value(C + "[data-k=text]")) == 40, "texte libre limité à 40 caractères")
    check("40/40" in pg.inner_text(C + "[data-text-out]"), "compteur de caractères")
    pg.select_option(C + "[data-k=tint]", "black"); pg.select_option(C + "[data-k=ink]", "strong")
    pg.check(C + "[data-k=name]"); pg.select_option(C + "[data-k=nameV]", "bottom"); pg.select_option(C + "[data-k=nameH]", "left")
    save(); wait_done(); shutil.copy(SD + "/sleep/c.bmp", OUT + "/text_long.bmp")
    box = diff_box(ref); check(box and box[0] > 5 and box[2] < 523, f"texte long : reste dans l'écran {box}")
    pg.fill(C + "[data-k=text]", "Vacances d'été 2026"); save(); wait_done(); shutil.copy(SD + "/sleep/c.bmp", OUT + "/text_both.bmp")

    # 4d. Aperçu de chaque fond détecté, identique au fichier produit
    n0 = len(log()); open_settings(); wait_done(); time.sleep(2)
    check(not [e for e in log()[n0:] if e[0] == "PUT"], "textes : rechargement sans réécriture")
    names = pg.locator(C + "[data-files] option").all_inner_texts()
    check(names == ["/" + w for w in WALL], f"aperçu : fonds listés {names}")
    for i, w in enumerate(WALL):
        pg.wait_for_function("t => document.querySelector('#plugin-sleep-vignette [data-preview-out]').textContent === t", arg=f"{i+1}/5")
        px = bytes(pg.evaluate("""() => { const c = document.querySelector('#plugin-sleep-vignette [data-preview]');
            const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; const o = [];
            for (let i = 0; i < d.length; i += 4) o.push(d[i]); return o; }"""))
        check(px == Image.open(SD + "/" + w).convert("L").tobytes(), f"aperçu de {w} identique au fichier produit")
        if i == 0: pg.screenshot(path=OUT + "/shot_text.png", full_page=True)
        pg.click(C + "[data-act=next]")
    check(pg.input_value(C + "[data-files]") == "/sleep.bmp", "aperçu : retour au premier après le dernier")
    pg.uncheck(C + "[data-k=sleepBmp]"); time.sleep(1)
    check("/sleep.bmp" not in pg.locator(C + "[data-files] option").all_inner_texts(), "aperçu : /sleep.bmp exclu de la liste")
    pg.check(C + "[data-k=sleepBmp]")

    # 4e. Fond renommé : original conservé, nom réécrit ; idem sans empreinte (version 2.1)
    for legacy in (False, True):
        if legacy:
            st = json.load(open(PDIR + "/state.json"))
            for e in st["files"].values(): e.pop("print")
            json.dump(st, open(PDIR + "/state.json", "w"))
        before = md5(SD + "/.sleep/a.bmp")
        os.rename(SD + "/.sleep/a.bmp", SD + "/.sleep/Plage.bmp")
        open_settings(); r1 = wait_done(); time.sleep(1); print("  ->", r1)
        check("Erreur" not in r1 and md5(PDIR + "/originals/dot-sleep__Plage.bmp") == init[".sleep/a.bmp"]
              and not os.path.exists(PDIR + "/originals/dot-sleep__a.bmp"), f"renommé (2.1={legacy}) : original suivi")
        check(md5(SD + "/.sleep/Plage.bmp") != before, f"renommé (2.1={legacy}) : nouveau nom écrit")
        os.rename(SD + "/.sleep/Plage.bmp", SD + "/.sleep/a.bmp")
        open_settings(); wait_done(); time.sleep(1)
        check(md5(SD + "/.sleep/a.bmp") == before, f"renommé (2.1={legacy}) : retour à l'identique")
    pg.uncheck(C + "[data-k=name]"); pg.fill(C + "[data-k=text]", ""); save(); wait_done()
    pg.fill(C + "[data-k=gradient]", "200"); save(); wait_done()

    # 4a. Option « Inclure /sleep.bmp »
    pg.uncheck("#plugin-sleep-vignette [data-k=sleepBmp]"); save(); print("  ->", wait_done())
    check(md5(SD + "/sleep.bmp") == init["sleep.bmp"], "sans /sleep.bmp : original remis en place")
    check(not os.path.exists(PDIR + "/originals/root__sleep.bmp"), "sans /sleep.bmp : copie de l'original supprimée")
    check(all(ours(SD + "/" + w) for w in WALL if w != "sleep.bmp"), "sans /sleep.bmp : autres fonds toujours vignettés")
    check("ainsi qu'à /sleep.bmp" not in pg.inner_text("#plugin-sleep-vignette [data-note]"), "note mise à jour sans /sleep.bmp")
    pg.check("#plugin-sleep-vignette [data-k=sleepBmp]"); save(); print("  ->", wait_done())
    check(ours(SD + "/sleep.bmp"), "avec /sleep.bmp : de nouveau vignetté")

    # 4b. Sans compagnon : le Gestionnaire ne traite rien, l'onglet Plugins si
    shutil.copy(INIT + "/.sleep/b.bmp", SD + "/.sleep/g.bmp")
    open_files("/.sleep", auto=False)
    check(not ours(SD + "/.sleep/g.bmp"), "sans compagnon : Gestionnaire ne traite pas")
    open_settings(); print("  ->", wait_done())
    check(ours(SD + "/.sleep/g.bmp"), "sans compagnon : traité à l'ouverture de l'onglet Plugins")

    # Installation du compagnon
    shutil.copytree(AUTO_PAYLOAD, SD + "/plugins/sleep-vignette-auto")
    open_settings()
    check("compagnon « sleep-vignette-auto » installé" in pg.inner_text("#plugin-sleep-vignette"), "note : compagnon installé signalé")

    mf = SD + "/plugins/sleep-vignette-auto/manifest.json"; m = json.load(open(mf)); good = m["version"]
    check(pg.query_selector("[data-outdated]") is None, "compagnon à jour : pas d'avertissement")
    m["version"] = "2.1.0"; json.dump(m, open(mf, "w")); open_settings()
    check("2.1.0" in pg.inner_text("[data-outdated]"), "compagnon ancien : avertissement")
    m["version"] = good; json.dump(m, open(mf, "w"))

    # 5. Nouveau fond envoyé par le Gestionnaire : traité automatiquement
    # renommer en e.bmp : on passe par l'API directement pour rester simple
    pg.evaluate("""async () => { const fd = new FormData();
        const b = await (await fetch('/download?path=' + encodeURIComponent('/plugins/sleep-vignette/originals/sleep__c.bmp'))).blob();
        fd.append('file', b, 'e.bmp'); await fetch('/upload?path=%2F.sleep', {method:'POST', body: fd}); }""")
    open_files("/.sleep")
    print("  ->", wait_done())
    check(ours(SD + "/.sleep/e.bmp"), "nouveau fond traité à l'ouverture du Gestionnaire")
    # Déclenchement par rafraîchissement de la liste (MutationObserver)
    shutil.copy(INIT + "/.sleep/b.bmp", SD + "/.sleep/f.bmp")
    pg.evaluate("(() => { const t = document.getElementById('file-table'); t.innerHTML = t.innerHTML; })()")
    time.sleep(2.5); print("  ->", wait_done())
    check(ours(SD + "/.sleep/f.bmp"), "nouveau fond traité après rafraîchissement de la liste")

    # 6. Remplacement d'un fond par l'utilisateur (même nom, autre image)
    shutil.copy(INIT + "/.sleep/b.bmp", SD + "/sleep/d.bmp")
    open_files("/"); print("  ->", wait_done())
    check(md5(PDIR + "/originals/sleep__d.bmp") == md5(INIT + "/.sleep/b.bmp"), "fond remplacé : nouvel original pris en compte")

    # 7. Suppression d'un fond : original oublié
    os.remove(SD + "/.sleep/f.bmp")
    open_files("/"); print("  ->", wait_done()); time.sleep(1)
    check(not os.path.exists(PDIR + "/originals/dot-sleep__f.bmp"), "fond supprimé : original effacé")

    # 8. État perdu, fichiers déjà vignettés : pas de double vignettage
    os.remove(PDIR + "/state.json")
    before = md5(SD + "/.sleep/a.bmp")
    open_files("/"); print("  ->", wait_done())
    check(md5(SD + "/.sleep/a.bmp") == before, "state.json perdu : pas de double vignettage")

    pg.screenshot(path=OUT + "/shot_files.png", full_page=True)
    # 9. Désactivation : restauration à l'identique
    open_settings()
    pg.uncheck("#plugin-sleep-vignette [data-k=enabled]")
    save()
    print("  ->", wait_done())
    check(all(md5(SD + "/" + w) == init[w] for w in WALL if w != "sleep/d.bmp"), "désactivé : originaux restaurés à l'identique")
    check(md5(SD + "/sleep/d.bmp") == md5(INIT + "/.sleep/b.bmp"), "désactivé : fond remplacé restauré")
    check(not os.listdir(PDIR + "/originals"), "désactivé : dossier originals vidé")
    check(not os.listdir(SD + "/plugins/sleep-vignette-auto/") or not os.path.exists(SD + "/plugins/sleep-vignette-auto/state.json"),
          "compagnon : aucune donnée dans son propre dossier")
    open_files("/"); print("  -> compagnon :", wait_done())

    # 10. Mode Rogner + X3 : la mise en place suit le réglage
    # 11. Interface en anglais
    en = b.new_page(locale="en-US")
    en.goto(BASE + "/plugins"); en.wait_for_selector("#plugin-sleep-vignette [data-act=save]", timeout=15000)
    txt = en.inner_text("#plugin-sleep-vignette")
    check("Save and apply" in txt and "Edge tint" in txt and "Fade length" in txt and "Include /sleep.bmp" in txt,
          "interface en anglais (onglet Plugins)")
    en.screenshot(path=OUT + "/shot_en.png", full_page=True)
    en.goto(BASE + "/files?path=/"); en.wait_for_selector("#plugin-sleep-vignette-auto [data-out]", timeout=15000)
    time.sleep(2)
    check("processed automatically" in en.inner_text("#plugin-sleep-vignette-auto"), "interface en anglais (compagnon)")
    en.close()

    errs_f = [e for e in errs if "Failed to load resource" not in e
              and "willReadFrequently" not in e]   # caused by this test reading the preview canvas
    check(not errs_f, "aucune erreur JS (%s)" % errs_f[:3])
    pg.close(); b.close()
srv.terminate()
print("\nSorties : " + OUT)
print("%d échec(s)" % len(fails))
sys.exit(1 if fails else 0)
