/** New special-engine business defaults (Abacco special engine): hotel room types and rooms, liquor categories. */
const HOTEL = [
  { name: 'Standard Queen', baseRateCents: 12900, maxOccupancy: 2, rooms: [['101', '1'], ['102', '1'], ['103', '1'], ['104', '1']] },
  { name: 'Deluxe King', baseRateCents: 17900, maxOccupancy: 3, rooms: [['201', '2'], ['202', '2'], ['203', '2']] },
  { name: 'Suite', baseRateCents: 29900, maxOccupancy: 4, rooms: [['301', '3']] },
];
const HOTEL_CATEGORIES = [['Food & beverage', '#B45309'], ['Minibar', '#7C3AED'], ['Laundry', '#0EA5E9'], ['Services', '#16A34A']];
const LIQUOR_CATEGORIES = [['Beer', '#CA8A04'], ['Wine', '#881337'], ['Spirits', '#7C2D12'], ['Cider & seltzer', '#65A30D'], ['Mixers & non-alcoholic', '#0EA5E9']];

export async function provisionSpecial(tx, { accountId, business, type }) {
  const s = { accountId, businessId: business.id };
  if (type.key === 'HOTEL') {
    for (const t of HOTEL) {
      const rt = await tx.hotelRoomType.create({ data: { ...s, name: t.name, baseRateCents: t.baseRateCents, maxOccupancy: t.maxOccupancy } });
      await tx.hotelRoom.createMany({ data: t.rooms.map(([number, floor]) => ({ ...s, roomTypeId: rt.id, number, floor })) });
    }
  }
  const cats = type.key === 'HOTEL' ? HOTEL_CATEGORIES : type.key === 'LIQUOR_WHOLESALER' ? LIQUOR_CATEGORIES : [];
  let i = 0;
  for (const [name, color] of cats) await tx.category.create({ data: { ...s, name, color, sortOrder: i++ } });
  if (type.key === 'LIQUOR_WHOLESALER') await tx.unit.createMany({ data: [['each', 'Each'], ['case', 'Case'], ['keg', 'Keg'], ['l', 'Litre']].map(([code, name]) => ({ ...s, code, name })), skipDuplicates: true });
}
