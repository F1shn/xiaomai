/** 龙湖校区步行地图。底图和路线共用原图坐标；缩放时只改视口和标注。 */
import { esc, icon } from './core.js';
import { PIXELS_PER_UNIT as K } from './campus-data.js';

export const PALETTE = Object.fromEntries(Object.entries({
  gate: ['#076c67','#def4ed','mapPin'], teach: ['#4667bc','#e5ecff','cap'],
  lib: ['#9c5223','#ffecd2','book'], lab: ['#167b8c','#e1f5fc','layers'],
  dorm: ['#536e9d','#e1ebfc','home2'], dining: ['#c75233','#ffe5d6','dining'],
  sport: ['#157963','#d9f8ef','pulse'], admin: ['#894d33','#ffebda','building'],
  service: ['#7c55ae','#f0e7fc','grid'], scenic: ['#347849','#dcf5d2','tree'],
}).map(([k,[ink,soft,symbol]]) => [k,{ink,soft,symbol}]));

export const xy = n => [n.x * K, n.y * K].map(v => Math.round(v*100)/100);
const repeat = (n,fn) => Array.from({ length:n },(_,i) => fn(i)).join('');
const group = (x,y,content,extra='') => `<g transform="translate(${x} ${y}) ${extra}">${content}</g>`;
const rect = (x,y,w,h,fill,r=0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const path = (d,fill,stroke='none',w=1) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const use = (id,x,y,s=1) => `<use href="#${id}" transform="translate(${x} ${y}) scale(${s})"/>`;
const defs = `<defs>
  <linearGradient id="lake" x2="0" y2="1">
    <stop stop-color="#a3d3ea"/><stop offset="1" stop-color="#8fc5e2"/>
  </linearGradient>
  ${['#b0d8c4','#c6e2cf','#aad4c4','#d0e3bd','#ccddca','#9bcbbf'].map((fill,i)=>`
    <g id="tree${i}"><circle r="5.5" fill="${fill}" fill-opacity=".78"/></g>`).join('')}
  <g id="court">${rect(0,0,40,24,'#82b7ac',2)}${rect(1,1,38,22,'#92c7be',1)}
    <path d="M2 2h36v20H2zM20 2v20M2 8h6v8H2m36-8h-6v8h6M2 4a8 8 0 0 1 0 16m36 0a8 8 0 0 1 0-16" fill="none" stroke="#faffda" stroke-width=".8"/><circle cx="20" cy="12" r="3.5" fill="none" stroke="white"/></g>
  </defs>`;

function forest(seed,x,y,w,h,n,types = [0,0,1,2,1,3]) {
  const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  return repeat(n, () => use('tree'+types[Math.floor(rnd()*types.length)],Math.round(x+rnd()*w),Math.round(y+rnd()*h),(.48+rnd()*.66).toFixed(2)));
}

// 以湖岸折线为控制点，留出自立桥和自强桥通行位置。
const lakes = {
  yiwen: 'M309 643H384Q398 644 399 657V675Q399 686 385 686H310Q297 686 297 676V656Q297 643 309 643Z',
  xi: 'M183 858Q139 856 138 888L137 934Q137 966 167 1006L196 998L182 956Q179 942 190 923L192 864Z',
  xiangdao: 'M435 686L517 709Q543 725 535 786L530 830L528 767Q525 753 508 744L432 695Z',
  wuming: 'M217 879Q221 865 238 873L278 886L487 885Q507 882 523 852L518 916Q492 930 448 933L359 946L300 926L259 926Q244 896 217 905Z M219 913Q248 901 260 939Q245 936 219 913Z',
  yinghua: 'M182 1047L208 1039L225 1101L190 1097Q179 1089 182 1047Z',
};
function waterLayer(waters) {
  return waters.map(w=>{
    const id = w.code.slice(5), d = lakes[id];
    if(!d) return '';
    const [x,y]=xy(w);
    const angles={xi:90,xiangdao:25,yinghua:80};
    return path(d,'url(#lake)','#ffffff',6)+path(d,'url(#lake)','#88bddc',1.6)+
      group(x,y+3,`<text class="lake-label" text-anchor="middle">${esc(w.name)}</text>`,`rotate(${angles[id]||0})`);
  }).join('');
}

function landscape() {
  const patches = [[54,82,518,112],[64,217,199,171],[282,217,280,172],[59,410,130,104],[214,411,188,92],[430,408,128,94],
    [56,580,132,82],[212,524,193,86],[433,525,110,86],[208,632,196,60],[431,635,113,55],[208,710,197,71],
    [209,801,202,53],[260,972,144,86],[431,965,77,88],[284,1084,117,59]];
  return rect(-450,-350,1600,2060,'#dfede6')+
    path('M-100 7L623 10 552 850 705 850 706 1103 561 1115 535 1152 212 1270 12 1254 0 260Z','#eff1eb')+
    patches.map(([x,y,w,h])=>rect(x,y,w,h,'#dfede6',9)).join('')+
    path('M34 1163L156 1163 163 1124 230 1123 254 1199 207 1217 159 1253H36Z M97 865L200 839 204 942 264 1124H109Z M218 857L520 871 507 938 278 944Z M429 683L538 718 526 881 425 866Z','#d2ebdc')+
    path('M275 542L397 542V591H275Z M214 650H394V675H214Z M73 119H569V131H73Z M93 570H185V659H178V579H93Z','#fffefa')+
    [[1,2,14,600,34,175],[2,-8,76,21,1144,156],[3,620,110,87,717,357],[4,570,429,90,371,122],[5,577,1044,104,230,99],
      [6,300,1199,394,110,125],[7,67,576,126,43,31],[8,120,429,59,51,19],[9,369,526,32,77,21],[10,60,75,354,126,49],
      [11,440,72,144,127,30],[12,279,222,119,168,32],[13,433,413,119,85,28],[14,215,524,31,83,12],[15,223,633,65,57,15],
      [16,431,635,105,51,15],[17,295,708,55,68,16],[18,55,692,139,79,47],[19,60,806,122,33,26],[20,217,804,186,33,21],
      [21,306,858,90,12,10],[22,218,966,174,88,56],[23,253,1090,142,65,46],[24,431,964,82,90,45],[25,437,1081,72,51,21],
      [26,600,871,92,143,38],[27,428,711,47,38,13],[28,316,411,74,82,19],[29,253,79,154,114,22],[30,434,546,46,50,19],
      [31,98,1146,82,53,15],[32,120,1037,37,88,25],[33,315,935,68,10,13],[34,550,1037,137,65,32],
      [35,-110,-100,100,1550,234],[36,706,0,138,1372,307],[37,9,1274,693,120,196]].map(p=>forest(...p)).join('')+
    forest(45,159,1024,67,84,39,[0,4,4])+forest(27,122,860,17,112,19,[0,5,2])+forest(96,247,915,19,16,6,[3,0]);
}

function roadsLayer(roads,junctions,buildings) {
  const nodes=new Map(junctions.map(j=>[j.code,xy(j)]));
  const segments=roads.map(r=>{
    const [x,y]=nodes.get(r.a),[u,v]=nodes.get(r.b);
    return {d:`M${x} ${y}L${u} ${v}`,w:({path:6,road:10,main:15})[r.kind],kind:r.kind};
  });
  const lanes=buildings.map(b=>(b.access||[]).map(a=>`M${xy(b)}L${nodes.get(a)}`).join('')).join('');
  const names = [['六合路',310,59],['创业路',169,206],['恩师路',353,307],['朴实路',268,400],['朴实路',489,400],['明德北道',369,513],['升达大道',128,567],['明德南道',354,623],['更生路',303,790],['力行路',351,1071],['自力路',418,455,90],['自力路',418,1029,90],['勤俭路',201,709,90],['文昌路',28,330,90],['紫荆山南路',590,547,94],['紫荆山南路',568,832,94],['升达东路',552,709,94],['文昌路',28,705,90],['南环路',321,1190,-18]];
  return `<g stroke-linecap="round">${path(lanes,'none','#ffffff',4)}${segments.map(s=>path(s.d,'none','#d4dcd9',s.w+2)).join('')}
    ${segments.map(s=>`<path class="xm-road" d="${s.d}" stroke="#ffffff" stroke-width="${s.w}"/>`).join('')}
    ${segments.filter(s=>s.kind==='main').map(s=>`<path d="${s.d}" stroke="#ced5df" stroke-width="1.3" stroke-dasharray="4 6"/>`).join('')}
    ${names.map(([name,x,y,deg=0])=>group(x,y,`<text class="street-name" y="2.6" text-anchor="middle">${name}</text>`,`rotate(${deg})`)).join('')}
  </g>`;
}

// Draw footprints with a small extrusion while leaving the route and hit coordinates unchanged.
function house(w,h,theme='red',hall=false) {
  const [roof,wall] = ({
    red:['#ecdfd1','#c3b3a5'],blue:['#d2e0ed','#a4b7cd'],amber:['#f4e7c9','#d3bd99'],
    sage:['#c4e3de','#91bcb6'],lilac:['#dfddeb','#b7b4ca'],
  })[theme];
  const depth = Math.min(4,h*.18);
  const top = h-depth;
  const inset = Math.min(w,h)*.16;
  const roofline = hall
    ? `M0 0H${w}V${top*.79}H${w*.7}V${top}H${w*.3}V${top*.79}H0Z`
    : `M0 0H${w}V${top}H0Z`;
  return `<g stroke-linejoin="round">
    ${group(1,depth+1,path(roofline,'#46657826'))}
    ${group(0,depth,path(roofline,wall,wall,1))}
    ${path(roofline,roof,wall,1)}
    ${rect(inset,inset,w-2*inset,top*.79-2*inset,'#ffffff4d',1)}
    ${hall ? rect(w*.35,top*.64,w*.30,top*.31,'#ffffffa1',1) : ''}
  </g>`;
}
function stadium(w,h){
  return group(w/2,h/2,`${repeat(5,i=>`<rect x="${-w/2+i*3}" y="${-h/2+i*3}" width="${w-6*i}" height="${h-6*i}" rx="${(w-6*i)*.46}" fill="${i===4?'#a7d4b8':'#db9d8d'}" stroke="#fff6d8" stroke-width="1"/>`)}
    <g transform="scale(${w/124} ${h/167})">${repeat(5,i=>rect(-31,-51+i*21,62,10.5,'#b1ddbe'))}
      <path stroke="#fffde4" fill="none" d="M-31-51h62V51H-31Z M-21-51v17h42v-17M-21 51V34h42v17M-31 0h62"/><circle fill="none" stroke="white" r="10"/>
      ${rect(-63,-32,7,66,'#fff8dc',2)}${rect(56,-32,7,66,'#fff8dc',2)}</g>`);
}
function model(b,w,h) {
  const k=b.code;
  if(k==='track'||k==='track-south') return stadium(w,h);
  if(k.startsWith('court')){
    const nx=k==='court'?1:2, ny=k==='court'?5:k==='court-south'?1:2;
    return repeat(nx*ny,i=>use('court',w/nx*(i%nx)+2,Math.floor(i/nx)*h/ny+2,Math.min((w/nx-4)/40,(h/ny-3)/24)));
  }
  if(k.startsWith('wood-')) return forest(6,6,8,w-12,h-13,Math.floor(w*h/106),({'wood-xuesong':[5,5,2], 'wood-yinxing':[1,3,3],'wood-pine':[5,2], 'wood-paotong':[0,1,4]})[k]);
  if(k.startsWith('bridge-')) return `${rect(0,0,w,h,'#ffecd4',2)}${repeat(2,i=>rect(i*(w-3),0,3,h,'#b0916c',1))}${repeat(6,i=>rect(3,i*h/6+2,w-6,1,'#e0ccab'))}`;
  if(k.startsWith('gate-')) return group(w/2,h/2,`<path d="M-14 6V-5H14V6" fill="none" stroke="#527b9a" stroke-width="4"/>`);
  if(k==='plz-yiwen'||k==='memorial') return group(w/2,h/2,`<circle r="${h*.48}" fill="#e5dfd0" stroke="#cfc1ac" stroke-width="2"/>
    <circle r="${h*.32}" fill="none" stroke="#fff8dd" stroke-width="3"/><circle r="${h*.18}" fill="#76c4b8"/>`);
  if(k.startsWith('dorm-')) {
    const nx = k==='dorm-north'?2:k==='dorm-south2'?4:1, ny=k==='dorm-north'?3:k==='dorm-south'?5:k==='dorm-south2'?1:2;
    return group(w/2,h/2,repeat(nx*ny,i=>group(-w/2+(i%nx)*w/nx+4,-h/2+Math.floor(i/nx)*h/ny,house(w/nx-8,h/ny-6,'blue'))),k==='dorm-south2'?'rotate(-18)':'');
  }
  if (k==='bld-teach'||k==='bld-teach-east') return repeat(2,i=>group(i*(w/2+2),7,house(w/2-6,h-13)));
  if (k==='bld-admin') return house(w,h,'red',true);
  const color=({sport:'sage',lib:'red',teach:'red',dining:'amber',admin:'red',service:'lilac',lab:'sage',scenic:'amber'})[b.category]||'red';
  return house(w,h,color,b.category==='lib'||k==='bld-zonghe'||k==='bld-training')+
    (k==='clinic'?path(`M${w/2-2} 2h4v4h4v4h-4v4h-4v-4h-4V6h4Z`,'#eb5841','#fff',1.4):'');
}

function building(b){
  const [x,y]=xy(b), w=Math.round(b.w*K),h=Math.round(b.h*K);
  return `<g class="xm-bld" data-code="${esc(b.code)}" tabindex="0" role="button" aria-label="${esc(b.name)}" transform="translate(${x-w/2} ${y-h/2})">
    <title>${esc(b.name)}</title>${rect(0,0,w,h,'transparent')}${model(b,w,h)}</g>`;
}
export function renderMap({junctions,roads,waters,buildings}) {
  return `<svg class="xm-map__svg" viewBox="0 0 697 1281" width="697" height="1281" aria-label="龙湖校区示意图" xmlns="http://www.w3.org/2000/svg">
    ${defs}<g class="xm-base">${landscape()}${waterLayer(waters)}${roadsLayer(roads,junctions,buildings)}</g>
    ${buildings.map(building).join('')}<g class="xm-overlay"></g></svg>`;
}

const shortNames = {'dorm-north':'北区宿舍','dorm-east':'东区宿舍','dorm-south':'南区宿舍',incubator:'创业孵化园','bld-teach':'教学 1–4 号楼','dorm-central':'7–13 号宿舍','dorm-43':'43 号宿舍','express':'快递中心','bld-newlib':'新图书馆'};
const important = ['bld-admin','bld-library','track','plz-yiwen','gate-west','gate-north','gate-east','gate-south','wood-yinxing','dorm-north','bld-newlib','bld-training','bld-zonghe','canteen-south','bld-daorong','track-south','gym','wood-xuesong','clinic','dorm-east','bld-teach','canteen-north','bld-yiwen'];
export function mapLabels(buildings) {
  const priority = b => {const index=important.indexOf(b.code);return index<0?100:index;};
  return [...buildings].sort((a,b)=>priority(a)-priority(b)).map(b=>{
    const {ink,symbol}=PALETTE[b.category];
    return `<button class="poi" data-place="${esc(b.code)}" style="--poi:${ink}" tabindex="-1" title="${esc(b.name)}">${icon(symbol,14)}${esc(shortNames[b.code]||b.name)}</button>`;
  }).join('');
}
export function mapRoute(route,byCode) {
  if(route.length<2) return '';
  const d='M'+route.map(c=>xy(byCode.get(c)).join(' ')).join(' L');
  return `<g class="xm-route" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <path d="${d}" stroke="white" stroke-width="9"/><path class="xm-route__line" d="${d}" stroke="#1664ed" stroke-width="5.5"/>
    <path class="xm-route__dash" d="${d}" stroke="#ffffffcf" stroke-width="1.7" stroke-dasharray="2 10"/></g>`;
}
