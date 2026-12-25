/* Neutral offline renders from the same licensed meshes, with illustrative fabric tint. */
export const STUDIO_COLORS = { navy:0x203451,black:0x252525,cream:0xd5c6a5,burgundy:0x713645,forest:0x345847,brown:0x59402d };
const views = [0, 90, 180];
const styles = ['agbada','long','short','polo'];
const cache = new Map();
function loadImage(src) {
  if (!cache.has(src)) {
    const loading = new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Preview unavailable'));img.src=src;});
    cache.set(src,loading);loading.catch(()=>cache.delete(src));
  }
  return cache.get(src);
}
export function stillPaths(style, angle) {
  const safeStyle = styles.includes(style) ? style : 'agbada';
  const safeAngle = views.includes(angle) ? angle : 0;
  const prefix = new URL('../models/previews/'+safeStyle+'-'+safeAngle,import.meta.url).href;
  return { image: prefix+'.webp', mask:prefix+'-mask.webp' };
}
export function tintPixels(pixels, mask, color) {
  const rgb=[color>>16&255,color>>8&255,color&255];
  for(let i=0;i<pixels.length;i+=4){
    const a=mask[i]/255;if(a<.03)continue;
    const l=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
    const shade=Math.min(1.55,l/180), highlight=Math.max(0,l-215)*.25;
    for(let c=0;c<3;c++)pixels[i+c]=Math.round(pixels[i+c]*(1-a)+Math.min(255,rgb[c]*shade+highlight)*a);
  }
  return pixels;
}
export async function renderStill(canvas,img,style,angle,color,isCurrent) {
  const {image,mask}=stillPaths(style,angle);
  const [base,selection]=await Promise.all([loadImage(image),loadImage(mask)]);
  if(!isCurrent())return;
  img.src=image;img.hidden=false;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return;
  canvas.width=base.naturalWidth;canvas.height=base.naturalHeight;
  ctx.drawImage(base,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(selection,0,0,canvas.width,canvas.height);
  const selectionPixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  tintPixels(pixels.data,selectionPixels.data,STUDIO_COLORS[color]??STUDIO_COLORS.cream);
  ctx.putImageData(pixels,0,0);canvas.classList.add('is-ready');img.hidden=true;
}
