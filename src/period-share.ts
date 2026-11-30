import { Camera, Group, Mesh, MeshStandardMaterial, Raycaster, Vector2, Vector3 } from 'three';

/** Coordinates in shared URLs are metres in the fitted model. Pin height is above deck. */
export function readCoordinates(text: string | null, length: number): number[] | undefined {
  if (!text) return;
  const fields = text.split(',');
  const values = fields.map(Number);
  if (fields.length === length && fields.every(v => v.trim() !== '') &&
      values.every(v => Number.isFinite(v) && Math.abs(v) <= 200)) return values;
}

export function installSpotSharing(canvas: HTMLCanvasElement, deck: number, camera: () => Camera,
  models: () => (Group | undefined)[], pose: () => number[]) {
  const mark = document.querySelector<HTMLButtonElement>('#mark-spot')!;
  const share = document.querySelector<HTMLButtonElement>('#share-view')!;
  const marker = document.querySelector<HTMLElement>('#spot-marker')!;
  const status = document.querySelector<HTMLElement>('#spot-status')!;
  const manual = document.querySelector<HTMLElement>('#manual-share')!;
  const input = document.querySelector<HTMLInputElement>('#share-url')!;
  let pin: Vector3 | undefined;
  let marking = false;
  const vector = new Vector3();
  const ray = new Raycaster();
  const pack = (values: number[]) => values.map(v => Number(v.toFixed(5))).join(',');

  function project() {
    if (!pin) { marker.hidden = true; return; }
    vector.copy(pin).project(camera());
    marker.hidden = Math.abs(vector.x)>1 || Math.abs(vector.y)>1 || Math.abs(vector.z)>1;
    marker.style.left = ((vector.x+1)*50)+'%';
    marker.style.top = ((1-vector.y)*50)+'%';
  }
  function arm(on: boolean) {
    marking = on;
    canvas.classList.toggle('marking',on);
    mark.setAttribute('aria-pressed',String(on));
    mark.textContent = on ? 'Cancel marking' : 'Mark a spot';
  }
  function label() {
    return pin ? 'Spot marked · '+(pin.y-deck).toFixed(2)+' m above deck. ' : '';
  }
  function clear() {
    pin=undefined; arm(false); project();
    status.textContent=''; manual.hidden=true;
  }
  function restore(text: string | null) {
    const coords=readCoordinates(text,3);
    if (!coords) return;
    pin=new Vector3(coords[0],coords[1]+deck,coords[2]);
    status.textContent=label(); project();
  }
  function pick(x: number, y: number) {
    ray.setFromCamera(new Vector2(x,y),camera());
    const meshes: Mesh[] = [];
    for (const model of models()) model?.traverseVisible(o=>{if(o instanceof Mesh) meshes.push(o);});
    const hit=ray.intersectObjects<Mesh>(meshes,false).find(h=>{
      const material=h.object.material as MeshStandardMaterial;
      return !material.clippingPlanes?.some(p=>p.distanceToPoint(h.point)<0);
    });
    if (!hit) {status.textContent='Choose a visible surface of the vehicle.';return;}
    pin=hit.point; arm(false); project();
    status.textContent=label()+'Copy the view link to share it.';
  }
  mark.addEventListener('click',()=>{
    arm(!marking); manual.hidden=true;
    status.textContent=marking?'Tap a surface, or press Enter to mark the centre of the view.':label();
    if (marking) canvas.focus({preventScroll:true});
  });
  canvas.addEventListener('pointerdown',event=>{
    if (!marking || !event.isPrimary || event.button!==0) return;
    event.preventDefault();event.stopImmediatePropagation();
    const box=canvas.getBoundingClientRect();
    pick(2*(event.clientX-box.left)/box.width-1,1-2*(event.clientY-box.top)/box.height);
  },true);
  canvas.addEventListener('keydown',event=>{
    if (!marking) return;
    if (event.key==='Escape') {arm(false);status.textContent=label();}
    if (event.key==='Enter') {event.preventDefault();pick(0,0);}
  });
  share.addEventListener('click',async()=>{
    const url=new URL(location.href);
    url.searchParams.set('pose',pack(pose()));
    if (pin) url.searchParams.set('pin',pack([pin.x,pin.y-deck,pin.z]));
    else url.searchParams.delete('pin');
    input.value=url.href;
    try {
      await navigator.clipboard.writeText(url.href);
      manual.hidden=true;status.textContent=label()+'View link copied.';
    } catch {
      manual.hidden=false;input.focus();input.select();
      status.textContent=label()+'Copy the selected link.';
    }
  });
  return {project,clear,restore,enable(){mark.disabled=false;share.disabled=false;}};
}
