/* Предпросмотр и печать PDF. Данные остаются в браузере руководителя. */
(function () {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  const dateLabel = value => new Date(value + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const rangeLabel = period => dateLabel(period.start) + ' — ' + dateLabel(period.end);
  const statusLabel = period => period.status === 'confirmed' ? 'Утверждено' : 'На согласовании';
  const nextDay = value => {
    const date = new Date(value + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
  };
  const dayCount = (periods, holidays) => {
    const days = new Set();
    for (const period of periods) {
      for (let day = period.start; day <= period.end; day = nextDay(day)) {
        if (!holidays.has(day)) days.add(day);
      }
    }
    return days.size;
  };
  const css = `
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body { font: 12px Arial, sans-serif; color: #17283e; margin: 20px; background: #e9eef5; }
    h1 { font-size: 23px; margin: 0 0 8px; } h2 { font-size: 19px; margin: 0 0 8px; }
    p { line-height: 1.5; } table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #c8d2df; padding: 6px; vertical-align: middle; }
    th { background: #eef2f7; } thead { display: table-header-group; } tr { break-inside: avoid; }
    .toolbar { position: sticky; top: 0; background: #fff; padding: 14px; border-bottom: 1px solid #ccd7e5; margin-bottom: 16px; }
    .toolbar button { padding: 9px 14px; cursor: pointer; margin-right: 10px; }
    .page { max-width: 1200px; margin: 0 auto 20px; background: #fff; padding: 24px; }
    .page::after { display: block; content: ""; clear: both; }
    .meta { color: #52657b; font-size: 11px; } .notice { padding: 12px; background: #eaf3ff; border: 1px solid #b7cde9; }
    .template-table td { text-align: center; }
    .status { display: block; font-size: 10px; margin-top: 3px; }
    .legend { display: flex; flex-wrap: wrap; gap: 12px; margin: 10px 0; font-size: 11px; }
    .legend span { padding: 4px 7px; border: 1px solid #c8d2df; }
    .holiday { background: #ffe5e8; } .transferred { background: #e4eaff; }
    .weekend { background: #eef2f7; } .workSaturday { background: #fff0cd; }
    .confirmed { background: #c6e8df !important; } .draft { background: #ffe3a3 !important; }
    .conflict { outline: 2px solid #c63a42; outline-offset: -2px; }
    .month-chart { table-layout: fixed; font-size: 10px; }
    .month-chart th, .month-chart td { padding: 4px 1px; text-align: center; height: 29px; }
    .month-chart .employee { width: 145px; padding: 5px; text-align: left; overflow-wrap: anywhere; }
    .month-chart .days-total { width: 35px; } small { display: block; font-size: 9px; font-weight: normal; }
    .period-list { font-size: 11px; margin-top: 14px; } .period-list td { padding: 5px; }
    .personal-calendar { table-layout: fixed; margin: 12px 0; } .personal-calendar td { height: 56px; vertical-align: top; }
    .personal-calendar .number { font-weight: bold; } .personal-calendar .status { font-size: 10px; margin-top: 6px; }
    .personal-calendar .holiday-name { font-size: 9px; margin-top: 4px; }
    .confluence-page .notice p { margin: 6px 0; }
    .confluence-page th, .confluence-page td { padding: 4px; font-size: 11px; }
    @media print {
      body { margin: 0; background: #fff; } .toolbar { display: none; }
      .page { margin: 0; padding: 0; max-width: none; break-after: page; }
      .page:last-child { break-after: auto; } * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .template-table { width: 100% !important; float: none !important; margin-right: 0 !important; }
      .remaining-table { margin-top: 16px; width: 65% !important; }
    }
  `;

  function model(snapshot) {
    const holidays = new Set(snapshot.data.calendar.holidays || []);
    const employees = snapshot.data.employees.slice();
    const byId = Object.fromEntries(employees.map(employee => [employee.id, employee]));
    const entries = snapshot.entries.slice().sort((a, b) => a.start.localeCompare(b.start) || a.empId.localeCompare(b.empId));
    const name = id => byId[id]?.fio || byId[id]?.short || id;
    return { holidays, employees, entries, name, source: snapshot.data, calendar: snapshot.data.calendar, totalDays: snapshot.data.rules.totalDays || 28 };
  }
  function legend() {
    return '<div class="legend"><span class="confirmed">● Утверждено</span><span class="draft">● На согласовании</span><span class="conflict">Несколько периодов в один день</span><span class="holiday">Праздник</span><span class="transferred">Перенос</span><span class="weekend">Выходной</span><span class="workSaturday">Рабочая суббота</span></div>';
  }
  function periodTable(entries, data) {
    return `<table class="period-list"><thead><tr><th>ФИО</th><th>Период</th><th>Дней отпуска</th><th>ВрИО</th><th>Статус</th></tr></thead><tbody>${entries.map(entry =>
      `<tr><td>${esc(data.name(entry.empId))}</td><td>${esc(rangeLabel(entry))}</td><td>${dayCount([entry], data.holidays)}</td><td>${esc(entry.sub ? data.name(entry.sub) : '—')}</td><td>${statusLabel(entry)}</td></tr>`).join('')}</tbody></table>`;
  }
  function template(data) {
    return '<section class="page confluence-page"><h1>График отпусков на 2027 г.</h1>'
      + window.vacationConfluenceStorage({ data: data.source, entries: data.entries }) + '</section>';
  }
  function monthDates(month, calendar) {
    const count = new Date(2027, month, 0).getDate();
    return Array.from({ length: count }, (_, index) => {
      const value = '2027-' + String(month).padStart(2, '0') + '-' + String(index + 1).padStart(2, '0');
      return { value, number: index + 1, ...window.vacationCalendarDay(value, calendar) };
    });
  }
  function matches(entry, value) { return entry.start <= value && entry.end >= value; }
  function chartMonth(month, data) {
    const dates = monthDates(month, data.calendar);
    const first = dates[0].value, last = dates[dates.length - 1].value;
    const entries = data.entries.filter(entry => entry.start <= last && entry.end >= first);
    const header = dates.map(day => `<th class="${esc(day.kind)}" title="${esc(day.title)}">${day.number}<small>${esc(day.weekday)}</small></th>`).join('');
    const rows = data.employees.map(employee => {
      const own = entries.filter(entry => entry.empId === employee.id);
      const cells = dates.map(day => {
        const periods = own.filter(entry => matches(entry, day.value));
        const pending = periods.some(entry => entry.status !== 'confirmed');
        return `<td class="${esc(day.kind)} ${periods.length ? (pending ? 'draft' : 'confirmed') : ''} ${periods.length > 1 ? 'conflict' : ''}" title="${esc(day.title)}">${periods.length ? '●' : ''}</td>`;
      }).join('');
      const parts = own.map(entry => ({ start: entry.start > first ? entry.start : first, end: entry.end < last ? entry.end : last }));
      return `<tr><th class="employee">${esc(data.name(employee.id))}</th>${cells}<td class="days-total">${dayCount(parts, data.holidays)}</td></tr>`;
    }).join('');
    return `<section class="page month-page"><h1>График отпусков · ${months[month - 1]} 2027</h1>${legend()}
      <table class="month-chart"><thead><tr><th class="employee">Сотрудник</th>${header}<th class="days-total">Дней</th></tr></thead><tbody>${rows}</tbody></table>
      ${entries.length ? periodTable(entries, data) : '<p>На этот месяц периоды не назначены.</p>'}</section>`;
  }
  function personalMonth(month, employee, data) {
    const dates = monthDates(month, data.calendar);
    const entries = data.entries.filter(entry => entry.empId === employee.id && entry.start <= dates[dates.length - 1].value && entry.end >= dates[0].value);
    const offset = (new Date(2027, month - 1, 1).getDay() + 6) % 7;
    const cells = Array(offset).fill('<td></td>');
    dates.forEach(day => {
      const periods = entries.filter(entry => matches(entry, day.value));
      const pending = periods.some(entry => entry.status !== 'confirmed');
      const special = ['holiday', 'transferred', 'workSaturday'].includes(day.kind);
      cells.push(`<td class="${esc(day.kind)} ${periods.length ? (pending ? 'draft' : 'confirmed') : ''}" title="${esc(day.title)}">
        <span class="number">${day.number}</span>${periods.length ? `<span class="status">● ${pending ? 'На согласовании' : 'Утверждено'}</span>` : ''}
        ${special ? `<div class="holiday-name">${esc(day.title.split(' — ')[1])}</div>` : ''}</td>`);
    });
    while (cells.length % 7) cells.push('<td></td>');
    const rows = [];
    for (let index = 0; index < cells.length; index += 7) rows.push('<tr>' + cells.slice(index, index + 7).join('') + '</tr>');
    return `<section class="page personal-month"><h1>${esc(data.name(employee.id))}</h1><h2>${months[month - 1]} 2027</h2>${legend()}
      <table class="personal-calendar"><thead><tr>${weekdays.map(day => '<th>' + day + '</th>').join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${periodTable(entries, data)}</section>`;
  }
  window.vacationExportHtml = function (snapshot, kind, employeeId) {
    const data = model(snapshot);
    let content;
    let title = 'График отпусков 2027';
    if (kind === 'confluence') content = template(data);
    else if (kind === 'employee') {
      const employee = data.employees.find(person => person.id === employeeId);
      if (!employee) throw new Error('Сотрудник не найден.');
      title += ' — ' + data.name(employee.id);
      const activeMonths = [];
      for (let month = 1; month <= 12; month++) {
        const dates = monthDates(month, data.calendar);
        if (data.entries.some(entry => entry.empId === employee.id && entry.start <= dates[dates.length - 1].value && entry.end >= dates[0].value)) activeMonths.push(month);
      }
      content = activeMonths.length ? activeMonths.map(month => personalMonth(month, employee, data)).join('')
        : `<section class="page"><h1>${esc(title)}</h1><p>Периоды отпуска пока не назначены.</p></section>`;
    } else content = months.map((_, index) => chartMonth(index + 1, data)).join('');
    return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head>
      <body><div class="toolbar"><button type="button" data-print>Сохранить в PDF / Печать</button><span>В окне печати выберите «Сохранить как PDF».</span></div>
      <p class="meta">Сформировано ${esc(new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }))}. Показаны утверждённые периоды и заявки на согласовании.</p>${content}</body></html>`;
  };
  window.openVacationExport = function (snapshot, kind, employeeId) {
    const html = window.vacationExportHtml(snapshot, kind, employeeId);
    const preview = window.open('', '_blank');
    if (!preview) throw new Error('Разрешите открытие новой вкладки для просмотра и сохранения PDF.');
    preview.document.open();
    preview.document.write(html);
    preview.document.close();
    preview.opener = null;
    preview.document.querySelector('[data-print]').addEventListener('click', () => { preview.focus(); preview.print(); });
  };
})();
