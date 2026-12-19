const clean = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim();
const normalized = s => clean(s.normalize('NFKC')).replace(/[‐‑‒–—―−]/g, '-');
const one = values => values.size === 1 ? values.values().next().value : '';
const otherEvent = /comitia|コミティア|(?:コミケ|コミックマーケット|comic\s*market|(?:^|[^a-z0-9])c)\s*-?\s*(?!109\b)\d{3}(?!\d)/i;
const sensitiveText = /(?:^|[^a-z0-9])(?:r\s*[- ]?\s*18(?:g)?|18\s*\+|nsfw|成人向け?|成人限定|18禁|未成年閲覧禁止)(?![a-z0-9])/i;

function pricedItem(line) {
  line = line.replace(/^[\s・●○◆◇★☆■□▶▼※*#-]+/, '').trim();
  if (!line || line.length > 160 || /https?:|(?:予定|予価|仮価格|未定|目安|前後|程度|以上|以下|値引|割引|お釣|おつり|釣銭|送料|合計|総額|入場料|お会計|通販|から|[~〜→!?？]|(?:税込)?価格帯)/i.test(line)) return;
  const money = /(?:¥\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\s*円)?|(?:\d{1,3}(?:,\d{3})+|\d+)\s*円)/gu;
  const matches = [...line.matchAll(money)];
  if (matches.length !== 1) return;
  const [{0:raw,index}] = matches;
  const left = line.slice(0,index).trim(), right = line.slice(index+raw.length).trim();
  if (/[,./¥+-]$/.test(left) || (!raw.startsWith('¥') && /\d$/.test(left)) ||
      /(?:約|最大|最低|最安|参考|予算|およそ|くらい|以上|まで|割引|値下げ|均一|未確定|かも|完売|購入特典|おつり|お釣り|千円札|万円札)/.test(line)) return;
  if (/^[\d,./¥+-]/.test(right)) return;
  const trim = part => part.replace(/[（(]?税込(?:み)?[)）]?/g,'').replace(/^[\s:・]+|[\s:・]+$/g,'').trim();
  const before = trim(left).replace(/(?:頒布価格|会場価格|価格|各)$/,'').trim();
  const after = trim(right);
  if (!!before === !!after) return;
  // A leading amount must be separated from the product, not a sentence or a coin.
  if (after && !/^[\s:・]/.test(line.slice(index+raw.length))) return;
  if (/^(?:です|となり|で頒布|で販売|を用意|をご用意|お預かり|玉|につき|につきまして)/.test(after)) return;
  const name = before || after;
  const digits=raw.replace(/\D/g,'');
  if (/^0\d/.test(digits)) return;
  const price=Number(digits);
  if (!/\p{L}/u.test(name) || name.length > 80 || /^(?:各|計|価格|頒布|会場|税込|現金|お品書き|おしながき)$/.test(name) ||
      /(?:円|¥|[0-9]\s*[-/]\s*$|(?:です|になります|となります|で頒布)$)/.test(name) || price > 9999999) return;
  return {name,price};
}

export function parseCircleText(text) {
  const empty = {day:'',hall:'',booth:'',items:[]};
  if (typeof text !== 'string' || text.length > 30000) return empty;
  const body = normalized(text);
  if (otherEvent.test(body) || sensitiveText.test(body)) return empty;
  const days = new Set(), halls = new Set(), booths = new Set(), prices = new Map();
  let previousHall='';
  const current = /(?:コミケ|コミックマーケット|comic\s*market|(?:^|[^a-z0-9])c)\s*-?\s*109(?!\d)/i.test(body);
  for (const line of body.split(/[\r\n]+/)) {
    if (line.length > 512) { previousHall=''; continue; }
    for (const m of line.matchAll(/(?:^|[^\d])(?:第\s*)?([123一二三])\s*日目|(?:^|[^a-z0-9])day\s*([123])(?!\d)/gi)) {
      const d = m[1] || m[2];
      days.add(Number(d) || '一二三'.indexOf(d)+1);
    }
    if (current) {
      for (const m of line.matchAll(/(?:^|[^\d])12\s*[月/]\s*(29|30|31)(?!\d)/g)) days.add(Number(m[1])-28);
      for (const m of line.matchAll(/([火水木])曜(?:日)?/g)) days.add('火水木'.indexOf(m[1])+1);
    }
    let location = line.replace(/[「」『』【】\[\]()"“”‘’・:、,]/g,' ').replace(/\s+/g,' ').replace(/(東|西|南) ?地区 ?\1/g,'$1');
    const header=location.trim().match(/^(東|西|南) ?([1-8]) ?(?:ホール|館)$/);
    if (previousHall && /^(?:スペース ?)?[A-Za-zぁ-ゖァ-ヺ] ?(?:ブロック ?)?- ?\d{1,2}(?:ab|a|b)?$/i.test(location.trim())) {
      location=previousHall+' '+location.trim();
    }
    previousHall=header?header[1]+header[2]:'';
    for (const m of location.matchAll(/([東西南]) ?(?:地区 ?)?([1-8])? ?(?:(?:ホール|館) ?)?(?:スペース ?)?([A-Za-zぁ-ゖァ-ヺ]) ?(?:ブロック ?)?-? ?(\d{1,2})(?: ?(ab|a|b))?(?![a-z0-9円])/gi)) {
      if (!Number(m[4])) continue;
      halls.add(m[1]+(m[2] || ''));
      booths.add(m[3].toUpperCase()+'-'+m[4].padStart(2,'0')+(m[5] || '').toLowerCase());
    }
    for (const m of location.matchAll(/([東西南]) ?([1-8]) ?(?:ホール|館)/g)) halls.add(m[1]+m[2]);
    const item = pricedItem(line);
    if (item) {
      const {name,price} = item;
      prices.set(name,prices.has(name) && prices.get(name)!==price ? null : price);
    }
  }
  const clear = days.size>1 || halls.size>1 || booths.size>1;
  return {day:one(days),hall:clear?'':one(halls),booth:clear?'':one(booths),
    items:[...prices].filter(([,price])=>price!==null).slice(0,20).map(([name,price])=>({name,price}))};
}
