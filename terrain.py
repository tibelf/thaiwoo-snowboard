import numpy as np,json,math,base64
from PIL import Image
from scipy.ndimage import map_coordinates,gaussian_filter1d

from pathlib import Path
from urllib.request import urlretrieve
from os import chdir
out=Path(__file__).resolve().parent
cache=out/'.terrain'
cache.mkdir(exist_ok=True)
chdir(cache)
for f in ('pistes','lifts'):
 if not Path(f+'.json').exists():
  urlretrieve('https://www.ridgetide.cn/maps/data/'+f+'_tw.geojson',f+'.json')
for x in range(3360,3363):
 for y in range(1536,1539):
  dest=Path(f'{x}-{y}.png')
  if not dest.exists():
   urlretrieve(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{x}/{y}.png',dest)
dem=np.vstack([np.hstack([np.array(Image.open(f'{x}-{y}.png')).astype(float) for x in range(3360,3363)]) for y in range(1536,1539)])
dem=dem[:,:,0]*256+dem[:,:,1]-32768+dem[:,:,2]/256
scale=2*math.pi*6378137*math.cos(math.radians(40.883))/1048576
cx=(3361.4506666666666-3360)*256-.5
cz=(1537.4592903033974-1536)*256-.5
def elev(x,z):return map_coordinates(dem,[cz+z/scale,cx+x/scale],order=1)
def read(file):
 for f in json.load(open(file+'.json'))['features']:
  p=f['properties']
  x,z=((np.array(f['geometry']['coordinates'])-[115.44,40.883])*[84290,-111070]).T
  yield p,np.array([x,z]).T
out=Path(__file__).resolve().parent
def pack(a):return base64.b64encode(a.astype('<i2').tobytes()).decode()

bg=dem[12:733,11:732]
data=dict(res=scale,cx=cx-11,cz=cz-12,dem=pack(np.round(bg)),runs=[],lifts=[])
for ix,(p,pts) in enumerate(read('pistes')):
 id=p['name'].split()[0]
 name=p['name_cn'] or {'7':'曳步','4E':'自由','8A':'水兵舞'}[id]
 d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
 t=np.linspace(0,d[-1],round(d[-1])+1)
 path=np.array([np.interp(t,d,a) for a in pts.T])
 path=gaussian_filter1d(path,25,axis=1,mode='nearest')
 path[:,:60]+=((pts[0]-path[:,0])[:,None]*(1-t[:60]/60)**2)
 path[:,-60:]+=((pts[-1]-path[:,-1])[:,None]*(1-t[:60][::-1]/60)**2)
 h=gaussian_filter1d(elev(*path),15,mode='nearest')
 h+=np.interp(t,[0,t[-1]],[elev(*pts.T)[0]-h[0],elev(*pts.T)[-1]-h[-1]])
 h=np.minimum.accumulate(h)
 path=np.array([path[0],h-1600,path[1]])
 s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(path,axis=1),axis=0))]
 pts2=np.stack([np.interp(np.linspace(0,s[-1],round(s[-1]/4)+1),s,a) for a in path],1)
 data['runs'].append(dict(id=id,name=name,level=0 if id in ('3','8A','9D','9E') else 2 if id in ('4A','4G') else 1,length=round(s[-1]),path=pack(np.round(pts2*20))))
for p,pts in read('lifts'):
 if p['len_m']>500:data['lifts'].append([p['name'].split()[0],pts.round(1).tolist()])
data['runs'].sort(key=lambda r:['4C','3','4J','4A','9A','4B','4G','4F','9C','9D','4D','9E','8A','4E','7','9B'].index(r['id']))
(out/'mountain.js').write_text('const mountain='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';')
