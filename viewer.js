import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
const $=id=>document.getElementById(id);
const embedded = window.self !== window.top;
// The local overview resizes its own frames. WordPress supplies fixed-height embeds.
let localOverview=false;
if(embedded){
 try{localOverview=window.parent.location.origin===location.origin;}catch{/* Cross-origin WordPress page. */}
}
document.documentElement.classList.toggle('embedded',embedded && !localOverview);
const groups={1:['long-eaton'],2:['sawley','shardlow'],3:['twyford'],4:['stapenhill','winshill'],5:['clifton','ratcliffe'],6:['repton'],7:['chellaston-hill'],8:['castle-donington'],9:['horninglow'],11:['stanton-bridge'],12:['beeston']};
const names={'long-eaton':'Long Eaton',sawley:'Sawley',shardlow:'Shardlow',twyford:'Twyford',stapenhill:'Stapenhill',winshill:'Winshill',clifton:'Clifton',ratcliffe:'Ratcliffe-on-Soar',repton:'Repton','chellaston-hill':'Chellaston Hill','castle-donington':'Castle Donington',horninglow:'Horninglow',foremark:'Foremark','stanton-bridge':'Stanton by Bridge / Swarkestone',beeston:'Beeston','nottingham-crossings':'Wilford / West Bridgford'};
const boundaryData=fetch('data/admin-boundaries.json?v=20260925-alignment').then(r=>{if(!r.ok)throw Error('Boundary data unavailable');return r.json();});
const query=new URLSearchParams(location.search),group=groups[query.get('group')]||groups[1];
let data,terrain,root,palaeoGroup,waterGroup,boundaryGroup,boundaryLabel,sectionGroup,currentProfile,customStart,drawMode=false,loadToken=0,active=false,visible=true;
const scene=new THREE.Scene();scene.background=new THREE.Color('#f7f3f3');
const camera=new THREE.PerspectiveCamera(38,1,1,30000);camera.position.set(2700,2600,3500);
let renderer;
try{renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});}catch(error){$('status').textContent='3D rendering is unavailable in this browser. Please try a browser with WebGL enabled.';throw error;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.outputColorSpace=THREE.SRGBColorSpace;$('scene').appendChild(renderer.domElement);
const controls=new OrbitControls(camera,renderer.domElement);controls.enabled=false;renderer.domElement.style.touchAction='pan-y';controls.enableDamping=false;controls.maxPolarAngle=Math.PI*.49;controls.minDistance=150;controls.maxDistance=11000;controls.addEventListener('change',render);
scene.add(new THREE.HemisphereLight(0xffffff,0x657267,2.1));const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(-2000,5000,-3000);scene.add(sun);
// Keep type at a readable screen size even when a narrow column needs a wider view.
let mapLabels=[];
function placeLabels(){
 const width=renderer.domElement.clientWidth, height=renderer.domElement.clientHeight;
 if(!width||!height)return;
 camera.updateMatrixWorld();
 const pxToWorld=2/(height*camera.projectionMatrix.elements[5]);
 const occupied=[];
 // Reserve the two section ends first. Place names can shift to avoid them,
 // while the geographic points and the section geometry stay fixed.
 const priority=s=>s.userData.endpoint?0:s.userData.small?3:s===boundaryLabel?2:1;
 for(const sprite of [...mapLabels].sort((a,b)=>priority(a)-priority(b))){
   if(!sprite.parent.visible)continue;
   const {aspect,small,endpoint}=sprite.userData;
   const size=small?16:Math.min(29,Math.max(21,height*.066));
   const h=Math.min(size,(width-14)/aspect),w=h*aspect;
   sprite.scale.set(w*pxToWorld,h*pxToWorld,1);
   const pos=sprite.position.clone().project(camera);
   const x=(pos.x+1)*width/2,y=(1-pos.y)*height/2;
   if(pos.z>1||pos.z< -1||x<0||x>width||y<0||y>height){
     sprite.visible=false;
     continue;
   }
   sprite.visible=true;
   const left=THREE.MathUtils.clamp(x-w/2,4,width-w-4);
   const top=y-(small?h/2:h);
   const choices=[[left,top]];
   if(endpoint)choices.push([x-w-2,top],[x+2,top]);
   if(sprite===boundaryLabel)choices.push([left,y+3]);
   for(const r of occupied){
     choices.push([left,r.top-h-3],[left,r.bottom+3]);
     if(endpoint)choices.push([r.left-w-2,top],[r.right+2,top]);
   }
   let best,bestDistance=Infinity;
   for(const [l,t] of choices){
     if(l<0||l+w>width||t<0||t+h>height)continue;
     if(occupied.some(r=>l<r.right+1&&l+w>r.left-1&&t<r.bottom+1&&t+h>r.top-1))continue;
     const distance=Math.hypot(l-left,t-top);
     if(distance<bestDistance){best={left:l,top:t,right:l+w,bottom:t+h};bestDistance=distance;}
   }
   // Avoid placing a point label far from the feature it identifies.
   if(!best||bestDistance>(small?18:sprite===boundaryLabel?56:38))best={left,top,right:left+w,bottom:top+h};
   sprite.center.set((x-best.left)/w,(best.bottom-y)/h);
   occupied.push(best);
 }
}
function render(){
 if(!visible)return;
 placeLabels();
 renderer.render(scene,camera);
}
new ResizeObserver(([entry])=>{
 const {width,height}=entry.contentRect;
 if(!width||!height)return;
 renderer.setSize(width,height,false);
 camera.aspect=width/height;
 camera.zoom=Math.min(1,camera.aspect/1.29);
 camera.updateProjectionMatrix();
 render();
}).observe($('scene'));
new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible)render();}).observe($('scene'));
const ex=()=>Number($('exaggeration').value);
function elevation(x,y){const g=data.grid;const col=(x-g.west)/g.stepM,row=(g.north-y)/g.stepM;if(col<0||row<0||col>g.cols-1||row>g.rows-1)return NaN;const c=Math.min(g.cols-2,Math.floor(col)),r=Math.min(g.rows-2,Math.floor(row)),u=col-c,v=row-r;const z=(rr,cc)=>g.elevationCm[rr*g.cols+cc]/100;return (1-v)*((1-u)*z(r,c)+u*z(r,c+1))+v*((1-u)*z(r+1,c)+u*z(r+1,c+1));}
function world(x,y,raise=1.2){const b=data.bounds,z=elevation(x,y);return new THREE.Vector3(x-(b[0]+b[2])/2,(z-data.stats.minM)*ex()+raise,(b[1]+b[3])/2-y);}
function dispose(obj){obj.traverse(o=>{o.geometry?.dispose();if(o.material){for(const m of [].concat(o.material)){m.map?.dispose();m.dispose();}}});}
function mapLabel(text,color,small){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const font=(small?'650 30px':'500 28px')+' "Albert Sans", sans-serif';
 ctx.font=font;
 canvas.width=Math.ceil(ctx.measureText(text).width)+(small?20:30);
 canvas.height=small?46:56;
 ctx.fillStyle=small && color==='#a13f63'?'#933759':'#fcf9f9f5';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle=small && color==='#a13f63'?'#ffffff':color;
 ctx.font=font;ctx.textAlign='center';ctx.fillText(text,canvas.width/2,canvas.height/2+10);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,depthWrite:false,sizeAttenuation:false,toneMapped:false}));
 sprite.userData={aspect:canvas.width/canvas.height,small,endpoint:text==='A'||text==='B'};
 sprite.center.set(.5,small ? .5 : 0);
 sprite.renderOrder=sprite.userData.endpoint?12:small?7:10;
 mapLabels.push(sprite);
 return sprite;
}
function label(text,color='#3b2b27'){return mapLabel(text,color,true);}
function landmarkLabel(text,color='#933759'){return mapLabel(text,color,false);}
// Locate the landmark on the actual section geometry, including user-drawn sections.
function landmarkDistance(p, point=data.anchor){
 const path=p.path||[p.start,p.end];let travelled=0,best=null;
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);if(!length)continue;
  const t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(length*length)));
  const offset=Math.hypot(point[0]-a[0]-t*dx,point[1]-a[1]-t*dy);
  if(!best||offset<best.offset)best={offset,distance:travelled+t*length};travelled+=length;
 }
 return best&&best.offset<=10?best.distance:null;
}
function escapeXml(text){return text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));}
function draped(lines,color,width=1){const group=new THREE.Group();for(const coords of lines){const points=[];for(let i=0;i<coords.length-1;i++){const a=coords[i],b=coords[i+1],steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/10));for(let j=0;j<=steps;j++){const u=j/steps,x=a[0]+(b[0]-a[0])*u,y=a[1]+(b[1]-a[1])*u,p=world(x,y,2);if(Number.isFinite(p.y))points.push(p);}}if(points.length>1)group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color,linewidth:width,depthTest:false,transparent:true,opacity:.95})));}return group;}
function buildBoundary(){
 boundaryLabel=null;boundaryGroup=new THREE.Group();root.add(boundaryGroup);const boundary=data.adminBoundary;if(!boundary)return;
 for(const coords of boundary.lines){
  const points=[];
  for(let i=1;i<coords.length;i++){
   const a=coords[i-1],b=coords[i],steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/10));
   for(let j=0;j<=steps;j++){const u=j/steps,p=world(a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,5);if(Number.isFinite(p.y))points.push(p);}
  }
  const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineDashedMaterial({color:'#584285',dashSize:30,gapSize:20,depthTest:false}));line.computeLineDistances();boundaryGroup.add(line);
 }
 const title=landmarkLabel(boundary.name+' · civil parish (2025)','#584285');boundaryLabel=title;title.position.copy(world(...boundary.labelPoint,65));boundaryGroup.add(title);
 boundaryGroup.visible=$('boundary').checked;
}
function build(){
 if(root){scene.remove(root);dispose(root);}mapLabels=[];sectionGroup=null;root=new THREE.Group();scene.add(root);
 const g=data.grid,geo=new THREE.BufferGeometry(),pos=new Float32Array(g.rows*g.cols*3),colors=new Float32Array(pos.length),index=[];
 const low=new THREE.Color('#9cae94'),high=new THREE.Color('#e5d8b0'),range=data.stats.maxM-data.stats.minM;
 for(let r=0;r<g.rows;r++)for(let c=0;c<g.cols;c++){const i=r*g.cols+c,z=g.elevationCm[i]/100,p=world(g.west+c*10,g.north-r*10,0);pos.set(p.toArray(),i*3);const color=low.clone().lerp(high,(z-data.stats.minM)/range);colors.set([color.r,color.g,color.b],i*3);if(r<g.rows-1&&c<g.cols-1){const a=i,b=i+1,d=i+g.cols,e=d+1;index.push(a,d,b,b,d,e);}}
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('color',new THREE.BufferAttribute(colors,3));geo.setIndex(index);geo.computeVertexNormals();
 terrain=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,side:THREE.DoubleSide,wireframe:$('wire').checked}));root.add(terrain);
 palaeoGroup=draped(data.palaeo.flatMap(f=>f.lines),'#c16925');palaeoGroup.visible=$('palaeo').checked;root.add(palaeoGroup);
 waterGroup=draped(data.modernWater.flatMap(f=>f.lines),'#187eab');waterGroup.visible=$('water').checked;root.add(waterGroup);
 const marker=new THREE.Mesh(new THREE.SphereGeometry(14,16,12),new THREE.MeshBasicMaterial({color:'#a13f63',depthTest:false}));marker.position.copy(world(...data.anchor,15));root.add(marker);
 const ring=Array.from({length:65},(_,i)=>[data.anchor[0]+50*Math.cos(i*Math.PI/32),data.anchor[1]+50*Math.sin(i*Math.PI/32)]);root.add(draped([ring],'#a13f63'));
 const stem=new THREE.Line(new THREE.BufferGeometry().setFromPoints([world(...data.anchor,15),world(...data.anchor,125)]),new THREE.LineBasicMaterial({color:'#a13f63',depthTest:false}));root.add(stem);
 const nameLabel=landmarkLabel(data.anchorName);nameLabel.position.copy(world(...data.anchor,125));root.add(nameLabel);

 // Additional documented features keep the village reference point intact.
 for(const ref of data.referencePoints||[]){
  const pt=ref.coordinates,color='#a13f63';
  const dot=new THREE.Mesh(new THREE.SphereGeometry(12,16,12),new THREE.MeshBasicMaterial({color,depthTest:false}));dot.position.copy(world(...pt,15));root.add(dot);
  const leader=new THREE.Line(new THREE.BufferGeometry().setFromPoints([world(...pt,15),world(...pt,160)]),new THREE.LineBasicMaterial({color,depthTest:false}));root.add(leader);
  const title=landmarkLabel(ref.name,color);title.position.copy(world(...pt,160));root.add(title);
 }
 const grid=new THREE.GridHelper(3000,6,0x879b91,0xbac7bd);grid.position.y=-8;root.add(grid);
 buildBoundary();
 const north=label('N ↑');north.position.set(0,40,-1710);root.add(north);
 drawSection();render();
}
function reset(plan=false){camera.up.set(0,1,0);controls.target.set(0,(data.stats.maxM-data.stats.minM)*ex()/3,0);if(plan)camera.position.set(0,5100,.01);else camera.position.set(2700,2600,3500);controls.update();render();}
function drawSection(){if(sectionGroup){mapLabels=mapLabels.filter(sprite=>sprite.parent!==sectionGroup);root.remove(sectionGroup);dispose(sectionGroup);}if(!currentProfile)return;sectionGroup=draped([currentProfile.path||[currentProfile.start,currentProfile.end]],'#a13f63');sectionGroup.visible=$('section').checked;for(const [txt,pt] of [['A',currentProfile.start],['B',currentProfile.end]]){const l=label(txt,'#a13f63');l.position.copy(world(...pt,45));sectionGroup.add(l);}root.add(sectionGroup);}
// Render in CSS pixels so axis labels stay legible at the article's column width.
function renderProfile(p){
 const chart=$('chart'),width=chart.clientWidth,height=chart.clientHeight;
 if(!width||!height)return;
 const z=p.elevationM,ds=p.distanceM,len=ds.at(-1);
 const lo=Math.floor(Math.min(...z)/2)*2,hi=Math.max(lo+2,Math.ceil(Math.max(...z)/2)*2);
 const left=43,right=width-5,top=25,bottom=height-22;
 const x=d=>left+d/len*(right-left),y=v=>bottom-(v-lo)/(hi-lo)*(bottom-top);
 const svg=[];
 chart.setAttribute('viewBox',`0 0 ${width} ${height}`);
 chart.setAttribute('aria-label',`Elevation profile, ${p.label}, ${len.toFixed(0)} m. Elevation from ${Math.min(...z).toFixed(1)} to ${Math.max(...z).toFixed(1)} m OD.`);
 for(let i=0;i<=4;i++){
   const v=lo+(hi-lo)*i/4;
   svg.push(`<line class="gridline" x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left-7}" y="${y(v)+4}" text-anchor="end">${v.toFixed(1)}</text>`);
 }
 const path=z.map((v,i)=>`${i?'L':'M'}${x(ds[i]).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
 svg.push(`<path class="area" d="${path} L${right},${bottom} L${left},${bottom} Z"/><path class="trace" d="${path}"/>
 <text x="2" y="13">m OD</text><text x="${left}" y="${height-4}">A · 0 m</text>
 <text x="${right}" y="${height-4}" text-anchor="end">B · ${len.toFixed(0)} m</text>`);
 const refs=[{name:data.anchorName,coordinates:data.anchor},...(data.referencePoints||[])];
 for(const ref of refs){
   const dist=landmarkDistance(p,ref.coordinates);
   if(dist===null)continue;
   const px=x(dist);
   svg.push(`<line x1="${px}" x2="${px}" y1="18" y2="${bottom}" stroke="#933759" stroke-dasharray="3 3"/>
   <text class="reference" x="${px}" y="13" text-anchor="middle">${escapeXml(ref.name)}</text>`);
 }
 chart.innerHTML=svg.join('');
 for(const label of chart.querySelectorAll('.reference')){
   const box=label.getBBox();
   const dx=Math.max(left-box.x,Math.min(0,right-box.x-box.width));
   label.setAttribute('transform',`translate(${dx} 0)`);
 }
}
new ResizeObserver(()=>{if(currentProfile)renderProfile(currentProfile);}).observe($('chart'));
function profileChart(p){
 currentProfile=p;
 const oldCustom=$('profile').querySelector('option[value="custom"]');
 if(p.custom){
   if(!oldCustom)$('profile').add(new Option('Custom A → B','custom'));
   $('profile').value='custom';
 }else{
   oldCustom?.remove();
   $('profile').value=String(data.profiles.indexOf(p));
 }
 renderProfile(p);
 const coord=pt=>pt.map(v=>v.toFixed(0)).join(', ');
 const source=p.custom?'10 m display grid, bilinear interpolation':'1 m raster sampled every 5 m';
 $('profileMeta').textContent=`${source} · A ${coord(p.start)} → B ${coord(p.end)} (BNG). Axes scale independently. Chart angle does not show slope.`;
 drawSection();render();
}
function updateDrawing(){
 $('custom').setAttribute('aria-pressed',String(drawMode));
 $('custom').querySelector('span').textContent=drawMode?(customStart?'Choose point B':'Choose point A'):'Draw a section';
 $('scene').classList.toggle('drawing',drawMode);
}
const types={0:'Unclassified',1:'Standing water',2:'Depression',3:'Crop / soil / moisture mark',4:'Vegetation',5:'Field boundary / hedge line',6:'Parish boundary',7:'Ridge and swale'};
function record(){const f=data.palaeo[Number($('record').value)];if(!f){$('recordInfo').textContent='No ADS feature intersects this crop. This is not evidence that no former channels existed.';return;}const p=f.properties;$('recordInfo').textContent=Object.entries(p).filter(([k,v])=>v!==''&&v!==null).map(([k,v])=>`${k}: ${v}`).join('\n')+'\nBlank date fields do not assign a medieval date.';}
async function load(id){const token=++loadToken;$('status').hidden=false;$('status').textContent='Loading local terrain data…';try{const response=await fetch(`data/${id}.json?v=20260925-alignment`);if(!response.ok)throw Error(`HTTP ${response.status}`);const next=await response.json();next.adminBoundary=(await boundaryData)[id]||null;if(token!==loadToken)return;data=next;currentProfile=data.profiles[0];customStart=null;drawMode=false;updateDrawing();for(const b of $('sites').children){b.classList.toggle('active',b.dataset.id===id);b.setAttribute('aria-pressed',String(b.dataset.id===id));}
 $('name').textContent=data.name;
 document.title=data.name+' · Middle Trent DTM';
 $('readout').textContent=matchMedia('(pointer: coarse)').matches?'Tap for elevation · 10 m grid':'Point for elevation · 10 m grid';
 $('areaTitle').textContent='Terrain around '+data.name;$('element').textContent=data.element;$('range').textContent=`${data.stats.minM.toFixed(1)}–${data.stats.maxM.toFixed(1)}`;
 $('landmark').textContent=[data.anchorName,...(data.referencePoints||[]).map(r=>r.name)].join(' · ');
 $('boundaryControl').hidden=!data.adminBoundary;$('boundaryCaption').hidden=!data.adminBoundary;$('boundaryCredit').hidden=!data.adminBoundary;
 $('boundaryCaption').textContent=data.adminBoundary?(data.adminBoundary.lines.length===0?'Terrain window lies inside the modern parish; boundary is outside this view.':data.adminBoundary.clipped?'Modern civil parish; boundary continues beyond this terrain window.':'Modern civil parish boundary (December 2025).'):'';
 $('anchor').textContent=`Marker: ${data.anchorName}, E ${data.anchor[0]}, N ${data.anchor[1]}. ${data.anchorNote} The magenta ring is the 50 m sampling radius.`;
 const st=data.stats;$('metrics').textContent=`50 m disk median: ${st.anchorDiskMedianM['50'].toFixed(2)} m OD. 300–700 m surrounding-ring median: ${st.ring300to700MedianM.toFixed(2)} m OD. Difference: ${st.disk50MinusRingM.toFixed(2)} m. This ring includes all modern landforms; it is not a mapped floodplain or flood-water reference. ${st.adsFeatures} ADS records intersect this crop; ${st.datedAdsFeatures} have non-empty date fields.`;
 $('profile').replaceChildren(...data.profiles.map((p,i)=>new Option(p.label,i)));$('record').replaceChildren(...data.palaeo.map((f,i)=>new Option(`${f.properties.layer} · ${f.properties.UNIQUE_ID} · ${types[f.properties.TYPE]||f.properties.TYPE}`,i)));record();build();profileChart(currentProfile);reset();enableModel(true);$('status').hidden=true;
 }catch(error){$('status').textContent=`Could not load terrain: ${error.message}. Serve this folder over HTTP (see README).`;}}
if(group.length>1)for(const id of group){const b=document.createElement('button');b.textContent=names[id];b.dataset.id=id;b.onclick=()=>load(id);$('sites').appendChild(b);}
$('explore').onclick=()=>{active=!active;controls.enabled=active;renderer.domElement.style.touchAction=active?'none':'pan-y';$('explore').setAttribute('aria-pressed',String(active));$('explore').querySelector('span').textContent=active?'Pause rotation & zoom':'Enable rotation & zoom';};
$('top').onclick=()=>reset(true);$('reset').onclick=()=>reset();$('exaggeration').onchange=()=>{$('scaleBadge').textContent=`3 × 3 km · ${ex()===1?'true vertical scale':'height exaggerated '+ex()+'×'}`;build();};$('wire').onchange=()=>{terrain.material.wireframe=$('wire').checked;render();};
for(const [id,which] of [['water',()=>waterGroup],['palaeo',()=>palaeoGroup],['section',()=>sectionGroup]])$(id).onchange=()=>{which().visible=$(id).checked;render();};
$('boundary').onchange=()=>{if(boundaryGroup)boundaryGroup.visible=$('boundary').checked;render();};
$('profile').onchange=()=>{if($('profile').value==='custom')return;drawMode=false;customStart=null;updateDrawing();profileChart(data.profiles[Number($('profile').value)]);};$('record').onchange=record;
$('custom').onclick=()=>{drawMode=!drawMode;customStart=null;updateDrawing();};
const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();function hit(event){const b=renderer.domElement.getBoundingClientRect();mouse.set((event.clientX-b.left)/b.width*2-1,-(event.clientY-b.top)/b.height*2+1);ray.setFromCamera(mouse,camera);const p=ray.intersectObject(terrain)[0]?.point;if(!p)return null;return [p.x+(data.bounds[0]+data.bounds[2])/2,(data.bounds[1]+data.bounds[3])/2-p.z];}
function inspectPoint(event){
 if(!data||!terrain)return;
 const p=hit(event);
 if(p)$('readout').textContent=`E ${p[0].toFixed(0)} · N ${p[1].toFixed(0)} · ${elevation(...p).toFixed(2)} m OD (interpolated)`;
}
renderer.domElement.addEventListener('pointermove',inspectPoint);
renderer.domElement.addEventListener('pointerdown',inspectPoint);
renderer.domElement.addEventListener('click',event=>{if(!drawMode)return;const p=hit(event);if(!p)return;if(!customStart){customStart=p;updateDrawing();return;}const start=customStart,end=p,length=Math.hypot(end[0]-start[0],end[1]-start[1]);if(length<10)return;const count=Math.ceil(length/10),ds=[],z=[];for(let i=0;i<=count;i++){const u=i/count;ds.push(length*u);z.push(elevation(start[0]+u*(end[0]-start[0]),start[1]+u*(end[1]-start[1])));}profileChart({custom:true,label:'Custom A → B',start,end,distanceM:ds,elevationM:z});drawMode=false;customStart=null;updateDrawing();});
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
$('image').onclick=()=>{
 render();
 const source=renderer.domElement;
 const out=document.createElement('canvas');
 out.width=Math.max(source.width,620);
 const mapHeight=Math.round(out.width*source.height/source.width);
 const lines=[
  [`Terrain around ${data.name}`,18],
  [`EA 1 m DTM / 10 m display · 500 m grid · vertical scale ${ex()}×`,15],
  ['Orange: undated ADS records © Steve Baker (2006). Blue: modern OSM watercourses.',13],
  ['No historic water level modelled.',13]
 ];
 if(data.adminBoundary && $('boundary').checked){
   lines.push(['Parish: ONS Dec 2025. OS & National Statistics data © Crown copyright and database right 2025.',12]);
 }
 out.height=mapHeight+26+lines.length*23;
 const c=out.getContext('2d');
 c.fillStyle='#e9e1e5';c.fillRect(0,0,out.width,out.height);
 c.drawImage(source,0,0,out.width,mapHeight);
 c.fillStyle='#3b2b27';
 lines.forEach(([text,size],i)=>{
   c.font=`${i?400:650} ${size}px "Albert Sans", sans-serif`;
   c.fillText(text,16,mapHeight+29+i*23,out.width-32);
 });
 out.toBlob(blob=>download(blob,`${data.id}-terrain-${ex()}x.png`));
};
// Load the typeface before measuring map labels. A failed font request uses the system fallback.
const modelControls=document.querySelectorAll('#sites button,.toolbar button,.toolbar select,.toolbar input,.layers input,.profile-panel button,.profile-panel select');
function enableModel(ready){for(const control of modelControls)control.disabled=!ready;}
enableModel(false);
const fontReady=document.fonts.load('500 14px "Albert Sans"').catch(()=>{});
Promise.race([fontReady,new Promise(resolve=>setTimeout(resolve,1200))]).then(()=>{
 load(group.includes(query.get('site'))?query.get('site'):group[0]);
});
new ResizeObserver(()=>{if(localOverview)window.parent.postMessage({kind:'terrain-viewer-height',height:Math.ceil(document.querySelector('main').getBoundingClientRect().height)+3},location.origin);}).observe(document.querySelector('main'));
