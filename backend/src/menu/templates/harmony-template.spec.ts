import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { harmonyDiningTemplate } from './harmony-dining.template';
import type { MenuTemplate } from './template.types';

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Document lines the template claims to cover, in order. */
function templateSourceLines(t: MenuTemplate): string[] {
  const out: string[] = [];
  const push = (l: string) => {
    if (out[out.length - 1] !== norm(l)) out.push(norm(l)); // "Chapati \ tandoori roti" feeds two items
  };
  for (const c of t.categories) {
    if (c.heading) push(c.heading);
    for (const i of c.items ?? []) i.source.forEach(push);
    for (const s of c.subcategories ?? []) {
      if (s.heading) push(s.heading);
      for (const i of s.items) i.source.forEach(push);
    }
  }
  return out;
}

describe('Harmony menu template vs menu.docx', () => {
  const doc = readFileSync(
    join(__dirname, '../../../test/fixtures/harmony-menu-source.txt'),
    'utf8',
  )
    .split('\n')
    .map(norm)
    .filter(Boolean);

  it('covers every line of the source document, in order, with nothing extra', () => {
    expect(templateSourceLines(harmonyDiningTemplate)).toEqual(doc);
  });

  it('has the 14 documented categories', () => {
    expect(harmonyDiningTemplate.categories.map((c) => c.name)).toEqual([
      'Appetizers', 'Soup', 'Snacks', 'Typical Nepalese Cuisine',
      'Must Eat in Nepal', 'Nepali Thali (Dal Bhat)', 'Round the Clock',
      'Our Main Courses', 'From the Maharaja Kitchen', 'Choices of Curry',
      'Pasand Ki Chawal', 'Pasand Ki Dal', 'Choices of Side Dishes', 'Desserts',
    ]);
  });

  it('uses only variant groups and values that are defined', () => {
    const groups = new Map(
      harmonyDiningTemplate.variantGroups.map((g) => [g.key, g.values]),
    );
    for (const c of harmonyDiningTemplate.categories) {
      const items = [...(c.items ?? []), ...(c.subcategories ?? []).flatMap((s) => s.items)];
      for (const i of items) {
        for (const vg of i.variantGroups ?? []) {
          const defined = groups.get(vg.group);
          expect(defined).toBeDefined();
          for (const v of vg.values ?? []) expect(defined).toContain(v);
        }
      }
    }
  });

  it('has unique item keys and never sets a price or dietary label', () => {
    const keys: string[] = [];
    for (const c of harmonyDiningTemplate.categories) {
      const items = [...(c.items ?? []), ...(c.subcategories ?? []).flatMap((s) => s.items)];
      for (const i of items) {
        keys.push(i.key);
        expect(Object.keys(i)).not.toEqual(expect.arrayContaining(['price']));
        expect(Object.keys(i)).not.toEqual(expect.arrayContaining(['dietary']));
      }
    }
    expect(new Set(keys).size).toBe(keys.length);
  });
});
