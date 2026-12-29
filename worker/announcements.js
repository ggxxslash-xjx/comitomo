import {editions,mentionsComitia,eventNumbers} from '../web/events.js';
import {clockMinutes,scheduleStates} from '../web/day-plans.js';

export const menuEditions=eventNumbers;
export function conflictsWithComitia(post,event) {
  if (post.comitiaMedia || mentionsComitia(post.text)) return true;
  // A clean, explicitly attributed Comiket post stands on its own even if the artist's current profile advertises COMITIA.
  return mentionsComitia(post.authorName) && !menuEditions(post.text).includes(event) &&
    !post.text.normalize('NFKC').includes(editions[event]?.season);
}
// Match a distribution heading, never a standalone cafe or restaurant menu.
export const menuWords=/品書き|おしながき|おし書き|お品がき|オシナガキ|お品書|頒布(?:物|品)?\s*(?:の\s*)?(?:一覧|リスト|メニュー|menu(?![a-z]))/i;
export const menuPreview=/今夜公開予定|後日公開|作成中|準備中|後日.{0,6}公開|頒布(?:物|品)?[^\n]{0,16}(?:公開予定|投稿予定|明日公開)/i;
const stockSignals={
  sold:/(?:無|な)くなりました|完売(?!間近|寸前|しそう|見込|まで)|売り切(?!れそう)|品切(?!れそう)|売切|售罄|切货|(?<!almost )sold[ -]?out(?! soon)/i,
  low:/残り|残部|残少|僅少|在庫少|完売間近|あと(?:わずか|少し)|少量|告急|low stock|almost sold out|few left/i,
  limited:/限数|制限|一人|ひとり|一会計|\d\s*限|限购|per person|purchase limit/i,
  available:/補充|再入荷|在庫復活|解除|restock|back in stock|limit lifted/i
};
export function menuScore(post,event) {
  const text=post.text.normalize('NFKC'), named=menuEditions(text);
  if (conflictsWithComitia(post,event) || named.length && !named.includes(event)) return 0;
  const menu=menuWords.test(text) && !menuPreview.test(text), photos=post.images?.length>0;
  const preview=/配信告知|お品書きを?出します|お品書き.*(?:忘れ|今夜公開)|予約開始/.test(text);
  return Math.max(1,2+(menu?10:0)+(photos?3:0)+(menu && photos?12:0)+(named.includes(event)?5:0)+
    (text.includes(editions[event].season)?2:0)+(menu && /[東西南][1-8]?\s*[A-Zア-ンあ-ん][-ー]?\d/i.test(text)?3:0)-(preview?12:0));
}
export function menuSources(posts,event,verified=false) {
  const ranked=posts.map(post=>({post,score:menuScore(post,event)})).filter(p=>p.score>0)
    .sort((a,b)=>b.score-a.score || Date.parse(b.post.at)-Date.parse(a.post.at)).map(p=>p.post);
  const first=ranked.find(post=>verified || menuEditions(post.text).includes(event) || post.text.normalize('NFKC').includes(editions[event].season));
  if (!first) return [];
  if (first.images?.length || !/https?:\/\//.test(first.text)) return [first];
  // An offsite poster may be unavailable. Fill gaps only from this account's
  // public, same-edition offers, retaining a separate source for each item.
  const supporting=ranked.filter(post=>post!==first && !/^@/.test(post.text) && !/配信告知|通販限定/.test(post.text) &&
    (menuEditions(post.text).includes(event) || onEventDate(post,event)) &&
    /(?:円|セット.{0,5}(?:完売|\d限)|単品|頒布価格|ポーチ完売)/.test(post.text.normalize('NFKC')));
  return [first,...supporting.slice(0,5)];
}
function onEventDate(post,event,day) {
  const edition=editions[event], stamp=Date.parse(post.at);
  if (!edition || !Number.isFinite(stamp)) return false;
  const date=new Date(stamp+9*3600000);
  return date.getUTCFullYear()===edition.year && date.getUTCMonth()+1===edition.month &&
    (day?edition.dates[day-1]===date.getUTCDate():edition.dates.includes(date.getUTCDate()));
}
export function announcementDay(post,event,day) {
  const named=menuEditions(post.text);
  const days=[...post.text.normalize('NFKC').matchAll(/(?:第\s*)?([123一二三])\s*日目/g)];
  return !conflictsWithComitia(post,event) && (named.includes(event) || !named.length && onEventDate(post,event,day)) && !days.some(match=>(Number(match[1]) || ' 一二三'.indexOf(match[1]))!==day) &&
    (!onEventDate(post,event) || onEventDate(post,event,day));
}
// A later date can introduce a separate statement about remaining stock.
export function watchPostForDay(post,event,day) {
  if (!Number.isFinite(Date.parse(post.at))) return;
  if (announcementDay(post,event,day)) return post;
  if (!onEventDate(post,event,day) || conflictsWithComitia(post,event) ||
      menuEditions(post.text).some(id=>id!==event)) return;
  const text=post.text.normalize('NFKC');
  const next=text.search(/(?<=[。!、,\n])\s*(?:第\s*)?[123一二三]\s*日目/);
  if (next<1) return;
  const current={...post,text:text.slice(0,next).trim()};
  if (stockSignals.sold.test(current.text) && announcementDay(current,event,day)) return current;
}
export const newBooksSold=text=>/^新刊[はが]?(?:全部|すべて|全て|全種)[がは]?(?:(?:無|な)くなりました|完売(?:しました|です)?)(?:[!。\s]+すみません)?[!。\s]*$/u.test(text.normalize('NFKC').trim());
const sourceOf=post=>'https://x.com/i/web/status/'+post.id;
const eventBase=post=>({source:sourceOf(post),at:Date.parse(post.at)});
function evidencePost(posts,update) {
  if (!update.evidence) return;
  const matches=posts.filter(p=>(!update.postId || p.id===update.postId) && p.text.includes(update.evidence));
  return matches.length===1?matches[0]:undefined;
}
function compactLimits(text) {
  // The shorthand can concatenate multiple products without punctuation.
  return [...text.matchAll(/([^\s、。！!？?：:・,\d]{1,48}?)(?:は|を)?\s*([1-9]\d?)\s*限(?!定|月)/gu)]
    .map(([,name,number])=>({name:name.replace(/^(?:と|及び)/,''),limit:Number(number)}));
}
// A short onsite clause can be resolved without guessing a title when exactly
// one known product matches its category. Leave ambiguous categories to review.
function stockClause(clause,known) {
  clause=clause.trim().replace(/(?:無|な)くなりました$/,'完売しました');
  const match=clause.match(/^(.{1,48}?)(?:の数)?[はもが]?(?:残り(?:少|わずか|僅)|完売(?:しました|です|！|!|$))/u);
  if (!match) return;
  const [,subject]=match;
  const stock=clause.includes('完売')?'sold':'low';
  const exact=known.filter(p=>p.name.normalize('NFKC')===subject);
  if (exact.length===1) return {...exact[0],stock,limit:null};
  const category=subject.match(/^(?:新作(?:の)?)?(?:B[1-5])?(タペストリー|グッズセット|アクスタ|プレイマット)$/)?.[1];
  if (!category) return;
  const candidates=known.filter(p=>p.name.normalize('NFKC').replace(/\s|(?:[0-9]+点)/g,'').includes(category));
  if (candidates.length===1) return {...candidates[0],stock,limit:null};
}
function compactProduct(name,limit,post,known) {
  const item=known.find(p=>p.name.normalize('NFKC')===name);
  return {...(item || {name,kind:/セット$/.test(name)?'set':'single',unlisted:true}),stock:'limited',limit,...eventBase(post)};
}
function timingFromQuote(text,post) {
  const at=Date.parse(post.at);
  if (!Number.isFinite(at) || /[?？]|昨日|明日|撤収しません|撤収しない|の場合|できれば|かどうか/.test(text)) return;
  const clock=stamp=>new Date(stamp+9*3600000).toISOString().slice(11,16);
  if (/(?:^|[!！、。\s]|[\p{Script=Katakana}])(?:撤収|頒布終了)(?:しました|しましたー|してました|いたしました)/u.test(text)) {
    return {status:'closes',time:clock(at)};
  }
  const relative=text.match(/(半時間|\d{1,2}時間(?:半|\d{1,2}分)?|\d{1,3}分)\s*後(?:くらい|ぐらい|ごろ|頃)?(?:には?|で|を目処に)?\s*(?:撤収|頒布終了|閉店)/);
  if (!relative) return;
  const hours=Number(relative[1].match(/(\d+)時間/)?.[1] || 0);
  const minutes=hours*60+Number(relative[1].match(/(\d+)分/)?.[1] || 0)+(relative[1].includes('半')?30:0);
  if (!minutes || minutes>360 || new Date(at+9*3600000).getUTCDate()!==new Date(at+(540+minutes)*60000).getUTCDate()) return;
  return {status:'closes',time:clock(at+minutes*60000),estimated:/かな|思い|予定|目[処安]|ごろ|頃|くらい|ぐらい|かも|約/.test(text)};
}
// An announcement may sell out a set and explicitly keep the single on sale.
function contradictsSellout(text,name) {
  const title=name.normalize('NFKC');
  const sentences=text.normalize('NFKC').split(/[。!！?？\n]+|(?<=完売)[、,]/u);
  const named=sentences.filter(sentence=>sentence.includes(title));
  return named.length>0 && !named.some(sentence=>stockSignals.sold.test(sentence)) &&
    named.some(sentence=>/まだあり|在庫あり|残って|残り.{0,3}(?:少|わずか)|[1-9]\d?限(?!定|月)|販売中|頒布中/.test(sentence));
}
export function watchObservations(posts,known,items,booth,event,day) {
  const valid=posts.map(post=>watchPostForDay(post,event,day)).filter(Boolean);
  const events=[];
  for (const post of valid.filter(post=>onEventDate(post,event,day))) {
    for (const line of post.text.normalize('NFKC').split(/\n/)) {
      if (/昨日|明日|予定.*限|限.*予定|通販|だった|解除|かも|ではありま|ではな|じゃな|[?？]|[「」]/.test(line)) continue;
      for (const clause of line.split(/[、。！!]/)) {
        if (/通販|もし|そう|ではな|ていま[せん]|見込|間近|次第|したら|しそう|残り.*完売/.test(clause)) continue;
        if (newBooksSold(clause)) {
          const books=known.filter(p=>p.kind==='single' && /^新刊(?!セット)/.test(p.name) && !/セット|グッズ|既刊/.test(p.name));
          for (const item of books.length?books:[{name:'新刊',kind:'single',unlisted:true}])
            events.push({...item,stock:'sold',limit:null,...eventBase(post)});
          continue;
        }
        const stock=stockClause(clause,known);
        if (stock) events.push({...stock,...eventBase(post)});
      }
      for (const {name,limit} of compactLimits(line)) events.push(compactProduct(name,limit,post,known));
      if (/^(?:約?\d|半時間|撤収|頒布終了)/.test(line.trim())) {
        const timing=timingFromQuote(line,post);
        if (timing) events.push({type:'timing',...timing,...eventBase(post)});
      }
    }
  }
  for (const p of items) {
    const post=evidencePost(valid,p), evidence=p.evidence?.normalize('NFKC');
    if (!post || typeof p.name!=='string' || !p.name || !stockSignals[p.stock]?.test(evidence)) continue;
    if (p.stock==='sold' && contradictsSellout(post.text,p.name)) continue;
    const item=known.find(item=>item.name===p.name && item.kind===p.kind);
    if (!item && !evidence.includes(p.name.normalize('NFKC'))) continue;
    const compact=compactLimits(evidence);
    const numbers=[...evidence.matchAll(/(\d+)\s*(?:個|部|冊|点|セット|枚|つ|copies|items?|sets?)/gi)].map(m=>Number(m[1]));
    const same=compact.find(c=>c.name===p.name.normalize('NFKC'));
    const limit=['limited','low'].includes(p.stock)?same?.limit ||
      (p.limit && (numbers.includes(p.limit) || compact.length===1 && compact[0].limit===p.limit)?p.limit:null):null;
    if (p.stock==='limited' && compact.length && !limit) continue;
    const restock=/補充|再入荷|在庫復活|restock|back in stock/i.test(evidence);
    events.push({...(item || {name:p.name,kind:p.kind,unlisted:true}),stock:p.stock,limit,
      ...(p.stock==='available' || restock?{restock}:{}),...eventBase(post)});
  }
  const signals={absent:/欠席|参加.*見送|お休み|not attend/i,opens:/頒布開始|販売開始|開店|遅れ|遅刻|open/i,
    closes:/撤収|頒布終了|閉店|clos/i,away:/離席|席を外|不在|away/i,open:/戻り|戻っ|再開|開始しました|back|reopen/i,
    accept:/(?=.*(?:差し入れ|gift))(?=.*(?:歓迎|受け取|受付|大丈夫|OK|welcome|accept))/i,
    letters:/(?=.*(?:手紙|letter))(?=.*(?:のみ|だけ|限り|only))/i,
    decline:/(?=.*(?:差し入れ|手紙|gift|letter))(?=.*(?:辞退|ご遠慮|不可|受け取れ|お断り|お控え|decline|no gifts|cannot accept))/i};
  for (const update of booth) {
    const post=evidencePost(valid,update), evidence=update.evidence?.normalize('NFKC');
    if (!post || !signals[update.status]?.test(evidence) || update.status==='accept' && signals.decline.test(evidence)) continue;
    const time=clockMinutes(update.time);
    const explicit=time!==null && [...evidence.matchAll(/(\d{1,2})(?::([0-5]\d)|時(?!間)(?:([0-5]?\d)分)?)/g)]
      .some(([,h,m1,m2])=>Number(h)*60+Number(m1 || m2 || 0)===time);
    let timing={status:update.status,time:explicit?update.time:''};
    if (['opens','closes'].includes(update.status) && !explicit) {
      timing=update.status==='closes' && onEventDate(post,event,day) && timingFromQuote(evidence,post);
      if (!timing) continue;
    } else if (update.status==='closes' && /かな|思い|目[処安]|ごろ|頃|くらい|ぐらい|かも|約/.test(evidence)) timing.estimated=true;
    events.push(scheduleStates.includes(update.status)?{type:'timing',...timing,...eventBase(post)}:{type:'gift',policy:update.status,...eventBase(post)});
  }
  // Prefer the source-matched analysis when it adds a limit to a low-stock
  // report from the same post. Retain a literal limit when present.
  const distinct=new Map();
  for (const e of events) {
    const key=[e.source,e.type || e.kind,e.name].join(':');
    const previous=distinct.get(key);
    if (previous && !e.type && [previous.stock,e.stock].every(s=>s==='low' || s==='limited')) {
      distinct.set(key,{...e,stock:[previous.stock,e.stock].includes('low')?'low':'limited',limit:previous.limit ?? e.limit});
    } else distinct.set(key,e);
  }
  return [...distinct.values()];
}
