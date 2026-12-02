/* Общая структура страницы Confluence. Работает в браузере и серверной функции. */
(function (root) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  root.vacationConfluenceStorage = function (snapshot) {
    const data = snapshot.data;
    const holidays = new Set(data.calendar.holidays || []);
    const name = id => {
      const person = data.employees.find(employee => employee.id === id);
      return person?.fio || person?.short || id;
    };
    const countDays = entries => {
      const dates = new Set();
      for (const entry of entries) {
        for (let day = new Date(entry.start + 'T12:00:00Z'); day <= new Date(entry.end + 'T12:00:00Z'); day.setUTCDate(day.getUTCDate() + 1)) {
          const value = day.toISOString().slice(0, 10);
          if (!holidays.has(value)) dates.add(value);
        }
      }
      return dates.size;
    };
    const label = value => new Date(value + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'Europe/Moscow' });
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Moscow' });
    const rows = snapshot.entries.slice().sort((a, b) => a.start.localeCompare(b.start) || a.empId.localeCompare(b.empId)).map(entry => {
      const count = countDays([entry]);
      const wrap = value => {
        let text = esc(value);
        if (count >= 14 && count <= 21) text = '<strong>' + text + '</strong>';
        if (entry.end < today) text = '<em><u>' + text + '</u></em>';
        return text;
      };
      const pending = entry.status !== 'confirmed';
      const color = pending ? '#fff0cd' : '#ffebe6';
      return '<tr>' + [name(entry.empId), label(entry.start) + ' — ' + label(entry.end), count, entry.sub ? name(entry.sub) : '—'].map((value, index) =>
        `<td style="text-align:center;background-color:${color};">${wrap(value)}${index === 1 && pending ? '<br /><small>На согласовании</small>' : ''}</td>`).join('') + '</tr>';
    }).join('');
    const remaining = data.employees.map(employee => {
      const entries = snapshot.entries.filter(entry => entry.empId === employee.id);
      const balance = (data.rules.totalDays || 28) - countDays(entries);
      const main = entries.some(entry => countDays([entry]) >= 14);
      const parts = balance <= 0 ? 0 : balance < 3 || (!main && balance < 14)
        ? 'Корректировка' : main ? Math.ceil(balance / 14) : balance > 21 ? 2 : 1;
      return `<tr><td>${esc(name(employee.id))}</td><td>${balance}</td><td>${parts}</td></tr>`;
    }).join('');
    return `<div class="notice"><strong>ВНИМАНИЕ!</strong><p><strong>Жирный шрифт</strong> — основная часть отпуска (14–21 день).<br />
      Обычный шрифт — неосновная часть отпуска.<br /><em><u>Такой шрифт</u></em> — уже использованные периоды отпуска.<br />
      Жёлтая строка — период на согласовании у руководителя.</p></div>
      <table class="wrapped template-table" style="width:59%;float:left;margin-right:3%;"><colgroup><col style="width:31%;" /><col style="width:32%;" /><col style="width:6%;" /><col style="width:31%;" /></colgroup>
      <thead><tr><th>ФИО</th><th>Период</th><th>Дней</th><th>ВрИО</th></tr></thead><tbody>${rows}</tbody></table>
      <h2>ОСТАЛОСЬ</h2><table class="wrapped remaining-table" style="width:38%;"><thead><tr><th>ФИО</th><th>Дней</th><th>Периодов</th></tr></thead><tbody>${remaining}</tbody></table>
      <p>«Периодов» — минимальное число частей для распределения остатка. «Корректировка» — нужно изменить выбранные части. Праздничные дни в отпуск не входят.</p>`;
  };
})(typeof window === 'object' ? window : globalThis);
