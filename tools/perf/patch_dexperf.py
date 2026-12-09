#!/usr/bin/env python3
"""v16.75 Giáng Ma Lục chống giật (marker /*DXPF*/).
- hiPic vẽ khung 0 thẳng từ tấm ảnh gốc (a.im) thay vì a.fr[0] với loài khung lười (hero vẫn dùng khung đã cắt/đổi màu), nên không còn cắt hết mọi khung của từng loài
  (trước đây mỗi ô cắt 20-50 canvas 2x và đẩy LRU 16 loài, mở tab đứng hình vài giây).
- Bóng mờ loài chưa gặp được làm sẵn một lần (xám, tối, mờ) và lưu cache, bỏ c.filter mỗi khung (rất chậm trên điện thoại).
- Mỗi khung chỉ dựng tối đa 2 ảnh mới; ô chưa có ảnh vẽ khung trống, khung sau dựng tiếp.
- HIPC giữ tới 1000 ảnh để khỏi xoá sạch rồi dựng lại.
Usage: patch_dexperf.py in.html out.html
"""
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
if '/*DXPF*/' in s:
    print('already patched'); open(dst, 'w', encoding='utf-8').write(s); sys.exit(0)

def rep(old, new):
    global s
    assert s.count(old) == 1, ('hook not found once', old[:80], s.count(old))
    s = s.replace(old, new)

rep("function hiPic(id,bw,bh,fl){const a=ANIM[id];if(!a){const s=sprite(id),k=Math.min(bw/s.width,bh/s.height);return{img:fl?flip(s):s,w:s.width*k,h:s.height*k};}\n  const key=id+'|'+Math.round(bw*8)+'x'+Math.round(bh*8)+(fl?'f':'')+'@'+S;if(HIPC.has(key))return HIPC.get(key);",
    "/*DXPF*/let HIPB=1e9;function hiKey(id,bw,bh,fl,g){return id+'|'+Math.round(bw*8)+'x'+Math.round(bh*8)+(fl?'f':'')+(g?'g':'')+'@'+S;}\n"
    "const HIGR=new WeakMap();function hiGrey(s){let n=HIGR.get(s);if(n)return n;n=document.createElement('canvas');n.width=s.width;n.height=s.height;const x=n.getContext('2d');x.drawImage(s,0,0);\n"
    "  try{const d=x.getImageData(0,0,n.width,n.height),D=d.data;for(let i=3;i<D.length;i+=4)if(D[i]){const v=(D[i-3]*.3+D[i-2]*.59+D[i-1]*.11)*.35;D[i-3]=D[i-2]=D[i-1]=v;D[i]=D[i]*.28;}x.putImageData(d,0,0);}catch(e){}HIGR.set(s,n);return n;}\n"
    "function hiPic(id,bw,bh,fl,g){const a=ANIM[id];if(!a){let s=sprite(id);if(fl)s=flip(s);if(g)s=hiGrey(s);const k=Math.min(bw/s.width,bh/s.height);return{img:s,w:s.width*k,h:s.height*k};}\n  const key=hiKey(id,bw,bh,fl,g);if(HIPC.has(key))return HIPC.get(key);if(HIPB--<=0)return null;")
rep("x.drawImage(a.fr[0],bx,by,cw,ch,0,0,n.width,n.height);\n  try{const d=x.getImageData(0,0,n.width,n.height);for(let i=3;i<d.data.length;i+=4)d.data[i]=d.data[i]<110?0:255;x.putImageData(d,0,0);}catch(e){}\n  const r={img:n,w:cw*k,h:ch*k};if(HIPC.size>400)HIPC.clear();",
    "const gd=Object.getOwnPropertyDescriptor(a.fr,0);x.drawImage(gd&&gd.get&&a.im?a.im:a.fr[0],bx,by,cw,ch,0,0,n.width,n.height);\n  try{const d=x.getImageData(0,0,n.width,n.height),D=d.data;for(let i=3;i<D.length;i+=4){D[i]=D[i]<110?0:255;if(g&&D[i]){const v=(D[i-3]*.3+D[i-2]*.59+D[i-1]*.11)*.35;D[i-3]=D[i-2]=D[i-1]=v;D[i]=71;}}x.putImageData(d,0,0);}catch(e){}\n  const r={img:n,w:cw*k,h:ch*k};if(HIPC.size>1000)HIPC.clear();")
rep("function drawPic(id,x,y,bw,bh,fl,al){const P=hiPic(id,bw,bh,fl);if(",
    "function drawPic(id,x,y,bw,bh,fl,al,g){const P=hiPic(id,bw,bh,fl,g);if(!P)return;if(")
rep("if(s)drawPic(id,x+3,y+3,w-6,h-6);else{c.save();c.globalAlpha=.28;c.filter='grayscale(1) brightness(.35)';drawPic(id,x+3,y+3,w-6,h-6);c.restore();txt(",
    "if(s)drawPic(id,x+3,y+3,w-6,h-6);else{drawPic(id,x+3,y+3,w-6,h-6,0,0,1);txt(")
rep("const sc=scrollArea('dex',x,y,w,h,rows*th);",
    "const sc=scrollArea('dex',x,y,w,h,rows*th);HIPB=2;")
rep("clipOff();scrollBar('dex',x+w+1,y,h);}", "clipOff();HIPB=1e9;scrollBar('dex',x+w+1,y,h);}")
open(dst, 'w', encoding='utf-8').write(s)
print('patched')
