import assert from 'node:assert/strict';
export const act=(page,name,id)=>page.locator('[data-action="'+name+'"]'+(id===undefined?'':'[data-id="'+id+'"]')+':visible').first();
export const dlg=p=>p.locator('#dialog[open]');
export const form=(p,name)=>p.locator('form[data-form="'+name+'"]:visible');
export const submit=(p,name)=>form(p,name).locator('[type=submit]').click();
export const field=(p,name)=>dlg(p).locator('[name="'+name+'"]');
export const nav=(p,tab)=>act(p,'nav',tab).click();
export const day=(p,number)=>act(p,'day',number).click();
export async function close(p){if(await dlg(p).isVisible()) await act(dlg(p),'close').click();}
export async function sync(p){await nav(p,'team');await clickResponse(p,act(p,'sync'),'/api/team');}
export async function clickResponse(p,button,path){
  await Promise.all([p.waitForResponse(r=>new URL(r.url()).pathname===path && r.ok()),button.click()]);
}
function checklist(rows){
  return ['Header,ComicMarketCD-ROMCatalog,ComicMarket108,UTF-8,Web 1.108.1',...rows.map((c,i)=>{
    const [block,number]=c.booth.split('-'),cells=Array(26).fill('');
    Object.assign(cells,{0:'Circle',1:String(i+1),2:String(c.day),5:c.day===1?'土':'日',6:c.hall,7:block,8:number,10:c.name,14:'https://x.com/'+c.x,17:'private-catalog-note'});
    return cells.map(v=>'"'+v.replaceAll('"','""')+'"').join(',');
  })].join('\r\n');
}
export async function importCircles(p,rows){
  await nav(p,'circles');await act(p,'import').click();
  await field(p,'file').setInputFiles({name:'generated-checklist.csv',mimeType:'text/csv',buffer:Buffer.from(checklist(rows))});
  await submit(p,'catalog');
  assert.match(await form(p,'catalog-confirm').innerText(),new RegExp('Found '+rows.length+' circles'));
  for(const color of await dlg(p).locator('.catalog-color select').all())await color.selectOption('must');
  await submit(p,'catalog-confirm');await dlg(p).waitFor({state:'hidden'});
}
