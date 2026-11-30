"""Build opaque, full-bleed home-screen icons (iOS apple-touch-icon / PWA) from the brand symbol.

Usage: python scripts/build_home_icons.py .
"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, sys
root=sys.argv[1]
src=Image.open(f'{root}/assets/cinelva_original_colors_transparent.png').convert('RGBA')
W,H=src.size
mask=Image.new('L',(W,H),0)
ImageDraw.Draw(mask).rounded_rectangle((143,143,1106,1092),radius=150,fill=255)
canvas=Image.new('RGBA',(W,H),(12,12,11,255))
canvas.paste(src,(0,0),Image.composite(src.split()[3],Image.new('L',(W,H),0),mask))
cx,cy=624,617; half=470; S=2048
base=np.asarray(canvas.crop((cx-half,cy-half,cx+half,cy+half)).resize((S,S),Image.LANCZOS).convert('RGB')).astype(np.float32)
# denoise dark areas only: blend in a blurred copy where the image is near-black,
# keeping the beam's soft falloff while removing grain/blotches in the black
lum=base.mean(2,keepdims=True)
chroma=(base[...,0:1]-base[...,2:3])
dm=((lum<24)&(chroma<6)).astype(np.float32)
def gb(a,r=10):
    from scipy.ndimage import gaussian_filter
    return np.stack([gaussian_filter(a[...,i],r) for i in range(a.shape[2])],2)
num=gb((base*dm).astype(np.float32)); den=gb(np.repeat(dm,1,2))+1e-4
blur=num/den  # normalized convolution: bright strokes never bleed into the black
k=np.clip(np.maximum((lum-20)/10,(chroma-4)/4),0,1); k=k*k*(3-2*k)
img=blur*(1-k)+base*k
# --- redraw the "C" crisply: extract its shape, smooth the contour at high res,
# and re-render it with a steep anti-aliased edge instead of the soft source edge
from scipy import ndimage as nd
srcrgb=np.asarray(canvas.convert('RGB')).astype(np.float32)
sl=srcrgb.mean(2)
inside=np.zeros_like(sl,bool); inside[160:1080,160:1090]=True
tri=Image.new('L',(W,H),0); ImageDraw.Draw(tri).polygon([(528,636),(1120,350),(1120,960)],fill=255)
cand=(sl>140)&inside&(np.asarray(tri)==0)
lab,n=nd.label(cand); sizes=nd.sum(cand,lab,range(1,n+1)); cmask=lab==(int(np.argmax(sizes))+1)
cream=srcrgb[nd.binary_erosion(cmask,iterations=4)].mean(0)
region=nd.binary_dilation(cmask,iterations=6)&(np.asarray(tri)==0)
alpha=np.where(region,np.clip((sl-12)/(cream.mean()-12),0,1),0).astype(np.float32)
box=(cx-half,cy-half,cx+half,cy+half)
def up(a): return np.asarray(Image.fromarray(a).crop(box).resize((S,S),Image.BICUBIC),np.float32)
A=nd.gaussian_filter(up(alpha),2.2)
A=np.clip((A-0.5)/0.035+0.5,0,1)[...,None]   # ~1.5px edge at 2048 → crisp after downsampling
reg=up(region.astype(np.float32))[...,None]
under=blur*reg+img*(1-reg)
img=under*(1-A)+cream*A
R=S*0.2237
# iOS clips roughly the outer 1% of the icon, so the gold band runs from the
# edge to 2.2% inside; about half of it remains visible on the home screen.
w=S*0.022
def rr(inset,r=None):
    m=Image.new('L',(S,S),0); ImageDraw.Draw(m).rounded_rectangle((inset,inset,S-1-inset,S-1-inset),radius=(R-inset) if r is None else r,fill=255); return np.asarray(m,np.float32)[...,None]/255
# brushed-metal gold: diagonal light with a soft highlight at upper-left and lower-right sheen
y,x=np.mgrid[0:S,0:S].astype(np.float32)/S
t=(x+y)/2
light=np.array([255,240,200],np.float32); mid=np.array([226,190,120],np.float32); dark=np.array([170,124,60],np.float32)
g=np.where(t[...,None]<0.5, light+(mid-light)*(t[...,None]/0.5), mid+(dark-mid)*((t[...,None]-0.5)/0.5))
sheen=np.exp(-((t-0.82)/0.05)**2)[...,None]*0.35
g=g*(1-sheen)+np.array([250,226,170],np.float32)*sheen
inner=rr(w); hair=rr(w+S*0.0015)
out=g*(1-inner)+img*inner
out=out*(1-(inner-hair)*0.55)  # thin dark hairline inside the rim for a crisp edge
full=Image.fromarray(np.clip(out,0,255).astype(np.uint8))
for n,s in [('apple-touch-icon.png',180),('icon-192.png',192),('icon-512.png',512)]:
    im=full.resize((s,s),Image.LANCZOS)
    if s<=192: im=im.filter(ImageFilter.UnsharpMask(radius=0.6,percent=60,threshold=2))
    im.save(f'{root}/{n}',optimize=True)
