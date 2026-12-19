import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * Reorderable list: drag the grip (touch: press and hold), use the keyboard (space, arrows),
 * or tap the up/down buttons.
 */
export function SortableList<T extends { id: string }>({ items, onReorder, render }: { items: T[]; onReorder: (ids: string[]) => void; render: (item: T) => ReactNode }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map((i) => i.id);
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    onReorder(arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    onReorder(arrayMove(ids, i, j));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="card divide-y divide-line overflow-hidden">
          {items.map((it, i) => (
            <Item key={it.id} id={it.id} first={i === 0} last={i === items.length - 1} onUp={() => move(i, -1)} onDown={() => move(i, 1)}>
              {render(it)}
            </Item>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function Item({ id, children, first, last, onUp, onDown }: { id: string; children: ReactNode; first: boolean; last: boolean; onUp: () => void; onDown: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined, position: 'relative' }}
      className={isDragging ? 'bg-raised shadow-float' : 'bg-card'}
    >
      <div className="flex min-h-[56px] items-center gap-1 pl-1 pr-2">
        <button type="button" aria-label="Drag to reorder" className="flex h-11 w-9 touch-none items-center justify-center text-faint" {...attributes} {...listeners}>
          <GripVertical size={18} />
        </button>
        <div className="min-w-0 flex-1">{children}</div>
        <button type="button" aria-label="Move up" disabled={first} onClick={onUp} className="flex h-11 w-9 items-center justify-center text-faint disabled:opacity-20">
          <ArrowUp size={16} />
        </button>
        <button type="button" aria-label="Move down" disabled={last} onClick={onDown} className="flex h-11 w-9 items-center justify-center text-faint disabled:opacity-20">
          <ArrowDown size={16} />
        </button>
      </div>
    </div>
  );
}
