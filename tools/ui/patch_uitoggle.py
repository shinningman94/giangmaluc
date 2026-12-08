#!/usr/bin/env python3
"""Kiểu giao diện: cho chọn giao diện Mới (Sơn mài, UI17) hoặc Cũ (Cổ điển, trước 16.66) trong Cài đặt > Hệ thống.
SET.ui = 0 (Mới, mặc định) | 1 (Cũ). Đổi ngay, không cần tải lại.
Run AFTER patch_ui.py + patch_ui2.py:  python3 patch_uitoggle.py in.html out.html   (marker /*UITG*/)
Online: build_online.py hooks both MENU buttons (seal 20x19 and old 20x13)."""
import sys
src,dst=sys.argv[1],sys.argv[2]
s=open(src,encoding='utf-8').read()
assert '/*UI17b*/' in s,'run patch_ui.py + patch_ui2.py first'
if '/*UITG*/' in s:
    print('already patched');open(dst,'w',encoding='utf-8').write(s);sys.exit()
def rep(old,new):
    global s
    n=s.count(old);assert n==1,(n,old[:90]);s=s.replace(old,new)

# 1. setting default + row (after Góc nhìn)
rep("SET={tl:0,","SET={ui:0,tl:0,")
rep("  {l:'Góc nhìn',","  {l:'Kiểu giao diện',v:SET.ui?'Cũ (Cổ điển)':'Mới (Sơn mài)',f:setTg('ui'),d:'Mới (Sơn mài): khung sơn mài viền vàng, nút tròn kiểu ấn triện, menu rộng, lệnh chiến đấu xếp thành dải. Cũ (Cổ điển): khung xanh, bảng đỏ xanh và 6 nút lệnh như bản trước. Đổi là thấy ngay.'},\n  {l:'Góc nhìn',")

# 2. panels / selection / menu background
OLDWIN="function winOld(x,y,w,h,top,bot,bd){rect(x,y,w,h,'#0c0a18');rect(x+1,y+1,w-2,h-2,bd);rect(x+2,y+2,w-4,h-4,bot);rect(x+2,y+2,w-4,Math.floor((h-4)/2),top);for(let i=x+2;i<x+w-2;i+=2)rect(i,y+2+Math.floor((h-4)/2),1,1,top);}\n"
OLDORN="""function ornOld(x,y,w,h,fill,dark){rect(x,y,w,h,'#2a1810');rect(x+1,y+1,w-2,h-2,'#f0d890');rect(x+2,y+2,w-4,h-4,'#8a5a30');
  for(let i=x+3;i<x+w-3;i+=3){rect(i,y+2,2,1,'#e0c070');rect(i,y+h-3,2,1,'#e0c070');}for(let j=y+3;j<y+h-3;j+=3){rect(x+2,j,1,2,'#e0c070');rect(x+w-3,j,1,2,'#e0c070');}
  rect(x+4,y+4,w-8,h-8,dark);rect(x+4,y+4,w-8,Math.ceil((h-8)/2),fill);
  for(const[a,b]of[[x,y],[x+w-4,y],[x,y+h-4],[x+w-4,y+h-4]]){rect(a,b,4,4,'#f0d890');rect(a+1,b+1,2,2,'#8a5a30');}}
"""
rep("/*UI17*/const WTH=","/*UI17*//*UITG*/"+OLDWIN+OLDORN+"const WTH=")
rep("function win(x,y,w,h,top='#2c3a78',bot='#1a2250',bd='#e8e4f8'){","function win(x,y,w,h,top='#2c3a78',bot='#1a2250',bd='#e8e4f8'){if(SET.ui)return winOld(x,y,w,h,top,bot,bd);")
rep("function hl(x,y,w,h){","function hl(x,y,w,h){if(SET.ui){rect(x,y,w,h,'#4a64c0');return;}")
rep("function inkBg(x,y,w,h){","function inkBg(x,y,w,h){if(SET.ui){rect(x,y,w,h,'#151022');for(let j=y;j<y+h;j+=4)rect(x,j,w,1,'#1a1428');return;}")
rep("function orn(x,y,w,h,fill,dark){","function orn(x,y,w,h,fill,dark){if(SET.ui)return ornOld(x,y,w,h,fill,dark);")
# warm text colours back to lavender (all occurrences were added by patch_ui/patch_ui2)
for a,b in [("'#e6d6b0'","'#cfd8ff'"),("'#f2e6c8'","'#e0e8ff'"),("'#bfa983'","'#c8bcd8'")]:
    n=s.count(a);s=s.replace(a,"(SET.ui?%s:%s)"%(b,a));print(a,n)

# 3. landscape HUD
OLDHUD="""win(100,2,74,27,'#2c3a78','#1a2250');
  icS('coin',103,4,9);txt(String(G.silver),113,3,{size:9,color:'#ffe8a0'});icS('lotus',137,4,9);txt(String(G.merit),147,3,{size:9,color:'#f8c8e0'});
  icS('seal',103,15,9);txt(String(G.charms),113,14,{size:9,color:'#fff0c0'});icS('pill',137,15,9);txt(String(G.pill.hp),147,14,{size:9,color:'#ffd0d0'});"""
rep("  resStrip(2,30);\n","  if(SET.ui){"+OLDHUD+"}else resStrip(2,30);\n")
rep("sealBtn(176,44,20,19,'MENU');","if(SET.ui){win(176,44,20,13,'#7a2a22','#5a1a18','#ffe8a0');txt('MENU',186,46,{size:8,align:'center',color:'#fff8e0'});}else{sealBtn(176,44,20,19,'MENU');}")
rep("hit(176,44,20,19,()=>openMenu());","if(SET.ui){hit(176,44,20,13,()=>openMenu());}else{hit(176,44,20,19,()=>openMenu());}")
rep("drawAutoBtn(197,44,20,19);","drawAutoBtn(197,44,20,SET.ui?13:19);")
rep("drawEvBtn(218,44,20,19);});\n  drawQHud(2,42,120);","drawEvBtn(218,44,20,SET.ui?13:19);});\n  drawQHud(2,SET.ui?30:42,120);")

# 4. menu: old = centered 240 with blurred sides, tabs 236 wide
rep("const MO=PORT?0:MSO,","const MO=PORT||SET.ui?0:MSO,")
rep("else if(scene==='menu'&&MENU){menuSides();ctr(drawMenu,0);}","else if(scene==='menu'&&MENU){if(SET.ui){MSO=0;ctr(drawMenu,1);}else{menuSides();ctr(drawMenu,0);}}")

# 5. Chỉ số tiles + Hành trình bar only in the new UI
rep("  [['bua','Bùa'],['hoihon','Hồi Hồn'],['tulinh','Tụ Linh']].forEach(","  if(!SET.ui)[['bua','Bùa'],['hoihon','Hồi Hồn'],['tulinh','Tụ Linh']].forEach(")
rep("  {const nt=NQ.length;txt('Hành trình',","  if(!SET.ui){const nt=NQ.length;txt('Hành trình',")

# 6. battle commands (landscape): old 2x? grid window in the middle
OLDCMD="if(SET.ui){const L=cmdItems();const x=58,y=41;win(x,y,124,62);L.forEach((it,i)=>{const cx=x+3+(i%2)*59,cy=y+3+Math.floor(i/2)*14;const sel=i===B.mi;if(sel)hl(cx,cy,59,14);txt(it.l,cx+6,cy+2,{size:9,color:it.dis?'#7a80a0':sel?'#fff':'#d8e0ff'});hit(cx,cy,59,14,()=>{B.mi=i;battleInput('a');});infoHit(cx,cy,59,14,it.l,it.h);});}else "
rep("else{const L=cmdItems(),nc=Math.ceil(L.length/2),cw=170/nc;win(34,104,172,31);","else{"+OLDCMD+"{const L=cmdItems(),nc=Math.ceil(L.length/2),cw=170/nc;win(34,104,172,31);")
rep("infoHit(cx,cy,cw,14,it.l,it.h);});\n      if(B.msgT<=0)B.msg='';","infoHit(cx,cy,cw,14,it.l,it.h);});}\n      if(B.msgT<=0)B.msg='';")
rep("NC=PORT?2:","NC=PORT||SET.ui?2:")

# 7. battle panel colours: old blue/red
rep("const col=ally?'#2f7a64':'#a83a2c',dk=ally?'#1f5446':'#74201a',deep=ally?'#16302a':'#3a1410';",
    "const col=SET.ui?(ally?'#4a86d6':'#d65a4a'):ally?'#2f7a64':'#a83a2c',dk=SET.ui?(ally?'#2f5aa8':'#a83a2f'):ally?'#1f5446':'#74201a',deep=SET.ui?(ally?'#1f3a7a':'#7a1f1f'):ally?'#16302a':'#3a1410';")
rep("const col=right?'#2f7a64':'#a83a2c',dk=right?'#1f5446':'#74201a',deep=right?'#16302a':'#3a1410';",
    "const col=SET.ui?(right?'#4a86d6':'#d65a4a'):right?'#2f7a64':'#a83a2c',dk=SET.ui?(right?'#2f5aa8':'#a83a2f'):right?'#1f5446':'#74201a',deep=SET.ui?(right?'#1f3a7a':'#7a1f1f'):right?'#16302a':'#3a1410';")
open(dst,'w',encoding='utf-8').write(s);print('ok')
