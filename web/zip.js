// Store only. Use ZIP64 only for fields that no longer fit the classic format.
const max16=0xffff,max32=0xffffffff,chunkSize=1024*1024;
const signatures={local:0x04034b50,directory:0x02014b50,end:0x06054b50,end64:0x06064b50,locator:0x07064b50};
const pathPattern=/^[a-z0-9][a-z0-9_.-]*(?:\/[a-z0-9][a-z0-9_.-]*)*$/i;
const encoder=new TextEncoder();
const decoder=new TextDecoder('utf-8',{fatal:true});
const table=Uint32Array.from({length:256},(_,index)=>{
  let value=index;
  for (let bit=0;bit<8;bit++) value=(value>>>1)^((value&1)?0xedb88320:0);
  return value;
});
const validPath=name=>typeof name==='string' && name.length<=180 && pathPattern.test(name);
const invalid=()=>Error('The ZIP format is invalid or the file is damaged.');
async function checksum(file) {
  let result=0xffffffff;
  for (let at=0;at<file.size;at+=chunkSize) {
    const bytes=new Uint8Array(await file.slice(at,at+chunkSize).arrayBuffer());
    for (let i=0;i<bytes.length;i++) result=table[(result^bytes[i])&255]^(result>>>8);
  }
  return (result^0xffffffff)>>>0;
}
function record(length,signature) {
  const view=new DataView(new ArrayBuffer(length));
  view.setUint32(0,signature,true);
  return view;
}
function headerRecord(length,signature,name,extra) {
  const view=record(length+name.length+extra.byteLength,signature);
  const bytes=new Uint8Array(view.buffer);
  bytes.set(name,length);
  if (extra.byteLength) bytes.set(new Uint8Array(extra.buffer),length+name.length);
  return view;
}
function extra64(values) {
  if (!values.length) return new Uint8Array();
  const data=new DataView(new ArrayBuffer(4+8*values.length));
  data.setUint16(0,1,true);
  data.setUint16(2,8*values.length,true);
  values.forEach((value,i)=>data.setBigUint64(4+i*8,BigInt(value),true));
  return data;
}

export async function writeZip(entries) {
  const content=[],directory=[];
  let offset=0,directorySize=0;
  for (const [path,value] of entries) {
    if (!validPath(path)) throw invalid();
    const file=value instanceof Blob?value:new Blob([value]);
    const name=encoder.encode(path),size=file.size,crc=await checksum(file);
    const sizes=size>=max32?[size,size]:[];
    const localExtra=extra64(sizes);
    const extra=offset>=max32?extra64([...sizes,offset]):localExtra;
    const local=headerRecord(30,signatures.local,name,localExtra);
    local.setUint16(4,localExtra.byteLength?45:20,true);
    local.setUint16(12,33,true);
    local.setUint32(14,crc,true);
    local.setUint32(18,Math.min(size,max32),true);
    local.setUint32(22,Math.min(size,max32),true);
    local.setUint16(26,name.length,true);
    local.setUint16(28,localExtra.byteLength,true);
    const central=headerRecord(46,signatures.directory,name,extra);
    central.setUint16(4,extra.byteLength?45:20,true);
    central.setUint16(6,extra.byteLength?45:20,true);
    central.setUint16(14,33,true);
    central.setUint32(16,crc,true);
    central.setUint32(20,Math.min(size,max32),true);
    central.setUint32(24,Math.min(size,max32),true);
    central.setUint16(28,name.length,true);
    central.setUint16(30,extra.byteLength,true);
    central.setUint32(42,Math.min(offset,max32),true);
    content.push(local,file);
    directory.push(central);
    offset+=local.byteLength+size;
    directorySize+=central.byteLength;
  }
  if (entries.size>=max16 || offset>=max32 || directorySize>=max32) {
    const end64=record(56,signatures.end64),locator=record(20,signatures.locator);
    end64.setBigUint64(4,44n,true);
    end64.setUint16(12,45,true);
    end64.setUint16(14,45,true);
    end64.setBigUint64(24,BigInt(entries.size),true);
    end64.setBigUint64(32,BigInt(entries.size),true);
    end64.setBigUint64(40,BigInt(directorySize),true);
    end64.setBigUint64(48,BigInt(offset),true);
    locator.setBigUint64(8,BigInt(offset+directorySize),true);
    locator.setUint32(16,1,true);
    directory.push(end64,locator);
  }
  const end=record(22,signatures.end);
  end.setUint16(8,Math.min(entries.size,max16),true);
  end.setUint16(10,Math.min(entries.size,max16),true);
  end.setUint32(12,Math.min(directorySize,max32),true);
  end.setUint32(16,Math.min(offset,max32),true);
  return new Blob([...content,...directory,end],{type:'application/zip'});
}

// Independent read windows for local headers and directory records.
function reader(file) {
  let start=0,buffer=new ArrayBuffer(0);
  return async (at,length)=>{
    if (at<0 || length<0 || at+length>file.size) throw invalid();
    if (at<start || at+length>start+buffer.byteLength) {
      start=at;
      buffer=await file.slice(at,at+Math.max(length,65536)).arrayBuffer();
    }
    return new DataView(buffer,at-start,length);
  };
}
const u16=(v,i)=>v.getUint16(i,true), u32=(v,i)=>v.getUint32(i,true);
function u64(v,i) {
  const n=Number(v.getBigUint64(i,true));
  if (!Number.isSafeInteger(n)) throw invalid();
  return n;
}
async function directoryInfo(file,read) {
  let end=file.size-22;
  const e=await read(end,22);
  if (u32(e,0)!==signatures.end || u32(e,4) || u16(e,20) || u16(e,8)!==u16(e,10)) throw invalid();
  let count=u16(e,10),length=u32(e,12),start=u32(e,16);
  if (count===max16 || length===max32 || start===max32) {
    end-=76;
    const ext=await read(end,76);
    if (u32(ext,0)!==signatures.end64 || u64(ext,4)!==44 || u64(ext,16) ||
        u64(ext,24)!==u64(ext,32) || u32(ext,56)!==signatures.locator ||
        u32(ext,60) || u64(ext,64)!==end || u32(ext,72)!==1) throw invalid();
    count=u64(ext,32); length=u64(ext,40); start=u64(ext,48);
    if (Math.min(count,max16)!==u16(e,10) || Math.min(length,max32)!==u32(e,12) ||
        Math.min(start,max32)!==u32(e,16)) throw invalid();
  }
  if (start+length!==end || count>length/47 || count>start/31) throw invalid();
  return {count,start,end};
}
function fields(extra,size,offset) {
  const large=size===max32,far=offset===max32;
  if (!large && !far) return {size,offset};
  const length=(large?16:0)+(far?8:0);
  if (extra.byteLength!==length+4 || u16(extra,0)!==1 || u16(extra,2)!==length) throw invalid();
  if (large) {
    size=u64(extra,4);
    if (u64(extra,12)!==size) throw invalid();
  }
  if (far) offset=u64(extra,large?20:4);
  return {size,offset};
}
async function header(read,at,limit,central) {
  const length=central?46:30,base=central?2:0;
  const h=await read(at,length);
  const flags=u16(h,base+6);
  const nameLength=u16(h,base+26);
  const extraLength=u16(h,base+28);
  const next=at+length+nameLength+extraLength+(central?u16(h,32):0);
  if (u32(h,0)!==(central?signatures.directory:signatures.local) || (central && u16(h,34)) ||
      flags&~0x800 || u16(h,base+8)!==0 || nameLength>180 || next>limit) throw invalid();
  const sizeAt=base+22;
  if (u32(h,sizeAt-4)!==u32(h,sizeAt)) throw invalid();
  const bytes=await read(at+length,nameLength);
  const name=decoder.decode(new Uint8Array(bytes.buffer,bytes.byteOffset,nameLength));
  if (!validPath(name)) throw invalid();
  const extra=await read(at+length+nameLength,extraLength);
  return {name,flags,next,crc:u32(h,base+14),...fields(extra,u32(h,sizeAt),central?u32(h,42):undefined)};
}

export async function readZip(file,{asBlobs=false}={}) {
  const read=reader(file),local=reader(file);
  const {count,start,end}=await directoryInfo(file,read);
  const entries=new Map(),ranges=[];
  let cursor=start;
  for (let i=0;i<count;i++) {
    const entry=await header(read,cursor,end,true);
    const {name,offset,size,flags,crc}=entry;
    if (entries.has(name) || offset+30>start) throw invalid();
    const h=await header(local,offset,start,false);
    const finish=h.next+size;
    if (h.name!==name || h.flags!==flags || h.crc!==crc || h.size!==size || finish>start) throw invalid();
    entries.set(name,null);
    ranges.push({offset,finish,body:h.next,name,crc});
    cursor=entry.next;
  }
  if (cursor!==end) throw invalid();
  let at=0;
  for (const {offset,finish,body,name,crc} of ranges.sort((a,b)=>a.offset-b.offset)) {
    if (offset!==at) throw invalid();
    const blob=file.slice(body,finish);
    if (await checksum(blob)!==crc) throw invalid();
    entries.set(name,asBlobs?blob:new Uint8Array(await blob.arrayBuffer()));
    at=finish;
  }
  if (at!==start) throw invalid();
  return entries;
}
