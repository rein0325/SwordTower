/** 技能與快捷欄的線條圖示（24×24，顏色跟著文字色） */
const PATHS = {
  whirlwind: (
    <>
      <path d="M12 3a9 9 0 0 1 8.6 6.4M21 12a9 9 0 0 1-6.6 8.7M9.3 20.6A9 9 0 0 1 4 7.9" />
      <path d="M12 7.5a4.5 4.5 0 1 1-4.3 3.2" />
      <path d="m17.5 9.8 3.3-.2.4-3.4M4.4 11.2 4 7.8l3.2-1" />
    </>
  ),
  thrust: (
    <>
      <path d="M8.5 15.5 20 4l-1.2 5.2-7.7 8.9z" fill="currentColor" fillOpacity=".35" />
      <path d="m6.8 13 4.2 4.2M8.9 15.1 5 19M3 10h5M3 6h9M13 21h3" />
    </>
  ),
  crescent: (
    <>
      <path d="M6 3c9 1 14 7 14 9s-5 8-14 9c5-3 6.5-6 6.5-9S11 6 6 3z" fill="currentColor" fillOpacity=".35" />
      <path d="M3 9h4M2.5 12h6M3 15h4" />
    </>
  ),
  quake: (
    <>
      <path d="M10.5 2h3v7l2.5 3-4 5-4-5 2.5-3z" fill="currentColor" fillOpacity=".35" />
      <path d="m2 19 4-2 2 3 4-2.5 4 2.5 2-3 4 2M4 13l1.5 1.5M20 13l-1.500 1.500" />
    </>
  ),
  potion: (
    <>
      <path d="M9 3h6M10 3v5l-4.300 7.400A3.700 3.700 0 0 0 8.900 21h6.200a3.700 3.700 0 0 0 3.200-5.600L14 8V3" />
      <path d="M7 14.500h10l1.200 2.200A2.700 2.700 0 0 1 15.800 20H8.200a2.700 2.700 0 0 1-2.400-3.300z" fill="currentColor" stroke="none" fillOpacity=".7" />
    </>
  ),
  food: (
    <>
      <path d="M3 12h18a9 8 0 0 1-6 7.500V21H9v-1.500A9 8 0 0 1 3 12z" fill="currentColor" fillOpacity=".35" />
      <path d="M8 9c-1.500-2 1.500-3 0-5M12 9c-1.500-2 1.500-3 0-5M16 9c-1.500-2 1.500-3 0-5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
};

export function SkillIcon({ id, size = 26 }) {
  return (
    <svg className="skill-icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[id]}
    </svg>
  );
}
