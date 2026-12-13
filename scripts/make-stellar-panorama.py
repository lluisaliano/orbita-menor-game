"""Generate an original equirectangular deep sky for Órbita Menor (NumPy, Pillow)."""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image

WIDTH, HEIGHT = 2048, 1024
θ=(np.arange(WIDTH,dtype="f")[None,:]+.5)*(2*np.pi/WIDTH)
φ=(np.arange(HEIGHT,dtype="f")[:,None]+.5)*(np.pi/HEIGHT)
X=np.sin(φ)*np.cos(θ); Y=np.broadcast_to(np.cos(φ),(HEIGHT,WIDTH)); Z=np.sin(φ)*np.sin(θ)

def clip(a): return np.clip(a,0,1)
def mix(a,b,t): return a+(b-a)*t
def rand3(a,b,c,seed):
    i=a.astype(np.uint32)*np.uint32(1597334677)^b.astype(np.uint32)*np.uint32(3812015801)^c.astype(np.uint32)*np.uint32(2798796415)^np.uint32(seed)
    i=(i^(i>>16))*np.uint32(0x7feb352d)
    i=(i^(i>>15))*np.uint32(0x846ca68b)
    return ((i^(i>>16))>>8).astype("float32")/16777215
def noise(n,seed):
    x,y,z=X*n+33.17,Y*n-7.73,Z*n+12.12
    a,b,c=(np.floor(v).astype(np.int32) for v in (x,y,z))
    u,v,w=x-a,y-b,z-c
    u,v,w=(q*q*(3-2*q) for q in (u,v,w))
    return mix(mix(mix(rand3(a,b,c,seed),rand3(a+1,b,c,seed),u),
                   mix(rand3(a,b+1,c,seed),rand3(a+1,b+1,c,seed),u),v),
               mix(mix(rand3(a,b,c+1,seed),rand3(a+1,b,c+1,seed),u),
                   mix(rand3(a,b+1,c+1,seed),rand3(a+1,b+1,c+1,seed),u),v),w).astype("f")
def tex(n,seed):
    return sum(noise(n*2.08**i,seed+i*187)*.54**i for i in range(4))/sum(.54**i for i in range(4))

def rgb(x):return np.array(x,dtype="f")
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--out",type=Path,default=Path(__file__).resolve().parents[1]/"web/art/cielo.jpg")
    out=parser.parse_args().out
    out.parent.mkdir(parents=True,exist_ok=True)
    cloud=tex(5.3,923); dust=tex(24,1039)
    ang=(.29*Z+.51*X+.81*Y)
    mids=np.arctan2(-.73*Y+.59*X,Z-.24*X)
    wave=.031*np.sin(3*mids+.6)+.041*(cloud-.5)
    lat=ang-wave
    bulge=(.31+.69*(.5+.5*np.cos(mids-1.6))**1.8)
    band=np.exp(-(lat/(.074+.075*bulge))**2)
    wide=np.exp(-(lat/.25)**2)
    rift=(dust-.50)*.135
    split=np.exp(-((lat-rift)/(.015+.025*bulge))**2)*(.55+.35*cloud)
    lane=clip((dust-.39)*2.1)*band
    twinkle=clip((cloud-.24)*1.48)
    sky=np.zeros((HEIGHT,WIDTH,3),dtype="f")+rgb([2.4,4.2,8.4])
    sky += (wide*(.13+.16*cloud))[...,None]*rgb([10,14,24])
    sky += (band*bulge*twinkle*(1-split*.81))[...,None]*rgb([60,68,82])
    sky += (band*bulge*lane*.31)[...,None]*rgb([53,34,32])
    knots=clip((tex(8.7,546)-.62)*3)*wide
    sky += knots[...,None]*rgb([35,24,44])
    sky += (noise(173,859)*2.4)[...,None]*wide[...,None]
    r=np.random.default_rng(10817)
    stars=np.stack((r.uniform(0,WIDTH,14300),(np.arccos(r.uniform(-1,1,14300))/np.pi)*HEIGHT),axis=-1)
    lam=[rgb([.68,.78,1.]),rgb([.84,.92,1.]),rgb([1.,.96,.84]),rgb([1.,.80,.61]),rgb([1.,.63,.40])]
    for k,(px,py) in enumerate(stars):
        iy=int(py);ix=int(px)
        if iy<3 or iy>=HEIGHT-3: continue
        prominence=r.power(.55)
        bright=23+int(197*prominence**2.45)
        if band[iy,ix]>.55 and r.random()<.57:
            bright*=1.24
        lum=lam[r.choice(len(lam),p=[.12,.29,.28,.25,.06])]
        spread=.42+.53*prominence**3
        glow=.07+.14*prominence**5
        polar=min(2.4,1/max(.31,np.sin(py*np.pi/HEIGHT)))
        radius=6 if prominence>.95 else 3
        x=np.arange(ix-radius,ix+radius+1);y=np.arange(iy-radius,iy+radius+1)
        rr=np.square((x[None,:]+.5-px)/polar)+np.square(y[:,None]+.5-py)
        values=(np.exp(-rr/(2*spread**2))+(glow*np.exp(-rr/4.5)))*bright
        valid=(y>=0)&(y<HEIGHT)
        sky[y[valid,None],x[None,:]%WIDTH,:]+=values[valid,:,None]*lum
        if prominence>.991 and k%3==0:
            s=np.arange(-4,5); f=(.88*np.exp(-abs(s)*.7))*100
            sky[iy,(ix+s)%WIDTH,:]+=f[:,None]*lum
            if iy>=4 and iy<HEIGHT-4:sky[iy+s,ix,:]+=f[:,None]*lum*.56
    img=np.clip(sky,0,255).astype(np.uint8)
    Image.fromarray(img).save(out,quality=91,subsampling=0,optimize=True)
    print(f"{out.name}: {WIDTH}×{HEIGHT}, {out.stat().st_size/1024:.1f} KiB")
if __name__=="__main__":
    main()
