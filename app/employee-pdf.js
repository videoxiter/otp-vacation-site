/* Отдельные PDF сотрудников с кириллицей через локальную отрисовку календарей. */
(function () {
  'use strict';
  const width = 842, height = 595, margin = 32;
  const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const weekdays = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  const colors = { work: '#ffffff', weekend: '#eef2f7', holiday: '#ffe5e8', transferred: '#e4eaff', workSaturday: '#fff0cd' };
  const encoder = new TextEncoder();
  const dateLabel = value => new Date(value + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

  function lines(context, value, maxWidth) {
    const result = [];
    let line = '';
    for (const character of String(value)) {
      if (line && context.measureText(line + character).width > maxWidth) {
        result.push(line);
        line = '';
      }
      line += character;
    }
    if (line) result.push(line);
    return result;
  }
  function text(context, value, x, y, maxWidth, size = 10, bold = false, color = '#17283e') {
    context.font = (bold ? 'bold ' : '') + size + 'px Arial';
    context.fillStyle = color;
    const rows = lines(context, value, maxWidth);
    rows.forEach((row, index) => context.fillText(row, x, y + index * (size + 3)));
    return rows.length * (size + 3);
  }
  function cell(context, x, y, w, h, color) {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
    context.strokeStyle = '#c8d2df';
    context.lineWidth = 0.6;
    context.strokeRect(x, y, w, h);
  }
  function canvasPage(employee, heading) {
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = height * 2;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Браузер не поддерживает создание PDF.');
    context.scale(2, 2);
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    const nameHeight = text(context, employee.fio || employee.short || employee.id, margin, 42, width - margin * 2, 18, true);
    const top = 50 + nameHeight;
    text(context, heading, margin, top, width - margin * 2, 14, true);
    text(context, 'Дни отпуска указаны без праздничных дней. Зелёный — утверждено, жёлтый — на согласовании.', margin, height - 19, width - margin * 2, 8);
    return { canvas, context, top: top + 23 };
  }
  function countDays(period, holidays) {
    let total = 0;
    for (const day = new Date(period.start + 'T12:00:00Z'); day <= new Date(period.end + 'T12:00:00Z'); day.setUTCDate(day.getUTCDate() + 1)) {
      if (!holidays.has(day.toISOString().slice(0, 10))) total++;
    }
    return total;
  }
  function periodRows(page, entries, start, data, holidays) {
    const columns = [270, 55, 285, 168];
    let y = start;
    let x = margin;
    ['Период', 'Дней', 'ВрИО', 'Статус'].forEach((label, index) => {
      cell(page.context, x, y, columns[index], 22, '#eef2f7');
      text(page.context, label, x + 5, y + 15, columns[index] - 10, 10, true);
      x += columns[index];
    });
    y += 22;
    let drawn = 0;
    for (const entry of entries) {
      const substitute = data.employees.find(person => person.id === entry.sub);
      const values = [
        dateLabel(entry.start) + ' — ' + dateLabel(entry.end),
        countDays(entry, holidays),
        substitute?.fio || substitute?.short || entry.sub || '—',
        entry.status === 'confirmed' ? 'Утверждено' : 'На согласовании',
      ];
      page.context.font = '10px Arial';
      const rowHeight = Math.max(28, 12 + Math.max(...values.map((value, index) => lines(page.context, value, columns[index] - 10).length)) * 13);
      if (y + rowHeight > height - 38) break;
      x = margin;
      values.forEach((value, index) => {
        cell(page.context, x, y, columns[index], rowHeight, '#ffffff');
        text(page.context, value, x + 5, y + 15, columns[index] - 10);
        x += columns[index];
      });
      y += rowHeight;
      drawn++;
    }
    return drawn;
  }
  async function jpeg(page) {
    const blob = await new Promise(resolve => page.canvas.toBlob(resolve, 'image/jpeg', 0.95));
    if (!blob) throw new Error('Не удалось подготовить страницу PDF.');
    return new Uint8Array(await blob.arrayBuffer());
  }
  function pdf(images) {
    const chunks = [];
    const offsets = [0];
    let position = 0;
    const push = value => {
      const bytes = typeof value === 'string' ? encoder.encode(value) : value;
      chunks.push(bytes);
      position += bytes.length;
    };
    const object = (id, parts) => {
      offsets[id] = position;
      push(id + ' 0 obj\n');
      parts.forEach(push);
      push('\nendobj\n');
    };
    push('%PDF-1.4\n');
    object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    object(2, ['<< /Type /Pages /Count ' + images.length + ' /Kids [' + images.map((_, index) => (3 + index * 3) + ' 0 R').join(' ') + '] >>']);
    images.forEach((image, index) => {
      const page = 3 + index * 3;
      object(page, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im1 ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`]);
      object(page + 1, [`<< /Type /XObject /Subtype /Image /Width ${width * 2} /Height ${height * 2} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`, image, '\nendstream']);
      const commands = `q\n${width} 0 0 ${height} 0 0 cm\n/Im1 Do\nQ\n`;
      object(page + 2, [`<< /Length ${encoder.encode(commands).length} >>\nstream\n`, commands, 'endstream']);
    });
    const xref = position;
    push('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
    offsets.slice(1).forEach(offset => push(String(offset).padStart(10, '0') + ' 00000 n \n'));
    push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  window.employeeVacationPdf = async function (snapshot, employeeId) {
    const employee = snapshot.data.employees.find(person => person.id === employeeId);
    if (!employee) throw new Error('Сотрудник не найден.');
    const entries = snapshot.entries.filter(entry => entry.empId === employee.id).sort((a, b) => a.start.localeCompare(b.start));
    const holidays = new Set(snapshot.data.calendar.holidays || []);
    const images = [];
    for (let month = 1; month <= 12; month++) {
      const first = '2027-' + String(month).padStart(2, '0') + '-01';
      const count = new Date(2027, month, 0).getDate();
      const last = first.slice(0, 8) + count;
      const active = entries.filter(entry => entry.start <= last && entry.end >= first);
      if (!active.length) continue;
      const heading = months[month - 1] + ' 2027';
      let page = canvasPage(employee, heading);
      let top = page.top;
      const w = (width - margin * 2) / 7;
      weekdays.forEach((label, index) => {
        cell(page.context, margin + index * w, top, w, 20, '#eef2f7');
        text(page.context, label, margin + index * w + 6, top + 14, w - 12, 10, true);
      });
      top += 20;
      const offset = (new Date(2027, month - 1, 1).getDay() + 6) % 7;
      const weeks = Math.ceil((offset + count) / 7);
      for (let index = 0; index < weeks * 7; index++) {
        const number = index - offset + 1;
        const x = margin + (index % 7) * w;
        const y = top + Math.floor(index / 7) * 47;
        if (number < 1 || number > count) { cell(page.context, x, y, w, 47, '#ffffff'); continue; }
        const value = first.slice(0, 8) + String(number).padStart(2, '0');
        const info = window.vacationCalendarDay(value, snapshot.data.calendar);
        const periods = active.filter(entry => entry.start <= value && entry.end >= value);
        const pending = periods.some(entry => entry.status !== 'confirmed');
        cell(page.context, x, y, w, 47, periods.length ? (pending ? '#ffe3a3' : '#c6e8df') : colors[info.kind] || '#ffffff');
        text(page.context, number, x + 5, y + 13, w - 10, 10, true);
        if (periods.length) text(page.context, pending ? 'На согласовании' : 'Утверждено', x + 5, y + 25, w - 10, 8);
        const special = info.kind === 'transferred' ? 'Перенесённый выходной'
          : info.kind === 'workSaturday' ? 'Рабочая суббота' : info.kind === 'holiday' ? info.title.split(' — ')[1] : '';
        if (special) text(page.context, special, x + 5, y + 36, w - 10, 7, false, '#8a273a');
      }
      let remaining = active.slice();
      let drawn = periodRows(page, remaining, top + weeks * 47 + 12, snapshot.data, holidays);
      remaining = remaining.slice(drawn);
      images.push(await jpeg(page));
      while (remaining.length) {
        page = canvasPage(employee, heading + ' · периоды, продолжение');
        drawn = periodRows(page, remaining, page.top, snapshot.data, holidays);
        if (!drawn) throw new Error('Слишком длинные сведения о периоде для страницы PDF.');
        remaining = remaining.slice(drawn);
        images.push(await jpeg(page));
      }
    }
    if (!images.length) {
      const page = canvasPage(employee, 'График отпусков 2027');
      text(page.context, 'Периоды отпуска пока не назначены.', margin, page.top + 10, width - margin * 2, 12);
      images.push(await jpeg(page));
    }
    return pdf(images);
  };
  window.downloadEmployeeVacationPdfs = async function (snapshot, progress) {
    const files = [];
    for (const [index, employee] of snapshot.data.employees.entries()) {
      const blob = await window.employeeVacationPdf(snapshot, employee.id);
      const name = String(employee.fio || employee.short || employee.id).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 100);
      files.push({ blob, name: `График_отпусков_2027_${String(index + 1).padStart(2, '0')}_${name}.pdf` });
      progress?.(index + 1, snapshot.data.employees.length);
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    for (const file of files) {
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    return files.length;
  };
})();
