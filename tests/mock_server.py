"""Faux serveur CrossPoint pour tester le plugin dans un vrai navigateur.

Sert la vraie page FilesPage.html et le vrai plugin-host.js du firmware, et
émule les endpoints utilisés, sur un dossier local qui joue la carte SD.
"""
import email.parser, email.policy
import json
import os
import re
import sys
import urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

HTML = sys.argv[1]          # .../src/network/html
SD = sys.argv[2]            # dossier "carte SD"
PORT = int(sys.argv[3])
DEVICE = sys.argv[4] if len(sys.argv) > 4 else "X3"
SETTINGS = {"sleepScreenCoverMode": 0}
PLUGIN_DIR = "/plugins/sleep-vignette"
LOG = []


def sd(p):
    p = urllib.parse.unquote(p) if "%" in p else p
    full = os.path.normpath(os.path.join(SD, p.lstrip("/")))
    assert full.startswith(os.path.normpath(SD))
    return full


def files_page(name="FilesPage.html"):
    with open(os.path.join(HTML, name), encoding="utf-8") as f:
        page = f.read()

    def inc(m):
        with open(os.path.join(HTML, m.group(1)), encoding="utf-8") as f:
            return f.read()
    return re.sub(r'<!--#include file="([^"]+)" -->', inc, page)


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="text/plain"):
        if isinstance(body, str):
            body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def q(self):
        u = urllib.parse.urlparse(self.path)
        return u.path, {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}

    def do_GET(self):
        path, q = self.q()
        if path == "/files":
            return self.send(200, files_page(), "text/html")
        if path == "/plugins":
            return self.send(200, files_page("PluginsPage.html"), "text/html")
        if path in ("/js/plugin-host.js", "/js/jszip.min.js"):
            with open(os.path.join(HTML, path.lstrip("/")), "rb") as f:
                return self.send(200, f.read(), "application/javascript")
        if path.startswith("/assets/"):
            with open(os.path.join(HTML, path.lstrip("/")), "rb") as f:
                return self.send(200, f.read(), "text/css" if path.endswith(".css") else "image/svg+xml")
        if path == "/api/status":
            return self.send(200, json.dumps({"version": "2.1.0", "device": DEVICE, "pluginApi": 1}), "application/json")
        if path == "/api/settings":
            keys = q.get("keys", "").split(",")
            out = [{"key": k, "value": SETTINGS[k], "type": "enum", "options": ["Fit", "Crop"]} for k in keys if k in SETTINGS]
            return self.send(200, json.dumps(out), "application/json")
        if path == "/api/plugins":
            out = []
            for n in sorted(os.listdir(sd("/plugins"))):
                m = json.load(open(sd("/plugins/" + n + "/manifest.json")))
                out.append({"name": m["name"], "title": m["title"], "dir": "/plugins/" + n, "mount": m["mount"],
                            "hasPluginJs": True, "version": m["version"]})
            return self.send(200, json.dumps(out), "application/json")
        if path == "/plugin":
            f = sd("/plugins/" + q["name"] + "/" + q["file"])
            if not os.path.isfile(f):
                return self.send(404, "not found")
            with open(f, "rb") as fh:
                return self.send(200, fh.read(), "application/javascript" if f.endswith(".js") else "application/json")
        if path == "/api/files":
            d = sd(q.get("path", "/"))
            out = []
            if os.path.isdir(d):
                for n in sorted(os.listdir(d)):
                    if n.startswith("."):
                        continue
                    full = os.path.join(d, n)
                    out.append({"name": n, "size": 0 if os.path.isdir(full) else os.path.getsize(full),
                                "isDirectory": os.path.isdir(full), "isEpub": n.endswith(".epub")})
            return self.send(200, json.dumps(out), "application/json")
        if path == "/download":
            p = q["path"]
            if p.rsplit("/", 1)[-1].startswith("."):
                return self.send(403, "Cannot access system files")
            f = sd(p)
            if not os.path.isfile(f):
                return self.send(404, "Item not found")
            LOG.append(("GET", p))
            with open(f, "rb") as fh:
                return self.send(200, fh.read(), "application/octet-stream")
        if path == "/api/plugin-jobs/claim":
            return self.send(200, "{}", "application/json")
        if path == "/__log":
            return self.send(200, json.dumps(LOG), "application/json")
        return self.send(404, "nf")

    def form(self):
        n = int(self.headers.get("Content-Length", 0))
        return {k: v[0] for k, v in urllib.parse.parse_qs(self.rfile.read(n).decode()).items()}

    def multipart(self):
        n = int(self.headers.get("Content-Length", 0))
        raw = b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + self.rfile.read(n)
        msg = email.parser.BytesParser(policy=email.policy.HTTP).parsebytes(raw)
        for part in msg.iter_parts():
            if part.get_param("name", header="content-disposition") == "file":
                return part.get_filename(), part.get_payload(decode=True)
        raise ValueError("no file part")

    def do_POST(self):
        path, q = self.q()
        if path == "/upload":
            name, data = self.multipart()
            d = sd(q.get("path", "/"))
            if not os.path.isdir(d):
                return self.send(400, "Failed to create file on SD card")
            target = os.path.join(d, name)
            if os.path.exists(target) and q.get("overwrite") not in ("1", "true"):
                return self.send(400, "File already exists: " + name)
            with open(target, "wb") as f:
                f.write(data)
            LOG.append(("PUT", os.path.join(q.get("path", "/"), name), len(data)))
            return self.send(200, "File uploaded successfully: " + name)
        if path == "/api/plugin-fs":
            _, data = self.multipart()
            target = sd(q["path"])
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with open(target, "wb") as f:
                f.write(data)
            return self.send(200, json.dumps({"ok": True, "bytes": len(data)}), "application/json")
        if path == "/mkdir":
            f = self.form()
            if f["name"].startswith("."):
                return self.send(403, "Cannot create protected item")
            d = os.path.join(sd(f["path"]), f["name"])
            if os.path.exists(d):
                return self.send(400, "Folder already exists")
            os.makedirs(d)
            return self.send(200, "ok")
        if path == "/delete":
            f = self.form()
            t = sd(f["path"])
            if os.path.isfile(t):
                os.remove(t)
                LOG.append(("DEL", f["path"]))
                return self.send(200, "ok")
            return self.send(404, "Item not found")
        if path == "/api/plugin-jobs/complete":
            return self.send(200, "{}", "application/json")
        return self.send(404, "nf")


ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
