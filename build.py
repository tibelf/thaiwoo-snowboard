"""Bundle a local, self-contained edition without a web server."""
from pathlib import Path
import sys
root=Path(__file__).resolve().parent
html=(root/'index.html').read_text()
html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+(root/'style.css').read_text()+'</style>')
for script in ('three.min.js','mountain.js','waltz-map.js','waltz.js','art/ridges.js','world.js','art/winter.js','art/outerwear.js','art/rig.js','rider.js','game.js'):
    body=(root/script).read_text().replace('</script>',r'<\/script>')
    if script=='three.min.js':
        body='/* '+(root/'THREE-LICENSE.txt').read_text()+' */\n'+body
    html=html.replace(f'<script src="{script}"></script>',f'<script>{body}</script>')
Path(sys.argv[1] if len(sys.argv)>1 else root/'Thaiwoo.html').write_text(html)
