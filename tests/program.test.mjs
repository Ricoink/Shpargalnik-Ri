import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {scope,subjectTimers,termSkill,prepareProgress} from '../src/ui/program.mjs'
import {updatePack} from '../src/ui/import.mjs'
import {engine,defaults,key} from '../src/ui/core.mjs'
const require=createRequire(import.meta.url)
const raw=require('../course/matanalysis-lessons.json')
const schema=require('../matanalysis-lessons.schema.json')
const katex=require('../src/ui/katex/katex.min.js')
const init=()=>updatePack(raw,null,schema)

test('Все номера и содержимое сверены с указателем программы',()=>{
  const {pack,index}=scope(init().pack)
  const [a,b]=readFileSync(new URL('../course/UKAZATEL-PROGRAMMY.md',import.meta.url),'utf8').split('## Практика')
  const rows=s=>[...s.matchAll(/^(\d+)\. (.+)$/gm)].map(m=>[+m[1],m[2].trim()])
  assert.equal(rows(a).length,28);assert.equal(rows(b).length,62)
  assert.deepEqual(index.theory.missing,[]);assert.deepEqual(index.practice.missing,[])
  assert.deepEqual(index.theory.unmarked,[]);assert.deepEqual(index.practice.unmarked,[])
  for(const [n,prompt] of rows(a)){
    const q=index.theory.rows[n-1]
    assert.equal(q.number,String(n))
    assert.equal(q.parts.map(x=>x.promptMd).join(' '),prompt)
  }
  for(const [n,prompt] of rows(b)){
    const c=index.practice.rows[n-1]
    assert.equal(c.id,'exam-problem-'+String(n).padStart(2,'0'))
    assert.equal(c.promptMd,'**Задача № '+n+' из программы.** '+prompt)
    assert.ok(c.answerMd&&(c.hintMd||c.hintStepsMd?.length)&&c.rubric.length)
  }
  for(const c of pack.cards.filter(x=>x.kind==='formula'))katex.renderToString(c.formulaLatex,{strict:'ignore'})
  for(const x of require('../definitions.json').definitions)assert.ok(pack.skills.some(s=>s.id===termSkill(x.skill,pack)),x.skill)
})
test('Нельзя угадывать номер по порядку, названию или подсказкам',()=>{
  const changed=structuredClone(raw)
  changed.cards.reverse();changed.tickets.reverse()
  changed.cards.find(c=>c.id==='exam-problem-14').id='unmarked'
  changed.cards.find(c=>c.id==='exam-problem-09').promptMd='**Задача № 9 из программы.** Неразборчиво'
  changed.tickets.find(t=>t.number==='3').id='other'
  changed.tickets.find(t=>t.number==='9').number='42'
  changed.cards.push({...changed.cards.find(c=>c.id==='exam-problem-01')})
  const {index}=scope(changed)
  assert.deepEqual(index.theory.missing,[3,9]);assert.deepEqual(index.practice.missing,[9,14])
  assert.equal(index.practice.rows.length,60)
  assert.equal(index.theory.rows[0].number,'1')
  assert.equal(index.practice.rows[0].id,'exam-problem-01')
})
test('Только разметка этого курса ограничивает очереди, чужая история сохраняется',()=>{
  const {pack}=scope(raw)
  assert.ok(raw.skills.some(s=>s.id==='rational-limit'))
  assert.ok(!pack.skills.some(s=>s.id==='rational-limit'))
  assert.ok(!pack.cards.some(c=>c.skillId==='rational-limit'))
  assert.ok(pack.skills.some(s=>s.id==='graph-study'))
  for(const s of pack.skills)for(const id of s.prerequisiteIds)assert.ok(pack.skills.some(x=>x.id===id))
  const foreign={...raw,packId:'something-else'}
  assert.equal(scope(foreign).pack,foreign)
  assert.equal(scope(foreign).index,null)
  const progress=init().progress
  progress.saved.lesson={skill:'rational-limit',card:'rational-limit-recall'}
  prepareProgress(pack,progress);assert.ok(!progress.saved.lesson)
  const timers={last:1,lesson:{remaining:480}}
  assert.equal(subjectTimers({clocks:timers},'foo','foo'),timers)
  assert.deepEqual(subjectTimers({clocks:timers},'foo','bar'),{})
  assert.equal(subjectTimers({'clocks.foo':timers},'foo','bar'),timers)
})
test('Новая ревизия обнуляет только свою проверку, журнал сохраняется',()=>{
  const initial=init()
  const a=raw.cards[0],b=raw.cards[1]
  for(const c of [a,b])initial.progress.scores[key(c)]={stage:2,dates:['yesterday','today'],last:1}
  initial.progress.log.push({card:a.id,rev:1,time:1,credit:true})
  const newer=structuredClone(raw);newer.packVersion++;newer.cards[0].assessmentRevision++
  const updated=updatePack(newer,initial,schema),E=engine(updated,defaults())
  assert.equal(E.score(newer.cards[0]).stage,0);assert.equal(E.score(b).stage,2)
  assert.equal(updated.progress.log.length,1);assert.equal(initial.progress.scores[key(a)].stage,2)
  assert.throws(()=>updatePack(raw,updated,schema))
  assert.equal(updatePack(newer,updated,schema),updated)
})

