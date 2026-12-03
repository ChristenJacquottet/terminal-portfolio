import {Group,TextureLoader} from 'three';
import {radioCardUrl,radioSwitchgear} from './radio-switchgear';
import { books, hang, personalMap, place, prepareReunionFrame, racquet } from './props';
import { mergeStaticLeaves } from './desk';

// Deck-relative metres. The liner is at z = -1.92 and the galley bulkhead
// faces the operator at x = +0.2775. Both portholes open through this liner.
export function forwardKeepsakes(frame:Group|undefined, skull:Group|undefined, redraw:()=>void){
  const group=new Group();
  group.name='Radio keepsakes';
  const map=personalMap(redraw);
  map.name='Travel map and postcards';
  map.position.set(-1.004,1.754,-1.916);
  group.add(map);
  if(frame){
    prepareReunionFrame(frame);
    frame.name='Réunion print';
    group.add(hang(frame,-.745,1.077,-1.92,.24));
  }
  if(skull){
    skull.rotation.set(Math.PI/2,0,-Math.PI/2,'ZYX');
    skull.name='Dallas steer skull';
    group.add(hang(skull,-.14,1.88,-1.92,.20));
  }
  const volumes=books(9);
  mergeStaticLeaves('books',volumes);
  const shelfBooks=place(volumes,-1.238,-1.8,{width:.24,y:1.3705,shadow:false});
  shelfBooks.name='Radio shelf books';
  group.add(shelfBooks);
  const bat=racquet();
  bat.rotation.x=Math.PI/2;
  const holder=hang(bat,0,0,0,.66);
  holder.name='Taylor racquet';
  holder.rotation.y=-Math.PI/2;
  holder.position.set(.266,1.26,-.99);
  group.add(holder);
  group.add(radioSwitchgear(new TextureLoader().load(radioCardUrl,redraw)));
  for(const part of group.children)mergeStaticLeaves(part.name,part);
  return group;
}
