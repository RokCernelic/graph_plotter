/* Skupna logika lista (A3/A4/A5, pokončno/ležeče) za Optiko in Vektorje:
   okvir lista na platnu, ročaj za premik, skupina »List« v traku in tisk samo lista. */
(function(){
const MM=96/25.4;
const SIZES={A3:[297,420],A4:[210,297],A5:[148,210]};
const Sheet={MM,
  norm(p){p=p||{};return {show:p.show!==false,size:SIZES[p.size]?p.size:'A4',orient:p.orient==='landscape'?'landscape':'portrait',x:+p.x||0,y:+p.y||0};},
  mm(p){const s=SIZES[p.size]||SIZES.A4;return p.orient==='landscape'?[s[1],s[0]]:s;},
  dims(p){const m=this.mm(p);return {w:m[0]*MM,h:m[1]*MM};},
  /* okvir v zaslonskih pikslih: zatemni zunanjost, obroba, ročaj */
  frame(ctx,r,W,H,label){
    ctx.save();
    ctx.fillStyle='rgba(100,116,139,.16)';
    ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(r.x,r.y,r.w,r.h);ctx.fill('evenodd');
    ctx.strokeStyle='#64748b';ctx.lineWidth=1;ctx.strokeRect(Math.round(r.x)+.5,Math.round(r.y)+.5,Math.round(r.w),Math.round(r.h));
    const h=this.handle(r);
    ctx.fillStyle='#fff';ctx.strokeStyle='#94a3b8';ctx.fillRect(h.x,h.y,h.w,h.h);ctx.strokeRect(h.x+.5,h.y+.5,h.w,h.h);
    ctx.fillStyle='#475569';ctx.font='11px sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillText('⠿ '+label,h.x+6,h.y+h.h/2+.5);
    ctx.restore();
  },
  handle(r){return {x:r.x,y:Math.max(2,r.y-20),w:92,h:17};},
  inHandle(q,r){const h=this.handle(r);return q.x>=h.x&&q.x<=h.x+h.w&&q.y>=h.y&&q.y<=h.y+h.h;},
  label(p){return p.size+(p.orient==='landscape'?' ležeče':' pokončno');},
  /* povleci ročaj = premik lista. o: {canvas, rect(), onStart(), onMove(dx,dy), onEnd()} */
  attach(o){
    const cv=o.canvas;let sd=null;
    const pt=e=>{const b=cv.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};};
    cv.addEventListener('pointerdown',e=>{
      if(e.button!==0||o.disabled&&o.disabled())return;
      const q=pt(e);if(!this.inHandle(q,o.rect()))return;
      sd={q};o.onStart();try{cv.setPointerCapture(e.pointerId);}catch(_){}
      e.stopImmediatePropagation();e.preventDefault();cv.style.cursor='move';
    },true);
    cv.addEventListener('pointermove',e=>{
      if(sd){const q=pt(e);o.onMove(q.x-sd.q.x,q.y-sd.q.y);e.stopImmediatePropagation();return;}
      if(this.inHandle(pt(e),o.rect()))cv.style.cursor='move';
    },true);
    const end=e=>{if(!sd)return;sd=null;o.onEnd();e.stopImmediatePropagation();};
    cv.addEventListener('pointerup',end,true);cv.addEventListener('pointercancel',end,true);
  },
  /* meni (enak videz v vseh podappih): items = [[besedilo, fn, kljukica] | '-'] */
  menu(anchor,items){
    document.querySelectorAll('.rmenu').forEach(m=>m.remove());
    const m=document.createElement('div');m.className='rmenu';
    items.forEach(it=>{if(it==='-'){m.appendChild(document.createElement('hr'));return;}
      const b=document.createElement('button');b.textContent=it[0];if(it[2])b.className='chk';
      b.onclick=()=>{m.remove();it[1]();};m.appendChild(b);});
    document.body.appendChild(m);
    const r=anchor.getBoundingClientRect(),mr=m.getBoundingClientRect();
    m.style.left=Math.max(4,Math.min(r.left,innerWidth-mr.width-6))+'px';m.style.top=Math.min(r.bottom+2,innerHeight-mr.height-6)+'px';
    const off=e=>{if(!m.contains(e.target)){m.remove();removeEventListener('pointerdown',off,true);}};
    setTimeout(()=>addEventListener('pointerdown',off,true),0);
    return m;
  },
  /* gumb z izbirami: ikona, napis in puščica */
  ddButton(icon,label,title,items){
    const b=document.createElement('button');b.className='rbtn dd';b.title=title||label;
    b.innerHTML=`<span class="rbtn-icon">${icon}</span><span class="rbtn-label">${label}</span>`;
    b.addEventListener('click',e=>{e.stopPropagation();this.menu(b,items());});
    return b;
  },
  /* skupina »List« v traku: Prikaži/Skrij list + Papir (velikost, usmerjenost) */
  mountRibbon(getPage,setPage){
    const g=document.createElement('div');g.className='ribbon-group';
    const svg=(p)=>`<svg class="ri" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">${p}</svg>`;
    const sh=document.createElement('button');sh.className='rbtn';sh.title='Prikaži ali skrij list; brez lista je vse kot prej';
    sh.innerHTML=`<span class="rbtn-icon">${svg('<rect x="6" y="3" width="12" height="18" rx="1.5"/>')}</span><span class="rbtn-label">Skrij list</span>`;
    const pp=this.ddButton(svg('<rect x="5" y="3" width="14" height="18" rx="1.5"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/>'),'Papir','Velikost in usmerjenost lista',()=>{
      const p=getPage();
      return Object.keys(SIZES).map(k=>[k,()=>{setPage({...getPage(),size:k});refresh();},p.size===k]).concat(['-',['Pokončno',()=>{setPage({...getPage(),orient:'portrait'});refresh();},p.orient==='portrait'],['Ležeče',()=>{setPage({...getPage(),orient:'landscape'});refresh();},p.orient==='landscape']]);});
    const items=document.createElement('div');items.className='ribbon-items';items.append(sh,pp);
    const lb=document.createElement('div');lb.className='ribbon-group-label';lb.textContent='List';
    g.append(items,lb);
    document.querySelector('.ribbon-body').appendChild(g);
    const refresh=()=>{const p=getPage();sh.classList.toggle('on',p.show);sh.querySelector('.rbtn-label').textContent=p.show?'Skrij list':'Prikaži list';
      pp.disabled=!p.show;pp.querySelector('.rbtn-label').textContent='Papir '+p.size;};
    sh.addEventListener('click',()=>{const p=getPage();setPage({...p,show:!p.show});refresh();});
    refresh();return {refresh};
  },
  /* tisk: render(scale) vrne platno z listom; natisne se samo list v pravi velikosti */
  installPrint(render,getPage,plain){
    const st=document.createElement('style');
    st.textContent='#sheetPrint{display:none}@media print{body.sheet-on>*:not(#sheetPrint){display:none!important}body.sheet-on{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;overflow:visible!important}body.sheet-on #sheetPrint{display:block!important}#sheetPrint img{display:block}}';
    document.head.appendChild(st);
    const pg=document.createElement('style');document.head.appendChild(pg);
    const box=document.createElement('div');box.id='sheetPrint';document.body.appendChild(box);
    addEventListener('beforeprint',()=>{
      const p=getPage(),m=this.mm(p);
      if(!p.show){plain(true);return;}
      document.body.classList.add('sheet-on');
      pg.textContent=`@page{size:${p.size} ${p.orient};margin:0}`;
      const c=render(3),img=new Image();img.src=c.toDataURL('image/png');img.style.cssText=`width:${m[0]}mm;height:${m[1]}mm`;
      box.innerHTML='';box.appendChild(img);
    });
    addEventListener('afterprint',()=>{box.innerHTML='';pg.textContent='';document.body.classList.remove('sheet-on');if(!getPage().show)plain(false);});
  }
};
window.Sheet=Sheet;
})();
