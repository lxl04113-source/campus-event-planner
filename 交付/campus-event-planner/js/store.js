(function (root) {
  'use strict';
  const KEY = 'cep.campus-planner.v1';
  function empty() {
    return {courses: [], events: [], processed: {}, settings: {mode: 'mock'}};
  }
  function normalize(state) {
    return {
      courses: Array.isArray(state.courses) ? state.courses : [],
      events: Array.isArray(state.events) ? state.events : [],
      processed: state.processed && typeof state.processed === 'object' ? state.processed : {},
      settings: {mode: state.settings?.mode === 'gemini' ? 'gemini' : 'mock'}
    };
  }
  function create(storage) {
    return {
      load() {
        try { return normalize(JSON.parse(storage.getItem(KEY)) || empty()); }
        catch { return empty(); }
      },
      save(state) {
        try { storage.setItem(KEY, JSON.stringify(normalize(state))); return true; }
        catch { return false; }
      },
      clear() {
        try { storage.removeItem(KEY); return true; }
        catch { return false; }
      }
    };
  }
  const SCHEDULE_KEY = 'cep.campus-planner.v5';
  const LEGACY_KEYS = ['cep.campus-planner.v3','cep.campus-planner.v2'];

  function createSchedule(storage) {
    const T = root.CEP?.time || require('./time');
    const L = root.CEP?.lifecycle || require('./lifecycle');
    const D = root.CEP?.data || require('./data');
    const {STATUS} = L;
    const validStatuses = new Set(Object.values(STATUS));
    const presets = new Map(D.DEMO_EMAILS.map(mail=>[mail.id,mail]));
    const object = value=>value && typeof value==='object' && !Array.isArray(value);
    const optionalText = value=>value==null || typeof value==='string';
    const date = value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !!T.fromInputValue(value+'T00:00');
    const clockTime = value=>typeof value==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
    const id = value=>typeof value==='string' && /^[a-z0-9][\w~-]*$/i.test(value) && !(value in Object.prototype);

    function fresh(demo = true, acknowledged = false) {
      return {version:5, acknowledged, clock:'demo', courses:[],
        entries:Object.fromEntries((demo?structuredClone(D.DEMO_EMAILS):[]).map(mail=>[mail.id,L.inboxEntry(mail)]))};
    }
    function validCourse(course) {
      return object(course) && typeof course.title==='string' && course.title &&
        (course.code==null || typeof course.code==='string') && Array.isArray(course.meetings) && course.meetings.length &&
        course.meetings.every(meeting=>object(meeting) && Number.isInteger(meeting.weekday) &&
          meeting.weekday>=0 && meeting.weekday<=6 && clockTime(meeting.start_time) && clockTime(meeting.end_time) &&
          meeting.start_time<meeting.end_time && date(meeting.from) && date(meeting.through) && meeting.from<=meeting.through &&
          optionalText(meeting.location));
    }
    function validMail(entry) {
      if (!object(entry) || !id(entry.id) || typeof entry.title!=='string' || !entry.title.trim() ||
        !T.isValidIso(entry.received_at) || !Array.isArray(entry.sessions)) return false;
      const textFields = ['subject','body','location','organizer','registration','registration_method','registration_url',
        'original_file','poster_note','application_poster','application_title','date_hint','detail_url','application_url',
        'message_key','sender_key'];
      const lists = ['images','notes','review_fields'];
      const period = entry.series_period;
      return textFields.every(field=>optionalText(entry[field])) &&
        lists.every(field=>entry[field]==null ||
          (Array.isArray(entry[field]) && entry[field].every(item=>typeof item==='string'))) &&
        (period==null || (object(period) && date(period.from) && date(period.through) && period.from<=period.through)) &&
        entry.sessions.every(session=>
          object(session) && (session.deadline==null || typeof session.deadline==='boolean') &&
          (!session.deadline_at || (session.deadline && T.isValidIso(session.deadline_at) &&
            T.dateKey(session.deadline_at)===session.date)) &&
          (session.event_start ? !session.deadline && T.isValidIso(session.event_start) &&
            (!session.event_end || (T.isValidIso(session.event_end) && T.toMs(session.event_start)<T.toMs(session.event_end))) :
            date(session.date))) &&
        ['registration_start','registration_deadline','application_deadline','source_sent_at','last_update_at']
          .every(field=>!entry[field] || T.isValidIso(entry[field])) &&
        ['registration_start_date','registration_deadline_date','application_date'].every(field=>!entry[field] || date(entry[field]));
    }
    function validEntry(entry,key) {
      if (!validMail(entry) || entry.id!==key || !validStatuses.has(entry.status)) return false;
      if (!L.isJoined(entry)) return true;
      const sessions = entry.application_date ? 0 : 1;
      return id(entry.sourceId) && (!entry.seriesId || id(entry.seriesId)) && entry.sessions.length===sessions &&
        (entry.status!==STATUS.PENDING || !!L.operation(entry));
    }
    function validPreferences(state) {
      return typeof state.acknowledged==='boolean' && ['demo','device'].includes(state.clock) &&
        (state.simulated==null || T.isValidIso(state.simulated)) &&
        Array.isArray(state.courses) && state.courses.every(validCourse);
    }
    function upgradeMail(mail,preset) {
      const {archived,body,summary,field_sources,warnings,poster_note,...entry} = mail;
      if (!preset) return {...entry,body};
      const {original_file,series_period,application_title,application_poster} = preset;
      return {...entry,original_file,series_period,application_title,application_poster,
        notes:(entry.notes || []).filter(note=>note!=='海报含学生姓名与照片，原型未收录。')};
    }
    function migrate(legacy) {
      if (!object(legacy) || ![undefined,3].includes(legacy.version) || !validPreferences(legacy) ||
        typeof legacy.demo!=='boolean' || !object(legacy.saved) || !object(legacy.status) ||
        !object(legacy.checked) || !Array.isArray(legacy.pasted)) return null;
      const state = fresh(legacy.demo,legacy.acknowledged);
      state.clock = legacy.clock;
      if (legacy.simulated) state.simulated = legacy.simulated;
      state.courses = legacy.courses.map(({code,title,meetings},index)=>({id:'course-legacy-'+(index+1),code:code || '',title,meetings}));

      for (const mail of legacy.pasted) {
        if (!validMail(mail)) return null;
        state.entries[mail.id] = L.inboxEntry(upgradeMail(mail));
      }
      for (const [key,status] of Object.entries(legacy.status)) {
        if (!id(key)) return null;
        if (status==='ignored') {
          L.ignore(state,key);
        } else if (status==='joined' || status==='deleted') {
          delete state.entries[key];
        } else return null;
      }
      for (const [key,mail] of Object.entries(legacy.saved)) {
        if (!validMail(mail) || key!==mail.id) return null;
        const sourceId = mail.sourceId || mail.id;
        if (!id(sourceId)) return null;
        const source = state.entries[sourceId];
        if (source && !L.isJoined(source)) delete state.entries[sourceId];
        const preset = presets.get(sourceId);
        const {series_period,application_title,...entry} = upgradeMail(mail,preset);
        if (legacy.version===3) {
          const item = {...entry,sourceId};
          if (!item.application_date && (item.series || preset?.series)) item.seriesId = sourceId;
          if (!item.application_date) delete item.application_poster;
          insert(item,mail.archived);
        } else {
          for (const item of L.split({...entry,application_title})) insert(item,mail.archived);
        }
      }
      return Object.entries(state.entries).every(([key,entry])=>validEntry(entry,key)) ? state : null;

      function insert(entry,archived) {
        const task = L.operation(entry);
        const completed = task && (legacy.checked[entry.id+':'+task.kind] ||
          (legacy.version!==3 && legacy.checked[entry.sourceId+':'+task.kind]));
        entry.status = archived===true ? STATUS.ENDED : task && !completed ? STATUS.PENDING : STATUS.SCHEDULED;
        state.entries[entry.id] = entry;
      }
    }
    function load() {
      try {
        const current = storage.getItem(SCHEDULE_KEY);
        if (current!==null) {
          const state = JSON.parse(current);
          return object(state) && state.version===5 && validPreferences(state) &&
            state.courses.every(course=>id(course.id)) && object(state.entries) &&
            Object.entries(state.entries).every(([key,entry])=>validEntry(entry,key)) ? state : fresh();
        }
        const raw = LEGACY_KEYS.map(key=>storage.getItem(key)).find(value=>value!==null);
        return raw ? migrate(JSON.parse(raw)) || fresh() : fresh();
      } catch { return fresh(); }
    }
    function save(state) {
      try { storage.setItem(SCHEDULE_KEY,JSON.stringify(state)); return true; }
      catch { return false; }
    }
    function clear(state) {
      if (!save(state)) return false;
      try {
        for (const key of [...LEGACY_KEYS,KEY]) storage.removeItem(key);
        return true;
      } catch { return false; }
    }
    return {fresh,load,save,clear};
  }
  const api = {create, empty, createSchedule, SCHEDULE_KEY};
  if (typeof module === 'object' && module.exports) module.exports = api;
  (root.CEP ||= {}).store = api;
})(globalThis);
