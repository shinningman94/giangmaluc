#!/usr/bin/env python3
"""Tạo bản online từ bản offline.

  python3 build_online.py [thư_mục_ra] [--server URL] [--dual]

  --server wss://ten.workers.dev/ws : nối tới server riêng (web thường, PWA, app Android)
  --server same                     : server là chính trang đang mở (bản do Worker phục vụ)
  (không có --server)               : dùng kênh room của claude.ai (bản artifact)
  --dual                            : giữ nguyên chế độ một người, thêm nút "Chơi online" ở màn hình đầu
                                      (build.py dùng chế độ này cho app Android và bản web)

Đọc ../vua-phap-su.html (không sửa nó), ghi <thư_mục_ra>/index.html. Ảnh dùng chung img/ của bản offline."""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SEED = 12345  # mọi người chơi online chung một bản đồ


def build(server='', dual=False, src_path=None):
    s = open(src_path or os.path.join(HERE, '..', 'vua-phap-su.html'), encoding='utf8').read()
    onl = open(os.path.join(HERE, 'onl.js'), encoding='utf8').read()

    def sub(text, a, b):
        assert text.count(a) == 1, 'không tìm thấy (hoặc trùng): ' + a[:70]
        return text.replace(a, b)

    onl = sub(onl, "const ONL_SERVER='';", 'const ONL_SERVER=%s;' % json.dumps(server))
    onl = sub(onl, 'const ONL_DUAL=false;', 'const ONL_DUAL=%s;' % ('true' if dual else 'false'))

    def rep(a, b):
        nonlocal s
        s = sub(s, a, b)

    if not dual:
        rep('<title>Giáng Ma Sư</title>', '<title>Giáng Ma Sư Online</title>')
        rep("const KEY='vua-phap-su-save-v2';", "let KEY='giang-ma-su-online-v1';")
    else:
        rep("const KEY='vua-phap-su-save-v2';", "let KEY='vua-phap-su-save-v2';")
    rep('function newGame(){const seed=ri(1,99999);', 'function newGame(){const seed=ONLM?%d:ri(1,99999);' % SEED)
    rep("if(SAVED)a.unshift({l:'Tiếp tục',f:continueGame});return a;}",
        "if(SAVED)a.unshift({l:'Tiếp tục',f:continueGame});onlTitleItems(a);return a;}")
    rep('function arHurt(a,b,x,o={}){if(b.hp<=0)return;',
        "function arHurt(a,b,x,o={}){if(b.hp<=0)return;if(AR.pvp&&b.side==='e')return onlHurtRemote(a,b,x,o);")
    rep('function arUpdate(dt){const A=AR;if(!A||DLG||CH)return;',
        'function arUpdate(dt){const A=AR;if(A&&A.pvp)return onlArUpdate(dt);if(!A||DLG||CH)return;')
    rep('function arNext(){const A=AR,f=A.ko;', 'function arNext(){if(AR.pvp)return onlArNext();const A=AR,f=A.ko;')
    rep('function arQuit(){const A=AR;if(!A)return;', 'function arQuit(){const A=AR;if(!A)return;if(A.pvp)A.pvp.out=1;')
    # màn hình đầu ngang: 3 nút (Tiếp tục, Bắt đầu, Chơi online) thì dời lên cho khỏi đè dòng chữ cuối
    rep("const it=titleItems();it.forEach((o,i)=>{const y=108+i*16;", "const it=titleItems();it.forEach((o,i)=>{const y=(it.length>2?94:108)+i*16;")
    rep('drawRunner(y,camX,camY);', 'drawRunner(y,camX,camY);onlDrawRow(y,camX,camY);')
    rep('updateMap(dt);', 'updateMap(dt);onlTick(dt);')
    rep("if(scene==='title')drawTitle();", "if(scene==='title'){drawTitle();onlTitle();}")
    # bản online: nút CHAT cạnh nút MENU trên màn hình di chuyển (thay ô số người online)
    a1="win(W-64,44,20,16,'#7a2a22','#5a1a18','#ffe8a0');txt('MENU',W-54,48,{size:8,align:'center',color:'#fff8e0'});"
    rep(a1, 'if(ONLM)onlHudBtns(W-64,44,20,16,48,8);else{'+a1+'}')
    rep('hit(W-65,42,22,19,()=>openMenu());', 'if(ONLM)onlHudHits(W-65,42,22,19);else hit(W-65,42,22,19,()=>openMenu());')
    # 16.66 (UI Sơn mài): nút MENU tròn kiểu ấn triện, cao 19
    a2="sealBtn(176,44,20,19,'MENU');"
    rep(a2, 'if(ONLM)onlHudBtns(176,44,20,19,46,8);else{'+a2+'}')
    rep('hit(176,44,20,19,()=>openMenu());', 'if(ONLM)onlHudHits(176,44,20,19);else hit(176,44,20,19,()=>openMenu());')
    # Kiểu giao diện Cũ (SET.ui=1, tools/ui/patch_uitoggle.py): nút MENU chữ nhật cao 13 như trước 16.66
    a3="win(176,44,20,13,'#7a2a22','#5a1a18','#ffe8a0');txt('MENU',186,46,{size:8,align:'center',color:'#fff8e0'});"
    rep(a3, 'if(ONLM)onlHudBtns(176,44,20,13,46,8);else{'+a3+'}')
    rep('hit(176,44,20,13,()=>openMenu());', 'if(ONLM)onlHudHits(176,44,20,13);else hit(176,44,20,13,()=>openMenu());')
    rep("[{t:'Tìm trận xếp hạng'},{t:'Bảng xếp hạng'},{t:'Cách chơi'},{t:'Rời đấu trường',def:1}]);",
        "[{t:'Tìm trận xếp hạng'},{t:'Bảng xếp hạng'},{t:'Cách chơi'},...(ONLM?[{t:'Thách đấu người chơi online'},...(ONL.top?[{t:'Bảng xếp hạng online'}]:[])]:[]),{t:'Rời đấu trường',def:1}]);")
    rep('if(i===0)await arenaPick();', 'if(ONLM&&i===3){if(await onlArenaDuel())return;continue;}if(ONLM&&i===4&&ONL.top){await onlArenaTop();continue;}if(i===0)await arenaPick();')
    # đặt tên nhân vật khi bắt đầu chơi online; mọi chữ "Minh Dạ" hiện ra được thay bằng tên đó
    if 'const LK=await lookAsk(null,true);' in s and "nmI.value=(cur&&cur.nm)" in s:
        # 16.76+: màn tạo nhân vật đã có ô "Tên nhân vật"; bản online điền sẵn tên tài khoản vào đó, không hỏi tên riêng nữa
        rep('async function startNew(){newGame();const LK=await lookAsk(null,true);',
            "async function startNew(){newGame();const LK=await lookAsk(ONLM?Object.assign(lookDef(0),{nm:onlHeroDef()}):null,true);"
            "if(LK&&ONLM)onlHeroSet(LK.nm||(typeof isCC==='function'&&isCC(LK)?onlHeroDef():(HEROS[LK.g]?HEROS[LK.g].n:'Minh Dạ')));")
    else:
        rep('async function startNew(){newGame();',
            "async function startNew(){let hn;if(ONLM&&!(hn=await onlHeroAsk(onlHeroDef())))return;newGame();if(hn)onlHeroSet(hn);")
    rep('async function continueGame(){applySave(SAVED);', 'async function continueGame(){applySave(SAVED);if(ONLM)await onlHeroFix();')
    rep('function txt(s,x,y,o={}){', 'function txt(s,x,y,o={}){s=onlHN(s);')
    rep('function wrap(s,maxW,size){', 'function wrap(s,maxW,size){s=onlHN(s);')
    # lời thoại hiện dần từng chữ: thay trước để không lộ nửa chữ "Minh D"
    rep('DLG={lines:Array.isArray(lines)?lines:[lines],', 'DLG={lines:(Array.isArray(lines)?lines:[lines]).map(onlHN),')
    # tầm nhìn tự động khi vào game: máy tính "Rất xa", điện thoại "Xa". Bản web áp dụng mỗi lần mở trang;
    # app Android chỉ dùng khi chưa từng chọn trong Cài đặt
    rep("let ZOOMI=0;try{ZOOMI=clamp(+(localStorage.getItem('gms-zoom')||0),0,2)||0;}catch(e){}",
        "let ZOOMI=0;try{const zs=localStorage.getItem('gms-zoom'),zp=matchMedia('(pointer:coarse)').matches||Math.min(innerWidth,innerHeight)<600;"
        "ZOOMI=(/^https?:/.test(location.protocol)||zs==null)?(zp?1:2):clamp(+zs,0,2)||0;}catch(e){}")
    # PvP online: kỹ năng nguyền đặt trạng thái thẳng lên đối thủ, gửi sang máy đối thủ (bản 13.1+; bản cũ không có thì bỏ qua)
    for k in ('weak', 'conf'):
        a = "op.st.%s=(D.tn+1)*T;" % k
        if a in s:
            rep(a, a + "if(AR.pvp)onlCurse(op,'%s',op.st.%s);" % (k, k))
    # mạng điện thoại chậm: tải hình nhân vật chính trước (cả trăm tấm hình quái tải song song làm nhân vật chính
    # hiện thành hình vẽ tạm rất lâu), hình nhân vật chính lỗi mạng thì thử lại; hình quái tải ở nền sau khi
    # hình bản đồ (nhà, cây) về xong (tối đa đợi 20 giây), để bản đồ không trống trơn lúc mới vào
    if 'function loadAnims(){return Promise.all(Object.entries(ANIM_SRC).map(' in s:
        rep('function loadAnims(){return Promise.all(Object.entries(ANIM_SRC).map(',
            "const ONL_HEROA=['diep','linhnhi','thanhphong'];"
            "function loadAnims(){const E=Object.entries(ANIM_SRC);"
            "const hp=ONL.heroP=loadAnims0(E.filter(e=>ONL_HEROA.includes(e[0])));return hp.then(()=>{ONL.restP=Promise.race([imgsReady(),new Promise(r=>setTimeout(r,20000))]).catch(()=>{}).then(()=>loadAnims0(E.filter(e=>!ONL_HEROA.includes(e[0]))));});}"
            "function loadAnims0(L){return Promise.all(L.map(")
        rep('im.onerror=()=>res();im.src=a.src;})));}',
            "let tr=0;im.onerror=()=>{if(ONL_HEROA.includes(id)&&++tr<5)setTimeout(()=>{im.src=a.src+'?r='+tr;},1500*tr);else res();};im.src=a.src;})));}")
    # hình quái chưa tải xong thì sprite() ném lỗi (LOOK[id] không có), cả khung hình dừng giữa chừng:
    # bản đồ chỉ còn nền, mất nhà cửa và bảng HUD. Trả hình trống tạm, không lưu, hình thật về thì tự thay
    if 'function sprite(id){return SPR[id]||(SPR[id]=LOOK[id]());}' in s:
        rep('function sprite(id){return SPR[id]||(SPR[id]=LOOK[id]());}',
            "function sprite(id){if(SPR[id])return SPR[id];if(typeof LOOK[id]!=='function'){if(!sprite.e){sprite.e=document.createElement('canvas');sprite.e.width=sprite.e.height=1;}return sprite.e;}return SPR[id]=LOOK[id]();}")
    rep('/* ---------- main loop ---------- */', onl + '\n/* ---------- main loop ---------- */')
    return s


if __name__ == '__main__':
    args = sys.argv[1:]
    server = ''
    if '--server' in args:
        i = args.index('--server'); server = args[i + 1]; del args[i:i + 2]
    dual = '--dual' in args
    args = [a for a in args if a != '--dual']
    out = args[0] if args else HERE
    html = build(server, dual)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'index.html'), 'w', encoding='utf8').write(html)
    print('ok', os.path.join(out, 'index.html'), len(html))
