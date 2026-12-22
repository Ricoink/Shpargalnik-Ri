// IDs belong to the supplied exam index. The unfiltered snapshot stays in SQLite.
export const examId='matanalysis-ryazanov-scans'
export const legacyId='matanalysis-ryazanov-sem1-enmi'
export function isProgram(pack){return pack?.packId===examId&&pack.packVersion>=2}
export function subject(pack){
  return isProgram(pack)?'Матанализ':pack.packId===legacyId?'Матанализ · прежний курс':pack.title
}
function numbered(items,pattern,total,valid){
  const found=new Map(),unmarked=[]
  for(const item of items){
    const n=Number(pattern.exec(item.id)?.[1])
    if(!(n>0&&n<=total)||!valid(item,n)){unmarked.push(item.id);continue}
    if(!found.has(n))found.set(n,item)
  }
  const missing=[],rows=[]
  for(let n=1;n<=total;n++){
    if(found.has(n))rows.push(found.get(n))
    else missing.push(n)
  }
  return {rows,missing,unmarked,total}
}
const readable=s=>Boolean(s?.trim()&&!/^(?:\?+|[-—]+|нет условия|нет материала|неразборчиво|нечитаемо|\[пробел\])\.?$/iu.test(s.trim()))
export function scope(raw){
  if(!isProgram(raw))return {pack:raw,index:null}
  const theory=numbered(raw.tickets,/^program-question-(\d{2})$/,28,
    (t,n)=>t.number===String(n)&&t.parts.length&&t.parts.every(a=>readable(a.promptMd)))
  const practice=numbered(raw.cards.filter(c=>c.kind==='exercise'),/^exam-problem-(\d{2})$/,62,
    c=>readable(c.promptMd.replace(/^\*\*[^*]*\*\*\s*/u,'')))
  const byId=new Map(raw.skills.map(s=>[s.id,s]))
  const ids=new Set(theory.rows.flatMap(t=>t.parts.flatMap(a=>[...a.coreSkillIds,...a.extraSkillIds])))
  for(const c of practice.rows)ids.add(c.skillId)
  for(const id of ids)for(const prerequisite of byId.get(id).prerequisiteIds)ids.add(prerequisite)
  const skills=raw.skills.filter(s=>ids.has(s.id))
  const cards=[...raw.cards.filter(c=>c.kind!=='exercise'&&ids.has(c.skillId)),...practice.rows]
  return {pack:{...raw,skills,cards,tickets:theory.rows},index:{theory,practice}}
}
export function prepareProgress(pack,progress){
  for(const [b,s] of Object.entries(progress.saved)){
    if(b==='exam'){
      if(!s.ticket?.parts||s.ticket.parts.some(a=>a.coreSkillIds.some(id=>!pack.skills.some(x=>x.id===id)))||
        (isProgram(pack)&&!pack.tickets.some(t=>t.id===s.ticket.id)))delete progress.saved[b]
    }else if(!pack.cards.some(c=>c.id===s.card&&c.skillId===s.skill))delete progress.saved[b]
    else s.since=0
  }
  return progress
}
// The optional glossary and visualizations use the original course's skill IDs.
const aliases={
  'limit-definition':'limit-point','limit-bounded':'limit-uniqueness-boundedness',
  infinitesimal:'infinitesimal-decomposition','infinite-large':'scale-of-smallness',
  'small-order':'scale-of-smallness','equivalence-table':'equivalents',
  'one-sided':'one-sided-infinity-limit','limit-at-infinity':'one-sided-infinity-limit',
  'continuity-point':'continuity','closed-weierstrass':'continuous-segment',
  'asymptote-method':'asymptotes','derivative-definition':'derivative',
  differentiability:'differential','higher-differentials':'higher-derivatives',
  fermat:'extrema','absolute-extrema':'global-extrema','taylor-peano':'taylor-remainders',
  convexity:'inflection',antiderivative:'primitive','rational-decomposition':'rational-fractions'
}
export function termSkill(id,pack){return isProgram(pack)?aliases[id]||id:id}
export function subjectTimers(data,id,active){
  // Read the original global counters only for the subject which owned them.
  return data['clocks.'+id]??(active===id?data.clocks:undefined)??{}
}
