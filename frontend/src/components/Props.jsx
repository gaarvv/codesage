// Pieces of scenery, drawn standing on (0, 0) so they can be placed anywhere.
const at = ({ x = 0, y = 0, s = 1, flip }) => `translate(${x} ${y}) scale(${flip ? -s : s} ${s})`

export const Cloud = ({ fill = '#fff', opacity = 0.85, ...p }) => (
  <g className="cloud" transform={at(p)} fill={fill} opacity={opacity}><rect x="-70" y="-14" width="140" height="14" rx="7" /><rect x="-42" y="-27" width="86" height="20" rx="10" /><rect x="-16" y="-38" width="42" height="24" rx="12" /></g>
)
export const Pine = ({ fill, dark, ...p }) => (
  <g transform={at(p)}><rect x="-3" y="-12" width="6" height="12" fill={dark ?? '#4a3020'} /><path fill={fill} d="M0-84 17-52H9L23-28H13L28-8H-28L-13-28H-23L-9-52H-17Z" /></g>
)
export const Oak = ({ fill, light, ...p }) => (
  <g transform={at(p)}><path d="M-5 0-3-34H3L5 0Z" fill="#5a3c28" /><circle cx="-16" cy="-44" r="18" fill={fill} /><circle cx="16" cy="-42" r="17" fill={fill} /><circle cy="-60" r="22" fill={fill} /><circle cx="-8" cy="-64" r="11" fill={light} opacity="0.55" /></g>
)
export const Blossom = ({ fill = '#ee86b0', light = '#fbc3d7', deep = '#d85f93', ...p }) => (
  <g transform={at(p)}>
    <path d="M-7 0C-5-20-9-30-22-44M-1-26C4-38 14-42 24-50M-7 0H7C4-16 3-30 2-56" fill="none" stroke="#5c3b3b" strokeWidth="7" strokeLinecap="round" />
    <circle cx="-28" cy="-54" r="19" fill={deep} /><circle cx="28" cy="-58" r="20" fill={deep} /><circle cx="-10" cy="-76" r="24" fill={fill} /><circle cx="18" cy="-80" r="21" fill={fill} /><circle cx="-34" cy="-66" r="14" fill={fill} /><circle cx="38" cy="-68" r="13" fill={fill} /><circle cx="2" cy="-92" r="15" fill={light} /><circle cx="-18" cy="-84" r="10" fill={light} /><circle cx="30" cy="-86" r="9" fill={light} />
  </g>
)
export const Boat = ({ sail = '#fff8e6', hull = '#e4572e', ...p }) => (
  <g transform={at(p)}><path d="M-26-10H28L18 2H-18Z" fill={hull} /><path d="M2-12V-62L30-16Z" fill={sail} /><path d="M-2-12V-52L-22-16Z" fill={sail} opacity="0.8" /></g>
)
export const Lighthouse = p => (
  <g transform={at(p)}>
    <path d="M-15 0-10-96H10L15 0Z" fill="#fff8e6" /><path d="M-13.800-24-12.500-48H12.500L13.800-24ZM-11.200-72-10-96H10L11.200-72Z" fill="#e4572e" />
    <rect x="-15" y="-103" width="30" height="7" rx="2" fill="#15454f" /><rect x="-8" y="-120" width="16" height="17" fill="#ffd45e" /><path d="M-11-120 0-134 11-120Z" fill="#15454f" /><path d="M-4 0V-14A4 4 0 0 1 4-14V0Z" fill="#15454f" />
  </g>
)
export const House = ({ wall = '#fff8e6', roof = '#e4572e', glow = '#8fc9cc', ...p }) => (
  <g transform={at(p)}><rect x="-22" y="-28" width="44" height="28" fill={wall} /><path d="M-28-27 0-50 28-27Z" fill={roof} /><rect x="-15" y="-20" width="10" height="10" fill={glow} /><path d="M4 0V-18H15V0Z" fill={roof} opacity="0.8" /></g>
)
export const Block = ({ w = 50, h = 110, fill, glow, step = false, ...p }) => (
  <g transform={at(p)}>
    <rect x={-w / 2} y={-h} width={w} height={h} fill={fill} />{step && <rect x={-w / 4} y={-h - 16} width={w / 2} height="17" fill={fill} />}
    {glow && Array.from({ length: Math.floor((h - 14) / 17) }, (_, r) => Array.from({ length: Math.floor((w - 8) / 13) }, (_, c) => ((r * 7 + c * 5 + w + h) % 5 < 3) && <rect key={`${r}.${c}`} x={-w / 2 + 7 + c * 13} y={-h + 10 + r * 17} width="7" height="9" fill={glow} opacity={(r + c + h) % 3 ? 0.95 : 0.5} />))}
  </g>
)
export const ClockTower = ({ fill = '#33225f', glow = '#ffe3a6', accent = '#ff6a45', ...p }) => (
  <g transform={at(p)}><rect x="-20" y="-150" width="40" height="150" fill={fill} /><path d="M-27-150H27L0-204Z" fill={accent} /><rect x="-25" y="-154" width="50" height="8" fill={accent} /><circle cy="-122" r="14" fill={glow} /><path d="M0-131V-122L7-118" stroke={fill} strokeWidth="3" fill="none" strokeLinecap="round" /><path d="M-6 0V-30A6 6 0 0 1 6-30V0Z" fill={glow} /></g>
)
export const Lookout = ({ wood = '#8a5f3c', roof = '#d8552f', ...p }) => (
  <g transform={at(p)}><path d="M-20 0-11-88M20 0 11-88M-18-20 13-62M18-20-13-62" stroke={wood} strokeWidth="5" strokeLinecap="round" /><rect x="-24" y="-94" width="48" height="8" fill={wood} /><rect x="-18" y="-116" width="36" height="22" fill="#fff8e0" /><rect x="-13" y="-111" width="9" height="11" fill={wood} /><rect x="4" y="-111" width="9" height="11" fill={wood} /><path d="M-26-115 0-136 26-115Z" fill={roof} /></g>
)
export const Peak = ({ w = 200, h = 200, fill, snow = '#fff', ...p }) => (
  <g transform={at(p)}><path d={`M${-w / 2} 0 0 ${-h} ${w / 2} 0Z`} fill={fill} /><path d={`M0 ${-h} ${w * 0.17} ${-h * 0.66} ${w * 0.07} ${-h * 0.72} ${w * 0.01} ${-h * 0.6} ${-w * 0.07} ${-h * 0.71} ${-w * 0.15} ${-h * 0.7}Z`} fill={snow} /></g>
)
export const Sheep = p => (
  <g transform={at(p)}><path d="M-6 0V-7M6 0V-7" stroke="#3a3f55" strokeWidth="3" /><rect x="-12" y="-17" width="24" height="13" rx="6.500" fill="#fff" /><circle cx="13" cy="-15" r="4.500" fill="#3a3f55" /></g>
)
export const Mushroom = p => <g transform={at(p)}><rect x="-3" y="-9" width="6" height="9" fill="#fff8e0" /><path d="M-11-8A11 10 0 0 1 11-8Z" fill="#d8552f" /><circle cx="-3" cy="-12" r="2" fill="#fff8e0" /><circle cx="4" cy="-11" r="1.500" fill="#fff8e0" /></g>
export const Lamp = ({ glow = '#ffd27a', post = '#0b0820', ...p }) => <g transform={at(p)}><path d="M0 0V-40" stroke={post} strokeWidth="4" /><circle cy="-46" r="15" fill={glow} opacity="0.25" /><circle cy="-46" r="7" fill={glow} /></g>

/** A station building: the end of every line. */
export const Station = ({ wall = '#fff8e6', roof, trim, glow = '#ffd45e', ...p }) => (
  <g transform={at(p)}>
    <rect x="-62" y="-40" width="124" height="40" fill={wall} /><path d="M-70-39H70L54-58H-54Z" fill={roof} />
    <rect x="-20" y="-78" width="40" height="78" fill={wall} /><path d="M-27-77 0-102 27-77Z" fill={roof} /><circle cy="-60" r="10" fill="#fff" stroke={trim} strokeWidth="3" /><path d="M0-66V-60H4" stroke={trim} strokeWidth="2.500" fill="none" />
    <path d="M-9 0V-24A9 9 0 0 1 9-24V0Z" fill={trim} />{[-48, -31, 31, 48].map(x => <rect key={x} x={x - 5.500} y="-29" width="11" height="15" rx="5" fill={glow} />)}
  </g>
)
