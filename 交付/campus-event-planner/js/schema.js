/* 统一输出格式校验：预设结果、规则解析、Gemini 的结果都必须先通过这里，才会显示给用户。 */
(function (root, factory) {
  var T = (root.CEP && root.CEP.time) || (typeof require === 'function' ? require('./time.js') : null);
  var mod = factory(T);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CEP = root.CEP || {};
  root.CEP.schema = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (T) {
  'use strict';

  var DATE_FIELDS = ['registration_start', 'registration_deadline', 'event_start', 'event_end'];
  var TEXT_FIELDS = ['title', 'description', 'location', 'online_url', 'registration_url', 'organizer'];
  var FIELDS = ['is_event'].concat(TEXT_FIELDS.slice(0, 2), DATE_FIELDS, TEXT_FIELDS.slice(2));
  var LIST_FIELDS = ['uncertain_fields', 'missing_fields'];

  /** 校验并规范化。返回 {ok, errors, value}；value 只包含允许的字段。 */
  function validate(obj) {
    var errors = [];
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['结果不是 JSON 对象'], value: null };
    var v = {};
    if (typeof obj.is_event !== 'boolean') errors.push('is_event 必须是 true 或 false');
    v.is_event = obj.is_event === true;

    TEXT_FIELDS.forEach(function (f) {
      var x = obj[f];
      if (x === undefined || x === null || x === '') { v[f] = null; return; }
      if (typeof x !== 'string') { errors.push(f + ' 必须是文字或 null'); v[f] = null; return; }
      v[f] = x.trim().slice(0, 500);
    });
    ['online_url', 'registration_url'].forEach(function (f) {
      if (v[f] && !/^https?:\/\/\S+$/i.test(v[f])) { errors.push(f + ' 不是有效的 http(s) 链接'); v[f] = null; }
    });

    DATE_FIELDS.forEach(function (f) {
      var x = obj[f];
      if (x === undefined || x === null || x === '') { v[f] = null; return; }
      if (!T.isValidIso(x)) { errors.push(f + ' 必须是带时区的完整日期时间（例如 2026-12-08T14:00:00+08:00）或 null，收到：' + String(x).slice(0, 40)); v[f] = null; return; }
      v[f] = T.normalizeIso(x);
    });
    if (v.event_start && v.event_end && T.toMs(v.event_end) <= T.toMs(v.event_start)) errors.push('event_end 必须晚于 event_start');

    LIST_FIELDS.forEach(function (f) {
      var x = obj[f] === undefined || obj[f] === null ? [] : obj[f];
      if (!Array.isArray(x)) { errors.push(f + ' 必须是数组'); x = []; }
      v[f] = x.filter(function (k) { return FIELDS.indexOf(k) >= 0; });
    });
    v.source_excerpt = typeof obj.source_excerpt === 'string' ? obj.source_excerpt.slice(0, 2000) : '';
    v.analysis_note = typeof obj.analysis_note === 'string' ? obj.analysis_note.slice(0, 1000) : '';

    v.field_sources = {};
    if (obj.field_sources && typeof obj.field_sources === 'object') {
      Object.keys(obj.field_sources).forEach(function (k) {
        if (FIELDS.indexOf(k) >= 0 && typeof obj.field_sources[k] === 'string') v.field_sources[k] = obj.field_sources[k].slice(0, 500);
      });
    }
    v.field_hints = {};
    if (obj.field_hints && typeof obj.field_hints === 'object') {
      DATE_FIELDS.forEach(function (k) {
        var h = obj.field_hints[k];
        if (h && typeof h.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.date)) v.field_hints[k] = { date: h.date };
      });
    }
    v.issues = [];
    if (Array.isArray(obj.issues)) {
      obj.issues.forEach(function (it) {
        if (it && typeof it.message === 'string' && (FIELDS.indexOf(it.field) >= 0)) {
          v.issues.push({ field: it.field, code: typeof it.code === 'string' ? it.code : 'uncertain', message: it.message.slice(0, 400) });
        }
      });
    }
    // 每个待确认字段都必须有一句说明，避免出现没有原因的“待确认”
    v.uncertain_fields.forEach(function (f) {
      if (!v.issues.some(function (it) { return it.field === f; })) {
        v.issues.push({ field: f, code: 'uncertain', message: '分析结果对这一项没有把握，请对照原文确认。' });
      }
    });
    // 待确认的日期不能以确定值出现：保留值供参考，但仍由用户确认
    return { ok: errors.length === 0, errors: errors, value: v };
  }

  return { validate: validate, FIELDS: FIELDS, DATE_FIELDS: DATE_FIELDS, TEXT_FIELDS: TEXT_FIELDS };
});
