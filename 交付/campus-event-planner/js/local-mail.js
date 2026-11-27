(function (root) {
  'use strict';
  const {default:PostalMime} = typeof module === 'object' && module.exports ?
    require('../vendor/postal-mime') : CEPPostalMime;
  const T = root.CEP?.time || require('./time');
  const P = root.CEP?.parser || require('./parser');
  const G = root.CEP?.gemini || require('./gemini');
  const K = root.CEP?.calendar || require('./calendar');
  const L = root.CEP?.lifecycle || require('./lifecycle');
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
    return {
      category,subject,session,deadline,location:suggestion.location || '',
      kind:assignment || deadline.date ? 'deadline' : 'event',
      update:update || 'review',
      registration:{...dateValue(parsed.registration_deadline,parsed.field_hints.registration_deadline?.date),
        url:parsed.registration_url || '',required:P.registrationRequirement(parsed,body).registration==='yes'}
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
  const api = {decode,makeEntry,applyUpdate,CATEGORIES,MAX_BYTES};
  if (typeof module==='object' && module.exports) module.exports=api;
  (root.CEP ||= {}).localMail=api;
})(globalThis);
