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
def ios_icon_mask(size, radius_ratio=0.2237, ss=4):
    """Rasterise Apple's continuous-corner ("squircle") app-icon shape."""
    N=size*ss; r=N*radius_ratio; L,T,Rt,B=0,0,N,N
    def bez(p0,p1,p2,p3,n=48):
        ts=np.linspace(0,1,n)[:,None]
        return ((1-ts)**3*p0+3*(1-ts)**2*ts*p1+3*(1-ts)*ts**2*p2+ts**3*p3)
    P=lambda x,y: np.array([x,y],np.float64)
    # one corner (top-right) in local coordinates, then rotated for the other three
    corner=[(P(-1.528665,0),P(-1.088493,0),P(-0.868406,0),P(-0.631493,0.074911)),
            (P(-0.631493,0.074911),P(-0.372824,0.169060),P(-0.169060,0.372824),P(-0.074911,0.631493)),
            (P(-0.074911,0.631493),P(0,0.868406),P(0,1.088493),P(0,1.528665))]
    tr=np.concatenate([bez(*[np.array([Rt,T])+s*r for s in seg]) for seg in corner])
    br=tr[::-1]*[1,-1]+[0,N]          # mirror vertically
    bl=tr*[-1,-1]+[N,N]               # mirror both
    tl=tr[::-1]*[-1,1]+[N,0]          # mirror horizontally
    pts=[tuple(v) for v in np.concatenate([tr,br,bl,tl])]
    m=Image.new('L',(N,N),0); ImageDraw.Draw(m).polygon(pts,fill=255)
    return m
outer=np.asarray(ios_icon_mask(S,ss=1))>0
dist=nd.distance_transform_edt(np.pad(outer,1))[1:-1,1:-1]   # px from the icon edge, following the true iOS corner
def band(d):  # anti-aliased "inside by more than d px"
    return np.clip(dist-d+0.5,0,1).astype(np.float32)[...,None]
# brushed-metal gold: diagonal light with a soft highlight at upper-left and lower-right sheen
y,x=np.mgrid[0:S,0:S].astype(np.float32)/S
t=(x+y)/2
light=np.array([255,240,200],np.float32); mid=np.array([226,190,120],np.float32); dark=np.array([170,124,60],np.float32)
g=np.where(t[...,None]<0.5, light+(mid-light)*(t[...,None]/0.5), mid+(dark-mid)*((t[...,None]-0.5)/0.5))
sheen=np.exp(-((t-0.82)/0.05)**2)[...,None]*0.35
g=g*(1-sheen)+np.array([250,226,170],np.float32)*sheen
inner=band(w); hair=band(w+S*0.0015)
out=g*(1-inner)+img*inner
out=out*(1-(inner-hair)*0.55)  # thin dark hairline inside the rim for a crisp edge
full=Image.fromarray(np.clip(out,0,255).astype(np.uint8))
for n,s in [('apple-touch-icon.png',180),('icon-192.png',192),('icon-512.png',512)]:
    im=full.resize((s,s),Image.LANCZOS)
    if s<=192: im=im.filter(ImageFilter.UnsharpMask(radius=0.6,percent=60,threshold=2))
    im.save(f'{root}/{n}',optimize=True)

# --- in-page assets: the same icon with a transparent outside, clipped the way
# iOS clips the home-screen icon (~1.1%), so pages match the home screen exactly
clip=np.clip(dist-S*0.011,0,1)
rgba=np.dstack([np.clip(out,0,255),clip*255]).astype(np.uint8)
page=Image.fromarray(rgba,'RGBA')
page.resize((512,512),Image.LANCZOS).save(f'{root}/assets/cinelva-icon.png',optimize=True)
# header/brand images render at <=36px, so pages also get a 128px copy via srcset (~1/8 the bytes)
Image.open(f'{root}/assets/cinelva-icon.png').resize((128,128),Image.LANCZOS).save(f'{root}/assets/cinelva-icon-128.png',optimize=True)
# social preview: icon centred on the site background (no transparency for OG crawlers)
og=Image.new('RGB',(1200,1200),(10,12,15))
ic=page.resize((960,960),Image.LANCZOS); og.paste(ic,(120,120),ic)
og.save(f'{root}/assets/cinelva-og.png',optimize=True)
