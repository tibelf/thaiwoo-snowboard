"""Build only the public game files for GitHub Pages."""
import json
from pathlib import Path
import shutil
import subprocess
import sys

root = Path(__file__).resolve().parent
output = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "_site"
output.mkdir(parents=True, exist_ok=True)
subprocess.run([sys.executable, str(root / "build.py"), str(output / "index.html")], check=True)
shutil.copyfile(root / "THREE-LICENSE.txt", output / "THREE-LICENSE.txt")
comparison = output / "compare"
comparison.mkdir(exist_ok=True)
shutil.copyfile(root / "compare/index.html", comparison / "index.html")
shutil.copyfile(root / "compare/after-helmet.jpg", comparison / "after-helmet.jpg")
for spot in ("home", "235", "510", "800", "1200", "1420"):
    for version in ("before", "after"):
        image = f"{version}-{spot}.jpg"
        shutil.copyfile(root / "compare" / image, comparison / image)
(output / ".nojekyll").touch()
revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
(output / "version.json").write_text(json.dumps({"source_commit": revision}) + "\n", encoding="utf-8")
print(f"Built GitHub Pages files in {output}")
