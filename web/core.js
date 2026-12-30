import {extraEntryTickets} from './deployment.js';
import {venueId} from './venue-ids.js';
import {t} from './locale.js';
import {defaultEdition,editions,mentionsComitia,eventNumbers} from './events.js';
export const HALLS = [venueId.east1, venueId.east2, venueId.east3, venueId.east7, venueId.west1, venueId.west2, venueId.south1, venueId.south2];
// Only the numbered stands on the C109 corporate plans. Do not infer
// locations from a number range: some three-digit stands are also listed.
const corporateIds={
  '西3':'1111 1121 1122 1123 1124 1131 1132 1133 1134 1141 1151 1221 1222 1223 1224 1225 1226 1231 1232 1233 1234 1235 1236 1241 1242 1911 1912 1913 1914 1921 1922 1923',
  '西4':'1161 1162 1171 1172 1173 1174 1271 1272 1321 1322 1323 1324 1331 1332 1333 1334 1341 1351 1352 1353 1361 1421 1422 1423 1424 1431 1441 1451 1461 1931 1932 1933 1941 1942 1943',
  '南3':'111 112 121 122 911 912 913 2121 2122 2141 2221 2222 2231 2232 2233 2234 2235 2241 2242 2243 2311 2312 2313 2321 2322 2323 2324 2331 2332 2333 2334 2341 2342 2343 2344 2345 2911 2912 2913 2914 2915 2916',
  '南4':'2411 2421 2422 2423 2424 2431 2432 2433 2434 2441 2511 2521 2522 2523 2531 2541 2621 2641'
};
export const corporateHalls=Object.keys(corporateIds);
const corporateIndex=new Map(corporateHalls.flatMap(h=>corporateIds[h].split(' ').map(code=>[code,h])));
export const corporateHall=(code,event=defaultEdition)=>event==='C109'?corporateIndex.get(norm(code)):undefined;

// Each visit has its own sales window. Undated entries can still resolve to a later visit.
export function visitEnded(circle,event,at=Date.now()) {
  const {year,month,dates}=editions[event];
  const date=dates[circle.day-1] ?? dates.at(-1);
  const corporate=corporateHalls.includes(circle.hall) || corporateHall(circle.booth,event);
  const close=corporate && date!==dates.at(-1)?17:16;
  return at>=Date.UTC(year,month-1,date,close-9);
}

export const id = () => crypto.randomUUID();
export const yen = n => '¥' + n.toLocaleString('ja-JP');
export const integer = (n, min = 0, max = 9999999) => Math.min(max, Math.max(min, Math.trunc(Number(n) || 0)));
export const price = n => n == null || n === '' ? null : integer(n);
export const norm = value => String(value ?? '').normalize('NFKC').trim();
export const titleKey = value => norm(value).toLowerCase().replace(/\s+/g, '');
export const cleanName = value => String(value ?? '').trim().slice(0, 160);
export const handle = value => norm(value).replace(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0].match(/^[a-z0-9_]{1,15}$/i)?.[0]?.toLowerCase() || '';
export const accountLabel = (name,x) => !!handle(x) && titleKey(name)==='@'+handle(x);
// Keep stable source URLs in backups and shared records. Select the rendition only at read time.
export function xPhotoSize(url,size='orig') {
  const match=typeof url==='string' && url.match(/^(https:\/\/pbs\.twimg\.com\/media\/[\w-]+)(?:\.(jpe?g|png|webp))?$/);
  if (!match || !['orig','large'].includes(size)) return '';
  const format=match[2]==='jpeg'?'jpg':match[2] || 'jpg';
  return match[1]+'?format='+format+'&name='+size;
}
// Keep page one under the original storage key. Additional keys follow the photo,
// not its position, so an updated announcement cannot reuse an old page by index.
export function menuPages(circle) {
  const first=circle.menuArt?.url;
  if (!xPhotoSize(first)) return Number.isInteger(circle.localMenuCount) && circle.localMenuCount>0 && circle.localMenuCount<=8 ?
    Array.from({length:circle.localMenuCount},(_,i)=>({type:i?'menu_local'+(i+1):'menu',url:''})) : [];
  const pages=[],seen=new Set();
  const add=url=>{
    if (pages.length>=4 || !xPhotoSize(url)) return;
    const media=url.split('/').pop().split('.')[0];
    if (seen.has(media)) return;
    seen.add(media);
    pages.push({url,type:pages.length?'menu_'+media:'menu'});
  };
  add(first);
  if (Array.isArray(circle.menuArt.pages)) {
    circle.menuArt.pages.forEach(add);
  } else {
    // Legacy imports retained the source photo on each crop, but only one sheet.
    const source=postUrl(circle.menuSource || circle.menuAnalyzedPost);
    for (const p of circle.products || []) {
      if (!p || p.privateHistory || !p.art?.box || (p.source && postUrl(p.source)!==source)) continue;
      add(p.art.url);
    }
  }
  return pages;
}
export function postUrl(value) {
  const match = norm(value).match(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:[\w]{1,15}\/status|i\/web\/status)\/(\d{5,24})(?:[/?#]|$)/i);
  return match ? 'https://x.com/i/web/status/' + match[1] : '';
}
export function hallName(value) {
  const match = norm(value).replace(/東/g, venueId.east).match(/([东西南])\s*(?:地区\s*)?([1-8])?/);
  if (!match) return '';
  const hall = match[1] + (match[2] || '');
  return HALLS.includes(hall) || corporateHalls.includes(hall) || /^[东西南]$/.test(hall) ? hall : '';
}
export function dayNumber(value, fallback = 2, event = defaultEdition) {
  const text = norm(value);
  const edition = editions[event];
  const match = text.match(/(?:^|[^0-9])(\d{1,2})\s*[\/月.-]\s*(\d{1,2})(?![0-9])/);
  const year=text.match(/(?:^|\D)((?:19|20)\d\d)\s*[年月./-]/)?.[1];
  if (year && Number(year)!==edition.year) return 0;
  const date=match && Number(match[1])===edition.month ? edition.dates.indexOf(Number(match[2]))+1 : 0;
  if (match && !date) return 0;
  const weekday = [
    [/火|周二|星期二|Tuesday/i,'火'], [/水|周三|星期三|Wednesday/i,'水'], [/木|周四|星期四|Thursday/i,'木'],
    [/土|周六|星期六|Saturday/i,'土'], [/^日(?:曜(?:日)?)?$|周日|星期[日天]|Sunday|[（(]日[)）]/i,'日']
  ].find(([pattern])=>pattern.test(text))?.[1];
  if (weekday) {
    const day=edition.weekdays.indexOf(weekday)+1;
    return date && date!==day ? 0 : day;
  }
  if (date) return date;
  if (/^(?:[月金](?:曜日?)?|周[一五]|星期[一五]|Monday|Friday)$/i.test(text)) return 0;
  const ordinal = Number(text.match(/^(?:第\s*)?([123])(?:\s*(?:日目|天))?$/)?.[1]);
  return ordinal ? (ordinal<=edition.days.length?ordinal:0) : fallback;
}
const boothPattern = /([\p{Script=Hiragana}\p{Script=Katakana}A-Za-z]{1,2})[\s–－-]*(\d{1,3})\s*[-–－]?\s*(ab|a|b)(?![a-z])/iu;
export function boothName(value) {
  const text = norm(value).replace(/ホール|ブロック|スペース|地区/g, ' ').replace(/[「」“”]/g, '').replace(/[aA]\s*[・/／]\s*[bB]/g, 'ab');
  const corporate=text.match(/^(?:[西南][34]\s*)?(?:企業)?(?:ブース)?\s*(?:番号|No\.?)?\s*[:#]?\s*(\d{3,4})$/i);
  if (corporate && corporateHall(corporate[1])) return corporate[1];
  const whole=text.match(/^([ァ-ンぁ-んA-Za-z])\s*[-–－]?\s*(\d{1,2})$/);
  if (whole && Number(whole[2])) return whole[1]+'-'+whole[2].padStart(2,'0');
  const code = text.match(boothPattern);
  if (!code) return '';
  return code[1] + '-' + code[2].padStart(2, '0') + code[3].toLowerCase();
}
export function circleKey(c) {
  return [c.day, titleKey(c.name)].join(':');
}
export function sameCircle(a,b) {
  if (a.day !== b.day) return false;
  if (a.hall && b.hall && a.hall !== b.hall && !a.hall.startsWith(b.hall) && !b.hall.startsWith(a.hall)) return false;
  if (!compatibleBooth(a.booth,b.booth)) return !!a.x && a.x===b.x && placementBoothMatches(a.booth,b.booth);
  // An unsuffixed table number alone cannot identify two circles as the same.
  return !!(a.booth && b.booth && /[ab]$/i.test(a.booth) && a.hall && b.hall) || !!(a.x && a.x===b.x) || circleKey(a) === circleKey(b);
}
export const circlePriorities=['must','want','optional','hold'];
export const circlePriority=value=>circlePriorities.includes(value)?value:value==='high'?'must':'want';
export const priorityRank=value=>circlePriorities.indexOf(circlePriority(value));
export const ticketTypes = {
  ...extraEntryTickets,
  early: {rank:1, label:'Early entry'},
  am: {rank:2, label:'Morning entry'},
  pm: {rank:4, label:'Afternoon entry'}
};
export const entryTickets = Object.keys(ticketTypes);
export const entryTicket = value => entryTickets.includes(value) ? value : '';
const ticketRank = value => ticketTypes[entryTicket(value)]?.rank ?? 3;

export function activeEntryTickets(tickets) {
  return Object.fromEntries(Object.entries(tickets || {}).filter(
    ([day, value]) => ['1', '2', '3'].includes(day) && entryTicket(value)
  ));
}
export const sameCircleIdentity=(a,b)=>{
  const left=handle(a.x), right=handle(b.x);
  if (left && right) return left===right;
  return !!titleKey(a.name) && titleKey(a.name)===titleKey(b.name);
};

export const inheritedEdition=circle=>circle.inheritedFrom || circle.carriedFrom || '';
export function inheritCircles(current,previous,fromEdition) {
  const seen=new Set(current.inheritedCircleIds || []);
  const matched=new Set();
  let changed=false;
  for (const source of previous.circles || []) {
    if (!source?.id || !cleanName(source.name)) continue;
    const existing=current.circles.filter(circle=>sameCircleIdentity(circle,source));
    const priority=circlePriority(source.priority);
    if (!seen.has(source.id)) {
      seen.add(source.id);
      changed=true;
      if (!existing.length) {
        const circle={id:id(),name:xDisplayName(source.name,fromEdition).artist,...(source.artist?{artist:xDisplayName(source.artist,fromEdition).artist}:{}),x:handle(source.x),day:0,hall:'',booth:'',products:[],shared:false,
          priority,inheritedFrom:fromEdition};
        current.circles.push(circle);
        matched.add(circle.id);
      }
    }
    for (const circle of existing) {
      if (matched.has(circle.id) || (circle.shared && !source.shared)) continue;
      matched.add(circle.id);
      if (!circle.artist && source.artist) { circle.artist=xDisplayName(source.artist,fromEdition).artist; changed=true; }
      if (!inheritedEdition(circle)) {
        circle.carriedFrom=fromEdition;
        // Keep an edition's existing non-default priority, including records made before priorityEdited was introduced.
        if (priorityRank(circle.priority)!==priorityRank('want')) circle.priorityEdited=true;
        changed=true;
      }
      if (inheritedEdition(circle)===fromEdition && !circle.priorityEdited && circlePriority(circle.priority)!==priority) {
        circle.priority=priority;
        changed=true;
      }
    }
  }
  if (changed) current.inheritedCircleIds=[...seen];
  return changed;
}

const announcedBooth=/([東东西南])\s*(?:地区\s*)?(?:([1237])\s*(?:ホール|館|馆)?)?\s*[‐‑–—―−:：・-]?\s*["“「『(]?([ァ-ンぁ-んA-Za-z])["”」』)]?\s*(?:ブロック)?\s*[‐‑–—―−-]?\s*(\d{1,2})\s*(ab|a\s*[・/]\s*b|a|b)(?![a-z])/gi;

// An allocation for both halves covers either catalog entry, but a and b alone differ.
function compatibleBooth(a,b) {
  if (!a || !b) return true;
  return a===b || ['a','b'].some(side=>a.replace(/ab$/,side)===b.replace(/ab$/,side));
}

// A day or hall may be absent from the post or less precise than the saved value.
function placementBoothMatches(a,b) {
  if (compatibleBooth(a,b)) return true;
  const table=code=>code.replace(/(\d)(?:ab|a|b)$/,'$1');
  return (a===table(a) || b===table(b)) && table(a)===table(b);
}
export function compatiblePlacement(a,b) {
  return !a || !b || ((!a.day || !b.day || a.day===b.day) &&
    placementBoothMatches(a.booth?.toLowerCase(),b.booth?.toLowerCase()) &&
    (!a.hall || !b.hall || a.hall.startsWith(b.hall) || b.hall.startsWith(a.hall)));
}

// Call only on an eligible announcement. A quoted title on its own can be a book.
// A separate line must identify the circle explicitly. Otherwise require the booth next to the name.
export function announcedCircleName(text,place) {
  const caption=norm(text);
  if (mentionsComitia(caption) || /ゲスト参加|一般参加|売り子|お手伝い|落選|今回は欠席|不参加/.test(caption)) return;
  const names=new Set();
  for (const line of text.split(/[\r\n]+/)) {
    const row=line.trim();
    if (/委託|ゲスト|合同誌|他サークル|欠席/.test(row)) continue;
    if (corporateHalls.includes(place?.hall)) {
      const named=norm(row).match(/(?:ブース(?:番号)?|No\.?)\s*[:#]?\s*(\d{3,4})\s*[(「『]([^()「」『』]{1,100})[)」』]/i);
      if (named && named[1]===place.booth && !/税込|税抜|価格|販売価格|円$/.test(named[2])) names.add(named[2].trim());
    }
    const label=place?.booth && place.hall && row.match(/^[◆◇●・■★▶▽]?\s*サークル(?:名)?\s*[:：]?\s*(?:「([^「」]{1,160})」|『([^『』]{1,160})』)$/u);
    if (label) {
      const name=(label[1] || label[2]).trim();
      if (name && !/^(?:新刊|既刊|お品書き|おしながき|頒布物|サークルカット)/.test(name)) names.add(name);
      continue;
    }
    const explicit=row.match(/(?:あなた|貴方)のサークル[「『]([^」』]{1,160})[」』]/) ||
      row.match(/^サークル(?:名)?\s*[:：]\s*([^、。]{1,160})$/);
    if (explicit) {
      const name=explicit[1].trim().replace(/^[「『](.+)[」』]$/,'$1').trim();
      if (name) names.add(name);
      continue;
    }
    if (!place?.booth || !place.hall || /新刊|既刊|新作|販売|頒布価格/.test(row)) continue;
    const quoted=row.match(/(?:「([^「」]{1,160})」|『([^『』]{1,160})』)\s*(?:です[。!！]?)?$/);
    const framed=row.match(/^【((?:[1-3一二三]日目\s*)?[東西南东][^【】]{1,35}?[aAbBａｂＡＢ])\s+([^【】「」『』]{1,100})】\s*(?:で(?:頒布|参加)します|です)?[!！。]*$/u);
    if (!quoted && !framed) continue;
    if (framed && /合同|委託|頒布|お品書|品書き|おしながき|価格|円|[×＆&]/.test(framed[2])) continue;
    const prefix=norm(framed?framed[1]:row.slice(0,quoted.index)).replace(/[・:、,]$/,'').trim();
    const location=[...prefix.matchAll(announcedBooth)].at(-1);
    if (!location || location.index+location[0].length!==prefix.length) continue;
    const hall=hallName(location[1]+(location[2] || ''));
    const booth=boothName(location[3]+location[4]+location[5]);
    const name=(framed?framed[2]:quoted[1] || quoted[2]).trim();
    if (name && !/^(?:新刊|既刊|お品書き|おしながき|頒布物|サークルカット)/.test(name) &&
        hall && (place.hall.startsWith(hall) || hall.startsWith(place.hall)) && booth===place.booth) names.add(name);
  }
  if (names.size===1) return [...names][0];
}

// A list such as 12/29、31 names two days, but never assigns booths by position.
export function sharedMenuDays(text,event) {
  const caption=norm(text), {dates,month,year}=editions[event];
  if (mentionsComitia(caption) || eventNumbers(caption).some(id=>id!==event) ||
      /欠席|不参加|委託|ゲスト|落選|売り子|変更前|訂正前|別内容|異なり|別々/.test(caption)) return [];
  const list=caption.match(/(?<![\d/])(?:(\d{4})\/)?(\d{1,2})[月/](\d{1,2})日?\s*[、,・&と]\s*(?:(\d{1,2})[月/])?(\d{1,2})日?(?![\d/円枚時])/);
  if (list && (!list[1] || +list[1]===year) && +list[2]===month && (!list[4] || +list[4]===month)) {
    const days=[+list[3],+list[5]].map(n=>dates.indexOf(n)+1);
    if (days.every(Boolean) && days[0]!==days[1]) return days;
  }
  const pair=caption.match(/(?<!\d)([123一二三])\s*(?:日目)?\s*(?:も|と|[、,・&/])\s*([123一二三])\s*日目/);
  if (!pair || !/(?:日目も.{0,8}日目も|同じ内容|同一内容|共通|両日|両方)/.test(caption)) return [];
  const days=pair.slice(1).map(n=>Number(n) || '一二三'.indexOf(n)+1);
  return days.every(day=>day<=dates.length) && days[0]!==days[1]?days:[];
}

export function announcedPlacement(text,event) {
  const edition=editions[event], caption=norm(text);
  if (mentionsComitia(caption)) return {};
  const mentions=eventNumbers(caption);
  if (!mentions.length || mentions.some(mention=>mention!==event)) return {};
  const days=new Set(sharedMenuDays(caption,event));
  for (const m of caption.matchAll(/(?<!\d)(\d{1,2})\s*[/月]\s*(\d{1,2})(?!\d)/g)) {
    if (Number(m[1])===edition.month && edition.dates.includes(Number(m[2]))) days.add(edition.dates.indexOf(Number(m[2]))+1);
  }
  for (const m of caption.matchAll(/(?<!\d)([1-3一二三])\s*日目/g)) {
    const day=Number(m[1]) || '一二三'.indexOf(m[1])+1;
    if (day<=edition.days.length) days.add(day);
  }
  if (!days.size) for (const match of caption.matchAll(/([火水木土日])曜(?:日)?[、・,\s「『(]*?(?=[東西南东]|(?:に|は)?(?:サークル参加|出展|出店))/g)) {
    const index=edition.weekdays.indexOf(match[1]);
    if (index!==-1) days.add(index+1);
  }
  const placements=new Map();
  if (event==='C109') {
    // Require an exhibitor/booth marker or an explicit upper hall. Avoid
    // confusing prices, catalogue numbers and dates with numbered stands.
    const pattern=/(?:([西南])\s*(?:地区\s*)?([34])(?:[・,、/]4)?\s*(?:ホール|館|馆)?\s*[・,、/→:「【(\s-]*|(?:企業)?ブース\s*)(?:企業\s*)?(?:ブース\s*)?(?:番号|No\.?|ナンバー)?\s*[:#「【(\s]*(\d{3,4})(?![\da-z]|\s*(?:円|個|点|枚|年))/gi;
    const halls=[...caption.matchAll(/([東东西南])\s*(?:地区\s*)?([1-8])(?!\d|[・,、/]4)/g)].map(m=>m[1]+m[2]);
    for (const [,area,,booth] of caption.matchAll(pattern)) {
      const hall=corporateHall(booth,event);
      if (!hall || area && hall[0]!==area || halls.length && !halls.includes(hall)) continue;
      // An event range gives no single visit day (including abbreviated lists).
      if (/12[月/]29日?(?:\(火\))?\s*[-~〜、,・/](?:12[月/])?3[01]|全日|(?:全|の)3日間/.test(caption)) days.clear();
      placements.set(hall+':'+booth,{day:0,hall,booth});
    }
  }
  for (const match of caption.matchAll(announcedBooth)) {
    const tail=caption.slice(match.index+match[0].length).match(/^\s*\(\s*([東东西南])\s*([1237])\s*(?:ホール|館|馆)\s*\)/);
    if (tail && (hallName(tail[1])!==hallName(match[1]) || match[2] && match[2]!==tail[2])) continue;
    const hall=hallName(match[1]+(match[2] || tail?.[2] || ''));
    const booth=boothName(match[3]+match[4]+match[5]);
    if (hall && booth) placements.set(hall+':'+booth,{hall,booth});
  }
  return {...(placements.size===1?[...placements.values()][0]:{}),...(days.size===1?{day:[...days][0]}:{})};
}
// Pair dates only with the booth in their own section. Never zip two lists by index.
export function datedBooths(text,event) {
  const caption=norm(text);
  if (mentionsComitia(caption) || /委託|お手伝い|売り子|ゲスト|欠席|不参加|落選|訂正前|変更前/.test(caption)) return [];
  const ids=eventNumbers(caption);
  if (!ids.length || ids.some(id=>id!==event)) return [];
  const booths=[...caption.matchAll(announcedBooth)];
  if (booths.length<2 || booths.length>editions[event].days.length) return [];
  const sections=[];
  let start=0;
  for (const m of booths) {
    const end=m.index+m[0].length;
    const section=caption.slice(start,end);
    const place=announcedPlacement(event+' '+section,event);
    if (!place.day || !place.booth || !place.hall || sections.some(entry=>entry.place.day===place.day)) return [];
    const label=caption.slice(end).match(/^\s*([「『][^」』\n]{1,160}[」』])/);
    sections.push({place,text:section+(label?.[1] || '')});
    start=end+(label?.[0].length || 0);
  }
  return sections;
}

// Preserve the spelling and width of the artist name before the placement.
const displayEdition=String.raw`#?(?:C|コミケ|コミックマーケット|[冬夏]コミ)\s*(?<number>\d{3})[\s:・-]*(?:参加(?:します|いたします)?[!。\s]*)?(?:[【〖「(\[]\s*(?=[123一二三]\s*日目))?`;
const displayDay=String.raw`(?:(?<ordinal>[123一二三])\s*日目\s*)?(?:(?<month>\d{1,2})[月/](?<date>\d{1,2})日?\s*)?(?:\(?(?<weekday>[月火水木金土日])(?:曜日?)?\)?\s*)?`;
const displayHall=String.raw`(?<region>[東西南])\s*(?:地区\s*)?(?:(?<hall>[1237])\s*(?:ホール|館)?\s*)?`;
const displayBooth=String.raw`[“「『"]?\s*(?<block>[A-Za-zァ-ンぁ-ん])\s*[”」』"]?\s*(?:ブロック\s*)?[‐‑–—―−-]?\s*(?<slot>\d{1,2})\s*(?<side>ab|a\s*[・/]\s*b|a|b)`;
const trailingHall=String.raw`(?:\s*\(\s*(?<tailRegion>[東西南])\s*(?<tailHall>[1237])\s*(?:ホール|館)\s*\))?`;
const displayEnd=String.raw`[\s】〗」)\]]*`;
const displayLocation=String.raw`[・,:\s-]*[【〖「(\[]?\s*`+displayHall+String.raw`(?:[・,:‐‑–—―−-]\s*)?`+displayBooth+trailingHall;
// A complete, edition-labelled placement can precede a creator's social links.
// Keep the tail bounded so a second booth, cancellation or unrelated event cannot be swallowed.
const displayPromo=/^(?:FANBOX|fantia|pixiv|BOOTH|Skeb|通販|更新中?|始めました|開設|受付中|新刊|公開中?|[・|/!&◆◇★☆\s\p{Extended_Pictographic}\uFE0F])+$/iu;
const displaySuffix=new RegExp('^(?:'+displayEdition+')?'+displayDay+displayLocation+displayEnd+'(?<promo>.*)$','iu');
// Short labels may omit the region, table half, or both. Require an event
// marker so numbers in ordinary pen names do not become attendance dates.
const seasonMarker=String.raw`#?(?<season>[冬夏]コミ)(?:ケ)?[\s:・-]*`;
const compactLocation=String.raw`[・,:\s-]*[【〖「(\[]?\s*`+'(?:'+displayHall+String.raw`[・,:\s‐‑–—―−-]*)?`+displayBooth+'?'+trailingHall;
const compactDisplay=new RegExp('^(?:'+displayEdition+'|'+seasonMarker+')'+displayDay+'(?:'+compactLocation+')?'+displayEnd+'(?<promo>.*)$','iu');
export function xDisplayName(value,event) {
  const original=cleanName(value);
  if (mentionsComitia(original) || /欠席|不参加|落選|一般参加|売り子|お手伝い|ゲスト参加|委託/.test(original)) return {artist:original};
  const seasons=norm(original).match(/[冬夏]コミ/g) || [];
  if (seasons.some(s=>s!==editions[event]?.season) ||
      /(?:昨年|去年|来年|前回|前々回|過去)(?:の)?\s*[冬夏]コミ/.test(norm(original))) return {artist:original};
  const edition=editions[event];
  for (const start of original.matchAll(/[#＃ＣCコ冬夏０-９0-9一二三月火水木金土日東西南]/gi)) {
    const prefix=original.slice(0,start.index).replace(/[\s@＠|｜【〖（(]+$/u,'');
    if (!prefix) continue;
    const suffix=norm(original.slice(start.index));
    const m=displaySuffix.exec(suffix)?.groups || compactDisplay.exec(suffix)?.groups;
    if (!m) continue;
    if (m.season && /(?:19|20)\d{2}年?$/.test(norm(prefix))) {
      const year=norm(prefix).match(/(\d{4})年?$/)[1];
      if (Number(year)!==edition?.year) return {artist:original};
    }
    if (m.promo && (!(m.number || m.season) || !displayPromo.test(m.promo))) continue;
    const hasDate=!!(m.ordinal || m.weekday || m.date);
    if (!hasDate && !(m.number && m.region)) continue;
    if (/[冬夏]コミ(?:ケ)?/u.test(norm(prefix))) return {artist:original};
    if (/(?:C|コミケ|コミックマーケット|[冬夏]コミ)\s*\d{3}\b/iu.test(norm(prefix))) return {artist:original};
    // A second placement in a multi-day display name needs individual confirmation.
    if (/(?:[a-zァ-ンぁ-ん][\s‐–－-]*\d{1,2}(?:ab|a|b)|[123一二三]\s*日目)[\s】〗」)\]/／,、|｜・]*$/iu.test(norm(prefix))) return {artist:original};
    const artist=prefix.trimEnd();
    const result={artist};
    if (!edition || (m.number && 'C'+m.number!==event) || (m.tailRegion && m.tailRegion!==m.region) ||
        (m.hall && m.tailHall && m.hall!==m.tailHall)) return result;
    const days=[];
    if (m.ordinal) days.push(Number(m.ordinal) || '一二三'.indexOf(m.ordinal)+1);
    if (m.weekday) days.push(edition.weekdays.indexOf(m.weekday)+1);
    if (m.date) days.push(Number(m.month)===edition.month?edition.dates.indexOf(Number(m.date))+1:0);
    if (days.length && days.every(d=>d===days[0] && d>0 && d<=edition.days.length)) {
      result.placement={day:days[0]};
      const booth=m.block && boothName(m.block+m.slot+(m.side || ''));
      if (booth) {
        result.placement.booth=booth;
        if (m.region) result.placement.hall=hallName(m.region+(m.tailHall || m.hall || ''));
      }
      result.explicit=!!m.number;
    }
    return result;
  }
  return {artist:original};
}
export function placementSource(value,account) {
  const x=handle(account);
  return postUrl(value) || (x && String(value).toLowerCase()==='https://x.com/'+x?'https://x.com/'+x:'');
}

export const sharedProduct = (circle,product) => circle.shared===true && product.shared!==false && !product.privateHistory;

// Only the remaining personal demand may be offered to the group. The list
// shown in the form is also the allowlist when a new menu arrives mid-edit.
export function pendingRequests(circle) {
  return circle.products.filter(p=>!p.privateHistory && !sharedProduct(circle,p) && p.qty>(p.bought || 0));
}
export function splitPrivateReceipt(circle,product,values) {
  if (!(product.bought>0)) return;
  circle.products.push({...product,id:id(),qty:product.bought,shared:false,privateHistory:true});
  values.qty=Math.max(0,values.qty-product.bought);
  product.bought=0;
  product.paid=null;
  delete product.lots;
  delete product.partialSet;
  delete product.actualItems;
}
export function shareRequests(circle,selected,offered) {
  const candidates=pendingRequests(circle);
  if (!circle.shared) {
    for (const product of circle.products) product.shared=false;
  }
  for (const product of candidates) {
    if (!offered.has(product.id)) continue;
    if (!selected.has(product.id)) {
      product.keepPrivate=true;
      continue;
    }
    splitPrivateReceipt(circle,product,product);
    product.shared=true;
    delete product.keepPrivate;
  }
}
export const productKey = p => [p.kind, titleKey(p.name)].join(':');
const stockOrder=['unknown','available','limited','low','sold'];
export const stockState = value => stockOrder.includes(value)?value:'unknown';
export const stockLimit = value => Number.isInteger(value) && value>0 && value<=99 ? value : null;
export const purchaseTaskKey = (circle,product) => JSON.stringify([circle.key,product.key]);
export const shortageReasons=['sold','limited','carry','cash','other'];
export function proportionalPurchase(total,capacities) {
  const wanted=capacities.reduce((sum,qty)=>sum+qty,0);
  if (!wanted) return capacities.map(()=>0);
  total=integer(total,0,wanted);
  const portions=capacities.map(qty=>Math.floor(total*qty/wanted));
  const ranked=capacities.map((qty,i)=>({i,remainder:total*qty%wanted}))
    .sort((a,b)=>b.remainder-a.remainder || a.i-b.i);
  const unassigned=total-portions.reduce((sum,qty)=>sum+qty,0);
  for (const {i} of ranked.slice(0,unassigned)) portions[i]++;
  return portions;
}
export function observedStock(circle,events=[]) {
  if (!circle.shared || !events.length) return circle;
  return {...circle,products:circle.products.map(product=>{
    if (!sharedProduct(circle,product)) return product;
    const matching=events.filter(e=>!e.type && productKey(e)===productKey(product) && e.at>(product.stockAt || 0)).sort((a,b)=>a.at-b.at);
    return matching.reduce((state,event)=>{
      const reopens=event.restock===true || event.stock==='available' && event.restock!==false;
      if (state.stock==='sold' && event.stock!=='sold' && !reopens) return state;
      const limit=event.limit ?? (event.stock==='low'?state.limit:null);
      return {...state,stock:event.stock,stockAt:event.at,limit,stockSource:event.source};
    },product);
  })};
}


export function decodeCatalog(buffer) {
  try { return new TextDecoder('utf-8', {fatal:true}).decode(buffer); }
  catch { return new TextDecoder('shift_jis').decode(buffer); }
}
function csvRows(text, delimiter) {
  const rows = []; let row = [], field = '', quoted = false, line = 1, start = 1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"' && (quoted || !field)) {
      if (quoted && text[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (char === delimiter || char === '\r' || char === '\n')) {
      row.push(field.trim()); field = '';
      if (char !== delimiter) {
        if (char === '\r' && text[i+1] === '\n') i++;
        if (row.some(Boolean)) rows.push({row,line:start});
        row = []; start = ++line;
      }
    } else {
      field += char;
      if (char==='\n' || (char==='\r' && text[i+1]!=='\n')) line++;
    }
  }
  if (quoted) throw Error(t('The CSV contains an unclosed quote.'));
  row.push(field.trim());
  if (row.some(Boolean)) rows.push({row,line:start});
  return rows;
}
const columns = {
  name: ['name','circlename','circle','サークル名','サークル名称','社团名','社团','サークル'],
  artist: ['artist','author','penname','執筆者','代表執筆者','ペンネーム','サークル主','主宰','主催','作者','笔名','筆名'],
  booth: ['booth','space','spaceno','配置','スペース','スペース番号','配置場所','摊位','座位'],
  num: ['番号','spacenumber','space番号','no'], block: ['block','ブロック','区块'],
  side: ['side','ab','スペース枝番','枝番','番号枝番'],
  hall: ['hall','area','ホール','地区','館','展厅','展馆'],
  event: ['event','edition','開催回','イベント','届次'],
  day: ['date','day','曜日','開催日','参加日','日程','日期','天数'],
  x: ['x','twitter','twitterurl','xurl','xアカウント','twitterアカウント','账号'],
  memo: ['memo','メモ','备注','note'], catalog: ['url','catalog','webcatalog','webカタログ','サークルurl'],
  color:['color','colour','colornumber','checkcolor','checkcolornumber','favoritecolor','カラー','チェックカラー','チェックカラー番号','お気に入り色','お気に入りカラー','チェック色','色','颜色','色号','顏色','色號']
};
function catalogColor(value) {
  const raw=norm(value);
  if (!raw || /^0+$/.test(raw)) return '';
  if (/^\d{1,3}$/.test(raw)) return String(Number(raw));
  if (/^#?[\da-f]{6}$/i.test(raw)) return '#'+raw.replace(/^#/,'').toLowerCase();
  if (/^#[\da-f]{3}$/i.test(raw)) return raw.toLowerCase();
  return raw.slice(0,40);
}
// The Web Catalog checklist is a tagged file, not a table with column names.
function checkCatalogEdition(cell,event) {
  const value=norm(cell);
  const number=/^\d{3}$/.test(value)?value:value.match(/^(?:Comic\s*Market|コミックマーケット|コミケ|C)\s*[-#]?\s*(\d{2,4})(?!\d)/i)?.[1];
  if (number && 'C'+number!==event) throw Error(t('These favorites are for C')+number+t('. Switch editions before importing.'));
  return !!number;
}
function checklistDay(value,event,verified) {
  if (!verified && /^(?:第\s*)?\d(?:\s*(?:日目|天))?$/.test(norm(value))) return 0;
  return dayNumber(value,0,event);
}
function officialChecklist(records,event) {
  const circles=[], skipped=[], palette=new Map();
  let verified=false;
  for (const {row,line} of records) {
    const type=titleKey(row[0]);
    if (type==='header') {
      verified=checkCatalogEdition(row[2],event);
      continue;
    }
    if (type==='color') {
      const key=catalogColor(row[1]), rgb=norm(row[2]).replace(/^#/,'');
      if (key && /^[a-f0-9]{6}$/i.test(rgb)) palette.set(key,'#'+rgb.toLowerCase());
      continue;
    }
    if (['lastselect','macprintinfo'].includes(type)) continue;
    const unmatched=type==='unknown';
    const name=cleanName(unmatched?row[1]:type==='circle'?row[10]:'');
    if (!name) { skipped.push(line); continue; }
    const day=unmatched?0:checklistDay(row[5],event,verified);
    const slot=norm(row[8]), side=norm(row[21]).toLowerCase();
    const suffix={0:'a',1:'b',a:'a',b:'b',ab:'ab'}[side] || '';
    const space=/^\d{1,3}(?:ab|[ab])?$/i.test(slot) ? boothName(norm(row[7])+slot+(/[ab]$/i.test(slot)?'':suffix)) : '';
    const website=unmatched?'':row[14] || '';
    const profile=website.match(/^https?:\/\/(?:www\.)?(?:twitter|x)\.com\/([a-z0-9_]{1,15})\/?(?:[?#].*)?$/i);
    const catalog=/^https:\/\/webcatalog\.circle\.ms\/Circle\/\d+\/?$/i.test(website)?website:'';
    const color=unmatched?'':catalogColor(row[2]);
    circles.push({id:id(),name,artist:cleanName(row[unmatched?3:12]),day,hall:day?hallName(row[6]):'',booth:day?space:'',x:handle(profile?.[1]),
      memo:(row[unmatched?4:17] || '').slice(0,1000),catalog:day?catalog:'',...(verified && day && space?{placementEdition:event}:{}),...(color?{color}:{}),priority:'want',shared:false,products:[]});
  }
  return {circles,skipped,palette};
}
export function parseCatalog(input, fallback = 2, event = defaultEdition) {
  const text = input.replace(/^\uFEFF/, '');
  const firstLine = text.trimStart().split(/[\r\n]/,1)[0];
  const rows = csvRows(text, firstLine.includes('\t') ? '\t' : ',');
  const first=rows[0]?.row || [];
  if ((titleKey(first[0])==='header' && titleKey(first[1])==='comicmarketcd-romcatalog') ||
      (titleKey(first[0])==='circle' && /^\d+$/.test(first[1]) && /^\d+$/.test(first[2]))) {
    return officialChecklist(rows,event);
  }
  const result = [], skipped = [];
  let header, tagged=false;
  for (const {row,line:lineNumber} of rows) {
    if (!header && row.length===1 && /^(?:Comic\s*Market|コミックマーケット|コミケ|C)\s*[-#]?\s*\d{2,4}$/i.test(norm(row[0])) && checkCatalogEdition(row[0],event)) { tagged=true; continue; }
    const keys = row.map(x => titleKey(x).replace(/[_-]/g, ''));
    const found = Object.fromEntries(Object.entries(columns).map(([key, values]) => [key, keys.findIndex(k => values.includes(k))]));
    if (!header && found.name >= 0 && (found.booth >= 0 || found.day >= 0 || found.hall >= 0 || found.block >= 0)) { header = found; continue; }
    if (/^(?:cc-event|catarom)$/i.test(row[0])) {
      const entries=/^catarom$/i.test(row[0])?row.slice(2):row.slice(1);
      for (const entry of entries) tagged=checkCatalogEdition(entry,event) || tagged;
      const edition=entries.map(norm).find(cell=>/^(?:C|Comic\s*Market)?\s*\d{2,4}$/i.test(cell));
      const number=edition?.match(/\d+$/)?.[0];
      if (number) tagged=true;
      if (number && 'C'+number!==event) throw Error(t('These favorites are for C')+number+t('. Switch editions before importing.'));
    }
    if (/^(?:catarom|cc-(?:folder|version|event))/i.test(row[0]) || /^(?:circle\.ms|comic\s*market)/i.test(row[0]) && row.length === 1) continue;
    const line = row.join(' ');
    let verified=tagged;
    let name = '', artist = '', booth = '', hall = '', day = fallback, x = '', memo = '', catalog = '', color = '';
    if (header) {
      const at = key => row[header[key]] || '';
      const place = [at('booth'), at('block') + at('num') + at('side')].join(' ');
      name = at('name'); artist=at('artist'); booth = boothName(place); hall = hallName(at('hall')) || hallName(at('booth'));
      if (at('event')) verified=checkCatalogEdition(at('event'),event) || tagged;
      day = dayNumber(at('day') || at('booth'),0,event); x = handle(at('x')); memo = at('memo'); catalog = at('catalog'); color=catalogColor(at('color'));
    } else if (row.length >= 10 && /^[東东西南]/.test(norm(row[5])) && /^[\p{L}]{1,3}$/u.test(norm(row[6])) && /^\d{1,3}(?:\s*(?:ab|a|b))?$/i.test(norm(row[7]))) {
      const slot = norm(row[7]);
      day = checklistDay(row[4],event,tagged);
      hall = hallName(row[5]);
      booth = boothName(norm(row[6]) + slot + (/[ab]$/i.test(slot) ? '' : norm(row[22]) === '1' ? 'b' : 'a'));
      name = row[9]; artist=row[11];
      color=catalogColor(row[1]);
      memo = String(row[17] || '');
      x = handle(row.find(cell=>/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(cell)));
      catalog = row.find(cell=>/^https:\/\/[\w.-]*circle\.ms\/Circle\/\d+\/?$/i.test(cell)) || '';
    } else {
      const cells = row.map(norm);
      if (/^cc-circle$/i.test(cells[0]) && cells.length>=10) color=catalogColor(cells[2]);
      let dayIdx = cells.findIndex(v => /^(?:[火水木金土日月](?:曜日)?|[123]日目|(?:2026[\/.年-])?(?:12[\/月.-](?:29|30|31)|0?8[\/月.-](?:15|16))(?:日)?(?:\s*\(.+\))?)$/.test(v));
      if (dayIdx < 0 && /^cc-circle$/i.test(cells[0])) dayIdx = cells.findIndex((v,i) => /^[123]$/.test(v) && hallName(cells[i+1]));
      const adjacent = dayIdx >= 0 ? cells.slice(dayIdx + 1, dayIdx + 5) : [];
      const areaIdx = cells.findIndex(v => /^[东西南東]\s*(?:(?:地区|[1-8])\s*)?(?:ホール)?$/.test(v));
      if (dayIdx >= 0 || areaIdx >= 0) {
        const a = areaIdx >= 0 ? areaIdx : dayIdx + 1;
        day = checklistDay(cells[dayIdx],event,tagged); hall = hallName(cells[a]);
        for (const width of [1,2,3]) {
          const candidate = boothName(cells.slice(a+1, a+1+width).join(''));
          if (candidate && /\d$/.test(candidate) && /^(?:ab|[ab12])$/i.test(cells[a+1+width])) continue;
          if (candidate) {
            booth = candidate;
            const beyond = a+1+width;
            name = row.slice(beyond).find(v => v && !/^\d+$|^https?:|^@|^[ab]$/i.test(v)) || '';
            break;
          }
        }
        if (!booth && /^[\p{L}]{1,2}$/u.test(cells[a+1] || '') && /^\d{1,3}$/.test(cells[a+2] || '') && /^[12]$/.test(cells[a+3] || '')) {
          booth = boothName(cells[a+1] + cells[a+2] + (cells[a+3] === '1' ? 'a' : 'b'));
          name = row.slice(a+4).find(v => v && !/^\d+$|^https?:/.test(v)) || '';
        }
        if (!booth) booth = boothName(adjacent.join(' '));
      }
      if (!booth || !name) {
        const loc = norm(line).match(/(?:(?:第)?([123])(?:日目|天)\s*)?([東东西南])\s*([1-8])?\s*(?:地区|ホール|馆|厅)?\s*[「“"']?([\p{Script=Hiragana}\p{Script=Katakana}a-z]{1,2})[」”"']?\s*(?:ブロック)?[\s–－-]*(\d{1,3})\s*[-–－]?\s*(ab|a|b)(?![a-z])/iu);
        if (loc) {
          day = dayNumber(cells[dayIdx] || norm(line).match(/(?:\d{4}[年/.-])?(?:12[月/.-](?:29|30|31)|0?8[月/.-](?:15|16))/)?.[0] || loc[1], row.length===1?fallback:0,event);
          hall = hallName(loc[2] + (loc[3] || ''));
          booth = boothName(loc[4] + loc[5] + loc[6]);
          const cleaned = norm(line).replace(/https?:\/\/\S+|@[\w]+|(?:2026[\/.年-])?(?:12[月/](?:29|30|31)|0?8[月/](?:15|16))(?:日)?(?:\s*\([^)]*\))?/g, '');
          name = cleanName(cleaned.replace(loc[0], '').replace(/^[\s,，:：|・-]+|[\s,，:：|・-]+$/g, '')) || name;
        } else if (row.length === 1) {
          const simple = norm(line).match(new RegExp('^' + boothPattern.source + '\\s+(.+)$', 'iu'));
          if (simple) { booth = boothName(line); name = simple[4]; }
        }
      }
      x = handle(line.match(/(?:https?:\/\/(?:www\.)?(?:x|twitter)\.com\/|(?:^|\s)@)([\w]{1,15})(?=\b)/i)?.[1]);
      catalog = line.match(/https:\/\/[\w.-]*circle\.ms\/Circle\/\d+\/?/i)?.[0] || '';
    }
    if (!name || (!booth && !header)) { skipped.push(lineNumber); continue; }
    if (!day) { hall=''; booth=''; catalog=''; }
    result.push({ id:id(), name:cleanName(name), artist:cleanName(artist), ...(verified && day && booth?{placementEdition:event}:{}), hall, booth, day, x, memo:memo.slice(0,1000), catalog, ...(color?{color}:{}),priority:'want', shared:false, products:[] });
  }
  return { circles:result, skipped };
}
export function mergeCatalogCircles(current,imported,mapping,overwrite=false,touched=new Set()) {
  const days=new Set(), processed=touched;
  const inputCounts=new Map();
  for (const circle of imported) {
    const key=circleKey(circle);
    inputCounts.set(key,(inputCounts.get(key) || 0)+1);
  }
  let added=0,updated=0;
  for (const {color,...draft} of imported) {
    // Identity matters: different circles can occupy the same booth. A circle
    // can also attend on multiple days, each with its own placement and orders.
    const matches=current.filter(circle=>sameCircleIdentity(circle,draft));
    const onDay=matches.filter(circle=>circle.day===draft.day);
    const existing=onDay.find(circle=>sameCircle(circle,draft)) ||
      matches.find(circle=>!circle.day) ||
      (onDay.length===1 && inputCounts.get(circleKey(draft))===1?onDay[0]:undefined);
    const mapped=mapping.get(color || '');
    const changesPriority=circlePriorities.includes(mapped);
    if (existing) {
      if (processed.has(existing.id)) continue;
      const before=JSON.stringify(existing);
      if (!existing.artist && draft.artist) existing.artist=draft.artist;
      if (existing.shared) {
        if (JSON.stringify(existing)!==before) { updated++; days.add(existing.day); }
        processed.add(existing.id);
        continue;
      }
      if (draft.day && draft.booth && draft.hall) {
        if (existing.day!==draft.day || existing.hall!==draft.hall || existing.booth!==draft.booth) {
          delete existing.boothSource;
          delete existing.placementEdition;
        }
        Object.assign(existing,{day:draft.day,hall:draft.hall,booth:draft.booth});
        if (draft.placementEdition) {
          existing.placementEdition=draft.placementEdition;
          delete existing.reviewBooth;
        }
      }
      if (draft.catalog) existing.catalog=draft.catalog;
      existing.x ||= draft.x;
      existing.memo ||= draft.memo;
      if (changesPriority && (overwrite || !existing.priorityEdited && existing.priority!=='high')) {
        existing.priority=mapped; existing.priorityEdited=true;
      }
      if (JSON.stringify(existing)!==before) {
        updated++;
        days.add(existing.day);
      }
      processed.add(existing.id);
      continue;
    }
    if (changesPriority) { draft.priority=mapped; draft.priorityEdited=true; }
    current.push(draft);
    processed.add(draft.id);
    days.add(draft.day);
    added++;
  }
  return {added,updated,unchanged:imported.length-added-updated,days:[...days].filter(Boolean)};
}
export function localItems(description) {
  return description.split(/[\n；;]/).map(raw => raw.trim()).filter(Boolean).map(line => {
    const m = line.match(/((?:[¥￥]\s*)\d[\d,]*|\d[\d,]*\s*(?:円|日元|JPY|元))/i);
    const name = cleanName((m ? line.replace(m[0], '') : line).replace(/^\s*[-・●\d]+[.)、]?\s*/, '').replace(/[\s:：/／-]+$/g,''));
    return {name, price:m ? price(m[0].replace(/\D/g,'')) : null, kind:/セット|set\b|套装|福袋/i.test(name) ? 'set' : 'single', stock:'unknown'};
  }).filter(item => item.name);
}
export function putProducts(circle, incoming, source = '', shared = undefined) {
  for (const suggestion of incoming) {
    if (!suggestion.name) continue;
    const existing = circle.products.find(p => !p.privateHistory && productKey(p) === productKey(suggestion));
    if (existing) {
      existing.price ??= suggestion.price;
      existing.source ||= suggestion.source || source || '';
      if (suggestion.art && (!existing.art || !existing.art.box && suggestion.art.box)) existing.art = suggestion.art;
    } else {
      circle.products.push({ id:id(), name:cleanName(suggestion.name), price:price(suggestion.price), kind:suggestion.kind === 'set' ? 'set' : 'single', stock:stockState(suggestion.stock), limit:stockLimit(suggestion.limit), source:suggestion.source || source || '', qty:0, bought:0, paid:null, ...(shared!==undefined ? {shared} : {}), ...(suggestion.art ? {art:suggestion.art} : {}), ...(suggestion.adult ? {adult:true} : {}) });
    }
  }
}
export const person = (people, key) => people.find(p => p.id === key)?.name || t('Member');
// One handoff per buyer and recipient, even when a later purchase has different contents.
export function receiptLots(receipt,qty=receipt.qty) {
  const lots=[];
  for (const entry of Array.isArray(receipt.lots)?receipt.lots:[receipt]) {
    if (!qty) break;
    if (!Number.isSafeInteger(entry?.qty) || entry.qty<1) continue;
    const count=Math.min(qty,entry.qty);
    const paid=Number.isSafeInteger(entry.paid) && entry.paid>=0 && entry.paid<=9999999?entry.paid:null;
    const info=entry.partialSet===true?{partialSet:true,actualItems:String(entry.actualItems || '').trim().slice(0,160)}:{};
    lots.push({qty:count,paid,...info});
    qty-=count;
  }
  if (qty>0) lots.push({qty,paid:null});
  return lots;
}

export function packReceiptLots(lots) {
  const merged=[];
  let qty=0;
  for (const entry of lots) {
    if (!entry.qty) continue;
    const [lot]=receiptLots(entry);
    const last=merged.at(-1);
    if (last && last.paid===lot.paid && last.partialSet===lot.partialSet && last.actualItems===lot.actualItems) last.qty+=lot.qty;
    else merged.push(lot);
    qty+=lot.qty;
  }
  return merged.length>1?{qty,paid:null,lots:merged}:merged[0] || {qty:0,paid:null};
}

export function sharedReceipts(members,lineId,qty) {
  const entries=members.filter(member=>member.claims?.[lineId]?.qty>0).map(member=>({buyer:member.id,...member.claims[lineId]}));
  const legacy=entries.filter(entry=>!entry.part).sort((a,b)=>(b.at || 0)-(a.at || 0) || a.buyer.localeCompare(b.buyer))[0];
  const portions=entries.filter(entry=>entry.part).sort((a,b)=>(a.at || 0)-(b.at || 0) || a.buyer.localeCompare(b.buyer));
  return [...(legacy?[legacy]:[]),...portions].map(receipt=>{
    const count=Math.min(qty,receipt.qty);
    qty-=count;
    return {...receipt,qty:count,rawQty:receipt.qty,id:receipt.part?lineId+':'+receipt.buyer:lineId};
  });
}
// Keep receipts on the original demand lines. Only pending route quantities are split.
function splitAssignments(product,attending,released,eligible) {
  const routes=[], buyers=new Set();
  product.openQty=0;
  for (const line of product.lines) {
    let free=line.qty-line.bought;
    line.parts=[];
    for (const plan of product.task.plans) {
      if (!free || plan.lineId!==line.id || released.has(plan.buyer) || !attending.some(m=>m.id===plan.buyer)) continue;
      const recorded=line.receipts.find(r=>r.buyer===plan.buyer)?.qty || 0;
      const qty=Math.min(free,plan.qty-Math.max(0,recorded-plan.base));
      if (qty<=0) continue;
      line.parts.push({buyer:plan.buyer,qty});
      buyers.add(plan.buyer);
      free-=qty;
    }
    product.openQty+=free;
    if (free) line.parts.push({buyer:'',qty:free,selfBuyer:eligible.has(line.owner)?line.owner:''});
    line.buyer=line.parts.length===1?line.parts[0].buyer:'';
    for (const part of line.parts) routes.push({...line,...part,claimed:!!part.buyer,bought:0,receipts:[]});
  }
  // Keep open copies claimable on the team board even when their owner plans to shop.
  product.routeLines=routes;
  product.shoppingLines=routes.map(l=>l.selfBuyer?{...l,buyer:l.selfBuyer}:l);
  product.explicit=!product.openQty && buyers.size>0;
  product.buyer=product.explicit && buyers.size===1?[...buyers][0]:'';
  product.suggested='';
  return buyers;
}
export function buildBoard(local, members, myId, day, overrides = {}, tasks = [], stockReports = []) {
  const people = members.length ? members.map(m => ({ id:m.id, name:m.name, starts:m.starts || {}, tickets:activeEntryTickets(m.tickets), activeDays:m.activeDays || [1,2,3], claims:m.claims || {}, completed:m.completed || [] })) : [{id:myId,name:local.name,starts:local.starts || {},tickets:activeEntryTickets(local.tickets),activeDays:local.activeDays || [1,2,3],claims:local.claims || {},completed:local.completed || []}];
  const remote = members.filter(m => m.id !== myId);
  const ownCircles=local.circles.flatMap(circle=>{
    if (!circle.shared) return [circle];
    const shared=circle.products.filter(product=>sharedProduct(circle,product));
    const personal=circle.products.filter(product=>!sharedProduct(circle,product));
    return [{...circle,products:shared},...(personal.length?[{...circle,shared:false,products:personal}]:[])];
  });
  const submissions = [{id:myId,circles:ownCircles}, ...remote].sort((a,b)=>a.id.localeCompare(b.id));
  const groups = [];
  for (const member of submissions) {
    for (const c of member.circles.filter(c => c.day === day && (member.id===myId || c.shared)).sort((a,b)=>a.id.localeCompare(b.id))) {
      let group = c.shared ? groups.find(g => g.shared && sameCircle(g,c)) : undefined;
      if (!group) {
        group = {...c,hall:c.hall || '',priority:circlePriority(c.priority), products:[], variants:[], key:c.shared ? (c.booth && c.hall && /[ab]$/i.test(c.booth) ? day + ':' + c.hall[0] + ':' + c.booth.replace(/ab$/, 'a') : circleKey(c)) : 'local:' + c.id};
        groups.push(group);
      }
      group.variants.push({circle:c, owner:member.id});
      if (priorityRank(c.priority)<priorityRank(group.priority)) group.priority=circlePriority(c.priority);
      if (c.hall && group.hall.length < c.hall.length) group.hall = c.hall;
      group.booth ||= c.booth;
      group.x ||= c.x;
      for (const p of c.products) {
        if (member.id!==myId && !sharedProduct(c,p)) continue;
        let entry = group.products.find(entry => entry.key === productKey(p));
        if (!entry) {
          entry = {...p, key:productKey(p), lines:[], stock:'unknown',stockAt:0};
          group.products.push(entry);
        }
        const stamp = Number(p.stockAt) || 0;
        const status=stockState(p.stock);
        if (status !== 'unknown' && (entry.stock === 'unknown' || stamp > entry.stockAt || (stamp === entry.stockAt && stockOrder.indexOf(status)>stockOrder.indexOf(entry.stock)))) {
          entry.stock=status; entry.stockAt=stamp; entry.limit=stockLimit(p.limit); entry.stockSource=p.stockSource;
        } else if (status===entry.stock && stamp===entry.stockAt && p.limit && (!entry.limit || p.limit<entry.limit)) {
          entry.limit=stockLimit(p.limit);
        }
        entry.price ??= p.price;
        entry.art ??= p.art;
        if (p.qty > 0) entry.lines.push({ id:member.id + ':' + p.id, owner:member.id, circle:c, product:p, qty:p.qty });
      }
    }
  }
  // Use server order for shared fields. Legacy documents have only join order.
  // Do not modify contributors' local products or combine their private images.
  const memberIndex=new Map(members.map(m=>[m.id,m]));
  const sharedRows=new Map((memberIndex.get(myId)?.circles || []).filter(c=>c.shared).map(c=>[c.id,c]));
  for (const c of groups) if (c.shared) {
    const compare=(a,b)=>(a.record?.sharedAt || (a.record?1:Infinity))-(b.record?.sharedAt || (b.record?1:Infinity)) ||
      (memberIndex.get(a.owner)?.joined || 0)-(memberIndex.get(b.owner)?.joined || 0) || a.owner.localeCompare(b.owner);
    const sources=c.variants.map(v=>({...v,record:v.owner===myId?sharedRows.get(v.circle.id):v.circle})).sort(compare);
    c.variants=sources.map(({circle,owner})=>({circle,owner}));
    // Resolve labels after grouping so a better name never changes an existing task key.
    const first=sources[0].circle;
    c.x=first.x;
    const identities=sources.filter(s=>handle(s.circle.x)===handle(first.x));
    const labels=identities.map(s=>s.circle);
    const directory=identities.find(({circle,record})=>record?.directory && record.day===circle.day &&
      handle(record.x)===handle(circle.x) && boothName(record.booth)===boothName(circle.booth) &&
      circle.hall && record.hall && compatiblePlacement(circle,record))?.record.directory;
    const pick=key=>labels.find(row=>cleanName(row[key]) && !accountLabel(row[key],row.x))?.[key];
    c.name=pick('name') || directory?.name || first.name;
    c.artist=pick('artist') || directory?.artist || '';
    const cover=sources.find(s=>s.record?.preview || s.circle.cover);
    c.preview=cover?.record?.preview;
    c.cover=cover?.circle.cover;
    c.coverOwner=cover?.owner;
    for (const p of c.products) {
      const items=sources.flatMap(s=>s.circle.products.filter(q=>productKey(q)===p.key && sharedProduct(s.circle,q))
        .map(q=>({owner:s.owner,item:q,record:s.record?.products.find(r=>r.id===q.id)}))).sort(compare);
      const art=items.find(s=>s.record?.preview || s.item.art);
      p.preview=art?.record?.preview;
      p.art=art?.item.art;
      p.artOwner=art?.owner;
      p.price=items.find(s=>s.item.price!=null)?.item.price ?? p.price;
    }
  }
  const counts = Object.fromEntries(people.map(p => [p.id, 0]));
  // Attendance defaults to every day. Require a ticket for that day before
  // suggesting group work, but keep volunteered tasks and personal shopping.
  const attending=people.filter(p=>p.activeDays.includes(day));
  const pool=attending.filter(p=>!members.length || p.tickets[day]);
  const eligible=new Set(pool.map(p=>p.id));
  const taskByKey=new Map(tasks.filter(task=>task.day===day).map(task=>[task.key,task]));
  const stockByKey=new Map(stockReports.filter(row=>row.day===day).map(row=>[row.key,row]));
  const shortages=new Map();
  for (const member of [{id:myId,shortfalls:local.shortfalls},...remote]) {
    for (const report of member.shortfalls || []) {
      const current=shortages.get(report.lineId);
      if (report.day===day && (!current || current.at<report.at)) shortages.set(report.lineId,{...report,author:member.id});
    }
  }
  const stops = [...groups].sort((a,b)=>priorityRank(a.priority)-priorityRank(b.priority) || a.key.localeCompare(b.key,'ja'));
  const available=id=>pool.some(person=>person.id===id);
  const pending=line=>line.bought<line.qty;
  const needed=p=>p.stock!=='sold' && p.lines.some(pending);
  const checkHandover=(p,held)=>{
    const task=p.task;
    const stale=task?.transfer && (!task.transfer.length || task.transfer.some(({lineId,qty})=>
      !p.routeLines?.some(row=>row.id===lineId && row.buyer===task.target && row.qty>=qty)));
    if (task?.requester && (stale || !held || !needed(p) || !attending.some(m=>m.id===task.requester))) {
      p.task={...task,requester:'',target:''};
      delete p.task.transfer;
    }
  };
  const anchors=new Map();
  // Only confirmed shared tasks can establish proximity. A suggestion must never
  // become a reason for another suggestion, or depend on someone's private route.
  const position=c=>{
    if (c.reviewBooth || !c.hall || !c.booth) return;
    const m=norm(c.booth).match(/^([ァ-ンぁ-んA-Za-z])-(\d{1,2})(?:ab|a|b)$/);
    return m && {block:c.hall+':'+m[1],number:Number(m[2])};
  };
  for (const c of stops) {
    const assigned=c.shared && c.variants.map(v=>v.circle.assignee).find(available);
    c.buyer=!c.shared?myId:available(overrides[c.key])?overrides[c.key]:assigned || '';
    for (const p of c.products) {
      const task=c.shared?taskByKey.get(purchaseTaskKey(c,p)):null;
      const claimed=task?.buyer && attending.some(person=>person.id===task.buyer);
      p.buyer=claimed?task.buyer:c.buyer;
      p.explicit=!!(claimed || assigned);
      p.task=task?.buyer && !claimed?{...task,buyer:'',requester:'',target:''}:task;
      for (const l of p.lines) {
        l.receipts=c.shared?sharedReceipts(people,l.id,l.qty):l.product.bought?
          [{id:l.id,buyer:myId,...packReceiptLots(receiptLots(l.product,Math.min(l.qty,l.product.bought)))}]:[];
        l.bought=l.receipts.reduce((sum,receipt)=>sum+receipt.qty,0);
      }
      if (c.shared) {
        const report=p.lines.map(line=>shortages.get(line.id)).filter(Boolean).sort((a,b)=>b.at-a.at)[0];
        if (report && report.reason==='sold' && report.at>=p.stockAt) {
          p.stock='sold'; p.stockAt=report.at; p.stockSource='';
        }
        const update=stockByKey.get(purchaseTaskKey(c,p));
        if (update && update.at>p.stockAt) {
          p.stock=update.status;
          p.stockAt=update.at;
          p.stockReporter=update.reporter;
          p.stockSource='';
        }
        if (report && !(report.reason==='sold' && p.stock!=='sold' && p.stockAt>report.at) && p.lines.some(line=>line.bought<line.qty)) {
          p.shortfall=report;
        }
        if (task?.plans) {
          const released=new Set([local,...remote].filter(person=>person.shortfalls?.some(r=>
            r.day===day && r.taskRevision===task.revision && p.lines.some(l=>l.id===r.lineId))).map(m=>m===local?myId:m.id));
          const buyers=splitAssignments(p,attending,released,eligible);
          checkHandover(p,buyers.has(task.target));
          if (needed(p) && position(c)) for (const id of buyers) {
            if (!anchors.has(id)) anchors.set(id,new Set());
            anchors.get(id).add(c);
          }
          continue;
        }
        if (p.explicit && needed(p) && !p.shortfall && position(c)) {
          if (!anchors.has(p.buyer)) anchors.set(p.buyer,new Set());
          anchors.get(p.buyer).add(c);
        }
      }
    }
  }
  for (const c of stops) {
    const assignedBuyers=new Set();
    const fixed=c.buyer;
    const owners=new Set(c.products.filter(needed).flatMap(p=>p.lines.filter(pending).map(l=>l.owner)));
    const near=new Set();
    if (c.shared && anchors.size && position(c)) {
      const {block,number}=position(c);
      for (const [id,places] of anchors) for (const other of places) {
        const at=position(other);
        // Both clients and the server can verify neighboring numbers in one block.
        if (at.block===block && Math.abs(number-at.number)<=2) {
          near.add(id); break;
        }
      }
    }
    const entryWeight={must:20,want:8,optional:2,hold:0}[c.priority];
    const cost=m=>counts[m.id]*4+hallDistance(m.starts[day],c.hall)/4+ticketRank(m.tickets[day])*entryWeight;
    for (const p of c.products) {
      const task=p.task;
      if (p.routeLines) {
        if (needed(p)) for (const line of p.routeLines) if (line.buyer) {
          assignedBuyers.add(line.buyer);
          c.buyer ||= line.buyer;
        }
        continue;
      }
      if (c.shared && !fixed && !p.explicit && needed(p)) {
        const wants=new Set(p.lines.filter(pending).map(l=>l.owner));
        let candidates=pool.filter(m=>wants.has(m.id));
        if (!candidates.length) candidates=pool.filter(m=>owners.has(m.id));
        if (candidates.length && !candidates.some(m=>near.has(m.id))) {
          const earliest=Math.min(...candidates.map(m=>ticketRank(m.tickets[day])));
          candidates.push(...pool.filter(m=>near.has(m.id) && ticketRank(m.tickets[day])<earliest));
        } else if (!candidates.length) {
          candidates=pool.filter(m=>near.has(m.id));
          if (!candidates.length) candidates=[...pool];
        }
        candidates.sort((a,b)=>cost(a)-cost(b) || Number(wants.has(b.id))-Number(wants.has(a.id)) || a.id.localeCompare(b.id));
        p.buyer=candidates[0]?.id || '';
      }
      const report=p.shortfall;
      if (report && p.stock!=='sold' && report.taskRevision===(task?.revision || 0) && p.buyer===report.author) {
        p.buyer=''; p.explicit=false;
        if (task) p.task={...task,buyer:'',requester:'',target:''};
      }
      checkHandover(p,p.buyer && p.buyer===task?.target);
      if (needed(p)) c.buyer ||= p.buyer;
      p.suggested=!p.explicit && c.shared && priorityRank(c.priority)<2?p.buyer:'';
      for (const l of p.lines) {
        // Suggestions balance the team workload, but do not transfer anyone's purchases.
        l.buyer=!c.shared || p.explicit?p.buyer:eligible.has(l.owner)?l.owner:'';
        if (c.shared && p.buyer && p.stock!=='sold' && pending(l)) assignedBuyers.add(p.buyer);
      }
    }
    for (const buyer of assignedBuyers) counts[buyer]++;
  }
  return { groups, people, myId };
}
export function purchaseTotals(lines) {
  const wanted=lines.reduce((sum,line)=>sum+line.qty,0);
  const bought=lines.reduce((sum,line)=>sum+line.bought,0);
  return {wanted,bought,remaining:wanted-bought};
}
export function plannedPurchases(circles,days) {
  return days.map(day=>{
    const entries=circles.filter(circle=>circle.day===day).map(circle=>({
      circle,products:circle.products.filter(product=>product.qty>0 && !product.privateHistory)
    })).filter(entry=>entry.products.length);
    const qty=entries.reduce((sum,entry)=>sum+entry.products.reduce((count,product)=>count+product.qty,0),0);
    return {day,entries,qty};
  }).filter(plan=>plan.entries.length);
}
function hallDistance(a, b) {
  if (!a || !b || a === b) return 0;
  if (a[0] === b[0]) return a.length === 1 || b.length === 1 ? 2 : 6 + Math.abs(Number(a[1]) - Number(b[1])) * 2 + (a === venueId.east7 || b === venueId.east7 ? 16 : 0);
  return a[0] === venueId.east || b[0] === venueId.east ? 40 : 16;
}
function distance(a, b) {
  if (a.hall !== b.hall) return hallDistance(a.hall, b.hall) + (!b.hall ? 50 : 0);
  const m = norm(a.booth).match(boothPattern), n = norm(b.booth).match(boothPattern);
  if (!m || !n) return 4;
  if (m[1] === n[1]) return Math.abs(Number(m[2])-Number(n[2])) / 6 + 1;
  return 3 + Math.min(14, Math.abs(m[1].codePointAt(0)-n[1].codePointAt(0))/4);
}
export function routeRisk(circle,buyer) {
  const products=circle.products.filter(p=>(p.shoppingLines || p.lines).some(line=>line.buyer===buyer && line.bought<line.qty));
  return ['low','limited'].find(stock=>products.some(p=>p.stock===stock)) || '';
}

export function makeRoute(board, buyer, start, visited, mapDistance, visits, nextKey) {
  const pending = board.groups.filter(c => !c.reviewBooth && !(c.inheritedFrom && !(c.day && c.hall && c.booth)) && !visited.has(c.key) && !visits?.get(c.key)?.blocked &&
    (visits?.get(c.key)?.browse || visits?.get(c.key)?.extra || c.products.some(p => p.stock !== 'sold' && (p.shoppingLines || p.lines).some(l => l.buyer === buyer && l.bought < l.qty))));
  const route = [];
  const urgency={low:48,limited:16};
  const labelWeight={must:32,want:12,optional:0,hold:-14};
  const priority=new Map(pending.map(c=>[c.key,labelWeight[circlePriority(c.priority)]+(urgency[routeRisk(c,buyer)] || 0)+(visits?.get(c.key)?.score || 0)]));
  const browseOnly=c=>Number(!!visits?.get(c.key)?.browse);
  let from = start || {};
  while (pending.length) {
    const score = c => (mapDistance?.(from,c) ?? distance(from,c)) - priority.get(c.key);
    const scores=new Map(pending.map(c=>[c,score(c)]));
    pending.sort((a,b) => Number(b.key===nextKey)-Number(a.key===nextKey) || browseOnly(a)-browseOnly(b) || scores.get(a)-scores.get(b) || a.key.localeCompare(b.key,'ja'));
    from = pending.shift();
    route.push(from);
  }
  return route;
}
function dailyContributions(people, transfers) {
  const rows=people.map(({id})=>({id,helped:0,received:0,net:0,unknown:0,rank:0}));
  const members=new Map(rows.map(row=>[row.id,row]));
  for (const {from,to,amount,unknown} of transfers) {
    const buyer=members.get(from), owner=members.get(to);
    buyer.unknown+=unknown;
    owner.unknown+=unknown;
    buyer.helped+=amount;
    owner.received+=amount;
  }
  for (const row of rows) row.net=row.helped-row.received;
  rows.sort((a,b)=>b.net-a.net);
  for (const [i,row] of rows.entries()) row.rank=i && row.net===rows[i-1].net ? rows[i-1].rank : i+1;
  return rows;
}

// The route tab sets the request day. A handoff made and confirmed on the
// same event date belongs to that date, even when another tab was selected.
// Keep the recorded day when the handoff spans midnight or the date is unclear.
export function cashLedgerDay(request,event) {
  const {day,status,createdAt,updatedAt}=request;
  if (status!=='received' || !Number.isFinite(createdAt) || !Number.isFinite(updatedAt) || updatedAt<createdAt) return day;
  const {year,month,dates}=editions[event];
  const index=dates.findIndex(date=>{
    const start=Date.UTC(year,month-1,date,-9);
    return createdAt>=start && updatedAt<start+86400000;
  });
  return index<0?day:index+1;
}

export function ledger(board, supportRequests = []) {
  const totals = Object.fromEntries(board.people.map(p => [p.id,{budget:0, unknown:0, paid:0, spent:0, paidUnknown:0, spentUnknown:0}]));
  const offsets = new Map(), transfers = [];
  const addDebt = (debtor, creditor, amount, unknown = 0) => {
    const [first,second] = [debtor,creditor].sort();
    const key = first + ':' + second;
    const pair = offsets.get(key) || {first,second,amount:0,unknown:0};
    pair.unknown += unknown;
    pair.amount += (debtor === first ? 1 : -1) * amount;
    offsets.set(key,pair);
  };
  for (const c of board.groups) for (const p of c.products) for (const l of p.lines) {
    const total = totals[l.owner];
    const plannedPrice = l.product.price ?? p.price ?? null;
    if (p.stock !== 'sold') {
      if (plannedPrice === null) total.unknown += l.qty;
      else total.budget += l.qty * plannedPrice;
    }
    for (const receipt of l.receipts) {
      if (!receipt.qty) continue;
      const lots=receiptLots(receipt);
      let amount=0,unknown=0;
      for (const lot of lots) {
        if (lot.paid===null) unknown+=lot.qty;
        else amount+=lot.qty*lot.paid;
      }
      const buyer=totals[receipt.buyer];
      total.spent+=amount;
      buyer.paid+=amount;
      total.spentUnknown+=unknown;
      buyer.paidUnknown+=unknown;
      if (l.owner===receipt.buyer) continue;
      addDebt(l.owner,receipt.buyer,amount,unknown);
      transfers.push({id:receipt.id,from:receipt.buyer,to:l.owner,name:p.name,circle:c.name,qty:receipt.qty,
        unit:lots.length===1?lots[0].paid:null,lots,amount,unknown,shared:c.shared});
    }
  }
  const cash = supportRequests.filter(r=>r.status === 'received' && r.supporter && r.requester !== r.supporter);
  for (const r of cash) addDebt(r.requester,r.supporter,r.amount);
  return { totals, offsets:[...offsets.values()].map(p => ({from:p.amount >= 0 ? p.first:p.second,to:p.amount >= 0?p.second:p.first,amount:Math.abs(p.amount),unknown:p.unknown})), contributions:dailyContributions(board.people,transfers), transfers, cash };
}

export function settlement(dailyBooks, payments, memberId) {
  const pairs = new Map();
  function pairFor(from,to) {
    const [first,second]=[from,to].sort();
    const key=first+':'+second;
    if (!pairs.has(key)) pairs.set(key,{first,second,days:[],payments:[],net:0,repaid:0,unknown:0,pending:null});
    return pairs.get(key);
  }
  for (const {day,books} of dailyBooks) for (const entry of books.offsets) {
    if (entry.from!==memberId && entry.to!==memberId) continue;
    const pair=pairFor(entry.from,entry.to);
    pair.days.push({day,...entry});
    pair.net += entry.from===pair.first ? entry.amount : -entry.amount;
    pair.unknown += entry.unknown;
  }
  for (const payment of payments) {
    if (payment.from!==memberId && payment.to!==memberId || payment.status==='cancelled') continue;
    const pair=pairFor(payment.from,payment.to);
    pair.payments.push(payment);
    if (payment.status==='pending') pair.pending=payment;
    else if (payment.status==='confirmed') pair.repaid += payment.from===pair.first ? payment.amount : -payment.amount;
  }
  return [...pairs.values()].map(pair=>{
    const balance=pair.net-pair.repaid;
    const status=pair.pending?'pending':pair.unknown?'unknown':balance?'due':pair.payments.length?'settled':'offset';
    return {...pair,from:balance>=0?pair.first:pair.second,to:balance>=0?pair.second:pair.first,amount:Math.abs(balance),status};
  });
}
