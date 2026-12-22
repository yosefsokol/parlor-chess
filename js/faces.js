/* The characters' faces, drawn as small SVGs on a 64 x 64 grid. */
'use strict';
(function (root) {
  const eye = (x, y, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#1c1a17"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.34}" fill="#fff"/>`;
  const line = (d, w = 1.6, c = '#1c1a17') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const F = {
    // a small mouse with enormous ears
    pip: ['#c9dbe6', `
      <circle cx="15" cy="22" r="13" fill="#9a9aa5"/><circle cx="49" cy="22" r="13" fill="#9a9aa5"/>
      <circle cx="15" cy="22" r="8.500" fill="#f0b7bd"/><circle cx="49" cy="22" r="8.500" fill="#f0b7bd"/>
      <path d="M32 20c12 0 18 9 18 18 0 10-9 17-18 17s-18-7-18-17c0-9 6-18 18-18z" fill="#b3b3bd"/>
      <ellipse cx="32" cy="46" rx="9" ry="6.500" fill="#dcdce3"/>
      ${eye(24.5, 36, 3.6)}${eye(39.5, 36, 3.6)}
      <ellipse cx="32" cy="42.500" rx="3" ry="2.300" fill="#d9707f"/>
      ${line('M32 45v2.500M28 48.500c1.500 1.600 6.500 1.600 8 0')}
      ${line('M20 44l-9-2M20 47l-9 2M44 44l9-2M44 47l9 2', 1, '#5d5d68')}`],
    // a duck with a distracted look
    dabble: ['#a9d5cf', `
      <path d="M32 9c14 0 20 10 20 21 0 14-8 25-20 25S12 44 12 30C12 19 18 9 32 9z" fill="#f6cf4a"/>
      <path d="M28 11c-1-5 2-7 3-7 0 2 1 3 3 2-1 2-1 3 0 5z" fill="#f6cf4a"/>
      <circle cx="22.500" cy="27" r="6.500" fill="#fff"/><circle cx="41.500" cy="27" r="6.500" fill="#fff"/>
      ${eye(24, 25, 3)}${eye(43, 28.5, 3)}
      <path d="M17 41c0-5 7-8 15-8s15 3 15 8-7 7-15 7-15-2-15-7z" fill="#ee8a2c"/>
      ${line('M17.500 41c6 2.500 23 2.500 29 0', 1.6, '#a7560f')}
      <circle cx="28" cy="37" r=".9" fill="#a7560f"/><circle cx="36" cy="37" r=".9" fill="#a7560f"/>`],
    // a rabbit in a headband, already late
    juniper: ['#f1c9b2', `
      <path d="M20 28C12 20 13 3 19 3s9 13 9 22z" fill="#fbf5ec"/><path d="M44 28c8-8 7-25 1-25s-9 13-9 22z" fill="#fbf5ec"/>
      <path d="M21 24c-4-6-4-15-1.500-15S24 17 24 23z" fill="#f0b2b4"/><path d="M43 24c4-6 4-15 1.500-15S40 17 40 23z" fill="#f0b2b4"/>
      <circle cx="32" cy="40" r="18" fill="#fbf5ec"/>
      <path d="M14.600 35c10-6.500 25-6.500 34.800 0l.5 4.500c-10.500-6-25.300-6-35.800 0z" fill="#d2453b"/>
      ${eye(25, 42, 3.3)}${eye(39, 42, 3.3)}
      ${line('M20.500 38.500l6.500 1.500M43.500 38.500L37 40', 1.8)}
      <path d="M29.700 46.500h4.600L32 49z" fill="#e0737f"/>
      ${line('M32 49v1.500M28.500 51.500c1.500 1 5.500 1 7 0')}
      <path d="M30 52h4v3.500h-4z" fill="#fff" stroke="#b9ad9b" stroke-width=".8"/>`],
    // an old tortoise with round spectacles
    moss: ['#e7dbb0', `
      <path d="M7 58c0-20 11-33 25-33s25 13 25 33z" fill="#6f7f3f"/>
      ${line('M20 58c0-12 4-22 12-27 8 5 12 15 12 27M9 47h13M42 47h13', 1.6, '#4d5a29')}
      <path d="M32 10c10 0 16 8 16 18 0 12-7 21-16 21s-16-9-16-21c0-10 6-18 16-18z" fill="#a9bd72"/>
      <path d="M20 41c3 6 7 8 12 8s9-2 12-8c-6 3-18 3-24 0z" fill="#c4d392"/>
      <circle cx="24.500" cy="28" r="6.500" fill="#fffdf2" stroke="#6b4f1c" stroke-width="1.600"/><circle cx="39.500" cy="28" r="6.500" fill="#fffdf2" stroke="#6b4f1c" stroke-width="1.600"/>
      ${line('M31 28h2', 1.6, '#6b4f1c')}${eye(25, 29, 2.5)}${eye(39, 29, 2.5)}
      ${line('M21 26c2-1.500 5-1.500 7 0M36 26c2-1.500 5-1.500 7 0', 1.4, '#6f7f3f')}
      ${line('M25.500 40.500c4 2.500 9 2.500 13 0')}
      <circle cx="30.500" cy="35.500" r=".8" fill="#4d5a29"/><circle cx="33.500" cy="35.500" r=".8" fill="#4d5a29"/>`],
    // the friendliest dog in the parlor
    biscuit: ['#bcd3ef', `
      <path d="M32 11c13 0 19 9 19 21 0 13-8 22-19 22s-19-9-19-22c0-12 6-21 19-21z" fill="#d79a55"/>
      <path d="M14 17C5 18 4 34 8 41c4 3 8-1 9-8 1-6 2-12-3-16zM50 17c9 1 10 17 6 24-4 3-8-1-9-8-1-6-2-12 3-16z" fill="#8f5a2a"/>
      <path d="M32 11c4 7 4 16 3 23h-6c-1-7-1-16 3-23z" fill="#f7ead6"/>
      <ellipse cx="32" cy="42" rx="11.500" ry="9" fill="#f7ead6"/>
      ${eye(23, 30, 3.4)}${eye(41, 30, 3.4)}
      <ellipse cx="32" cy="37" rx="4.200" ry="3" fill="#2a211b"/>
      <path d="M28 45h8v6c0 5-8 5-8 0z" fill="#e8707c"/>${line('M32 40v4M24.500 43c2 3 5.500 3 7.500 1 2 2 5.500 2 7.500-1')}${line('M32 46v5', 1, '#b84a58')}`],
    // a cat who is not impressed
    marigold: ['#cdbfe0', `
      <path d="M11 34L12 8l15 10h10L52 8l1 26c0 13-9 21-21 21s-21-8-21-21z" fill="#e88f3a"/>
      <path d="M15.500 14l1 10 7-5zM48.500 14l-1 10-7-5z" fill="#f4b9a8"/>
      ${line('M32 18v7M26.500 19.500l1 5M37.500 19.500l-1 5M12 36l6 1M12 41l6-1M52 36l-6 1M52 41l-6-1', 2, '#b9621a')}
      <ellipse cx="32" cy="44.500" rx="10" ry="7" fill="#fbeedd"/>
      <path d="M18 33c2-4 9-4 11 0-2 4-9 4-11 0zM35 33c2-4 9-4 11 0-2 4-9 4-11 0z" fill="#cfe07a"/>
      <ellipse cx="23.500" cy="33" rx="1.500" ry="2.800" fill="#1c1a17"/><ellipse cx="40.500" cy="33" rx="1.500" ry="2.800" fill="#1c1a17"/>
      ${line('M17 31.500c3-2.500 9-2.500 12.500 0M34.500 31.500c3.500-2.500 9.500-2.500 12.500 0', 2)}
      <path d="M29.500 40h5L32 42.700z" fill="#d9656f"/>${line('M32 43v2M27.500 46.500c2 1 3.500.5 4.500-1.500 1 2 2.500 2 4.500.5')}
      ${line('M19 44l-9-1M19 47l-9 2M45 44l9-1M45 47l9 2', 1, '#fff')}`],
    // a fox detective in a deerstalker-ish cap
    ferris: ['#b9cba9', `
      <path d="M10 30L13 13l13 9h12l13-9 3 17c0 14-13 25-22 26-9-1-22-12-22-26z" fill="#d8622b"/>
      <path d="M10 34c6-1 13 3 22 13 9-10 16-14 22-13-1 12-13 21.500-22 22-9-.5-21-10-22-22z" fill="#fbf1e4"/>
      <path d="M12 24c0-11 9-18 20-18s20 7 20 18c-12-5-28-5-40 0z" fill="#8a7350"/>
      ${line('M22 8.500c-2 3-3 7-3.500 12M42 8.500c2 3 3 7 3.500 12M32 6v14.500M14 17c11-4 25-4 36 0', 1.1, '#c9b283')}
      <path d="M8 27c14-8 34-8 48 0-2 2-4 2-6 1-11-4-25-4-36 0-2 1-4 1-6-1z" fill="#6d5a3d"/>
      ${eye(22.5, 34, 3)}${eye(41.5, 34, 3)}
      ${line('M18 30.500l8 1.500M46 30.500L38 32', 1.8)}
      <ellipse cx="32" cy="48" rx="3.600" ry="2.700" fill="#1c1a17"/>${line('M32 51v1.500M29 53c2 1.200 5 .8 7-1')}`],
    // an owl who has seen every opening
    odalys: ['#c8c2dd', `
      <path d="M12 12c5 4 9 5 13 5h14c4 0 8-1 13-5 2 6 2 12 0 16 2 16-6 28-20 28S10 44 12 28c-2-4-2-10 0-16z" fill="#7a5c43"/>
      <path d="M32 34c9 0 14 6 14 12-3 6-8 10-14 10s-11-4-14-10c0-6 5-12 14-12z" fill="#d8c3a2"/>
      ${line('M25 45l2 2 2-2M31 45l2 2 2-2M37 45l2 2 1-1M28 50l2 2 2-2M34 50l2 2 1.500-1.500', 1.2, '#8c6b49')}
      <circle cx="22.500" cy="27.500" r="9.500" fill="#f3e6cd"/><circle cx="41.500" cy="27.500" r="9.500" fill="#f3e6cd"/>
      <circle cx="22.500" cy="27.500" r="6" fill="#f0ae2e"/><circle cx="41.500" cy="27.500" r="6" fill="#f0ae2e"/>
      ${eye(22.5, 27.5, 3.6)}${eye(41.5, 27.5, 3.6)}
      <path d="M29 32h6l-3 7z" fill="#e39a2b"/>
      ${line('M14 17c5 5 11 6 18 9 7-3 13-4 18-9', 2.2, '#573f2c')}
      <circle cx="41.500" cy="27.500" r="9.800" fill="none" stroke="#c9a227" stroke-width="1.500"/>${line('M50 32.500c3 6 2 12 0 16', 1, '#c9a227')}`],
    // the dragon who keeps the fire
    cinder: ['#5b2a2a', `
      <path d="M17 22C11 17 8 9 10 4c5 2 12 7 14 13zM47 22c6-5 9-13 7-18-5 2-12 7-14 13z" fill="#e6cf9c"/>
      <path d="M32 12c12 0 18 8 19 18 .5 6-3 9-4 14-1.500 7-7 12-15 12s-13.500-5-15-12c-1-5-4.500-8-4-14 1-10 7-18 19-18z" fill="#3f8f6b"/>
      <path d="M32 8l3.500 7h-7zM32 15l3 6h-6z" fill="#e8a13a"/>
      <path d="M9 30l6-3 1 9zM55 30l-6-3-1 9z" fill="#2f6f53"/>
      <path d="M20 45c1-6 6-8 12-8s11 2 12 8c-1 6-6 10-12 10s-11-4-12-10z" fill="#6fb88f"/>
      <path d="M17.500 30c3-4.500 9-4 11 .5-3 3-9 3-11-.5zM46.500 30c-3-4.500-9-4-11 .5 3 3 9 3 11-.5z" fill="#ffd34d"/>
      <ellipse cx="23.500" cy="29.800" rx="1.200" ry="2.900" fill="#1c1a17"/><ellipse cx="40.500" cy="29.800" rx="1.200" ry="2.900" fill="#1c1a17"/>
      ${line('M15.500 25l13 4M48.500 25l-13 4', 2.4, '#23573f')}
      <ellipse cx="27.500" cy="42" rx="1.600" ry="1.100" fill="#23573f"/><ellipse cx="36.500" cy="42" rx="1.600" ry="1.100" fill="#23573f"/>
      ${line('M23.500 47.500c5 3 12 3 17 0', 1.8, '#1f4a37')}<path d="M26 48.300l1.500 3 1.500-2.500zM35 48.800l1.500 2.500 1.500-3z" fill="#fff"/>`],
  };
  /** A face as SVG markup. The stylesheet makes it round. */
  function face(id, cls = '') {
    const [bg, art] = F[id];
    return `<svg class="face ${cls}" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/>${art}</svg>`;
  }
  const API = { face, ids: Object.keys(F) };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Faces = API;
})(typeof window !== 'undefined' ? window : globalThis);
