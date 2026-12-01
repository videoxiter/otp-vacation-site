/* Общий расчёт свободных дат и подходящих периодов для руководителя и сотрудника. */
(function () {
  'use strict';

  const nextDay = (day) => {
    const date = new Date(day + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
  };
  const overlaps = (a, b) => a.start <= b.end && b.start <= a.end;

  window.vacationAvailability = (options) => {
    const holidays = new Set(options.holidays || []);
    const months = new Set(options.months || Array.from({ length: 12 }, (_, index) => index + 1));
    const blocked = [...(options.forbidden || []), ...(options.selected || [])];
    const occupied = options.occupied || [];
    const days = [];
    for (let day = '2027-01-01'; day <= '2027-12-31'; day = nextDay(day)) days.push(day);
    const positions = new Map(days.map((day, index) => [day, index]));
    const countedDays = [0];
    for (const day of days) countedDays.push(countedDays[countedDays.length - 1] + Number(!holidays.has(day)));
    const allowed = (day) => months.has(Number(day.slice(5, 7)))
      && !blocked.some((period) => period.start <= day && day <= period.end);
    const vacationDays = (period) => countedDays[positions.get(period.end) + 1] - countedDays[positions.get(period.start)];
    const freeRanges = [];
    let active = null;
    for (const day of days) {
      const free = allowed(day) && !occupied.some((period) => period.start <= day && day <= period.end);
      if (!free) { active = null; continue; }
      if (active) active.end = day;
      else { active = { start: day, end: day }; freeRanges.push(active); }
    }

    const remaining = Math.max(0, options.remaining ?? 28);
    const minimum = Math.max(3, options.minDays ?? 3);
    let target = Math.min(options.maxDays ?? 14, remaining);
    // После выбора должен оставаться остаток, достаточный для следующей части.
    if (options.cycle === 2 && remaining > target && remaining - target < minimum) {
      target -= minimum - (remaining - target);
    }
    const candidates = [];
    if (target >= minimum) {
      for (const [index, start] of days.entries()) {
        if (!allowed(start)) continue;
        let count = 0;
        let candidate = null;
        for (const end of days.slice(index)) {
          if (!allowed(end)) break;
          if (!holidays.has(end)) count++;
          if (count < minimum) continue;
          if (count > target) break;
          const leftover = remaining - count;
          if (options.cycle === 2 && leftover > 0 && leftover < minimum) continue;
          const period = { start, end };
          const conflicts = occupied.filter((other) => overlaps(period, other));
          const permitted = conflicts.every((other) => {
            if (other.own || other.blocked) return false;
            const shared = vacationDays({ start: start > other.start ? start : other.start, end: end < other.end ? end : other.end });
            const limit = Math.max(1, Math.floor(Math.min(target, vacationDays(other)) * (options.percent ?? 10) / 100));
            return shared <= limit;
          });
          if (permitted) candidate = {
            ...period, days: count, overlap: conflicts.length > 0,
            approval: overlaps(period, options.approvalDates || { start: '2027-12-15', end: '2027-12-31' }),
          };
          if (count === target) break;
        }
        if (candidate) candidates.push(candidate);
      }
    }
    // По одному варианту на месяц, со свободными периодами в начале списка.
    candidates.sort((a, b) => Number(a.approval) - Number(b.approval)
      || Number(a.overlap) - Number(b.overlap) || b.days - a.days || a.start.localeCompare(b.start));
    const monthsSeen = new Set();
    const suggestions = candidates.filter((period) => {
      const month = period.start.slice(0, 7);
      if (monthsSeen.has(month)) return false;
      monthsSeen.add(month);
      return true;
    });
    return { freeRanges: freeRanges.filter((period) => vacationDays(period) >= 3), suggestions, remaining };
  };
})();
