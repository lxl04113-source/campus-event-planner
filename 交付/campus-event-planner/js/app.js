(() => {
  'use strict';
  const {time:T,data:D,calendar:K,lifecycle:L,parser:P,schema:S,gemini:G,store:Store,localMail:M} = CEP;
  const {STATUS,LABELS} = L;
  const app = document.querySelector('#app');
  const panel = document.querySelector('#panel');
  const notice = document.querySelector('#notice');
  const store = Store.createSchedule({
    getItem:key=>localStorage.getItem(key),
    setItem:(key,value)=>localStorage.setItem(key,value),
    removeItem:key=>localStorage.removeItem(key)
  });
  let state = store.load(), saveOnOpen = true;
  const desktop = matchMedia('(min-width: 900px)');
  const nowIso = () => state.clock === 'device' ? T.nowIso() : state.simulated || D.DEMO_NOW;
  const now = () => T.toMs(nowIso());
  const today = () => T.dateKey(nowIso());
  let day = today(), month = null, desktopMonth = null, views = [], timelineTop = null, message = null;
  let processed = 0, inboxIndex = 0, selectedMail, selectedSessions = new Set(), externalVisit, emlTesting = false;
  const expandedEnded = new Set();
  const top = () => views.at(-1);
  const inbox = () => L.inbox(state.entries,now());
  const currentMail = () => inbox()[inboxIndex];
  const findMail = id => state.entries[id];
  const events = () => L.joined(state.entries);
  const items = date => K.onDay(state.courses,events(),date);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
  const action = (name,label,value='',attrs='') =>
    '<button type="button" data-action="'+name+'" data-value="'+esc(value)+'" '+attrs+'>'+label+'</button>';
  const short = date => {const {m,d} = T.keyParts(date); return m+'月'+d+'日';};
  const long = date => T.formatDateKey(date,true);
  const startDate = item => item.date || T.dateKey(item.event_start);
  const isEnded = item => item.status===STATUS.ENDED;
  const span = item => item.event_start ?
    (item.event_end ? T.formatRange(item.event_start,item.event_end) : T.formatFull(item.event_start)) :
    item.date ? long(item.date) : '';
  const registered = {yes:'需报名',no:'无需报名',unknown:''};

  function persist() {
    saveOnOpen = false;
    if (!store.save(state)) message = {label:'浏览器无法保存资料，本次修改仅在当前页面有效。'};
  }
  function change(label, modify) {
    modify();
    message = label ? {label} : null;
    render(true);
  }
  function notify(label) { message = {label}; render(); }
  function push(view) { views.push(view); message = null; renderPanel(true); }
  function back() { releasePreview(views.pop()); message = null; render(); }
  function go(date,save = false) {
    if (['detail','course'].includes(top()?.kind)) views.pop();
    day = date; month = null; desktopMonth = date; timelineTop = null; render(save);
  }
  function locate(mail) {
    if (!L.isJoined(mail)) return false;
    const session = mail.sessions[0];
    const milestone = session ? null : K.milestones(mail)[0];
    if (!session && !milestone) return false;
    message = null;
    go(session ? startDate(session) : milestone.date);
    const value = mail.id+'|'+(milestone?.key || '0');
    const target = [...app.querySelectorAll('.day-column [data-action="detail"]')]
      .find(button=>button.dataset.value===value);
    if (target) {
      target.scrollIntoView({block:'nearest',inline:'nearest'});
      target.focus({preventScroll:true});
    }
    return true;
  }
  function monthShift(date,count) {
    const p = T.keyParts(date);
    const d = new Date(Date.UTC(p.y,p.m-1+count,1));
    return d.toISOString().slice(0,10);
  }
  function week() {
    const first = T.addDays(day,-T.weekdayOfKey(day));
    return '<nav class="week" aria-label="选择日期">'+action('week','‹',-7,'aria-label="上一周"')+
      Array.from({length:7},(_,i) => {
        const date = T.addDays(first,i);
        const course = items(date).some(item=>item.kind==='course');
        return action('day','<span>'+T.WD_SHORT[i]+'</span><b>'+Number(date.slice(-2))+'</b>',date,
          'class="'+(date===today()?'today ':'')+(date===day?'selected':'')+(course?' course-day':'')+
          '" aria-label="'+long(date)+(course?'，有课程':'')+
          '" aria-pressed="'+(date===day)+'"'+(date===today()?' aria-current="date"':''));
      }).join('')+action('week','›',7,'aria-label="下一周"')+'</nav>';
  }
  function monthGrid(shown, wide = false) {
    const first = shown.slice(0,7)+'-01';
    const next = monthShift(first,1);
    const start = T.addDays(first,-T.weekdayOfKey(first));
    const cells = [];
    for (let date = start; date < next || T.weekdayOfKey(date) !== 0; date = T.addDays(date,1)) {
      const visible = items(date).filter(item=>!isEnded(item));
      const course = visible.some(item=>item.kind==='course');
      const activity = visible.some(item=>item.kind!=='course' && !item.key && !item.deadline);
      const deadline = visible.some(item=>item.deadline || ['register','apply'].includes(item.key));
      const marks = wide ? (activity?'●':'')+(deadline?'▲':'') : '<i></i>'.repeat(Math.min(visible.length,4));
      const description = wide ? (activity?'，有活动':'')+(deadline?'，有截止项':'') : '，'+visible.length+'项日程';
      cells.push(action('day','<b>'+Number(date.slice(-2))+'</b><span aria-hidden="true">'+marks+'</span>',
        date,'class="cell'+(date.slice(0,7)===first.slice(0,7)?'':' muted')+(course?' course-day':'')+
        '" aria-label="'+long(date)+description+(course?'，有课程':'')+'" aria-pressed="'+(date===day)+'"'+
        (date===today()?' aria-current="date"':'')));
    }
    const title = shown.slice(0,4)+'年'+Number(shown.slice(5,7))+'月';
    return '<div class="row">'+action('shift-month','‹',-1,'aria-label="上个月"')+
      '<h1>'+(wide?action('today',title,'','title="回到今天" aria-label="'+title+'，回到今天"'):title)+'</h1>'+action('shift-month','›',1,'aria-label="下个月"')+
      '</div><div class="month">'+T.WD_SHORT.map(w=>'<small>'+w+'</small>').join('')+cells.join('')+'</div>';
  }
  const taskType = task => task.kind==='apply'?'申请':'报名';
  const taskAction = (entry,task) => action('act-on-schedule','去'+taskType(task),entry.id);
  function scheduleTime({entry,entries,startsAt}) {
    const session = entry.sessions[0];
    if (!session) return '';
    if (session.deadline) return '截止：'+preciseTime(session.deadline_at,session.date);
    if (entries.length===1) return span(session)+(session.event_start?'':' · 时间待定');
    const label = isEnded(entry)?'最后一场':startsAt<now() && session.event_start?'进行中':'下一场';
    return '共 '+entries.length+' 场 · '+label+' '+T.formatDateKey(startDate(session))+
      (session.event_start?T.formatTime(session.event_start):'');
  }
  function scheduleRow(group,daily = false) {
    const {entry} = group;
    const task = L.operation(entry);
    const pending = entry.status===STATUS.PENDING;
    const ended = isEnded(entry);
    const title = (pending?taskType(task)+'：':'')+entry.title;
    const reference = daily && entry.seriesId?entry.id+'|0':entry.id;
    const time = pending?'':scheduleTime(group);
    return '<article class="task'+(ended?' ended':'')+'" data-status="'+entry.status+'"><strong>'+
      action('detail',esc(title),reference,'class="task-title"')+'</strong>'+
      (daily?'<small class="status-label">'+LABELS[entry.status]+'</small>':'')+
      (pending?mailTiming(entry):time?'<p>'+esc(time)+'</p>':'')+
      (pending && task.deadlineDate===today()?'<small>今天截止</small>':'')+
      (ended?'':'<div class="task-actions">'+
        (pending?taskAction(entry,task):task?'<span>已'+taskType(task)+'</span>':'')+
        action('remove','从日程删除',entry.id,'class="remove-task"')+'</div>')+'</article>';
  }
  function mySchedule(scope) {
    const groups = L.groups(state.entries,now());
    return '<section aria-label="我的日程">'+(scope==='sidebar'?'<h2>我的日程</h2>':'')+
      L.SCHEDULE.map(status=>{
        const list = groups[status];
        const heading = LABELS[status]+'（'+list.length+'）';
        const rows = list.map(group=>scheduleRow(group)).join('') || '<p class="muted">无</p>';
        if (status===STATUS.ENDED) {
          return '<details class="schedule-group" data-group="'+status+'" data-ended-scope="'+scope+'"'+
            (expandedEnded.has(scope)?' open':'')+'><summary>'+heading+'</summary>'+rows+'</details>';
        }
        return '<section class="schedule-group" data-group="'+status+'"><h3>'+heading+'</h3>'+rows+'</section>';
      }).join('')+'</section>';
  }
  function dailySchedule() {
    const groups = L.groups(state.entries,now(),day);
    const rows = L.SCHEDULE.flatMap(status=>groups[status].map(group=>scheduleRow(group,true))).join('');
    return '<section aria-label="当日日程"><h2>当日日程</h2>'+(rows || '<p class="muted">无</p>')+'</section>';
  }
  function positioned(entries) {
    const list = entries.filter(item=>item.event_start).map(item => ({
      ...item, start:Math.max(0,(T.toMs(item.event_start)-K.midnight(day))/60000),
      end:item.event_end ? Math.min(1440,(T.toMs(item.event_end)-K.midnight(day))/60000) :
        Math.min(1440,(T.toMs(item.event_start)-K.midnight(day))/60000+15)
    })).sort((a,b)=>a.start-b.start || b.end-a.end);
    let group = [], lanes = [], boundary = -1;
    function finish() { for (const item of group) item.cols = lanes.length; }
    for (const item of list) {
      if (item.start >= boundary) { finish(); group = []; lanes = []; boundary = -1; }
      const available = lanes.findIndex(end => end <= item.start);
      item.col = available < 0 ? lanes.length : available;
      lanes[item.col] = item.end;
      boundary = Math.max(boundary,item.end);
      group.push(item);
    }
    finish();
    return list;
  }
  const itemValue = item => item.kind==='course' ? item.id+'|'+item.meetingIndex :
    item.mailId+'|'+(item.key || item.index);
  function timeline(entries) {
    const hours = Array.from({length:25},(_,i)=>'<div class="hour">'+T.pad(i)+':00</div>').join('');
    const line = day===today() ? '<div class="now" style="top:'+K.minutes(nowIso())/14.4+'%"><span>现在 '+T.formatTime(nowIso())+'</span></div>' : '';
    return '<div class="timeline" tabindex="0" aria-label="当日 00:00–24:00 时间轴"><div class="hours">'+hours+'<div class="slots">'+
      positioned(entries).map(item => {
        const clash = item.conflict?.status==='conflict';
        const course = item.kind==='course';
        const label = (course?'课程':'活动')+(isEnded(item)?' · '+LABELS[STATUS.ENDED]:'')+(clash?' · 与课程冲突':'');
        const time = T.formatTime(item.event_start)+(item.event_end?'–'+T.formatTime(item.event_end):'');
        return action(course?'course':'detail','<span>'+esc(label+' · '+time)+'</span><strong>'+esc(item.title)+'</strong>'+
          (course && item.location?'<span>'+esc(item.location)+'</span>':''),
          itemValue(item),'class="block '+item.kind+(clash?' conflict':'')+(isEnded(item)?' archived':'')+
          '" style="top:'+item.start/14.4+'%;height:'+Math.max(1,(item.end-item.start)/14.4)+'%;left:'+
          100*item.col/item.cols+'%;width:'+100/item.cols+'%"');
      }).join('')+line+'</div></div></div>';
  }
  function render(save = false) {
    const updated = L.reconcile(state,now());
    if (save || saveOnOpen || updated) persist();
    const old = app.querySelector('.timeline');
    const scroll = timelineTop === null ? null : old?.scrollTop ?? timelineTop;
    const sidebarTop = app.querySelector('.sidebar')?.scrollTop;
    const pending = inbox();
    if (top()?.kind==='inbox') {
      if (!pending.length && processed) views.pop();
      inboxIndex = Math.max(0,Math.min(inboxIndex,pending.length-1));
      if (selectedMail!==currentMail()?.id) clearSessions();
    }
    const next = pending[0] && K.nextAction(pending[0],now()).date;
    const reminder = pending.length ? action('inbox','✉ '+pending.length+' 个新活动'+(next?' · 最早 '+short(next):''),'','class="reminder"') : '';
    const entries = items(day);
    const allDay = entries.filter(item=>!item.event_start).map(item => action('detail',
      esc(item.title+' · '+(item.label || '时间待定')+(item.iso?' '+T.formatTime(item.iso):'')+
        (isEnded(item)?' · '+LABELS[STATUS.ENDED]:'')),itemValue(item),isEnded(item)?'class="archived"':'')).join('');
    const schedule = (allDay?'<section class="all-day" aria-label="全天"><strong>全天</strong>'+allDay+'</section>':'')+timeline(entries);
    app.innerHTML = desktop.matches ?
      '<aside class="sidebar" aria-label="月历与我的日程">'+monthGrid(desktopMonth || day,true)+mySchedule('sidebar')+'</aside>'+
      '<main class="day-column"><header><h1>'+long(day)+'</h1><div class="row">'+action('load-timetable','载入课程表')+
      action('inbox','✉'+(pending.length?' '+pending.length:''),'','aria-label="新活动收件箱"'+(pending.length?'':' disabled'))+
      action('settings','⚙','','class="icon" aria-label="设置"')+'</div></header>'+schedule+'</main>' :
      '<header>'+action(month?'exit-month':'month',month?'‹ 日视图':'‹ '+Number(day.slice(5,7))+'月','',
      'aria-label="'+(month?'返回日视图':'打开月视图')+'"')+action('settings','⚙','','class="icon" aria-label="设置"')+
      '</header><main>'+(month?monthGrid(month):week()+'<h1>'+long(day)+'</h1>'+reminder+dailySchedule()+schedule)+
      '</main><footer>'+action('today','今天')+'<div>'+action('month','▦','','class="icon" aria-label="月视图"')+
      action('inbox','✉'+(pending.length?' <small>'+pending.length+'</small>':''),'','class="icon" aria-label="新活动收件箱，'+pending.length+'个未处理"')+'</div></footer>';
    const sidebar = app.querySelector('.sidebar');
    if (sidebar && sidebarTop !== undefined) sidebar.scrollTop = sidebarTop;
    const area = app.querySelector('.timeline');
    if (area) {
      const firstHour = day===today() ? Math.max(0,K.minutes(nowIso())/60-1) : entries.some(item=>item.event_start) ?
        Math.max(0, Math.min(...entries.filter(item=>item.event_start).map(item=>K.minutes(item.event_start)))/60-1) : 8;
      area.scrollTop = scroll ?? (firstHour * area.querySelector('.hour').offsetHeight);
      timelineTop = area.scrollTop;
    }
    renderPanel();
  }



  const posterNames = {
    'mail1_image002.jpg':'粵語加油站场次时间表','mail1_image004.jpg':'粵語加油站每周主题',
    'mail2_image001.png':'共融教練計劃海报及申请二维码'
  };
  function poster(file) {
    return '<img src="assets/mail/'+esc(file)+'" alt="'+esc(posterNames[file])+'">';
  }
  function posters(mail) {
    const files = (mail.images || []).filter(file=>Object.hasOwn(posterNames,file));
    if (!files.length) return '';
    return '<div class="posters">'+files.map(file=>action('poster',poster(file),file,
      'aria-label="查看'+esc(posterNames[file])+'大图"')).join('')+'</div>';
  }
  const fact = (label,value) => value?'<p>'+label+'：'+esc(value)+'</p>':'';
  const preciseTime = (iso,date) => iso?T.formatFull(iso):date?long(date):'';
  function seriesDescription({from,through,weekdays}) {
    const start = T.keyParts(from), end = T.keyParts(through);
    const endLabel = (start.y===end.y?'':end.y+'年')+
      (start.y===end.y && start.m===end.m?end.d+'日':short(through));
    return start.y+'年'+short(from)+'至'+endLabel+(weekdays?'，逢工作日':'')+'（场次见海报）';
  }
  function mailTiming(mail,sessions = mail.sessions) {
    return K.milestones(mail).filter(item=>item.key!=='opening').map(({label,iso,date})=>
      fact(label,preciseTime(iso,date))).join('')+
      sessions.map(session=>session.deadline?fact('截止',preciseTime(session.deadline_at,session.date)):
        fact('活动时间',span(session))).join('');
  }
  function keyInformation(mail) {
    const applicationOnly = mail.application_date && !K.upcoming(mail,now()).length;
    const times = mail.series_period?fact('活动时间',seriesDescription(mail.series_period)):
      applicationOnly?'':mail.sessions.map(session=>fact('活动时间',span(session))).join('');
    const lines = times+(applicationOnly?'':fact('报名截止',preciseTime(mail.registration_deadline,mail.registration_deadline_date)))+
      fact('申请截止',preciseTime(null,mail.application_date))+
      (applicationOnly?'':fact('地点',mail.location)+fact('报名方式',registered[mail.registration]));
    return lines?'<div class="key-info">'+lines+'</div>':'';
  }
  function conflictSummary(sessions) {
    const clashes = sessions.map(item=>K.conflict(item,state.courses)).filter(result=>result.status==='conflict');
    if (clashes.length) return '<p>与课程冲突：'+esc(clashes.map(result=>result.reason).join(' '))+'</p>';
    return '';
  }
  function clearSessions() { selectedMail = null; selectedSessions.clear(); }
  function pageMail(delta) {
    const next = inboxIndex+delta;
    if (next<0 || next>=inbox().length) return;
    inboxIndex = next;
    clearSessions();
    renderPanel(true);
  }
  const sessionValue = item => item.event_start || item.date;
  function sessionChoices(upcoming) {
    const dates = [...new Set(upcoming.map(startDate))];
    return dates.map(date=>'<section class="session-group"><h3>'+
      esc(short(date)+'（'+T.WD_ZH[T.weekdayOfKey(date)]+'）')+'</h3>'+
      upcoming.filter(item=>startDate(item)===date).map(item=>'<label><input type="checkbox" name="session" value="'+
        esc(sessionValue(item))+'"'+(selectedSessions.has(sessionValue(item))?' checked':'')+'> <span>'+
        esc(item.event_start?T.formatTime(item.event_start)+(item.event_end?'–'+T.formatTime(item.event_end):''):'时间待定')+
        '</span></label>').join('')+'</section>').join('');
  }
  function inboxView() {
    const mail = currentMail();
    if (!mail) return '<p>暂无新活动。</p>';
    const selecting = selectedMail===mail.id;
    const upcoming = selecting ? K.upcoming(mail,now()) : [];
    const controls = action('ignore','忽略',mail.id)+(selecting?'':action('join','加入日程',mail.id));
    const choices = !selecting ? '' :
      '<form data-form="sessions" data-mail="'+esc(mail.id)+'"><fieldset><legend>选择尚未开始的场次</legend>'+
      '<label class="select-all"><input type="checkbox" name="all-sessions"'+
      (upcoming.length && upcoming.every(item=>selectedSessions.has(sessionValue(item)))?' checked':'')+'> 全选</label>'+
      sessionChoices(upcoming)+'</fieldset><div class="row">'+controls+'<button'+
      (upcoming.some(item=>selectedSessions.has(sessionValue(item)))?'':' disabled')+'>确认加入</button></div></form>';
    const nav = (delta,label,name,disabled) => action('page-mail',label,delta,'aria-label="'+name+'"'+(disabled?' disabled':''));
    return '<div class="inbox-pages">'+nav(-1,'‹','上一封',inboxIndex===0)+
      '<article class="card"><h2>'+esc(mail.subject || mail.title)+'</h2>'+
      keyInformation(mail)+posters(mail)+originalLink(mail)+conflictSummary(mail.series?K.upcoming(mail,now()):mail.sessions)+
      (choices || '<div class="row">'+controls+'</div>')+
      '</article>'+nav(1,'›','下一封',inboxIndex===inbox().length-1)+'</div>';
  }
  const originalFile = mail => /^[a-z0-9-]+\.html$/i.test(mail.original_file || '')?'mail/'+mail.original_file:'';
  function originalLink(mail) {
    const url = M.safeUrl(mail.application_url || mail.detail_url);
    if (url) return '<a class="original-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">相关链接</a>';
    const file = originalFile(mail);
    if (file) return '<a class="original-link" href="'+file+'" target="_blank" rel="noopener noreferrer">打开原邮件</a>';
    return mail.body?action('open-original','打开原邮件',mail.id,'class="original-link"'):'';
  }
  function originalUrl(mail) {
    const file = originalFile(mail);
    if (file) return new URL(file,location.href).href;
    if (!mail.body) return '';
    const title = esc(mail.subject || mail.title);
    const html = '<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
      '<title>'+title+'</title><h1>'+title+'</h1><p>收件时间：'+esc(T.formatFull(mail.received_at))+'（香港时间）</p>'+
      '<pre style="font:inherit;white-space:pre-wrap;overflow-wrap:anywhere">'+esc(mail.body)+'</pre></html>';
    const url = URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
    window.setTimeout(()=>URL.revokeObjectURL(url),60000);
    return url;
  }
  function detail(view, mail) {
    const selected = /^\d+$/.test(view.part) ? mail.sessions[Number(view.part)] : null;
    const joined = L.isJoined(mail);
    const sessions = selected ? [selected] :
      joined && mail.seriesId ? L.related(state.entries,mail).flatMap(entry=>entry.sessions) : mail.sessions;
    const task = L.operation(mail);
    const scheduled = mail.status===STATUS.SCHEDULED;
    const statusLabel = LABELS[mail.status]+(task?' · '+(mail.status===STATUS.PENDING?'待':'已')+taskType(task):'');
    const removeValue = mail.id+(mail.seriesId && view.part!==undefined?'|'+view.part:'');
    return '<p><strong>'+statusLabel+'</strong></p>'+
      mailTiming(mail,sessions)+
      (task && scheduled?action('undo-completion','改回未'+taskType(task),mail.id):
        task && mail.status===STATUS.PENDING?taskAction(mail,task):'')+
      originalLink(mail)+
      (joined?action('remove',isEnded(mail)?'删除记录':'从日程删除',removeValue):'');
  }
  function input(name,label,type,value='',attrs='') {
    return '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
  }
  function editor(mail, view) {
    const editing = view.kind==='edit';
    const item = mail.sessions[view.index] || {};
    const needs = new Set(mail.review_fields || []);
    const show = field => editing || needs.has(field);
    if (item.deadline) {
      return '<form data-form="event">'+input('title','事项名称','text',mail.title,'required')+
        input('date','截止日期','date',item.date,'required')+
        input('start','截止时间（可留空）','time',T.formatTime(item.deadline_at))+
        '<p class="form-error" role="alert"></p><button type="submit">保存</button></form>';
    }
    return '<form data-form="event">'+
      (show('title')?input('title','活动名称','text',mail.title,'required'):'')+
      (!mail.application_date && show('event_start')?input('date','活动日期','date',startDate(item)||mail.date_hint,'required')+
        input('start','开始时间（留空为时间待定）','time',T.formatTime(item.event_start)):'')+
      (!mail.application_date && show('event_end')?input('end','结束时间','datetime-local',T.toInputValue(item.event_end)):'')+
      (!mail.application_date && show('location')?input('location','地点','text',mail.location):'')+
      (!mail.application_date && show('registration_start')?input('registration_start_date','报名开放日期','date',
        mail.registration_start_date || T.dateKey(mail.registration_start))+
        input('registration_start_time','报名开放时间（可留空）','time',T.formatTime(mail.registration_start)):'')+
      (!mail.application_date && show('registration_deadline')?input('registration_deadline_date','报名截止日期','date',
        mail.registration_deadline_date || T.dateKey(mail.registration_deadline))+
        input('registration_deadline_time','报名截止时间（可留空）','time',T.formatTime(mail.registration_deadline)):'')+
      (editing && mail.application_date ? input('application_date','计划申请截止日期','date',mail.application_date,'required'):'')+
      '<p class="form-error" role="alert"></p><button type="submit">'+(editing?'保存':'确认并加入日程')+'</button></form>';
  }
  function meetingFields(item={}, index) {
    return '<fieldset class="meeting"><legend>时段 '+(index+1)+'</legend><label>星期<select name="weekday">'+
      T.WD_ZH.map((w,i)=>'<option value="'+i+'"'+(i===item.weekday?' selected':'')+'>'+w+'</option>').join('')+
      '</select></label>'+input('start','开始','time',item.start_time,'required')+input('end','结束','time',item.end_time,'required')+
      input('from','起始日期','date',item.from,'required')+input('through','结束日期','date',item.through,'required')+
      input('location','地点','text',item.location)+action('remove-meeting','删除此时段')+'</fieldset>';
  }
  const exampleImage = 'assets/timetable/b34e22ad40b8f2b79ae6f6d01fa987f.png';
  const exampleHash = '88c74789902d3c7fec42b4492274d4da38fab6f90a24352f36be7f2b7d9c189e';
  const newCourseId = () => 'course-'+crypto.randomUUID();
  const timetableImage = src => '<img src="'+esc(src)+'" alt="课程表截图">';
  const timetableFields = [
    ['code','课程代码','text'],['title','课程名称','text',true],
    ['weekday','星期'],['start_time','开始','time',true],['end_time','结束','time',true],
    ['from','起始日期','date',true],['through','结束日期','date',true],['location','地点','text']
  ];
  function timetableRow(row,index) {
    return '<tr>'+timetableFields.map(([name,label,type,required])=>'<td>'+
      (name==='weekday'?'<label><span>'+label+'</span><select name="weekday">'+T.WD_ZH.map((day,i)=>
        '<option value="'+i+'"'+(i===row.weekday?' selected':'')+'>'+day+'</option>').join('')+'</select></label>':
        name==='title'?'<label><span>'+label+'</span><textarea name="title" rows="3" required>'+esc(row.title)+'</textarea></label>':
        input(name,'<span>'+label+'</span>',type,row[name],required?'required':''))+'</td>').join('')+
      '<td>'+action('remove-timetable-row','删除行',index)+'</td></tr>';
  }
  function timetable(view) {
    return '<div class="row timetable-source">'+action('timetable-image',timetableImage(view.src || exampleImage),'','aria-label="查看课程表大图"')+
      '<div>'+action('use-example','使用示例截图')+'<label>上传图片<input type="file" name="timetable-file" accept="image/*"></label></div></div>'+
      (view.error?'<p role="alert">'+view.error+'</p>':'')+
      (view.rows===null?'':(view.example?'<h2>演示识别结果</h2>':
        '<h2>课程表</h2><p>仅支持识别示例截图，其他图片请手动输入。</p>')+
        '<form data-form="timetable"><table><thead><tr>'+timetableFields.map(([,label])=>'<th scope="col">'+label+'</th>').join('')+
        '<th scope="col">操作</th></tr></thead><tbody class="timetable-rows">'+view.rows.map(timetableRow).join('')+
        '</tbody></table>'+action('add-timetable-row','增加行')+' <button>替换课程表</button><p class="form-error" role="alert"></p></form>');
  }
  function releasePreview(view) {
    if (view?.kind==='timetable' && view.src?.startsWith('blob:')) URL.revokeObjectURL(view.src);
  }
  function setTimetableImage(view,src,example) {
    releasePreview(view);
    view.src = src;
    view.example = example;
    view.error = '';
    view.rows = example ? D.DEMO_COURSES.flatMap(({code,title,meetings})=>
      meetings.map(meeting=>({code,title,...meeting}))) : [];
    renderPanel();
  }
  async function loadTimetableFile(view,file) {
    if (!file || view.kind!=='timetable') return;
    const request = Symbol();
    view.upload = request;
    const src = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const hash = await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const same = [...new Uint8Array(hash)].map(byte=>byte.toString(16).padStart(2,'0')).join('')===exampleHash;
      if (top()===view && view.upload===request) {
        setTimetableImage(view,same?exampleImage:src,same);
        if (!same) return;
      }
    } catch {
      if (top()===view && view.upload===request) {
        const body = panel.querySelector('.timetable-rows');
        if (body) view.rows = readTimetable(body);
        view.error = '无法打开这张图片';
        renderPanel();
      }
    }
    URL.revokeObjectURL(src);
  }
  function readTimetable(body) {
    return [...body.rows].map(row=>Object.fromEntries(timetableFields.map(([name])=>{
      const value = row.querySelector('[name="'+name+'"]').value.trim();
      return [name,name==='weekday'?Number(value):value];
    })));
  }
  function submitTimetable(form,view) {
    view.rows = readTimetable(form.querySelector('.timetable-rows'));
    const courses = new Map();
    const fail = label=>{form.querySelector('.form-error').textContent = label;};
    for (const {code,title,...meeting} of view.rows) {
      if (!title) return fail('请填写课程名称');
      if (meeting.start_time>=meeting.end_time || meeting.from>meeting.through)
        return fail('请核对每个时段的开始和结束范围');
      const key = JSON.stringify([code,title]);
      if (!courses.has(key)) courses.set(key,{id:newCourseId(),code,title,meetings:[]});
      courses.get(key).meetings.push(meeting);
    }
    const next = [...courses.values()];
    if (state.courses.length) push({kind:'replace-timetable',courses:next});
    else installTimetable(next);
  }
  function installTimetable(courses) {
    const loader = views.findLastIndex(view=>view.kind==='timetable');
    releasePreview(views[loader]);
    views.splice(loader);
    if (top()?.kind==='welcome') {state.acknowledged = true; views.pop();}
    timelineTop = null;
    change('已载入 '+courses.length+' 门课程',()=>{state.courses = courses;});
  }
  function settings() {
    return (desktop.matches?'':action('my-schedule','我的日程'))+
      '<h2>课程表</h2>'+action('load-timetable','载入课程表')+state.courses.map(course=>'<div class="card"><strong>'+esc([course.code,course.title].filter(Boolean).join(' '))+
      '</strong><p>'+course.meetings.length+' 个时段</p>'+
      course.meetings.map(m=>'<p>'+esc(T.WD_ZH[m.weekday]+' '+m.start_time+'–'+m.end_time+' · '+m.location+
        ' · '+short(m.from)+'至'+short(m.through))+'</p>').join('')+
      action('edit-course','编辑',course.id)+'</div>').join('')+action('edit-course','新增课程')+
      '<h2>演示时间</h2><label>使用时间 <select id="clock"><option value="demo"'+(state.clock==='demo'?' selected':'')+
      '>固定演示时间</option><option value="device"'+(state.clock==='device'?' selected':'')+
      '>设备当前时间</option></select></label><p>'+esc(T.formatFull(nowIso()))+'（香港时间）。</p>'+
      '<p>测试用：模拟时间流逝。调回时间不会恢复已删除的内容。</p><div class="clock-buttons">'+
      [['2026-11-24T20:30','11月24日 20:30（默认）'],['2026-11-27T14:30','11月27日 14:30'],
        ['2026-11-28T09:00','11月28日 09:00'],['2026-12-04T14:00','12月4日 14:00'],
        ['2027-01-01T09:00','2027年1月1日 09:00']].map(([iso,label])=>action('fast',label,iso)).join('')+
      '</div><form data-form="clock">'+input('simulated','自定义时间（香港时间）','datetime-local',T.toInputValue(nowIso()),'required')+
      '<button>应用时间</button></form>'+
      action('reload','重新载入演示资料')+'<h2>已忽略的活动</h2>'+
      (Object.values(state.entries).filter(mail=>mail.status===STATUS.IGNORED).map(mail=>'<p>'+esc(mail.title)+' '+
        action('restore','恢复',mail.id)+'</p>').join('') || '<p>暂无</p>')+
      '<h2>本地邮件</h2>'+action('import-eml','导入 .eml')+
      (location.protocol==='file:'
        ? '<p>讲座演示邮件位于 <code>demo/seminar-demo.eml</code>。</p>'
        : '<p><a href="demo/seminar-demo.eml" download>下载讲座演示邮件（.eml）</a></p>')+
      '<h2>手动粘贴邮件（测试用）</h2><form data-form="paste">'+input('subject','主题','text')+
      '<label>匿名正文<textarea name="body" rows="5" required maxlength="12000"></textarea></label><button>本地分析</button></form>'+
      '<h2>关于与隐私</h2>'+privacy+action('clear','清除本地资料');
  }
  const privacy = '<p>课程作业原型，非教大官方系统。</p><p>本工具不会读取真实邮箱或代你报名。资料只保存在本机浏览器。</p>';
  function renderPanel(reset = false) {
    const view = top();
    if (!view) {
      if (panel.open) panel.close();
      notice.hidden = !message;
      notice.innerHTML = messageHtml();
      return;
    }
    notice.hidden = true;
    let title, body, edit = '', progress = '';
    const mail = view.id && findMail(view.id);
    const course = state.courses.find(item=>item.id===view.id);
    if (view.kind==='welcome') {
      title = '开始测试'; body = privacy + '<div class="row">'+action('load-timetable','载入课程表')+action('ack','我知道了')+'</div>';
    } else if (view.kind==='inbox') {
      title = '新活动收件箱'; body = inboxView();
      if (inbox().length) progress = '<small class="progress">'+(processed+inboxIndex+1)+' / '+(processed+inbox().length)+'</small>';
    } else if (view.kind==='settings') {
      title = '设置'; body = settings();
    } else if (view.kind==='import-eml') {
      title = view.draft?'确认邮件分类':'导入 .eml';
      body = emlView(view);
    } else if (view.kind==='my-schedule') {
      title = '我的日程'; body = mySchedule('full');
    } else if (view.kind==='detail' && mail) {
      title = mail.title;
      const index = /^\d+$/.test(view.part) ? Number(view.part) : 0;
      if (L.isJoined(mail) && !isEnded(mail) && (mail.source_type!=='eml' || emlTesting)) {
        edit = action('edit','编辑',mail.id+'|'+index);
      }
      body = detail(view,mail);
    } else if (view.kind==='course' && course) {
      const m = course.meetings[Number(view.part)];
      title = [course.code,course.title].filter(Boolean).join(' ');
      const entry = items(day).find(item=>item.kind==='course' && itemValue(item)===view.id+'|'+view.part);
      body = '<p>课程</p><p>'+esc(entry?span(entry):T.WD_ZH[m.weekday]+' '+m.start_time+'–'+m.end_time)+
        '</p><p>每周重复 · '+long(m.from)+'至'+long(m.through)+'</p>'+(m.location?'<p>地点：'+esc(m.location)+'</p>':'');
    } else if (view.kind==='poster') {
      title = posterNames[view.file];
      body = poster(view.file);
    } else if (view.kind==='return' && mail?.status===STATUS.PENDING) {
      title = '你完成'+taskType(L.operation(mail))+'了吗？';
      body = '<div class="row">'+action('return-done','是',view.id)+action('back','否')+'</div>';
    } else if (view.kind==='remove-confirm' && L.isJoined(mail)) {
      title = isEnded(mail)?'删除这条记录？':'从日程删除这一项？';
      const choices = mail.seriesId ?
        (view.part===undefined?'':action('remove-confirmed','只删这一场',view.id))+
        action('remove-all','删除全部场次',view.id) : action('remove-confirmed','删除',view.id);
      body = '<div class="row remove-choices">'+choices+action('back','取消')+'</div>';
    } else if (view.kind==='timetable') {
      title = '载入课程表'; body = timetable(view);
    } else if (view.kind==='timetable-image') {
      title = '课程表截图'; body = timetableImage(view.src);
    } else if (view.kind==='replace-timetable') {
      title = '将替换现有的 '+state.courses.length+' 门课程';
      body = '<div class="row">'+action('replace-timetable','替换课程表')+action('back','取消')+'</div>';
    } else if (mail && (view.kind==='confirm' || view.kind==='edit')) {
      title = view.kind==='confirm'?'确认活动资料':'编辑活动资料'; body = editor(mail,view);
    } else if (view.kind==='edit-course') {
      title = course?'编辑课程':'新增课程';
      body = '<form data-form="course">'+input('code','课程代码','text',course?.code)+input('title','课程名称','text',course?.title,'required')+
        '<div class="meetings">'+(course?.meetings || [{}]).map(meetingFields).join('')+'</div>'+
        action('add-meeting','新增时段')+' <button>保存课程</button>'+
        (course?' '+action('delete-course','删除课程',course.id):'')+'<p class="form-error" role="alert"></p></form>';
    } else { back(); return; }
    const scroll = reset ? 0 : panel.scrollTop;
    const drawer = desktop.matches && ['detail','course'].includes(view.kind);
    const modal = !drawer;
    if (panel.open && panel.matches(':modal') !== modal) panel.close();
    panel.className = drawer?'drawer':view.kind==='inbox'?'sheet':view.kind==='timetable'?'timetable-panel':'';
    panel.setAttribute('aria-labelledby','panel-title');
    panel.innerHTML = '<header class="panel-head"><h1 id="panel-title">'+esc(title)+'</h1>'+progress+edit+
      (view.kind==='welcome'?'':action('back','✕','','aria-label="关闭面板"'))+'</header><div class="panel-body">'+
      (message?'<div class="dialog-notice" role="status">'+messageHtml()+'</div>':'')+body+'</div>';
    const emlForm = panel.querySelector('[data-form=eml-review]');
    if (emlForm) updateEmlForm(emlForm);
    if (!panel.open) {
      if (modal) panel.showModal();
      else panel.show();
    }
    panel.scrollTop = message ? 0 : scroll;
  }
  function messageHtml() { return message ? esc(message.label) : ''; }



  function nextMail() {
    clearSessions();
    processed++;
    if (inboxIndex>=inbox().length) inboxIndex = 0;
    views = views.filter(view=>view.kind==='inbox');
    if (!inbox().length) views = [];
    panel.scrollTop = 0;
  }
  function saveMail(mail) {
    const existing = L.isJoined(findMail(mail.id));
    change(existing?'已保存':null,()=>{
      if (existing) {
        state.entries[mail.id] = mail;
        if (top()?.kind==='edit') views.pop();
        return;
      }
      if (L.join(state,mail,now())) nextMail();
    });
  }
  function join(mail) {
    if (!mail || !inbox().some(item=>item.id===mail.id)) return;
    if (mail.series || mail.sessions.length>1) { selectedMail = mail.id; renderPanel(); }
    else if (mail.review_fields?.length) push({kind:'confirm',id:mail.id,index:0});
    else saveMail(mail);
  }
  function openTab(url) {
    window.open(url,'_blank','noopener,noreferrer');
  }
  function actOnSchedule(mail) {
    if (mail?.status!==STATUS.PENDING) return;
    const task = L.operation(mail);
    if (now()>=task.due) { render(); return; }
    if (task.route==='poster' && Object.hasOwn(posterNames,task.target)) {
      push({kind:'poster',file:task.target,id:mail.id});
      return;
    }
    let url;
    if (task.route==='original') url = originalUrl(mail);
    if (task.route==='link') {
      try {
        const link = new URL(task.target);
        if (['https:','http:'].includes(link.protocol)) url = link.href;
      } catch { /* 链接无法打开时仍可手动确认。 */ }
    }
    if (!url) { askCompletion(mail.id); return; }
    externalVisit = {id:mail.id,away:false};
    openTab(url);
  }
  function askCompletion(id) {
    if (L.reconcile(state,now())) render(true);
    if (findMail(id)?.status!==STATUS.PENDING) return false;
    push({kind:'return',id});
    return true;
  }
  function markAway() { if (externalVisit) externalVisit.away = true; }
  function checkReturn() {
    if (!externalVisit?.away || document.hidden || !document.hasFocus()) return;
    const {id} = externalVisit;
    externalVisit = null;
    askCompletion(id);
  }
  window.addEventListener('blur',markAway);
  window.addEventListener('focus',checkReturn);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) markAway(); else checkReturn(); });
  desktop.addEventListener('change',()=>{ timelineTop = null; render(); });
  document.addEventListener('toggle',event=>{
    const {target} = event;
    const scope = target.dataset?.endedScope;
    if (!scope || !target.isConnected) return;
    if (target.open) expandedEnded.add(scope);
    else expandedEnded.delete(scope);
  },true);
  function setClock(clock, simulated) {
    state.clock = clock;
    if (clock === 'demo') state.simulated = simulated;
    go(today(),true);
  }
  function dismiss() {
    const view = top();
    if (!view || view.kind==='welcome') return;
    if (view.kind==='poster' && view.id) {
      views.pop();
      if (!askCompletion(view.id)) render();
    } else back();
  }
  panel.addEventListener('cancel',event=>{event.preventDefault(); dismiss();});
  document.addEventListener('click',event=>{
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const {action:name,value} = button.dataset;
    const [id,part] = value.split('|');
    switch (name) {
      case 'day': go(value); break;
      case 'today': go(today()); if (desktop.matches) notify('回到今天'); break;
      case 'week': go(T.addDays(day,Number(value))); break;
      case 'month': month = day; render(); break;
      case 'exit-month': month = null; render(); break;
      case 'shift-month':
        if (desktop.matches) desktopMonth = monthShift(desktopMonth || day,Number(value));
        else month = monthShift(month,Number(value));
        render(); break;
      case 'inbox':
        processed = 0; inboxIndex = 0; clearSessions();
        push({kind:name}); break;
      case 'page-mail': pageMail(Number(value)); break;
      case 'settings': case 'my-schedule': case 'import-eml': push({kind:name}); break;
      case 'another-eml':
        if (top()?.kind==='import-eml') { views.pop(); push({kind:'import-eml'}); }
        break;
      case 'detail': case 'course':
        if (name==='detail' && button.closest('.sidebar') && locate(findMail(id))) break;
        if (['detail','course'].includes(top()?.kind)) views.pop();
        push({kind:name,id,part}); break;
      case 'edit': push({kind:'edit',id,index:Number(part)}); break;
      case 'edit-course': push({kind:name,id}); break;
      case 'back': dismiss(); break;
      case 'ack': state.acknowledged = true; persist(); back(); break;
      case 'join': join(findMail(id)); break;
      case 'ignore': if (L.ignore(state,id)) change(null,nextMail); break;
      case 'restore': if (L.restore(state,id)) change('已恢复',()=>{}); break;
      case 'remove':
        if (L.isJoined(findMail(id))) push({kind:'remove-confirm',id,part});
        break;
      case 'remove-confirmed': case 'remove-all': {
        if (top()?.kind!=='remove-confirm' || top().id!==id) break;
        const removed = L.remove(state,id,name==='remove-all');
        if (removed.length) change('已从日程删除',()=>{
          views = views.filter(view=>!removed.includes(view.id));
        });
        break;
      }
      case 'act-on-schedule': actOnSchedule(findMail(id)); break;
      case 'open-original': {
        const mail = findMail(id);
        const url = mail && originalUrl(mail);
        if (url) openTab(url);
        break;
      }
      case 'poster': if (Object.hasOwn(posterNames,value)) push({kind:'poster',file:value}); break;
      case 'undo-completion': change(null,()=>L.setComplete(state,id,false)); break;
      case 'load-timetable': push({kind:'timetable',rows:null}); break;
      case 'use-example': top().upload = null; setTimetableImage(top(),exampleImage,true); break;
      case 'timetable-image': {
        const view = top(), body = panel.querySelector('.timetable-rows');
        if (body) view.rows = readTimetable(body);
        push({kind:'timetable-image',src:view.src || exampleImage});
        break;
      }
      case 'add-timetable-row': case 'remove-timetable-row': {
        top().rows = readTimetable(panel.querySelector('.timetable-rows'));
        if (name==='add-timetable-row') top().rows.push({weekday:1});
        else top().rows.splice(Number(value),1);
        renderPanel();
        break;
      }
      case 'replace-timetable': installTimetable(top().courses); break;
      case 'fast': setClock('demo',T.fromInputValue(value)); break;
      case 'return-done': {
        if (top()?.kind!=='return' || top().id!==id) break;
        views.pop();
        change(null,()=>{
          L.reconcile(state,now());
          L.setComplete(state,id,true);
        });
        break;
      }
      case 'add-meeting': {
        const list = panel.querySelector('.meetings');
        list.insertAdjacentHTML('beforeend',meetingFields({},list.children.length));
        break;
      }
      case 'remove-meeting': {
        const set = button.closest('fieldset');
        set.remove();
        panel.querySelectorAll('.meeting legend').forEach((legend,i)=>{legend.textContent='时段 '+(i+1);});
        break;
      }
      case 'delete-course':
        if (window.confirm('删除此课程及其全部时段？')) {
          views = views.filter(view=>view.id!==value);
          change('已删除课程',()=>{state.courses = state.courses.filter(course=>course.id!==value);});
        }
        break;
      case 'reload':
        if (window.confirm('重新载入演示资料？这会重置课程、已加入及已忽略记录。')) {
          change('已重新载入演示资料',()=>{
            state = store.fresh(true,true); externalVisit = null; expandedEnded.clear();
            day = today(); month = null; desktopMonth = null; timelineTop = null;
          });
        }
        break;
      case 'clear':
        if (window.confirm('清除本原型在这个浏览器中的资料？')) {
          state = store.fresh(false);
          externalVisit = null; expandedEnded.clear();
          notify(store.clear(state)?'已清除本地资料':'浏览器无法清除存储，本次页面已清空。');
        }
        break;
    }
  });
  document.addEventListener('change',event=>{
    const input = event.target;
    if (input.id==='clock') {
      setClock(input.value,state.simulated);
    } else if (input.name==='session' || input.name==='all-sessions') {
      const boxes = [...input.form.querySelectorAll('[name=session]')];
      if (input.name==='all-sessions') boxes.forEach(box=>{box.checked = input.checked;});
      selectedSessions = new Set(boxes.filter(box=>box.checked).map(box=>box.value));
      input.form.elements['all-sessions'].checked = boxes.every(box=>box.checked);
      input.form.elements['all-sessions'].indeterminate = selectedSessions.size>0 && selectedSessions.size<boxes.length;
      input.form.querySelector('button:not([type])').disabled = !selectedSessions.size;
    } else if (input.name==='timetable-file') {
      void loadTimetableFile(top(),input.files[0]);
    } else if (input.name==='eml-file') {
      void loadEmlFile(top(),input.files[0]);
    } else if (input.name==='eml-testing' && top()?.kind==='import-eml') {
      emlTesting = input.checked;
      top().request = null;
      top().notice = '';
      renderPanel();
    } else if (input.form?.dataset.form==='eml-review') {
      if (input.name==='update-target') {
        const target = findMail(input.value);
        if (target) input.form.elements['task-kind'].value = target.sessions[0].deadline?'deadline':'event';
      }
      updateEmlForm(input.form);
    }
  });
  const emlOption = (value,label,selected) =>
    '<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>';
  function emlView(view) {
    const draft = view.draft;
    const picker = '<label>选择 .eml 文件（最多 5 MB）<input type="file" name="eml-file" accept=".eml,message/rfc822"></label>';
    if (!draft) return picker+'<p><label><input type="checkbox" name="eml-testing"'+
      (emlTesting?' checked':'')+'> 测试模式（手动校对）</label></p>'+
      (view.notice?'<p role="status">'+esc(view.notice)+'</p>':'');
    const another = action('another-eml','选择其他邮件');
    if (draft.sensitive) return '<p>待核实</p><p>这封邮件可能含个人资料，请核对邮件内容。</p>'+another;
    const option = (value,label)=>emlOption(value,label,draft.category);
    const updateOption = (value,label)=>emlOption(value,label,draft.update);
    const taskOption = (value,label)=>emlOption(value,label,draft.kind);
    const {session,deadline,registration} = draft;
    const cutoff = draft.kind==='deadline' || draft.update==='cutoff';
    const date = cutoff?deadline.date:startDate(session);
    const start = cutoff?deadline.time:T.formatTime(session.event_start);
    const targets = events().filter(item=>!isEnded(item) && !item.application_date && item.sessions.length===1)
      .map(item=>emlOption(item.id,item.title+' · '+(scheduleTime({entry:item,entries:[item]}) || span(item.sessions[0])))).join('');
    return '<form data-form="eml-review" novalidate>'+
      '<label>邮件分类<select name="mail-category">'+
      Object.entries(M.CATEGORIES).map(([value,label])=>option(value,label)).join('')+'</select></label>'+
      input('mail-title','名称','text',draft.title || draft.subject,'maxlength="300"')+
      '<fieldset data-eml-fields="update"><legend>日程更新</legend><label>操作<select name="update-mode">'+
      updateOption('review','选择操作')+updateOption('reschedule','改期')+updateOption('cancel','取消日程')+
      updateOption('venue','更改地点')+updateOption('cutoff','更改截止')+updateOption('registered','标记已报名')+'</select></label>'+
      '<label>对应日程<select name="update-target"><option value="">选择日程</option>'+targets+'</select></label></fieldset>'+
      '<fieldset data-eml-fields="date"><legend>香港时间</legend><label>日程类型<select name="task-kind">'+
      taskOption('event','活动时段')+taskOption('deadline','截止提醒')+'</select></label>'+
      '<div class="eml-time-fields">'+
      '<label><span data-eml-label="date">活动日期</span><input name="event-date" type="date" value="'+esc(date)+'"></label>'+
      '<label><span data-eml-label="start">开始时间</span><input name="event-start" type="time" value="'+esc(start)+'"></label>'+
      '<label data-eml-fields="end">结束时间<input name="event-end" type="time" value="'+esc(T.formatTime(session.event_end))+'"></label>'+
      '</div></fieldset><div data-eml-fields="location">'+input('event-location','地点','text',draft.location,'maxlength="300"')+'</div>'+
      '<fieldset data-eml-fields="registration"><legend>报名</legend>'+
      '<label class="eml-checkbox"><input type="checkbox" name="requires-registration"'+(registration.required?' checked':'')+'>需要报名</label>'+
      '<div data-eml-fields="cutoff"><div class="eml-time-fields">'+input('registration-date','报名截止日期','date',registration.date)+
      input('registration-time','报名截止时间（可留空）','time',registration.time)+'</div>'+
      input('registration-url','报名链接','url',registration.url,'maxlength="2048"')+'</div></fieldset>'+
      '<p class="form-error" role="alert"></p><div class="row eml-actions">'+another+
      '<button type="submit">确认并加入日程</button></div></form>';
  }
  function updateEmlForm(form) {
    const fields = form.elements;
    const category = fields['mail-category'].value;
    const update = category==='update';
    const mode = fields['update-mode'].value;
    const adding = category==='optional' || category==='required';
    const dated = adding || (update && ['reschedule','cutoff'].includes(mode));
    const task = (update && mode==='cutoff') || fields['task-kind'].value==='deadline';
    const show = (name,visible)=>{
      const group = form.querySelector('[data-eml-fields="'+name+'"]');
      group.hidden = !visible;
      for (const field of group.querySelectorAll('input,select')) field.disabled = !visible;
    };
    show('update',update);
    show('date',dated);
    show('end',dated && !task);
    show('location',(dated && !task) || (update && mode==='venue'));
    show('registration',adding && !task);
    show('cutoff',adding && !task && fields['requires-registration'].checked);
    fields['task-kind'].disabled = !adding;
    fields['task-kind'].closest('label').hidden = update;
    form.querySelector('[data-eml-label=date]').textContent = task?'截止日期':'活动日期';
    form.querySelector('[data-eml-label=start]').textContent = task?'截止时间（可留空）':'开始时间';
    const button = form.querySelector('button[type=submit]');
    button.disabled = !adding && (!update || mode==='review');
    button.textContent = !update?'确认并加入日程':({
      cancel:'确认取消日程',reschedule:'确认改期',cutoff:'确认更改截止',venue:'确认更改地点',registered:'确认已报名'
    })[mode] || '确认更新';
    button.hidden = !adding && !update;
    form.querySelector('.form-error').textContent = '';
  }
  async function loadEmlFile(view,file) {
    if (!file || view?.kind!=='import-eml') return;
    const request = Symbol();
    view.request = request;
    delete view.draft;
    view.notice = '正在读取邮件…';
    renderPanel();
    try {
      if (!/\.eml$/i.test(file.name) || !file.size || file.size>M.MAX_BYTES) {
        view.notice = file.size>M.MAX_BYTES?'文件超过 5 MB。':'请选择有效的 .eml 文件。';
        renderPanel(true);
        return;
      }
      const bytes = await file.arrayBuffer();
      const draft = await M.decode(bytes,nowIso());
      const digest = draft.category==='reference' && !emlTesting ? null : await crypto.subtle.digest('SHA-256',bytes);
      if (top()!==view || view.request!==request) return;
      view.id = digest ? 'eml-'+Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,'0')).join('') : '';
      if (emlTesting) {
        view.draft = draft;
        view.notice = '';
      } else {
        const result = M.automatic(state,view.id,draft,nowIso());
        if (result.status==='added' || result.status==='updated') {
          views = [];
          message = null;
          go(result.date || day,true);
          return;
        }
        view.notice = ({
          filtered:'这封邮件没有需要加入的日程。',review:'资料不足，暂未加入日程。',
          unmatched:'未匹配到已有日程。',duplicate:'这封邮件已加入日程。'
        })[result.status];
      }
    } catch {
      if (top()!==view || view.request!==request) return;
      view.notice = '无法解析这封 .eml 邮件。';
    }
    renderPanel(true);
    panel.querySelector('[name=mail-category]')?.focus({preventScroll:true});
  }
  function confirmEml(form,view) {
    if (view.kind!=='import-eml' || !view.draft || view.draft.sensitive) return;
    const fields = new FormData(form);
    const read = name=>String(fields.get(name) || '').trim();
    const fail = label=>{form.querySelector('.form-error').textContent = label;};
    const category = read('mail-category');
    if (!['required','optional','update'].includes(category)) return;
    const update = category==='update';
    const target = update ? findMail(read('update-target')) : null;
    const mode = read('update-mode');
    if (update && !target) return fail('请选择要更新的日程。');
    if (!update && state.entries[view.id]) return fail('这封邮件已加入日程。');
    let destination = day;
    if (update && ['cancel','venue','registered'].includes(mode)) {
      destination = startDate(target.sessions[0]);
      if (mode==='venue' && !read('event-location')) return fail('请填写新的地点。');
      if (!M.applyUpdate(state,target.id,mode,null,now(),read('event-location'))) {
        return fail(mode==='registered'?'请选择尚待报名的活动。':'无法更新所选日程。');
      }
    } else {
      const entry = M.makeEntry({
        id:view.id,title:target?.title || read('mail-title'),date:read('event-date'),
        kind:update ? (mode==='cutoff' || target.sessions[0].deadline?'deadline':'event') : read('task-kind'),
        start:read('event-start'),end:read('event-end'),location:read('event-location'),
        register:fields.has('requires-registration'),registrationDate:read('registration-date'),
        registrationTime:read('registration-time'),registrationUrl:read('registration-url')
      },nowIso());
      if (!entry) return fail('请核对名称、日期、时间和报名链接。日程须为将来事项。');
      destination = startDate(entry.sessions[0]);
      if (update) {
        if (!M.applyUpdate(state,target.id,mode,entry.sessions[0],now(),entry.location)) return fail('无法更新所选日程。');
      } else {
        entry.detail_url = M.safeUrl(view.draft.detailUrl) || undefined;
        entry.message_key = view.draft.messageKey;
        entry.sender_key = view.draft.senderKey;
        entry.source_sent_at = view.draft.received_at;
        state.entries[entry.id] = L.inboxEntry(entry);
        if (!L.join(state,entry,now())) {
          delete state.entries[entry.id];
          return fail('无法加入日程，请核对日期和截止时间。');
        }
      }
    }
    views = [];
    message = null;
    go(destination,true);
  }
  function parsePasted(form) {
    const fields = new FormData(form);
    const {subject,body} = G.prepare(fields.get('subject'),fields.get('body'));
    const received_at = nowIso();
    const result = S.validate(P.analyze({subject,body,received_at}));
    if (!result.ok) { notify('分析结果格式有误，请核对匿名邮件。'); return; }
    const parsed = result.value;
    if (!parsed.is_event) { notify('邮件未识别为活动。'); return; }
    const date_hint = parsed.field_hints.event_start?.date;
    const review_fields = new Set(parsed.uncertain_fields.filter(field=>
      ['title','location',...S.DATE_FIELDS].includes(field)));
    if (!parsed.title) review_fields.add('title');
    if (!parsed.event_start) review_fields.add('event_start');
    if (parsed.event_start && !parsed.event_end) review_fields.add('event_end');
    if (!parsed.location && !review_fields.has('location')) review_fields.add('location');
    const mail = {
      id:'pasted-'+Date.now()+'-'+Math.random().toString(36).slice(2), source_type:'pasted', received_at, body, subject,
      title:parsed.title || subject || '活动名称待确认', organizer:parsed.organizer, location:parsed.location,
      ...P.registrationRequirement(parsed,body), registration_url:parsed.registration_url,
      registration_start:parsed.registration_start, registration_deadline:parsed.registration_deadline,
      registration_start_date:parsed.field_hints.registration_start?.date,
      registration_deadline_date:parsed.field_hints.registration_deadline?.date,
      sessions:parsed.event_start ? [{event_start:parsed.event_start,event_end:parsed.event_end}] : date_hint ? [{date:date_hint}] : [],
      date_hint, review_fields:[...review_fields]
    };
    change('已分析，活动进入收件箱',()=>{state.entries[mail.id] = L.inboxEntry(mail);});
  }
  function editMail(form,view) {
    const source = view.kind==='edit' ? findMail(view.id) : inbox().find(mail=>mail.id===view.id);
    if (!source || isEnded(source)) { back(); return; }
    const mail = structuredClone(source);
    const fields = new FormData(form);
    const val = name=>String(fields.get(name) || '').trim();
    const fail = message => {form.querySelector('.form-error').textContent = message;};
    if (fields.has('title')) {
      if (!val('title')) return fail('请填写活动名称。');
      mail.title = val('title');
    }
    if (fields.has('location')) mail.location = val('location');
    if (fields.has('application_date')) {
      mail.application_date = val('application_date');
      if (mail.application_deadline) {
        mail.application_deadline = T.keyTimeToIso(mail.application_date,T.formatTime(mail.application_deadline));
      }
    }
    const item = {...mail.sessions[view.index]};
    if (item.deadline && fields.has('date')) {
      item.date = val('date');
      if (!item.date) return fail('请填写截止日期。');
      item.deadline_at = val('start') ? T.keyTimeToIso(item.date,val('start')) : null;
    } else if (fields.has('date')) {
      const date = val('date');
      if (!date) return fail('请填写活动日期。');
      if (val('start')) {
        item.event_start = T.keyTimeToIso(date,val('start'));
        delete item.date;
      } else {
        item.date = date; delete item.event_start; delete item.event_end;
      }
    }
    if (fields.has('end') && item.event_start) item.event_end = T.fromInputValue(val('end'));
    if (item.event_end && T.toMs(item.event_end)<=T.toMs(item.event_start)) return fail('结束时间须晚于开始时间。');
    if (!mail.application_date) {
      if (!item.event_start && !item.date) return fail('请填写活动日期。');
      mail.sessions[view.index] = item;
    }
    for (const field of ['registration_start','registration_deadline']) {
      if (!fields.has(field+'_date')) continue;
      const date = val(field+'_date'), time = val(field+'_time');
      if (time && !date) return fail('请为报名时间填写对应日期。');
      mail[field] = date && time ? T.keyTimeToIso(date,time) : null;
      mail[field+'_date'] = date && !time ? date : null;
    }
    delete mail.review_fields;
    delete mail.issues;
    saveMail(mail);
  }
  function editCourse(form,view) {
    const fields = new FormData(form);
    const title = fields.get('title').trim();
    const meetings = [...form.querySelectorAll('.meeting')].map(fieldset=>{
      const read = name=>fieldset.querySelector('[name="'+name+'"]').value.trim();
      return {weekday:Number(read('weekday')), start_time:read('start'), end_time:read('end'),
        from:read('from'), through:read('through'), location:read('location')};
    });
    const fail = message => {form.querySelector('.form-error').textContent = message;};
    if (!title || !meetings.length) return fail('请填写课程名称，并保留至少一个时段。');
    if (meetings.some(item=>item.start_time>=item.end_time || item.from>item.through)) return fail('请核对每个时段的开始和结束范围。');
    const course = {id:view.id || newCourseId(),title,code:fields.get('code').trim(),meetings};
    views = views.filter(item=>item.kind!=='edit-course' && item.kind!=='course');
    change('已保存课程',()=>{
      const index = state.courses.findIndex(existing=>existing.id===view.id);
      if (index<0) state.courses.push(course);
      else state.courses[index] = course;
    });
  }
  panel.addEventListener('submit',event=>{
    event.preventDefault();
    const form = event.target, view = top();
    switch (form.dataset.form) {
      case 'timetable': submitTimetable(form,view); break;
      case 'paste': parsePasted(form); break;
      case 'eml-review': confirmEml(form,view); break;
      case 'course': editCourse(form,view); break;
      case 'event': editMail(form,view); break;
      case 'clock': {
        const iso = T.fromInputValue(new FormData(form).get('simulated'));
        if (iso) setClock('demo',iso);
        break;
      }
      case 'sessions': {
        const mail = currentMail();
        if (!mail || mail.id!==form.dataset.mail) return;
        const chosen = new FormData(form).getAll('session');
        const sessions = K.upcoming(mail,now()).filter(item=>chosen.includes(sessionValue(item)));
        if (sessions.length) saveMail({...mail,series:true,sessions});
        break;
      }
    }
  });
  document.addEventListener('keydown',event=>{
    if (top()?.kind!=='inbox' || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    pageMail(event.key==='ArrowLeft'?-1:1);
  });
  let inboxTouch;
  panel.addEventListener('touchstart',event=>{
    const touch = event.changedTouches[0];
    inboxTouch = top()?.kind==='inbox' ? {x:touch.clientX,y:touch.clientY} : null;
  },{passive:true});
  panel.addEventListener('touchend',event=>{
    if (!inboxTouch || top()?.kind!=='inbox') return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX-inboxTouch.x;
    const dy = touch.clientY-inboxTouch.y;
    inboxTouch = null;
    if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)) pageMail(dx<0?1:-1);
  },{passive:true});
  panel.addEventListener('touchcancel',()=>{inboxTouch=null;},{passive:true});
  let swipe;
  app.addEventListener('touchstart',event=>{swipe=event.target.closest('.week') ? event.changedTouches[0].clientX : undefined;},{passive:true});
  app.addEventListener('touchend',event=>{
    if (swipe===undefined) return;
    const delta=event.changedTouches[0].clientX-swipe;
    swipe=undefined;
    if (Math.abs(delta)>45) go(T.addDays(day,delta<0?7:-7));
  },{passive:true});
  if (!state.acknowledged) views.push({kind:'welcome'});
  render();
  window.setInterval(()=>{
    if (state.clock==='device') {
      if (panel.open && !['inbox','detail','course'].includes(top()?.kind)) {
        const changed = L.reconcile(state,now());
        if (changed) persist();
        return;
      }
      if (day===T.addDays(today(),-1) && nowIso().slice(11,16)==='00:00') go(today());
      else render();
    }
  },30000);
})();

