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
(output / ".nojekyll").touch()
revision = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip()
(output / "version.json").write_text(json.dumps({"source_commit": revision}) + "\n", encoding="utf-8")
print(f"Built GitHub Pages files in {output}")
