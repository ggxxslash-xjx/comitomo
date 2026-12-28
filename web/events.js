import {venueId} from './venue-ids.js';
// COMITIA and its regional editions can use the same halls and booth notation as Comiket.
export const mentionsComitia = value => /comitia|コミティア|こみてぃあ|(?:ティア|てぃあ|\btia)\s*[-#]?\s*\d{2,3}(?!\d)|(?:関西|関東|名古屋|北海道|九州|東北|新潟|みちのく|関|名|北)ティア|関コミ\s*\d/i.test(String(value ?? '').normalize('NFKC'));
export const eventNumbers=text=>[...text.normalize('NFKC').matchAll(/(?:コミックマーケット|コミケット|コミケ|[冬夏]コミ|\b(?:comic\s*market|comiket|C))\s*(\d{3})(?!\d)/gi)].map(m=>'C'+m[1]);
export const editions = {
  C109:{year:2026,season:'冬コミ',range:'12/29–31',dates:[29,30,31],month:12,weekdays:'火水木',
    days:['12/29 Tue','12/30 Wed','12/31 Thu'],absent:{3:[venueId.east1 + ':イ',venueId.east7 + ':N',venueId.east7 + ':O'],2:[venueId.west2 + ':き']}},
  C108:{year:2026,season:'夏コミ',range:'8/15–16',dates:[15,16],month:8,weekdays:'土日',
    days:['8/15 Sat','8/16 Sun'],absent:{2:[venueId.east1 + ':イ',venueId.east7 + ':N',venueId.east7 + ':O']}}
};
// The edition remains active until midnight in Tokyo after its final day.
export function editionEnded(event,at=Date.now()) {
  const {year,month,dates}=editions[event];
  return at>=Date.UTC(year,month-1,dates.at(-1)+1,-9);
}
export const defaultEdition = 'C109';
export const editionExists = value => Object.hasOwn(editions,value);
export const editionMap = event => 'https://www.comiket.co.jp/info-c/'+event+'/'+event+'AppealEnclosure.pdf';
export const editionInfo = event => 'https://www.comiket.co.jp/info-a/'+event+'/'+event+'Info.html';
export const previousEdition = event => {
  const previous='C'+(Number(event.slice(1))-1);
  return editionExists(previous)?previous:null;
};
export const editionTickets=event=>event==='C109'?'https://www.comiket.co.jp/info-a/C109/C109EntryTicket2.html':editionInfo(event);

// Selected dates use one-based event days. Never query an unrelated event/day.
export function passageDay(at=Date.now()) {
  const jst=new Date(at+9*3600000);
  if (jst.getUTCFullYear()!==2026 || jst.getUTCMonth()!==11 ||
      jst.getUTCHours()<7 || jst.getUTCHours()>=18) return 0;
  return editions.C109.dates.indexOf(jst.getUTCDate())+1;
}
