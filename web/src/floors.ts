/** How floors read on a building. The floor data itself arrives with the unlocked map data. */
export type Floors = [string, string, string][];
export type Where = { label: string; low: number; high: number };
/** Where a company sits: a floor or a range, or only how many floors it has. */
export function floorOf(F: Floors, address: string, company: string, given: string | null): Where | null {
  const text = F.find(([a, c]) => a === address && company.startsWith(c))?.[2] ?? given;
  if (!text) return null;
  const top = /^top\s+(\d+)/i.exec(text);
  if (top) return { label: `Top ${top[1]}`, low: 0, high: 0 };
  const all = /^all\s+(\d+)\s+floors/i.exec(text);
  if (all) return { label: `1–${all[1]}`, low: 1, high: +all[1] };
  const count = /^(\d+)\s+(full\s+)?floors/i.exec(text);
  if (count) return { label: `${count[1]} floors`, low: 0, high: 0 };
  const more = /^(?:floors? )?(\d+), (\d+) to (\d+)$/i.exec(text);
  if (more) return { label: `${more[1]}, ${more[2]}–${more[3]}`, low: +more[1], high: +more[3] };
  const range = /(\d+)\s*(?:to|and|-)\s*(\d+)/.exec(text);
  if (range) return { label: `${range[1]}${/\band\b/.test(range[0]) && +range[2] - +range[1] > 1 ? ', ' : '–'}${range[2]}`, low: +range[1], high: +range[2] };
  const one = /\d+/.exec(text);
  return one ? { label: one[0], low: +one[0], high: +one[0] } : { label: text, low: 0, high: 0 };
}
