(function () {
  "use strict";

  var A = globalThis.Attendance;
  var STORAGE_KEY = "attendance-ledger-v1";
  var WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

  var state = loadState();
  var selectedDate = todayISO();
  var selected = new Set(state.records[selectedDate] || []);
  var view = location.hash === "#analysis" ? "analysis" : "entry";
  var range = { from: "", to: "" };
  var expandedName = "";

  var entryView = document.querySelector("#entry-view");
  var analysisView = document.querySelector("#analysis-view");
  var rosterEl = document.querySelector("#roster");
  var checksEl = document.querySelector("#checks");
  var recentEl = document.querySelector("#recent");
  var dateInput = document.querySelector("#work-date");
  var dateLabel = document.querySelector("#date-label");
  var selectedCount = document.querySelector("#selected-count");
  var nameInput = document.querySelector("#name-input");
  var rankingEl = document.querySelector("#ranking");
  var dailyEl = document.querySelector("#daily");
  var kpisEl = document.querySelector("#kpis");
  var toastEl = document.querySelector("#toast");
  var fromInput = document.querySelector("#from-date");
  var toInput = document.querySelector("#to-date");

  dateInput.value = selectedDate;
  bind();
  render();

  function bind() {
    document.querySelectorAll("[data-view]").forEach(function (button) {
      button.addEventListener("click", function () {
        view = button.getAttribute("data-view");
        history.replaceState(null, "", view === "analysis" ? "#analysis" : "#entry");
        render();
      });
    });

    document.querySelector("#add-name").addEventListener("click", addNames);
    nameInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter") addNames();
    });

    dateInput.addEventListener("change", function () {
      if (!dateInput.value) dateInput.value = todayISO();
      selectDate(dateInput.value);
    });

    document.querySelector("#save-day").addEventListener("click", saveDay);
    document.querySelector("#clear-checks").addEventListener("click", function () {
      selected = new Set();
      renderEntry();
    });
    document.querySelector("#delete-day").addEventListener("click", deleteDay);
    document.querySelector("#export-data").addEventListener("click", exportData);
    document.querySelector("#import-data").addEventListener("change", importData);
    document.querySelector("#range-all").addEventListener("click", function () {
      range = { from: "", to: "" };
      fromInput.value = "";
      toInput.value = "";
      renderAnalysis();
    });
    document.querySelector("#range-month").addEventListener("click", function () {
      var now = new Date();
      var month = now.getMonth();
      var start = new Date(now.getFullYear(), month, 1);
      var end = new Date(now.getFullYear(), month + 1, 0);
      range = { from: toISO(start), to: toISO(end) };
      fromInput.value = range.from;
      toInput.value = range.to;
      renderAnalysis();
    });
    fromInput.addEventListener("change", function () {
      range.from = fromInput.value;
      renderAnalysis();
    });
    toInput.addEventListener("change", function () {
      range.to = toInput.value;
      renderAnalysis();
    });
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { staff: [], records: {} };
      var data = JSON.parse(raw);
      return {
        staff: A.uniqueNames(data.staff),
        records: sanitizeRecords(data.records)
      };
    } catch (error) {
      return { staff: [], records: {} };
    }
  }

  function sanitizeRecords(records) {
    var clean = {};
    if (!records || typeof records !== "object") return clean;
    Object.keys(records).forEach(function (date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      clean[date] = A.uniqueNames(records[date]);
    });
    return clean;
  }

  function persist() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function todayISO() {
    return toISO(new Date());
  }

  function toISO(date) {
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
  }

  function formatDate(iso) {
    var parts = iso.split("-");
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return parts[1] + "/" + parts[2] + "（" + WEEKDAYS[date.getDay()] + "）";
  }

  function selectDate(iso) {
    selectedDate = iso;
    selected = new Set(state.records[iso] || []);
    renderEntry();
  }

  function addNames() {
    var names = A.splitNames(nameInput.value);
    if (!names.length) {
      showToast("請輸入姓名");
      return;
    }
    var added = 0;
    names.forEach(function (name) {
      if (state.staff.indexOf(name) === -1) {
        state.staff.push(name);
        added += 1;
      }
    });
    nameInput.value = "";
    persist();
    renderEntry();
    showToast(added ? "已加入 " + added + " 人" : "這些人已經在名冊裡");
  }

  function dayRoster() {
    var names = state.staff.slice();
    selected.forEach(function (name) {
      if (names.indexOf(name) === -1) names.push(name);
    });
    return names;
  }

  function saveDay() {
    var names = dayRoster().filter(function (name) { return selected.has(name); });
    var write = function () {
      state.records[selectedDate] = names;
      persist();
      renderEntry();
      showToast("已儲存 " + formatDate(selectedDate));
    };
    if (!names.length) {
      var ok = confirm("這一天沒有勾選任何人，仍要存檔嗎？存檔後這一天會列入頻率分母。");
      if (!ok) return;
    }
    write();
  }

  function deleteDay() {
    if (!state.records[selectedDate]) {
      showToast("這一天還沒有存檔");
      return;
    }
    if (!confirm("刪除 " + formatDate(selectedDate) + " 的出勤紀錄？")) return;
    delete state.records[selectedDate];
    selected = new Set();
    persist();
    renderEntry();
    showToast("已刪除這一天");
  }

  function exportData() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "出勤備份-" + todayISO() + ".json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function importData(event) {
    var file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        state = {
          staff: A.uniqueNames(data.staff),
          records: sanitizeRecords(data.records)
        };
        selected = new Set(state.records[selectedDate] || []);
        persist();
        render();
        showToast("已匯入備份");
      } catch (error) {
        showToast("這個檔案無法讀取");
      }
    };
    reader.readAsText(file);
  }

  function render() {
    document.querySelectorAll("[data-view]").forEach(function (button) {
      var on = button.getAttribute("data-view") === view;
      button.setAttribute("aria-current", on ? "page" : "false");
    });
    entryView.classList.toggle("hidden", view !== "entry");
    analysisView.classList.toggle("hidden", view !== "analysis");
    if (view === "analysis") renderAnalysis();
    else renderEntry();
  }

  function renderEntry() {
    dateInput.value = selectedDate;
    var parts = selectedDate.split("-");
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    dateLabel.textContent = "";
    dateLabel.append(parts[1] + "/" + parts[2]);
    var weekdayEl = document.createElement("span");
    weekdayEl.className = "weekday";
    weekdayEl.textContent = "星期" + WEEKDAYS[date.getDay()] + " · " + parts[0];
    dateLabel.append(weekdayEl);

    var savedNames = state.records[selectedDate];
    var roster = dayRoster();
    var chosen = roster.filter(function (name) { return selected.has(name); });
    selectedCount.textContent = "已勾選 " + chosen.length + " 人" + (savedNames ? " · 這一天已有存檔" : " · 尚未存檔");

    rosterEl.innerHTML = "";
    if (!state.staff.length) {
      rosterEl.append(emptyNode("名冊還沒有人。輸入姓名後按加入，可用逗號一次加多人。"));
    }
    state.staff.forEach(function (name) {
      var row = document.createElement("div");
      row.className = "person";
      var label = document.createElement("span");
      label.textContent = name;
      var remove = document.createElement("button");
      remove.className = "icon-btn";
      remove.type = "button";
      remove.textContent = "移除";
      remove.addEventListener("click", function () {
        if (!confirm("從名冊移除「" + name + "」？過去的出勤紀錄會保留。")) return;
        state.staff = state.staff.filter(function (item) { return item !== name; });
        selected.delete(name);
        persist();
        renderEntry();
      });
      row.append(label, remove);
      rosterEl.append(row);
    });

    checksEl.innerHTML = "";
    if (!roster.length) {
      checksEl.append(emptyNode("先在左邊建立人員名冊。"));
    }
    roster.forEach(function (name) {
      var label = document.createElement("label");
      label.className = "check" + (selected.has(name) ? " on" : "");
      var input = document.createElement("input");
      input.type = "checkbox";
      input.checked = selected.has(name);
      input.addEventListener("change", function () {
        if (input.checked) selected.add(name);
        else selected.delete(name);
        renderEntry();
      });
      var text = document.createElement("span");
      text.textContent = name;
      label.append(input, text);
      checksEl.append(label);
    });

    var dates = Object.keys(state.records).sort().reverse().slice(0, 12);
    recentEl.innerHTML = "";
    if (!dates.length) {
      recentEl.append(emptyNode("還沒有存檔。"));
      return;
    }
    dates.forEach(function (date) {
      var button = document.createElement("button");
      button.type = "button";
      if (date === selectedDate) button.className = "active";
      var caption = document.createElement("span");
      caption.textContent = formatDate(date);
      var count = document.createElement("span");
      count.textContent = state.records[date].length + " 人";
      button.append(caption, count);
      button.addEventListener("click", function () {
        selectDate(date);
      });
      recentEl.append(button);
    });
  }

  function renderAnalysis() {
    var report = A.analyzeFrequency(state.records, state.staff, range);
    kpisEl.innerHTML = "";
    [
      ["記錄天數", String(report.totalDays)],
      ["名冊人數", String(state.staff.length)],
      ["平均每日人數", report.totalDays ? report.averageHeadcount.toFixed(1) : "—"],
      ["最高出勤", report.people[0] && report.people[0].days ? report.people[0].name + " · " + report.people[0].days + " 天" : "—"]
    ].forEach(function (item) {
      var card = document.createElement("div");
      card.className = "kpi";
      var span = document.createElement("span");
      span.textContent = item[0];
      var strong = document.createElement("strong");
      strong.textContent = item[1];
      card.append(span, strong);
      kpisEl.append(card);
    });

    rankingEl.innerHTML = "";
    if (range.from && range.to && range.from > range.to) {
      rankingEl.append(emptyNode("開始日期晚於結束日期。"));
      dailyEl.innerHTML = "";
      dailyEl.append(emptyNode("沒有每日人數可顯示。"));
      return;
    }
    if (!report.totalDays) {
      rankingEl.append(emptyNode("這個期間還沒有存檔。先到每日登記儲存幾天。"));
      dailyEl.innerHTML = "";
      dailyEl.append(emptyNode("沒有每日人數可顯示。"));
      return;
    }
    report.people.forEach(function (person, index) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "rank";
      var head = document.createElement("div");
      head.className = "rank-head";
      var order = document.createElement("span");
      order.textContent = String(index + 1);
      var name = document.createElement("strong");
      name.textContent = person.name;
      var rate = document.createElement("span");
      rate.className = "rate " + rateClass(person.rate);
      rate.textContent = person.days + " 天 · " + Math.round(person.rate * 1000) / 10 + "%";
      head.append(order, name, rate);
      var bar = document.createElement("div");
      bar.className = "bar";
      var fill = document.createElement("i");
      fill.style.width = (person.rate * 100) + "%";
      bar.append(fill);
      button.append(head, bar);
      if (expandedName === person.name) {
        var dates = document.createElement("div");
        dates.className = "dates";
        if (!person.dates.length) {
          var none = document.createElement("span");
          none.textContent = "這段期間沒有出勤";
          dates.append(none);
        }
        person.dates.forEach(function (date) {
          var pill = document.createElement("span");
          pill.textContent = formatDate(date);
          dates.append(pill);
        });
        button.append(dates);
      }
      button.addEventListener("click", function () {
        expandedName = expandedName === person.name ? "" : person.name;
        renderAnalysis();
      });
      rankingEl.append(button);
    });

    dailyEl.innerHTML = "";
    var max = report.daily.reduce(function (peak, day) {
      return Math.max(peak, day.count);
    }, 1);
    report.daily.forEach(function (day) {
      var row = document.createElement("div");
      row.className = "daily-row";
      var label = document.createElement("span");
      label.textContent = formatDate(day.date);
      var bar = document.createElement("div");
      bar.className = "bar";
      var fill = document.createElement("i");
      fill.style.width = (day.count / max * 100) + "%";
      bar.append(fill);
      var count = document.createElement("span");
      count.textContent = String(day.count);
      row.append(label, bar, count);
      dailyEl.append(row);
    });
  }

  function rateClass(rate) {
    if (rate >= 0.8) return "high";
    if (rate >= 0.5) return "mid";
    return "low";
  }

  function emptyNode(text) {
    var node = document.createElement("div");
    node.className = "empty";
    node.textContent = text;
    return node;
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2200);
  }
})();
