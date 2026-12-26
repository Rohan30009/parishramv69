/** The 13 questions that exist twice. Left: the duplicate. Right: the ID its history is filed under. Both records are kept. */
export const ALIASES: Readonly<Record<string, string>> = {
  'pre-2022-q65': 'pre-jipro-23-q58',
  'pre-2022-q70': 'pre-jipro-23-q59',
  'upsc-pre-2428': 'pre-ado-25-q97',
  'pre-jipro-23-q26': 'pre-cce-2011-q60',
  'pre-ado-25-q96': 'upsc-pre-358',
  'pre-cce-2014-q11': 'pre-cce-2015-q10',
  'upsc-pre-2394': 'upsc-pre-44',
  'upsc-pre-223': 'upsc-pre-203',
  'upsc-pre-627': 'upsc-pre-242',
  'upsc-pre-1783': 'upsc-pre-250',
  'upsc-pre-853': 'upsc-pre-254',
  'upsc-pre-2504': 'upsc-pre-664',
  'upsc-pre-2458': 'upsc-pre-2025',
};
export const survivingId = (id: string) => ALIASES[id] ?? id;
