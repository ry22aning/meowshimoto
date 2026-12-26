// Authentic Chess.com Game Review move classifications, colors, badge SVGs, and coach avatar

export const CLASSIFICATIONS = {
  brilliant: {
    key: 'brilliant',
    label: 'Brilliant',
    short: '!!',
    color: '#1baca6',
    accent: '#26c2a3',
    bgSoft: 'rgba(38, 194, 163, 0.16)',
    border: 'rgba(38, 194, 163, 0.55)',
    order: 0,
    description: 'A great sacrifice that finds the strongest continuation'
  },
  great: {
    key: 'great',
    label: 'Great',
    short: '!',
    color: '#5c8bb0',
    accent: '#749bbf',
    bgSoft: 'rgba(92, 139, 176, 0.16)',
    border: 'rgba(92, 139, 176, 0.5)',
    order: 1,
    description: 'A critical move that finds the only good idea'
  },
  best: {
    key: 'best',
    label: 'Best',
    short: '★',
    color: '#81b64c',
    accent: '#96c959',
    bgSoft: 'rgba(129, 182, 76, 0.16)',
    border: 'rgba(129, 182, 76, 0.55)',
    order: 2,
    description: 'The engine’s top recommended move'
  },
  excellent: {
    key: 'excellent',
    label: 'Excellent',
    short: '👍',
    color: '#96bc4b',
    accent: '#a9ce5d',
    bgSoft: 'rgba(150, 188, 75, 0.14)',
    border: 'rgba(150, 188, 75, 0.45)',
    order: 3,
    description: 'Nearly as strong as the best move'
  },
  good: {
    key: 'good',
    label: 'Good',
    short: '✓',
    color: '#95b776',
    accent: '#a4c485',
    bgSoft: 'rgba(149, 183, 118, 0.12)',
    border: 'rgba(149, 183, 118, 0.35)',
    order: 4,
    description: 'A solid move that keeps the game steady'
  },
  book: {
    key: 'book',
    label: 'Book',
    short: 'B',
    color: '#a88865',
    accent: '#d08b44',
    bgSoft: 'rgba(208, 139, 68, 0.14)',
    border: 'rgba(208, 139, 68, 0.4)',
    order: 5,
    description: 'An established opening theory move'
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Inaccuracy',
    short: '?!',
    color: '#f7c631',
    accent: '#ffd24d',
    bgSoft: 'rgba(247, 198, 49, 0.14)',
    border: 'rgba(247, 198, 49, 0.45)',
    order: 6,
    description: 'A slight slip that gives the opponent chances'
  },
  mistake: {
    key: 'mistake',
    label: 'Mistake',
    short: '?',
    color: '#e58f2a',
    accent: '#f0a243',
    bgSoft: 'rgba(229, 143, 42, 0.15)',
    border: 'rgba(229, 143, 42, 0.48)',
    order: 7,
    description: 'A clear error that drops evaluation'
  },
  miss: {
    key: 'miss',
    label: 'Miss',
    short: '✕',
    color: '#ee6b5e',
    accent: '#ff7d70',
    bgSoft: 'rgba(238, 107, 94, 0.15)',
    border: 'rgba(238, 107, 94, 0.48)',
    order: 8,
    description: 'Failed to punish an opponent’s mistake'
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    short: '??',
    color: '#ca3431',
    accent: '#e04542',
    bgSoft: 'rgba(202, 52, 49, 0.2)',
    border: 'rgba(202, 52, 49, 0.65)',
    order: 9,
    description: 'A critical mistake that loses significant winning chances'
  }
};

export const CLASSIFICATION_ORDER = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder'
];

export function getBadgeSVG(type, size = 24) {
  const c = CLASSIFICATIONS[type] || CLASSIFICATIONS.good;
  const glyph = (() => {
    switch (type) {
      case 'brilliant':
        return `<text x="16" y="21.5" text-anchor="middle" fill="#ffffff" font-family="Inter, 'Segoe UI', system-ui, sans-serif" font-size="16.5" font-weight="900" letter-spacing="-1">!!</text>`;
      case 'great':
        return `<text x="16" y="22.2" text-anchor="middle" fill="#ffffff" font-family="Inter, 'Segoe UI', system-ui, sans-serif" font-size="19" font-weight="900">!</text>`;
      case 'best':
        return `<path d="M16 6.8l2.72 5.51 6.08.88-4.4 4.29 1.04 6.05L16 20.67l-5.44 2.86 1.04-6.05-4.4-4.29 6.08-.88L16 6.8z" fill="#ffffff"/>`;
      case 'excellent':
        return `<path d="M10.4 14.2H8.4c-.8 0-1.4.6-1.4 1.4v6.1c0 .8.6 1.4 1.4 1.4h2c.8 0 1.4-.6 1.4-1.4v-6.1c0-.8-.6-1.4-1.4-1.4zm12.9-.8c-.3-.6-.9-1-1.6-1h-4.1l.6-2.8c.1-.5 0-1-.3-1.4-.3-.4-.8-.7-1.4-.7h-.3l-3.7 5.7v8.9h7.8c.9 0 1.7-.6 1.9-1.5l1.3-5.3c.2-.6.1-1.3-.2-1.9z" fill="#ffffff" transform="translate(1,-0.4) scale(0.95)"/>`;
      case 'good':
        return `<path d="M9.5 16.6l4.3 4.3 8.8-9.2" fill="none" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`;
      case 'book':
        return `<path d="M8.5 10.2c2.8-.7 5.5-.1 7.5 1.5 2-1.6 4.7-2.2 7.5-1.5v11.6c-2.8-.7-5.5-.1-7.5 1.5-2-1.6-4.7-2.2-7.5-1.5V10.2z" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linejoin="round"/><line x1="16" y1="11.7" x2="16" y2="23" stroke="#ffffff" stroke-width="2"/>`;
      case 'inaccuracy':
        return `<text x="16" y="21.5" text-anchor="middle" fill="#2b2618" font-family="Inter, 'Segoe UI', system-ui, sans-serif" font-size="14.5" font-weight="900" letter-spacing="-0.6">?!</text>`;
      case 'mistake':
        return `<text x="16" y="22.2" text-anchor="middle" fill="#ffffff" font-family="Inter, 'Segoe UI', system-ui, sans-serif" font-size="19" font-weight="900">?</text>`;
      case 'miss':
        return `<path d="M10.5 10.5l11 11M21.5 10.5l-11 11" fill="none" stroke="#ffffff" stroke-width="3.8" stroke-linecap="round"/>`;
      case 'blunder':
        return `<text x="16" y="21.2" text-anchor="middle" fill="#ffffff" font-family="Inter, 'Segoe UI', system-ui, sans-serif" font-size="15.5" font-weight="900" letter-spacing="-1">??</text>`;
      default:
        return '';
    }
  })();

  return `<svg class="badge-svg badge-${type}" width="${size}" height="${size}" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-label="${c.label}">
    <circle cx="16" cy="16" r="15" fill="${c.color}" />
    <ellipse cx="16" cy="8.5" rx="9.5" ry="4.5" fill="#ffffff" opacity="0.16" />
    ${glyph}
  </svg>`;
}

export function getCoachAvatarSVG(mood = 'neutral') {
  return `<div class="coach-photo-frame mood-${mood}" title="Coach Meowshimoto">
    <img src="./assets/meowshimoto.jpg" alt="Coach Meowshimoto" class="coach-photo-img" draggable="false" />
    <span class="coach-name-tag">Meowshimoto</span>
  </div>`;
}

export const CHESS_LOGO_SVG = `<svg width="26" height="26" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
  <path d="M16 3c-2.9 0-5.2 2.3-5.2 5.1 0 1.7.8 3.2 2.1 4.2-2.7 1.3-4.6 4.1-4.6 7.3 0 1.5.4 2.9 1.2 4.1-2.6 1.5-4.3 4.2-4.6 7.2h22.2c-.3-3-2-5.7-4.6-7.2.8-1.2 1.2-2.6 1.2-4.1 0-3.2-1.9-6-4.6-7.3 1.3-1 2.1-2.5 2.1-4.2C21.2 5.3 18.9 3 16 3z" fill="#81b64c"/>
  <path d="M14.3 7.5a2 2 0 1 1 3.2-1.5" stroke="#dff3c7" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/>
</svg>`;
