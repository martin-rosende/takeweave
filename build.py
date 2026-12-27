"""Bundle the offline application, including local fonts, with the standard library."""

from base64 import b64encode
from pathlib import Path

root = Path(__file__).parent
src = root / "src"
css = (src / "style.css").read_text(encoding="utf-8")
for key, name in [("MANROPE", "Manrope"), ("PLEX", "IBMPlexMono-Medium")]:
    css = css.replace(
        key, b64encode((root / "fonts" / (name + ".ttf")).read_bytes()).decode()
    )
js = "\n".join(
    (src / f"{part}.js").read_text(encoding="utf-8")
    for part in ("engine", "audio", "app")
)
html = (
    (src / "page.html")
    .read_text(encoding="utf-8")
    .replace("/*STYLE*/", css)
    .replace("/*APP*/", js)
)
licenses = "\n".join(
    p.read_text(encoding="utf-8") for p in sorted((root / "fonts").glob("OFL*"))
)
(root / "index.html").write_bytes((html + "\n<!--\n" + licenses + "\n-->\n").encode())
