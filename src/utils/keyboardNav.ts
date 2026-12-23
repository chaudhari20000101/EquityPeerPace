import type { KeyboardEvent } from 'react';

/**
 * Computes the next item index for Left/Right/Home/End roving keyboard navigation.
 * Returns null when the pressed key does not trigger navigation or items is empty.
 */
export function resolveRovingArrowIndex(
  key: string,
  currentIndex: number,
  count: number,
): number | null {
  if (count <= 0) return null;
  const safeCurrent = currentIndex < 0 ? 0 : currentIndex;
  if (key === 'ArrowRight') return (safeCurrent + 1) % count;
  if (key === 'ArrowLeft') return (safeCurrent - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/**
 * Handles Left/Right/Home/End arrow navigation inside a `role="tablist"` or segmented
 * `role="group"` container, moving DOM focus to the target button and invoking `onSelect`.
 */
export function handleRovingArrowKeyDown<T extends string>(
  event: KeyboardEvent<HTMLElement>,
  items: readonly T[],
  activeItem: T,
  onSelect: (next: T) => void,
  itemSelector = 'button:not(:disabled)',
): void {
  const currentIdx = items.indexOf(activeItem);
  const nextIdx = resolveRovingArrowIndex(event.key, currentIdx, items.length);
  if (nextIdx === null) return;
  event.preventDefault();
  const nextItem = items[nextIdx];
  onSelect(nextItem);
  const controls = event.currentTarget.querySelectorAll<HTMLElement>(itemSelector);
  controls[nextIdx]?.focus();
}
