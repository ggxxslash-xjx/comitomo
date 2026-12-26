export const legacyEditionKey=event=>'comike-together-v1'+(event==='C109'?'':':'+event);
export const profileEditionKey=(event,viewer)=>legacyEditionKey(event)+(viewer.local?'':':viewer:'+viewer.id);
export function moveLegacyEditions(storage,editions,viewer) {
  if (!viewer.importLegacy || viewer.local) return;
  for (const edition of editions) {
    const legacy=legacyEditionKey(edition), scoped=profileEditionKey(edition,viewer);
    for (const suffix of ['',':team-cache',':folded-items']) {
      try {
        const previous=storage.getItem(legacy+suffix);
        if (previous===null) continue;
        const existing=storage.getItem(scoped+suffix);
        if (existing===null) storage.setItem(scoped+suffix,previous);
        if (existing===null || existing===previous) storage.removeItem(legacy+suffix);
      } catch { /* Preserve the original when the browser cannot save the account copy. */ }
    }
  }
}
