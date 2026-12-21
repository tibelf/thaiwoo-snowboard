"""Bake a winter surface for the existing DEM. No satellite imagery is embedded.

Run with python3 art/landscape.py. Surface detail below the 29 m grid is
procedural. Geometry, route placement and collision data stay independent.
"""
from base64 import b64decode, b64encode
from io import BytesIO
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, zoom, gaussian_filter, maximum_filter

root = Path(__file__).resolve().parents[1]
m = json.loads((root/'mountain.js').read_text().partition('=')[2].strip().rstrip(';'))
dem = np.frombuffer(b64decode(m['dem']),'<i2').reshape(721,721).astype('f')
rng = np.random.default_rng(410)
n = 3072
metres = 2
axis = np.arange(n,dtype='f') - n/2 + .5
d = axis*metres/m['res']
height = map_coordinates(dem,np.meshgrid(d+m['cz'],d+m['cx'],indexing='ij'),order=3)

def noise(scale):
    k = int(n/scale)
    return zoom(rng.standard_normal((k,k),dtype='f'),n/k,order=1,grid_mode=True,mode='reflect')

def ramp(a, low, high):
    t = np.clip((a-low)/(high-low),0,1)
    return t*t*(3-2*t)

# Wind-scoured convex ridges, sheltered snow pockets and bands of bare soil.
relief = height - gaussian_filter(height,23)
drift = noise(49)*.52 + noise(21)*.37 + noise(7)*.24 + noise(3)*.19 + noise(1)*.092
rough = height + .97*noise(14)+.49*noise(6)+.21*noise(3)+.072*noise(1)
dz,dx = np.gradient(rough,metres)
slope = np.hypot(dx,dz)
exposure = (.69+dx-dz*.29)/(1.25*np.sqrt(1+slope*slope))
sun = ramp(exposure,.05,.92)
snow = ramp(.66+drift*.69-.038*relief-.52*slope+.002*(height-1760)-dz*.37,0,1)
groves = ramp(.34+.34*noise(118)+.21*noise(44)+.21*noise(15)+.18*noise(4)
              -.0018*(height-1790)-relief*.032-.21*dz,.19,.66)
# Cast soft shadows from individual clumps of winter larch downsun.
crowns = rng.random((n,n),dtype='f') < (.008+.205*groves)
cover = maximum_filter(crowns,2).astype('f')*.80
shade = np.zeros_like(cover)
for j in range(1,7):
    shade = np.maximum(shade,np.roll(cover,(-round(.29*j),j),axis=(0,1))*(1-j*.087))
shade = gaussian_filter(shade,.55)
stone = ramp(slope,.33,.8)
grain = .068*noise(1)+.041*noise(2)+.04*drift
occlusion = np.clip(.94+relief*.013,.51,1.04)
channels = []
for i in range(3):
    def lerp(a,b,t):
        return a+(b-a)*t
    soil = lerp([151,130,108][i], [99,93,95][i],stone)
    ground = lerp(soil,[234,238,242][i],snow)
    ground = lerp(ground,[93,91,87][i]+snow*19,cover)
    direct = (ground+grain*130)*[1.09,1.01,.93][i]
    indirect = (ground+grain*92)*[.42,.53,.67][i]+[11,17,22][i]
    col = lerp(indirect,direct,sun*(1-shade*.89))*occlusion
    channels.append(np.uint8(np.clip(col,0,255)))
img=Image.fromarray(np.stack(channels,axis=-1))
buf=BytesIO()
img.save(buf,'WEBP',quality=76,method=5)
(root/'art/ridges.js').write_text('// Baked from mountain.js by art/landscape.py\nconst winterRidges = "data:image/webp;base64,'+b64encode(buf.getvalue()).decode()+'";\n')
print('Baked mountain surface',img.size,len(buf.getvalue()))
