import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {validate,updatePack} from '../src/ui/import.mjs'
import {minute,dayMs,defaults,engine,advance,day,grade,tick,reset,blocks,inside,chunks,key} from '../src/ui/core.mjs'
const require=createRequire(import.meta.url)
const pack=require('./fixtures/legacy-course.json'),schema=require('../matanalysis-lessons.schema.json'),terms=require('../definitions.json')
const katex=require('../src/ui/katex/katex.min.js')
const t=Date.parse('2026-12-13T10:00:00'),cfg=defaults()
const init=()=>updatePack(pack,null,schema)
test('Комплект, словарь и синтаксис математической записи',()=>{
  assert.deepEqual(validate(pack,schema),[])
  assert.equal(pack.cards.length,211)
  assert.equal(terms.definitions.length,42)
  for(const s of terms.definitions)assert.ok(pack.skills.find(x=>x.id===s.skill))
  for(const s of [...pack.skills,...terms.definitions]){
    const a=chunks(s.examCoreMd)
    assert.ok(a.every(x=>x.split('$').length%2===1),s.id)
    assert.equal(a.join('').replace(/\s/g,''),s.examCoreMd.replace(/\s/g,''))
  }
  let n=0
  function walk(o){
    for(const [k,v] of Object.entries(o)){
      if(typeof v==='object')walk(v)
      else if(typeof v==='string'){
        const expr=k==='formulaLatex'?[v]:[...v.matchAll(/\$([^$]+)\$/g)].map(m=>m[1])
        for(const x of expr){katex.renderToString(x,{strict:'ignore',trust:false});n++}
      }
    }
  }
  walk([pack,terms]);assert.ok(n>2600)
})
test('Совместимость v1, ошибки структуры и ссылок',()=>{
  const a=structuredClone(pack);a.schemaVersion=1
  assert.ok(validate(a,schema).length)
  a.cards=a.cards.filter(c=>['recall','application'].includes(c.kind))
  assert.deepEqual(validate(a,schema),[])
  const base=init()
  for(const edit of [x=>x.cards[0].skillId='unknown',x=>x.skills[0].prerequisiteIds=['limit-unique'],
    x=>x.cards[1].rubric[0].id=x.cards[1].rubric[1].id,x=>x.cards[0].targetSeconds=91,
    x=>x.cards[0].hintStepsMd=['foo'],x=>x.cards[0].rubric.forEach(r=>r.essential=false),
    x=>x.cards.push(x.cards[0]),x=>x.tickets[1].parts[0].coreSkillIds=['missing']]){
    const v=structuredClone(pack);edit(v);assert.throws(()=>updatePack(v,base,schema))
  }
})
test('Версии и история удалённой карточки',()=>{
  const base=init(),v=structuredClone(pack)
  assert.equal(updatePack(v,base,schema),base)
  v.title+=' v2';assert.throws(()=>updatePack(v,base,schema))
  v.packVersion=2;v.cards.at(-1).assessmentRevision=2
  const p2=updatePack(v,base,schema)
  const v3=structuredClone(v);v3.packVersion++;v3.cards.pop()
  const p3=updatePack(v3,p2,schema);v.packVersion=4;v.cards.at(-1).assessmentRevision=1
  assert.throws(()=>updatePack(v,p3,schema))
})
test('Очередь, проба, раннее повторение, двойная запись и открытие зависимостей',()=>{
  const db=init(),at=x=>engine(db,cfg,t+x*minute),s=at(0).queue('lesson').intro
  assert.equal(s.id,'limit-definition');assert.equal(at(0).queue('exercise'),null)
  const c=at(0).core(s.id)[0]
  const step={skill:s.id,card:c.id,block:'lesson',credit:true}
  at(0).record({...step,uid:0},'intro')
  assert.equal(at(19).eligible(c),false);assert.equal(at(20).eligible(c),true)
  at(19).record({...step,uid:1},'ok');assert.equal(at(19).score(c).stage,0)
  at(20).record({...step,uid:2},'ok');at(20).record({...step,uid:2},'ok')
  assert.equal(db.progress.log.length,3);assert.equal(at(21).score(c).stage,1)
  assert.equal(at(21).ready('derivative-definition'),true)
  assert.equal(at(21).queue('exercise').card.id,'exercise-06')
  assert.equal(at(21).mastered(s.id),false)
  at(1440).record({...step,uid:3},'ok')
  assert.equal(at(1440).mastered(s.id),true)
  assert.equal(at(1440).due(c),Date.parse('2026-12-17T09:00:00'))
})
test('Подсказки, ошибки, пропуск, лимит попыток и смена суток',()=>{
  const db=init(),at=x=>engine(db,cfg,t+x*minute),c=at(0).queue('formula').card
  const all=c.rubric.map(x=>x.id),step={skill:c.skillId,card:c.id,block:'formula',credit:true}
  assert.equal(grade(c,all,1),'some');assert.equal(grade(c,[],0),'miss');assert.equal(grade(c,all,0),'ok')
  at(0).record({...step,uid:1},'skip');assert.equal(at(1).eligible(c),true)
  at(1).record({...step,uid:2},'miss');assert.equal(at(1).due(c),t+21*minute)
  at(21).record({...step,uid:3},'some');assert.equal(at(43).eligible(c),false)
  assert.equal(at(1440).eligible(c),true);assert.equal(at(1440).started(c.skillId),false)
})
test('Лестница повторений и сброс после ошибки',()=>{
  let s={stage:0,dates:[]}
  for(const n of [1,3,7,14,14]){s=advance(s,'ok',t,1);assert.equal(s.date,day(t+n*dayMs))}
  assert.equal(s.dates.length,1);s=advance(s,'some',t,1)
  assert.equal(s.stage,3);assert.deepEqual(s.dates,[])
  assert.equal(advance(s,'miss',t,1).stage,0)
})
test('Устный зачёт, потеря статуса и сохранение истории',()=>{
  const db=init(),E=engine(db,cfg,t),ticket=pack.tickets[1],marks={}
  const cards=E.ids(ticket).flatMap(E.core)
  for(const c of cards){
    db.progress.intro['s.'+c.skillId]=t-dayMs
    db.progress.scores[key(c)]={stage:2,dates:['12','13'],at:t+dayMs}
    marks[c.id]=c.rubric.map(r=>r.id)
  }
  assert.equal(E.status(ticket).label,'База подтверждена')
  E.examResult(ticket,{uid:1,marks});assert.equal(E.status(ticket).label,'Отвечен целиком')
  E.examResult(ticket,{uid:2,marks:{}});assert.equal(E.status(ticket).label,'Повторить')
  assert.equal(db.progress.exams.length,2);assert.equal(db.progress.log.length,0)
})
test('Три интервала, приоритеты, сон и непересекающиеся показы',()=>{
  const c={},available=()=>true
  const run=(i,ok=true,busy='',resume=false)=>tick(c,cfg,t+i*1000,{ok,resume},busy,available)
  run(0);for(let i=1;i<1200;i++)assert.equal(run(i),undefined)
  assert.equal(run(1200),'lesson')
  for(let i=1201;i<=3600;i++)run(i,true,'lesson')
  assert.equal(c.formula.remaining,0)
  reset(c,cfg,'lesson',t+3600*1000)
  assert.equal(run(3601),'formula')
  for(const b of blocks){c[b].remaining=0;c[b].ready=t}
  assert.equal(run(3602),'exercise')
  assert.equal(run(3603,false),undefined);assert.equal(run(3604,true,'',true),undefined)
  for(let i=3605;i<=3904;i++)run(i)
  assert.equal(run(3905),'exercise')
  assert.equal(c.lesson.count,0)
})
test('Активное и обычное время, персональные часы и перенос',()=>{
  const opts=defaults(),c={}
  opts.blocks.exercise.active=false
  tick(c,opts,t,{ok:true},'',()=>true)
  tick(c,opts,t+200*minute,{ok:false},'',()=>true)
  assert.equal(c.lesson.remaining,20*minute);assert.equal(c.exercise.remaining,0)
  reset(c,opts,'lesson',t,true);assert.equal(c.lesson.remaining,10*minute)
  opts.start='23:00';opts.end='05:00'
  assert.equal(inside(opts,'lesson',t),false);assert.equal(inside(opts,'lesson',t-6*60*minute),true)
})

