import {blocks,blockOf,base,types,names,minute,day,addDay,grade,defaults,engine,tick,reset,chunks,results,weekdays,inside} from './core.mjs'
import {scope,isProgram,examId,subject,legacyId,termSkill,subjectTimers,prepareProgress} from './program.mjs'
import {updatePack,validate} from './import.mjs'
import {$,esc,md,text,latex,icon,btn,tag,meter,header,box,date,timer,field,select,check,art,contrast} from './view.mjs'
import {graph,bindGraphs} from './graphs.mjs'
import {stylePanel,mediaFile,notice,applyStyle} from './style.mjs'

const bridge=window.chrome.webview, send=(type,props={})=>bridge.postMessage({type,...props})
const uid=()=>crypto.randomUUID()
let data,cfg,clocks,active,pack,p,E,schema,info,page='home',current='',panel='',filter='',search='',detail='',lastPage,session,toastTimer,showing='',previewing=false,desktop={},lastWrite=0,styleBlock='',time=Date.now(),customIds=[],testStage=0
let index=null, pending=null, epoch=uid()
const nav={home:'Сегодня',learn:'Обучение',strict:'Формулировки',formula:'Формулы',exercise:'Задачи',tickets:'Билеты',exam:'Репетиция',stats:'Статистика',materials:'Материалы',settings:'Настройки'}
const empty='Пока нет записей'
const idPack=()=> 'pack.'+active
const idProgress=()=> 'progress.'+active
function refresh(){
  time=Date.now()
  p=data[idProgress()]
  E=pack?engine({pack,progress:p},cfg,time):null
}
function save(progress=true,other={}){
  if(pending)return
  const values={settings:cfg,active,clocks,...other}
  if(active)values['clocks.'+active]=clocks
  if(progress&&p)values[idProgress()]=p
  send('save',{data:values});lastWrite=Date.now()
}
function toast(msg){
  $('#toast').textContent=msg;$('#toast').hidden=false;clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#toast').hidden=true,4200)
}
function error(msg){
  if(info?.test||info?.loadCourse){send('error',{text:msg});return}
  const el=$('#modal');el.innerHTML='<div class="stack"><h2>Не удалось выполнить действие</h2><div>'+esc(msg)+'</div>'+btn('Закрыть','dismiss')+'</div>';el.showModal()
}
window.onerror=(msg,url,line,col,err)=>error(err?.stack||msg)
window.onunhandledrejection=e=>error(e.reason?.stack||e.reason)
function stopWatch(){
  if(!session?.since)return
  session.elapsed+=Math.max(0,Date.now()-session.since);session.since=0
}
const elapsed=s=>s.elapsed+(s.since?Date.now()-s.since:0)
function leave(){
  if(!current)return
  stopWatch()
  if(current==='strict'&&session.showId)reset(clocks,cfg,'lesson',Date.now())
  if(blocks.includes(current))reset(clocks,cfg,current,Date.now())
  current='';session=null;save()
}
function go(where,arg=''){
  leave();page=where;filter=where==='strict'&&pack&&glossary().length?'terms':'';panel='';search='';detail=arg
  render()
}
function useSubject(id){
  active=id
  ;({pack,index}=scope(data[idPack()]))
  clocks=subjectTimers(data,id,data.active)
  if(pack){
    prepareProgress(pack,data[idProgress()])
    for(const b of blocks)if(!clocks[b])reset(clocks,cfg,b,Date.now())
  }
  refresh()
}
function cancelOld(){
  epoch=uid();showing='';previewing=false
  send('cancel',{epoch})
}
function setActive(id,next){
  if(pending||(!next&&id===active))return
  const k='pack.'+id, pk='progress.'+id
  const raw=next?.pack||data[k]
  if(!raw)throw Error('Предмет не найден')
  const view=scope(raw).pack
  const progress=prepareProgress(view,structuredClone(next?.progress||data[pk]))
  cancelOld()
  leave()
  const timers=subjectTimers(data,id,active)
  for(const b of blocks)if(!timers[b])reset(timers,cfg,b,Date.now())
  const changes={active:id,[pk]:progress,clocks:timers,['clocks.'+id]:timers}
  if(next)changes[k]=raw
  if(active&&active!==id)changes['clocks.'+active]=clocks
  if(!data.settings)changes.settings=cfg
  pending=changes
  document.body.inert=true
  send('commit',{data:changes})
}
function committed(){
  Object.assign(data,pending)
  pending=null;document.body.inert=false
  customIds=[];lastPage=null;session=null;current=''
  useSubject(data.active)
  go('home')
  toast(subject(pack)+' · '+counts(pack))
  if(info.loadCourse)send('loadedCourse',{id:active,questions:index?.theory.rows.length,problems:index?.practice.rows.length})
}
function importText(source){install(JSON.parse(source))}
function install(raw){
  const k='pack.'+raw.packId,pk='progress.'+raw.packId
  const old=data[k]&&{pack:data[k],progress:data[pk]}
  const next=updatePack(raw,old,schema)
  if(next===old&&active===raw.packId){
    toast('Эта версия уже загружена. Прогресс сохранён.')
    if(info.loadCourse)send('loadedCourse',{id:active,questions:index?.theory.rows.length,problems:index?.practice.rows.length})
    return
  }
  setActive(raw.packId,next===old?null:next)
}
function subjectPicker(){
  const options=Object.keys(data).filter(k=>k.startsWith('pack.')).map(k=>data[k])
  return `<label class="subject"><span>Предмет</span><select id="subject" aria-label="Предмет">
    ${options.map(a=>`<option value="${esc(a.packId)}" ${a.packId===active?'selected':''}>${esc(subject(a))}</option>`).join('')}
    <option value="">＋ Добавить предмет</option></select></label>`
}
const count=(c,kind)=>c.filter(x=>x.kind===kind).length
const counts=a=>a.skills.length+' навыков · '+count(a.cards,'formula')+' формул · '+count(a.cards,'exercise')+' задач'
function importButtons(){
  return `<div class="actions">${info.bundled?btn('Загрузить матанализ по программе','import','bundled','primary','learn'):''}${btn('Выбрать JSON','import','','','plus')}</div>`
}
const showCount=b=>clocks[b]?.day===day(time)?clocks[b].count:0
const clockLabel=b=>{
  const c=cfg.blocks[b],t=clocks[b]
  if(!c.on)return 'Отключено'
  if(cfg.pause>Date.now())return 'Пауза'
  if(cfg.date&&time>=Date.parse(cfg.date+'T'+(cfg.time||'00:00')))return 'Экзамен'
  if(c.limit&&showCount(b)>=c.limit)return 'Лимит на сегодня'
  if(!inside(cfg,b,time))return 'Вне расписания'
  if(!t?.remaining)return 'В очереди'
  return timer(t.remaining)
}
function welcome(){
  return header('С чего начнём?', 'Подготовка к устному экзамену')+
  `<section class="hero">${art}<div class="kicker">Математический анализ</div><h2>Первый семестр</h2>
  <p>Пределы, производные, исследование функций и интегралы. Подключи учебный пакет, чтобы начать.</p></section>`+
  box(`<h2>Учебные материалы</h2>${importButtons()}<div class="muted">Уроки и история ответов хранятся на этом компьютере. Подключение к интернету не требуется.</div>`)+
  box(`<h2>Когда у тебя экзамен?</h2><div class="two">${field('Дата · можно указать позже','date',cfg.date,'date')}${field('Время · необязательно','time',cfg.time,'time')}${field('Начало занятий','start',cfg.start,'time','required')}${field('Конец занятий','end',cfg.end,'time','required')}</div>`)
}
function today(){
  if(!pack)return welcome()
  const skills=pack.skills.filter(s=>s.importance==='core'),master=skills.filter(s=>E.mastered(s.id)).length
  const repeats=pack.cards.filter(c=>base(c)&&E.eligible(c)).sort(E.compare)
  const n=E.queue('lesson',[],false,showCount('lesson')),s=E.skill(p.saved.lesson?.skill||n?.intro?.id||n?.card?.skillId)
  const msg=p.saved.lesson?'Продолжить урок':n?.intro?'Новый мини-урок':n?.card?'Время повторить':'План выполнен'
  const next=pack.cards.filter(c=>base(c)&&E.started(c.skillId)&&E.due(c)>time).sort((a,b)=>E.due(a)-E.due(b))[0]
  const f=E.forecast(showCount('lesson')),weak=pack.tickets.map(t=>[t,E.status(t)]).sort((a,b)=>(b[1].total-b[1].n)-(a[1].total-a[1].n))[0]
  const due=[...pack.skills,...glossary()].filter(strictDue).length
  return header('Сегодня',new Date().toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'})+' · '+repeats.length+' к повторению',
    btn(cfg.date?(E.left>0?'До экзамена · '+E.left+' дн.':E.left===0?'Экзамен сегодня':'Дата прошла'):'Указать дату экзамена','go','settings','','clock'))+
  `<section class="hero">${art}<div class="kicker">${msg} · ${s?'до 3 минут':'мини-уроки'}</div><h2>${s?md(s.title):'Можно сделать перерыв'}</h2>
  <p>${s?esc(pack.topics.find(t=>t.id===s.topicId).title):next?'Ближайшее повторение · '+date(E.due(next)):'Доступна ручная тренировка по любой теме.'}</p>
  <div class="actions">${s?btn(p.saved.lesson?'Продолжить':'Начать урок','start','lesson','go','play'):btn('Выбрать тему','go','learn','go','learn')}${btn('Учить формулировки'+(due?' · '+due:''),'go','strict','flat')}</div></section>
  ${index?`<div class="between"><h2>По программе экзамена</h2>${btn('Открыть список','go','tickets','compact','arrow')}</div>
    <div class="row">${tag('Теория · '+index.theory.rows.length+'/'+index.theory.total)}${tag('Практика · '+index.practice.rows.length+'/'+index.practice.total)}<small>Материалы в курсе</small></div>`:''}
  <div class="three">${blocks.map(b=>{
    const a=pack.cards.filter(c=>blockOf(c)===b),hits=a.filter(c=>E.confirmed(c)).length
    return box(`<div class="between"><div class="row"><span class="badge ${b}">${icon(b==='lesson'?'learn':b,22)}</span><h3>${names[b]}</h3></div></div>
    <div><div class="num" id="clock-${b}">${clockLabel(b)}</div><small>${cfg.blocks[b].active?'активного времени':'обычного времени'} · ${cfg.blocks[b].minutes} мин</small></div>
    ${meter(hits,a.length)}<div class="between"><small>${hits} из ${a.length}</small>${btn(p.saved[b]?'Продолжить':'Начать','start',b,'compact')}</div>`)
  }).join('')}</div>
  <div class="two">${box(`<div class="between"><h2>Обязательная база</h2>${tag(master+' / '+skills.length)}</div>${meter(master,skills.length)}
  <div>${skills.filter(s=>E.started(s.id)).length} навыков открыто · ${master} подтверждено</div>
  <small>Для подтверждения нужны два самостоятельных ответа в разные дни по каждой базовой карточке.</small>
  <div>${btn(index?'Вопросы программы':'Посмотреть билеты','go','tickets','compact','tickets')}</div>`)}
  ${box(`<h2>${repeats.length?'Повторить сегодня':'Что дальше'}</h2>${repeats.length?repeats.slice(0,3).map(c=>btn(md(E.skill(c.skillId).title),'card',c.id,'compact')).join(''):
  `<div>${next?'Следующий повтор<br><b>'+md(E.skill(next.skillId).title)+'</b><br>'+date(E.due(next)):weak?(index?'Начни с вопроса № '+esc(weak[0].number)+'.':'Больше всего материала для проверки в разделе «'+esc(weak[0].number)+'».'):'Можно потренировать формулировки.'}</div>${btn('Открыть тренажёр','go','strict','compact','strict')}`}`)}</div>
  ${cfg.date?box(`<h2>План до экзамена</h2><div>Осталось минимум <b>${f.work}</b> действий. Примерно <b>${f.possible}</b> доступно по расписанию.</div>
  ${f.short||f.work>f.possible||f.missing>f.lessons?`<div class="warn">При текущем темпе может не хватить времени. Новых тем осталось ${f.missing}, по плану можно открыть до ${f.lessons}. ${f.short?'Для подтверждения нужны разные даты.':''}</div>`:''}
  <small>${E.left<=7?'Сосредоточься на ошибках и устной репетиции.':'Сначала пройди базовые навыки.'} Прогноз ориентировочный, без гарантии оценки.</small>`):''}`
}
const tabs=(options,selected,act='filter')=>`<div class="tabbar">${Object.entries(options).map(([v,n])=>btn(esc(n),act,v,v===selected?'active':'')).join('')}</div>`
const find=()=>`<input id="search" class="grow" placeholder="Поиск по названию или номеру" aria-label="Поиск" value="${esc(search)}">`
const matches=v=>v.toLowerCase().includes(search.trim().toLowerCase())
function glossary(){
  if(!info.terms||!(info.terms.packId===pack.packId||index&&info.terms.packId===legacyId)||!Array.isArray(info.terms.definitions))return []
  return info.terms.definitions.map(x=>({...x,skill:termSkill(x.skill,pack)})).filter(x=>E.skill(x.skill)&&typeof x.examCoreMd==='string'&&typeof x.title==='string'&&/^term-\d+$/.test(x.id)).map(x=>({...x,topicId:E.skill(x.skill).topicId,kind:'definition',term:x.id}))
}
const strictPool=()=>filter==='terms'?glossary():filter==='due'?[...glossary(),...pack.skills].filter(strictDue):pack.skills.filter(s=>!filter||s.kind===filter)
const strictLog=s=>p.log.filter(r=>r.block==='strict'&&r.skill===(s.term?s.skill:s.id)&&(r.term||'')===(s.term||'')&&r.rev===E.core(s.term?s.skill:s.id).find(c=>c.kind==='recall').assessmentRevision&&r.result!=='skip')
function strictState(s){
  const logs=strictLog(s)
  let dates=[],due=0
  for(const r of logs){
    if(r.result!=='ok'){dates=[];due=r.time+20*minute}
    else if(r.time>=due){dates.push(r.day);due=Date.parse(addDay(r.time,[1,3,7,14][Math.min(3,dates.length-1)])+'T00:00')}
  }
  return {dates,due}
}
const strictDue=s=>strictState(s).due>0&&strictState(s).due<=time
const strictLabel=s=>{const x=strictState(s);return !x.due?'Не начато':x.due<=time?'Повторить':(x.dates.length>=2?'Выучено':'В работе')+' · '+date(x.due)}
function library(){
  const strict=page==='strict'
  if(detail)return skillView(E.skill(detail))
  const source=strict?strictPool():pack.skills.filter(s=>!filter||s.kind===filter)
  const list=source.filter(s=>matches(s.title+' '+s.examCoreMd+' '+(s.term?s.term.slice(5):pack.skills.indexOf(s)+1)))
  const due=[...pack.skills,...glossary()].filter(strictDue)
  return header(nav[page],strict?'Строгая запись → пропуски → ответ наизусть':'Выбери тему или пройди следующий мини-урок',strict?btn(p.saved.strict?'Продолжить':'Учить по порядку','start','strict','primary','play'):btn('Начать урок','start','lesson','primary','play'))+
  (strict?`<div class="strip">${source.filter(s=>strictState(s).dates.length>=2).length} из ${source.length} воспроизведено в разные дни · ${due.length} к повторению. Заучивание учитывается отдельно от ответов на вопросы.</div>`:'')+
  `<div class="row">${find()}${tabs({...(strict&&glossary().length?{terms:'Научные определения · '+glossary().length}:{}),'':'Все уроки',definition:'Определения курса',theorem:'Теоремы',method:'Методы',...(strict?{due:'Повторить'}:{})},filter)}</div>`+
  (!list.length?box('По этому фильтру ничего нет.'):pack.topics.map(t=>{
    const skills=list.filter(s=>s.topicId===t.id)
    return !skills.length?'':box(`<div class="between"><h2>${esc(t.title)}</h2>${tag(skills.length)}</div><div class="list">${skills.map(s=>`<div class="item"><span class="number">${String(s.term?+s.term.split('-')[1]:pack.skills.indexOf(s)+1).padStart(2,'0')}</span><div class="grow"><h3>${md(s.title)}</h3><small>${types[s.kind]} · ${strict?strictLabel(s):E.mastered(s.id)?'База подтверждена':E.started(s.id)?'В работе':E.ready(s.id)?'Доступно': 'Сначала нужны другие темы'}</small>
    ${!strict&&s.prerequisiteIds.length?`<div class="small muted">↳ ${s.prerequisiteIds.map(id=>btn(md(E.skill(id).title),'skill',id,'flat compact')).join(' ')}</div>`:''}</div>${strict?btn('Учить','strict',s.id):btn('Открыть','skill',s.id)}</div>`).join('')}</div>`)
  }).join(''))
}
const extra=s=>(s.commonErrorMd?`<div class="strip"><b>Частая ошибка</b>${text(s.commonErrorMd)}</div>`:'')+(s.deepDiveMd?`<details><summary>Подробнее и доказательство</summary>${text(s.deepDiveMd)}</details>`:'')
function skillView(s){
  return btn('Все темы','go','learn','flat','back')+header(md(s.title),types[s.kind])+
  (s.prerequisiteIds.length?box('<h3>Предыдущие темы</h3><div class="row">'+s.prerequisiteIds.map(id=>btn(md(E.skill(id).title),'skill',id,'compact')).join('')+'</div>'):'')+
  box(`<div class="actions">${btn(E.started(s.id)?'Повторить':'Пройти урок','lesson',s.id,'primary','play')}${btn('Выучить наизусть','strict',s.id,'','strict')}</div>${text(s.introMd)}<h3>На экзамене</h3><div class="note">${text(s.examCoreMd)}</div><h3>Пример</h3>${text(s.exampleMd)}${graph(s.id,null,pack)}${extra(s)}`)+
  cardsList(E.all(s.id))
}
function cardsList(list){
  return box(`<h2>Карточки · ${list.length}</h2><div class="list">${list.map(c=>`<div class="item"><div class="grow"><small>${names[blockOf(c)]} · ${c.difficulty==='basic'?'Базовая · ':c.difficulty?'Экзаменационная · ':''}${E.score(c).last?'Ступень '+E.score(c).stage+' · '+date(E.due(c)):E.ready(c.skillId)?'Новая':'Доступна вручную'}</small>${text(c.promptMd)}</div>${btn('Открыть','card',c.id)}</div>`).join('')||empty}</div>`)
}
function solution(c){
  if(!c.formulaLatex)return text(c.answerMd)
  const first='$'+c.formulaLatex+'$'
  const explanation=c.answerMd.startsWith(first)?c.answerMd.slice(first.length).replace(/^\s*\.?\s*/,''):c.answerMd
  return latex(c.formulaLatex,true)+text(explanation)
}
function practice(){
  const number=index&&page==='exercise'&&/^№?\s*\d+$/.test(search.trim())?Number(search.replace('№','').trim()):null
  const list=pack.cards.filter(c=>c.kind===page&&(!filter||c.difficulty===filter)&&(number===null?matches(c.promptMd+' '+E.skill(c.skillId).title):Number(c.id.slice(-2))===number))
  return header(nav[page],page==='exercise'?'Реши на бумаге, затем сверь шаги.':'Вспомни запись и условия применения.',btn(p.saved[page]?'Продолжить':'Начать','start',page,'primary','play'))+
  `<div class="row">${find()}${page==='exercise'?tabs({'':'Все',basic:'Базовые',exam:'Экзаменационные'},filter):btn(panel?'Скрыть записи':'Справочник','panel',panel?'':'ref')}</div>`+
  (panel?list.map(c=>box('<h3>'+md(c.promptMd)+'</h3>'+solution(c))).join(''):cardsList(list))
}

function start(b,choice=null,autoId='',chain=null){
  if(!pack){go('materials');return}
  if(!pack.skills.length){toast('У этого предмета нет доступных тем.');return}
  refresh()
  if(!chain)lastPage={page,detail,filter,panel,search}
  if(b==='lesson'&&!choice&&!p.saved.lesson&&autoId&&!chain&&!p.saved.strict){
    const dueTerm=[...glossary(),...pack.skills].find(strictDue)
    const next=E.queue('lesson',[],false,showCount('lesson'))
    if(dueTerm&&(!next?.card||!E.score(next.card).error)&&!p.log.some(x=>x.block==='strict'&&x.time>time-20*minute)){
      choice={strict:dueTerm}
      b='strict'
    }
  }
  if(!choice&&p.saved[b]){
    current=b;session=p.saved[b];session.since=time;session.showId=autoId||session.showId
    save();render();return
  }
  if(choice&&p.saved[b]&&!chain){
    if(!confirm('Сейчас в этом разделе есть незавершённое занятие. Заменить его новым?'))return
  }
  if(b==='strict'&&!choice){
    const subset=page==='strict'?strictPool():[...glossary(),...pack.skills]
    const s=subset.find(strictDue)||subset.find(s=>!strictState(s).due)||subset[0]
    if(!s){toast('Нет подходящих формулировок');return}
    choice={strict:s}
  }
  choice??=E.queue(b,chain?.seen||[],!autoId,showCount(b))
  if(!choice){
    if(chain){finish();return}
    go(b==='lesson'?'learn':b)
    toast(b==='exercise'?'Пока нет доступных задач по плану. Можно выбрать любую вручную.':'В очереди пока пусто. Выбери материал вручную.');return
  }
  const term=choice.strict?.term?choice.strict:null
  const s=term?E.skill(term.skill):choice.intro||choice.strict||E.skill(choice.card.skillId)
  const c=choice.card||E.core(s.id).find(x=>x.kind==='recall')
  current=b
  session=p.saved[b]={block:b,uid:uid(),term:term?.id,termData:term,skill:s.id,card:c.id,mode:choice.intro?'intro':choice.strict?'strict':'test',
    credit:b!=='strict'&&!choice.intro&&E.eligible(c),phase:choice.intro?'read':choice.strict&&!strictDue(choice.strict)?'parts':'ask',
    since:time,elapsed:0,showId:autoId,hints:0,ticks:[],shown:[],draft:'',seen:chain?.seen||[],previous:chain?.previous||0}
  save();render()
}
function finish(){
  const view=lastPage
  leave()
  if(view)({page,detail,filter,panel,search}=view)
  else page='home'
  lastPage=null;render()
}
function nextChoice(){
  if(!blocks.includes(current)||current==='exercise'||session.mode==='intro'||session.seen.length>=(current==='lesson'?3:2))return null
  const n=E.queue(current,session.seen,!session.showId,showCount(current))
  if(!n)return null
  const cost=n.card?.targetSeconds||90
  if(current==='lesson'&&session.previous+cost>150)return null
  return n
}
function result(r){
  if(session.phase==='done')return
  refresh()
  const s=session
  stopWatch()
  s.previous+=s.elapsed/1000;s.seen.push(s.card)
  const entry=E.record(s,r)
  s.result=r;s.credited=entry.credit;s.phase='done'
  delete p.saved[current]
  save();render()
}
function rubric(c,selected,exam=false){
  return `<div class="stack">${c.rubric.map(r=>`<label class="check"><input type="checkbox" data-mark="${c.id}" value="${r.id}" ${selected.includes(r.id)?'checked':''}><span>${md(r.text)}${r.essential?'':' <small> · дополнительно</small>'}</span></label>`).join('')}</div>`
}
const phase=(name,to,cls='primary')=>btn(name,'phase',to,cls)
function strictBody(s,c){
  const a=session,parts=chunks(s.examCoreMd)
  if(a.phase==='parts')return `<h2>Запомни точную формулировку</h2>
  <div class="text">${parts.map(x=>`<span class="fragment">${md(x)}</span>`).join(' ')}</div>
  <p class="muted">Прочитай каждый фрагмент вслух. Соедини их в один ответ, сохрани порядок условий и обозначения.</p>
  ${phase('Восстановить пропуски','cloze')}`
  if(a.phase==='cloze')return `<h2>Что пропущено?</h2><p>Назови скрытую часть, затем нажми на пропуск для сверки.</p><div class="text">${parts.map((x,i)=>i%2===0&&!a.shown.includes(i)?btn('… '+(i/2+1),'hole',i,'hole'):md(x)).join(' ')}</div>
  <div class="row">${phase('Ещё раз прочитать','parts','')}${phase('Ответить без опоры','ask')}</div>`
  if(a.phase==='ask')return `<h2>Воспроизведи формулировку целиком</h2>
  <p>Произнеси её вслух или запиши на бумаге. Начни с предпосылок, точно назови все ограничения и запиши формулы.</p>
  <textarea id="draft" placeholder="Ответ по памяти · по желанию">${esc(a.draft)}</textarea>
  <div class="row">${phase('Сверить дословно','answer')}${btn('Не вспомнил','miss')}</div>`
  return `<h3>${s.term?'Научная формулировка':'Эталон из курса'}</h3><div class="note">${text(s.examCoreMd)}</div>
  ${a.draft?'<div class="strip"><b>Твой ответ</b>'+text(a.draft)+'</div>':''}
  <p>Сверь каждый фрагмент. Если потерял условие, поменял кванторы или знак, отметь неточность.</p>
  ${s.commonErrorMd?text(s.commonErrorMd):''}
  <div class="row">${a.gaveUp?'':btn('Воспроизвёл точно','rate','ok','primary','done')+btn('Были неточности','rate','some')}${btn('Не вспомнил','rate','miss')}</div>`
}
function study(){
  if(current==='exam')return rehearsal()
  const a=session,c=E.card(a.card),s=E.skill(a.skill),intro=a.mode==='intro',strict=a.mode==='strict'
  const exact=glossary().filter(x=>x.skill===s.id)
  const head=`<div class="between">${btn(a.phase==='done'?'Завершить':'Продолжить позже','finish','','flat','back')}<div class="row">${tag(intro?'Знакомство':strict?'Наизусть':a.credit?'Зачёт':'Тренировка')}
  ${current==='exercise'?btn(a.hideTime?'Показать время':'<span id="watch">'+timer(elapsed(a))+'</span>','hideTime','','compact','clock'):''}</div></div>`
  const hints=c.hintStepsMd||[c.hintMd].filter(Boolean)
  const graphHtml=graph(s.id,c.id,pack)
  let content=''
  if(a.phase==='done'){
    const next=nextChoice()
    const due=strict?strictState(a.termData||s).due:E.due(c)
    content=`<div class="kicker">${names[current]}</div><h1>${a.result==='intro'?'Первый шаг сделан':results[a.result]}</h1>
    <h3>${md((a.termData||s).title)}</h3>
    ${a.result==='skip'?'<p>Срок и ступень сохранены.</p>':strict?'<div class="note">'+text((a.termData||s).examCoreMd)+'</div>':a.result==='intro'?'<p>Первый зачётный повтор будет доступен через 20 минут.</p>':!a.credited?'<p>Это была тренировка. Зачётная ступень сохранилась.</p>':'<p>Ступень '+E.score(c).stage+' из 4</p>'}
    ${due&&a.result!=='skip'?'<div class="strip">Следующее повторение · <b>'+date(due)+'</b></div>':''}
    ${a.credited&&['some','miss'].includes(a.result)&&s.commonErrorMd?text(s.commonErrorMd):''}
    <div class="actions">${next?btn(current==='formula'?'Ещё формула':'Дальше','next','','primary','arrow'):''}${strict?btn('Следующая формулировка','moreStrict','','primary','arrow'):''}${btn('Завершить','finish','','','done')}</div>`
  }else if(strict)content=`<div class="kicker">${a.term?'Научное определение':types[s.kind]} · ${md((a.termData||s).title)}</div>${strictBody(a.termData||s,c)}`
  else if(a.phase==='read')content=`<div class="kicker">Первое знакомство</div><h1>${md(s.title)}</h1>${text(s.introMd)}<h3>Формулировка для экзамена</h3>
  <div class="note">${text(s.examCoreMd)}</div>${exact.length?'<details><summary>Научные определения · '+exact.length+'</summary>'+exact.map(x=>'<h3>'+esc(x.title)+'</h3>'+text(x.examCoreMd)).join('<hr>')+'</details>':''}${graphHtml}<h3>Пример</h3>${text(s.exampleMd)}${extra(s)}${phase('Проверить себя','ask')}`
  else{
    const prompt=E.score(c).error&&c.alternativePromptMd||c.promptMd
    content=`<div class="kicker">${names[current]} · ${intro?'Пробный ответ':c.kind==='application'?'Применение':types[s.kind]}</div>
    <h2>${md(prompt)}</h2>${c.kind==='recall'?'<p class="muted">Дай научную формулировку со всеми условиями и обозначениями.</p>':''}
    ${current==='exercise'?`<textarea id="draft" placeholder="Черновик решения · сохраняется автоматически">${esc(a.draft)}</textarea>`:''}
    ${hints.slice(0,a.hints).map((h,i)=>'<div class="strip">Подсказка '+(i+1)+text(h)+'</div>').join('')}`
    if(a.phase==='ask')content+=`<div class="actions">${phase(current==='formula'?'Показать формулу':current==='exercise'?'Сверить решение':'Сверить ответ','answer')}
    ${a.hints<hints.length?btn('Подсказка '+(a.hints+1)+' / '+hints.length,'hint'):''}${btn('Не вспомнил','miss')}</div>`
    else content+=`<div class="note">${solution(c)}</div>
    ${c.kind==='recall'&&s.examCoreMd!==c.answerMd?'<details><summary>Точная формулировка</summary>'+text(s.examCoreMd)+'</details>':''}${graphHtml}
    ${exact.length&&c.kind==='recall'?'<details><summary>Проверить строгие определения</summary>'+exact.map(x=>text(x.examCoreMd)).join('<hr>')+'</details>':''}<h3>Что удалось назвать до сверки?</h3>${rubric(c,a.ticks)}
    ${a.gaveUp?'<small>Ответ отмечен как забытый. Подтверди результат после разбора.</small>':a.hints?'<small>Подсказка открыта. Ответ будет засчитан максимум как частичный.</small>':''}
    <div class="row">${btn(intro?'Завершить знакомство':'Оценить по критериям','grade','','primary','done')}${btn('Не вспомнил','rate','miss')}</div>`
  }
  return `<div class="stack study">${head}${box(content)}${a.phase!=='done'?'<div class="between"><small>Прогресс сохраняется автоматически</small>'+btn(current==='exercise'?'Пропустить задачу':'Пропустить','rate','skip','flat')+'</div>':''}</div>`
}
const practiceTicket=t=>pack.packId===legacyId&&t.id.startsWith('practice-')
const grouped=()=>pack.packId===legacyId
const listed=()=>pack.tickets.filter(t=>(!grouped()||practiceTicket(t)===(filter==='practice'))&&matches(t.number+' '+t.parts.map(a=>a.promptMd).join(' ')))
const ticket=id=>pack.tickets.find(t=>t.id===id)
function coverage(){
  const show=(label,group,progress)=>{
    const {rows,total,missing,unmarked}=group
    const holes=missing.length?'Нет материала по номерам '+missing.join(', '):'Пропущенных номеров нет'
    return box(`<div class="between"><h2>${label}</h2>${tag('Подготовлено '+rows.length+'/'+total)}</div>
      ${meter(rows.length,total)}
      <div class="${missing.length?'warn':'muted'} small">${holes}</div>
      ${unmarked.length?'<div class="small warn">Не учтены · '+unmarked.map(esc).join(', ')+'</div>':''}
      <div class="rule">${progress}</div>`)
  }
  return `<div class="coverage">${show('Теория',index.theory,'Отвечено на репетиции · '+pack.tickets.filter(t=>E.status(t).label==='Отвечен целиком').length+' из '+pack.tickets.length)}
  ${show('Практика',index.practice,'Решено самостоятельно · '+index.practice.rows.filter(c=>E.score(c).dates.length).length+' из '+index.practice.rows.length)}</div>`
}
function programView(){
  const practice=filter==='practice'
  const q=search.trim().replace(/^№\s*/,'')
  const rows=practice?index.practice.rows:pack.tickets
  const list=rows.filter(x=>/^\d+$/.test(q)?Number(q)===Number(x.id.slice(-2)):matches(practice?x.promptMd:x.parts.map(a=>a.promptMd).join(' ')))
  return header('Вопросы программы','Рязанов · 1 семестр. «Подготовлено» показывает наличие материала в курсе.')+
    coverage()+`<div class="row">${tabs({'':'Теория',practice:'Практика'},filter)}${find()}</div>`+
    box('<div class="list">'+(list.map(x=>{
      if(practice){
        const score=E.score(x)
        return `<div class="item"><div class="grow">${text(x.promptMd)}
        <small>${score.error?'Повторить после ошибки':score.dates.length?'Решено самостоятельно':'Пока не решено'}</small></div>
        ${btn('Решить','card',x.id)}</div>`
      }
      const a=E.status(x)
      return `<div class="item"><div class="grow"><h3>Вопрос № ${esc(x.number)}</h3>
      <p class="questionTitle">${x.parts.map(v=>md(v.promptMd)).join('<br>')}</p>
      <small>Подтверждено навыков · ${a.n} из ${a.total} · ${a.label}</small></div>${btn('Открыть','ticket',x.id)}</div>`
    }).join('')||'Подходящих номеров нет.')+'</div>')
}
function tickets(){
  if(index&&!detail)return programView()
  const owned=pack.tickets
  const needed=pack.expectedTicketNumbers?.filter(n=>!owned.some(t=>t.number===n))||[]
  if(detail){
    const t=ticket(detail),a=E.status(t),ids=E.ids(t)
    return btn('Все вопросы','backTickets','','flat','back')+header((index?'Вопрос № ':'')+esc(t.number),a.label+' · '+a.n+' / '+a.total,btn('Репетиция','rehearse',t.id,'primary','play'))+
      box(t.parts.map(x=>`<div>${text(x.promptMd)}<div class="row">${[...x.coreSkillIds,...x.extraSkillIds].map(id=>btn(md(E.skill(id).title)+(E.mastered(id)?' ✓':''),'skill',id,'compact')).join('')}</div></div>`).join(''))+
      tabs({'':'База',formula:'Формулы',exercise:'Задачи'},panel,'panel')+
      cardsList(pack.cards.filter(c=>ids.includes(c.skillId)&&blockOf(c)===(panel||'lesson')))
  }
  const ready=owned.filter(t=>E.status(t).label==='Отвечен целиком').length
  return header('Билеты',(grouped()?'Разделы учебной программы · ':'')+'Отвечено целиком '+ready+' из '+owned.length+(pack.expectedTicketNumbers?' · загружено '+owned.length+' из '+pack.expectedTicketNumbers.length:' · по загруженным материалам'))+
    (grouped()?'<div class="strip">В пакете указаны вопросы и практические разделы. Комбинации экзаменационных билетов можно собрать в «Репетиции».</div>':'')+
    `<div class="row">${grouped()?tabs({'':'Теория · 28',practice:'Практика · 14'},filter):''}${find()}</div>`+
    box('<div class="list">'+listed().map(t=>{
      const a=E.status(t)
      return `<div class="item"><div class="grow"><h3>${esc(t.number)} · ${a.n}/${a.total}</h3>
      <p>${a.weak?md(E.skill(a.weak.skillId).title):'Повтор · '+date(a.next)}</p>
      <small>Репетиция · ${date(a.exam?.time)}${a.weak&&E.score(a.weak).error?' · Исправить ошибку':''}</small></div>
      ${tag(a.label)}${btn('Открыть','ticket',t.id)}</div>`
    }).join('')+needed.map(n=>'<div class="item">'+esc(n)+' · Нет материала</div>').join('')+'</div>')
}
function exams(){
  if(index)return header('Репетиция по программе','Один вопрос из загруженного списка. Подготовка 2 минуты, устный ответ до 5 минут.')+
    (p.saved.exam?box(btn('Продолжить репетицию','resumeExam','','primary')):'')+
    (pack.tickets.length?box(`<h2>Выбрать вопрос</h2><div class="actions">${btn('Случайный вопрос','random','','primary','play')}${btn('Слабые места','weak')}${btn('Весь список','go','tickets')}</div>
    <small>Сначала ответь вслух. После ответа открой формулировку и проверь обязательные пункты.</small>`):box('В этом пакете пока нет вопросов программы.'))
  return header('Устная репетиция','2 минуты на подготовку, до 5 минут на ответ')+
  (p.saved.exam?box(btn('Продолжить репетицию','resumeExam','','primary')):'')+
  box(`<h2>Вытянуть билет</h2><div class="row">${btn('Случайный','random','','primary','play')}${btn('Слабые места','weak')}</div>
  <small>Ответь на все вопросы по памяти и только потом открой критерии.</small>`)+
  box(`<div class="between"><h2>Собрать тренировочный билет</h2>${btn('Начать · '+customIds.length,'custom','','primary')}</div>
  <small>Можно объединить вопросы и отдельные задачи. Результат комбинации хранится отдельно.</small>
  <div class="list">${pack.tickets.map(t=>`<details><summary>${esc(t.number)}</summary><div class="stack">${t.parts.map((a,i)=>check(md(a.promptMd),'pick.'+t.id+'.'+i,customIds.includes(t.id+'.'+i))).join('')}</div></details>`).join('')}</div>`)
}
function runExam(t){
  if(!t){toast('Выбери хотя бы один вопрос');return}
  if(p.saved.exam&&!confirm('Заменить незавершённую репетицию?'))return
  lastPage={page,detail,filter,panel,search};current='exam'
  session=p.saved.exam={block:'exam',ticket:t,uid:uid(),elapsed:0,since:Date.now(),phase:'prepare',marks:{}}
  save();render()
}
function rehearsal(){
  const a=session,t=a.ticket,answer=a.phase==='check'
  const ids=E.ids(t),baseItems=ids.flatMap(E.core),items=[...E.exercises(t),...baseItems]
  return `<div class="study stack"><div class="between">${btn('Продолжить позже','finish','','flat','back')}
  ${answer?'':`<div class="row"><b id="watch">${watchText()}</b>${btn(a.since?'Пауза':'Продолжить','stopwatch')}</div>`}</div>
  ${box(`<div class="kicker">${a.phase==='prepare'?'Подготовка':answer?'Самопроверка':'Устный ответ'}</div><h1>${index?'Вопрос № ':''}${esc(t.number)}</h1>
  ${t.parts.map(part=>text(part.promptMd)).join('<hr>')}
  ${!answer?'<div class="strip stack"><b>Также назови и обоснуй</b>'+baseItems.map(c=>text(c.promptMd)).join('')+'</div>':''}
  ${!answer?phase(a.phase==='prepare'?'Перейти к ответу':'Сверить все пункты',a.phase==='prepare'?'speak':'check'):''}`)}
  ${answer?items.map(c=>box(`<h3>${md(c.promptMd)}</h3>${text(c.answerMd)}${rubric(c,a.marks[c.id]||[],true)}`)).join('')+btn('Завершить проверку','examDone','','primary'):''}
  ${btn('Пропустить без оценки','skipExam','','flat')}</div>`
}
function watchText(){
  if(current!=='exam')return timer(elapsed(session))
  const d=(session.phase==='prepare'?2:5)*minute-elapsed(session)
  return (d<0?'+ ':'')+timer(Math.abs(d))
}

function stats(){
  const answered=p.log.filter(r=>r.credit),perfect=answered.filter(r=>r.result==='ok').length
  const days=Array.from({length:7},(_,i)=>addDay(time,i-6))
  const scores=days.map(d=>answered.filter(r=>r.day===d).length)
  return header('Статистика','По текущему курсу')+
    '<div class="three">'+[['Зачётные ответы',answered.length],['Самостоятельно',answered.length?Math.round(100*perfect/answered.length)+'%':'—'],['Репетиции',p.exams.length]].map(([k,v])=>box('<small>'+k+'</small><div class="num">'+v+'</div>')).join('')+'</div>'+
    box(`<h2>Зачётные ответы за неделю</h2><div class="daybar">${scores.map((v,i)=>`<div>${v}<i style="height:${Math.max(2,v*64/Math.max(1,...scores))}px"></i><small>${days[i].slice(5).split('-').reverse().join('.')}</small></div>`).join('')}</div>`)+
    box('<h2>Исправить ошибки</h2>'+ (pack.cards.filter(c=>E.score(c).error).map(c=>btn(md(c.promptMd),'card',c.id)).join('')||'Незакрытых ошибок нет.'))+
    box('<h2>Журнал занятий</h2><div class="list">'+([...p.log,...p.exams].sort((a,b)=>b.time-a.time).slice(0,100).map(l=>`<div class="item"><small>${date(l.time)}</small><div class="grow">${l.missed?esc(ticket(l.id)?.number||'Тренировочный билет'):md(E.skill(l.skill)?.title||'Материал обновлён')}<br><small>${names[l.block]||'Репетиция'}${l.credit?' · зачёт':''}</small></div>${tag(l.missed?'Пропущено · '+(l.missed.length+(l.practiceMissed?.length||0)):results[l.result])}</div>`).join('')||empty)+'</div>')
}
function materials(){
  return header('Материалы','Курсы хранятся отдельно. Обновление сохраняет историю ответов.')+
    box('<h2>Импорт учебного пакета</h2>'+importButtons()+'<small>Поддерживаются версии схемы 1 и 2. Сначала проверяются карточки, ссылки и зависимости.</small>')+
    Object.keys(data).filter(k=>k.startsWith('pack.')).map(k=>{
      const a=data[k]
      return box('<div class="between"><h3 class="grow">'+esc(a.title)+'</h3>'+(a.packId===active?tag('Активен'):btn('Выбрать','active',a.packId))+'</div><small>Версия '+a.packVersion+' · '+counts(scope(a).pack)+'</small>')
    }).join('')+box('<h2>Резервная копия</h2><p>Все курсы, прогресс, черновики, настройки, изображения и звуки в одном файле.</p><div class="row">'+btn('Сохранить копию','backup')+btn('Восстановить','restore')+'</div>')
}
const blockTabs={'':'Общие',...Object.fromEntries(blocks.map(b=>[b,names[b]]))}
function settings(){
  const tab=panel||'general',b=styleBlock,c=cfg.blocks[b],prefix='blocks.'+b+'.'
  let html=header('Настройки','Изменения сохраняются автоматически')+tabs({general:'Подготовка',schedule:'Расписание',style:'Оформление'},tab,'panel')
  if(tab==='general')return html+box(`<h2>Экзамен</h2><div class="two">${field('Дата экзамена','date',cfg.date,'date')}${field('Время · необязательно','time',cfg.time,'time')}</div>
  ${select('Интенсивность','intensity',cfg.intensity,{calm:'Спокойная · 1 новая тема',standard:'Стандартная · 2 темы',intense:'Интенсивная · 5 тем',custom:'Своя нагрузка'})}
  <div class="two">${field('Новых навыков в день','limit',cfg.limit,'number','min="1" max="70"')}${field('Доп. ручных действий в день для прогноза','manual',cfg.manual,'number','min="0" max="100"')}</div>
  <small>За неделю до экзамена автоматическая очередь ограничивает новые темы до одной в день. Ручная тренировка остаётся доступной.</small>`)+
  box(`<h2>Приложение</h2>${check('Запускать в трее вместе с Windows','auto',info.auto)}
  <div class="row">${btn(cfg.pause>time?'Снять паузу':'Пауза на час','pause','60')}${btn('Пауза до завтра','pause','tomorrow')}${btn('Свернуть в трей','tray')}${btn('Выйти из приложения','exit')}</div>
  <small>При закрытии окна приложение продолжает работать в трее.</small>`)
  html+=tabs(blockTabs,b,'styleBlock')
  if(tab==='style')return html+stylePanel(cfg,b,info,data)
  if(!b)return html+box(`<h2>Общие учебные часы</h2><div class="two">${field('Начало','start',cfg.start,'time','required')}${field('Окончание','end',cfg.end,'time','required')}</div>
  ${field('Пауза между приглашениями, мин','gap',cfg.gap,'number','min="0" max="180"')}<small>Одинаковые начало и конец означают круглые сутки. После разблокировки — минимум 5 минут тишины. В каждом разделе можно задать свой график по дням.</small>`)+blocks.map(k=>box(`<div class="between"><h3>${names[k]}</h3><span>${cfg.blocks[k].on?cfg.blocks[k].minutes+' мин':'Отключено'}</span>${btn('Настроить','styleBlock',k)}</div>`)).join('')
  return html+box(`<h2>${names[b]}</h2>${check('Показывать приглашения',prefix+'on',c.on)}${check('Считать только активное время за компьютером',prefix+'active',c.active)}
  <div class="two">${[['minutes','Интервал, мин',1,1440],['limit','Показов в день · 0 без лимита',0,200],['later','Отложить на минут',1,240],['seconds','Показывать секунд',3,180]].map(([k,n,min,max])=>field(n,prefix+k,c[k],'number',`min="${min}" max="${max}"`)).join('')}</div>
  ${b!=='lesson'?check('Предлагать досрочную тренировку',prefix+'early',c.early):''}
  ${check('Отдельное расписание на неделю',prefix+'custom',c.custom)}
  ${c.custom?c.hours.map(([x,y,on],i)=>`<div class="row">${check(weekdays[i],prefix+'hours.'+i+'.2',on)}${field('С',prefix+'hours.'+i+'.0',x,'time','required')}${field('До',prefix+'hours.'+i+'.1',y,'time','required')}</div>`).join(''):''}`)
}
function render(keep=false){
  const scroll=$('#main').scrollTop
  refresh()
  applyStyle(cfg.style)
  if(!pack&&!['settings','materials'].includes(page))page='home'
  const pages={home:today,learn:library,strict:library,formula:practice,exercise:practice,tickets,exam:exams,stats,settings,materials}
  nav.tickets=index?'Вопросы программы':'Билеты'
  $('#rail').innerHTML=`<div class="brand"><span class="logo">∫</span><div>Шпаргальник</div></div>`+(pack?subjectPicker():'')+
    Object.entries(nav).filter(([k])=>pack||['home','materials','settings'].includes(k)).map(([k,v])=>btn(v,'go',k,page===k?'active':'',k)).join('')+
    '<div class="bottom"></div>'+btn(cfg.pause>time?'Продолжить':'Пауза на час','pause','60','',cfg.pause>time?'play':'pause')+btn('Свернуть в трей','tray','','','tray')
  $('#main').innerHTML=`<div class="wrap">${current?study():pages[page]()}</div>`
  $('#main').scrollTop=keep?scroll:0
  bindGraphs()
}
function pause(arg){
  cfg.pause=arg==='tomorrow'?Date.parse(addDay(Date.now(),1)+'T00:00'):cfg.pause>Date.now()?0:Date.now()+60*minute
  if(showing)cancelOld()
  save(false);render(true);toast(cfg.pause?'Пауза до '+date(cfg.pause):'Приглашения включены')
}
function settingsChange(el){
  const key=el.dataset.setting
  if(!el.checkValidity()){el.reportValidity();return}
  const value=el.type==='checkbox'?el.checked:el.type==='number'||el.type==='range'?+el.value:el.value
  if(key.startsWith('pick.')){
    if(value)customIds.push(key.slice(5));else customIds=customIds.filter(x=>x!==key.slice(5))
    $('[data-act=custom]').textContent='Начать · '+customIds.length;return
  }
  if(key==='auto'){send('auto',{on:value});return}
  const keys=key.split('.'),target=keys.slice(0,-1).reduce((a,k)=>a[k],cfg)
  target[keys.at(-1)]=value
  if(key==='intensity')cfg.limit=({calm:1,standard:2,intense:5})[value]||cfg.limit
  if(key==='limit')cfg.intensity='custom'
  if(keys[0]==='blocks'&&['minutes','active','on'].includes(keys[2]))reset(clocks,cfg,keys[1],Date.now())
  save(false);render(true)
}
document.addEventListener('change',async e=>{
  const el=e.target
  if(el.id==='subject'){
    if(el.value)setActive(el.value)
    else go('materials')
    return
  }
  if(el.dataset.setting)settingsChange(el)
  if(el.dataset.mark){
    const id=el.dataset.mark
    const a=current==='exam'?(session.marks[id]??=[]):session.ticks
    if(el.checked)a.push(el.value);else a.splice(a.indexOf(el.value),1)
    save()
  }
  if(el.dataset.media&&el.files[0]){
    const b=styleBlock,k=el.dataset.media,style=b?cfg.blocks[b].style:cfg.style
    try{
      const dataUrl=await mediaFile(el.files[0],k)
      const id='media.'+uid()
      const dlg=$('#modal')
      dlg.innerHTML=`<div class="stack"><h3>${esc(el.files[0].name)}</h3>${k==='avatar'?`<img src="${dataUrl}" alt="Предпросмотр" style="max-height:230px;max-width:100%">`:`<audio controls src="${dataUrl}"></audio>`}<div class="row"><button id="acceptMedia" class="primary">Использовать</button>${btn('Отмена','dismiss')}</div></div>`
      $('#acceptMedia').onclick=()=>{style[k]=id;data[id]=dataUrl;save(false,{[id]:dataUrl});dlg.close();render(true)}
      dlg.showModal()
    }catch(err){error(err.message)}
    el.value=''
  }
})
document.addEventListener('input',e=>{
  if(e.target.id==='draft'){session.draft=e.target.value;save()}
  if(e.target.id==='search'){search=e.target.value;render(true);$('#search').focus();$('#search').setSelectionRange(search.length,search.length)}
})
document.addEventListener('click',e=>{
  const button=e.target.closest('button[data-act]')
  if(!button)return
  const {act,arg}=button.dataset
  const s=session
  switch(act){
    case 'go':go(arg);break
    case 'dismiss':$('#modal').close();break
    case 'active':customIds=[];setActive(arg);break
    case 'pause':pause(arg);break
    case 'import':send('import',{bundled:arg==='bundled'});break
    case 'backup':save();send(act);break
    case 'restore':case 'tray':case 'exit':send(act);break
    case 'start':start(arg);break
    case 'filter':filter=arg;render();break
    case 'panel':panel=arg;render();break
    case 'skill':go('learn',arg);break
    case 'ticket':detail=arg;panel='';render();break
    case 'backTickets':detail='';panel='';render();break
    case 'card':start(blockOf(E.card(arg)),{card:E.card(arg)});break
    case 'lesson':start('lesson',E.started(arg)?{card:E.core(arg).sort(E.compare)[0]}:{intro:E.skill(arg)});break
    case 'strict':start('strict',{strict:glossary().find(s=>s.id===arg)||E.skill(arg)});break
    case 'moreStrict':{
      const pool=page==='strict'?strictPool():s.term?glossary():pack.skills
      const i=pool.findIndex(x=>x.id===(s.term||s.skill))
      const next=pool[(i+1)%pool.length]
      finish();if(next)start('strict',{strict:next});break
    }
    case 'phase':
      if(current==='exam'){s.elapsed=0;s.since=arg==='check'?0:Date.now()}
      s.phase=arg;if(arg==='parts')s.shown=[];save();render();break
    case 'hole':s.shown.push(+arg);save();render(true);break
    case 'hint':s.hints++;save();render(true);break
    case 'hideTime':s.hideTime=!s.hideTime;save();render(true);break
    case 'miss':s.phase='answer';s.gaveUp=true;save();render();break
    case 'grade':result(s.mode==='intro'?'intro':s.gaveUp?'miss':grade(E.card(s.card),s.ticks,s.hints));break
    case 'rate':result(arg==='skip'?'skip':s.mode==='intro'?'intro':s.gaveUp?'miss':arg);break
    case 'finish':finish();break
    case 'next':{
      const n=nextChoice()
      if(!n){finish();break}
      start(current,n,s.showId,s);break
    }
    case 'rehearse':runExam(ticket(arg));break
    case 'random':runExam(pack.tickets[Math.floor(Math.random()*pack.tickets.length)]);break
    case 'weak':{
      const tickets=pack.tickets.map(t=>[t,E.status(t)]).sort(([,a],[,b])=>b.total-b.n-a.total+a.n||(a.exam?.time||0)-(b.exam?.time||0))
      runExam(tickets[0]?.[0]);break
    }
    case 'custom':if(customIds.length)runExam({id:'combo.'+uid(),number:'Тренировочный билет',parts:customIds.map(k=>{const [id,i]=k.split('.');return ticket(id).parts[i]})});else toast('Отметь вопросы в списке');break
    case 'resumeExam':start('exam');break
    case 'stopwatch':if(s.since)stopWatch();else s.since=Date.now();save();render(true);break
    case 'examDone':refresh();E.examResult(s.ticket,s);delete p.saved.exam;finish();toast('Пропущено карточек · '+(p.exams.at(-1).missed.length+p.exams.at(-1).practiceMissed.length));break
    case 'skipExam':delete p.saved.exam;finish();break
    case 'styleBlock':styleBlock=arg;render();break
    case 'inherit':delete cfg.blocks[styleBlock].style[arg];save(false);render(true);break
    case 'resetStyle':if(styleBlock)cfg.blocks[styleBlock].style={};else cfg.style=defaults().style;save(false);render(true);break
    case 'preview':case 'sound':showNotice(arg,true,act==='sound');break
  }
})

function showNotice(b,preview=false,sound=false){
  if(showing||previewing)return
  if(!preview)showing=b
  const msg=notice(cfg,data,b,preview,!!p?.saved[b],sound)
  send('notice',{...msg,epoch,subject:subject(pack)})
}
function onTick(m){
  desktop=m
  if(!pack||!pack.skills.length||pending)return
  const now=Date.now()
  if(cfg.pause&&cfg.pause<=now){cfg.pause=0;render(true)}
  if(day(now)!==day(time)){refresh();if(!current)render(true)}
  const b=tick(clocks,cfg,now,m,current||showing||($('#modal').open?'modal':''),b=>{
    refresh();return p.saved[b]||E.queue(b,[],false,showCount(b))||b==='lesson'&&!p.saved.strict&&[...glossary(),...pack.skills].some(strictDue)
  })
  if(b)showNotice(b)
  if(now-lastWrite>10000)save(false)
  for(const k of blocks){
    const el=$('#clock-'+k)
    if(el)el.textContent=clockLabel(k)
  }
  if($('#watch'))$('#watch').textContent=watchText()
}
bridge.addEventListener('message',({data:m})=>{
  try{
    switch(m.type){
      case 'init':
        info=m;data=m.data;schema=m.schema;cfg=data.settings||defaults()
        cancelOld();useSubject(data.active||'');render()
        if(info.loadCourse||info.bundled&&(!active||active===legacyId)&&!data['pack.'+examId])
          send('import',{bundled:true,initial:!info.loadCourse})
        else if(info.test)verify()
        break
      case 'pack':
        if(m.initial){
          const incoming=JSON.parse(m.text)
          if(!isProgram(incoming))break
          install(incoming)
          if(info.test)commitDone=()=>{commitDone=null;verify()}
        }else importText(m.text)
        break
      case 'committed':committed();commitDone?.(m);break
      case 'commitFailed':
        pending=null;document.body.inert=false;go('home');error(m.text);break
      case 'restore':
        for(const [k,v] of Object.entries(m.data)){
          if(k.startsWith('pack.')){const errors=validate(v,schema);if(errors.length||!m.data['progress.'+v.packId])throw Error('Повреждён учебный пакет в копии.')}
        }
        if(!m.data.settings?.blocks||!m.data.settings?.style||m.data.active&&!m.data['pack.'+m.data.active])throw Error('Повреждены настройки копии.')
        cancelOld();send('replace',{data:m.data});break
      case 'auto':info.auto=m.on;break
      case 'pause':pause('60');break
      case 'start':leave();start(m.block);break
      case 'hide':leave();render();break
      case 'flush':stopWatch();save();send('quit');break
      case 'tick':if(!info.loadCourse)onTick(m);break
      case 'shown':
        if(m.epoch!==epoch||pending)break
        clocks[m.block].count++;clocks.gap=cfg.gap*minute
        if(m.block==='lesson')p.shows.push({day:day(Date.now()),id:uid(),done:0})
        save();break
      case 'noticeClosed':{
        if(m.epoch!==epoch||pending)break
        showing=''
        if(m.action!=='cancel')reset(clocks,cfg,m.block,Date.now(),m.action==='later')
        if(m.action==='start'){leave();start(m.block,null,m.block==='lesson'?p.shows.at(-1)?.id:'auto')}
        save(false);break
      }
      case 'captured':captureDone?.();break
      case 'previewReady':previewDone?.();break
      case 'info':toast(m.text);break
      case 'error':showing='';error(m.text);break
    }
  }catch(err){error(info?.test?err.stack:err.message)}
})
window.addEventListener('resize',()=>document.querySelectorAll('details.demo[open]').forEach(x=>x.ontoggle?.()))
let captureDone,previewDone,commitDone
async function verify(){
  const {run}=await import('./verify.mjs')
  await run({
    state:()=>({pack,p,cfg,index,showing,current,active,clocks,session,raw:data[idPack()]}),
    go,send,importText,showNotice,
    commit:action=>new Promise((resolve,reject)=>{
      commitDone=m=>{commitDone=null;resolve(m)}
      try{action()}catch(e){commitDone=null;reject(e)}
    }),
    notice:action=>new Promise(resolve=>{previewDone=resolve;action()}),
    snap:name=>new Promise(resolve=>{captureDone=resolve;send('capture',{name})})
  })
}
send('ready')

