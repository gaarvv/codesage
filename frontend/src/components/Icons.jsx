// A small, consistent icon set. Decorative by default: label the button, not the icon.
const Icon = ({ size = 20, children, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>{children}</svg>
)
export const Flame = p => <Icon {...p}><path d="M12 3c1 4 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500 0 2 1 3 2 3 1.500-2 .5-5.500 1-9Z" /></Icon>
export const SoundOn = p => <Icon {...p}><path d="M4 10v4h3l5 4V6L7 10H4Z" /><path d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11" /></Icon>
export const SoundOff = p => <Icon {...p}><path d="M4 10v4h3l5 4V6L7 10H4Z" /><path d="m16 10 4 4m0-4-4 4" /></Icon>
export const Sun = p => <Icon {...p}><circle cx="12" cy="12" r="4" /><path d="M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1 1M17.400 17.400l1 1M5.600 18.400l1-1M17.400 6.600l1-1" /></Icon>
export const Moon = p => <Icon {...p}><path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500Z" /></Icon>
export const Check = p => <Icon {...p}><path d="m5 12.500 4.500 4.500L19 7.500" /></Icon>
export const Cross = p => <Icon {...p}><path d="m6.500 6.500 11 11m0-11-11 11" /></Icon>
export const Pause = p => <Icon {...p}><path d="M9 7v10M15 7v10" /></Icon>
export const Star = ({ filled, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="m12 3.500 2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17.100 6.700 20l1.100-6L3.400 9.800l6-.8L12 3.500Z" /></svg>
)
export const Person = p => <Icon {...p}><circle cx="12" cy="8" r="4" /><path d="M4.500 20a7.500 7.500 0 0 1 15 0" /></Icon>
export const Train = p => <Icon {...p}><rect x="5" y="3" width="14" height="14" rx="4" /><path d="M5 11h14M9 14.200h.01M15 14.200h.01M8.500 17 6 21M15.500 17l2.500 4" /></Icon>
export const Coin = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#b27d00" /><circle cx="12" cy="11" r="9.500" fill="#f5b301" /><circle cx="12" cy="11" r="6.500" fill="#ffd766" /><path d="M12 7.200v7.600M9.500 9.200h5M9.500 12.800h5" stroke="#8a5f00" strokeWidth="1.800" strokeLinecap="round" /></svg>
)
export const MapIcon = p => <Icon {...p}><circle cx="6" cy="18.500" r="2.500" /><circle cx="18" cy="5.500" r="2.500" /><path d="M8.500 18.500H15a3.250 3.250 0 0 0 0-6.500H9a3.250 3.250 0 0 1 0-6.500h6.500" /></Icon>
export const Pad = p => <Icon {...p}><path d="M7.500 7h9a5 5 0 0 1 4.900 4l.6 4.500a2.500 2.500 0 0 1-4.300 2L15.500 15h-7l-2.200 2.500a2.500 2.500 0 0 1-4.300-2L2.600 11a5 5 0 0 1 4.900-4ZM8 10v3M6.500 11.500h3M16 11.500h.01" /></Icon>
export const Code = p => <Icon {...p}><path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.500 5l-3 14" /></Icon>
export const Book = p => <Icon {...p}><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4ZM5 17a3 3 0 0 1 3-3h11M9 8h6" /></Icon>
export const Gift = p => <Icon {...p}><path d="M4 9h16v4H4zM6 13v7h12v-7M12 9v11M12 9c-2 0-5-.5-5-3s4-2.500 5 3c1-5.500 5-5.500 5-3s-3 3-5 3Z" /></Icon>
export const Spanner = p => <Icon {...p}><path d="M14.500 6.500a4.500 4.500 0 0 1 5.700-1.300l-3 3 .3 1.900 1.900.3 2.200-2.200a4.500 4.500 0 0 1-6 5.400L9 20.200a2.300 2.300 0 0 1-3.300-3.300l6.600-6.600a4.500 4.500 0 0 1 2.200-3.800Z" /></Icon>
export const Alarm = p => <Icon {...p}><path d="M6 18v-6a6 6 0 0 1 12 0v6M4 18h16v2.500H4zM12 12v3M12 2.500v1M4.500 5l.8.8M19.500 5l-.8.8" /></Icon>
export const Chevron = p => <Icon {...p}><path d="m6 9.500 6 6 6-6" /></Icon>
export const Box = p => <Icon {...p}><path d="M4 8.500 12 4l8 4.500v7L12 20l-8-4.500v-7ZM4 8.500l8 4.500 8-4.500M12 13v7" /></Icon>
export const Bars = p => <Icon {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
export const Again = p => <Icon {...p}><path d="M5 5v5h5M5.500 10a7.500 7.500 0 1 1-1 4.500" /></Icon>
export const Go = p => <Icon {...p} fill="currentColor"><path d="M8 5.500v13l10-6.500-10-6.500Z" /></Icon>
export const Table = p => <Icon {...p}><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M4 10h16M10 10v9" /></Icon>
export const Files = p => <Icon {...p}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5ZM14 3v5h5" /></Icon>
export const Bulb = p => <Icon {...p}><path d="M9.500 17.500h5M10.500 21h3M12 3a6 6 0 0 0-3.500 10.900c.6.500 1 1.200 1 2V16h5v-.1c0-.8.4-1.500 1-2A6 6 0 0 0 12 3Z" /></Icon>
export const Chat = p => <Icon {...p}><path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" /></Icon>
export const Leave = p => <Icon {...p}><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M9 12h11m-4-4 4 4-4 4" /></Icon>
export const Key = p => <Icon {...p}><circle cx="8" cy="15" r="4" /><path d="m11 12 8-8M16 7l3 3" /></Icon>
