/* 冲突检测：只检测明确的时间重叠
 *   活动开始 < 课程结束 且 活动结束 > 课程开始
 * 状态：none 无冲突 / conflict 明确冲突 / unknown 无法判断 / pending 待确认
 * 不推断交通时间或地点距离。 */
(function (root, factory) {
  var T = (root.CEP && root.CEP.time) || (typeof require === 'function' ? require('./time.js') : null);
  var mod = factory(T);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CEP = root.CEP || {};
  root.CEP.conflict = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (T) {
  'use strict';

  var LABELS = { none: '无冲突', conflict: '明确冲突', unknown: '无法判断', pending: '待确认' };
  var ICONS = { none: '✓', conflict: '⚠', unknown: '?', pending: '…' };

  /** 课程在某一天（YYYY-MM-DD）是否上课 */
  function courseOnDay(course, key) {
    if (course.date) return course.date === key;
    if ((course.from && key < course.from) || (course.through && key > course.through)) return false;
    return Number(course.weekday) === T.weekdayOfKey(key);
  }

  function courseInterval(course, key) {
    return { start: T.toMs(T.keyTimeToIso(key, course.start_time)), end: T.toMs(T.keyTimeToIso(key, course.end_time)) };
  }

  /** 找出 [startIso, endIso) 与课程的所有重叠 */
  function overlaps(startIso, endIso, courses) {
    var s = T.toMs(startIso), e = T.toMs(endIso), out = [];
    var key = T.dateKey(startIso), lastKey = T.dateKey(new Date(e - 1).toISOString());
    for (var guard = 0; guard < 62; guard++) {
      courses.forEach(function (c) {
        if (!courseOnDay(c, key)) return;
        var ci = courseInterval(c, key);
        if (s < ci.end && e > ci.start) {
          out.push({ course: c, date: key, overlap_start: Math.max(s, ci.start), overlap_end: Math.min(e, ci.end) });
        }
      });
      if (key === lastKey) break;
      key = T.addDays(key, 1);
    }
    return out;
  }

  function fmtMs(ms) { return T.formatTime(T.normalizeIso(new Date(ms).toISOString())); }

  /**
   * @param {object} ev 活动（使用 event_start / event_end / confirmation_status）
   * @param {Array} courses
   * @param {{ignoreReview?: boolean}} [opts] ignoreReview：确认页预览时只看时间本身
   */
  function evaluate(ev, courses, opts) {
    opts = opts || {};
    var res = { status: 'none', label: '', icon: '', conflicts: [], reason: '' };
    function done(status, reason) {
      res.status = status; res.label = LABELS[status]; res.icon = ICONS[status]; res.reason = reason; return res;
    }
    if (!ev.event_start) return done(ev.confirmation_status === 'needs_review' && !opts.ignoreReview ? 'pending' : 'unknown', '缺少活动开始时间，无法判断是否与课程冲突。');
    if (!courses || !courses.length) return done('unknown', '尚未载入课程表，无法比较。');

    if (!ev.event_end) {
      // 没有结束时间：只能知道“开始时是否已在上课”
      var s = T.toMs(ev.event_start);
      var at = overlaps(ev.event_start, T.normalizeIso(new Date(s + 60000).toISOString()), courses);
      if (at.length) {
        res.conflicts = at;
        return done(ev.confirmation_status === 'needs_review' && !opts.ignoreReview ? 'pending' : 'unknown', '活动没有结束时间，无法完整判断冲突。活动开始时（' + T.formatTime(ev.event_start) + '）你正在上《' + at[0].course.title + '》。');
      }
      var later = overlaps(ev.event_start, T.normalizeIso(new Date(s + 12 * 3600000).toISOString()), courses)[0];
      return done(ev.confirmation_status === 'needs_review' && !opts.ignoreReview ? 'pending' : 'unknown',
        '活动没有结束时间，无法完整判断冲突。' + (later ? '注意：同日 ' + fmtMs(later.overlap_start) + ' 起有《' + later.course.title + '》，若活动持续到那时就会冲突。' : '请补充结束时间。'));
    }

    var list = overlaps(ev.event_start, ev.event_end, courses);
    res.conflicts = list;
    if (ev.confirmation_status === 'needs_review' && !opts.ignoreReview) {
      return done('pending', '活动资料尚待确认；' + (list.length ? '按目前资料会与课程冲突。' : '按目前资料没有与课程重叠。'));
    }
    if (list.length) {
      return done('conflict', list.map(function (x) {
        return '与《' + x.course.title + '》（' + T.formatDateKey(x.date) + ' ' + x.course.start_time + '–' + x.course.end_time + '）重叠 '
          + fmtMs(x.overlap_start) + '–' + fmtMs(x.overlap_end);
      }).join('；') + '。');
    }
    return done('none', '活动时间与课程表中的课程没有重叠（只比较时间，未计算交通时间）。');
  }

  return { evaluate: evaluate, overlaps: overlaps, courseOnDay: courseOnDay, LABELS: LABELS, ICONS: ICONS };
});
