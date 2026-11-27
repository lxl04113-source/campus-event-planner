/* 规则解析器：用关键词和日期/时间格式，从中英繁混合邮件中提取活动资料。
 * 原则：只提取原文中明确出现的信息；相对日期、缺年份、缺时间、多个候选日期等情况
 * 一律标记为“待确认”，不替用户猜测。输出统一格式（见 docs/邮件分析输出格式说明.md）。 */
(function (root, factory) {
  var T = (root.CEP && root.CEP.time) || (typeof require === 'function' ? require('./time.js') : null);
  var mod = factory(T);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CEP = root.CEP || {};
  root.CEP.parser = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (T) {
  'use strict';

  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?![a-z])';
  var SEP_RE = /^\s*(?:–|—|-|－|~|～|to|至|到|until|till)\s*$/i;
  var TBC_RE = /to be (?:confirmed|announced)|\btbc\b|\btba\b|待定|稍[後后]公[布佈]|另行通知|待公[布佈]/i;
  var RELATIVE_RE = /\b(?:next|this|coming)\s+(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b|\b(?:next|this) week(?:end)?\b|\btomorrow\b|\btonight\b|\btoday\b|[下本今這这][個个]?(?:星期|[周週]|禮拜|礼拜)[一二三四五六日天]?|明天|[後后]天|今天|今晚|明晚/i;
  var RE_DEADLINE = /deadline|\bdue\b|on or before|no later than|\bclos(?:e|es|ing)\b|(?:regist\w*|apply|sign[\s-]?up|submit\w*|enrol\w*|rsvp)\s+(?:by|before)\b|截止|[于於][^。\n]{0,30}前|或之前|之前/i;
  var RE_REGSTART = /\bopens?\b|open from|starts? accepting|(?:registration|application)s? (?:starts?|begins?)|(?:报名|報名|申请|申請)(?:开始|開始|开放|開放)|(?:开始|開始|开放|開放|接受)(?:报名|報名|申请|申請)/i;
  var POS_RE = /talk|lecture|seminar|workshop|forum|briefing|session|audition|competition|volunteer|fair\b|concert|performance|camp\b|tour\b|ceremony|webinar|exhibition|讲座|講座|工作坊|研[讨討]|[论論][坛壇]|[简簡]介[会會]|分享[会會]|比[赛賽]|[义義]工|活[动動]|招募|音[乐樂][会會]|展[览覽]|迎新|典[礼禮]|[报報]名|register|registration|sign[\s-]?up|rsvp|apply|application|join us|invite/gi;
  var NEG_RE = /maintenance|outage|[维維][护護]|no action is required|[无無]須採取|无须采取|password|密[码碼]|invoice|[账帳]單|账单|receipt|unsubscribe|newsletter/gi;
  var WD_EN = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  var WD_CN = { '日': 0, '天': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 };

  var FIELD_LABELS = {
    is_event: '是否活动', title: '活动名称', description: '活动简介',
    registration_start: '报名开始时间', registration_deadline: '报名截止时间',
    event_start: '活动开始时间', event_end: '活动结束时间', location: '地点',
    online_url: '线上会议链接', registration_url: '报名链接', organizer: '主办单位'
  };

  /* ---------- 词法：日期 ---------- */
  function collect(re, text, build, out) {
    re.lastIndex = 0;
    var m;
    while ((m = re.exec(text))) {
      var item = build(m);
      if (item) { item.index = m.index; item.end = m.index + m[0].length; item.text = m[0]; out.push(item); }
      if (m[0].length === 0) re.lastIndex++;
    }
  }

  function dropOverlaps(list) {
    list.sort(function (a, b) { return a.index - b.index || (b.end - b.index) - (a.end - a.index); });
    var out = [], lastEnd = -1;
    list.forEach(function (x) { if (x.index >= lastEnd) { out.push(x); lastEnd = x.end; } });
    return out;
  }

  function plausible(y, m, d) { return T.isValidDate(y || 2024, m, d); }

  function findDates(line) {
    var out = [];
    collect(/(\d{4})\s*[-\/.]\s*(\d{1,2})\s*[-\/.]\s*(\d{1,2})(?!\d)/g, line, function (m) {
      var y = +m[1], mo = +m[2], d = +m[3];
      return plausible(y, mo, d) ? { y: y, m: mo, d: d } : null;
    }, out);
    collect(/(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号號]/g, line, function (m) {
      var y = m[1] ? +m[1] : null, mo = +m[2], d = +m[3];
      return plausible(y, mo, d) ? { y: y, m: mo, d: d } : null;
    }, out);
    collect(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+' + MON + '\\.?(?:,?\\s*(\\d{4}))?', 'gi'), line, function (m) {
      var mo = MONTHS[m[2].slice(0, 3).toLowerCase()], d = +m[1], y = m[3] ? +m[3] : null;
      return plausible(y, mo, d) ? { y: y, m: mo, d: d } : null;
    }, out);
    collect(new RegExp('\\b' + MON + '\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?', 'gi'), line, function (m) {
      var mo = MONTHS[m[1].slice(0, 3).toLowerCase()], d = +m[2], y = m[3] ? +m[3] : null;
      return plausible(y, mo, d) ? { y: y, m: mo, d: d } : null;
    }, out);
    collect(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, line, function (m) {
      var a = +m[1], b = +m[2], y = +m[3];
      if (a > 12 && plausible(y, b, a)) return { y: y, m: b, d: a };
      if (b > 12 && plausible(y, a, b)) return { y: y, m: a, d: b };
      if (a === b && plausible(y, a, b)) return { y: y, m: a, d: b };
      if (plausible(y, b, a)) return { y: y, m: b, d: a, ambiguous: true, alt: { y: y, m: a, d: b } };
      return null;
    }, out);
    return dropOverlaps(out);
  }

  /* ---------- 词法：时间 ---------- */
  function cnPeriod(p, h) {
    if (!p) return h;
    if (/下午|晚上|傍晚|^晚$/.test(p)) return h < 12 ? h + 12 : h;
    if (p === '中午') return h < 11 ? h + 12 : h;
    if (p === '凌晨') return h === 12 ? 0 : h;
    return h; // 上午 / 早上
  }

  function findTimes(line) {
    var out = [];
    collect(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/gi, line, function (m) {
      var h = +m[1], mi = m[2] ? +m[2] : 0, pm = /p/i.test(m[3]);
      if (h < 1 || h > 12 || mi > 59) return null;
      if (pm && h < 12) h += 12;
      if (!pm && h === 12) h = 0;
      return { h: h, m: mi, explicit: true };
    }, out);
    collect(/(?:\b(12)(?:[:.](00))?\s*)?\b(noon|midnight)\b/gi, line, function (m) {
      return /noon/i.test(m[3]) ? { h: 12, m: 0, explicit: true } : { h: 23, m: 59, explicit: true, midnight: true };
    }, out);
    collect(/(?:(上午|早上|中午|下午|晚上|傍晚|凌晨|晚)\s*)?(\d{1,2})\s*(?:[:：]\s*(\d{2})|[时時点點](?:\s*(\d{1,2})\s*分|\s*(半))?)/g, line, function (m) {
      var h = +m[2], mi = m[3] ? +m[3] : (m[4] ? +m[4] : (m[5] ? 30 : 0));
      if (h > 23 || mi > 59) return null;
      return { h: cnPeriod(m[1], h), m: mi, explicit: !!m[1] || h > 12 || h === 0 };
    }, out);
    // “4 – 6 pm” 中前面不带 am/pm 的小时
    collect(/\b(\d{1,2})\s*(?=(?:–|—|-|~|to)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:a\.?m|p\.?m))/gi, line, function (m) {
      var h = +m[1];
      return h >= 1 && h <= 12 ? { h: h, m: 0, explicit: false } : null;
    }, out);
    var times = dropOverlaps(out);
    // 识别时间范围，并让前一个时间继承后一个时间的上午/下午
    var ranges = [];
    for (var i = 0; i + 1 < times.length; i++) {
      var a = times[i], b = times[i + 1];
      if (SEP_RE.test(line.slice(a.end, b.index))) {
        if (!a.explicit && a.h < 12 && b.h >= 12 && a.h + 12 <= b.h) a.h += 12;
        ranges.push({ start: a, end: b });
        i++;
      }
    }
    return { times: times, ranges: ranges };
  }

  function findWeekdays(line) {
    var set = {};
    var reEn = /(?:\b(next|this|coming)\s+)?\b(mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b\.?/gi, m;
    while ((m = reEn.exec(line))) if (!m[1]) set[WD_EN[m[2].slice(0, 3).toLowerCase()]] = true;
    var reCn = /([下本今這这][個个]?)?(?:星期|[周週]|禮拜|礼拜)([一二三四五六日天])/g;
    while ((m = reCn.exec(line))) if (!m[1]) set[WD_CN[m[2]]] = true;
    return Object.keys(set).map(Number);
  }

  /* ---------- 分析 ---------- */
  function lineKind(text) {
    var dl = RE_DEADLINE.test(text), rs = RE_REGSTART.test(text);
    if (dl && rs) return 'regrange';
    if (dl) return 'deadline';
    if (rs) return 'regstart';
    return 'event';
  }

  function cleanSubject(s) {
    var t = String(s || '').trim();
    var prev;
    do {
      prev = t;
      t = t.replace(/^(?:re|fw|fwd|回复|回覆|轉寄|转发)\s*[:：]\s*/i, '')
        .replace(/^\[[^\]]{1,30}\]\s*/, '').replace(/^【[^】]{1,30}】\s*/, '');
    } while (t !== prev);
    return t;
  }

  function labelValue(line, labelRe) {
    var m = labelRe.exec(line);
    return m ? m[1].trim() : null;
  }

  var LOC_RE = /^\s*(?:[-•*]\s*)?(?:new venue|venue|location|place|meeting point|新地[点點]|地[点點]|[场場]地|集合地[点點])[^:：\n]{0,15}[:：]\s*(.+)$/i;
  var ORG_RE = /^\s*(?:[-•*]\s*)?(?:organi[sz](?:er|ers|ed by)|主[办辦](?:[单單]位)?|合[办辦])[^:：\n]{0,20}[:：]\s*(.+)$/i;
  var TITLE_RE = /^\s*(?:topic|title|event|活[动動]名[称稱]|主[题題]|[题題]目)[^:：\n]{0,10}[:：]\s*(.+)$/i;
  var GREETING_RE = /^(?:dear|hi|hello|各位|親愛|亲爱|致)/i;
  var URL_RE = /https?:\/\/[^\s<>"'（）()，。、]+/gi;

  function addIssue(r, field, code, message) {
    r.issues.push({ field: field, code: code, message: message });
    if (field !== 'is_event' && r.uncertain_fields.indexOf(field) < 0) r.uncertain_fields.push(field);
  }

  function describeDate(k) { return T.formatDateKey(k, true); }

  /**
   * @param {{subject?:string, body:string, received_at?:string}} input
   * @param {{referenceIso?:string}} [opts]
   */
  function analyze(input, opts) {
    opts = opts || {};
    var subject = String(input.subject || '').trim();
    var body = String(input.body || '');
    var refIso = input.received_at || opts.referenceIso || T.nowIso();
    var refKey = T.dateKey(refIso);
    var refYear = +refKey.slice(0, 4);

    var raw = (subject ? [subject] : []).concat(body.split(/\r?\n/));
    var lines = raw.map(function (text, i) {
      var t = findTimes(text);
      return { i: i, text: text.trim(), isSubject: !!subject && i === 0, dates: findDates(text),
        times: t.times, ranges: t.ranges, kind: lineKind(text), tbc: TBC_RE.test(text),
        relative: RELATIVE_RE.test(text), weekdays: findWeekdays(text) };
    }).filter(function (l) { return l.text.length > 0; });

    var r = {
      is_event: false, title: null, description: null,
      registration_start: null, registration_deadline: null, event_start: null, event_end: null,
      location: null, online_url: null, registration_url: null, organizer: null,
      source_excerpt: '', uncertain_fields: [], missing_fields: [], analysis_note: '',
      issues: [], field_sources: {}, field_hints: {}, notes: []
    };

    /* 年份补全：优先使用同一封邮件中出现过的年份；若全无年份，按收件日期推算并标记待确认 */
    var years = {};
    lines.forEach(function (l) { l.dates.forEach(function (d) { if (d.y) years[d.y] = (years[d.y] || 0) + 1; }); });
    var yearList = Object.keys(years).map(Number).sort(function (a, b) { return years[b] - years[a]; });
    var yearMissingFields = {};
    lines.forEach(function (l) {
      l.dates.forEach(function (d) {
        if (d.y) { d.key = d.y + '-' + T.pad(d.m) + '-' + T.pad(d.d); return; }
        if (yearList.length) { d.y = yearList[0]; d.yearFrom = 'email'; }
        else {
          d.y = refYear;
          var k0 = d.y + '-' + T.pad(d.m) + '-' + T.pad(d.d);
          if (T.toMs(T.keyTimeToIso(k0, '00:00')) < T.toMs(T.keyTimeToIso(refKey, '00:00')) - 60 * 86400000) d.y += 1;
          d.yearFrom = 'reference';
        }
        if (!T.isValidDate(d.y, d.m, d.d)) d.y += 1; // 2月29日
        d.key = d.y + '-' + T.pad(d.m) + '-' + T.pad(d.d);
      });
    });

    function distinctKeys(list) {
      var seen = {}, out = [];
      list.forEach(function (d) { if (!seen[d.key]) { seen[d.key] = true; out.push(d); } });
      return out;
    }

    function checkDate(field, line, d) {
      if (d.yearFrom === 'reference') yearMissingFields[field] = d.key;
      if (d.yearFrom === 'email') r.notes.push(FIELD_LABELS[field] + '的原文没有写年份，按同一邮件中的年份 ' + d.y + ' 理解。');
      if (d.ambiguous) {
        addIssue(r, field, 'ambiguous_format', '“' + d.text + '”可以读成 ' + describeDate(d.key) + '，也可以读成 '
          + describeDate(d.alt.y + '-' + T.pad(d.alt.m) + '-' + T.pad(d.alt.d)) + '。日期格式不明确，请按原文核对。');
      }
      var wds = line.weekdays;
      if (wds.length === 1 && distinctKeys(line.dates).length === 1 && T.weekdayOfKey(d.key) !== wds[0]) {
        addIssue(r, field, 'weekday_mismatch', '原文写的是' + T.WD_ZH[wds[0]] + '，但 ' + describeDate(d.key) + ' 实际是' + T.WD_ZH[T.weekdayOfKey(d.key)] + '。日期和星期对不上，请核实。');
      }
    }

    /* ---------- 活动时间 ---------- */
    var eventLines = lines.filter(function (l) { return l.kind === 'event' && l.dates.length && !l.isSubject; });
    if (!eventLines.length) eventLines = lines.filter(function (l) { return l.kind === 'event' && l.dates.length; });
    var excerpt = [];

    if (eventLines.length) {
      var allEventDates = distinctKeys([].concat.apply([], eventLines.map(function (l) { return l.dates; })));
      var line = eventLines[0];
      var lineDates = distinctKeys(line.dates);
      var startDate = lineDates[0], endDate = lineDates.length === 2 ? lineDates[1] : null;
      var multiDay = !!endDate && SEP_RE.test(line.text.slice(line.text.indexOf(lineDates[0].text) + lineDates[0].text.length, line.text.indexOf(lineDates[1].text)));
      if (!multiDay) endDate = null;
      var used = multiDay ? 2 : 1;
      if (allEventDates.length > used) {
        addIssue(r, 'event_start', 'multiple_dates', '邮件中找到多个可能的活动日期：' + allEventDates.map(function (d) { return describeDate(d.key); }).join('、')
          + '。系统暂按第一个（' + describeDate(startDate.key) + '）预填，请确认哪一个才是活动日期。');
      }
      checkDate('event_start', line, startDate);
      excerpt.push(line);
      r.field_sources.event_start = line.text;

      // 找时间：同一行优先，其次是附近（前后 3 行）没有日期的活动行
      var timeLine = null;
      if (line.times.length) timeLine = line;
      else {
        for (var dist = 1; dist <= 3 && !timeLine; dist++) {
          [line.i + dist, line.i - dist].forEach(function (idx) {
            if (timeLine) return;
            var cand = lines.filter(function (l) { return l.i === idx; })[0];
            if (cand && cand.kind === 'event' && !cand.dates.length && (cand.times.length || cand.tbc)) timeLine = cand;
          });
        }
      }
      var tbc = line.tbc || (timeLine && timeLine.tbc);
      if (timeLine && timeLine !== line) { excerpt.push(timeLine); r.field_sources.event_start += ' / ' + timeLine.text; }
      var hasTimes = timeLine && timeLine.times.length && !(timeLine.tbc && !timeLine.times.length);

      if (hasTimes && !tbc) {
        var rg = timeLine.ranges[0];
        var st = rg ? rg.start : timeLine.times[0];
        r.event_start = T.makeIso(startDate.y, startDate.m, startDate.d, st.h, st.m);
        if (rg) {
          var ed = endDate || startDate;
          var en = rg.end;
          var endIso = T.makeIso(ed.y, ed.m, ed.d, en.h, en.m);
          if (T.toMs(endIso) <= T.toMs(r.event_start)) {
            addIssue(r, 'event_end', 'end_before_start', '找到的结束时间（' + T.formatTime(endIso) + '）早于开始时间，可能跨日或原文有误，请确认结束时间。');
            r.field_hints.event_end = { date: ed.key };
          } else {
            r.event_end = endIso;
            r.field_sources.event_end = timeLine.text;
          }
        } else {
          // 通知开头可能只提开始时间，后面的日期和时间字段才给出完整时段。
          var endings = new Map();
          if (!multiDay && timeLine.times.length === 1) {
            lines.forEach(function (dateLine, index) {
              var slot = lines[index + 1];
              if (!/^(?:date|日期)\s*[:：]/i.test(dateLine.text) || dateLine.dates.length !== 1 ||
                  dateLine.dates[0].key !== startDate.key || dateLine.dates[0].ambiguous ||
                  dateLine.weekdays.some(function (weekday) { return weekday !== T.weekdayOfKey(startDate.key); }) ||
                  !slot || !/^(?:time|时间|時間)\s*[:：]/i.test(slot.text) || slot.tbc ||
                  slot.dates.length || slot.times.length !== 2 || slot.ranges.length !== 1) return;
              var range = slot.ranges[0];
              if (range.start.h !== st.h || range.start.m !== st.m) return;
              var end = T.makeIso(startDate.y, startDate.m, startDate.d, range.end.h, range.end.m);
              if (T.toMs(end) > T.toMs(r.event_start)) endings.set(end, [dateLine, slot]);
            });
          }
          if (endings.size === 1) {
            var matched = endings.entries().next().value;
            r.event_end = matched[0];
            r.field_sources.event_end = matched[1].map(function (field) { return field.text; }).join(' / ');
            excerpt.push.apply(excerpt, matched[1]);
          } else {
            r.field_hints.event_end = { date: (endDate || startDate).key };
            addIssue(r, 'event_end', 'end_missing', '未找到与开始时间相符的唯一结束时间，请按原文确认。');
          }
        }
        if (timeLine.times.length > 2 && !rg) {
          addIssue(r, 'event_start', 'multiple_times', '同一段文字中有多个时间，系统暂取第一个，请核对。');
        }
      } else {
        r.field_hints.event_start = { date: startDate.key };
        r.field_hints.event_end = { date: (endDate || startDate).key };
        addIssue(r, 'event_start', 'time_missing', (tbc ? '邮件说明活动时间“待定”。' : '邮件只找到活动日期，没有具体开始时间。')
          + '日期已预填为 ' + describeDate(startDate.key) + '，请补上开始时间。');
        addIssue(r, 'event_end', 'end_missing', '没有结束时间，无法完整判断是否与课程冲突。');
      }
      if (multiDay && !r.event_end && !r.field_hints.event_end) r.field_hints.event_end = { date: endDate.key };
    } else {
      var relLine = lines.filter(function (l) { return l.kind === 'event' && l.relative; })[0];
      if (relLine) {
        addIssue(r, 'event_start', 'relative_date', '邮件用“' + (RELATIVE_RE.exec(relLine.text) || [''])[0] + '”这类相对说法表示活动日期，无法确定具体是哪一天，请按原文填写。');
        r.field_sources.event_start = relLine.text;
        excerpt.push(relLine);
      }
    }

    /* ---------- 报名开始 / 截止 ---------- */
    function regField(field, kinds, pick) {
      var ls = lines.filter(function (l) { return kinds.indexOf(l.kind) >= 0; });
      var withDate = ls.filter(function (l) { return l.dates.length; });
      if (!withDate.length) {
        var rel = ls.filter(function (l) { return l.relative; })[0];
        if (rel) {
          addIssue(r, field, 'relative_date', '原文“' + rel.text + '”使用相对日期（如“下星期五 / next Friday”），可能指不同的日子，请按原文或向主办方核实后填写。');
          r.field_sources[field] = rel.text;
          excerpt.push(rel);
        }
        return;
      }
      var cands = distinctKeys([].concat.apply([], withDate.map(function (l) {
        var ds = distinctKeys(l.dates);
        if (l.kind === 'regrange') ds = field === 'registration_start' ? ds.slice(0, 1) : ds.slice(-1);
        return ds.map(function (d) { d.line = l; return d; });
      })));
      var d = cands[0];
      if (cands.length > 1) {
        addIssue(r, field, 'multiple_dates', '找到多个可能的' + FIELD_LABELS[field] + '：' + cands.map(function (c) { return describeDate(c.key); }).join('、') + '，系统暂取第一个，请确认。');
      }
      var l = d.line;
      checkDate(field, l, d);
      excerpt.push(l);
      r.field_sources[field] = l.text;
      var ts = l.times;
      var t = ts.length ? (l.kind === 'regrange' ? (pick === 'last' ? ts[ts.length - 1] : ts[0]) : ts[0]) : null;
      if (t) {
        r[field] = T.makeIso(d.y, d.m, d.d, t.h, t.m);
        if (t.midnight) addIssue(r, field, 'midnight', '原文写“midnight（午夜）”，系统按当天 23:59 理解，请确认不是指前一天或后一天。');
      } else {
        r.field_hints[field] = { date: d.key };
        addIssue(r, field, 'time_missing', '只找到日期 ' + describeDate(d.key) + '，原文没有写具体时间。请按原文确认时间，系统不会自行假设。');
      }
    }
    regField('registration_start', ['regstart', 'regrange'], 'first');
    regField('registration_deadline', ['deadline', 'regrange'], 'last');

    Object.keys(yearMissingFields).forEach(function (f) {
      if (!r[f] && !r.field_hints[f]) return;
      addIssue(r, f, 'year_missing', '原文没有写年份，系统按收件日期推算为 ' + yearMissingFields[f].slice(0, 4) + ' 年，请确认。');
    });

    /* ---------- 其他字段 ---------- */
    var bodyLines = lines.filter(function (l) { return !l.isSubject; });
    bodyLines.some(function (l) { var v = labelValue(l.text, LOC_RE); if (v) { r.location = v; r.field_sources.location = l.text; } return !!v; });
    bodyLines.some(function (l) { var v = labelValue(l.text, ORG_RE); if (v) { r.organizer = v; r.field_sources.organizer = l.text; } return !!v; });

    var unknownUrls = [];
    lines.forEach(function (l, idx) {
      var m; URL_RE.lastIndex = 0;
      while ((m = URL_RE.exec(l.text))) {
        var url = m[0].replace(/[.,;:!?)\]）】。，；：]+$/, '');
        var ctx = l.text + ' ' + ((lines[idx - 1] && lines[idx - 1].text) || '');
        if (/zoom\.us|teams\.microsoft|meet\.google|webex/i.test(url) || (/zoom|teams|webinar|online|線上|线上|直播/i.test(l.text) && !/regist|form|apply|sign|報名|报名|申[請请]|表格/i.test(url + l.text))) {
          if (!r.online_url) { r.online_url = url; r.field_sources.online_url = l.text; }
        } else if (/regist|form|apply|sign|rsvp|報名|报名|申[請请]|表格/i.test(url + ' ' + ctx)) {
          if (!r.registration_url) { r.registration_url = url; r.field_sources.registration_url = l.text; }
        } else unknownUrls.push({ url: url, line: l });
      }
    });
    if (!r.registration_url && unknownUrls.length) {
      r.registration_url = unknownUrls[0].url;
      r.field_sources.registration_url = unknownUrls[0].line.text;
      addIssue(r, 'registration_url', 'url_unclear', '邮件中有链接，但无法确定它是不是报名链接，请确认。');
    }

    var titleLine = bodyLines.filter(function (l) { return TITLE_RE.test(l.text); })[0];
    if (subject) { r.title = cleanSubject(subject); r.field_sources.title = subject; }
    else if (titleLine) { r.title = labelValue(titleLine.text, TITLE_RE); r.field_sources.title = titleLine.text; }
    else {
      var first = bodyLines.filter(function (l) { return !GREETING_RE.test(l.text) && l.text.length > 3; })[0];
      if (first) {
        r.title = first.text.length > 60 ? first.text.slice(0, 60) + '…' : first.text;
        r.field_sources.title = first.text;
        addIssue(r, 'title', 'title_guess', '邮件没有主题，活动名称取自正文第一句，请修改成简短的名称。');
      }
    }
    var descLine = bodyLines.filter(function (l) {
      return !GREETING_RE.test(l.text) && l.text.length >= 15 && !/^[^:：]{0,24}[:：]/.test(l.text) && !l.dates.length && !/https?:\/\//.test(l.text);
    })[0];
    if (descLine) r.description = descLine.text.length > 140 ? descLine.text.slice(0, 140) + '…' : descLine.text;

    /* ---------- 是否活动 ---------- */
    var all = lines.map(function (l) { return l.text; }).join('\n');
    var pos = {}, neg = {};
    (all.match(POS_RE) || []).forEach(function (w) { pos[w.toLowerCase()] = true; });
    (all.match(NEG_RE) || []).forEach(function (w) { neg[w.toLowerCase()] = true; });
    var score = Object.keys(pos).length - 3 * Object.keys(neg).length;
    var hasAnyDate = lines.some(function (l) { return l.dates.length || l.relative; });
    if (score >= 2) {
      r.is_event = true;
      if (!hasAnyDate) addIssue(r, 'event_start', 'no_date', '这封邮件看起来是活动通知，但没有找到任何日期。请按原文填写活动时间，或向主办方查询。');
    } else {
      r.is_event = false;
      addIssue(r, 'is_event', Object.keys(neg).length ? 'not_event' : 'not_sure',
        Object.keys(neg).length ? '邮件内容更像一般通知（例如系统维护），不像需要报名或出席的活动。'
          : '邮件内容不足以确定是否为活动（没有找到讲座、工作坊、报名等字眼）。');
    }

    if (!r.is_event) {
      // 非活动邮件：保留已识别的值供用户参考，但不把活动字段的问题列为待确认
      r.issues = r.issues.filter(function (x) { return x.field === 'is_event'; });
      r.uncertain_fields = [];
    }

    /* ---------- 汇总 ---------- */
    var seenLine = {};
    r.source_excerpt = excerpt.filter(function (l) { if (seenLine[l.i]) return false; seenLine[l.i] = true; return true; })
      .map(function (l) { return l.text; }).join('\n');
    ['registration_start', 'registration_deadline', 'event_start', 'event_end', 'location', 'online_url', 'registration_url', 'organizer'].forEach(function (f) {
      if (!r[f] && r.uncertain_fields.indexOf(f) < 0) r.missing_fields.push(f);
    });
    if (r.is_event && r.missing_fields.indexOf('event_start') >= 0 && r.uncertain_fields.indexOf('event_start') < 0) {
      addIssue(r, 'event_start', 'no_date', '没有找到活动日期，请按原文填写。');
      r.missing_fields.splice(r.missing_fields.indexOf('event_start'), 1);
    }
    var notes = r.notes.slice();
    if (!r.is_event) notes.unshift('未确认是活动邮件。');
    else if (r.uncertain_fields.length) notes.unshift('有 ' + r.uncertain_fields.length + ' 项需要你确认。');
    else notes.unshift('规则解析没有发现明显问题，但仍请对照原文确认。');
    r.analysis_note = notes.join(' ');
    delete r.notes;
    return r;
  }

  function registrationRequirement(parsed, body) {
    if (/无需报名|無需報名|毋須報名|毋須預約|不需報名|no registration required/i.test(body))
      return {registration:'no'};
    if (/(?:回覆|回复|回復|回信|回郵|回邮)[^。！？\n]{0,45}(?:報名|报名|登記|登记)|(?:報名|报名|登記|登记)[^。！？\n]{0,45}(?:回覆|回复|回復|回信|回郵|回邮)/i.test(body) ||
      /\b(?:reply|respond)\b[^.!?\n]{0,90}\b(?:register|sign up|rsvp)\b|\b(?:register|sign up|rsvp)\b[^.!?\n]{0,90}\b(?:reply|respond)\b/i.test(body))
      return {registration:'yes',registration_method:'reply'};
    const required = parsed.registration_url || parsed.registration_deadline || parsed.registration_start ||
      parsed.field_hints?.registration_deadline?.date || parsed.field_hints?.registration_start?.date ||
      /需[要]?\s*(?:報名|报名|預約|预约)|\b(?:registration is required|must register|please register|registration required)\b/i.test(body);
    return {registration:required?'yes':'unknown'};
  }

  return { analyze: analyze, findDates: findDates, findTimes: findTimes, cleanSubject: cleanSubject,
    registrationRequirement:registrationRequirement, FIELD_LABELS: FIELD_LABELS };
});
