/**
 * Table shape → how it is drawn (shared by the Tables grid, the read-only floor plan and the floor plan editor).
 * `outline` is the border/radius look, `grid` sizes the card on the Tables grid, `size` is the default footprint
 * (px) a new table, or a table whose shape is changed, gets on the floor plan.
 */
export const TABLE_SHAPE = {
  square: { label: 'Square', size: { width: 100, height: 100 }, outline: 'rounded-xl', grid: 'aspect-square w-full max-w-[190px]' },
  round: { label: 'Round', size: { width: 110, height: 110 }, outline: 'rounded-[50%]', grid: 'aspect-square w-full max-w-[190px] px-6' },
  rect: { label: 'Rectangle', size: { width: 180, height: 100 }, outline: 'rounded-lg', grid: 'aspect-[16/9] min-h-[112px] w-full' },
  booth: { label: 'Booth', size: { width: 160, height: 110 }, outline: 'rounded-t-[2.5rem] rounded-b-lg border-t-[10px]', grid: 'aspect-[16/10] min-h-[120px] w-full' },
  bar: { label: 'Bar', size: { width: 240, height: 60 }, outline: 'rounded-md border-b-[8px]', grid: 'min-h-[96px] w-full' },
};

/** Shape config for a table; unknown or missing shapes draw as square. */
export const tableShape = (shape) => TABLE_SHAPE[shape] || TABLE_SHAPE.square;

/** Options for shape pickers, in the order of TABLE_SHAPE. */
export const SHAPE_OPTIONS = Object.entries(TABLE_SHAPE).map(([value, s]) => ({ value, label: s.label }));

/**
 * Where a table is drawn on the floor plan. Round tables are always circles: a round table saved with a
 * non-square size (tables made before shapes had their own sizes) is drawn as the largest circle that fits its
 * saved box, centred in it, so it never shows as an oval. Other shapes use the saved box as it is.
 */
export function tableBox(t) {
  const { posX = 0, posY = 0, width = 100, height = 100 } = t;
  if (t.shape !== 'round' || width === height) return { left: posX, top: posY, width, height };
  const side = Math.min(width, height);
  return { left: posX + Math.round((width - side) / 2), top: posY + Math.round((height - side) / 2), width: side, height: side };
}
