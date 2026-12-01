(function () {
  'use strict';
  const months = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date = n => new Date(2027, 0, 1 + n);
  const day = value => Math.round((new Date(value + 'T00:00:00') - new Date(2027, 0, 1)) / 86400000);
  const holidayNames = {
    '01-07': 'Рождество Христово',
    '02-23': 'День защитника Отечества',
    '03-08': 'Международный женский день',
    '05-01': 'Праздник Весны и Труда',
    '05-09': 'День Победы',
    '06-12': 'День России',
    '11-04': 'День народного единства',
  };
  window.vacationCalendarDay = function (value, calendar = {}) {
    const current = new Date(value + 'T12:00:00');
    let kind = (calendar.days || []).find(item => item.d === value)?.k;
    if (!kind) {
      if ((calendar.holidays || []).includes(value)) kind = 'holiday';
      else if ((calendar.transferred || []).includes(value)) kind = 'transferred';
      else if ((calendar.workingWeekends || []).includes(value)) kind = 'workSaturday';
      else kind = [0, 6].includes(current.getDay()) ? 'weekend' : 'work';
    }
    let description = {
      weekend: 'Выходной день',
      transferred: 'Перенесённый выходной по производственному календарю',
      workSaturday: 'Рабочая суббота по производственному календарю',
      work: 'Рабочий день',
    }[kind];
    if (kind === 'holiday') {
      description = holidayNames[value.slice(5)]
        || (value.startsWith('2027-01-') ? 'Новогодние каникулы' : 'Нерабочий праздничный день');
    }
    const label = current.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
    return {
      kind,
      weekday: current.toLocaleDateString('ru-RU', { weekday: 'short' }),
      title: label + ' — ' + description,
    };
  };
  window.vacationTimeline = function (root, getPeriods, calendar = window.APP_DATA?.calendar || {}) {
    let zoom = 0, selected = 0;
    root.innerHTML = '<div class="zoom-content"></div><label class="zoom-slider"><span>Перемещение по графику</span><input type="range" min="0" max="364" value="0" step="1" aria-label="Перемещение по датам 2027 года"><span class="zoom-slider-ends"><span>1 янв.</span><span>31 дек.</span></span></label>';
    const content = root.querySelector('.zoom-content');
    const slider = root.querySelector('input[type=range]');
    function draw() {
      const current = date(selected), month = current.getMonth();
      const first = zoom === 0 ? 0 : selected;
      const length = zoom === 0 ? 365 : zoom === 1 ? Math.min(31, 365 - first) : 1;
      const end = date(first + length - 1);
      const shortDate = d => d.toLocaleDateString('ru-RU', {day:'numeric', month:'short'});
      const title = zoom === 0 ? 'Весь 2027 год' : zoom === 1 ? (current.getDate() === 1 && end.getMonth() === month && end.getDate() === new Date(2027, month + 1, 0).getDate() ? months[month] + ' 2027' : `${shortDate(current)} — ${shortDate(end)} 2027`) : current.toLocaleDateString('ru-RU', {day:'numeric', month:'long', year:'numeric', weekday:'long'});
      const data = getPeriods().filter(p => /^2027-\d\d-\d\d$/.test(p.start) && /^2027-\d\d-\d\d$/.test(p.end));
      const names = [...new Set(data.map(p => p.name))];
      const visibleDays = Array.from({ length }, (_, index) => {
        const currentDay = date(first + index);
        const value = '2027-' + String(currentDay.getMonth() + 1).padStart(2, '0') + '-' + String(currentDay.getDate()).padStart(2, '0');
        return { value, number: currentDay.getDate(), ...window.vacationCalendarDay(value, calendar) };
      });
      const headings = zoom === 0 ? months.map((m, i) => `<span style="left:${day(`2027-${String(i+1).padStart(2,'0')}-01`)/365*100}%">${m.slice(0,3)}</span>`).join('') : visibleDays.map((info, index) =>
        `<span class="zoom-calendar-day calendar-${esc(info.kind)}" style="left:${index/length*100}%;width:${100/length}%" title="${esc(info.title)}" aria-label="${esc(info.title)}" tabindex="0"><b>${info.number}</b><small>${esc(info.weekday)}</small></span>`).join('');
      const dayBackgrounds = visibleDays.map((info, index) =>
        `<span class="zoom-day-cell calendar-${esc(info.kind)}" style="left:${index/length*100}%;width:${100/length}%" title="${esc(info.title)}" aria-label="${esc(info.title)}"></span>`).join('');
      const rows = names.map(name => {
        const bars = data.filter(p => p.name === name && day(p.end) >= first && day(p.start) < first + length).map(p => {
          const start = Math.max(first, day(p.start)), end = Math.min(first + length - 1, day(p.end));
          const label = `${name}: ${p.start.split('-').reverse().join('.')} (${window.vacationCalendarDay(p.start, calendar).weekday}) — ${p.end.split('-').reverse().join('.')} (${window.vacationCalendarDay(p.end, calendar).weekday})`;
          return `<span class="zoom-bar ${p.status === 'confirmed' ? 'confirmed' : ''}" style="left:${(start-first)/length*100}%;width:${(end-start+1)/length*100}%" title="${esc(label)}" aria-label="${esc(label)}"></span>`;
        }).join('');
        return bars ? `<div class="zoom-row"><div class="zoom-name">${esc(name)}</div><div class="zoom-track">${dayBackgrounds}${bars}</div></div>` : '';
      }).join('');
      const visible = data.filter(p => day(p.end) >= first && day(p.start) < first + length);
      const list = visible.map(p => `<li>${esc(p.name)}: ${esc(p.start.split('-').reverse().join('.'))} (${esc(window.vacationCalendarDay(p.start, calendar).weekday)}) — ${esc(p.end.split('-').reverse().join('.'))} (${esc(window.vacationCalendarDay(p.end, calendar).weekday)})</li>`).join('');
      content.innerHTML = `<div class="zoom-controls"><button type="button" data-action="out" aria-label="Уменьшить масштаб" ${zoom===0?'disabled':''}>−</button><button type="button" data-action="in" aria-label="Увеличить масштаб" ${zoom===2?'disabled':''}>+</button><button type="button" data-action="prev" aria-label="Предыдущий период" ${zoom===0 || first===0?'disabled':''}>‹</button><strong aria-live="polite">${title}</strong><button type="button" data-action="next" aria-label="Следующий период" ${zoom===0 || first+length>=365?'disabled':''}>›</button><span>Год / месяц / день</span></div>
        <div class="zoom-calendar-legend"><span class="calendar-holiday">Праздник</span><span class="calendar-transferred">Перенесённый выходной</span><span class="calendar-weekend">Выходной</span><span class="calendar-workSaturday">Рабочая суббота</span></div>
        ${zoom === 0 ? '<p class="muted zoom-year-hint">Увеличьте масштаб, чтобы видеть числа и дни недели.</p>' : ''}
        <div class="zoom-scroll"><div class="zoom-chart zoom-level-${zoom}"><div class="zoom-row zoom-heading"><div>Сотрудник</div><div class="zoom-axis ${zoom > 0 ? 'zoom-axis-daily' : ''}">${headings}</div></div>${rows || `<div class="zoom-row"><div>Даты</div><div class="zoom-track">${dayBackgrounds}</div></div><p class="muted">На выбранный период отпусков пока нет.</p>`}</div></div>${list ? `<details><summary>Даты выбранных периодов</summary><ul>${list}</ul></details>` : ''}`;
      slider.value = selected;
      slider.setAttribute('aria-valuetext', current.toLocaleDateString('ru-RU', {day:'numeric', month:'long', year:'numeric'}));
      content.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
        const action = button.dataset.action;
        if (action === 'in') zoom++; if (action === 'out') zoom--;
        if (action === 'prev') selected = zoom === 1 ? Math.max(0, first - 31) : selected - 1;
        if (action === 'next') selected = zoom === 1 ? first + length : selected + 1;
        selected = Math.max(0, Math.min(364, selected)); draw();
      }));
    }
    slider.addEventListener('input', () => { selected = Number(slider.value); if (zoom === 0) zoom = 1; draw(); });
    draw();
    return draw;
  };
})();
