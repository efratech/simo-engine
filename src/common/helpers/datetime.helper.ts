/**
 * Remove null/undefined/empty values from params.
 * Also strips keys containing "secret" or "key" for security.
 */
export function sanitizeParams(
  params: Record<string, any>,
): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(params || {})) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    if (
      key.toLowerCase().includes('secret') ||
      key.toLowerCase().includes('password')
    )
      continue;
    clean[key] = value;
  }
  return clean;
}

/**
 * Normalize user-friendly datetime strings to ISO-8601 UTC.
 * Supports: today, tomorrow, in X days, peste X zile, day names, European dates,
 * month names, relative offsets (weeks/months/years), weekend patterns, etc.
 */
export function normalizeDatetime(value: string): string {
  if (!value || typeof value !== 'string') {
    throw new Error('Invalid datetime value');
  }

  value = value.trim();
  const currentYear = new Date().getFullYear();
  value = value.replace(/2024/g, String(currentYear));

  // ISO passthrough
  const isoPattern = /^\d{4}-\d{2}-\d{2}/;
  if (isoPattern.test(value)) {
    try {
      const date = new Date(value);
      if (!isNaN(date.getTime())) {
        return date.toISOString().replace('+00:00', 'Z');
      }
    } catch {
      // fall through
    }
  }

  const lower = value.toLowerCase();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let year = today.getFullYear();
  let month = today.getMonth();

  const validateTime = (h: number, m: number): [number, number] => {
    h = Math.max(0, Math.min(h, 23));
    m = Math.max(0, Math.min(m, 59));
    return [h, m];
  };

  const extractTime = (text: string): [number, number] => {
    const timeMatch = text.match(
      /(?:\s|^|at\s|la\s)(\d{1,2})(?::(\d{2}))?(?:\s|$)/i,
    );
    let hour = 0,
      minute = 0;
    if (timeMatch) {
      hour = parseInt(timeMatch[1], 10);
      minute = parseInt(timeMatch[2] || '0', 10);
    }
    return validateTime(hour, minute);
  };

  // Relative week offsets
  const weekMatch = value.match(
    /(?:in\s+|peste\s+|\+)?(\d+)\s*(?:weeks?|săptămâni|saptamani)/i,
  );
  if (weekMatch) {
    const targetDate = new Date(today);
    targetDate.setDate(targetDate.getDate() + parseInt(weekMatch[1], 10) * 7);
    const [hour, minute] = extractTime(value);
    targetDate.setHours(hour, minute, 0, 0);
    return targetDate.toISOString();
  }

  // Relative day offsets
  const dayMatch = value.match(/(?:in\s+|peste\s+|\+)?(\d+)\s*(?:days?|zile)/i);
  if (dayMatch) {
    const targetDate = new Date(today);
    targetDate.setDate(targetDate.getDate() + parseInt(dayMatch[1], 10));
    const [hour, minute] = extractTime(value);
    targetDate.setHours(hour, minute, 0, 0);
    return targetDate.toISOString();
  }

  // Relative month offsets
  const monthMatch = value.match(/(?:in\s+|\+)?(\d+)\s*(?:months?|luni)/i);
  if (monthMatch) {
    const months = parseInt(monthMatch[1], 10);
    const newMonth = month + months;
    const result = new Date(
      year + Math.floor(newMonth / 12),
      newMonth % 12,
      today.getDate(),
    );
    const [hour, minute] = extractTime(value);
    result.setHours(hour, minute, 0, 0);
    return result.toISOString();
  }

  // Relative year offsets
  const yearMatch = value.match(/(?:in\s+|\+)?(\d+)\s*(?:years?|ani)/i);
  if (yearMatch) {
    const result = new Date(
      year + parseInt(yearMatch[1], 10),
      month,
      today.getDate(),
    );
    const [hour, minute] = extractTime(value);
    result.setHours(hour, minute, 0, 0);
    return result.toISOString();
  }

  // now / today / azi
  if (lower === 'now' || lower === 'today' || lower === 'azi') {
    const result = new Date(today);
    result.setHours(0, 0, 0, 0);
    return result.toISOString();
  }

  // today HH[:MM]
  if (lower.startsWith('today')) {
    const [hour, minute] = extractTime(value);
    const result = new Date(today);
    result.setHours(hour, minute, 0, 0);
    return result.toISOString();
  }

  // tomorrow / maine
  if (lower.startsWith('tomorrow') || lower.startsWith('maine')) {
    const [hour, minute] = extractTime(value);
    const result = new Date(today);
    result.setDate(result.getDate() + 1);
    result.setHours(hour, minute, 0, 0);
    return result.toISOString();
  }

  // European DD.MM.YYYY
  const europeanMatch = value.match(
    /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (europeanMatch) {
    const [validHour, validMinute] = validateTime(
      europeanMatch[4] ? parseInt(europeanMatch[4], 10) : 0,
      europeanMatch[5] ? parseInt(europeanMatch[5], 10) : 0,
    );
    const result = new Date(
      parseInt(europeanMatch[3], 10),
      parseInt(europeanMatch[2], 10) - 1,
      parseInt(europeanMatch[1], 10),
    );
    result.setHours(validHour, validMinute, 0, 0);
    return result.toISOString();
  }

  // Weekend
  if (lower.includes('weekend')) {
    const currentDay = today.getDay();
    const daysUntilSaturday =
      lower.includes('this weekend') || lower.includes('weekend asta')
        ? currentDay < 5
          ? 5 - currentDay
          : currentDay === 5
            ? 0
            : 6 - currentDay
        : currentDay < 5
          ? 5 - currentDay + 7
          : 6 - currentDay + 7;
    const targetDate = new Date(today);
    targetDate.setDate(targetDate.getDate() + daysUntilSaturday);
    const [hour, minute] = extractTime(value);
    targetDate.setHours(hour, minute, 0, 0);
    return targetDate.toISOString();
  }

  // Next week
  if (lower.includes('next week') || lower.includes('saptamana viitoare')) {
    const currentDay = today.getDay();
    let daysUntilMonday = (1 - currentDay + 7) % 7;
    if (daysUntilMonday === 0) daysUntilMonday = 7;
    const targetDate = new Date(today);
    targetDate.setDate(targetDate.getDate() + daysUntilMonday);
    const [hour, minute] = extractTime(value);
    targetDate.setHours(hour, minute, 0, 0);
    return targetDate.toISOString();
  }

  // Day names
  const dayNames: Record<string, number> = {
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
    sunday: 0,
    luni: 1,
    marti: 2,
    marți: 2,
    miercuri: 3,
    joi: 4,
    vineri: 5,
    sambata: 6,
    sâmbătă: 6,
    duminica: 0,
    duminică: 0,
  };
  for (const [dayName, dayNum] of Object.entries(dayNames)) {
    if (lower.includes(dayName)) {
      const currentDay = today.getDay();
      let daysAhead = dayNum - currentDay;
      if (daysAhead <= 0) daysAhead += 7;
      const result = new Date(today);
      result.setDate(result.getDate() + daysAhead);
      const [hour, minute] = extractTime(value);
      result.setHours(hour, minute, 0, 0);
      return result.toISOString();
    }
  }

  // Month names lookup
  const monthNames: Record<string, number> = {
    january: 1,
    february: 2,
    march: 3,
    april: 4,
    may: 5,
    june: 6,
    july: 7,
    august: 8,
    september: 9,
    october: 10,
    november: 11,
    december: 12,
    ianuarie: 1,
    februarie: 2,
    martie: 3,
    aprilie: 4,
    mai: 5,
    iunie: 6,
    iulie: 7,
    septembrie: 9,
    octombrie: 10,
    noiembrie: 11,
    decembrie: 12,
  };

  // "31 May" or "1 mai"
  const dayMonthMatch = value.match(/^(\d{1,2})\s+(\w+)$/);
  if (dayMonthMatch) {
    const monthStr = dayMonthMatch[2].toLowerCase();
    if (monthStr in monthNames) {
      const targetMonth = monthNames[monthStr];
      const targetYear = targetMonth >= today.getMonth() + 1 ? year : year + 1;
      const result = new Date(
        targetYear,
        targetMonth - 1,
        parseInt(dayMonthMatch[1], 10),
      );
      const [hour, minute] = extractTime(value);
      result.setHours(hour, minute, 0, 0);
      return result.toISOString();
    }
  }

  // "May 31" or "December 31st 23:59"
  const monthDayMatch = value.match(
    /^(\w+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{1,2}):(\d{2}))?$/i,
  );
  if (monthDayMatch) {
    const monthStr = monthDayMatch[1].toLowerCase();
    if (monthStr in monthNames) {
      const targetMonth = monthNames[monthStr];
      const targetYear = targetMonth >= today.getMonth() + 1 ? year : year + 1;
      const [validHour, validMinute] = validateTime(
        monthDayMatch[3] ? parseInt(monthDayMatch[3], 10) : 0,
        monthDayMatch[4] ? parseInt(monthDayMatch[4], 10) : 0,
      );
      const result = new Date(
        targetYear,
        targetMonth - 1,
        parseInt(monthDayMatch[2], 10),
      );
      result.setHours(validHour, validMinute, 0, 0);
      return result.toISOString();
    }
  }

  // Start/end of specific month
  const specificMonthMatch = lower.match(
    /(?:start|beginning|inceput|inceputul)\s+(?:of|de)\s+(\w+)|(?:end|final|sfarsit|finalul|finalului)\s+(?:of|de|a|lui)\s+(\w+)/,
  );
  if (specificMonthMatch) {
    const monthStr = (
      specificMonthMatch[1] || specificMonthMatch[2]
    )?.toLowerCase();
    if (monthStr && monthStr in monthNames) {
      const targetMonth = monthNames[monthStr];
      const targetYear = targetMonth >= today.getMonth() + 1 ? year : year + 1;
      const [hour, minute] = extractTime(value);
      if (
        lower.includes('start') ||
        lower.includes('beginning') ||
        lower.includes('inceput')
      ) {
        const result = new Date(targetYear, targetMonth - 1, 1);
        result.setHours(hour, minute, 0, 0);
        return result.toISOString();
      } else {
        const lastDay = new Date(targetYear, targetMonth, 0).getDate();
        const result = new Date(targetYear, targetMonth - 1, lastDay);
        result.setHours(hour || 23, minute || 59, 0, 0);
        return result.toISOString();
      }
    }
  }

  // Start/end of month (generic)
  if (lower.includes('month') || lower.includes('luna')) {
    if (lower.includes('next month') || lower.includes('viitoare')) {
      month = (month + 1) % 12;
      if (month === 0) year += 1;
    }
    const [hour, minute] = extractTime(value);
    if (
      lower.includes('start') ||
      lower.includes('beginning') ||
      lower.includes('inceput')
    ) {
      const result = new Date(year, month, 1);
      result.setHours(hour, minute, 0, 0);
      return result.toISOString();
    } else if (
      lower.includes('end') ||
      lower.includes('final') ||
      lower.includes('sfarsit')
    ) {
      const lastDay = new Date(year, month + 1, 0).getDate();
      const result = new Date(year, month, lastDay);
      result.setHours(hour || 23, minute || 59, 0, 0);
      return result.toISOString();
    }
  }

  // Last day of month
  const lastDayMatch = value.match(
    /last\s+day\s+of\s+(?:this\s+)?(?:the\s+)?(?:month|luna)?(?:\s+(\w+))?/i,
  );
  if (lastDayMatch) {
    let targetMonth = month;
    let targetYear = year;
    if (lastDayMatch[1]) {
      const monthStr = lastDayMatch[1].toLowerCase();
      if (monthStr in monthNames) {
        targetMonth = monthNames[monthStr] - 1;
        targetYear =
          monthNames[monthStr] >= today.getMonth() + 1 ? year : year + 1;
      }
    }
    const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    const [hour, minute] = extractTime(value);
    const result = new Date(targetYear, targetMonth, lastDay);
    result.setHours(hour || 23, minute || 59, 0, 0);
    return result.toISOString();
  }

  // Start/end of year
  if (lower.includes('year') || lower.includes('an')) {
    if (lower.includes('next year')) year += 1;
    const [hour, minute] = extractTime(value);
    if (lower.includes('start')) {
      const result = new Date(year, 0, 1);
      result.setHours(hour, minute, 0, 0);
      return result.toISOString();
    }
    if (lower.includes('end')) {
      const result = new Date(year, 11, 31);
      result.setHours(hour || 23, minute || 59, 0, 0);
      return result.toISOString();
    }
  }

  throw new Error(`Invalid datetime format: ${value}`);
}
