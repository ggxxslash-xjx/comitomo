// The Pages trial uses the static build plus public, explicitly selected assets.
// Its API is a separate deployment. No credentials belong in the browser build.
import './build-demo.mjs';
import {readFile,writeFile,mkdir,copyFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {translations} from '../web/translations.js';
import {releases} from '../web/releases.js';
import {offlineWorker} from './offline-worker.mjs';

const input=process.argv[2];
const endpoint=new URL(process.argv[3]);
if(!input || endpoint.protocol!=='https:' || endpoint.href!==endpoint.origin+'/trial/menu')
  throw Error('Expected a public asset directory and an HTTPS /trial/menu URL');
const demo=new URL('../dist/demo/',import.meta.url);
const out=new URL('../dist/try/',import.meta.url);
const profile=new URL('../profiles/try/',import.meta.url);
const read=(base,name)=>readFile(new URL(name,base),'utf8');
const write=(name,body)=>writeFile(new URL(name,out),body);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function replaceOnce(s,before,after) {
  if(s.split(before).length!==2)throw Error('Unexpected shared build marker: '+before);
  return s.replace(before,()=>after);
}

const example=JSON.parse(await readFile(join(input,'fixture/data.json'),'utf8'));
const files=['menu.png','moon.png','set.png','train.png','sky.png','winter.png'];
const images=await Promise.all(files.map(file=>readFile(join(input,'fixture',file))));
if(example.event!=='C109'||example.handle!=='demo_illustrator'||example.cover!==files[1]||
   example.items.length!==4||!example.items.every((p,i)=>p.image===files[i+2]&&p.name&&Number.isSafeInteger(p.price)))
  throw Error('Unexpected sample data');
example.files=images.map((b,i)=>({name:files[i],size:b.length,sha:digest(b)}));
const ocr=['jpn.traineddata.gz','worker.min.js','tesseract.min.js','tesseract-core-lstm.wasm.js'];
const licenses=['LICENSE.txt','NOTICE.txt','tesseract.js-LICENSE.md','tesseract.js-core-LICENSE','tesseract.min.js.LICENSE.txt','worker.min.js.LICENSE.txt'];
await rm(out,{recursive:true,force:true});
for(const dir of ['fixture','ocr'])await mkdir(new URL(dir+'/',out),{recursive:true});
for(const file of await readdir(demo)){
  if(file!=='provider-keys.js')await copyFile(new URL(file,demo),new URL(file,out));
}
for(const file of [...ocr,...licenses])await copyFile(join(input,'ocr',file),new URL('ocr/'+file,out));
for(const [i,b] of images.entries())await write('fixture/'+files[i],b);
await write('fixture/data.json',JSON.stringify({...example,files:undefined},null,2)+'\n');
await write('parse.js',await read(profile,'parse.js'));

// Only the shared shell and the enabled UI are sent to this origin.
const slots=new Map(Object.entries({
  imports:"import {parseCircleText} from './parse.js';\nimport {announcedCircleName} from './core.js';",
  capabilities:"const localDemo=true, providerAvailable=()=>liveEdition(), providerHeaders=()=>({}), hasUnlockedProviders=()=>false;",
  help:"const demoApiHelp='Trial import help', providerConfigError=demoApiHelp;\nconst providerCopy={savedPost:'Live privacy',query:'Live privacy',setup:demoApiHelp,monitor:demoApiHelp};",
  panel:'let openedTrialLink=false;\nconst example='+JSON.stringify(example)+';\nconst cloudEndpoint='+JSON.stringify(endpoint.href)+';\n'+await read(profile,'panel.js')+'\n'+await read(profile,'live.js'),
  locked:"function renderLocked(){root.textContent='読み込み中…'}",
  media:"  return liveStatus()+' · '+tr(manualMediaNote);",
  analysis:"function analysisNote(){return '';}",
  actions:`  if(action==='copy-trial')return copyTrialLink();
  if(action==='try-local')return tryReview();
  if(action==='x-discover' && target && liveEdition()){
    const c=local.circles.find(c=>c.id===target);
    return trialService.real(c)?xDiscoveryForm(c):flash(tr('Fictional only'));
  }
  if(action==='try-post'||action==='x-discover')return trialPanel();`,
  submit:`    if(type==='try-save' && formNode.elements.sheet.disabled)return;
    if(type==='example-save')return await saveExample(context);
    if(type==='try-save')return await saveTrial(field,context);
    if(type==='try-paste')return await parsePasted(field('post'),context);`,
  start:`    openViewer({id:'pages-try:'+appBase,paid:liveEdition()});
    if(!returningFromUpdate && !openedTrialLink && EVENT==='C109'){
      openedTrialLink=true;
      if(params.get('import')==='post')trialPanel();
      if(params.get('import')==='menu')tryReview();
    }`
}));
const app=(await read(demo,'app.js')).replace(/^\/\/ @standard(?: (\w+))?\n[\s\S]*?^\/\/ @endstandard$/gm,(_,key)=>{
  if(!key)return '';
  if(!slots.has(key))throw Error('Unknown or duplicate profile slot '+key);
  const content=slots.get(key);
  slots.delete(key);
  return content;
});
if(slots.size||/@(?:end)?standard|provider-keys|estimatedUsd|inputTokens|outputTokens|X_BEARER_TOKEN|OPENAI_API_KEY|chatgpt/i.test(app))
  throw Error('Invalid trial profile boundary');
await write('app.js',app);
await write('style.css',await read(demo,'style.css')+ '\n'+await read(profile,'style.css'));
for(const name of ['artwork.js','locale.js','screen-fit.js','profile-storage.js']){
  const text=await read(demo,name);
  await write(name,text.replaceAll("'comitomo-","'comitomo-try-").replace("'comike-together-v1","'comitomo-try-v1"));
}
const labels=JSON.parse(await read(profile,'labels.json'));
const hidden=/X read report|deduplication|^Site owner$|\{hits\}|\{posts\} posts|gpt|openai|api settings|provider key|api key|bearer token|x_bearer_token|api prepaid|api credits|api token|billing limit|project quota|usage limit|remaining budget|estimated analysis cost|US\$|^· Input$|^\/ output$/i;
const shared=Object.fromEntries(Object.entries(translations).filter(([key])=>!hidden.test(key)));
await write('translations.js','export const translations = '+JSON.stringify({...shared,...labels},null,2)+';\n');
const log=[...releases.filter(r=>r.version>106),{version:106,date:'2026-12-19',notes:['Sample release']},
  {version:105,date:'2026-12-19',notes:['Match creator','Match privacy']},
  {version:104,date:'2026-12-19',notes:['Cloud scan','Cloud policy','Cloud review']},
  {version:103,date:'2026-12-19',notes:['Open in Safari or Chrome before you start','First import warning','Trial import help']}];
const release='export const releases = '+JSON.stringify(log,null,2)+';\n';
await write('releases.js',release);
await write('app.webmanifest',(await read(demo,'app.webmanifest')).replaceAll('コミとも','コミとも 体験版'));
const csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://pbs.twimg.com; connect-src 'self' blob: https://pbs.twimg.com "+endpoint.origin+"; worker-src 'self' blob:; base-uri 'none'; object-src 'none'; form-action 'none'";
await write('index.html',replaceOnce(await read(demo,'index.html'),'<title>コミとも · C109</title>',
  '<title>コミとも｜C109 公開体験版（非公式）</title>\n  <meta name="referrer" content="no-referrer">\n  <meta http-equiv="Content-Security-Policy" content="'+csp+'">'));
const extra=['/parse.js',...files.map(f=>'/fixture/'+f)];
const base=replaceOnce(await read(demo,'sw.js'),"'/provider-keys.js'",extra.map(f=>JSON.stringify(f)).join(','));
const sw=replaceOnce(base,"  if (shell.includes(path)) {",`  if (${JSON.stringify(ocr)}.some(name=>path===basePath+'ocr/'+name)) {
    event.respondWith(caches.open(cacheName).then(async cache=>{
      const hit=await cache.match(path);
      if(hit)return hit;
      const res=await fetch(event.request);
      if(res.status===200&&!res.redirected)await cache.put(path,res.clone()).catch(()=>{});
      return res;
    }));
  } else if (shell.includes(path)) {`);
await write('sw.js',offlineWorker(sw.replace(/const releaseHash = '[a-f0-9]{64}';/,"const releaseHash = '';"),release));
console.log('Trial v'+releases[0].version+' built in dist/try/');
