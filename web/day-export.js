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
    section.rows.forEach(row=>write(row,30,'#322a24',500,5));
    y+=16;
  }
  if (y>12000) throw Error('canvas too tall');
  canvas.height=y+12;
  ctx.fillStyle='#fffaf1';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.textBaseline='top';
  for (const entry of entries) {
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
