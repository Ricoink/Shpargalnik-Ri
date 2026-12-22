// Loaded by the --verify host only, from the source directory.
export async function run({state,go,send,importText,showNotice,commit,notice,snap}){
  const A='matanalysis-ryazanov-scans', B='test-only-second-subject'
  const assert=(ok,why)=>{if(!ok)throw Error(why)}
  const $=s=>document.querySelector(s)
  const click=(act,arg)=>{
    const selector='[data-act="'+act+'"]'+(arg===undefined?'':'[data-arg="'+arg+'"]')
    const button=$(selector)
    assert(button,selector);button.click()
  }
  async function capture(name){
    $('#toast').hidden=true
    await document.fonts.ready;await new Promise(r=>setTimeout(r,350));await snap(name)
  }
  function change(id){
    const select=$('#subject')
    select.value=id;assert(select.value===id,'нет предмета '+id)
    select.dispatchEvent(new Event('change',{bubbles:true}))
  }
  const score='c.limit-point-formula@1'
  if(state().active===A&&$('#subject option[value="matanalysis-ryazanov-sem1-enmi"]')){
    const old='matanalysis-ryazanov-sem1-enmi'
    assert(state().active===A&&state().p.log.length===0,'Импорт на старой базе')
    await commit(()=>change(old))
    const prior=JSON.stringify(state().p),prefs=JSON.stringify(state().cfg),schedule=JSON.stringify(state().clocks)
    await commit(()=>change(A))
    await commit(()=>change(old))
    assert(JSON.stringify(state().p)===prior&&JSON.stringify(state().cfg)===prefs&&JSON.stringify(state().clocks)===schedule,'Потеря истории, расписания или настроек')
    send('done',{report:'Старая копия. Импорт и возврат сохранили настройки, расписание и все записи ('+state().p.log.length+')'})
    return
  }
  if(state().active===B){
    assert(state().p.log.length===1&&state().p.scores[score].error,'Оценка второго предмета потеряна')
    assert(!state().index&&!state().p.saved.exercise,'Сессия или охват перенесены в другой предмет')
    await commit(()=>change(A))
    const {p,clocks}=state()
    assert(p.log.length===4&&p.exams.length===1&&p.scores[score].stage===1,'История смешалась')
    assert(clocks.lesson.count===1,'Дневной счётчик потерян')
    click('start','exercise')
    assert($('#draft').value==='x → 0'&&state().session.hints===1&&state().session.card==='exam-problem-01','Черновик не восстановлен')
    await capture('restored')
    click('finish')
    const newer=structuredClone(state().raw)
    newer.packVersion++
    newer.cards.find(c=>c.id==='exam-problem-39').assessmentRevision++
    await commit(()=>importText(JSON.stringify(newer)))
    assert(state().p.scores[score].stage===1&&state().p.saved.exercise.hints===1,'Обновление сбросило прогресс')
    send('done',{report:'2. После перезапуска выбран второй предмет. Возврат к матанализу восстановил черновик, подсказку, расписание и оценки. Обновление выполнено'})
    return
  }
  assert(state().active===A,'Автоматический импорт не завершён')
  const {raw,index}=state()
  assert(state().active===A&&index.theory.rows.length===28&&index.practice.rows.length===62,'Неполный импорт')
  const same=JSON.stringify(raw)
  importText(same)
  for(const bad of ['{',JSON.stringify({...raw,title:'Конфликт'}),JSON.stringify({...raw,packVersion:1})]){
    let caught=false
    try{importText(bad)}catch{caught=true}
    assert(caught&&state().raw===raw,'Невалидный импорт изменил курс')
  }
  await capture('home')
  click('start','lesson');await capture('lesson')
  if($('.demo')){$('.demo').open=true;await capture('graph')}
  click('phase','ask');click('phase','answer');click('grade');click('finish')
  go('strict');await capture('glossary');click('strict','term-3');click('phase','cloze');await capture('strict')
  click('hole');click('phase','ask');click('phase','answer');click('rate','ok');click('finish')
  go('tickets');await capture('questions')
  click('ticket','program-question-01');click('rehearse');click('phase','speak');click('phase','check');click('examDone')
  go('tickets');click('filter','practice');await capture('practice');click('card','exam-problem-39')
  click('hint');click('phase','answer');await capture('exercise')
  $('.demo').open=true;$('.demo').scrollIntoView();await capture('solutionGraph')
  click('finish');go('exercise');click('start','exercise')
  assert(state().session.hints===1&&state().session.phase==='answer','Потерян шаг')
  click('grade');click('finish')
  go('formula');click('card','limit-point-formula');click('phase','answer')
  assert($('.katex-display'),'Нет формулы KaTeX')
  await capture('formula')
  for(const el of document.querySelectorAll('[data-mark]'))el.click()
  click('grade');click('finish')
  assert(state().p.scores[score].stage===1,'Не сохранена оценка формулы')
  for(const name of ['learn','exam','stats','materials','settings'])go(name)
  click('panel','schedule');click('styleBlock','exercise');click('panel','style')
  go('exercise');click('card','exam-problem-01');click('hint')
  $('#draft').value='x → 0';$('#draft').dispatchEvent(new Event('input',{bubbles:true}))
  const second={...raw,packId:B,title:'Тестовый предмет',packVersion:1,skills:raw.skills.filter(s=>s.id==='limit-point'),
    cards:raw.cards.filter(c=>c.skillId==='limit-point'),tickets:[]}
  delete second.expectedTicketNumbers
  await commit(()=>importText(JSON.stringify(second)))
  assert(!state().p.log.length&&!state().p.saved.exercise&&!state().index,'Неверный старт предмета')
  assert(!$('#main').textContent.includes('/62'),'Приписан охват матанализа')
  go('formula');click('card','limit-point-formula');click('phase','answer');click('grade');click('finish')
  assert(state().p.scores[score].error,'Тестовая ошибка не сохранена')
  await commit(()=>change(A))
  assert(state().p.saved.exercise.draft==='x → 0','Не сохранена сессия при переключении')
  await notice(()=>showNotice('lesson',false,false))
  assert(state().showing==='lesson','Ожидалось приглашение')
  await capture('notice')
  const result=await commit(()=>change(B))
  assert(!result.visible&&!state().current&&!state().showing&&!state().p.saved.exercise,'Старое приглашение осталось у другого предмета')
  assert(state().clocks.lesson.count===0,'Счётчик смешался')
  send('done',{report:'1. Импорт, повтор, ошибки JSON и версий, охват, урок, формула, задача, репетиция, приглашение, разные оценки одинакового cardId и смена предмета проверены'})
}
