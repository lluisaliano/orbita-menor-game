"""Original procedural equirectangular textures for Órbita Menor (NumPy, Pillow)."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

out = Path(__file__).resolve().parents[1] / "dist" / "art"
out.mkdir(parents=True, exist_ok=True)
palettes = {
    "brasa": ("#211b25", "#6f423b", "#bb7551"),
    "caliza": ("#1c3440", "#598385", "#a9c7ab"),
    "musgo": ("#252e29", "#55684e", "#a8ac73"),
    "escarcha": ("#284257", "#7dacc0", "#e0e9df"),
    "anillo": ("#3a2a27", "#a4744a", "#e1bb79"),
    "marea": ("#072b43", "#267075", "#9aa878"),
    "umbral": ("#171824", "#44445e", "#8d7f9d"),
}

def rgb(color):
    return np.array([int(color[i:i+2],16) for i in [1,3,5]],dtype=np.float32)

def coords(width,height):
    theta=(np.arange(width)[None,:]+.5)*2*np.pi/width
    phi=(np.arange(height)[:,None]+.5)*np.pi/height
    shape=(height,width)
    return (-np.sin(phi)*np.cos(theta),
            np.broadcast_to(np.cos(phi),shape),
            np.sin(phi)*np.sin(theta))

def mix(a,b,x): return (1-x)*a+x*b
def clamp(x): return np.clip(x,0,1)

def noise(x,y,z,seed):
    xi=np.floor(x).astype(np.int32); yi=np.floor(y).astype(np.int32); zi=np.floor(z).astype(np.int32)
    dx=x-xi;dy=y-yi;dz=z-zi
    u=dx*dx*(3-2*dx);v=dy*dy*(3-2*dy);w=dz*dz*(3-2*dz)
    def h(i,j,k):
        b=(xi+i)*374761393+(yi+j)*668265263+(zi+k)*1446648777+np.int32(seed*1009)
        b=np.bitwise_xor(b,b>>13)*np.int32(1274126177)
        return (np.bitwise_xor(b,b>>16)&65535)/65535
    return mix(mix(mix(h(0,0,0),h(1,0,0),u),mix(h(0,1,0),h(1,1,0),u),v),mix(mix(h(0,0,1),h(1,0,1),u),mix(h(0,1,1),h(1,1,1),u),v),w)

def at(scale,key):
    return noise(x*scale+17,y*scale-13,z*scale+7,key)

x,y,z=coords(1024,512)
for i,(name,colors) in enumerate(palettes.items()):
    seed=17+i*23
    warp=at(8,seed)
    broad=noise((x+warp*.13)*5,y*5-31,z*5,seed+1)
    vein=noise((x+warp*.06)*28,(y+warp*.09)*43,z*39,seed+3)
    detail=at(119,seed+8); fine=at(260,seed+12)
    quartz=np.exp(-np.abs(vein-.50)*46)
    grain=.57*broad+.22*warp+.13*vein+.055*detail+.025*fine
    val=clamp((grain-.15)*1.57)
    shade=(detail-.5)*12+(fine-.5)*7
    if name=="anillo":
        dust=.53+.47*np.sin((y+.14*warp+.035*vein)*58)
        val=clamp(.65*val+.35*dust)
    if name=="escarcha":
        val=clamp(val+.23+np.abs(y)*.13)
        shade-=quartz*20
    if name=="umbral":
        shade+=quartz*11
        val*=.85
    if name=="brasa":
        shade+=quartz*11
        val*=.92
    if name=="marea":
        val=clamp((grain-.43)*3.65+.25)
        shade+=np.exp(-np.abs(grain-.47)*140)*13
    dark,mid,light=map(rgb,colors)
    image=mix(mix(dark,mid,clamp(val*2)[...,None]),light,clamp(val*2-1)[...,None])
    terrain=image+shade[...,None]
    rough=clamp(.30+.42*vein+.17*detail+.10*fine-quartz*.02)
    Image.fromarray(np.uint8(np.clip(terrain,0,255))).save(out/f"{name}.jpg",quality=86,optimize=True)
    Image.fromarray(np.uint8(rough*255)).save(out/f"{name}-grano.jpg",quality=79,optimize=True)

# Dust and luminous stars on a dark blue, horizonless equirectangular plate.
x,y,z=coords(1536,768)
mid=y*.91+z*.41
warp=.077*np.sin(x*5.2)+.052*np.cos(z*5.8)
belt=np.exp(-np.square((mid-warp)/.155))
mist=at(7,25)*.46+at(21,83)*.31+at(68,39)*.16+at(145,20)*.07
cloud=belt*np.power(clamp(mist*1.52-.24),1.85)
image=np.zeros((768,1536,3),dtype=np.float32)+rgb("#03060d")
image+=cloud[...,None]*np.array([49,68,99])
warm=np.exp(-np.square((mid-warp*.78)/.10))*np.maximum(0,(at(3,78)-.48)*1.32)
image+=warm[...,None]*np.array([84,52,36])
rng=np.random.default_rng(312)
for _ in range(6700):
    i=rng.integers(0,1536);j=rng.integers(1,767)
    size=2 if rng.random()<.020 else 1
    strength=15+rng.random()**3*191
    tint=rng.choice(np.array([[.91,1,1.08],[1.08,1,.83],[1,1,1]]))
    image[j,i]+=strength*tint
    if size==2:
        image[j-1,i]+=strength*.36*tint;image[j+1,i]+=strength*.36*tint
        image[j,(i-1)%1536]+=strength*.36*tint;image[j,(i+1)%1536]+=strength*.36*tint
sky=Image.fromarray(np.uint8(np.clip(image,0,255)))
sky.save(out/"cielo.jpg",quality=89,optimize=True)
