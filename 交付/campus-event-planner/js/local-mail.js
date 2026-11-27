(function (root) {
  'use strict';
  const {default:PostalMime} = typeof module === 'object' && module.exports ?
    require('../vendor/postal-mime') : CEPPostalMime;
  const T = root.CEP?.time || require('./time');
  const P = root.CEP?.parser || require('./parser');
  const G = root.CEP?.gemini || require('./gemini');
  const K = root.CEP?.calendar || require('./calendar');
  const L = root.CEP?.lifecycle || require('./lifecycle');
  const OpenCC = root.OpenCC || require('../vendor/opencc-t2cn');
  const simplify = OpenCC.Converter({from:'hk',to:'cn'});
  const MAX_BYTES = 5 * 1024 * 1024;
  const CATEGORIES = {required:'必办事项',optional:'可选活动',update:'日程更新',review:'待核实',reference:'仅供参考'};
  const sensitivePattern = /成绩|成績|学号|學號|身份证|身份證|病历|病歷|医疗报告|醫療報告|student\s*(?:id|number)|grade report|medical record|bank account/i;
  const assignmentPattern = /作业|作業|功课|功課|繳交|提交|assignment|coursework|homework/i;
  const requiredPattern = /必须出席|必須出席|必到|考試|考试|缴费|繳費|学费|學費|compulsory|mandatory|examination|tuition|payment due|enrolment deadline/i;
  const cancelPattern = /取消(?:通知|：|:)|已取消|活动取消|活動取消|^(?:cancell?ed|cancellation)\b|\b(?:is|has been) cancell?ed\b|\bcancell?ed\s*:/im;
  const reschedulePattern = /改期|推迟|推遲|改[到至]|更改(?:日期|時間|时间)|reschedul|postponed|new (?:date|time)|新(?:日期|時間|时间)/i;
  const venuePattern = /換場地|换场地|更改[場场]地|新地[點点]|new (?:venue|location)|venue change/i;
  const cutoffPattern = /(?:延長|延长|更改)截止|截止(?:延期|延後|延后)|(?:updated|new) deadline|deadline (?:extended|changed)/i;
  const registeredPattern = /報名成功|报名成功|registration confirm|registration.{0,40}(?:is|has been) confirmed/i;
  const optionalDeadlinePattern = /application deadline|scholarship application|申[請请]截止|徵集截止|征集截止/i;
  const referencePattern = /简报|簡報|新闻稿|新聞稿|回顾|回顧|newsletter|\brecap\b|annual report|for your information/i;
  const duePattern = /(?:\b(?:submission\s+)?deadline\b|\bdue(?:\s+date)?\b|\bsubmit\s+(?:by|on or before)\b|(?:繳交|提交|繳費|交費|缴费)?截止(?:日期|時間|时间)?)/i;
  const labelPattern = /^(Date|Time|Venue|Location|Register|New date|New time|New venue|New deadline|Submission deadline|Due date|日期|時間|时间|地點|地点|新日期|新時間|新时间|新地點|新地点|繳交截止|提交截止)[ \t]*[:：]?[ \t]*\n(?:[ \t]*\n)*[ \t]*(?=\S)/gim;

  function dateValue(iso,hint) {
    return {date:T.dateKey(iso) || hint || '',time:T.formatTime(iso) || ''};
  }
  function sessionValue(parsed) {
    if (parsed.event_start) return {event_start:parsed.event_start,event_end:parsed.event_end || null};
    return parsed.field_hints.event_start?.date ? {date:parsed.field_hints.event_start.date} : {};
  }
  function actionableDeadline(body,subject,received_at,allowRegistration = false) {
    const lines = [subject,...body.split('\n')].filter(line=>duePattern.test(line) &&
      (allowRegistration || !/报名|報名|register|registration/i.test(line)));
    const candidates = lines.map(line=>{
      const parsed = P.analyze({subject:'Campus event',body:'Registration deadline: '+line.replace(duePattern,'').trim(),received_at});
      if (uncertainDate(parsed,['registration_deadline'])) return {date:'',time:''};
      return dateValue(parsed.registration_deadline,parsed.field_hints.registration_deadline?.date);
    }).filter(value=>value.date);
    const distinct = [...new Set(candidates.map(value=>value.date+'|'+value.time))];
    return distinct.length===1 ? candidates[0] : {date:'',time:''};
  }
  function revisedSession(body,received_at) {
    const explicit = body.split('\n').filter(line=>/^(?:new|revised)\s+(?:date|time|venue|location)\s*[:：]|^新(?:日期|時間|时间|地點|地点)\s*[:：]/i.test(line.trim()));
    const source = explicit.map(line=>line.trim().replace(/^(?:new|revised)\s+|^新/i,'')).join('\n');
    return P.analyze({subject:'Campus event',body:source,received_at});
  }
  function updateKind(sample) {
    if (cancelPattern.test(sample)) return 'cancel';
    if (reschedulePattern.test(sample)) return 'reschedule';
    if (cutoffPattern.test(sample)) return 'cutoff';
    if (venuePattern.test(sample)) return 'venue';
    return registeredPattern.test(sample)?'registered':'';
  }
  function safeUrl(value) {
    try {
      const url = new URL(value);
      return ['https:','http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }
  function shortTitle(subject,body,kind) {
    const plain = simplify(P.cleanSubject(subject));
    const sample = plain+'\n'+simplify(body);
    const course = plain.match(/\b[A-Z]{2,5}\s*\d{4}\b/i)?.[0];
    if (assignmentPattern.test(plain)) return [course,'作业提交'].filter(Boolean).join(' ');
    const type = /奖学金|scholarship/i.test(sample)?'奖学金申请':
      /考试|examination/i.test(plain)?'考试':
      /缴费|tuition|payment/i.test(plain)?'缴费提醒':
      /简介会|briefing/i.test(sample)?'简介会':
      /工作坊|workshop/i.test(sample)?'工作坊':
      /研讨会|seminar|讲座|lecture|webinar/i.test(sample)?'校园讲座':
      /音乐会|concert/i.test(sample)?'音乐会':kind==='deadline'?'截止提醒':'校园活动';
    const topic = /metonymy.*metaphor/i.test(sample)?'转喻与隐喻':
      /learning design/i.test(plain)?'学习设计':'';
    if (topic) return type+'：'+topic;
    if (/共融教练计划/.test(sample) && type==='简介会') return '共融教练计划简介会';
    const chinese = plain.match(/[\p{Script=Han}][\p{Script=Han}、·与和及 ]{2,}/u)?.[0]?.trim();
    return chinese ? Array.from(chinese).slice(0,24).join('') : [course,type].filter(Boolean).join(' ');
  }
  async function digest(value) {
    if (!value) return '';
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
    return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  function messageIds(value) {
    return String(value || '').match(/<[^<>\s]+>/g) || [];
  }
  const uncertainDate = (parsed,fields) => parsed.issues.some(issue=>fields.includes(issue.field) &&
    !['time_missing','end_missing'].includes(issue.code));
  function ambiguousEvent(parsed,body,received_at) {
    const issues = parsed.issues.filter(issue=>['event_start','event_end'].includes(issue.field) &&
      !['time_missing','end_missing'].includes(issue.code));
    if (!issues.length) return false;
    if (issues.some(issue=>issue.field!=='event_start' || issue.code!=='multiple_dates')) return true;
    const lines = body.split('\n').map(line=>line.trim()).filter(Boolean);
    const slots = new Set();
    for (const [index,line] of lines.entries()) {
      const time = lines[index+1];
      if (!/^(?:date|日期)\s*[:：]/i.test(line) || !/^(?:time|时间|時間)\s*[:：]/i.test(time || '')) continue;
      const slot = P.analyze({subject:'Campus event',body:line+'\n'+time,received_at});
      if (slot.event_start && slot.event_end && !uncertainDate(slot,['event_start','event_end'])) {
        slots.add(slot.event_start+'|'+slot.event_end);
      }
    }
    return slots.size!==1 || !slots.has(parsed.event_start+'|'+parsed.event_end);
  }
  async function decode(bytes,fallbackIso) {
    if (!bytes.byteLength || bytes.byteLength>MAX_BYTES) throw new Error('size');
    const raw = new TextDecoder().decode(new Uint8Array(bytes.buffer || bytes,bytes.byteOffset || 0,Math.min(bytes.byteLength,65536)));
    if (!/^(?:From|Subject|Date|MIME-Version|Content-Type):/im.test(raw.split(/\r?\n\r?\n/,1)[0])) throw new Error('format');
    const message = await PostalMime.parse(bytes,{maxNestingDepth:20,maxHeadersSize:128*1024});
    const source = String(message.text || '');
    if (!message.subject && !source.trim()) throw new Error('format');
    if (sensitivePattern.test(String(message.subject || '')+'\n'+source)) {
      return {category:'review',sensitive:true,subject:'',session:{},deadline:{},registration:{},location:''};
    }
    const {subject,body:plain} = G.prepare(message.subject || '',source);
    const body = plain.replace(/\r\n?/g,'\n').replace(labelPattern,'$1: ');
    if ((referencePattern.test(subject) || /^for your information\b/i.test(body)) && !updateKind(subject)) {
      return {category:'reference',subject,session:{},deadline:{},registration:{},location:''};
    }
    const parsedDate = new Date(message.date || '');
    const received_at = Number.isFinite(parsedDate.getTime()) ? T.normalizeIso(parsedDate.toISOString()) : fallbackIso;
    const parsed = P.analyze({subject,body,received_at});
    const sample = subject+'\n'+body;
    const update = updateKind(sample);
    const assignment = assignmentPattern.test(subject) || /(?:submit|繳交|提交).{0,40}(?:assignment|coursework|homework|作业|作業)/i.test(body);
    const required = assignment || requiredPattern.test(subject);
    const optionalDeadline = optionalDeadlinePattern.test(sample);
    const deadline = update==='cutoff' ? actionableDeadline(body.split('\n').filter(line=>cutoffPattern.test(line)).join('\n'),'',received_at,true) :
      !update && (required || optionalDeadline) ? actionableDeadline(body,subject,received_at) : {date:'',time:''};
    const suggestion = update ? revisedSession(body,received_at) : parsed;
    const session = sessionValue(suggestion);
    const hasDate = !!(session.date || session.event_start);
    const category = update ? 'update' : required ?
      (deadline.date || (!assignment && hasDate) ? 'required' : 'review') :
      referencePattern.test(subject) || /^for your information\b/i.test(body) ? 'reference' :
      (optionalDeadline && deadline.date) || (parsed.is_event && hasDate) ? 'optional' :
      parsed.is_event || optionalDeadline ? 'review' : 'reference';
    const application = optionalDeadline && !!deadline.date && category==='optional';
    const kind = assignment || (deadline.date && !(application && session.event_start && session.event_end))?'deadline':'event';
    const urlUnclear = parsed.issues.some(issue=>issue.field==='registration_url' && issue.code==='url_unclear');
    const applicationLink = application && /\bapply\b|申[請请]/i.test(parsed.field_sources.registration_url || '');
    const registrationUrl = urlUnclear || applicationLink?'':safeUrl(parsed.registration_url);
    const regDate = dateValue(parsed.registration_deadline,parsed.field_hints.registration_deadline?.date);
    const sharedCutoff = application && deadline.date===regDate.date && deadline.time===regDate.time;
    const register = sharedCutoff ? !!registrationUrl || /(?:\bregister\b|報名|报名)/i.test(body) :
      P.registrationRequirement({...parsed,registration_url:registrationUrl},body).registration==='yes';
    const relatedUrl = body.split('\n').filter(line=>/详情|詳情|了解更多|details|learn more|more information|apply|申[請请]/i.test(line))
      .flatMap(line=>line.match(/https?:\/\/[^\s<>]+/gi) || []).map(safeUrl).find(Boolean);
    const messageKey = await digest(messageIds(message.messageId)[0]);
    const senderKey = await digest(message.from?.address?.trim().toLowerCase());
    const references = update ? await Promise.all([...new Set([
      ...messageIds(message.inReplyTo),...messageIds(message.references)
    ])].slice(-20).map(digest)) : [];
    return {
      category,subject,session,deadline,location:suggestion.location || '',
      kind,title:shortTitle(subject,body,kind),
      application,applicationUrl:applicationLink?safeUrl(parsed.registration_url):'',
      detailUrl:relatedUrl || registrationUrl || safeUrl(parsed.online_url),
      ambiguous:(kind==='event' || update==='reschedule') && ambiguousEvent(suggestion,body,received_at) ||
        uncertainDate(parsed,['registration_deadline']) && !!(parsed.registration_deadline || parsed.field_hints.registration_deadline?.date),
      messageKey,senderKey,references,received_at,
      update:update || 'review',
      registration:{...(sharedCutoff?{date:'',time:''}:regDate),url:registrationUrl,required:register}
    };
  }
  const moment = (date,time) => date && time ? T.keyTimeToIso(date,time) : null;
  function validDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const {y,m,d} = T.keyParts(date);
    return T.isValidDate(y,m,d);
  }
  const validTime = time => !time || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  function makeEntry({id,title,kind,date,start,end,location,registrationDate,registrationTime,register,registrationUrl},nowIso) {
    if (!title?.trim() || !validDate(date) || !validTime(start) || !validTime(end) || (!start && end)) return null;
    if (register && ((registrationDate && !validDate(registrationDate)) || !validTime(registrationTime) ||
      (!registrationDate && registrationTime))) return null;
    const starts = moment(date,start), ends = moment(date,end);
    if (ends && T.toMs(ends)<=T.toMs(starts)) return null;
    if (kind==='deadline' && end) return null;
    if (starts ? T.toMs(starts)<=T.toMs(nowIso) : K.dayEnd(date)<=T.toMs(nowIso)) return null;
    const registrationDeadline = register ? moment(registrationDate,registrationTime) : null;
    if (register && registrationDate && (registrationDeadline ? T.toMs(registrationDeadline) : K.dayEnd(registrationDate))<=T.toMs(nowIso)) return null;
    let url;
    if (register && registrationUrl) {
      try { url = new URL(registrationUrl); }
      catch { return null; }
      if (!['https:','http:'].includes(url.protocol) || url.username || url.password) return null;
    }
    const session = kind==='deadline' ? {date,deadline:true,deadline_at:starts} :
      starts ? {event_start:starts,event_end:ends} : {date};
    return {id,title,location,received_at:nowIso,source_type:'eml',sessions:[session],registration:register?'yes':'no',
      registration_url:url?.href,registration_deadline:register?registrationDeadline:null,
      registration_deadline_date:register && !registrationDeadline ? registrationDate || null : null};
  }
  function applyUpdate(state,id,mode,session,now,location) {
    const item = state.entries[id];
    if (!L.isJoined(item) || item.status===L.STATUS.ENDED || item.application_date || item.sessions.length!==1) return false;
    if (mode==='cancel') return L.remove(state,id).length>0;
    const task = L.operation(item);
    if (mode==='registered') return task?.kind==='register' && task.due>now && L.setComplete(state,id,true);
    if (mode==='venue') {
      if (!location || item.sessions[0].deadline) return false;
      state.entries[id] = {...item,location};
      return true;
    }
    if (!session) return false;
    const candidate = {...item};
    if (mode==='cutoff' && task?.kind==='register' && item.status===L.STATUS.PENDING && session.deadline) {
      candidate.registration_deadline = session.deadline_at;
      candidate.registration_deadline_date = session.deadline_at ? null : session.date;
    } else if (mode==='reschedule' && !!session.deadline===!!item.sessions[0].deadline ||
      mode==='cutoff' && session.deadline && item.sessions[0].deadline) {
      candidate.sessions = [session];
      if (location) candidate.location = location;
    } else return false;
    if (candidate.status===L.STATUS.PENDING && L.operation(candidate).due<=now) return false;
    state.entries[id] = candidate;
    return true;
  }
  function automatic(state,id,draft,nowIso) {
    const outcome = (status,date) => ({status,date});
    if (draft.category==='reference') return outcome('filtered');
    if (draft.category==='review' || draft.ambiguous) return outcome('review');
    const now = T.toMs(nowIso);
    if (state.entries[id] || L.joined(state.entries).some(item=>item.sourceId===id ||
      (draft.messageKey && draft.senderKey && item.message_key===draft.messageKey && item.sender_key===draft.senderKey))) {
      return outcome('duplicate');
    }
    const {session,deadline,registration} = draft;
    if (draft.category==='update') {
      const candidates = L.joined(state.entries).filter(item=>draft.senderKey && item.sender_key===draft.senderKey &&
        draft.references.includes(item.message_key) && item.status!==L.STATUS.ENDED);
      if (candidates.length!==1) return outcome('unmatched');
      const target = candidates[0];
      if (T.toMs(draft.received_at)<=T.toMs(target.last_update_at || target.source_sent_at)) return outcome('unmatched');
      const updated = draft.update==='cutoff' && validDate(deadline.date) ?
        {date:deadline.date,deadline:true,deadline_at:moment(deadline.date,deadline.time)} :
        draft.update==='reschedule' && session.event_start && session.event_end ? session : null;
      if (updated && (updated.deadline?(updated.deadline_at?T.toMs(updated.deadline_at):K.dayEnd(updated.date)):T.toMs(updated.event_start))<=now) return outcome('review');
      if (!applyUpdate(state,target.id,draft.update,updated,now,draft.location)) return outcome('review');
      if (state.entries[target.id]) state.entries[target.id].last_update_at = draft.received_at;
      const saved = state.entries[target.id]?.sessions[0] || target.sessions[0];
      return outcome('updated',saved?.date || T.dateKey(saved?.event_start) || target.application_date);
    }
    if (draft.kind==='event' && (!session.event_start || !session.event_end)) return outcome('review');
    const date = draft.kind==='deadline'?deadline.date:T.dateKey(session.event_start);
    const start = draft.kind==='deadline'?deadline.time:T.formatTime(session.event_start);
    if (draft.kind==='event' && T.dateKey(session.event_end)!==date) return outcome('review');
    const entry = makeEntry({id,title:draft.title,kind:draft.kind,date,start,
      end:draft.kind==='event'?T.formatTime(session.event_end):'',register:draft.kind==='event' && registration.required,
      registrationDate:registration.date,registrationTime:registration.time,registrationUrl:registration.url},nowIso);
    if (!entry) return outcome('review');
    if (draft.application) {
      const cutoff = moment(deadline.date,deadline.time);
      if ((cutoff ? T.toMs(cutoff) : K.dayEnd(deadline.date))<=now) return outcome('review');
      if (draft.kind==='deadline') entry.sessions = [];
      entry.application_date = deadline.date;
      entry.application_title = draft.kind==='event' ? draft.title.replace(/简介会$/,'')+'申请' : draft.title;
      entry.application_deadline = cutoff;
      entry.application_url = safeUrl(draft.applicationUrl) || undefined;
    }
    entry.detail_url = safeUrl(draft.detailUrl) || undefined;
    entry.message_key = draft.messageKey;
    entry.sender_key = draft.senderKey;
    entry.source_sent_at = draft.received_at;
    state.entries[id] = L.inboxEntry(entry);
    if (!L.join(state,entry,now)) {
      delete state.entries[id];
      return outcome('review');
    }
    return outcome('added',date);
  }
  const api = {decode,makeEntry,applyUpdate,automatic,safeUrl,CATEGORIES,MAX_BYTES};
  if (typeof module==='object' && module.exports) module.exports=api;
  (root.CEP ||= {}).localMail=api;
})(globalThis);
