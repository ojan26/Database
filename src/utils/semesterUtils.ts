export interface SemesterPeriod {
  tahunPelajaran: string;
  semester: 'Ganjil' | 'Genap';
  startYear: number;
  endYear: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  defaultMonth: string; // YYYY-MM
  dateRangeLabel: string;
}

const MONTH_NAME_TO_NUMBER: Record<string, string> = {
  januari: '01',
  jan: '01',
  februari: '02',
  feb: '02',
  pebruari: '02',
  maret: '03',
  mar: '03',
  april: '04',
  apr: '04',
  mei: '05',
  juni: '06',
  jun: '06',
  juli: '07',
  jul: '07',
  agustus: '08',
  ags: '08',
  agu: '08',
  september: '09',
  sep: '09',
  sept: '09',
  oktober: '10',
  okt: '10',
  november: '11',
  nov: '11',
  nopember: '11',
  desember: '12',
  des: '12',
};

export function parseTahunPelajaranYears(
  tahunPelajaran?: string | null
): { startYear: number; endYear: number; normalized: string } {
  const raw = String(tahunPelajaran || '').trim();
  const match = raw.match(/(\d{4})\s*[/\-]\s*(\d{4})/);
  if (match) {
    const startYear = Number(match[1]);
    const endYear = Number(match[2]);
    if (startYear >= 2000 && endYear >= startYear && endYear <= 2100) {
      return { startYear, endYear, normalized: `${startYear}/${endYear}` };
    }
  }
  const single = raw.match(/(\d{4})/);
  if (single) {
    const startYear = Number(single[1]);
    if (startYear >= 2000 && startYear <= 2100) {
      return {
        startYear,
        endYear: startYear + 1,
        normalized: `${startYear}/${startYear + 1}`,
      };
    }
  }
  return { startYear: 2026, endYear: 2027, normalized: '2026/2027' };
}

export function getSemesterPeriod(
  tahunPelajaran?: string | null,
  semester?: string | null
): SemesterPeriod {
  const { startYear, endYear, normalized } = parseTahunPelajaranYears(tahunPelajaran);
  const semNormalized: 'Ganjil' | 'Genap' =
    String(semester || '').trim().toLowerCase() === 'genap' ? 'Genap' : 'Ganjil';

  if (semNormalized === 'Genap') {
    return {
      tahunPelajaran: normalized,
      semester: 'Genap',
      startYear,
      endYear,
      startDate: `${endYear}-01-01`,
      endDate: `${endYear}-06-30`,
      defaultMonth: `${endYear}-01`,
      dateRangeLabel: `Jan–Jun ${endYear}`,
    };
  }

  return {
    tahunPelajaran: normalized,
    semester: 'Ganjil',
    startYear,
    endYear,
    startDate: `${startYear}-07-01`,
    endDate: `${startYear}-12-31`,
    defaultMonth: `${startYear}-07`,
    dateRangeLabel: `Jul–Des ${startYear}`,
  };
}

export function parseDateToIso(raw?: string | null): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed === '-') return null;

  // YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss...
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const d = dmyMatch[1].padStart(2, '0');
    const m = dmyMatch[2].padStart(2, '0');
    const y = dmyMatch[3];
    if (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  // D Bulan YYYY (e.g. "18 Juli 2026")
  const textMatch = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (textMatch) {
    const d = textMatch[1].padStart(2, '0');
    const m = MONTH_NAME_TO_NUMBER[textMatch[2].toLowerCase()];
    const y = textMatch[3];
    if (m && Number(d) >= 1 && Number(d) <= 31) {
      return `${y}-${m}-${d}`;
    }
  }

  return null;
}

export function isDateInSemesterPeriod(
  rawDate: string | undefined | null,
  period: SemesterPeriod
): boolean {
  const iso = parseDateToIso(rawDate);
  if (!iso) return false;
  return iso >= period.startDate && iso <= period.endDate;
}

export function filterItemsBySemesterPeriod<T>(
  items: T[],
  getDate: (item: T) => string | undefined | null,
  period: SemesterPeriod
): T[] {
  return items.filter((item) => isDateInSemesterPeriod(getDate(item), period));
}

export function resolveMonthForSemester(
  currentMonth: string,
  period: SemesterPeriod,
  availableDates: string[] = []
): string {
  const minMonth = period.startDate.slice(0, 7);
  const maxMonth = period.endDate.slice(0, 7);

  if (currentMonth && currentMonth >= minMonth && currentMonth <= maxMonth) {
    return currentMonth;
  }

  // Prefer the most recent month that actually has attendance records in this semester
  const monthsInPeriod = availableDates
    .map((d) => parseDateToIso(d))
    .filter((iso): iso is string => Boolean(iso && iso >= period.startDate && iso <= period.endDate))
    .map((iso) => iso.slice(0, 7))
    .sort((a, b) => b.localeCompare(a));

  if (monthsInPeriod.length > 0) {
    return monthsInPeriod[0];
  }

  // Fall back to current real-world month if inside this semester, else start month of semester
  const now = new Date();
  const todayMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (todayMonth >= minMonth && todayMonth <= maxMonth) {
    return todayMonth;
  }

  return period.defaultMonth;
}
