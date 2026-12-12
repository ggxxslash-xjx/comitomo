// The installed app uses the browser window for layout. Screen dimensions are diagnostic only.
const fitKey='comitomo-screen-fit';
const viewport=document.querySelector('meta[name="viewport"]');
let frame=0;
export function selectedFit() {
  return viewport.content.includes('viewport-fit=auto')?'auto':'cover';
}
function applyFit(mode) {
  if (selectedFit()!==mode) viewport.content=viewport.content.replace(/viewport-fit=\w+/,'viewport-fit='+mode);
  scheduleMeasurement();
}
export function setFit(mode) {
  applyFit(mode);
  try { localStorage.setItem(fitKey,mode); } catch {}
}
function measure() {
  frame=0;
  const vv=window.visualViewport;
  const root=document.documentElement;
  // Only main is meant to scroll in the installed shell. After a keyboard
  // dismissal or resume, WebKit may still hit-test at the old document offset.
  if (document.visibilityState==='visible' && vv && Math.abs(vv.scale-1)<0.01 &&
      Math.abs(vv.height-root.clientHeight)<=2 && Math.abs(vv.width-root.clientWidth)<=2) {
    root.scrollTop=0;
    root.scrollLeft=0;
    if (document.body.scrollTop || document.body.scrollLeft) document.body.scrollTo(0,0);
  }
  const output=document.querySelector('[data-screen-metrics]');
  if (output) {
    const bounds=document.querySelector('#app').getBoundingClientRect();
    const size=(w,h)=>Math.round(w)+' × '+Math.round(h);
    output.textContent=[size(screen.width,screen.height),size(vv?.width ?? innerWidth,vv?.height ?? innerHeight),size(bounds.width,bounds.height)].join(' / ');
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
  if (saved==='auto' || saved==='cover') applyFit(saved);
  for (const event of ['pageshow','resize','orientationchange','focusout']) window.addEventListener(event,scheduleMeasurement);
  document.addEventListener('visibilitychange',scheduleMeasurement);
  window.visualViewport?.addEventListener('resize',scheduleMeasurement);
  window.visualViewport?.addEventListener('scroll',scheduleMeasurement);
  scheduleMeasurement();
}
