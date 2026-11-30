import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { hull } from './hull-layout';
import { pantryShift, salvageFittings } from './period-salvage';
import { realismSurfaces } from './period-realism';
import { installSpotSharing, readCoordinates } from './period-share';

document.querySelector<HTMLAnchorElement>('#loadout-gallery')!.href =
  new URL('../docs/progression/29-six-month-loadout.jpg',import.meta.url).href;
document.querySelector<HTMLAnchorElement>('#repair-gallery')!.href =
  new URL('../docs/progression/30-salvage-robotics.jpg',import.meta.url).href;
document.querySelector<HTMLAnchorElement>('#shop-gallery')!.href =
  new URL('../docs/progression/31-tools-and-rations.jpg',import.meta.url).href;

type XYZ = [number, number, number];
type Plate = { title: string; eye: XYZ; at: XYZ; caption: string; fov?:number; kind?: 'eye' | 'outside' | 'plan' | 'side' };
const plates: Record<string, Plate> = {
  starboard: {title:'Starboard cutaway',eye:[-7,10,-9],at:[0,2.02,0],
    caption:'The navigator, radio operator, cook and washroom occupy the starboard side. The angled galley entrance turns into the passage beside the mess.'},
  port: {title:'Port cutaway',eye:[6,10,9],at:[0,2.02,0],
    caption:'Six longitudinal berths share the main compartment with a transverse table and three seats. Two more berths sit across the back of the cab.'},
  section: {title:'Port side section',kind:'side',eye:[.05,3.15,13],at:[.05,2.33,0],
    caption:'The two sleeping levels, mess seat and aft vestibule share one finished deck above the tracks. Compare the silhouette with the side section in the source gallery.'},
  plan: {title:'Deck plan',kind:'plan',eye:[.08,18,.001],at:[.08,2.05,0],
    caption:'Bow left, starboard above. A single doorway and step connect the cab to the passage. The older plan records this step as item 14.'},
  cab: {title:'Cab doorway',kind:'eye',eye:[-1.59,1.58,-.53],at:[-3.57,.98,.06],
    caption:'From the cab threshold the driver sits to port at the steering clutches. The navigator works across the engine at a dedicated chart table.'},
  driver: {title:'Driver at the controls',kind:'eye',eye:[-2.85,1.22,1.42],at:[-3.54,.86,1.37],
    caption:'The paired steering clutches, round gauges and pedals belong to the port seat. The three service lids are inboard under the centre windshields.'},
  door: {title:'Forward port door',kind:'eye',eye:[-2.39,1.51,1.77],at:[-1.72,1.01,.56],
    caption:'Look along the transverse berths toward the doorway. Change vehicle state to see their footprint and the mounting sockets on the bulkhead.'},
  navigator: {title:'Navigator looking aft',kind:'eye',eye:[-2.95,1.20,-1.32],at:[-1.51,1.02,.30],
    caption:'The transverse berth meets the cab partition behind the driver. The doorway beside the navigator opens onto the radio-room end of the passage.'},
  radio: {title:'Radio room',kind:'eye',eye:[.13,1.55,-.92],at:[-.88,1.02,-1.68],
    caption:'The receiver, key, log and plotted chart have their own enclosed work surface. A sliding opening connects the operator to the central room.'},
  mess: {title:'Crew workroom',kind:'eye',eye:[2.19,1.48,-.18],at:[.18,1.02,.92],
    caption:'Looking forward over the expedition table, six berths extend lengthwise toward the cab partition. The two transverse cab berths are on the other side of that wall.'},
  cook: {title:'Galley',kind:'eye',eye:[1.93,1.52,-.69],at:[1.05,.91,-1.63],
    caption:'The range, draining board and basin follow the outer liner. The kettle sits on the grate and the hand pump rises beside the sink.'},
  bath: {title:'Washroom',kind:'eye',eye:[3.06,1.54,-.875],at:[3.53,.75,-1.63],
    caption:'The washbasin and shower share the starboard rear compartment with the WC. The water lines follow the outer wall.'},
  utility: {title:'Utility and drying room',kind:'eye',eye:[2.55,1.53,-.19],at:[3.85,1,.26],
    caption:'The utility room sits between the mess, washroom and vestibule. Damp outerwear hangs on the stern drying rack.'},
  entry: {title:'Wet vestibule',kind:'eye',eye:[2.63,1.54,1.47],at:[3.95,.96,1.38],
    caption:'The vestibule gives the crew a place to change at the cold end of the hull before crossing into the main cabin.'},
  fit: {title:'Radio booth and galley',eye:[1.1,9,7],at:[.30,2.51,-.93],
    caption:'Look across the room from the bunk side. Switch vehicle state to compare the original sliding booth and the workstation.'},
  measures: {title:'Radio-room measured plan',kind:'plan',eye:[.40,13,-.909],at:[.40,2.5,-.91],
    caption:'Bow left. Compare the original booth boundary with the shifted sink return and the working space at the oven.'},
  desk: {title:'Seated at the Apple II',kind:'eye',eye:[-.50,1.21,-.69],at:[-.52,1.08,-1.64],
    caption:'Seated eye height at the trial desk. Turn right to inspect the rack return and the approach to the galley.'},
  rack: {title:'Rack from the chair',kind:'eye',eye:[-.68,1.22,-1.03],at:[-.1,1.11,-1.21],
    caption:'From the compact bench, turn right to see the PVM and the equipment shelves.'},
  forward: {title:'Navigator to galley',eye:[.6,9,5.5],at:[-1.13,2.52,-.86],
    caption:'Look over the port side toward the navigator and radio booth. Switch vehicle state to compare the same span of hull.'},
  liner: {title:'Starboard desk wall',kind:'eye',eye:[-1.35,1.40,-.38],at:[-1.05,1.39,-1.88],
    caption:'Look from the passage across the radio station toward the two starboard portholes.'},
  bay: {title:'Port bay cutaway',eye:[-3.0,9,-7.2],at:[-.65,2.65,.77],
    caption:'Look across the passage at the port bay and the original mess table. Switch vehicle state to compare this same camera.'},
  across: {title:'Port bay from the desk chair',kind:'eye',eye:[-1.58,1.22,-.94],at:[-.54,1.03,1.44],
    caption:'Turn from the Apple II toward the port side from the seated eye position.'},
  bayplan: {title:'Port bay measured plan',kind:'plan',eye:[-.56,13,.401],at:[-.56,2.5,.400],
    caption:'Dimensions follow the centres of the four original berth footplates.'},
  exterior: {title:'Complete exterior',kind:'outside',eye:[-8,5,9],at:[0,2.1,0],
    caption:'Snupp’s textured expedition vehicle sets the envelope. The two forward doors, side glass, sloping windshields and tracks establish the fit.'},
  pantry: {title:'Mess provisions',kind:'eye',eye:[.20,1.35,-.49],at:[.51,.23,1.02],
    caption:'Look down the narrow strip between the workbench and the mess table.'},
  spares: {title:'Under the cab bunk',kind:'eye',eye:[-2.47,.43,-.23],at:[-1.90,.18,.96],
    caption:'Look beneath the lower cot from the cab passage.'},
  staging: {title:'Scavenging gear by the hatch',kind:'eye',eye:[3.67,1.32,1.56],at:[2.42,1.00,1.30],
    caption:'Look forward from the boarding hatch across the wet vestibule.'},
  airlockplan: {title:'Aft circulation plan',kind:'plan',eye:[3.031,13,.08],at:[3.03,2.5,.08],
    caption:'From the mess passage, turn to port for the boarding hatch or to starboard for the washroom.'},
  core: {title:'Life support locker',kind:'eye',eye:[2.55,1.18,-.27],at:[3.925,1.025,-.075],
    caption:'Look directly into the aft drying locker. Switch vehicle states to compare its fittings.'},
  serving: {title:'Galley from the mess',kind:'eye',eye:[1.54,1.34,1.327],at:[1.54,1.10,-.67],
    caption:'Look over the mess table at the folding fittings on the aisle side of the galley.'},
  washkit: {title:'Washroom fittings',kind:'eye',eye:[3.10,1.36,-1.10],at:[2.87,1.13,-1.90],
    caption:'From inside the washroom doorway, look across the basin and shower.'},
  routetable: {title:'Route planning at the mess',kind:'eye',eye:[1.93,1.43,.47],at:[1.09,.83,1.15],
    caption:'The mess table viewed from the inboard seat.'},
  cabchart: {title:'Navigator’s chart table',kind:'eye',eye:[-3.13,1.144,-1.40],at:[-3.51,.824,-1.485],
    caption:'Look down at the shelf ahead of the navigator.'},
  cabkit: {title:'Driver’s cab fittings',kind:'eye',eye:[-2.52,1.36,.36],at:[-3.34,1.36,1.57],
    caption:'The port windshield and side liner from the driver’s station.'},
  fieldmap: {title:'Field map from the bench',kind:'eye',eye:[1.57,1.24,1.17],at:[1.09,.78,1.17],
    caption:'The mess worktop, viewed from the centre seat.'},
  washstores: {title:'Shower corner',kind:'eye',eye:[3.32,1.35,-1.65],at:[3.64,.43,-1.765],
    caption:'Look down from the shower at the drain and the WC.'},
  benchrepair: {title:'At the repair vise',kind:'eye',eye:[-.62,1.38,.69],at:[.015,.955,.735],
    caption:'Look over the vise at the timber worktop.'},
  supper: {title:'Along the galley counter',kind:'eye',eye:[1.34,1.44,-.62],at:[1.39,1.09,-1.67],
    caption:'The stove, pump and sink share one run of counter.'},
  nightcot: {title:'Cab sleeping stack',kind:'eye',eye:[-2.92,1.05,-.07],at:[-1.85,.97,.92],
    caption:'The lower cot and cargo shelf seen from the cab.'},
  sweepcard: {title:'Mess wall radio log',kind:'eye',eye:[1.42,1.47,1.04],at:[2.34,1.56,1.14],
    caption:'Look above the mess seats at the old plotting frame.'},
  roofbus: {title:'Wiring above the work bay',kind:'eye',eye:[-1.12,1.55,-.30],at:[.49,1.99,1.12],
    caption:'Follow the roof ribs across the cabin toward the grow rack.'},
  galleyrail: {title:'Galley shelf from the stove',kind:'eye',eye:[1.48,1.43,-1.23],at:[2.23,1.52,-1.16],
    caption:'The provision shelves sit against the end partition beside the sink.'}
};

// Fixed camera pairs share one pose across every stage of the refit.
Object.assign(plates,{
  servorepair:{title:'Motor on the repair bench',kind:'eye',fov:46,eye:[-.56,1.32,.11],at:[-.04,.94,.53],caption:'Look over the vise at the motor joint, loose optical head and clamped board.'},
  passcounter:{title:'At the serving hatch',kind:'eye',eye:[1.30,1.42,.60],at:[1.57,.98,-.79],caption:'From the mess, look through the original partition to the range and draining board.'},
  galleywork:{title:'At the galley drainboard',kind:'eye',eye:[1.47,1.49,-.81],at:[1.44,.92,-1.66],caption:'The cook works between the hand pump and the left burner.'},
  batteryshelf:{title:'At the utility locker',kind:'eye',eye:[3.08,1.08,-.21],at:[3.91,.94,-.10],caption:'A low tray carries the battery bank. Water and the solo drying slot sit above.'},
  drygloves:{title:'Gloves at the drying clip',kind:'eye',fov:43,eye:[3.27,1.49,.59],at:[3.87,1.50,.36],caption:'Look into the last jacket slot beside the snow-melt fittings.'},
  seatgrain:{title:'Cab upholstery and tool board',kind:'eye',fov:58,eye:[-3.48,1.23,.87],at:[-2.85,.86,1.43],caption:'The driver’s seat squab, lumbar pad and pressed back are visible from the controls.'},
  upholstery:{title:'At the mess window seat',kind:'eye',eye:[1.35,1.23,.26],at:[2.09,.63,.60],caption:'The first pad and the port seat back are worn where one person turns into the bench.'},
  drygoods:{title:'Cartons behind the fiddle',kind:'eye',fov:45,eye:[.76,.99,-.20],at:[.52,.67,.58],caption:'Tape crosses the old carton flaps. Two shelves hold the weekly dry stock.'},
  cabquilt:{title:'At the foot of the cot',kind:'eye',eye:[-2.71,1.02,.11],at:[-1.89,.72,1.02],caption:'The single sleeping place fits beneath the old cargo tier, just behind the cab seats.'},

  wetload:{title:'Packed boarding vestibule',kind:'eye',eye:[3.56,1.43,1.68],at:[2.46,.97,1.29],caption:'Look over the shelf and salvage load beside the hatch.'},
  bootbench:{title:'At the wet boot bench',kind:'eye',eye:[3.02,1.22,1.39],at:[3.90,.55,1.47],caption:'The boot bench, wet gear and threshold viewed from the hatch.'},
  messload:{title:'Stowage below the mess table',kind:'eye',eye:[.71,.80,-.09],at:[1.44,.53,1.27],caption:'Look across the under-table stores toward the occupied spare seat.'},
  bunkload:{title:'Upper berth from the cab',kind:'eye',eye:[-2.97,1.52,.22],at:[-1.86,1.50,.87],caption:'Look along the original upper berth from beside the driver.'},
  wetfloor:{title:'Washroom corner and mat',kind:'eye',eye:[3.48,.79,-1.65],at:[3.91,.13,-1.73],caption:'The strapped overflow case fits beside the bladder, just clear of the shower drain.'},
  spareseat:{title:'The spare mess seat',kind:'eye',eye:[1.50,1.34,1.08],at:[1.88,.73,1.61],caption:'Look along the mess seat at the spare load by the window.'},
  benchpath:{title:'Deck beside the repair bench',kind:'eye',eye:[-.86,1.28,.03],at:[-.22,.28,.78],caption:'Look down beside the vise at the catch tray and the stains on the deck.'},
  coatpeg:{title:'The coat on the jamb',kind:'eye',eye:[3.10,1.45,1.47],at:[3.83,1.30,.84],caption:'The jacket hangs by its collar tape beside the inner door.'},
});
Object.assign(plates,{
  toolwall:{title:'At the electronics tool board',kind:'eye',fov:61,eye:[-.55,1.38,.67],at:[.19,1.15,.72],caption:'The bench light bends over the clamped circuit board. The pliers and spanners hang within reach above the receiver.'},
  toolchest:{title:'Under the repair bench',kind:'eye',fov:62,eye:[-.74,.61,.45],at:[.025,.41,.77],caption:'The cantilever chest opens toward the aisle so a socket can be picked out without lifting the box.'},
  larder:{title:'Galley rack beside the sink',kind:'eye',fov:69,eye:[1.44,1.37,-1.21],at:[2.24,1.04,-1.03],caption:'The provision rack stands clear of the sink cupboard. Retaining rails keep tins on the narrow shelves.'},
  signalrail:{title:'Vestibule equipment rail',kind:'eye',fov:63,eye:[3.37,1.51,1.38],at:[2.43,1.37,1.37],caption:'The boarding tools and signal gear hang above the tied-down cases.'},
});
const repairCaptions: Record<string,string> = {
  benchrepair: 'The radio lid is off. Its loose lead trails across three salvaged boards beside the vise.',
  supper: 'A blackened skillet shares the range with the old kettle. The towel and scrubber hang above the sink.',
  galleyrail: 'A length of elastic holds the oats, salt and salvaged tins against the old shelf rail.',
  nightcot: 'The sleeping bag sits below a rolled groundsheet and a strapped tray of spares. A torch clips beside the pillow.',
  sweepcard: 'A crooked listening log covers part of the expedition plotting sheet. Someone has circled a possible voice.',
  roofbus: 'The paired leads sag between roof clips. A separate branch follows the rib over to the grow lights.'
};

const canvas=document.querySelector('canvas')!;
const select=document.querySelector<HTMLSelectElement>('#view')!;
const state=document.querySelector<HTMLSelectElement>('#state')!;
const repairs=document.querySelector<HTMLSelectElement>('#repairs')!;
const walls=document.querySelector<HTMLSelectElement>('#walls')!;
const status=document.querySelector<HTMLElement>('#load-status')!;
const params=new URLSearchParams(location.search);
for(const [key,value] of Object.entries(plates)) select.add(new Option(value.title,key));
select.value=params.get('view') && Object.hasOwn(plates,params.get('view')!) ? params.get('view')! : 'starboard';
state.value=Array.from(state.options).some(o=>o.value===params.get('state'))?params.get('state')!:'expedition';
walls.value=params.get('walls')==='cut'?'cut':'full';
repairs.value=['before','bare','weathered','after','six'].includes(params.get('repairs') ?? '') ? params.get('repairs')! : 'workshop';
const hasWinter=()=>repairs.value==='six'||repairs.value==='workshop';
const hasWeathering=()=>hasWinter()||repairs.value==='after'||repairs.value==='weathered';
const scene=new T.Scene();
const bg=new T.Color('#d7dbd2');
scene.background=bg;
const ortho=new T.OrthographicCamera(-6,6,4,-4,.05,90);
const eye=new T.PerspectiveCamera(72,1,.03,80);
let renderer:T.WebGLRenderer;
try {renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});}
catch (error) {status.textContent='This 3D view requires WebGL 2. Enable hardware acceleration and reload.';throw error;}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
renderer.localClippingEnabled=true;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=false;
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.07;
const pmrem=new T.PMREMGenerator(renderer);
const studio=new RoomEnvironment();
const environment=pmrem.fromScene(studio,.04);
scene.environment=environment.texture;
scene.environmentIntensity=.38;
studio.dispose();pmrem.dispose();
scene.add(new T.HemisphereLight(0xfff5d9,0xb5b4a6,1.85));
const sun=new T.DirectionalLight(0xfff2d9,2.65);
sun.position.set(-4,10,-5);
sun.castShadow=true;
Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:26});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.015;sun.shadow.bias=-.0004;
scene.add(sun);
const ground=new T.Mesh(new T.PlaneGeometry(70,70),new T.MeshStandardMaterial({color:bg,roughness:.98}));
ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;ground.position.y=-.025;scene.add(ground);
const controls=new OrbitControls(ortho,canvas);
controls.enableDamping=false;controls.minZoom=.65;controls.maxZoom=9;
controls.maxPolarAngle=Math.PI*.49;controls.zoomToCursor=true;
let outside:T.Group|undefined, inside:T.Group|undefined, ready=false, scheduled=false;
let active:Plate=plates[select.value];
const originalMats=new Map<T.Material,Map<string,T.MeshStandardMaterial>>();
const cutHull=new T.Plane(new T.Vector3(0,-1,0),hull.deck+.52);
const cutNear=new T.Plane(new T.Vector3(0,-1,0),hull.deck+.16);
const cutFrames=new T.Plane(new T.Vector3(0,-1,0),hull.deck+1.29);
let fitGroup:T.Group|undefined;
let fittedDesk:T.Group|undefined;
type TrialState='radio-fit'|'compact-radio'|'forward-radio'|'port-bay';
function forwardDesk(){ return state.value==='forward-radio'||state.value==='port-bay'; }
function trialState():TrialState|undefined {
  const fit=state.value;
  if(fit==='radio-fit'||fit==='compact-radio'||fit==='forward-radio'||fit==='port-bay')return fit;
}
const structures=new Map<TrialState,T.Group>();
const structureJobs=new Map<TrialState,Promise<T.Group>>();
let equipmentJob:ReturnType<typeof import('./radio-fit').workstation>|undefined;
let shownFit:TrialState|undefined;
let orientation='';
let panorama:T.Texture|undefined;
let updateSalvage:ReturnType<typeof salvageFittings>|undefined;
let shopSurfaces:ReturnType<typeof realismSurfaces>|undefined;
let galleyReady=false;
const rackOrigins=new WeakMap<T.Mesh,number>();
function placeGalleyRack(mesh:T.Mesh,refitted:boolean){
  const original=rackOrigins.get(mesh)??mesh.position.z;
  rackOrigins.set(mesh,original);
  mesh.position.z=original+(refitted?pantryShift:0);
}
function requestDraw(){
  if(scheduled)return;
  scheduled=true;
  requestAnimationFrame(()=>{
    scheduled=false;
    const interior=active.kind==='eye', camera=interior?eye:ortho;
    const fitted=shownFit==='port-bay' && state.value==='port-bay' && active.kind!=='outside';
    const six=fitted && hasWinter(), shop=six && repairs.value==='workshop';
    updateSalvage?.(camera,fitted && (six||repairs.value==='after'),six,repairs.value!=='before',interior,shop);
    if(shop && weather && !shopSurfaces){
      const addition=structures.get('port-bay')!;
      shopSurfaces=realismSurfaces([inside!,structures.get('forward-radio')!,addition],addition,requestDraw);
    }
    const liner=inside?.getObjectByName('side-starboard__paint') as T.Mesh|undefined;
    shopSurfaces?.update(shop,camera.position,interior,!!(liner?.material as T.Material)?.clippingPlanes?.length);
    if(winter){
      winter.group.visible=six;
      for(const mesh of winter.group.children){
        const surface=mesh.name.slice('Winter mark '.length);
        if(surface==='roof')mesh.visible=interior;
        else if(surface==='port'||surface==='starboard'){
          const liner=inside?.getObjectByName('side-'+surface+'__paint') as T.Mesh|undefined;
          mesh.visible=interior || !(liner?.material as T.Material|undefined)?.clippingPlanes?.length;
        }else mesh.visible=!!structures.get('port-bay')?.getObjectByName('Salvaged '+surface)?.visible;
      }
    }
    renderer.render(scene,camera);sharing.project();drawMeasures();
  });
}
function drawMeasures(){
  const overlay=document.querySelector<SVGSVGElement>('#fit-dimensions')!;
  const aftPlan=select.value==='airlockplan';
  const showing=(select.value==='measures'||(select.value==='bayplan'||aftPlan)&&state.value==='port-bay') && !!trialState() && shownFit===state.value && !!fitGroup;
  overlay.style.display=showing?'block':'none';
  if(!showing)return;
  const width=canvas.clientWidth,height=canvas.clientHeight;
  overlay.setAttribute('viewBox',`0 0 ${width} ${height}`);
  const project=(x:number,z:number)=>{
    const v=new T.Vector3(x,hull.deck,z).project(ortho);
    return [(v.x+1)*width/2,(1-v.y)*height/2];
  };
  const walk=overlay.querySelector<SVGPolylineElement>('#bay-walk')!;
  const walkLabel=overlay.querySelector<SVGTextElement>('#bay-walk-label')!;
  overlay.querySelectorAll('g').forEach(group=>group.style.display=aftPlan?'none':'');
  if(aftPlan){
    const route=[[1.98,-.094],[2.08,-.12],[2.22,-.176],[2.41,-.178],[2.56,-.19],[2.78,-.354],
                 [3.187,-.375]];
    const washBranch=[[3.18,-.68],[3.16,-.86],[3.15,-.96],[3.123,-1.035],[3.063,-1.12],[3.005,-1.18]];
    route.push(...washBranch,...washBranch.slice(0,-1).reverse(),[3.187,-.375],[3.187,.81],[3.32,1.55],[3.32,1.63]);
    walk.style.display=walkLabel.style.display='';
    walk.setAttribute('points',route.map(([x,z])=>project(x,z).join(',')).join(' '));
    const [x,y]=project(3.187,.39),edge=project(3.187+.52,.39);
    walk.setAttribute('stroke-width',String(Math.hypot(edge[0]-x,edge[1]-y)));
    walkLabel.setAttribute('x',String(x));walkLabel.setAttribute('y',String(y));
    walkLabel.textContent='0.52 m';
    overlay.setAttribute('aria-label','A 52 centimetre wide route connects the mess passage, boarding hatch and washroom.');
    return;
  }
  const compact=state.value==='compact-radio';
  const spans=compact?[[-1.45,.03,-1.84],[-.68,-.68,-.728]]:[[.30,1.20,-1.78],[1.038,1.721,-.96]];
  const labels=compact?['1.48 m','0.77 m']:['0.90 m','0.68 m'];
  overlay.setAttribute('aria-label',compact?'The compact worktop is 1.48 metres long; the chair has 0.77 metres behind it.':'Partition shift 0.90 metres. Closed oven clearance 0.68 metres.');
  if(forwardDesk()){
    spans[0]=[-2.52,-.48,-1.77];spans[1]=[-.141,.247,-1.27];
    labels[0]='2.04 m';labels[1]='0.39 m';
    overlay.setAttribute('aria-label','Oak desk length 2.04 metres. Rack occupies 0.39 metres along the hull.');
  }
  const bayPlan=select.value==='bayplan';
  walk.style.display=walkLabel.style.display=bayPlan?'':'none';
  if(bayPlan){
    spans[0]=[-1.455,.33,.084];spans[1]=[.33,.33,.084];
    labels[0]='1.79 m';labels[1]='1.77 m';
    overlay.setAttribute('aria-label','Former berth footprint 1.79 by 1.77 metres. The shaded route from the desk into the bay is 0.80 metres wide.');
    const start=project(0,-.32),corner=project(-.84,-.32),end=project(-.84,.77);
    walk.setAttribute('points',[start,corner,end].map(p=>p.join(',')).join(' '));
    const edge=project(-.04,-.32);
    walk.setAttribute('stroke-width',String(Math.hypot(edge[0]-corner[0],edge[1]-corner[1])));
    walkLabel.setAttribute('x',String((start[0]+corner[0])/2));
    walkLabel.setAttribute('y',String((start[1]+corner[1])/2));
    walkLabel.textContent='0.80 m';
  }
  overlay.querySelectorAll('g').forEach((g,i)=>{
    const [start,end,z]=spans[i], [x,y]=project(start,z), [right]=project(end,z);
    g.querySelector('path')!.setAttribute('d',`M${x},${y-6}v12m0,-6H${right}m0,-6v12`);
    const text=g.querySelector('text')!;
    text.textContent=labels[i];
    if((compact||bayPlan)&&i===1){
      const [,bottom]=project(end,bayPlan?1.857:.043);
      g.querySelector('path')!.setAttribute('d',`M${x-6},${y}h12m-6,0V${bottom}m-6,0h12`);
      text.setAttribute('x',String(x+32));text.setAttribute('y',String((y+bottom)/2));return;
    }
    text.setAttribute('x',String((x+right)/2));text.setAttribute('y',String(y-8));
  });
}
let weather:Awaited<ReturnType<typeof import('./period-weathering').weatherCabin>>|undefined;
let winter:Awaited<ReturnType<typeof import('./period-winter').winterMarks>>|undefined;
let winterJob:Promise<void>|undefined;
let winterFailed=false;
function requestWinter(conversion:T.Group){
  winterJob??=import('./period-winter').then(module=>module.winterMarks()).then(result=>{
    winter=result;conversion.add(winter.group);orientation='';clipping();requestDraw();
  }).catch(error=>{
    winterFailed=true;
    console.warn('Unable to load winter wear',error);
  }).finally(()=>{winterJob=undefined;});
}
let weatherJob: Promise<void> | undefined;
function requestWeather(){
  const conversion=structures.get('port-bay'), forward=structures.get('forward-radio');
  if(weatherJob || !inside || !conversion || !forward)return;
  const roots=[inside,forward,conversion];
  weatherJob=import('./period-weathering').then(({weatherCabin})=>
    weatherCabin(roots,conversion,Math.min(4,renderer.capabilities.getMaxAnisotropy()))
  ).then(apply=>{
    weather=apply;
    conversion.children.filter(o=>o.name.startsWith('Salvaged stores-')||o.name==='Refit signal-kit').forEach(o=>weather!.dress(o));
    orientation='';clipping();requestDraw();
  }).catch(error=>{
    weatherJob=undefined;
    console.warn(error);
    if(state.value==='port-bay' && hasWeathering()){
      repairs.value='bare';updateCaption();syncLink();
      status.textContent='Surface maps could not load. Showing base surfaces. Choose Weathered surfaces to retry.';
      status.hidden=false;
      orientation='';clipping();requestDraw();
    }
  });
}
function clipping(){
  if(!inside||!outside)return;
  const interior=active.kind==='eye', closed=active.kind==='outside', plan=active.kind==='plan';
  const v=ortho.position.clone().sub(controls.target);
  const end = Math.abs(v.x)>Math.abs(v.z)*.32 ? (v.x<0?'nose':'stern') : '';
  const side = Math.abs(v.z)>Math.abs(v.x)*.32 ? (v.z>0?'side-port':'side-starboard') : '';
  const key=[select.value,state.value,repairs.value,walls.value,end,side].join('/');
  if(orientation===key)return;
  orientation=key;
  const testing=!!trialState() && shownFit===state.value && !!fitGroup;
  const weathered=testing && state.value==='port-bay' && hasWeathering();
  const refitKitchen=weathered && repairs.value==='workshop' && galleyReady;
  if(weathered&&!weather)requestWeather();
  shopSurfaces?.restore();
  const six=weathered && hasWinter();
  if(!six)winterFailed=false;
  if(six && !closed && !winter && !winterFailed)requestWinter(structures.get('port-bay')!);
  weather?.apply(weathered,six?winter?.deck:undefined);
  if(fitGroup) {
    fitGroup.visible=testing&&!closed;
    // At these fixed eye positions the aft partitions fully occlude the desk.
    if(fittedDesk)fittedDesk.visible=!(state.value==='port-bay' && ['entry','staging','wetload','signalrail','bootbench','wetfloor','coatpeg'].includes(select.value));
    fitGroup.traverse(o=>{
      if(o instanceof T.Mesh && o.name.startsWith('six-mounts__'))o.visible=six;
      if(o instanceof T.Mesh && o.name.startsWith('before-'))o.visible=repairs.value==='before';
      if(o instanceof T.Mesh && o.name.startsWith('repair-')){
        o.visible=repairs.value!=='before';
        if(o.name.startsWith('repair-galley-rack__')||o.name.startsWith('repair-proxy-ration__'))placeGalleyRack(o,refitKitchen);
        if(o.name.startsWith('repair-flat-oil__'))o.visible=repairs.value==='bare'||weathered&&!weather;
        if(o.name.startsWith('repair-port__')||o.name.startsWith('repair-starboard__'))
          o.material.clippingPlanes=!interior&&!plan&&o.name.startsWith(side.replace('side-','repair-')+'__')?[cutNear]:null;
      }
      if(o instanceof T.Mesh && o.name.startsWith('galley-infill__'))o.visible=state.value!=='port-bay';
      if(o instanceof T.Mesh && (o.name.startsWith('partitions__')||o.name.startsWith('wet-door__')||o.name.startsWith('wash-door__')||o.name.startsWith('galley-infill__')||o.name.startsWith('galley-folded__')))
        o.material.clippingPlanes=!interior&&walls.value==='cut'?[cutFrames]:null;
      if(o instanceof T.Mesh && o.name.startsWith('sealed-door__'))
        o.material.clippingPlanes=!interior&&!plan&&side==='side-starboard'?[cutNear]:null;
    });
  }
  inside.visible=!closed;
  outside.visible=!interior;
  ground.visible=!interior;
  outside.traverse(o=>{
    if(o instanceof T.Mesh) {
      const m=o.material as T.MeshStandardMaterial;
      m.clippingPlanes=closed?null:[cutHull];m.clipShadows=true;
    }
  });
  inside.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const room=o.name.split('__')[0];
    const bareCab=state.value==='stripped'||testing&&forwardDesk();
    const portReplacement=state.value==='port-bay'&&['berths','utility','vestibule','survey-chart','mess-tea','wash-pipes'].includes(room);
    const periodCookware=room==='galley-kettle'||room==='galley-canisters'||o.name==='galley-rack__paint';
    const periodGalley=room==='galley'||room==='galley-rack'||periodCookware;
    if(room==='galley-rack')placeGalleyRack(o,refitKitchen);
    o.visible=(room!=='roof'||interior)&&(room!=='cab-berths'||!bareCab) && !(refitKitchen&&periodCookware)
      && !(testing && (room==='radio'||room==='partitions'||portReplacement||periodGalley&&state.value==='radio-fit'));
    const plane = interior ? undefined : room==='partitions' && walls.value==='cut' ? cutFrames :
      !plan && (room===side||room===end) ? cutNear : undefined;
    (o.material as T.MeshStandardMaterial).clippingPlanes=plane?[plane]:null;
  });
  renderer.shadowMap.needsUpdate=true;
}
function size(){
  const {width,height}=canvas.getBoundingClientRect();
  renderer.setSize(width,height,false);
  const aspect=width/height;
  // Fit the registered envelope, including the tracks. An oblique elevation can
  // project more vertical distance than the height of the vehicle itself.
  const dir=new T.Vector3(...active.eye).sub(new T.Vector3(...active.at)).normalize();
  const right=new T.Vector3(0,1,0).cross(dir).normalize(), up=dir.clone().cross(right);
  const projected=(axis:T.Vector3)=>Math.abs(axis.x)*8.5+Math.abs(axis.y)*(active.kind==='outside'?5.5:4.16)+Math.abs(axis.z)*4.12;
  const span=1.09*(select.value==='airlockplan'?Math.max(2.85,4.12/aspect):Math.max(projected(up),projected(right)/aspect));
  ortho.left=-span*aspect/2;ortho.right=-ortho.left;ortho.top=span/2;ortho.bottom=-ortho.top;
  ortho.updateProjectionMatrix();eye.aspect=aspect;eye.updateProjectionMatrix();requestDraw();
}
function choose(){
  active=plates[select.value];
  if(select.value==='desk' && state.value==='compact-radio')
    active={...active,eye:plates.rack.eye,at:[-.725,1.015,-1.66]};
  if(forwardDesk()){
    const seated:XYZ=[-1.58,1.22,-.94];
    if(select.value==='desk')active={...active,eye:seated,at:[-1.60,1.03,-1.66]};
    if(select.value==='rack')active={...active,eye:seated,at:[-.10,1.04,-1.32]};
    if(select.value==='measures')active={...active,eye:[-1.15,13,-.909],at:[-1.15,2.5,-.91]};
  }
  const interior=active.kind==='eye';
  document.querySelector<HTMLElement>('#walls-control')!.hidden=interior||active.kind==='outside';
  controls.enabled=!interior;
  controls.enableRotate=active.kind!=='plan';controls.enablePan=!interior;
  if(interior){
    const offset=new T.Vector3(0,hull.deck,0);
    eye.fov=active.fov??72;eye.updateProjectionMatrix();
    eye.position.fromArray(active.eye).add(offset);
    eye.lookAt(new T.Vector3(...active.at).add(offset));eye.rotation.reorder('YXZ');
  }else{
    ortho.up.set(0,1,0);
    ortho.zoom=select.value==='bayplan'?1.35:['fit','measures','forward','bay'].includes(select.value)?2:1;ortho.position.fromArray(active.eye);
    controls.target.fromArray(active.at);controls.update();
  }
  document.querySelector('#view-title')!.textContent=active.title;
  document.querySelector('#view-number')!.textContent=String(Object.keys(plates).indexOf(select.value)+1).padStart(2,'0');
  updateCaption();
  document.querySelector('#gestures')!.textContent=interior?'Drag or use arrow keys to look around':'Drag to orbit · scroll or pinch to zoom';
  if(active.kind==='plan')document.querySelector('#gestures')!.textContent='Scroll or pinch to inspect the plan';
  scene.background=interior?(panorama??new T.Color('#c5d6d8')):bg;
  renderer.toneMappingExposure=interior?1.16:1.03;
  orientation='';clipping();size();syncLink();
}
function updateCaption(){
  document.querySelector('#edition')!.textContent=state.value==='radio-fit'?'2032 conversion · Radio-room fit trial':'First-generation expedition interior';
  const text=state.value==='radio-fit' && ['fit','radio','desk','cook','plan','starboard'].includes(select.value)
    ? 'The old bulkhead stood at the dark floor strip. Its short replacement sits 0.90 m aft. The loaded rack turns across the end of the oak desk and opens toward the galley. There is 0.68 m between the rack and the oven handle.'
    : active.caption;
  document.querySelector('#caption')!.textContent=state.value==='compact-radio' && ['fit','desk','rack','radio','plan','measures','cook'].includes(select.value)
    ? 'The 1.48 m notched writing bench and turned rack fit ahead of the original galley wall. The cameras and globe share the retained radio shelf. From the chair, turn right to see the rack face.'
    :text;
  if(state.value==='compact-radio')document.querySelector('#edition')!.textContent='2032 conversion | Compact radio bench';
  if(forwardDesk()){
    document.querySelector('#edition')!.textContent='2032 conversion · Forward oak desk';
    if(['forward','liner','fit','desk','rack','radio','plan','measures','starboard','navigator','cab','door'].includes(select.value))
      document.querySelector('#caption')!.textContent='The rack faces the keyboard with its back to the galley partition. The travel map and its six postcards hang between the portholes. Christen’s cameras, slate and books share the expedition radio shelf.';
  }
  if(state.value==='port-bay'){
    document.querySelector('#edition')!.textContent='2032 conversion · Solo winter fit';
    if(repairs.value!=='before' && repairCaptions[select.value])
      document.querySelector('#caption')!.textContent=repairCaptions[select.value];
    if(select.value==='utility'||select.value==='core')document.querySelector('#caption')!.textContent='The heater grid survives under the battery shelf. Above it, a lipped water tray separates the snow-melt equipment from the power bank. The last 35 cm of coat rod dries one pair of gloves.';
    if(select.value==='serving')document.querySelector('#caption')!.textContent='The upper galley panel has been cut out between its two jambs. The capped sill and the original folding fittings remain on the mess side.';
    if(select.value==='washkit'||select.value==='bath')document.querySelector('#caption')!.textContent='The first-aid tin hangs over the basin. Spare water rides in a low sling beside the shower, clear of the drain and mixer handles.';
    if(select.value==='routetable')document.querySelector('#caption')!.textContent='One enamel cup holds the highway sheet down. The lamp clips to the edge above the food bins. A blanket and spare stores take the window seat.';
    if(select.value==='cabchart')document.querySelector('#caption')!.textContent='The navigator’s board carries the northern approach to Dallas. The receive-only scanner sits in a strapped cradle beside the chart.';
    if(select.value==='cabkit')document.querySelector('#caption')!.textContent='Rolled windshield quilts hang above the glass. A flashlight and a rescue hammer clip to the liner beside the driver.';
    if(select.value==='fieldmap')document.querySelector('#caption')!.textContent='Denton is circled in grease pencil. The margin holds a single reminder to try again at dusk.';
    if(select.value==='washstores')document.querySelector('#caption')!.textContent='Two straps secure the bladder at the hull. A towel dries above it, within reach of the shower.';
    if(select.value==='entry')document.querySelector('#caption')!.textContent=hasWinter()
      ? 'Leather boots drain beneath the slatted seat. The field jacket hangs beside the original porcelain fuse panel.'
      : 'Felt boots drain beneath the slatted seat. Beside the parka, the salvaged charge controller hangs below the original porcelain fuse panel.';
    if(select.value==='staging')document.querySelector('#caption')!.textContent='The pack, face protection and salvage tools hang on the old forward bulkhead. Reserve cans ride low beside the boarding hatch.';
    if(select.value==='pantry')document.querySelector('#caption')!.textContent='Two shelves of reserve rations rise above the table edge. The beans, rice and onions pull out beneath them from the aisle end.';
    if(select.value==='spares')document.querySelector('#caption')!.textContent='Lift-out organizers of seals, filters and belts fill the space above the service can, hose and tools. Each lower tray has a folding pull and a turn button.';
    if(['bay','bayplan','across','port','section','plan','mess','navigator','door','cab','starboard'].includes(select.value))
      document.querySelector('#caption')!.textContent='Four footplates mark the old six-bunk bay. The grow rack sits against the port hull and the vise faces the open floor. The two transverse cab frames carry the bed and strapped stores.';
  }
  document.querySelector<HTMLElement>('#bay-record')!.hidden=state.value!=='port-bay';
  document.querySelector<HTMLElement>('#repair-control')!.hidden=state.value!=='port-bay';
  document.querySelector<HTMLElement>('#forward-record')!.hidden=state.value!=='forward-radio';
  document.querySelector<HTMLElement>('#compact-record')!.hidden=state.value!=='compact-radio';
  document.querySelector<HTMLElement>('#fit-record')!.hidden=state.value!=='radio-fit';
}
function syncLink(){
  const url=new URL(location.href);url.searchParams.set('view',select.value);
  url.searchParams.set('state',state.value);
  if(state.value==='port-bay'&&repairs.value!=='workshop')url.searchParams.set('repairs',repairs.value);else url.searchParams.delete('repairs');
  if(walls.value==='cut')url.searchParams.set('walls','cut');else url.searchParams.delete('walls');
  history.replaceState(null,'',url);
}
const sharing=installSpotSharing(canvas,hull.deck,()=>active.kind==='eye'?eye:ortho,()=>[inside,outside,fitGroup],
  ()=>active.kind==='eye'?[eye.rotation.x,eye.rotation.y]:
    [...ortho.position.toArray(),...controls.target.toArray(),ortho.zoom]);
function forgetSharedView(){
  sharing.clear();
  const url=new URL(location.href);url.searchParams.delete('pose');url.searchParams.delete('pin');
  history.replaceState(null,'',url);
}
function restoreSharedView(){
  const pose=readCoordinates(params.get('pose'),active.kind==='eye'?2:7);
  if(pose && active.kind==='eye'){
    eye.rotation.set(T.MathUtils.clamp(pose[0],-1.45,1.45),pose[1],0,'YXZ');
  } else if(pose && pose[6]>=controls.minZoom && pose[6]<=controls.maxZoom){
    const position=new T.Vector3().fromArray(pose), target=new T.Vector3().fromArray(pose,3);
    if(position.distanceToSquared(target)>.001){
      ortho.position.copy(position);controls.target.copy(target);ortho.zoom=pose[6];
      ortho.updateProjectionMatrix();controls.update();
    }
  }
  sharing.restore(params.get('pin'));requestDraw();
}
controls.addEventListener('change',()=>{clipping();requestDraw();});
select.addEventListener('change',()=>{forgetSharedView();choose();});
state.addEventListener('change',()=>{forgetSharedView();if(['desk','rack','measures'].includes(select.value))choose();else {updateCaption();clipping();syncLink();}void ensureTrial();requestDraw();});
walls.addEventListener('change',()=>{forgetSharedView();clipping();syncLink();requestDraw();});
repairs.addEventListener('change',()=>{if(shownFit===state.value)status.hidden=true;clipping();updateCaption();syncLink();requestDraw();});
document.querySelector('#reset')!.addEventListener('click',()=>{forgetSharedView();choose();});
let pointer:number|undefined,previousX=0,previousY=0;
function look(dx:number,dy:number){
  eye.rotation.y-=dx*.0045;eye.rotation.x=T.MathUtils.clamp(eye.rotation.x-dy*.0045,-1.45,1.45);
  requestDraw();
}
canvas.addEventListener('pointerdown',e=>{
  if(active.kind!=='eye'||pointer!==undefined)return;
  pointer=e.pointerId;previousX=e.clientX;previousY=e.clientY;canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(pointer!==e.pointerId)return;
  look(e.clientX-previousX,e.clientY-previousY);previousX=e.clientX;previousY=e.clientY;
});
canvas.addEventListener('lostpointercapture',()=>{pointer=undefined;});
canvas.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();
  const x=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
  const y=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
  if(active.kind==='eye')look(x*18,y*18);
  else {
    const sphere=new T.Spherical().setFromVector3(ortho.position.clone().sub(controls.target));
    if(active.kind!=='plan'){sphere.theta+=x*.1;sphere.phi=T.MathUtils.clamp(sphere.phi+y*.08,.025,Math.PI*.49);}
    else ortho.zoom=T.MathUtils.clamp(ortho.zoom*(1-y*.12),.65,9);
    ortho.position.setFromSpherical(sphere).add(controls.target);ortho.updateProjectionMatrix();controls.update();requestDraw();
  }
});
new ResizeObserver(size).observe(canvas);
choose();
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function swatches(){
  const image=await new T.ImageLoader().loadAsync('/textures/half/cabin-surfaces.webp');
  const half=image.width/2;
  const tiles:Record<string,T.Texture>={};
  for(const [finish,col,row] of [['paint',0,0],['textile',1,0],['coverlet',1,0],['timber',0,1],['hide',1,1]] as const){
    const tile=document.createElement('canvas');tile.width=tile.height=256;
    const ctx=tile.getContext('2d')!;
    ctx.drawImage(image,col*half+4,row*half+4,half-8,half-8,0,0,256,256);
    if(finish==='coverlet'){
      // Two-tone stepped woven motif; the yarn texture below carries across the folds.
      ctx.lineWidth=2.3;ctx.strokeStyle='rgba(81,59,45,.77)';
      for(let y=-32;y<=256;y+=32)for(let x=-32;x<=256;x+=32){
        const left=x+((y/32)%2)*16;
        ctx.beginPath();ctx.moveTo(left,y+12);ctx.lineTo(left+8,y+12);
        ctx.lineTo(left+8,y+4);ctx.lineTo(left+24,y+4);ctx.lineTo(left+24,y+20);
        ctx.lineTo(left+16,y+20);ctx.lineTo(left+16,y+12);ctx.stroke();
      }
    }
    const map=new T.CanvasTexture(tile);map.wrapS=map.wrapT=T.RepeatWrapping;
    map.repeat.setScalar(10/.42);map.offset.setScalar(-5/.42);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    tiles[finish]=map;
  }
  return tiles;
}
function applySurfaces(root:T.Group,tiles:Record<string,T.Texture>){
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const source=o.material as T.MeshStandardMaterial, room=o.name.split('__')[0];
    let rooms=originalMats.get(source);if(!rooms){rooms=new Map();originalMats.set(source,rooms);}
    let mat=rooms.get(room);
    if(!mat){
      mat=source.clone();mat.clipShadows=true;mat.side=T.DoubleSide;
      if(source.name==='vinyl'){mat.side=T.FrontSide;mat.depthWrite=false;}
      if(room==='reading-bulb'){mat.emissive.setHex(0xffc77d);mat.emissiveIntensity=1.1;}
      if(source.name==='Highway paper'&&mat.map){
        mat.color.setRGB(.71,.66,.53);
        mat.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      }
      const surface=tiles[source.name==='field-coat'?'paint':source.name];
      if(surface){
        mat.map=surface;mat.bumpMap=surface;
        mat.bumpScale=source.name==='textile'?.0017:.0008;
      }
      rooms.set(room,mat);
    }
    o.material=mat;
    // These shallow decals and cable clips sit directly on their backing surfaces.
    o.castShadow=!['repair-log','repair-wiring','repair-port','repair-starboard'].includes(room);
    o.receiveShadow=true;
  });
}

let surfaces:Record<string,T.Texture>={};
function loadStructure(key:TrialState){
  let job=structureJobs.get(key);
  if(!job){
    job=loader.loadAsync('/models/'+key+'.glb').then(async({scene})=>{
      applySurfaces(scene,surfaces);
      if(key==='forward-radio'){
        for(const [room,name,x,z] of [['wet-door','Wet lobby hinge',2.78,.71],
                                      ['wash-door','Washroom hinge',3.59,-.82]] as const){
          const leaves:T.Mesh[]=[];
          scene.traverse(o=>{if(o instanceof T.Mesh && o.name.startsWith(room+'__'))leaves.push(o);});
          const hinge=new T.Group();hinge.name=name;hinge.position.set(x,0,z);
          scene.add(hinge);
          leaves.forEach(leaf=>hinge.attach(leaf));
        }
      }
      if(key==='port-bay'){
        const readingLight=new T.SpotLight(0xffce89,.51,.95,.85,.65);
        readingLight.position.set(.97,1.158,1.48);readingLight.target.position.set(1.07,.78,1.38);
        scene.add(readingLight,readingLight.target);
        const [plants,{portGrow}]=await Promise.all([loader.loadAsync('/models/nursery.glb'),import('./port-grow')]);
        scene.add(portGrow(plants.scene));
        updateSalvage=salvageFittings(scene,loader,()=>{renderer.shadowMap.needsUpdate=true;requestDraw();},
          root=>weather?.dress(root),()=>structures.get('forward-radio'),()=>{
            if(galleyReady)return;
            galleyReady=true;orientation='';clipping();
          });
      }
      structures.set(key,scene);return scene;
    }).catch(err=>{structureJobs.delete(key);throw err;});
    structureJobs.set(key,job);
  }
  return job;
}
async function ensureTrial(){
  if(!ready)return;
  const target=trialState();
  if(!target){status.hidden=true;return;}
  if(shownFit===target){status.hidden=true;return;}
  status.hidden=false;status.textContent=target==='port-bay'?'Fitting the port work bay…':'Fitting the workstation…';
  try {
    const trial=await import('./radio-fit');
    equipmentJob??=trial.workstation(loader,requestDraw).catch(err=>{equipmentJob=undefined;throw err;});
    const deskFit=target==='port-bay'?'forward-radio':target;
    const [structure,addition,desk]=await Promise.all([loadStructure(deskFit),
      target==='port-bay'?loadStructure(target):undefined,equipmentJob]);
    if(trialState()!==target)return;
    if(!fitGroup){
      fitGroup=new T.Group();fitGroup.name='Radio fit trial';fitGroup.position.y=hull.deck;
      fittedDesk=desk.group;
      fitGroup.add(fittedDesk);scene.add(fitGroup);
    }
    for(const old of structures.values())old.removeFromParent();
    const hinge=structure.getObjectByName('Wet lobby hinge');
    if(hinge)hinge.rotation.y=target==='port-bay'?Math.PI:0;
    const washHinge=structure.getObjectByName('Washroom hinge');
    if(washHinge)washHinge.rotation.y=target==='port-bay'?-155*Math.PI/180:0;
    desk.setFit(deskFit);
    if(addition)fitGroup.add(addition);
    fitGroup.add(structure);shownFit=target;
    status.hidden=true;orientation='';clipping();requestDraw();
  }catch(error){
    if(trialState()===target){status.hidden=false;status.textContent='The trial could not load. Switch vehicle state to retry.';}
    console.error(error);
  }
}

async function load(){
  const [body,rooms,tiles,sky]=await Promise.all([loader.loadAsync('/models/kharkovchanka.glb'),
    loader.loadAsync('/models/expedition-period.glb'),swatches().catch(()=>({} as Record<string,T.Texture>)),
    new T.TextureLoader().loadAsync('/textures/half/traverse-dusk.webp').catch(()=>undefined)]);
  if(sky){sky.mapping=T.EquirectangularReflectionMapping;sky.colorSpace=T.SRGBColorSpace;panorama=sky;}
  outside=body.scene;outside.rotation.y=-Math.PI/2;
  const box=new T.Box3().setFromObject(outside,true);
  outside.scale.setScalar(hull.length/(box.max.x-box.min.x));
  box.setFromObject(outside,true);
  const center=box.getCenter(new T.Vector3());
  outside.position.set(-center.x,-box.min.y,-center.z);
  outside.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;}});
  inside=rooms.scene;inside.position.y=hull.deck;
  surfaces=tiles;applySurfaces(inside,tiles);
  scene.add(outside,inside);ready=true;status.hidden=true;choose();
  if(select.value===(params.get('view')??'starboard'))restoreSharedView();
  sharing.enable();void ensureTrial();requestDraw();
}
load().catch(error=>{status.hidden=false;status.textContent='The vehicle could not load. Reload to try again.';console.error(error);});
canvas.addEventListener('webglcontextrestored',()=>{if(ready){renderer.shadowMap.needsUpdate=true;requestDraw();}});
