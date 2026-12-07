const limit=100*1024*1024;
const fileLimit=5000;
const signatures={local:0x04034b50,directory:0x02014b50,end:0x06054b50};
const pathPattern=/^[a-z0-9][a-z0-9_.-]*(?:\/[a-z0-9][a-z0-9_.-]*)*$/i;
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true});
const table=Uint32Array.from({length:256},(_,index)=>{
  let value=index;
  for (let bit=0;bit<8;bit++) value=(value>>>1)^((value&1)?0xedb88320:0);
  return value;
});
function checksum(bytes) {
  let result=0xffffffff;
  for (const byte of bytes) result=table[(result^byte)&0xff]^(result>>>8);
  return (result^0xffffffff)>>>0;
}
const validPath=name=>typeof name==='string' && name.length<=180 && pathPattern.test(name);
const invalid=()=>Error('The ZIP format is invalid or the file is damaged.');
const tooLarge=()=>Error('The ZIP exceeds 100 MB or contains too many files.');

export async function writeZip(entries) {
  if (entries.size>fileLimit) throw tooLarge();
  const content=[], directory=[];
  let offset=0,directorySize=0;
  for (const [path,value] of entries) {
    if (!validPath(path)) throw invalid();
    const file=value instanceof Blob?value:new Blob([value]);
    const name=encoder.encode(path), size=file.size;
    if (offset+size+directorySize+22+76+2*name.length>limit) throw tooLarge();
    const crc=checksum(new Uint8Array(await file.arrayBuffer()));
    const local=new DataView(new ArrayBuffer(30));
    local.setUint32(0,signatures.local,true);
    local.setUint16(4,20,true);
    local.setUint16(12,33,true);
    local.setUint32(14,crc,true);
    local.setUint32(18,size,true);
    local.setUint32(22,size,true);
    local.setUint16(26,name.length,true);
    const record=new DataView(new ArrayBuffer(46));
    record.setUint32(0,signatures.directory,true);
    record.setUint16(4,20,true);
    record.setUint16(6,20,true);
    record.setUint16(14,33,true);
    record.setUint32(16,crc,true);
    record.setUint32(20,size,true);
    record.setUint32(24,size,true);
    record.setUint16(28,name.length,true);
    record.setUint32(42,offset,true);
    content.push(local.buffer,name,file);
    directory.push(record.buffer,name);
    offset+=30+name.length+size;
    directorySize+=46+name.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,signatures.end,true);
  end.setUint16(8,entries.size,true);
  end.setUint16(10,entries.size,true);
  end.setUint32(12,directorySize,true);
  end.setUint32(16,offset,true);
  return new Blob([...content,...directory,end.buffer],{type:'application/zip'});
}

export async function readZip(file) {
  if (file.size>limit) throw tooLarge();
  const data=await file.arrayBuffer(), bytes=new Uint8Array(data), view=new DataView(data);
  const u16=offset=>view.getUint16(offset,true), u32=offset=>view.getUint32(offset,true);
  const end=bytes.length-22;
  if (end<0 || u32(end)!==signatures.end || u16(end+4) || u16(end+6) || u16(end+20)) throw invalid();
  const count=u16(end+10), start=u32(end+16);
  if (count>fileLimit) throw tooLarge();
  if (u16(end+8)!==count || start+u32(end+12)!==end) throw invalid();
  const entries=new Map(), ranges=[];
  let cursor=start;
  for (let i=0;i<count;i++) {
    if (cursor+46>end || u32(cursor)!==signatures.directory || u16(cursor+34)) throw invalid();
    const flags=u16(cursor+8), method=u16(cursor+10), crc=u32(cursor+16), size=u32(cursor+24);
    const length=u16(cursor+28), beforeName=cursor+46, afterName=beforeName+length;
    const next=afterName+u16(cursor+30)+u16(cursor+32), local=u32(cursor+42);
    if (flags&~0x800 || method!==0 || u32(cursor+20)!==size || next>end || local+30>start) throw invalid();
    const name=decoder.decode(bytes.subarray(beforeName,afterName));
    if (!validPath(name) || entries.has(name) || u32(local)!==signatures.local ||
        u16(local+6)!==flags || u16(local+8)!==method || u32(local+14)!==crc ||
        u32(local+18)!==size || u32(local+22)!==size || u16(local+26)!==length) throw invalid();
    const localName=local+30, body=localName+length+u16(local+28), finish=body+size;
    if (finish>start || decoder.decode(bytes.subarray(localName,localName+length))!==name) throw invalid();
    const content=bytes.subarray(body,finish);
    if (checksum(content)!==crc) throw invalid();
    entries.set(name,content);
    ranges.push([local,finish]);
    cursor=next;
  }
  let offset=0;
  for (const [from,to] of ranges.sort((a,b)=>a[0]-b[0])) {
    if (from!==offset) throw invalid();
    offset=to;
  }
  if (cursor!==end || offset!==start) throw invalid();
  return entries;
}
