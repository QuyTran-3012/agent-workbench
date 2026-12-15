"""Render ../src/*.md into ../index.html. Needs pandoc. Usage: python render/build.py"""
import subprocess
from pathlib import Path

here = Path(__file__).resolve().parent
sources = sorted((here.parent / "src").glob("*.md"))
assert sources, "no markdown in src/"
subprocess.run(
    ["pandoc", *map(str, sources), "-f", "gfm", "-t", "html5", "--standalone", "--embed-resources",
     "--toc", "--toc-depth=2", "--lua-filter", str(here / "filter.lua"), "--css", str(here / "style.css"),
     "--include-after-body", str(here / "after.html"),
     "--metadata", "pagetitle=Lộ trình học Technical Skills", "--metadata", "lang=vi",
     "-o", str(here.parent / "index.html")],
    check=True,
)
print(f"index.html <- {len(sources)} files")
