/** Money is integer sen everywhere (1 MYR = 100 sen); this is the only place it becomes text. */
export type Sen = number;

const formatter = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', minimumFractionDigits: 2 });

/** 1250 -> "RM 12.50" */
export function formatSen(value: Sen): string {
  return formatter
    .format(value / 100)
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/^RM(?=\d)/, 'RM ');
}
