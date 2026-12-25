"""The SHROPSHIRE HILLS mark: heavy condensed letters cut to the skyline of a real hill.

    python3 tools/make_mark.py

It uses the Wrekin from Cressage. Letters start from League Gothic (OFL)."""
import os,re,numpy as np
from make_silhouettes import simplify
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
def flat(rec,n=10):
    out=[];cur=None;pts=[]
    for op,a in rec:
        if op=="moveTo": pts=[a[0]];cur=a[0]
        elif op=="lineTo":
            for t in np.linspace(0,1,9)[1:]: pts.append((cur[0]+(a[0][0]-cur[0])*t,cur[1]+(a[0][1]-cur[1])*t))
            cur=a[0]
        elif op=="qCurveTo":
            P=list(a);on=[]
            for i in range(len(P)-1):
                c=P[i];e=P[i+1] if i==len(P)-2 else ((P[i][0]+P[i+1][0])/2,(P[i][1]+P[i+1][1])/2);on.append((c,e))
            for c,e in on:
                for t in np.linspace(0,1,n)[1:]: pts.append(((1-t)**2*cur[0]+2*t*(1-t)*c[0]+t*t*e[0],(1-t)**2*cur[1]+2*t*(1-t)*c[1]+t*t*e[1]))
                cur=e
        elif op=="curveTo":
            p1,p2,e=a
            for t in np.linspace(0,1,n)[1:]: pts.append(tuple((1-t)**3*np.array(cur)+3*t*(1-t)**2*np.array(p1)+3*t*t*(1-t)*np.array(p2)+t**3*np.array(e)))
            cur=e
        elif op in("closePath","endPath"):
            f=pts[0]
            for t in np.linspace(0,1,9)[1:-1]: pts.append((cur[0]+(f[0]-cur[0])*t,cur[1]+(f[1]-cur[1])*t))
            out.append(np.array(pts))
    return out
def mark(text,font,svg,x0,x1,low=.42,track=14,space=90,W=1000,H=400):
    f=TTFont(font);gs=f.getGlyphSet();cm=f.getBestCmap();x=0;cs=[]
    for ch in text:
        if ch==" ": x+=space;continue
        p=DecomposingRecordingPen(gs);gs[cm[ord(ch)]].draw(p)
        c=flat(p.value);mn=min(q[:,0].min() for q in c);mx=max(q[:,0].max() for q in c)
        for q in c: cs.append(q+[x-mn,0])
        x+=mx-mn+track
    x-=track;cap=max(q[:,1].max() for q in cs)
    d=re.search(r'class="hill"[^>]*d="M([^"]*?)V',open(svg).read())[1];S=np.array([[float(v) for v in p.split()] for p in d.split("L")])
    g=np.linspace(x0,x1,200);y=np.interp(g,S[:,0],S[:,1]);k=np.ones(21)/21;y=np.convolve(np.pad(y,10,mode="edge"),k,"valid")
    h=(y.max()-y)/(y.max()-y.min());h=low+(1-low)*h
    out=""
    for q in cs:
        u=q[:,0]/x;top=np.interp(u,np.linspace(0,1,200),h)
        X=u*W;Y=H-np.clip(q[:,1],0,cap)/cap*top*H
        out+="M"+"L".join(f"{a:.1f} {b:.1f}" for a,b in simplify(np.column_stack([X,Y]),.25))+"Z"
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" fill="#57662f"><path d="{out}"/></svg>'
if __name__=="__main__":
    here=os.path.dirname(os.path.abspath(__file__))
    svg=mark("SHROPSHIRE HILLS",here+"/mark-source.woff2",here+"/../assets/silhouettes/wrekin-cressage.js",150,830,low=.45,track=22,space=110,H=230)
    open(here+"/../assets/mark.svg","w").write(svg)
    page=here+"/../index.html"; html=open(page).read()
    open(page,"w").write(re.sub(r'(<symbol id="mark"[^>]*>).*?(</symbol>)',lambda m:m[1]+re.search("<path.*?/>",svg)[0]+m[2],html,flags=re.S))
