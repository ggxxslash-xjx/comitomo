import {floorView,regionBounds} from './venue.js';

function loadImage(src) {
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(Error('Map image unavailable'));
    image.src=src;
  });
}

export async function renderHallMap(hall,route,event) {
  const {region,view:[left,top,width,height]}=floorView(hall,event);
  const floor=await loadImage(new URL('./'+event.toLowerCase()+'-'+region+'.svg',import.meta.url).href);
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
  return {src:canvas.toDataURL('image/png'),width:canvas.width,height:canvas.height};
}

export async function exportPlanImage(plan, filename) {
  const canvas=document.createElement('canvas');
  canvas.width=1080;
  const ctx=canvas.getContext('2d');
  if (!ctx) throw Error('canvas unavailable');
  const entries=[];
  let y=36;
  function write(value,size,color,weight,padding) {
    ctx.font=weight+' '+size+'px system-ui, sans-serif';
    const lines=[];
    let line='';
    for (const char of String(value)) {
      if (char==='\n' || line && ctx.measureText(line+char).width>984) {
        lines.push(line);
        line='';
      }
      if (char!=='\n') line+=char;
    }
    lines.push(line);
    for (const line of lines) {
      entries.push({line,y,font:ctx.font,color});
      y+=Math.round(size*1.42);
    }
    y+=padding;
  }
  write(plan.title,55,'#482b1a',700,6);
  write(plan.subtitle,30,'#614a3b',500,22);
  for (const section of plan.sections) {
    write(section.heading,34,'#974d13',700,5);
    if (section.map) {
      const {src,width,height}=section.map;
      const drawHeight=Math.round(984*height/width);
      entries.push({image:await loadImage(src),y,height:drawHeight});
      y+=drawHeight+10;
    }
    section.rows.forEach(row=>write(row,30,'#322a24',500,5));
    y+=16;
  }
  const scale=Math.min(1,12000/(y+12));
  canvas.width=Math.round(1080*scale);
  canvas.height=Math.ceil((y+12)*scale);
  ctx.scale(scale,scale);
  ctx.fillStyle='#fffaf1';
  ctx.fillRect(0,0,1080,y+12);
  ctx.textBaseline='top';
  for (const entry of entries) {
    if (entry.image) {
      ctx.drawImage(entry.image,48,entry.y,984,entry.height);
      continue;
    }
    ctx.font=entry.font;
    ctx.fillStyle=entry.color;
    ctx.fillText(entry.line,48,entry.y);
  }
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
