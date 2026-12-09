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
  /* skupina »List« v traku: gumb Prikaži/Skrij list + izbira formata in usmerjenosti */
  mountRibbon(getPage,setPage){
    const g=document.createElement('div');g.className='ribbon-group';
    g.innerHTML='<div class="ribbon-items"><button class="rbtn" data-k="show" title="Prikaži ali skrij list; brez lista je vse kot prej"><span class="rbtn-icon"><svg class="ri" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="6" y="3" width="12" height="18" rx="1.5"/></svg></span><span class="rbtn-label">Skrij list</span></button>'
      +'<div class="rbtn" style="cursor:default;gap:3px"><select data-k="size" title="Velikost lista" style="font-size:12px;padding:2px 4px;min-width:62px">'+Object.keys(SIZES).map(k=>`<option value="${k}">${k}</option>`).join('')+'</select>'
      +'<select data-k="orient" title="Usmerjenost lista" style="font-size:12px;padding:2px 4px;min-width:62px"><option value="portrait">Pokončno</option><option value="landscape">Ležeče</option></select><span class="rbtn-label">Format</span></div></div><div class="ribbon-group-label">List</div>';
    document.querySelector('.ribbon-body').appendChild(g);
    const sh=g.querySelector('[data-k=show]'),sz=g.querySelector('[data-k=size]'),or=g.querySelector('[data-k=orient]');
    const refresh=()=>{const p=getPage();sh.classList.toggle('on',p.show);sh.querySelector('.rbtn-label').textContent=p.show?'Skrij list':'Prikaži list';
      sz.value=p.size;or.value=p.orient;sz.disabled=or.disabled=!p.show;};
    sh.addEventListener('click',()=>{const p=getPage();setPage({...p,show:!p.show});refresh();});
    sz.addEventListener('change',()=>{setPage({...getPage(),size:sz.value});refresh();});
    or.addEventListener('change',()=>{setPage({...getPage(),orient:or.value});refresh();});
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
