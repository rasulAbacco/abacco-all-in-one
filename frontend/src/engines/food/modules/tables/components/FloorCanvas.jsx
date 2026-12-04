import { TableCard } from './TableCard.jsx';
import { tableBox } from './tableShape.js';

/** Read-only floor plan: tables placed by their saved position, size, rotation and shape. */
export function FloorCanvas({ tables, currency, onSelect, selectedId }) {
  const w = Math.max(600, ...tables.map((t) => t.posX + t.width + 20));
  const h = Math.max(360, ...tables.map((t) => t.posY + t.height + 20));
  return (
    <div className="overflow-auto rounded-2xl border bg-[radial-gradient(circle,#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(circle,rgb(255_255_255/0.12)_1px,transparent_1px)] [background-size:20px_20px]">
      <div className="relative" style={{ width: w, height: h }}>
        {tables.map((t) => (
          <div key={t.id} className="absolute" style={{ ...tableBox(t), transform: `rotate(${t.rotation || 0}deg)` }}>
            <TableCard table={t} currency={currency} compact textRotation={-(t.rotation || 0)} onClick={() => onSelect(t)} selected={selectedId === t.id} style={{ width: '100%', height: '100%' }} />
          </div>
        ))}
      </div>
    </div>
  );
}
