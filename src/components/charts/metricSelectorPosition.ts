export interface FloatingBoxCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export interface PopupCoords {
  top: number;
  left: number;
  width: number;
  side: 'right' | 'left' | 'bottom';
}

export const DROPDOWN_WIDTH = 340;
export const GUIDE_POPUP_WIDTH = 310;
export const VIEWPORT_MARGIN = 10;
export const GAP = 8;

export function calcDropdownCoords(
  triggerRect: DOMRect,
  viewportWidth: number,
  viewportHeight: number,
): { coords: FloatingBoxCoords; narrow: boolean } {
  const narrow = viewportWidth < 680;
  const width = Math.min(DROPDOWN_WIDTH, viewportWidth - VIEWPORT_MARGIN * 2);
  let left = triggerRect.left;
  if (left + width > viewportWidth - VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN);
  }

  const spaceBelow = viewportHeight - triggerRect.bottom - VIEWPORT_MARGIN - 4;
  const spaceAbove = triggerRect.top - VIEWPORT_MARGIN - 4;
  const desiredHeight = narrow ? 430 : 390;

  let top = triggerRect.bottom + 4;
  let maxHeight = Math.min(desiredHeight, Math.max(220, spaceBelow));

  if (spaceBelow < 260 && spaceAbove > spaceBelow) {
    maxHeight = Math.min(desiredHeight, Math.max(220, spaceAbove));
    top = Math.max(VIEWPORT_MARGIN, triggerRect.top - maxHeight - 4);
  }

  return { coords: { top, left, width, maxHeight }, narrow };
}

export function calcHoverGuideCoords(
  dropdownCoords: FloatingBoxCoords,
  optionRect: DOMRect | undefined,
  viewportWidth: number,
  viewportHeight: number,
): PopupCoords | null {
  if (viewportWidth < 680) return null;

  const popupWidth = Math.min(GUIDE_POPUP_WIDTH, viewportWidth - VIEWPORT_MARGIN * 2);
  const rightSpace =
    viewportWidth - (dropdownCoords.left + dropdownCoords.width + GAP) - VIEWPORT_MARGIN;
  const leftSpace = dropdownCoords.left - GAP - VIEWPORT_MARGIN;

  let side: 'right' | 'left' | 'bottom' = 'right';
  let left = dropdownCoords.left + dropdownCoords.width + GAP;

  if (rightSpace >= popupWidth) {
    side = 'right';
    left = dropdownCoords.left + dropdownCoords.width + GAP;
  } else if (leftSpace >= popupWidth) {
    side = 'left';
    left = dropdownCoords.left - popupWidth - GAP;
  } else {
    side = 'bottom';
    left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(dropdownCoords.left, viewportWidth - popupWidth - VIEWPORT_MARGIN),
    );
  }

  const estimatedPopupHeight = 225;
  let top = optionRect ? optionRect.top - 12 : dropdownCoords.top;
  if (side === 'bottom') {
    top = Math.min(
      viewportHeight - estimatedPopupHeight - VIEWPORT_MARGIN,
      dropdownCoords.top + dropdownCoords.maxHeight + GAP,
    );
  } else {
    top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(top, viewportHeight - estimatedPopupHeight - VIEWPORT_MARGIN),
    );
  }

  return { top, left, width: popupWidth, side };
}

export function calcInfoPopoverCoords(
  btnRect: DOMRect,
  viewportWidth: number,
  viewportHeight: number,
): PopupCoords {
  const width = Math.min(GUIDE_POPUP_WIDTH, viewportWidth - VIEWPORT_MARGIN * 2);
  const estimatedHeight = 230;

  let left = btnRect.left;
  if (left + width > viewportWidth - VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN);
  }

  let top = btnRect.bottom + 6;
  if (
    top + estimatedHeight > viewportHeight - VIEWPORT_MARGIN &&
    btnRect.top - estimatedHeight - 6 > VIEWPORT_MARGIN
  ) {
    top = btnRect.top - estimatedHeight - 6;
  } else {
    top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(top, viewportHeight - estimatedHeight - VIEWPORT_MARGIN),
    );
  }

  return { top, left, width, side: 'bottom' };
}
