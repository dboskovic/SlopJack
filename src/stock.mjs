// All distances are in card widths. The shoe, loose cards and discards
// share a 63 x 89 mm footprint and 0.30 mm stock.
export const thickness=.30/63, aspect=89/63
export const lean=.59, step=thickness/Math.cos(lean)
export const drawPhase=.34, travel=1.12

// Parametrize the paper by distance along the slot, not its projected
// length. Negative distances lie flat, positive ones curve up into the shoe.
const radius=.081, turn=Math.PI/2-lean
export function stockPoint(d,y=0){
 const a=Math.min(turn,Math.max(0,d/radius)),tail=d-radius*a
 return [
  (radius+y)*Math.sin(a)+tail*Math.cos(a),
  radius-(radius+y)*Math.cos(a)+tail*Math.sin(a)
 ]
}
