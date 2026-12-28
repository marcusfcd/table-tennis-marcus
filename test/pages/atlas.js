import * as THREE from 'three';import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {loadHumans,Human} from '../../client/human.js';import {assets} from '../../client/assets.js';import {SKINS,HAIRS} from '../../shared/data.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
(async()=>{await loadHumans(assets);const CW=170,CH=256,r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setSize(CW*2,CH*2);r.setClearColor(0,0);r.toneMapping=THREE.NoToneMapping;
const out=document.createElement('canvas');out.width=CW*12;out.height=CH*3;const x=out.getContext('2d');document.body.append(out);
const s=new THREE.Scene();s.environment=new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(),.04).texture;s.environmentIntensity=.6;const l=new THREE.DirectionalLight('#fff',1.5);l.position.set(.6,3,2);s.add(l);
const bodies=['you_m','elena','viktor','sofia','luca','you_f','marcus','jin','elena','wei','you_f','kai'],styles=['crop','ponytail','buzz','curls','curls','bun','bald','swept','curls','crop','ponytail','spiky'],sk=[3,1,1,4,3,5,6,2,0,2,2,2],hr=[2,4,3,0,1,0,0,0,6,0,1,0];
const cols=['#c8102e','#e9ecef','#1d4ed8','#f2b01e','#23262d','#0f7a4a','#d8d2c4','#7a1f3d','#5aa9e6','#e4572e','#f4f5f7','#37415a'];
for(let i=0;i<12;i++){const look={body:bodies[i],plain:1,skin:SKINS[sk[i]],hair:HAIRS[hr[i]],style:styles[i],kit:[cols[i],i%3?cols[i]:'#ffffff','#fff'],pattern:i%3?0:5,shorts:['#1c2536','#30343c','#5b6470'][i%3],sock:'#22252b',shoe:'#e8e8e8',beard:i%4===2?.7:0};
for(let row=0;row<3;row++){const h=new Human(look,{});h.paddle.visible=false;const sit=row<2,up=row===1,z=0;const rr=up?{p:V(-.33,1.27,.16),up:V(.1,1,0),n:V(.2,.1,1)}:row===2?{p:V(-.06,1.12,.3),up:V(.9,.5,.2),n:V(0,.3,-1)}:{p:V(-.17,.66,.36),up:V(.2,.2,1),n:V(0,-1,.1)};
const ll=up?{p:V(.33,1.27,.16),n:V(-.2,.1,1),up:V(.1,1,0)}:row===2?{p:V(.08,1.1,.26),n:V(0,.3,-1),up:V(-.9,.5,.2)}:{p:V(.17,.6,.34),n:V(0,-1,.1),up:V(-.2,.2,1)};
for(let t=0;t<90;t++)h.update(.02,{x:0,z:sit?.30:0,yaw:0,time:t*.02,look:V(0,1.0,5),racket:rr,left:ll,lean:sit?.12:.05,crouch:sit?.47:.01,stance:sit?.15:.13,stagger:.2,heel:0,hb:sit?.34:0,leftOpen:1});
s.add(h.root);const H=sit?1.47:1.95,W=H*2/3,c=new THREE.OrthographicCamera(-W/2,W/2,H,0,.1,20);c.position.set(0,sit?.8:.3,6);c.lookAt(0,0,0);c.position.set(0,0,6);c.rotation.set(sit?-.0:0,0,0);c.updateProjectionMatrix();r.render(s,c);x.drawImage(r.domElement,i*CW,row*CH,CW,CH);s.remove(h.root);}}
window.png=out.toDataURL('image/webp',.9);document.title='ready'})();
