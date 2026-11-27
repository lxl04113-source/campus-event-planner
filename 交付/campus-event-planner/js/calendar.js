(function (root) {
  'use strict';
  const T = root.CEP?.time || require('./time');
  const C = root.CEP?.conflict || require('./conflict');
  const midnight = day => T.toMs(T.keyTimeToIso(day,'00:00'));
  const dayEnd = day => midnight(T.addDays(day,1));
  const timeOf = item => item.deadline_at || item.event_start ? T.toMs(item.deadline_at || item.event_start) : midnight(item.date);
  const minutes = iso => { const p = T.hkParts(iso); return p.hh * 60 + p.mm; };
  const flatten = courses => courses.flatMap(course => (course.meetings || [course]).map((meeting, index) => ({
    ...course, ...meeting, title:[course.code,course.title].filter(Boolean).join(' '), meetingIndex:index
  })));
  const upcoming = (mail, now) => mail.sessions.filter(item => timeOf(item) > now ||
    (item.date && !item.event_start && dayEnd(item.date) > now));
  function expiry(mail) {
    const deadlines = [
      mail.registration_deadline && T.toMs(mail.registration_deadline),
      mail.registration_deadline_date && dayEnd(mail.registration_deadline_date),
      mail.application_date && dayEnd(mail.application_date)
    ].filter(Number.isFinite);
    if (deadlines.length) return Math.max(...deadlines);
    const starts = mail.sessions.map(item => item.event_start ? timeOf(item) : dayEnd(item.date));
    return starts.length ? Math.max(...starts) : T.toMs(mail.received_at) + 7 * 86400000;
  }
  function nextAction(mail,now) {
    const actions = [
      ...upcoming(mail,now).map(item=>({at:item.event_start ? timeOf(item) : dayEnd(item.date),
        date:item.date || T.dateKey(item.event_start)})),
      ...milestones(mail).map(item=>({at:item.iso ? T.toMs(item.iso) : dayEnd(item.date),date:item.date}))
    ];
    return actions.filter(item=>item.at >= now).sort((a,b)=>a.at-b.at)[0] || {at:expiry(mail),date:null};
  }
  function milestones(mail) {
    const items = [];
    function add(key, label, iso, date) {
      if (iso || date) items.push({id:mail.id + ':' + key, key, label, iso, date:date || T.dateKey(iso)});
    }
    add('opening','报名开放',mail.registration_start,mail.registration_start_date);
    if (mail.status!=='scheduled' && mail.status!=='ended') {
      add('register','报名截止',mail.registration_deadline,mail.registration_deadline_date);
      add('apply','申请截止',mail.application_deadline || null,mail.application_date);
    }
    return items;
  }
  function conflict(item, courses) {
    return C.evaluate(item,flatten(courses),{ignoreReview:true});
  }
  function sessionOnDay(item, day) {
    const date = item.date || T.dateKey(item.event_start);
    return date === day || (date < day && item.event_end && T.toMs(item.event_end) > midnight(day));
  }
  function onDay(courses, events, day) {
    const result = flatten(courses).filter(course => C.courseOnDay(course,day)).map(course => ({
      ...course, kind:'course', date:day,
      event_start:T.keyTimeToIso(day,course.start_time), event_end:T.keyTimeToIso(day,course.end_time)
    }));
    for (const mail of events) {
      for (const [index,item] of mail.sessions.entries()) {
        const date = item.date || T.dateKey(item.event_start);
        if (sessionOnDay(item,day)) {
          result.push({...item, date, title:mail.title, location:mail.location, kind:item.event_start ? 'event' : 'allday',
            mailId:mail.id, status:mail.status, index, label:item.deadline?'截止':undefined, iso:item.deadline_at,
            conflict:conflict(item,courses)});
        }
      }
      for (const item of milestones(mail).filter(item => item.date === day)) {
        result.push({...item, kind:'allday', title:mail.title, mailId:mail.id, status:mail.status});
      }
    }
    return result;
  }
  const api = {midnight,dayEnd,timeOf,minutes,flatten,upcoming,expiry,nextAction,milestones,conflict,sessionOnDay,onDay};
  if (typeof module === 'object' && module.exports) module.exports = api;
  (root.CEP ||= {}).calendar = api;
})(globalThis);
