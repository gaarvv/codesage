/** Sage, the stationmaster. Moods: calm, happy, thinking, worried. */
export default function Owl({ mood = 'calm', size = 72 }) {
  const lid = { calm: 0, happy: 0, thinking: 7, worried: 3 }[mood]
  const look = { calm: [0, 0], happy: [0, -1], thinking: [3, -4], worried: [0, 2] }[mood]
  return (
    <svg className={`owl owl-${mood}`} width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M14 58C14 34 28 22 50 22S86 34 86 58 72 95 50 95 14 82 14 58Z" fill="#8a5a3b" />
      <path d="M17 34C15 25 17 20 21 17 25 22 30 25 37 26ZM83 34C85 25 83 20 79 17 75 22 70 25 63 26Z" fill="#8a5a3b" />
      <path d="M28 70C28 56 38 52 50 52S72 56 72 70 64 93 50 93 28 84 28 70Z" fill="#f3dcb2" /><path d="M38 72q4 5 8 0m8 0q4 5 8 0M44 81q4 5 8 0" fill="none" stroke="#c99a62" strokeWidth="2.500" strokeLinecap="round" />
      <path d={mood === 'happy' ? 'M15 62C2 52 0 40 6 32 14 42 20 48 24 56ZM85 62C98 52 100 40 94 32 86 42 80 48 76 56Z' : 'M15 54C8 66 10 80 20 86 26 76 26 64 24 56ZM85 54C92 66 90 80 80 86 74 76 74 64 76 56Z'} fill="#6d4329" />
      {[35, 65].map(x => (
        <g key={x}><circle cx={x} cy="46" r="15" fill="#fff6e0" stroke="#6d4329" strokeWidth="3" />
          {mood === 'happy' ? <path d={`M${x - 7} 48q7-9 14 0`} fill="none" stroke="#2a1b12" strokeWidth="4" strokeLinecap="round" /> : <><circle cx={x + look[0]} cy={46 + look[1]} r="7" fill="#2a1b12" /><circle cx={x + look[0] + 2.500} cy={43.500 + look[1]} r="2.200" fill="#fff" /></>}
          {lid > 0 && <path d={`M${x - 14} ${32 + lid}A15 15 0 0 1 ${x + 14} ${32 + lid}Z`} fill="#8a5a3b" />}
        </g>
      ))}
      <path d="M50 52 44 58 50 65 56 58Z" fill="#f0a03c" />
      <path d="M24 24C28 10 72 10 76 24L74 30H26Z" fill="#10312b" /><path d="M22 29H78C80 34 74 36 50 36S20 34 22 29Z" fill="#0a211d" /><path d="M25 24C40 21 60 21 75 24L74.500 29H25.500Z" fill="#c2307a" /><circle cx="50" cy="19" r="4.500" fill="#f5b301" />
      <path d="M38 95v3m6-3v3m12-3v3m6-3v3" stroke="#f0a03c" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}
