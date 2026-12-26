// Crisp Neo-inspired vector SVG chess pieces (viewBox 0 0 100 100)
// Styled for high legibility on both light (#ebecd0) and dark (#739552) squares.

export const PIECE_SVGS = {
  wP: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="wp-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#f2f0ec"/>
        <stop offset="100%" stop-color="#d4d0c8"/>
      </linearGradient>
    </defs>
    <path d="M50 18c-7.5 0-13.5 5.9-13.5 13.2 0 4.3 2.1 8.1 5.3 10.5-6.1 2.7-10.3 8.4-10.3 15 0 2.7.7 5.2 2 7.4C26.7 69.2 22 77 21 86c-.1 1 .7 2 1.8 2h54.4c1.1 0 1.9-1 1.8-2-1-9-5.7-16.8-12.5-21.9 1.3-2.2 2-4.7 2-7.4 0-6.6-4.2-12.3-10.3-15 3.2-2.4 5.3-6.2 5.3-10.5C63.5 23.9 57.5 18 50 18z" fill="url(#wp-g)" stroke="#262421" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M29 82c1-7 5-13.5 11.5-17.2h19C66 68.5 70 75 71 82H29z" fill="#e5e1d8" opacity="0.55"/>
    <path d="M39 58h22" stroke="#262421" stroke-width="3" stroke-linecap="round" opacity="0.18"/>
    <ellipse cx="45" cy="27" rx="4" ry="2.6" transform="rotate(-25 45 27)" fill="#ffffff" opacity="0.85"/>
  </svg>`,

  bP: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="bp-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5c5955"/>
        <stop offset="42%" stop-color="#3c3935"/>
        <stop offset="100%" stop-color="#22201d"/>
      </linearGradient>
    </defs>
    <path d="M50 18c-7.5 0-13.5 5.9-13.5 13.2 0 4.3 2.1 8.1 5.3 10.5-6.1 2.7-10.3 8.4-10.3 15 0 2.7.7 5.2 2 7.4C26.7 69.2 22 77 21 86c-.1 1 .7 2 1.8 2h54.4c1.1 0 1.9-1 1.8-2-1-9-5.7-16.8-12.5-21.9 1.3-2.2 2-4.7 2-7.4 0-6.6-4.2-12.3-10.3-15 3.2-2.4 5.3-6.2 5.3-10.5C63.5 23.9 57.5 18 50 18z" fill="url(#bp-g)" stroke="#171614" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <ellipse cx="45" cy="27" rx="4.2" ry="2.5" transform="rotate(-25 45 27)" fill="#8e8a84" opacity="0.5"/>
    <path d="M36 74c3-5.5 7-8.5 12-9" stroke="#7d7973" stroke-width="2.6" stroke-linecap="round" opacity="0.45" fill="none"/>
  </svg>`,

  wR: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="wr-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#f1efe9"/>
        <stop offset="100%" stop-color="#d2cec6"/>
      </linearGradient>
    </defs>
    <path d="M22 86h56v-7c0-3-2-5.5-5-6.2L68 68V40l6.5-5.5c1.6-1.3 2.5-3.2 2.5-5.3V17H65v9h-8v-9H43v9h-8v-9H23v12.2c0 2.1.9 4 2.5 5.3L32 40v28l-5 4.8c-3 .7-5 3.2-5 6.2v7z" fill="url(#wr-g)" stroke="#262421" stroke-width="4.2" stroke-linejoin="round"/>
    <path d="M26 35h48M32 42h36M32 67h36M23 76h54" stroke="#262421" stroke-width="3.2" stroke-linecap="round"/>
    <rect x="35" y="45" width="9" height="19" rx="2" fill="#ffffff" opacity="0.55"/>
    <path d="M24 78h52v6H24z" fill="#dfdbd2" opacity="0.6"/>
  </svg>`,

  bR: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="br-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5c5955"/>
        <stop offset="45%" stop-color="#3a3734"/>
        <stop offset="100%" stop-color="#211f1c"/>
      </linearGradient>
    </defs>
    <path d="M22 86h56v-7c0-3-2-5.5-5-6.2L68 68V40l6.5-5.5c1.6-1.3 2.5-3.2 2.5-5.3V17H65v9h-8v-9H43v9h-8v-9H23v12.2c0 2.1.9 4 2.5 5.3L32 40v28l-5 4.8c-3 .7-5 3.2-5 6.2v7z" fill="url(#br-g)" stroke="#171614" stroke-width="4.2" stroke-linejoin="round"/>
    <path d="M27 34.5h46M33 41.5h34M33 67h34M24 76h52" stroke="#8d8983" stroke-width="2.4" stroke-linecap="round" opacity="0.38"/>
    <rect x="36" y="45" width="6" height="18" rx="2" fill="#827e78" opacity="0.3"/>
  </svg>`,

  wN: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="wn-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#f2f0ec"/>
        <stop offset="100%" stop-color="#d2cec5"/>
      </linearGradient>
    </defs>
    <path d="M21 86h58v-6.5c0-3-2.1-5.5-5-6-2.5-27.5-9.5-46.5-24-52.5l-4-8c-.7-1.4-2.8-1.4-3.4.1L38 22c-1.5.5-3 1.2-4.3 2.1-4.8 3.2-10.2 9.4-14.2 16.4-2.1 3.7-3.4 7.7-2.6 11.1.9 3.7 4.7 6.3 8.8 5.9 3.1-.3 6.2-2.2 8.8-4.5 3.6-3.2 7.2-5 10.6-5.2-1.8 6.8-8.1 13.7-16.4 20-3.1 2.4-6 4.7-6.7 8.4L21 86z" fill="url(#wn-g)" stroke="#262421" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M22 76h54v7H22z" fill="#ddd9d0" opacity="0.55"/>
    <circle cx="38" cy="34.5" r="3" fill="#262421"/>
    <path d="M24 47c1.6-1 3.3-1.2 4.5-.5" stroke="#262421" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path d="M47 21c10 7 16.5 23 19.5 49" stroke="#262421" stroke-width="3.2" stroke-linecap="round" fill="none" opacity="0.22"/>
    <path d="M51 24c8 6.5 13 18 16 36" stroke="#ffffff" stroke-width="3" stroke-linecap="round" fill="none" opacity="0.6"/>
  </svg>`,

  bN: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="bn-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5d5a55"/>
        <stop offset="45%" stop-color="#3b3835"/>
        <stop offset="100%" stop-color="#211f1c"/>
      </linearGradient>
    </defs>
    <path d="M21 86h58v-6.5c0-3-2.1-5.5-5-6-2.5-27.5-9.5-46.5-24-52.5l-4-8c-.7-1.4-2.8-1.4-3.4.1L38 22c-1.5.5-3 1.2-4.3 2.1-4.8 3.2-10.2 9.4-14.2 16.4-2.1 3.7-3.4 7.7-2.6 11.1.9 3.7 4.7 6.3 8.8 5.9 3.1-.3 6.2-2.2 8.8-4.5 3.6-3.2 7.2-5 10.6-5.2-1.8 6.8-8.1 13.7-16.4 20-3.1 2.4-6 4.7-6.7 8.4L21 86z" fill="url(#bn-g)" stroke="#171614" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <ellipse cx="38" cy="34.5" rx="3.1" ry="2.8" fill="#d0ccc4"/>
    <path d="M24 47c1.6-1 3.3-1.2 4.5-.5" stroke="#a6a199" stroke-width="2.6" stroke-linecap="round" fill="none"/>
    <path d="M48 22c10.5 7 16.5 23.5 19.5 47" stroke="#8a8680" stroke-width="2.6" stroke-linecap="round" fill="none" opacity="0.4"/>
    <path d="M24 76h52" stroke="#827e78" stroke-width="2.4" stroke-linecap="round" opacity="0.35"/>
  </svg>`,

  wB: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="wb-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#f2f0ec"/>
        <stop offset="100%" stop-color="#d2cec6"/>
      </linearGradient>
    </defs>
    <path d="M50 10c-4.2 0-7.5 3.3-7.5 7.3 0 2.5 1.3 4.7 3.2 6-10.2 6.8-18.7 19.2-18.7 32.5 0 6.8 2.8 12.6 7.5 16.8L22 79c-2 1-3 3-3 5.2V86h62v-1.8c0-2.2-1-4.2-3-5.2l-12.5-6.4c4.7-4.2 7.5-10 7.5-16.8 0-13.3-8.5-25.7-18.7-32.5 1.9-1.3 3.2-3.5 3.2-6 0-4-3.3-7.3-7.5-7.3z" fill="url(#wb-g)" stroke="#262421" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M34 73h32M41 49h18M50 40v18" stroke="#262421" stroke-width="4" stroke-linecap="round"/>
    <path d="M40 31c2.2-3.2 4.8-5.5 7.4-7.1" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
    <path d="M23 81.5c9-2.8 18-4 27-4s18 1.2 27 4" stroke="#262421" stroke-width="2.8" fill="none" opacity="0.2"/>
  </svg>`,

  bB: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="bb-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5d5a55"/>
        <stop offset="45%" stop-color="#3b3835"/>
        <stop offset="100%" stop-color="#211f1c"/>
      </linearGradient>
    </defs>
    <path d="M50 10c-4.2 0-7.5 3.3-7.5 7.3 0 2.5 1.3 4.7 3.2 6-10.2 6.8-18.7 19.2-18.7 32.5 0 6.8 2.8 12.6 7.5 16.8L22 79c-2 1-3 3-3 5.2V86h62v-1.8c0-2.2-1-4.2-3-5.2l-12.5-6.4c4.7-4.2 7.5-10 7.5-16.8 0-13.3-8.5-25.7-18.7-32.5 1.9-1.3 3.2-3.5 3.2-6 0-4-3.3-7.3-7.5-7.3z" fill="url(#bb-g)" stroke="#171614" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M41.5 49h17M50 40.5v17" stroke="#d0ccc4" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M34 72.5h32" stroke="#8a8680" stroke-width="2.6" stroke-linecap="round" opacity="0.4"/>
    <path d="M39 33c2.5-3.6 5.2-6.2 8-8" stroke="#908c86" stroke-width="2.6" stroke-linecap="round" opacity="0.42"/>
  </svg>`,

  wQ: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="wq-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#f2f0ec"/>
        <stop offset="100%" stop-color="#d2cec6"/>
      </linearGradient>
    </defs>
    <path d="M24 85h52l3-8.5c.6-1.7 0-3.7-1.5-4.7L73 68l9.5-34.5L65 51 50 22 35 51 17.5 33.5 27 68l-4.5 3.8c-1.5 1-2.1 3-1.5 4.7L24 85z" fill="url(#wq-g)" stroke="#262421" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="50" cy="17.5" r="5.2" fill="url(#wq-g)" stroke="#262421" stroke-width="3.6"/>
    <circle cx="15" cy="29" r="4.8" fill="url(#wq-g)" stroke="#262421" stroke-width="3.6"/>
    <circle cx="85" cy="29" r="4.8" fill="url(#wq-g)" stroke="#262421" stroke-width="3.6"/>
    <circle cx="31.5" cy="21" r="4.6" fill="url(#wq-g)" stroke="#262421" stroke-width="3.6"/>
    <circle cx="68.5" cy="21" r="4.6" fill="url(#wq-g)" stroke="#262421" stroke-width="3.6"/>
    <path d="M28 69h44M26 77.5h48" stroke="#262421" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M31 61c6-2 13-3 19-3s13 1 19 3" stroke="#262421" stroke-width="2.6" stroke-linecap="round" opacity="0.22" fill="none"/>
  </svg>`,

  bQ: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="bq-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5d5a55"/>
        <stop offset="45%" stop-color="#3b3835"/>
        <stop offset="100%" stop-color="#211f1c"/>
      </linearGradient>
    </defs>
    <path d="M24 85h52l3-8.5c.6-1.7 0-3.7-1.5-4.7L73 68l9.5-34.5L65 51 50 22 35 51 17.5 33.5 27 68l-4.5 3.8c-1.5 1-2.1 3-1.5 4.7L24 85z" fill="url(#bq-g)" stroke="#171614" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="50" cy="17.5" r="5.2" fill="url(#bq-g)" stroke="#171614" stroke-width="3.6"/>
    <circle cx="15" cy="29" r="4.8" fill="url(#bq-g)" stroke="#171614" stroke-width="3.6"/>
    <circle cx="85" cy="29" r="4.8" fill="url(#bq-g)" stroke="#171614" stroke-width="3.6"/>
    <circle cx="31.5" cy="21" r="4.6" fill="url(#bq-g)" stroke="#171614" stroke-width="3.6"/>
    <circle cx="68.5" cy="21" r="4.6" fill="url(#bq-g)" stroke="#171614" stroke-width="3.6"/>
    <path d="M28 69h44M26 77.5h48" stroke="#9b968f" stroke-width="2.6" stroke-linecap="round" opacity="0.45"/>
    <path d="M31 61c6-2 13-3 19-3s13 1 19 3" stroke="#858079" stroke-width="2.2" stroke-linecap="round" opacity="0.35" fill="none"/>
  </svg>`,

  wK: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="wk-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="55%" stop-color="#f2f0ec"/>
        <stop offset="100%" stop-color="#d2cec6"/>
      </linearGradient>
    </defs>
    <path d="M50 11v18M42 18h16" stroke="#262421" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M50 12.5v16M43 18h14" stroke="#f5f3ef" stroke-width="2" stroke-linecap="round"/>
    <path d="M24 85h52l2.5-8c.6-2-.3-4-2-5.1L72 69c9.5-7.5 14-18.5 11.5-28.5-2-8-8.8-13.5-17-13.5-6.6 0-12.5 3.3-16.5 9.2-4-5.9-9.9-9.2-16.5-9.2-8.2 0-15 5.5-17 13.5C14 50.5 18.5 61.5 28 69l-4.5 2.9c-1.7 1.1-2.6 3.1-2 5.1L24 85z" fill="url(#wk-g)" stroke="#262421" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M50 36v32" stroke="#262421" stroke-width="3.2" stroke-linecap="round" opacity="0.22"/>
    <path d="M28 69h44M26 77.5h48" stroke="#262421" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M25 46c1-6 4.5-10.5 9.5-11.5" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" fill="none" opacity="0.8"/>
  </svg>`,

  bK: `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" class="piece-svg">
    <defs>
      <linearGradient id="bk-g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#5d5a55"/>
        <stop offset="45%" stop-color="#3b3835"/>
        <stop offset="100%" stop-color="#211f1c"/>
      </linearGradient>
    </defs>
    <path d="M50 11v18M42 18h16" stroke="#171614" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M50 12.5v15M43.5 18h13" stroke="#8f8a83" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
    <path d="M24 85h52l2.5-8c.6-2-.3-4-2-5.1L72 69c9.5-7.5 14-18.5 11.5-28.5-2-8-8.8-13.5-17-13.5-6.6 0-12.5 3.3-16.5 9.2-4-5.9-9.9-9.2-16.5-9.2-8.2 0-15 5.5-17 13.5C14 50.5 18.5 61.5 28 69l-4.5 2.9c-1.7 1.1-2.6 3.1-2 5.1L24 85z" fill="url(#bk-g)" stroke="#171614" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M50 36v32" stroke="#8c8780" stroke-width="2.4" stroke-linecap="round" opacity="0.32"/>
    <path d="M28 69h44M26 77.5h48" stroke="#9b968f" stroke-width="2.6" stroke-linecap="round" opacity="0.45"/>
    <path d="M26 46c1-6 4.5-10.5 9.5-11.5" stroke="#8f8a83" stroke-width="2.6" stroke-linecap="round" fill="none" opacity="0.42"/>
  </svg>`
};

export function getPieceSVG(code) {
  return PIECE_SVGS[code] || '';
}
