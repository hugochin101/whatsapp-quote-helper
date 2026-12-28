export const CATALOGUE = [
  { sku: 'A4-PAPER', name: 'A4 copy paper (5 reams)', zh: 'A4紙', unit: 'box', unitZh: '箱', price: 168, stock: 420, aliases: ['a4紙', 'a4 paper', 'a4', '影印紙', 'copy paper'] },
  { sku: 'A3-PAPER', name: 'A3 copy paper (5 reams)', zh: 'A3紙', unit: 'box', unitZh: '箱', price: 245, stock: 35, aliases: ['a3紙', 'a3 paper', 'a3'] },
  { sku: 'CARTON-M', name: 'Medium carton boxes (20)', zh: '中紙箱', unit: 'pack', unitZh: '包', price: 96, stock: 150, aliases: ['中紙箱', 'medium carton', 'carton box', '紙箱'] },
  { sku: 'BUBBLE', name: 'Bubble wrap roll', zh: '氣泡紙', unit: 'roll', unitZh: '卷', price: 58, stock: 80, aliases: ['氣泡紙', '泡泡紙', 'bubble wrap'] },
  { sku: 'TAPE', name: 'Packing tape roll', zh: '封箱膠紙', unit: 'roll', unitZh: '卷', price: 8, stock: 2000, aliases: ['封箱膠紙', '膠紙', 'packing tape', 'tape'] },
  { sku: 'TONER', name: 'HP 26A toner cartridge', zh: '碳粉', unit: 'pc', unitZh: '個', price: 420, stock: 12, aliases: ['碳粉', '墨盒', 'toner'] },
  { sku: 'PALLET', name: 'Plastic pallet', zh: '膠卡板', unit: 'pc', unitZh: '個', price: 180, stock: 0, aliases: ['膠卡板', '卡板', 'pallet'] },
];

export const STAFF = ['amy (sales)', 'amy', 'me', '我'];

export const HOLIDAYS = ['2026-12-25', '2026-12-26', '2027-01-01'];

export const BULK_QTY = 100;
export const BULK_DISCOUNT = 0.05;

const ALIASES = CATALOGUE
  .flatMap(p => p.aliases.map(a => ({ alias: a, product: p })))
  .sort((a, b) => b.alias.length - a.alias.length);

export function findProduct(text) {
  const t = text.toLowerCase();
  for (const { alias, product } of ALIASES) {
    const i = t.indexOf(alias);
    if (i !== -1) return { product, alias, index: i };
  }
  return null;
}

export function bySku(sku) {
  return CATALOGUE.find(p => p.sku === sku) || null;
}
