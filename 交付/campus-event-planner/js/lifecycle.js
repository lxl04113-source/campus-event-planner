(function (root) {
  'use strict';
  const T = root.CEP?.time || require('./time');
  const K = root.CEP?.calendar || require('./calendar');

  const STATUS = Object.freeze({
    INBOX:'inbox', IGNORED:'ignored', PENDING:'pending', SCHEDULED:'scheduled', ENDED:'ended'
  });
  const LABELS = Object.freeze({
    [STATUS.INBOX]:'新活动', [STATUS.IGNORED]:'已忽略', [STATUS.PENDING]:'待处理',
    [STATUS.SCHEDULED]:'已安排', [STATUS.ENDED]:'已结束'
  });
  const SCHEDULE = Object.freeze([STATUS.PENDING,STATUS.SCHEDULED,STATUS.ENDED]);
  const isJoined = entry => SCHEDULE.includes(entry?.status);
  const inboxEntry = mail => ({...mail,status:STATUS.INBOX});
  const joined = entries => Object.values(entries).filter(isJoined);
  const inbox = (entries,now) => Object.values(entries)
    .filter(entry=>entry.status===STATUS.INBOX && T.toMs(entry.received_at)<=now && now<K.expiry(entry))
    .sort((a,b)=>K.nextAction(a,now).at-K.nextAction(b,now).at);

  function transition(state,id,from,to) {
    const entry = state.entries[id];
    if (entry?.status!==from) return false;
    entry.status = to;
    return true;
  }

  function operation(entry) {
    if (entry.application_date) {
      return {kind:'apply', route:entry.application_poster?'poster':entry.application_url?'link':'manual',
        target:entry.application_poster || entry.application_url,
        due:entry.application_deadline ? T.toMs(entry.application_deadline) :
          entry.source_type==='eml' ? K.dayEnd(entry.application_date) : T.toMs(T.keyTimeToIso(entry.application_date,'23:59')),
        deadlineDate:entry.application_date};
    }
    if (entry.registration==='no' ||
      (entry.registration!=='yes' && !entry.registration_url && entry.registration_method!=='reply')) return null;
    const deadlineDate = entry.registration_deadline_date || T.dateKey(entry.registration_deadline);
    const session = entry.sessions[0];
    const due = entry.registration_deadline ? T.toMs(entry.registration_deadline) :
      deadlineDate ? K.dayEnd(deadlineDate) :
      session?.event_start ? T.toMs(session.event_start) : session?.date ? K.dayEnd(session.date) : Infinity;
    const route = entry.registration_method==='reply' ? 'original' : entry.registration_url ? 'link' : 'manual';
    return {kind:'register', route, target:entry.registration_url, due, deadlineDate};
  }

  function split(mail) {
    const {application_date,application_title,application_poster,application_notes,application_deadline,application_url,series_period,...event} = mail;
    const entries = event.sessions.map((session,index) => {
      const entry = {...event, id:index?mail.id+'~'+index:mail.id, sourceId:mail.id, sessions:[session]};
      if (event.series || event.sessions.length>1) entry.seriesId = mail.id;
      entry.status = operation(entry)?STATUS.PENDING:STATUS.SCHEDULED;
      return entry;
    });
    if (application_date) {
      const {location,registration,registration_method,registration_url,registration_start,registration_start_date,
        registration_deadline,registration_deadline_date,series,...application} = event;
      entries.push({...application,id:mail.id+'~apply',sourceId:mail.id,sessions:[],status:STATUS.PENDING,
        title:application_title || mail.title,application_date,application_poster,application_deadline,application_url,
        notes:application_notes || mail.notes});
    }
    return entries;
  }

  function join(state,mail,now) {
    const source = state.entries[mail.id];
    if (source?.status!==STATUS.INBOX || now<T.toMs(source.received_at) || now>=K.expiry(source)) return false;
    const series = !!mail.series || mail.sessions.length>1;
    const sessions = series || mail.application_date ? K.upcoming(mail,now) : mail.sessions;
    const entries = split({...mail,series,sessions});
    if (!entries.length) return false;
    delete state.entries[mail.id];
    for (const entry of entries) state.entries[entry.id] = entry;
    reconcile(state,now);
    return true;
  }

  function setComplete(state,id,done) {
    const entry = state.entries[id];
    if (!isJoined(entry) || !operation(entry)) return false;
    return done ? transition(state,id,STATUS.PENDING,STATUS.SCHEDULED) :
      transition(state,id,STATUS.SCHEDULED,STATUS.PENDING);
  }

  const start = entry => entry.application_date ? operation(entry).due : K.timeOf(entry.sessions[0]);
  function end(entry) {
    if (entry.application_date) return operation(entry).due;
    const session = entry.sessions[0];
    if (session.deadline_at) return T.toMs(session.deadline_at);
    if (session.event_end) return T.toMs(session.event_end);
    if (session.date && !session.event_start) return K.dayEnd(session.date);
    return Infinity;
  }
  function related(entries,entry) {
    return entry.seriesId ? joined(entries).filter(item=>item.seriesId===entry.seriesId).sort((a,b)=>start(a)-start(b)) : [entry];
  }
  function remove(state,id,allSessions = false) {
    const entry = state.entries[id];
    if (!isJoined(entry)) return [];
    const removed = allSessions ? related(state.entries,entry) : [entry];
    for (const item of removed) delete state.entries[item.id];
    return removed.map(item=>item.id);
  }

  function reconcile(state,now) {
    let changed = false;
    for (const entry of Object.values(state.entries)) {
      const expires = entry.status===STATUS.PENDING ? operation(entry).due :
        entry.status===STATUS.INBOX || entry.status===STATUS.IGNORED ? K.expiry(entry) : Infinity;
      if (now>=expires) {
        delete state.entries[entry.id];
        changed = true;
      } else if (entry.status===STATUS.SCHEDULED && now>=end(entry)) {
        entry.status = STATUS.ENDED;
        changed = true;
      }
    }
    return changed;
  }
  function groups(entries,now,day) {
    const visible = joined(entries).filter(entry=>!day || entry.sessions.some(item=>K.sessionOnDay(item,day)) ||
      K.milestones(entry).some(item=>item.date===day));
    const byActivity = new Map();
    for (const entry of visible) {
      const id = entry.seriesId || entry.id;
      if (!byActivity.has(id)) byActivity.set(id,[]);
      byActivity.get(id).push(entry);
    }
    const result = Object.fromEntries(SCHEDULE.map(status=>[status,[]]));
    for (const items of byActivity.values()) {
      items.sort((a,b)=>start(a)-start(b));
      const pending = items.filter(item=>item.status===STATUS.PENDING)
        .sort((a,b)=>operation(a).due-operation(b).due);
      const scheduled = items.filter(item=>item.status===STATUS.SCHEDULED);
      const entry = pending[0] || scheduled.find(item=>start(item)>=now) || scheduled[0] || items.at(-1);
      result[entry.status].push({entry,entries:items,startsAt:start(entry)});
    }
    result[STATUS.PENDING].sort((a,b)=>operation(a.entry).due-operation(b.entry).due);
    result[STATUS.SCHEDULED].sort((a,b)=>a.startsAt-b.startsAt);
    result[STATUS.ENDED].sort((a,b)=>end(b.entry)-end(a.entry));
    return result;
  }
  const api = {STATUS,LABELS,SCHEDULE,isJoined,inboxEntry,joined,inbox,operation,split,join,setComplete,related,remove,reconcile,groups,
    ignore:(state,id)=>transition(state,id,STATUS.INBOX,STATUS.IGNORED),
    restore:(state,id)=>transition(state,id,STATUS.IGNORED,STATUS.INBOX)};
  if (typeof module === 'object' && module.exports) module.exports = api;
  (root.CEP ||= {}).lifecycle = api;
})(globalThis);
