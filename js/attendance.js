(function (root) {
  "use strict";

  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function cleanName(value) {
    return String(value == null ? "" : value).trim().replace(/\s+/g, " ");
  }

  function splitNames(text) {
    var seen = Object.create(null);
    var names = [];
    String(text || "")
      .split(/[\n,，、;；]+/)
      .forEach(function (part) {
        var name = cleanName(part);
        if (!name || seen[name]) return;
        seen[name] = true;
        names.push(name);
      });
    return names;
  }

  function uniqueNames(list) {
    return splitNames(Array.isArray(list) ? list.join("\n") : "");
  }

  function datesInRange(records, from, to) {
    return Object.keys(records || {})
      .filter(function (date) {
        if (!DATE_RE.test(date)) return false;
        if (from && date < from) return false;
        if (to && date > to) return false;
        return true;
      })
      .sort();
  }

  function analyzeFrequency(records, staff, range) {
    var from = range && range.from ? range.from : "";
    var to = range && range.to ? range.to : "";
    var dates = datesInRange(records, from, to);
    var counts = Object.create(null);
    var lastSeen = Object.create(null);
    var dateSets = Object.create(null);
    var daily = [];
    var headcountSum = 0;

    dates.forEach(function (date) {
      var names = uniqueNames(records[date]);
      daily.push({ date: date, count: names.length, names: names });
      headcountSum += names.length;
      names.forEach(function (name) {
        counts[name] = (counts[name] || 0) + 1;
        lastSeen[name] = date;
        if (!dateSets[name]) dateSets[name] = [];
        dateSets[name].push(date);
      });
    });

    uniqueNames(staff).forEach(function (name) {
      if (counts[name] == null) counts[name] = 0;
    });

    var totalDays = dates.length;
    var people = Object.keys(counts).map(function (name) {
      var days = counts[name];
      return {
        name: name,
        days: days,
        rate: totalDays ? days / totalDays : 0,
        lastDate: lastSeen[name] || "",
        dates: dateSets[name] || []
      };
    });

    people.sort(function (a, b) {
      if (b.days !== a.days) return b.days - a.days;
      return a.name.localeCompare(b.name, "zh-Hant");
    });

    return {
      totalDays: totalDays,
      people: people,
      daily: daily,
      averageHeadcount: totalDays ? headcountSum / totalDays : 0
    };
  }

  root.Attendance = {
    cleanName: cleanName,
    splitNames: splitNames,
    uniqueNames: uniqueNames,
    analyzeFrequency: analyzeFrequency
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
