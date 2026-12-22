export const minute=60000,dayMs=86400000
export const blocks=['lesson','formula','exercise']
export const names={lesson:'Мини-уроки',formula:'Формулы',exercise:'Задачи',strict:'Формулировки',exam:'Репетиция'}
export const types={definition:'Определение',theorem:'Теорема',method:'Метод',problem:'Задача'}
export const results={ok:'Самостоятельно',some:'Частично',miss:'Не вспомнил',skip:'Пропуск',intro:'Знакомство'}
export const key=c=>'c.'+c.id+'@'+c.assessmentRevision
export const day=t=>{let d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function addDay(t,n){let d=new Date(t);d.setDate(d.getDate()+n);return day(d)}
export const daysLeft=(cfg,t)=>cfg.date?Math.round((Date.parse(cfg.date)-Date.parse(day(t)))/dayMs):Infinity
export const weekdays=['Вс','Пн','Вт','Ср','Чт','Пт','Сб']
export const base=c=>['recall','application'].includes(c.kind)
export const blockOf=c=>base(c)?'lesson':c.kind
export function defaults(){
  return {date:'',time:'',start:'09:00',end:'23:00',gap:5,pause:0,intensity:'standard',limit:2,manual:0,
    style:{theme:'light',accent:'#21684f',bg:'',scale:100,corner:'br',monitor:'',offset:22,opacity:98,size:72,avatar:'stick',animation:'loop',speed:100,volume:22,sound:'default',radius:18,ink:''},
    blocks:Object.fromEntries(blocks.map((b,i)=>[b,{on:true,minutes:[20,60,180][i],active:true,limit:i?0:6,
      later:10,seconds:12,early:true,custom:false,hours:weekdays.map(()=>['09:00','23:00',true]),style:{}}]))}
}
export const hours=(cfg,b,t)=>cfg.blocks[b].custom?cfg.blocks[b].hours[new Date(t).getDay()]:[cfg.start,cfg.end,true]
export function inside(cfg,b,t){
  const [a,z,on]=hours(cfg,b,t),v=new Date(t).toTimeString().slice(0,5)
  if(a===z)return !!on
  if(on&&v>=a&&(a>z||v<z))return true
  const [y,e,open]=hours(cfg,b,new Date(addDay(t,-1)+'T12:00').getTime())
  return open&&y>e&&v<e
}
export function dueTime(s,cfg,b){
  if(!s)return 0
  if(!s.date)return s.at||0
  const t=new Date(s.date+'T00:00').getTime()
  const [a,z,on]=hours(cfg,b,t)
  return Math.max(s.at||0,!on||a===z||inside(cfg,b,t)?t:new Date(s.date+'T'+a).getTime())
}
export function grade(c,ticks,hints){
  const req=c.rubric.filter(r=>r.essential), n=req.filter(r=>ticks.includes(r.id)).length
  return n===0?'miss':n===req.length&&!hints?'ok':'some'
}
export function advance(prev,result,t,used){
  const ok=result==='ok',stage=ok?Math.min(4,prev.stage+1):result==='miss'?0:Math.max(0,prev.stage-1)
  const wait=ok?[0,1,3,7,14][stage]:used>=2?1:0
  return {stage,at:t+20*minute,date:wait?addDay(t,wait):'',error:!ok,last:t,
    dates:ok?[...new Set([...prev.dates,day(t)])].slice(-2):[],failed:ok?prev.failed:t}
}
export function engine({pack,progress:p},cfg,now=Date.now()){
  const {skills,cards,tickets}=pack
  const skill=id=>sm.get(id),card=id=>cm.get(id)
  const sm=new Map(skills.map(s=>[s.id,s])),cm=new Map(cards.map(c=>[c.id,c]))
  const grouped=new Map(skills.map(s=>[s.id,[]])),order=new Map(skills.map((s,i)=>[s.id,i]))
  cards.forEach(c=>grouped.get(c.skillId).push(c))
  const all=id=>grouped.get(id)||[],core=id=>all(id).filter(base)
  const ids=t=>[...new Set(t.parts.flatMap(a=>a.coreSkillIds))]
  const count=new Map()
  for(let t of tickets)for(let id of ids(t))count.set(id,1+(count.get(id)||0))
  const score=c=>p.scores[key(c)]||{stage:0,dates:[],at:0}
  const due=c=>{
    const current=score(c)
    const past=!current.last?p.log.findLast(r=>r.card===c.id&&r.credit):null
    return Math.max(dueTime(current,cfg,blockOf(c)),past?past.time+20*minute:0)
  }
  const started=id=>!!p.intro['s.'+id]
  const ready=id=>skill(id).prerequisiteIds.every(k=>core(k).every(c=>score(c).dates.length))
  const confirmed=c=>score(c).dates.length>=2
  const mastered=id=>core(id).every(confirmed)
  const today=day(now),left=daysLeft(cfg,now)
  const todayLog=()=>p.log.filter(x=>x.day===today)
  const used=c=>todayLog().filter(r=>r.card===c.id&&r.credit).length
  const eligible=c=>used(c)<2&&now>=due(c)&&(base(c)?started(c.skillId):
    (ready(c.skillId)||!!score(c).last)&&(c.difficulty!=='exam'||!all(c.skillId).some(x=>x.difficulty==='basic')||
    all(c.skillId).some(x=>x.difficulty==='basic'&&score(x).dates.length)))
  const rank=(a,b)=>Number(b.importance==='core')-Number(a.importance==='core')||
    (count.get(b.id)||0)-(count.get(a.id)||0)||order.get(a.id)-order.get(b.id)
  const compare=(a,b)=>Number(skill(b.skillId).importance==='core')-Number(skill(a.skillId).importance==='core')||
    Number(!!score(b).error)-Number(!!score(a).error)||due(a)-due(b)||score(a).stage-score(b).stage||
    rank(skill(a.skillId),skill(b.skillId))||a.id.localeCompare(b.id)
  const maxNew=left<=7?Math.min(cfg.limit,1):cfg.limit
  const newToday=todayLog().filter(l=>l.result==='intro').length
  function capacity(shown=0,t=now){
    const conf=cfg.blocks.lesson
    const hist=[...new Set(p.shows.map(r=>r.day))].slice(-5)
    const recent=p.shows.filter(r=>hist.includes(r.day))
    const mean=recent.length>=5?recent.reduce((a,r)=>a+r.done,0)/recent.length:2
    let slots=0
    if(conf.on){
      const [a,z,on]=hours(cfg,'lesson',t)
      const mins=x=>+x.slice(0,2)*60 + +x.slice(3)
      const d=new Date(now),m=day(t)===today?d.getHours()*60+d.getMinutes():0
      const end=day(t)===cfg.date&&cfg.time?mins(cfg.time):1440
      const available=on?(a===z?Math.max(0,end-m):a<z?Math.max(0,Math.min(end,mins(z))-Math.max(m,mins(a))):Math.max(0,end-Math.max(m,mins(a)))+Math.max(0,Math.min(end,mins(z))-m)):0
      slots=Math.min(conf.limit?Math.max(0,conf.limit-shown):Infinity,Math.floor(available/conf.minutes))
    }
    return Math.floor(mean*slots)+cfg.manual
  }
  function queue(b,exclude=[],manual=false,shown=0){
    let pool=cards.filter(c=>blockOf(c)===b&&!exclude.includes(c.id))
    if(b==='lesson'){
      const repeats=pool.filter(eligible).sort(compare)
      const required=repeats.filter(c=>skill(c.skillId).importance==='core')
      const next=skills.filter(s=>!started(s.id)&&ready(s.id)&&(s.importance==='core'||left>7)).sort(rank)[0]
      const room=capacity(shown)+Math.max(1,3-exclude.length)
      if(next&&(manual||newToday<maxNew)&&(!required.length||left>2&&exclude.length&&!score(required[0]).error&&required.length<room&&next.importance==='core'&&newToday===0))
        return {intro:next}
      return repeats.length?{card:repeats[0]}:null
    }
    pool=pool.filter(c=>c.difficulty!=='exam'||!all(c.skillId).some(x=>x.difficulty==='basic')||
      all(c.skillId).some(x=>x.difficulty==='basic'&&score(x).dates.length))
    const available=pool.filter(eligible)
    const review=available.filter(c=>score(c).last).sort(compare)[0]
    const fresh=available.filter(c=>!score(c).last).sort((a,b)=>Number(started(b.skillId))-Number(started(a.skillId))||
      Number(a.difficulty==='exam')-Number(b.difficulty==='exam')||rank(skill(a.skillId),skill(b.skillId)))[0]
    const early=cfg.blocks[b].early&&pool.filter(c=>score(c).last&&now-(score(c).shown||score(c).last)>=cfg.blocks[b].minutes*minute).sort((a,b)=>(score(a).shown||score(a).last)-(score(b).shown||score(b).last))[0]
    return review||fresh||early?{card:review||fresh||early}:null
  }
  function record({uid,card:id,skill:sid,term,block,hints=0,ticks=[],credit,showId},result){
    const prior=p.log.find(r=>r.uid===uid)
    if(prior)return prior
    const c=card(id),intro=result==='intro'
    const counts=!!(c&&credit&&eligible(c)&&result!=='skip'&&!intro)
    const entry={uid,card:id,skill:sid,term,block,hints,ticks,credit:counts,result,time:now,day:today,rev:c?.assessmentRevision}
    if(intro&&!started(sid)){
      p.intro['s.'+sid]=now
      for(const x of core(sid))p.scores[key(x)]={stage:0,dates:[],at:now+20*minute}
    }else if(counts)p.scores[key(c)]=advance(score(c),result,now,used(c)+1)
    if(c&&block!=='strict'&&score(c).last)score(c).shown=now
    const show=p.shows.find(s=>s.id===showId)
    if(show&&result!=='skip')show.done++
    p.log.push(entry)
    return entry
  }
  const exercises=t=>t.parts.map(a=>cards.find(c=>c.kind==='exercise'&&c.promptMd===a.promptMd)).filter(Boolean)
  const signature=t=>JSON.stringify([t.parts.map(a=>[a.promptMd,a.coreSkillIds]),ids(t).flatMap(core).map(key)])
  function examResult(t,attempt){
    if(p.exams.some(e=>e.uid===attempt.uid))return
    const missed=[]
    for(const c of ids(t).flatMap(core)){
      const r=grade(c,attempt.marks[c.id]||[],0)
      if(r==='ok')continue
      missed.push(c.id)
      if(!started(c.skillId))continue
      p.scores[key(c)]=advance(score(c),r,now,used(c))
      if(p.saved.lesson?.card===c.id)delete p.saved.lesson
    }
    const practiceMissed=exercises(t).filter(c=>grade(c,attempt.marks[c.id]||[],0)!=='ok').map(c=>c.id)
    p.exams.push({uid:attempt.uid,id:t.id,time:now,missed,practiceMissed,sign:signature(t)})
  }
  function status(t){
    const list=ids(t),checks=list.flatMap(core)
    const exam=p.exams.findLast(e=>e.id===t.id)
    const n=list.filter(mastered).length
    const urgent=checks.filter(c=>started(c.skillId)&&(score(c).error||due(c)<=now)).sort(compare)[0]
    const weak=urgent||checks.find(c=>!confirmed(c))
    const passed=exam&&!exam.missed.length&&!exam.practiceMissed?.length&&exam.sign===signature(t)&&!checks.some(c=>score(c).failed>exam.time)
    const label=urgent?'Повторить':n===list.length?(passed?'Отвечен целиком':'База подтверждена'):list.some(started)||exam?'В работе':'Не начат'
    return {n,total:list.length,label,exam,weak,next:Math.min(...checks.filter(c=>started(c.skillId)).map(due))}
  }
  function forecast(shown=0){
    const ds=Math.max(0,Math.min(3660,left+(cfg.time?1:0)))
    const end=Date.parse(cfg.date+'T'+(cfg.time||'00:00'))
    let work=0,short=false,possible=0,lessons=0
    if(cfg.date)for(let i=0;i<ds;i++){
      const d=new Date(addDay(now,i)+'T12:00').getTime()
      const cap=capacity(i?0:shown,d)
      possible+=cap
      lessons+=Math.min(left-i<=7?1:cfg.limit,cap)
    }
    const missing=skills.filter(s=>s.importance==='core'&&!started(s.id)).length
    for(const c of cards.filter(c=>base(c)&&skill(c.skillId).importance==='core')){
      const need=2-score(c).dates.length
      work+=need||Number(due(c)<end)
      if(need>ds||need&&due(c)>=end)short=true
    }
    return {work:work+missing,possible,missing,short,lessons,ds}
  }
  return {skill,card,core,all,exercises,started,ready,eligible,due,score,confirmed,mastered,queue,record,status,examResult,ids,forecast,left,newToday,maxNew,capacity,compare}
}

// Schedules count invitations independently of assessment deadlines.
export function reset(clocks,cfg,b,t,later=false){
  const old=clocks[b],ms=(later?cfg.blocks[b].later:cfg.blocks[b].minutes)*minute
  clocks[b]={day:day(t),count:old?.day===day(t)?old.count:0,remaining:ms,until:t+ms,later}
}
export function tick(clocks,cfg,t,desktop,busy,available){
  const delta=Math.min(8000,Math.max(0,t-(clocks.last||t)))
  if(desktop.resume||(clocks.last&&t-clocks.last>90000))clocks.gap=Math.max(5*minute,clocks.gap||0)
  clocks.last=t
  const safe=desktop.ok&&cfg.pause<=t&&(!cfg.date||t<Date.parse(cfg.date+'T'+(cfg.time||'00:00')))
  if(safe)clocks.gap=Math.max(0,(clocks.gap||0)-delta)
  const candidates=[]
  for(const b of [...blocks].reverse()){
    const pref=cfg.blocks[b]
    if(!clocks[b])reset(clocks,cfg,b,t)
    const c=clocks[b]
    if(c.day!==day(t)){c.count=0;c.day=day(t)}
    if(!pref.on||b===busy)continue
    const open=safe&&inside(cfg,b,t)
    if(pref.active){if(open)c.remaining=Math.max(0,c.remaining-delta)}
    else c.remaining=Math.max(0,c.until-t)
    if(c.remaining>0)continue
    c.ready??=pref.active?t:c.until
    if(open&&!busy&&!clocks.gap&&(!pref.limit||c.count<pref.limit)&&available(b))candidates.push(b)
  }
  return candidates.sort((a,b)=>clocks[a].ready-clocks[b].ready)[0]
}
export function chunks(text){
  // Keep mathematical expressions intact, including spaces in LaTeX.
  const tokens=text.match(/\$\$[\s\S]*?\$\$|\$[^$]*\$|[^$\s]+|\s+/g)||[]
  let current='',pieces=[],words=0
  for(const tok of tokens){
    current+=tok
    if(tok.trim())words++
    if(words>=7||words>=3&&/[,;:.!?]$/.test(tok)){
      pieces.push(current.trim());current='';words=0
    }
  }
  if(current.trim())pieces.push(current.trim())
  if(pieces.length>1&&pieces.at(-1).length<7){const x=pieces.pop();pieces[pieces.length-1]+=' '+x}
  return pieces
}
