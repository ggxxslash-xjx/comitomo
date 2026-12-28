import {t} from './locale.js';
import {localArtwork} from './artwork.js';
import {demoArtwork} from './demo-group.js';
import {aisleRadius,aisleSymbols,floorView,regionImage,regionBounds} from './venue.js';

function loadImage(src) {
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(Error('Map image unavailable'));
    image.src=src;
  });
}

// Keep only small, self-contained thumbnails in the exported plan.
export function sheetThumbnailer(demo) {
  const sheets=new Map(), cache=new Map();
  async function thumbnail(src,tile) {
    let image;
    if (tile) {
      if (!sheets.has(tile.file)) sheets.set(tile.file,loadImage(new URL('./'+tile.file,import.meta.url).href));
      image=await sheets.get(tile.file);
    } else image=await loadImage(src);
    const w=tile?image.naturalWidth/6:image.naturalWidth;
    const h=tile?image.naturalHeight/6:image.naturalHeight;
    const canvas=document.createElement('canvas');
    const scale=Math.min(128/w,128/h,1);
    canvas.width=Math.max(1,Math.round(w*scale));
    canvas.height=Math.max(1,Math.round(h*scale));
    canvas.getContext('2d').drawImage(image,tile?tile.column*w:0,tile?tile.row*h:0,w,h,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/png');
  }
  return (type,ids,preview)=>{
    const src=ids.filter(Boolean).map(id=>localArtwork(type,id)).find(Boolean) || preview;
    const tile=!src && demo && ids.map(demoArtwork).find(Boolean);
    if (!src && !tile) return '';
    const key=src || [tile.file,tile.column,tile.row].join(':');
    if (!cache.has(key)) cache.set(key,thumbnail(src,tile).catch(()=>''));
    return cache.get(key);
  };
}

export async function renderHallMap(hall,route,event) {
  const {region,view:[left,top,width,height]}=floorView(hall,event);
  const floor=await loadImage(new URL(regionImage(region,event),import.meta.url).href);
  const canvas=document.createElement('canvas');
  const scale=1080/width;
  canvas.width=1080;
  canvas.height=Math.ceil(height*scale);
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  ctx.translate(-left,-top);
  ctx.fillStyle='white';
  ctx.fillRect(left,top,width,height);
  ctx.drawImage(floor,...regionBounds(region,event));
  const radius=Math.max(5,width/57);
  ctx.lineJoin='round';
  ctx.lineCap='round';
  for (const leg of route.legs.filter(leg=>leg.hall===hall && leg.path.length)) {
    ctx.beginPath();
    ctx.moveTo(...leg.path[0]);
    for (const point of leg.path.slice(1)) ctx.lineTo(...point);
    ctx.lineTo(...route.mapped[leg.index-1].location.point);
    ctx.strokeStyle='white'; ctx.lineWidth=radius*.65; ctx.stroke();
    ctx.strokeStyle='#3647d9'; ctx.lineWidth=radius*.35; ctx.stroke();
  }
  const counts=new Map();
  for (const {location,index} of route.mapped.filter(m=>m.location?.hall===hall)) {
    const point=location.point.join(',');
    const offset=counts.get(point) || 0;
    counts.set(point,offset+1);
    const x=location.point[0]+offset*radius*1.5,y=location.point[1];
    ctx.beginPath(); ctx.arc(x,y,radius,0,2*Math.PI);
    ctx.fillStyle=index===1?'#a84218':'#3647d9'; ctx.fill();
    ctx.strokeStyle='white'; ctx.lineWidth=radius*.16; ctx.stroke();
    ctx.fillStyle='white'; ctx.font='bold '+radius*1.2+'px system-ui, sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(String(index),x,y);
  }
  for (const {point:[x,y],mode} of (route.rules || []).filter(r=>r.hall===hall)) {
    ctx.beginPath(); ctx.arc(x,y,aisleRadius,0,2*Math.PI);
    ctx.fillStyle='#a92618'; ctx.fill();
    ctx.fillStyle='white'; ctx.font='bold '+aisleRadius*1.8+'px system-ui, sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(aisleSymbols[mode],x,y);
  }
  return {src:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height};
}

export async function exportPlanImage(plan, filename) {
  const canvas=document.createElement('canvas');
  canvas.width=1080;
  const ctx=canvas.getContext('2d');
  if (!ctx) throw Error('canvas unavailable');
  const draw=[];
  const images=new Map();
  let y=36;
  function label(value,x,top,font,color,align='left') {
    draw.push(()=>{
      ctx.font=font; ctx.fillStyle=color; ctx.textAlign=align;
      ctx.fillText(value,x,top);
    });
  }
  function write(value,size,color,weight,padding,x=48,width=984) {
    const font=weight+' '+size+'px system-ui, sans-serif';
    ctx.font=font;
    let line='';
    for (const char of String(value)) {
      if (char==='\n' || line && ctx.measureText(line+char).width>width) {
        label(line,x,y,font,color);
        y+=Math.round(size*1.42); line='';
      }
      if (char!=='\n') line+=char;
    }
    label(line,x,y,font,color);
    y+=Math.round(size*1.42)+padding;
  }
  async function picture(src,x,top,width,height) {
    if (!images.has(src)) images.set(src,loadImage(src));
    const image=await images.get(src);
    const scale=Math.min(width/image.naturalWidth,height/image.naturalHeight);
    const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
    draw.push(()=>ctx.drawImage(image,x+(width-w)/2,top+(height-h)/2,w,h));
  }
  async function card(c) {
    const start=y;
    const frame=draw.length;
    y+=16;
    const top=y,x=158;
    draw.push(()=>{
      ctx.save();
      ctx.beginPath(); ctx.roundRect(73,top+1,70,70,7);
      ctx.fillStyle='#faf7f2'; ctx.fill();
      ctx.strokeStyle='#e6e8f0'; ctx.lineWidth=2; ctx.stroke();
      ctx.clip();
    });
    if (c.cover) await picture(c.cover,74,y+2,68,68);
    else draw.push(()=>{
      ctx.fillStyle='#4656a4'; ctx.font='bold 38px system-ui, sans-serif';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(c.initial,108,top+36,66);
    });
    draw.push(()=>ctx.restore());
    write([c.booth,c.badge].filter(Boolean).join(' · '),22,'#586375',600,2,x,1004-x);
    write((c.index?c.index+'.  ':'')+c.name,32,'#172b41',700,0,x,1004-x);
    if (c.total) write(t('To buy total')+' '+c.total,24,'#25476a',700,0,x,1004-x);
    y=Math.max(y,top+72)+12;
    for (const item of c.items) {
      const divider=y;
      draw.push(()=>{ctx.fillStyle='#dce2e7'; ctx.fillRect(72,divider,936,2);});
      y+=12;
      const row=y,left=item.image?142:76;
      if (item.image) await picture(item.image,76,y,54,54);
      label('× '+item.qty,1004,y,'bold 29px system-ui, sans-serif','#25476a','right');
      write(item.name,28,'#263d50',600,0,left,896-left);
      write(item.price,23,'#25476a',600,0,left,1004-left);
      if (item.note) write(item.note,22,'#586375',500,0,left,1004-left);
      y=Math.max(y,row+(item.image?54:0))+12;
    }
    const height=y-start;
    draw.splice(frame,0,()=>{
      ctx.beginPath(); ctx.roundRect(48,start,984,height,16);
      ctx.fillStyle='#ffffff'; ctx.fill();
      ctx.strokeStyle='#cdd8de'; ctx.lineWidth=2; ctx.stroke();
    });
    y+=12;
  }
  write(plan.title,55,'#172b41',700,6);
  write(plan.subtitle,30,'#586375',500,22);
  for (const section of plan.sections) {
    write(section.heading,34,'#264e70',700,5);
    if (section.map) {
      const {src,width,height}=section.map;
      const drawHeight=Math.round(984*height/width);
      await picture(src,48,y,984,drawHeight);
      y+=drawHeight+10;
    }
    section.rows.forEach(row=>write(row,30,'#263d50',500,5));
    for (const c of section.cards || []) await card(c);
    y+=16;
  }
  const scale=Math.min(1,12000/(y+12));
  canvas.width=Math.max(1,Math.round(1080*scale));
  canvas.height=Math.ceil((y+12)*scale);
  ctx.scale(scale,scale);
  ctx.fillStyle='#f5f7f7';
  ctx.fillRect(0,0,1080,y+12);
  ctx.textBaseline='top';
  for (const paint of draw) paint();
  const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if (!image) throw Error('png unavailable');
  downloadFile(image,filename);
}

export function downloadFile(blob,filename) {
  const url=URL.createObjectURL(blob);
  const link=Object.assign(document.createElement('a'),{href:url,download:filename});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
