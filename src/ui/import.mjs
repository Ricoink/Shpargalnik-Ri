// Interpreter for the keywords used by the bundled, trusted schema.
export function validate(data, schema) {
  function check(x,s,p) {
    if (s.$ref) return check(x,schema.$defs[s.$ref.split('/').pop()],p)
    const errors=[]
    const fail=msg=>errors.push(p+' — '+msg)
    if(s.type && !(s.type==='integer'?Number.isInteger(x):s.type==='array'?Array.isArray(x):
      s.type==='object'?x!==null && typeof x==='object'&&!Array.isArray(x):typeof x===s.type))
      return [p+' — нужен тип '+s.type]
    if(s.enum&&!s.enum.includes(x)) fail('допустимо '+s.enum.join(', '))
    if('const' in s&&s.const!==x)fail('неожиданное значение')
    if(typeof x==='string'){
      if([...x].length<s.minLength||[...x].length>s.maxLength||s.pattern&&!new RegExp(s.pattern,'u').test(x))fail('проверьте длину и формат строки')
    }
    if(typeof x==='number'&&(x<s.minimum||x>s.maximum))fail('значение вне диапазона')
    if(Array.isArray(x)){
      if(x.length<s.minItems||x.length>s.maxItems)fail('неверное количество элементов')
      if(s.uniqueItems&&new Set(x).size<x.length)fail('повторяющиеся значения')
      if(s.items)x.forEach((v,i)=>errors.push(...check(v,s.items,p+'['+i+']')))
      if(s.contains&&!x.some(v=>!check(v,s.contains,p).length))fail('нужен обязательный критерий')
    }
    if(x&&typeof x==='object'&&!Array.isArray(x)){
      for(const k of s.required||[])if(!Object.hasOwn(x,k))fail('нет поля '+k)
      for(const [k,v] of Object.entries(x)){
        if(s.properties&&Object.hasOwn(s.properties,k)) errors.push(...check(v,s.properties[k],p+'.'+k))
        else if(s.additionalProperties===false)fail('лишнее поле '+k)
      }
    }
    for(const a of s.allOf||[])errors.push(...check(x,a,p))
    if(s.anyOf&&!s.anyOf.some(a=>!check(x,a,p).length))fail('не найден вариант')
    if(s.not&&!check(x,s.not,p).length)fail('недопустимое сочетание полей')
    if(s.if){const a=check(x,s.if,p).length?s.else:s.then;if(a)errors.push(...check(x,a,p))}
    return errors.slice(0,30)
  }
  const errors=check(data,schema,'$')
  if(errors.length)return errors
  function unique(a,path,k='id'){
    const ids=new Set()
    a.forEach((v,i)=>{
      if(ids.has(v[k]))errors.push(path+'['+i+'].'+k+' — повтор '+v[k])
      ids.add(v[k])
    })
    return ids
  }
  for(const name of ['skills','cards','topics','tickets'])unique(data[name],name)
  unique(data.tickets,'tickets','number')
  const skills=new Map(data.skills.map(s=>[s.id,s])),topics=new Set(data.topics.map(t=>t.id))
  const visiting=new Set(),done=new Set()
  function visit(id){
    if(visiting.has(id)){errors.push('skills.'+id+'.prerequisiteIds — цикл');return}
    if(done.has(id)||!skills.has(id))return
    visiting.add(id)
    skills.get(id).prerequisiteIds.forEach(visit)
    visiting.delete(id);done.add(id)
  }
  const types=new Set()
  data.cards.forEach((c,i)=>{
    const p='cards['+i+']'
    unique(c.rubric,p+'.rubric')
    if(!skills.has(c.skillId))errors.push(p+'.skillId — неизвестный навык')
    types.add(c.skillId+'|'+c.kind)
  })
  data.skills.forEach((s,i)=>{
    const p='skills['+i+']'
    if(!topics.has(s.topicId))errors.push(p+'.topicId — неизвестная тема')
    for(const id of s.prerequisiteIds)if(!skills.has(id)||s.importance==='core'&&skills.get(id).importance!=='core')errors.push(p+'.prerequisiteIds — недоступен '+id)
    visit(s.id)
    if(!types.has(s.id+'|recall'))errors.push(p+' — нет карточки recall')
    if(['method','problem'].includes(s.kind)&&!types.has(s.id+'|application'))errors.push(p+' — нет карточки application')
  })
  data.tickets.forEach((t,i)=>{
    const p='tickets['+i+']'
    if(data.expectedTicketNumbers&&!data.expectedTicketNumbers.includes(t.number))errors.push(p+'.number — отсутствует в перечне')
    unique(t.parts,p+'.parts')
    t.parts.forEach((part,j)=>{
      const q=p+'.parts['+j+']'
      for(const id of part.coreSkillIds)if(skills.get(id)?.importance!=='core')errors.push(q+'.coreSkillIds — недоступен '+id)
      for(const id of part.extraSkillIds)if(!skills.has(id)||part.coreSkillIds.includes(id))errors.push(q+'.extraSkillIds — неверная ссылка '+id)
    })
  })
  return errors
}

export function canonical(v){
  if(v===null||typeof v!=='object')return JSON.stringify(v)
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']'
  return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'
}
export function updatePack(pack,old,schema) {
  const err=validate(pack,schema)
  if(err.length)throw Error(err.slice(0,12).join('\n'))
  if(old&&old.pack.packVersion>pack.packVersion)throw Error('packVersion — уже загружена более новая версия.')
  if(old&&old.pack.packVersion===pack.packVersion){
    if(canonical(old.pack)!==canonical(pack))throw Error('packVersion — содержимое изменилось. Нужна новая версия пакета.')
    return old
  }
  const p=old?structuredClone(old.progress):{log:[],scores:{},intro:{},saved:{},history:{},exams:[],shows:[]}
  for(const c of pack.cards){
    const key='c.'+c.id, last=p.history[key]
    if(last&&(last.skillId!==c.skillId||last.kind!==c.kind||last.rev>c.assessmentRevision))
      throw Error('cards.'+c.id+' — изменена привязка, тип или снижена версия проверки.')
    p.history[key]={kind:c.kind,skillId:c.skillId,rev:c.assessmentRevision}
  }
  if(old)for(const [k,step] of Object.entries(p.saved)){
    const same=(field,id)=>canonical(old.pack[field].find(x=>x.id===id))===canonical(pack[field].find(x=>x.id===id))
    if(k==='exam'){
      const ids=new Set(step.ticket.parts.flatMap(a=>a.coreSkillIds))
      const checks=v=>v.cards.filter(c=>ids.has(c.skillId)&&['recall','application'].includes(c.kind))
      if(!same('tickets',step.ticket.id)||canonical(checks(old.pack))!==canonical(checks(pack)))delete p.saved[k]
    }else if(!same('cards',step.card)||!same('skills',step.skill))delete p.saved[k]
  }
  return {pack,progress:p}
}
