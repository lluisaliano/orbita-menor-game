"""Generate original seamless equirectangular albedo and elevation maps, no downloads."""
from pathlib import Path
import argparse
import numpy as np
from PIL import Image

W, H = 1024, 512
lon = (np.arange(W, dtype="f") + .5)[None, :] * (2*np.pi/W)
lat = (np.arange(H, dtype="f") + .5)[:, None] * (np.pi/H)
P = (-np.sin(lat)*np.cos(lon), np.broadcast_to(np.cos(lat),(H,W)), np.sin(lat)*np.sin(lon))

def rgb(s):
    return np.array([int(s[i:i+2],16) for i in (0,2,4)], dtype="f")
def saturate(x): return np.clip(x,0,1)
def mix(a,b,x): return a+(b-a)*x
def smooth(a,b,x):
    t=saturate((x-a)/(b-a))
    return t*t*(3-2*t)
def lerp(a,b,t): return mix(a,b,np.asarray(t)[..., None])
def cmap(t, *stops):
    u=saturate(t)*(len(stops)-1)
    out=np.full((H,W,3),0,dtype="f")+rgb(stops[0])
    for i,stop in enumerate(stops[1:],1):
        out=lerp(out,rgb(stop),saturate(u-i+1))
    return out
def h3(x,y,z,seed):
    k=(x.astype("uint32")*np.uint32(1597334677) ^ y.astype("uint32")*np.uint32(3812015801)
       ^ z.astype("uint32")*np.uint32(958282153) ^ np.uint32((seed*2654435761)&0xffffffff))
    k=(k^(k>>16))*np.uint32(0x7feb352d)
    k=(k^(k>>15))*np.uint32(0x846ca68b)
    return ((k^(k>>16))>>8).astype("float32")*(1.0/16777215)
def sample(p, f, seed):
    x,y,z=(p[0]*f+9.34,p[1]*f+15.79,p[2]*f-3.47)
    i,j,k=(np.floor(a).astype("int32") for a in (x,y,z))
    u,v,w=(a-n for a,n in ((x,i),(y,j),(z,k)))
    u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w)
    return mix(mix(mix(h3(i,j,k,seed),h3(i+1,j,k,seed),u),
                   mix(h3(i,j+1,k,seed),h3(i+1,j+1,k,seed),u),v),
               mix(mix(h3(i,j,k+1,seed),h3(i+1,j,k+1,seed),u),
                   mix(h3(i,j+1,k+1,seed),h3(i+1,j+1,k+1,seed),u),v),w).astype("f")
def fbm(p,f,seed,n=4):
    ch=[sample(p,f*2.08**i,seed+i*3) for i in range(n)]
    a=np.array([.56**i for i in range(n)],dtype="f")
    return sum(x*y for x,y in zip(ch,a))/sum(a)
def warp(p, f, s, strength):
    a=tuple(a+strength*(sample(p,f,s+i*7)-.5) for i,a in enumerate(p))
    scale=np.sqrt(sum(t*t for t in a))
    return tuple(t/scale for t in a)
def ridge(p,f,s):
    t=abs(sample(p,f,s)*2-1)
    return (1-t)**2
def vein(p,f,s,rough=.026):
    return np.exp(-abs(sample(p,f,s)-.50)/rough)
def craters(seed,n,p,scale=1):
    """Spherical impact bowls with fresh rims, slumped floors, and rough ejecta."""
    r=np.random.default_rng(seed)
    floor=np.zeros((H,W),dtype="f")
    rim=floor.copy()
    rays=floor.copy()
    centers=r.normal(size=(n,3))
    centers/=np.linalg.norm(centers,axis=-1)[:,None]
    sizes=(.017+.12*r.random(n)**2.8)*scale
    for d,rad in zip(centers,sizes):
        chord=np.sqrt(np.clip(2*(1-(p[0]*d[0]+p[1]*d[1]+p[2]*d[2])),0,4))/rad
        mask=chord<2.1
        z=chord[mask]
        f=clip_crater(z)
        rr=np.exp(-((z-.96)/.105)**2)
        ej=np.exp(-((z-1.11)/.66)**2)*smooth(.9,1.18,z)
        weight=(rad/.115)**.47
        floor[mask]-=(f*.65*weight).astype("f")
        rim[mask]+=(rr*.69*weight).astype("f")
        rays[mask]+=(ej*.40*weight).astype("f")
    return np.clip(floor,-1.35,0),saturate(rim),saturate(rays)
def clip_crater(z):
    # A rounded, relatively flat basin with steep walls near the rim.
    return (1-smooth(.40,1.02,z))*(.90+.1*(1-abs(z-.34)))
def geologic_slope(p,z):
    # Light is broad and subdued; runtime light still supplies the terminator.
    dx=(np.roll(z,-1,axis=1)-np.roll(z,1,axis=1))/(.12+np.sin(lat))
    dy=np.gradient(z,axis=0)
    return np.tanh((dx*.60-dy*.48)*11.5)
def roughness_rgb(img,t,fine,rock):
    shade=geologic_slope(P,t)
    return img + (shade*(4+7*rock)+(fine-.5)*12)[...,None]
def base(seed):
    p=warp(P,4,seed,.27)
    q=warp(p,11,seed+7,.15)
    f=fbm(q,7.4,seed+11)
    grain=fbm(q,59,seed+29,3)
    fine=sample(P,178,seed+32)
    return p,q,f,grain,fine
def surface(name,seed):
    p,q,f,grain,fine=base(seed)
    x,y,z=q
    if name=="brasa":
        c,b,e=craters(seed+8,78,p,1.0)
        patches=smooth(.42,.69,fbm(p,3.8,seed+62))
        flows=vein(q,8.5,seed+42,.026)*smooth(.30,.64,fbm(p,5.9,seed+66))
        side=vein(warp(q,20,seed+53,.04),26,seed+18,.014)*flows
        heat=saturate((flows-.27)*.62+side*.65)*patches
        r=ridge(q,25,seed+55)
        t=.41+.28*f+.17*r+.15*grain+c*.25+b*.14-heat*.14
        rock=cmap((t-.35)*1.78,"30202b","6d3936","c29168")
        albedo=lerp(rock,cmap(heat,"923c30","db6a34","f5b765"),heat*.72)
        albedo=roughness_rgb(albedo,t,fine,.9)
    elif name=="caliza":
        metam=fbm(q,4.7,seed+18)
        slope=.49*x + .84*y-.17*z
        bands=np.sin((slope+.23*metam+.045*grain)*147)
        strata=.66+.34*bands
        fracture=vein(warp(q,16,seed+74,.045),18,seed+26,.02)
        block=ridge(q,29,seed+36)
        cov=smooth(.38,.66,metam)
        t=.38+.25*f+.22*strata+.13*block+.08*grain-fracture*.18
        rock=cmap(t*.99,"233943","548b88","b7c8aa")
        albedo=lerp(rock,rgb("cfdbc0"),cov*.27*smooth(.4,.9,strata))
        albedo=roughness_rgb(albedo,t,fine,.8)-fracture[...,None]*np.array([9,16,14])
    elif name=="musgo":
        mountains=ridge(warp(q,9,seed+10,.045),11,seed+40)
        slopes=fbm(p,6.1,seed+25,5)
        forest=smooth(.42,.67,f)*smooth(.34,.66,slopes)
        watershed=vein(warp(q,19,seed+44,.06),6.5,seed+48,.022)
        river=watershed*smooth(.29,.64,1-mountains)
        desic=sample(p,3.7,seed+55)
        t=.16+.55*f+.21*mountains+.16*grain-river*.09
        rock=cmap(t,"233533","647451","bfb985")
        albedo=lerp(rock,rgb("364b39"),forest*.80)
        albedo=lerp(albedo,rgb("4c7f7d"),smooth(.37,.84,river)*smooth(.24,.56,desic))
        albedo=roughness_rgb(albedo,t,fine,.7)
    elif name=="escarcha":
        w=warp(q,17,seed+72,.082)
        bedrock=fbm(p,3,seed+42)
        drift=smooth(.37,.68,bedrock)
        # Long streaks bend with the moraine and end in irregular fracture bands.
        moraine=ridge((w[0]*1.8,w[1]*.45,w[2]*.74),19.7,seed+18)
        gully=vein((w[0]*1.43,w[1]*.42,w[2]*.84),14.7,seed+21,.029)
        thin=vein(w,36,seed+25,.012)*gully
        fractures=gully*(.34+drift*.49)+thin*.19
        t=.43+.19*f+.18*moraine+.15*grain-fractures*.23
        rock=cmap((t-.43)*2.8,"3d7698","8fbccb","dbe8e1")
        albedo=lerp(rock,rgb("e9ebe0"),drift*.33)
        albedo=roughness_rgb(albedo,t,fine,.67)-fractures[...,None]*np.array([20,13,6])
    elif name=="anillo":
        basin=fbm(p,3.6,seed+52,4)
        winds=warp(q,7,seed+24,.18)
        corrug=(winds[1]*.74+winds[0]*.37-winds[2]*.13)+.085*basin
        ripple=np.sin(corrug*223 + 2.4*sample(q,13,seed+23))
        dunes=np.sin(corrug*51+4.4*basin)*.50+.50
        crest=smooth(.66,.97,dunes)+.12*ripple
        d,b,e=craters(seed+12,44,p,.68)
        t=.24+.37*f+.18*dunes+.12*grain+.07*crest+.19*d+.10*b
        rock=cmap(t,"614436","b78158","e3bc76")
        albedo=lerp(rock,rgb("dfb477"),crest*.20)
        albedo=roughness_rgb(albedo,t,fine,.87)+e[...,None]*2
    elif name=="marea":
        p0=warp(p,4,seed+58,.19)
        coast=fbm(p0,3.3,seed+74,6)+.046*grain
        shore=.525
        deep=1-smooth(.34,shore,coast)
        shoal=np.exp(-abs(coast-shore+.017)*34)
        oceanic=cmap(1-deep,"092c43","155b71","329795")
        currents=vein((q[0],q[1]*1.9,q[2]),9,seed+42,.084)
        oceanic=lerp(oceanic,rgb("7bb4a1"),shoal*.34*(.68+currents*.28))
        island=smooth(shore-.004,shore+.008,coast)
        coastal=smooth(shore+.026,shore+.064,coast)
        t=np.where(coast<shore,.253+.05*grain+.019*currents,.37+f*.23+.2*grain)
        silt=cmap(f*.86+.09*grain,"516a55","859e74","c2c69a")
        land=lerp(rgb("c5be89"),silt,coastal)
        albedo=lerp(oceanic,land,island)
        albedo=roughness_rgb(albedo,t,fine,island*.75)
    else:
        d,b,e=craters(seed+60,108,p,1.20)
        cracks=vein(warp(q,14,seed+83,.061),12.8,seed+5,.023)
        active=smooth(.45,.69,fbm(p,3.7,seed+20))
        mineral=ridge(q,25,seed+77)*smooth(.35,.69,sample(p,5.4,seed+48))
        t=.40+.23*f+.105*grain+.19*b+.31*d+.10*mineral-cracks*.06
        rock=cmap(t,"151625","373b51","827b94")
        albedo=lerp(rock,rgb("a282a9"),mineral*.31+b*.09+e*.09)
        albedo=lerp(albedo,rgb("bf87b7"),cracks**1.5*active*.34)
        albedo=roughness_rgb(albedo,t,fine,.94)
    return np.uint8(np.clip(albedo,0,255)),np.uint8(saturate(t*.83+.082+(.5-fine)*.012)*255)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--output",type=Path,default=Path(__file__).with_name("orbit-v7-art"))
    out=parser.parse_args().output
    out.mkdir(parents=True,exist_ok=True)
    for i,name in enumerate(("brasa","caliza","musgo","escarcha","anillo","marea","umbral")):
        img,bump=surface(name,241+79*i)
        Image.fromarray(img).save(out/f"{name}.jpg",quality=88,optimize=True)
        Image.fromarray(bump).save(out/f"{name}-grano.jpg",quality=77,optimize=True)
        print(name, flush=True)
if __name__=="__main__":
    main()
