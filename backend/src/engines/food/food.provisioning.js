/** Defaults for a new food business: floor + tables and kitchen stations by type. Runs inside provisioning (system tx). */
const LAYOUT = {
  RESTAURANT: { areas: [['Main floor', 8, 4], ['Patio', 4, 4]], stations: [['Kitchen', 'kitchen', 15], ['Bar', 'bar', 5]] },
  PUB_BAR: { areas: [['Bar', 6, 2], ['Lounge', 6, 4]], stations: [['Bar', 'bar', 5], ['Kitchen', 'kitchen', 15]] },
  COFFEE_SHOP: { areas: [['Café', 6, 2]], stations: [['Barista bar', 'barista', 5], ['Kitchen', 'kitchen', 10]] },
  JUICE_CENTER: { areas: [], stations: [['Juice counter', 'juice', 5]] },
  // Fast food: no table service (dine-in guests collect at the counter); grill, fryer and drinks / desserts stations.
  FAST_FOOD: { areas: [], stations: [['Grill', 'grill', 6], ['Fryer', 'kitchen', 6], ['Drinks & desserts', 'cold', 3]] },
};

export async function provisionFood(tx, { accountId, business, type }) {
  const layout = LAYOUT[type.key] || LAYOUT.RESTAURANT;
  const scoped = { accountId, businessId: business.id };
  let sort = 0;
  for (const [name, count, capacity] of layout.areas) {
    const area = await tx.foodFloorArea.create({ data: { ...scoped, name, sortOrder: sort++ } });
    for (let i = 1; i <= count; i += 1) {
      await tx.foodTable.create({ data: { ...scoped, areaId: area.id, name: `${name === 'Main floor' || name === 'Café' ? '' : name[0]}${i}`, capacity, posX: ((i - 1) % 4) * 140 + 20, posY: Math.floor((i - 1) / 4) * 140 + 20, shape: name === 'Bar' ? 'bar' : 'square' } });
    }
  }
  sort = 0;
  for (const [name, kind, targetMinutes] of layout.stations) await tx.foodKitchenStation.create({ data: { ...scoped, name, kind, targetMinutes, printerKey: kind, sortOrder: sort++ } });
  if (type.key === 'RESTAURANT') for (const [name, rate] of [['Own delivery', 0], ['Marketplace A', 25]]) await tx.foodDeliveryChannel.create({ data: { ...scoped, name, commissionRate: rate } });
}
