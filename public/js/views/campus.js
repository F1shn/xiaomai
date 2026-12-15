import { art } from '../art.js';
import {esc,h,icon,get,post,toast,loadingRow,debounce,openModal,closeModal} from '../core.js';
import {renderMap,mapLabels,mapRoute,xy,PALETTE} from '../campus-map.js';

import {campusGraph as graph, ROADS, BUILDINGS, JUNCTIONS, PIXELS_PER_UNIT} from '../campus-data.js';

const strategies = {fast:'距离最短',acc:'无障碍优先',scenic:'风景优先'};
const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
function field(key,label) {
  return `<div class="route-field"><label for="${key}Input"><i></i>${label}</label>
    <input id="${key}Input" placeholder="输入${label}或在图上选择" autocomplete="off"></div>`;
}
const tool = (k,name,title) => `<button type="button" class="icon-btn" data-zoom="${k}" title="${title}" aria-label="${title}">${icon(name,20)}</button>`;
const template = `<div class="page page--map">
  <section class="map-viewport" id="mapViewport" aria-label="校园地图" tabindex="0">
    <div class="map-canvas" id="mapCanvas">${loadingRow('绘制龙湖校区…')}</div>
    <div class="map-labels"></div>
    <div class="map-controls">
      <div class="map-modes"><button class="map-mode is-active" data-mode="pick">${icon('mapPin',16)}选点寻路</button><button class="map-mode" data-mode="browse">${icon('eye',16)}浏览场所</button></div>
      <button class="all-map" data-zoom="fit">${icon('fit',16)}全校</button>
    </div>
    <div class="north" aria-label="上北下南">N<svg viewBox="0 0 24 28" width="24"><path d="M12 0L21 24 12 19 3 24Z" fill="#e86a50"/><path d="M12 0V19L21 24Z" fill="#b23d2c"/></svg></div>
    <div class="map-tools">${tool('reset','locate','回到校园中心')}${tool('in','plus','放大')}${tool('out','minus','缩小')}</div>
    <div class="map-hint" id="hintText" role="status"></div>
    <div id="mapTooltip" class="map-tooltip" hidden></div>
  </section>
  <aside class="map-panel">
    <section class="planner">
      <div class="panel-heading"><h1>${art('campus')}步行导航</h1><button class="btn btn--ghost btn--sm" id="clearBtn">清空</button></div>
      <div class="route-pair">${field('from','起点')}${field('to','终点')}
        <button class="icon-btn" id="swapBtn" title="交换起终点" aria-label="交换起终点">${icon('swap',20)}</button>
      </div>
      <div class="strategy-row">${Object.entries(strategies).map(([k,label])=>`<button class="strategy ${k==='fast'?'is-active':''}" data-s="${k}">${label}</button>`).join('')}</div>
      <button class="btn btn--primary btn--block" id="planBtn" disabled>${icon('compass',18)}规划路线</button>
    </section>
    <section id="resultBlock" hidden aria-live="polite"></section>
    <div class="map-directory">
      <section><h2>${icon('grid',18)}场所分类</h2><div class="cat-filter" id="catFilter"></div><div class="category-list"></div></section>
      <section><h2>${icon('trend',18)}热门目的地</h2><div id="hotDest"></div></section>
      <div class="map-note" id="graphStat"></div>
    </div>
  </aside>
</div>`;

export async function campusView() {
  const view=document.querySelector('#view');
  view.innerHTML=template;
  const root=view.firstElementChild;
  const $=selector=>root.querySelector(selector);
  const canvas=$('#mapCanvas'), viewport=$('#mapViewport'), hint=$('#hintText');
  const planBtn=$('#planBtn'), result=$('#resultBlock'), panel=$('.map-panel');
  const inputs={from:$('#fromInput'),to:$('#toInput')};
  // 旧进程可能缓存了旧版路网。版本不一致时在本地规划，不能用旧数据的路径或距离。
  const remote=get('/campus/graph').then(g=>g.version===graph.version).catch(()=>false);
  const {buildings,junctions,roads,categories}=graph;
  const byCode=new Map([...buildings,...junctions].map(p=>[p.code,p]));
  async function plan(options){
    if(await remote)return post('/campus/route',options);
    const {findRoute,walkMinutes}=await import('../pathfinder.js');
    const r=findRoute({...options,buildings:BUILDINGS,junctions:JUNCTIONS,roads:ROADS});
    return {...r,from:byCode.get(options.from).name,to:byCode.get(options.to).name,minutes:walkMinutes(r.distance)};
  }
  function localDetails(n){
    const nearby=buildings.filter(b=>b!==n).map(b=>({code:b.code,name:b.name,
      distance:Math.round(Math.hypot(b.x-n.x,b.y-n.y)*5.2)}))
      .filter(b=>b.distance<320).sort((a,b)=>a.distance-b.distance).slice(0,6);
    return {node:n,serviceCode:n.serviceCode,nearby};
  }
  const CAT_LABEL=Object.fromEntries(Object.entries(categories).map(([k,c])=>[k,c.label]));
  $('#graphStat').textContent=`龙湖校区示意图 · ${buildings.length} 个场所 · ${roads.length} 段道路`;
  canvas.innerHTML=renderMap(graph);
  $('.map-labels').innerHTML=mapLabels(buildings);
  const labels=Array.from(root.querySelectorAll('.poi'),el=>({el,b:byCode.get(el.dataset.place),width:el.offsetWidth}));
  const models=Array.from(root.querySelectorAll('.xm-bld'));
  const overlay=$('.xm-overlay');
  let mode='pick',category='',strategy='fast',route=[],pending=0;
  const endpoints={from:null,to:null};
  const point=code=>xy(byCode.get(code));
  const coords=()=>route.length ? route : Object.values(endpoints).filter(Boolean);
  let scale=1,cx=323,cy=655,width=0,height=0,frame=0;
  const fitScale=()=>Math.min(width/733,(height-118)/1281);
  const baseScale=()=>Math.max(.58,Math.min(width/656,height/560,1.85));
  const project=([x,y])=>[(x-cx)*scale+width/2,(y-cy)*scale+height/2];
  // 地名保持屏幕字号；端点、当前分类与地标优先占位。
  function draw() {
    frame=0;
    const xRoom=Math.min(width*.24/scale,300),yRoom=Math.min(height*.23/scale,530);
    cx=clamp(cx,xRoom,697-xRoom);cy=clamp(cy,yRoom,1281-yRoom);
    const [tx,ty]=project([0,0]);
    canvas.style.transform=`translate(${tx}px,${ty}px) scale(${scale})`;
    // 工具栏、提示条与路线也占位，避免被普通地名遮挡。
    const occupied=[[145,35,286],[width-32,35,65],[width/2,height-32,178],
      ...[30,65,100].map(n=>[width-33,height-n,64])];
    const legs=route.map(code=>project(point(code)));
    const ends=Object.values(endpoints);
    const sorted=labels.slice().sort((a,b)=>Number(ends.includes(b.b.code))-Number(ends.includes(a.b.code)));
    for(const {el,b,width:w} of sorted) {
      const end=b.code===endpoints.from?'from':b.code===endpoints.to?'to':'';
      const strong=!!end||category===b.category;
      const [u,v]=project(xy(b));
      const offset=Math.min(39,b.h*PIXELS_PER_UNIT/2*scale);
      const x=clamp(u,w/2+3,width-w/2-3);
      let y=v+(end?-25:b.category==='gate'?20:offset*.83+4);
      const collision=()=>occupied.some(([a,l,m])=>Math.abs(x-a)<(w+m)/2+6 && Math.abs(y-l)<30);
      if(!end && legs.some(([a,b],i)=> i && x+w/2+4>=Math.min(a,legs[i-1][0]) && x-w/2-4<=Math.max(a,legs[i-1][0])
         && y+16>=Math.min(b,legs[i-1][1]) && y-16<=Math.max(b,legs[i-1][1]))) {el.hidden=true;continue;}
      if(end && collision()) y=v+32;
      if(u < -5||u >width+5||v<0||v>height||(!end && category && category!==b.category)
          ||(!strong && scale<.8 && !b.landmark && !['gate','lib'].includes(b.category) && !b.code.startsWith('wood-'))
          ||(!strong && route.length && !b.landmark && scale<1.25)
          ||(!end && (collision()||y<17||y>height-15))){el.hidden=true;continue;}
      y=clamp(y,16,height-16);
      occupied.push([x,y,w]);
      el.hidden=false;el.dataset.end=end;
      el.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px) translate(-50%,-50%)`;
    }
  }
  function schedule(){if(!frame) frame=requestAnimationFrame(draw);}
  function reset(){cx=width<480?305:323;cy=650;scale=baseScale();schedule();}
  function fit(codes){
    const pts=codes.map(point),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    scale=clamp(Math.min((width-142)/Math.max(1,right-left),(height-164)/Math.max(1,bottom-top)),fitScale(),Math.max(1.48,baseScale()));
    cx=(left+right)/2;cy=(top+bottom)/2-13/scale;schedule();
  }
  function zoom(k,x=width/2,y=height/2){
    const next=clamp(scale*k,fitScale(),3.7);
    cx+=(x-width/2)*(1/scale-1/next);cy+=(y-height/2)*(1/scale-1/next);scale=next;schedule();
  }
  function resize(){
    width=viewport.clientWidth;height=viewport.clientHeight;
    if(!width||!height) return;
    if(coords().length) fit(coords());else reset();
  }
  const observer=new ResizeObserver(resize);observer.observe(viewport);resize();
  root.querySelectorAll('[data-zoom]').forEach(btn=>btn.onclick=()=>{
    const op=btn.dataset.zoom;
    if(op==='reset')reset();else if(op==='fit'){cx=349;cy=641;scale=fitScale();schedule();}
    else zoom(op==='in'?1.35:1/1.35);
  });
  viewport.addEventListener('wheel',e=>{
    e.preventDefault();const r=viewport.getBoundingClientRect();
    zoom(Math.exp(-clamp(e.deltaY,-140,140)*.0018),e.clientX-r.left,e.clientY-r.top);
  },{passive:false});
  const pointers=new Map();
  let dragged=false;
  const gap=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);};
  const tip=$('#mapTooltip');
  const hit=e=>e.target.closest('[data-code],[data-place]');
  const codeAt=e=>hit(e)?.dataset.code||hit(e)?.dataset.place;
  viewport.onpointerdown=e=>{
    if(e.target.closest('.map-controls,.map-tools')||e.button!==0)return;
    if(!pointers.size)dragged=false;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});tip.hidden=true;
  };
  viewport.onpointermove=e=>{
    const prev=pointers.get(e.pointerId);
    const r=viewport.getBoundingClientRect();
    if(!prev){
      const b=byCode.get(codeAt(e));tip.hidden=!b||e.pointerType!=='mouse'||dragged;
      if(tip.hidden)return;
      tip.textContent=b.name+(b.open?' · '+b.open:'');
      tip.style.left=`${clamp(e.clientX-r.left+14,4,width-tip.offsetWidth-6)}px`;
      tip.style.top=`${Math.max(5,e.clientY-r.top-47)}px`;return;
    }
    const dx=e.clientX-prev.x,dy=e.clientY-prev.y;
    if(!dragged && Math.hypot(dx,dy)<4 && pointers.size===1)return;
    dragged=true;viewport.setPointerCapture(e.pointerId);
    const distance=pointers.size===2?gap():0;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(distance){const [a,b]=pointers.values();zoom(gap()/distance,(a.x+b.x)/2-r.left,(a.y+b.y)/2-r.top);}
    else {cx-=dx/scale;cy-=dy/scale;schedule();}
  };
  viewport.onpointerup=viewport.onpointercancel=e=>{pointers.delete(e.pointerId);if(!pointers.size)setTimeout(()=>{dragged=false;},0);};
  viewport.onpointerleave=e=>{tip.hidden=true;if(!viewport.hasPointerCapture(e.pointerId))pointers.delete(e.pointerId);};
  viewport.onclick=e=>{const code=codeAt(e);if(!code||dragged)return;tip.hidden=true;if(mode==='browse')openNodeDetail(code);else pickNode(code);};
  viewport.onkeydown=e=>{
    if(e.target.closest('.map-tools,.map-controls,.poi'))return;
    if(['Enter',' '].includes(e.key)&&hit(e)){e.preventDefault();hit(e).dispatchEvent(new MouseEvent('click',{bubbles:true}));return;}
    if(e.key==='+'||e.key==='=')zoom(1.25);else if(e.key==='-')zoom(.8);
    else if(e.key.startsWith('Arrow')){e.preventDefault();cx+=({ArrowRight:1,ArrowLeft:-1}[e.key]||0)*60/scale;cy+=({ArrowUp:-1,ArrowDown:1}[e.key]||0)*60/scale;schedule();}
  };
  models.forEach(el=>el.onfocus=e=>{if(el.matches(':focus-visible'))fit([e.currentTarget.dataset.code]);});
  /* ---------------- 场所详情 ---------------- */
  async function openNodeDetail(code) {
    const n = byCode.get(code);
    if (!n) return;
    const body = h('div');
    body.innerHTML = `<div style="padding:20px;text-align:center">${loadingRow('加载中…')}</div>`;
    openModal({
      title: '场所详情',
      body,
      footer: ['from','to'].map(key=>h('button',{
        class: key==='to'?'btn btn--primary':'btn', text:key==='to'?'设为终点':'设为起点',
        onclick:()=>{closeModal();switchMode('pick');choose(key,code);},
      })),
    });

    try {
      const d = await remote ? await get(`/campus/nearby/${code}`) : localDetails(n);
      let svcHtml = '';
      if (d.serviceCode) {
        const s = await get(`/services/${d.serviceCode}`).catch(() => null);
        if (s?.service) {
          svcHtml = `<div class="divider"></div>
            <div style="font-size:12px;font-weight:600;margin-bottom:8px">在这里可以办</div>
            <a class="svc-mini" href="#/hall/${esc(s.service.code)}">
              ${icon('file', 13)}<div><b>${esc(s.service.name)}</b><span>${esc(s.service.duration)} · ${esc(s.service.department)}</span></div>
              ${icon('chevronRight', 12)}</a>`;
        }
      }
      body.innerHTML = `
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:14px">
          <div class="node-chip" style="background:${PALETTE[n.category]?.soft};color:${PALETTE[n.category]?.ink}">
            ${esc(CAT_LABEL[n.category] || n.category)}
          </div>
          <div>
            <div style="font-size:15px;font-weight:600">${esc(n.name)}</div>
            <div style="font-size:11.5px;color:var(--label-tertiary)">${n.landmark ? '校园地标 · ' : ''}${esc(CAT_LABEL[n.category] || '')}</div>
          </div>
        </div>
        ${d.node?.note ? `<p style="font-size:13px;color:var(--label-secondary);line-height:1.75;margin-bottom:14px">${esc(d.node.note)}</p>` : ''}
        ${d.node?.open ? `<div class="kv-row"><span>开放时间</span><b>${esc(d.node.open)}</b></div>` : ''}
        ${d.node?.floors ? `<div class="kv-row"><span>楼层</span><b>${d.node.floors} 层</b></div>` : ''}
        ${svcHtml}
        ${d.nearby?.length ? `<div class="divider"></div>
          <div style="font-size:12px;font-weight:600;margin-bottom:8px">附近</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${d.nearby.map((x) => `<button class="chip chip--outline" data-goto="${esc(x.code)}">${esc(x.name)} · ${x.distance}m</button>`).join('')}
          </div>` : ''}`;
      body.querySelector('.svc-mini')?.addEventListener('click', closeModal);
      body.querySelectorAll('[data-goto]').forEach((b) => {
        b.addEventListener('click', () => { closeModal(); destination(b.dataset.goto); });
      });
    } catch (e) {
      body.innerHTML = `<div class="empty"><span>${esc(e.message)}</span></div>`;
    }
  }

  function refresh() {
    const {from,to}=endpoints;
    const ok=from&&to&&from!==to;
    planBtn.disabled=!ok;
    hint.textContent=mode==='browse'?'点选场所，查看详情':route.length?'已显示步行路线':!from?'点击地图选择起点':!to?'再选一个终点':!ok?'请换一个终点':'已选好起终点，可规划路线';
    result.hidden=!route.length;
    const pins=Object.entries(endpoints).map(([key,code])=>{
      if(!code)return '';
      const [x,y]=point(code);
      return `<circle cx="${x}" cy="${y}" r="7" stroke="white" stroke-width="2" fill="${key==='from'?'#057d6b':'#dc542f'}"/>`;
    }).join('');
    overlay.innerHTML=mapRoute(route,byCode)+pins;
    models.forEach(el=>{
      const code=el.dataset.code;
      const dim=!!category && category!==byCode.get(code).category && ![from,to].includes(code);
      el.classList.toggle('muted',dim);el.setAttribute('tabindex',dim?'-1':'0');
    });
    schedule();
  }
  const planLabel=planBtn.innerHTML;
  function changed(sync=true){
    pending++;route=[];planBtn.innerHTML=planLabel;
    if(sync) for(const key of ['from','to'])inputs[key].value=byCode.get(endpoints[key])?.name||'';
    refresh();
  }
  function choose(key,code,focus=true){
    if(!byCode.has(code))return;
    endpoints[key]=code;changed();
    if(focus)fit(coords());
    panel.scrollTop=0;
  }
  function pickNode(code){
    if(endpoints.from && endpoints.to)endpoints.to=null;
    else if(endpoints.from && endpoints.from!==code){choose('to',code);return;}
    if(code===endpoints.to){toast('起点与终点不能相同');return;}
    choose('from',code,false);
  }
  function switchMode(next){
    mode=next;
    root.querySelectorAll('.map-mode').forEach(btn=>btn.classList.toggle('is-active',btn.dataset.mode===mode));refresh();
  }
  root.querySelectorAll('.map-mode').forEach(btn=>btn.onclick=()=>switchMode(btn.dataset.mode));
  function destination(code){
    switchMode('pick');choose('to',code);
    if(endpoints.from)planBtn.click();
  }
  root.querySelectorAll('.strategy').forEach(btn=>btn.onclick=()=>{
    strategy=btn.dataset.s;
    root.querySelectorAll('.strategy').forEach(el=>el.classList.toggle('is-active',el===btn));
    changed(false);planBtn.click();
  });
  $('#swapBtn').onclick=()=>{
    [endpoints.from,endpoints.to]=[endpoints.to,endpoints.from];
    [inputs.from.value,inputs.to.value]=[inputs.to.value,inputs.from.value];
    changed(false);
  };
  $('#clearBtn').onclick=()=>{endpoints.from=endpoints.to=null;setCategory('');changed();reset();};
  for(const [which,input] of Object.entries(inputs)){
    let dropdown,version=0;
    function close(){version++;dropdown?.remove();dropdown=null;}
    const search=debounce(async()=>{
      const kw=input.value.trim(), token=version;
      if(!kw||document.activeElement!==input)return;
      const local=buildings.filter(b=>[b.name,b.alias,b.keywords].some(text=>text?.toLowerCase().includes(kw.toLowerCase())));
      const response=await get(`/campus/search?q=${encodeURIComponent(kw)}`).catch(()=>null);
      const matches=[...new Map([...local,...(response?.results||[])].map(b=>[b.code,b])).values()]
        .sort((a,b)=>Number(b.name===kw)-Number(a.name===kw)).slice(0,8);
      if(version!==token||document.activeElement!==input)return;
      dropdown=h('div',{class:'search-pop'});
      dropdown.innerHTML=matches.map(b=>`<button data-c="${esc(b.code)}"><span class="node-chip-sm" style="color:${PALETTE[b.category].ink};background:${PALETTE[b.category].soft}">${esc(CAT_LABEL[b.category])}</span>${esc(b.name)}</button>`).join('')||'<span>没有找到该场所</span>';
      input.parentElement.append(dropdown);
      dropdown.onpointerdown=e=>e.preventDefault();
      dropdown.querySelectorAll('button').forEach(b=>b.onclick=()=>{choose(which,b.dataset.c);close();input.blur();});
    },180);
    input.oninput=()=>{close();endpoints[which]=buildings.find(b=>b.name===input.value.trim())?.code||null;changed(false);search();};
    input.onblur=close;
    input.onkeydown=e=>{if(e.key==='Escape')close();if(e.key==='Enter')dropdown?.querySelector('button')?.click();};
  }
  // 合并同一路名的连续路段，逐段显示方向和距离。
  function showResult(r){
    const legs=[];
    r.steps.slice(1).forEach((s,i)=>{
      const name=s.road || (i===0 && s.leg<5 && r.steps[2]?.road) || (s.code===endpoints.to?`抵达${r.to}`:'前往路口');
      const last=legs.at(-1),meters=s.arrive-r.steps[i].arrive;
      if(last?.name===name && last.bearing===s.bearing)last.meters+=meters;
      else legs.push({name,bearing:s.bearing,meters});
    });
    result.innerHTML=`<div class="result-summary"><b>${r.minutes} 分钟</b><span>约 ${r.distance} 米</span><em>${strategies[strategy]}</em></div>
      <ol><li><strong>${esc(r.from)}</strong><span>出发</span></li>${legs.map(l=>`<li><strong>${esc(l.name)}</strong><span>向${esc(l.bearing)} · ${l.meters} 米</span></li>`).join('')}</ol>
      <small>步行时间为估算值，请以现场道路为准。</small>`;
    panel.scrollTop=0;
  }
  planBtn.onclick=async()=>{
    const token=++pending;
    planBtn.disabled=true;planBtn.textContent='规划中…';
    try{
      const r=await plan({...endpoints,strategy});
      if(token!==pending||!root.isConnected)return;
      if(!r.found){toast(r.message||'没有找到可行路线','error');return;}
      route=r.path;showResult(r);fit(route);
    }catch(e){if(token===pending)toast(e.message,'error');}
    finally{if(token===pending){planBtn.innerHTML=planLabel;refresh();}}
  };
  const cats=$('#catFilter');
  cats.innerHTML=['',...Object.keys(categories)].map(k=>`<button class="cat-pill" data-cat="${k}">${k?`<i style="background:${PALETTE[k].ink}"></i>${CAT_LABEL[k]}`:'全部'}</button>`).join('');
  function setCategory(k){
    category=k;
    cats.querySelectorAll('button').forEach(b=>b.classList.toggle('is-active',b.dataset.cat===k));
    const list=$('.category-list');list.replaceChildren();
    if(k){
      const places=buildings.filter(b=>b.category===k);
      for(const p of places) list.append(h('button',{class:'place-link',text:p.name,onclick:()=>{fit([p.code]);if(mode==='browse')openNodeDetail(p.code);else pickNode(p.code);}}));
      if(places.length)fit(places.map(b=>b.code));
    }else if(coords().length)fit(coords());else reset();
    refresh();
  }
  cats.querySelectorAll('button').forEach(btn=>btn.onclick=()=>setCategory(btn.dataset.cat));
  function popular(destinations=[]){
    const codes=new Set([...destinations.map(d=>d.code),'bld-library','bld-admin','track','plz-yiwen','canteen-south','life-hall']);
    const hot=$('#hotDest');hot.replaceChildren();
    [...codes].slice(0,5).forEach(code=>{
      const b=byCode.get(code);if(!b)return;
      const p=PALETTE[b.category];
      hot.append(h('button',{class:'hot-dest',dataset:{c:code},html:`<i style="background:${p.soft};color:${p.ink}">${icon(p.symbol,16)}</i><b>${esc(b.name)}</b><span>${CAT_LABEL[b.category]}</span>${icon('chevronRight',14)}`,onclick:()=>destination(code)}));
    });
  }
  setCategory('');popular();
  get('/campus/hot-destinations').then(r=>popular(r.destinations)).catch(()=>{});
  return {cleanup(){observer.disconnect();cancelAnimationFrame(frame);pending++;}};
}
