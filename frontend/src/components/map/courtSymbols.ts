import L from 'leaflet';
import type { Classification } from '../../domain/types';

export const courtSymbols = {
  camera: { label: 'Camera only', shape: '<circle cx="12" cy="12" r="4.6"/>' },
  metal: { label: 'Metal only', shape: '<path d="M10.3 3.2h3.4v7.1h7.1v3.4h-7.1v7.1h-3.4v-7.1H3.2v-3.4h7.1z"/>' },
  fusion: { label: 'Camera + metal', shape: '<path d="M12 2.6 21.4 12 12 21.4 2.6 12z"/><circle cx="12" cy="12" r="2.4" class="court-fusion-core"/>' },
} as const;

export type CourtKind = keyof typeof courtSymbols;
export const courtKind: Record<Classification, CourtKind> = {
  confirmed: 'fusion', unconfirmed_visual: 'camera', unresolved_metal: 'metal',
};

export function courtGlyph(kind: CourtKind) {
  // All markup comes from the fixed symbol definitions above.
  return `<svg class="court-glyph court-${kind}" viewBox="0 0 24 24" aria-hidden="true">${courtSymbols[kind].shape}</svg>`;
}

function makeIcon(kind: CourtKind) {
  return L.divIcon({
    className: `court-pin court-${kind}`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -12],
    html: `<span class="court-pulse" aria-hidden="true"></span>${courtGlyph(kind)}`,
  });
}

export const courtIcons = { camera: makeIcon('camera'), metal: makeIcon('metal'), fusion: makeIcon('fusion') };
