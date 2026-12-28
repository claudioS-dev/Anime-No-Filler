"""Crea tienda/animenofiller-<version>.zip solo con lo que usa la extensión."""
import json, pathlib, zipfile

raiz = pathlib.Path(__file__).resolve().parent.parent
version = json.loads((raiz / "manifest.json").read_text("utf-8"))["version"]
archivos = [raiz / n for n in ("manifest.json", "content.js", "infoAnimes.json")]
for carpeta in ("_locales", "background", "popup"):
    archivos += sorted(p for p in (raiz / carpeta).rglob("*") if p.is_file())
archivos += sorted((raiz / "images/Icons").glob("icon*.png"))

destino = raiz / "tienda" / f"animenofiller-{version}.zip"
with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for archivo in archivos:
        z.write(archivo, archivo.relative_to(raiz).as_posix())
print(destino, destino.stat().st_size, "bytes")
