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
export const Star = ({ filled, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="m12 3.500 2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17.100 6.700 20l1.100-6L3.400 9.800l6-.8L12 3.500Z" /></svg>
)
export const Train = p => <Icon {...p}><rect x="5" y="3" width="14" height="14" rx="4" /><path d="M5 11h14M9 14.200h.01M15 14.200h.01M8.500 17 6 21M15.500 17l2.500 4" /></Icon>
