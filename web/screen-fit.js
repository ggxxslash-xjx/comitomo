// Probe the current window, since a Home Screen app can be smaller than its display.
const fitKey='comitomo-screen-fit';
const viewport=document.querySelector('meta[name="viewport"]');
const initial=viewport.content;
let frame=0;
export function selectedFit() {
  return viewport.content.includes('viewport-fit=auto')?'auto':'cover';
}
function applyFit(mode) {
  viewport.content=initial.replace('viewport-fit=cover','viewport-fit='+mode);
  scheduleMeasurement();
}
export function setFit(mode) {
  applyFit(mode);
  try { localStorage.setItem(fitKey,mode); } catch {}
}
function measure() {
  frame=0;
  const app=document.querySelector('#app');
  const vv=window.visualViewport;
  const style=app.style;
  style.removeProperty('height');
  const bounds=app.getBoundingClientRect();
  const x=Math.floor(bounds.left+bounds.width/2);
  const atNormalScale=!vv || Math.abs(vv.scale-1)<0.01 && Math.abs(vv.offsetTop)<1 && vv.height>=window.innerHeight-2;
  // A larger physical display alone does not establish that a point can receive a tap.
  if (atNormalScale && !document.activeElement?.matches('input,textarea,[contenteditable=true]')) {
    const candidates=[window.innerHeight,vv?.height];
    if (Math.abs(screen.width-bounds.width)<2) candidates.push(screen.height);
    for (const bottom of candidates.filter(Number.isFinite).sort((a,b)=>b-a)) {
      if (bottom<=bounds.bottom+1) break;
      if (document.elementFromPoint(x,Math.floor(bottom)-1)) {
        style.height=(bottom-bounds.top)+'px';
        break;
      }
    }
  }
  const output=document.querySelector('[data-screen-metrics]');
  if (output) {
    const height=app.getBoundingClientRect().height;
    const size=(w,h)=>Math.round(w)+' × '+Math.round(h);
    output.textContent=[size(screen.width,screen.height),size(vv?.width ?? innerWidth,vv?.height ?? innerHeight),size(bounds.width,height)].join(' / ');
    const css=getComputedStyle(document.documentElement);
    document.querySelector('[data-screen-insets]').textContent=['--edge-top','--edge-bottom'].map(key=>css.getPropertyValue(key).trim()).join(' / ');
  }
}
export function scheduleMeasurement() {
  if (!frame) frame=requestAnimationFrame(measure);
}
export function installScreenFit() {
  let saved;
  try { saved=localStorage.getItem(fitKey); } catch {}
  const defaultFit=navigator.standalone===true?'auto':'cover';
  applyFit(saved==='auto' || saved==='cover'?saved:defaultFit);
  for (const event of ['pageshow','resize','orientationchange','focusout']) window.addEventListener(event,scheduleMeasurement);
  window.visualViewport?.addEventListener('resize',scheduleMeasurement);
}
