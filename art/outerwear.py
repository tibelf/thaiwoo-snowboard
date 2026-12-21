"""blender -b -t 3 -P art/outerwear.py
Create the game's fitted shell and joint-weighted outerwear in metres.
The game's arm and leg instances share the same bind poses.
"""
import base64
from math import cos, sin, pi, exp, floor
from pathlib import Path

import bpy

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
sections = {
    'Parka': [(.194,.254),(.194,.25),(.19,.248),(.194,.251),(.189,.239),
              (.18,.232),(.166,.227),(.174,.235),(.167,.23),(.166,.229),
              (.169,.233),(.166,.242),(.161,.244),(.15,.237),(.132,.214),
              (.106,.175),(.064,.123)],
    'Shell': [(.059,.061),(.064,.067),(.095,.089),(.085,.082),(.092,.091),
              (.089,.088),(.098,.095),(.092,.092),(.086,.089),(.093,.094),
              (.09,.094),(.097,.099),(.102,.102),(.099,.099),(.1,.098),
              (.087,.086),(.065,.065),(.01,.01)],
    'Cargo': [(.109,.098),(.112,.104),(.116,.11),(.12,.114),(.108,.104),
              (.108,.106),(.106,.099),(.111,.101),(.115,.104),(.114,.106),
              (.119,.108),(.112,.103),(.12,.109),(.122,.111),(.126,.118),
              (.123,.112),(.101,.10)]
}

def bell(x):
    return exp(-x*x)

def band(x, start, end, width=.006):
    return min(1,max(0,min(x-start,end-x)/width))

def rig(name):
    arm = bpy.data.armatures.new(name + 'Rig')
    obj = bpy.data.objects.new(arm.name, arm)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    for j in range(9):
        bone = arm.edit_bones.new(name + str(j))
        bone.head = (0,0,j/8)
        bone.tail = (0,0,j/8+.125)
        if j:
            bone.parent = arm.edit_bones[j-1]
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj

def sew(name, profile):
    trunk = name == 'Parka'
    leg = name == 'Cargo'
    rows, cols = (86,96) if trunk else (78,48)
    verts, faces, coords, shade = [], [], [], []
    for j in range(rows+1):
        t = j/rows
        k = min(len(profile)-2,floor(t*(len(profile)-1)))
        q = t*(len(profile)-1)-k
        rx,rz = [a+(b-a)*q for a,b in zip(profile[k], profile[k+1])]
        for i in range(cols):
            u = i/cols
            a = 2*pi*u
            x,z = cos(a),sin(a)
            # Bias folds towards the areas that compress at the joints.
            pressure = (.22+.8*bell((t-.25)*5)+.4*bell((t-.76)*7) if trunk else
                        .39+.9*bell((t-.17)*8)+.82*bell((t-.49)*7))
            phase = 6*t+2.4*x
            drape = .004*sin(6*a+phase) + .003*sin(9*a-3*t)+.002*cos(13*a+2*t)
            crease = 0
            for l in range(9):
                line = .085 + l*.104+.053*sin(2*a+l*5.74)+.025*cos(3*a+2*l)
                v = (t-line)/(.016+.004*sin(3*a+l))
                crease += (.007*bell(v-1.2) - .010*bell(v))*(.57+.43*sin(a*3.0-l*3.4))
            fold = (crease*pressure+drape)*band(t,0,1,.056)
            # Topstitched panels and raised flaps for the thigh pockets.
            seam = bell(x*28)
            ridge = -.0025*seam
            side = abs(u-.5)
            if leg:
                pocket = band(side,.177,.323,.016)*band(t,.58,.824,.012)
                ridge += pocket*(.009+.004*bell((t-.781)*65))
            if trunk:
                ridge += .005*bell((side-.011)*130)-.004*bell(side*140)
                ridge -= .004*bell((side-(.062+.04*band(t,.16,.90,.26)))*120)*band(t,.16,.42)
                fold *= 1-.61*bell(side*30)
                y = -.127 + t*.668 + .13*max(0,-x)**.46*(1-t)**5
                cx = -.013*(1-t)
            else:
                y = t
                cx = 0
            y += .008*sin(3*a+t*6)*sin(t*pi)
            verts.append((cx+x*(rx+ridge+fold),-z*(rz+ridge+fold),y))
            ao = min(1,max(.43,.91+fold*16-.15*seam))
            if not trunk:
                ao *= 1-.35*t**6-.2*(1-t)**12
            shade.append((ao,ao,ao,1))
            if j:
                n = j*cols+i
                m = j*cols+(i+1)%cols
                faces.append((n-cols,n,m,m-cols))
                coords.extend([(u,t-1/rows),(u,t),((i+1)/cols,t),((i+1)/cols,t-1/rows)])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    uv = mesh.uv_layers.new(name='UVMap')
    for loop,point in zip(uv.data,coords):
        loop.uv = point
    color = mesh.color_attributes.new(name='ClothAO',type='BYTE_COLOR',domain='POINT')
    for c,v in zip(color.data,shade):
        c.color = v
    for poly in mesh.polygons:
        poly.use_smooth = True
    if not trunk:
        arm = rig(name)
        groups = [obj.vertex_groups.new(name=b.name) for b in arm.data.bones]
        for j in range(rows+1):
            n = j*8/rows
            left = min(7,int(n))
            indices = list(range(j*cols,(j+1)*cols))
            groups[left].add(indices,1-(n-left),'REPLACE')
            groups[left+1].add(indices,n-left,'REPLACE')
        obj.parent = arm
        obj.modifiers.new('Flex','ARMATURE').object = arm

for name, profile in sections.items():
    sew(name,profile)
out = root/'art/outerwear.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True,
                          export_materials='NONE', export_vertex_color='ACTIVE')
# Single embedded copy also works when opening the offline edition over file://.
encoded = base64.b64encode(out.read_bytes()).decode()
(root/'art/outerwear.js').write_text('// Blender GLB generated by art/outerwear.py\nconst outerwearGLB = "' + encoded + '";\n')
