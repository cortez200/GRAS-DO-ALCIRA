"""Servidor local de GRAS Doña Alcira: sitio estático + API de configuración."""
import json
import os
import threading
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(BASE, "data")
CONFIG_PATH = os.path.join(DATA, "config.json")
COTIZACIONES_PATH = os.path.join(DATA, "cotizaciones.json")
PEDIDOS_PATH = os.path.join(DATA, "pedidos.json")

_lock = threading.Lock()


def _read_json(path, default):
    if not os.path.exists(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE, **kwargs)

    def log_message(self, fmt, *args):
        pass

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b"{}"
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return None

    def _proteger_data(self):
        """Bloquea el acceso directo a los archivos internos (data/...)."""
        path = self.path.split("?", 1)[0]
        if path.startswith("/data/") or path.endswith(".json") and path != "/api/config":
            if not path.startswith("/api/"):
                self.send_error(403, "Forbidden")
                return True
        return False

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if self._proteger_data():
            return
        # Imágenes de vista previa: rutas viejas → URL actual (evita cachés rotas)
        if path in ("/images/social-preview.png", "/images/social-preview.jpg"):
            self.send_response(301)
            self.send_header("Location", "/images/gras-og-preview.jpg")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path == "/images/gras-og-preview.jpg":
            # Sirve la imagen con headers estables para crawlers
            file_path = os.path.join(BASE, "images", "gras-og-preview.jpg")
            if not os.path.isfile(file_path):
                self.send_error(404, "Not found")
                return
            with open(file_path, "rb") as f:
                data = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(data)
            return
        if path == "/api/config":
            cfg = _read_json(CONFIG_PATH, {})
            cfg.pop("admin", None)  # la clave NUNCA sale por la API pública
            return self._json(200, cfg)
        if path == "/api/cotizaciones":
            return self._json(200, _read_json(COTIZACIONES_PATH, []))
        if path == "/api/pedidos":
            return self._json(200, _read_json(PEDIDOS_PATH, []))
        if path in ("/", "/index.html"):
            return self._serve_index()
        return super().do_GET()

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if self._proteger_data():
            return
        data = self._body()
        if data is None:
            return self._json(400, {"ok": False, "error": "JSON inválido"})

        if path == "/api/login":
            cfg = _read_json(CONFIG_PATH, {})
            clave = (cfg.get("admin") or {}).get("clave", "")
            if data.get("clave") == clave and clave:
                return self._json(200, {"ok": True})
            return self._json(401, {"ok": False, "error": "Clave incorrecta"})

        if path == "/api/config":
            with _lock:
                actual = _read_json(CONFIG_PATH, {})
                actual.update(data)
                _write_json(CONFIG_PATH, actual)
            return self._json(200, {"ok": True})

        if path in ("/api/cotizaciones", "/api/pedidos"):
            data.setdefault("fecha", datetime.now().isoformat(timespec="seconds"))
            data.setdefault("id", int(datetime.now().timestamp() * 1000))
            destino = COTIZACIONES_PATH if path.endswith("cotizaciones") else PEDIDOS_PATH
            with _lock:
                lista = _read_json(destino, [])
                lista.insert(0, data)
                _write_json(destino, lista)
            return self._json(200, {"ok": True})

        if path == "/api/limpiar":
            destino = COTIZACIONES_PATH if data.get("tipo") == "cotizaciones" else PEDIDOS_PATH
            with _lock:
                _write_json(destino, [])
            return self._json(200, {"ok": True})

        return self._json(404, {"ok": False, "error": "Ruta no encontrada"})

    def _serve_index(self):
        """Sirve index.html reemplazando {{SITE_URL}} con la URL pública real."""
        with open(os.path.join(BASE, "index.html"), "rb") as f:
            html = f.read().decode("utf-8")
        proto = self.headers.get("X-Forwarded-Proto") or "http"
        host = self.headers.get("Host") or "localhost:8000"
        html = html.replace("{{SITE_URL}}", f"{proto}://{host}")
        body = html.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


def main():
    port = int(os.environ.get("PORT", 8000))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"GRAS Doña Alcira corriendo en http://localhost:{port}")
    print(f"Panel administrativo: http://localhost:{port}/panel-gras-alcira.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.shutdown()


if __name__ == "__main__":
    main()
