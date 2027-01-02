"""映画の舞台マップの映画館アイコン（系列ごとの一色の建物とスクリーン）をBlenderで描く。pip install bpy pillow
色と形はCinelva独自の案で、各社のロゴや公式色ではない。出力: assets/map/theater/<系列>.webp
使い方: python3 scripts/render_theater_icons.py [系列 ...]"""
from pathlib import Path
from PIL import Image
OUT=Path(__file__).resolve().parent.parent/"assets/map/theater"
import math,sys,bpy
from mathutils import Vector
def rgb(h,a=1):
    f=lambda c:c/12.92 if c<=.04045 else((c+.055)/1.055)**2.4
    return(*[f(int(h[i:i+2],16)/255)for i in(1,3,5)],a)
def M(c,rough=.4,metal=0,glow=0,coat=0):
    m=bpy.data.materials.new('m');m.use_nodes=True;b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=rgb(c);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;b.inputs['Coat Weight'].default_value=coat
    if glow:b.inputs['Emission Color'].default_value=rgb(c);b.inputs['Emission Strength'].default_value=glow
    return m
def fin(o,m,bev,seg=5):
    o.data.materials.clear();o.data.materials.append(m)
    if bev:
        k=o.modifiers.new('b','BEVEL');k.width=bev;k.segments=seg;k.limit_method='ANGLE';n=o.modifiers.new('n','WEIGHTED_NORMAL')
    for p in o.data.polygons:p.use_smooth=True
    return o
def box(x,y,z,w,d,h,m,bev=.03,rot=0):
    "z is the foot"
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z+h/2),rotation=(0,0,rot));o=bpy.context.object;o.scale=(w,d,h);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return fin(o,m,bev)
def cyl(x,y,z,r,h,m,bev=.03,v=96):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,location=(x,y,z+h/2),vertices=v);return fin(bpy.context.object,m,bev)
def prism(pts,y0,y1,m,bev=.03):
    "a shape in x,z pulled along y"
    k=len(pts);me=bpy.data.meshes.new('p');me.from_pydata([(x,y,z)for y in(y0,y1)for x,z in pts],[],[list(range(k)),list(range(2*k-1,k-1,-1))]+[[i,i+k,(i+1)%k+k,(i+1)%k]for i in range(k)])
    o=bpy.data.objects.new('p',me);bpy.context.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT');o.select_set(False);return fin(o,m,bev)
def grad(top,bottom,glow):
    m=bpy.data.materials.new('g');m.use_nodes=True;t=m.node_tree;t.nodes.clear();a,e,r,x,c=(t.nodes.new(n)for n in('ShaderNodeOutputMaterial','ShaderNodeEmission','ShaderNodeValToRGB','ShaderNodeSeparateXYZ','ShaderNodeTexCoord'))
    r.color_ramp.elements[0].color=rgb(bottom);r.color_ramp.elements[1].color=rgb(top);e.inputs[1].default_value=glow
    t.links.new(c.outputs['Generated'],x.inputs[0]);t.links.new(x.outputs['Z'],r.inputs[0]);t.links.new(r.outputs[0],e.inputs[0]);t.links.new(e.outputs[0],a.inputs[0]);return m
# 世界の系列: 日本の7つの形を別の色で使う。同じ国の中で形と色が重ならないようにする。
WORLD={'amc':('aeon','#cc2233'),'regal':('toho','#e66a15'),'cinemark':('united','#2f62cc'),'cineplexca':('sunshine','#efb31a'),'cinepolis':('109','#2a97dd'),'cinemex':('movix','#b3218b'),
 'odeon':('toho','#27337d'),'vue':('united','#e66a15'),'cineworld':('movix','#cc2233'),'pathe':('sunshine','#efb31a'),'ugc':('aeon','#27337d'),'cgr':('109','#b3218b'),'kinepolis':('united','#2a97dd'),'uci':('tjoy','#7440b8'),'thespace':('aeon','#119a72'),
 'cineplexde':('aeon','#efb31a'),'cinestar':('sunshine','#2f62cc'),'cineplexx':('109','#cc2233'),'cinemacity':('movix','#e66a15'),'multikino':('united','#b3218b'),'helios':('sunshine','#2a97dd'),'cinesa':('united','#cc2233'),'yelmo':('toho','#7440b8'),
 'cgv':('toho','#cc2233'),'lotte':('sunshine','#b3218b'),'megabox':('aeon','#7440b8'),'wanda':('109','#2f62cc'),'xxi':('united','#119a72'),'gsc':('tjoy','#efb31a'),'pvr':('movix','#efb31a'),'hoyts':('united','#7440b8'),'event':('sunshine','#cc2233')}
def build(k):
    name=k;k,tint=WORLD.get(k,(k,None))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    C={'toho':'#27337d','aeon':'#b3218b','109':'#cc2233','movix':'#e66a15','united':'#2a97dd','sunshine':'#efb31a','tjoy':'#119a72','plex':'#7f8894','mini':'#f1e6d0','other':'#a98a6c'}
    body=M(tint or C[k],.62);bez=M('#07080b',.3);S=grad('#ffffff','#bfe0ff',1.0);door=M('#ffb45a',.4,glow=1.6)
    def scr(x,y,z,w,h):box(x,y,z-.07,w+.14,.05,h+.14,bez,.02);box(x,y-.03,z,w,.03,h,S,.012)
    def ent(x,y,w,h=.3):box(x,y+.01,.13,w*.8,.03,.2,door,.008)
    if k=='toho':box(0,.2,0,2.7,1.8,1.55,body,.12,);box(.68,.45,0,1.3,1.3,2.75,body,.12);scr(0,-.71,.36,2.2,.9)
    elif k=='aeon':box(0,.2,0,3.1,1.9,1.5,body,.2);scr(0,-.76,.34,2.35,.86)
    elif k=='109':cyl(-.7,.15,0,.82,2.55,body,.12);box(.5,.25,0,1.9,1.7,1.6,body,.12);scr(.66,-.61,.38,1.3,.88)
    elif k=='movix':box(-.15,.3,0,2.3,1.7,1.1,body,.1);box(.15,.15,1.02,2.5,1.9,1.35,body,.12);scr(.15,-.81,1.2,2.05,.98)
    elif k=='united':prism([(-1.4,0),(1.4,0),(1.4,2.5),(-1.4,1.25)],-.65,1.1,body,.12);scr(.12,-.66,.32,2.1,.9)
    elif k=='sunshine':
        bpy.ops.mesh.primitive_cylinder_add(radius=1.3,depth=1.5,location=(0,.2,1.3),rotation=(math.pi/2,0,0),vertices=128);fin(bpy.context.object,body,.14);box(0,.3,0,1.9,1.2,.75,body,.1);scr(0,-.56,.86,1.85,.9)
    elif k=='tjoy':box(.15,.2,0,2.4,1.8,1.95,body,.12);box(-1.2,-.35,0,.34,.7,2.75,body,.1);scr(.2,-.71,.5,1.95,1.05)
    elif k=='plex':box(0,.2,0,3.0,1.8,1.7,body,.12);scr(-.72,-.71,.45,1.15,.85);scr(.72,-.71,.45,1.15,.85)
    elif k=='other':box(0,.2,0,1.9,1.6,1.6,body,.12);scr(0,-.61,.5,1.35,.8)
    else:
        n=40;pts=[(-.95,0),(.95,0)]+[(math.cos(math.pi*i/n)*.95,1.35+math.sin(math.pi*i/n)*.85)for i in range(n+1)];prism(pts,-.6,1.0,body,.1);scr(0,-.61,.62,1.45,.85)
    sc=bpy.context.scene
    def light(at,e,s,c='#ffffff',to=(0,0,1)):
        d=bpy.data.lights.new('l','AREA');d.energy=e;d.size=s;d.color=rgb(c)[:3];o=bpy.data.objects.new('l',d);o.location=at;o.rotation_euler=(Vector(to)-Vector(at)).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(o)
    light((-5,-5,8),720,4,'#fff1dc');light((7,-3,4),210,4,'#dfeaff');light((2,7,7),300,4,'#cfe0ff');light((0,-7,2.2),35,5,'#ffe7c8')
    sc.world=bpy.data.worlds.new('w');sc.world.use_nodes=True;n=next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND');n.inputs[0].default_value=rgb('#b9c8dc');n.inputs[1].default_value=.42
    c=bpy.data.cameras.new('c');c.lens=110;o=bpy.data.objects.new('c',c);tgt=Vector((0,0,1.25));o.location=tgt+Vector((.50,-.86,.50)).normalized()*16.2;o.rotation_euler=(tgt-o.location).to_track_quat('-Z','Y').to_euler();sc.collection.objects.link(o);sc.camera=o
    r=sc.render;r.engine='CYCLES';sc.cycles.samples=80;sc.cycles.use_denoising=True;r.resolution_x=r.resolution_y=560;r.film_transparent=True;r.image_settings.file_format='PNG';r.image_settings.color_mode='RGBA';sc.view_settings.view_transform='Standard'
    try:sc.view_settings.look='None'
    except Exception as e:print(e)
    r.filepath=str(OUT/f'{name}.png');bpy.ops.render.render(write_still=True)
    a=Image.open(r.filepath);a=a.crop(a.getbbox());a.thumbnail((200,200),Image.LANCZOS);a.save(OUT/f'{name}.webp',quality=90,method=6);Path(r.filepath).unlink()
for k in sys.argv[1:] or['toho','aeon','109','movix','united','sunshine','tjoy','plex','mini','other',*WORLD]:build(k)
