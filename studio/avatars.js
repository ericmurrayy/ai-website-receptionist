// Kept self-contained so exported widgets use exactly the same artwork.
function avatarSvg(id) {
  const ink = '#142942';
  const draw = (background, artwork) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="100%" height="100%" aria-hidden="true" focusable="false">
    <circle cx="48" cy="48" r="48" fill="${background}"/>
    <g fill="none" stroke="${ink}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">${artwork}</g>
  </svg>`;

  if (id === 'spark') return draw('#EAE5FF', `
    <path fill="#A28AFF" d="M41 14C46 37 51 44 73 49C51 54 46 61 41 84C36 61 31 54 9 49C31 44 36 37 41 14Z"/>
    <path stroke="none" fill="#7755DD" d="M41 75Q39 65 33 59Q43 52 46 38Q51 46 64 49Q46 54 41 75Z"/>
    <path stroke="#FFF" stroke-width="4" d="M28 49Q36 46 39 38"/>
    <path fill="#FFCF48" stroke-width="3" d="M68 10Q70 22 81 24Q70 26 68 38Q66 26 55 24Q66 22 68 10Z"/>
    <path d="M70 63V77M63 70H77M19 23V31M15 27H23"/>
  `);

  if (id === 'chat') return draw('#CCF5EA', `
    <path fill="#FFF" d="M42 42H68Q84 42 84 58Q84 66 76 70L78 79L66 74H50Q36 74 36 62Z"/>
    <path stroke="none" fill="#C9DFEA" d="M75 46Q75 68 53 68H39V46Z"/>
    <path fill="#23C8AD" d="M34 17H48C62 17 72 27 72 40S62 63 48 63H36L17 74L20 59Q10 52 10 40C10 27 20 17 34 17Z"/>
    <path stroke="none" fill="#0FAA97" d="M69 35C69 51 57 54 46 54H33L21 62L20 69L35 61H48C62 61 72 51 69 35Z"/>
    <path stroke="#A1F9E1" d="M20 32Q24 24 36 24"/>
    <g fill="#FFF" stroke="none"><circle cx="27" cy="41" r="4.6"/><circle cx="41" cy="41" r="4.6"/><circle cx="55" cy="41" r="4.6"/></g>
  `);

  if (id === 'trade') return draw('#FFE5DB', `
    <path fill="#7795AF" d="M30 36V24Q30 17 37 17H59Q66 17 66 24V36H58V25H38V36Z"/>
    <rect x="14" y="40" width="68" height="36" rx="7" fill="#E34F41"/>
    <path stroke="none" fill="#B83439" d="M16 49H80V69Q80 74 75 74H21Q16 74 16 68H70Q74 68 74 64V57H16Z"/>
    <path fill="#FF7753" d="M12 49V42Q12 31 23 31H73Q84 31 84 42V49Q84 52 81 52H15Q12 52 12 49Z"/>
    <path stroke="#FFB08F" d="M20 40Q20 37 25 37H51"/>
    <g fill="#FFE598" stroke-width="3.2">
      <rect x="25" y="45" width="11" height="15" rx="2.5"/>
      <rect x="60" y="45" width="11" height="15" rx="2.5"/>
    </g>
    <path stroke-width="3" d="M44 63H52"/>
  `);

  if (id === 'bolt') return draw('#D9ECFF', `
    <path fill="#FFD355" d="M50 12H72L55 40H76L34 86L42 54H19Z"/>
    <path fill="#FFA62A" stroke="none" d="M38 78L47 48H26L23 52H45ZM38 78L59 45H69Z"/>
    <path stroke="#FFF4B4" stroke-width="4.4" d="M39 39L54 19H60"/>
    <path d="M15 27L22 31M28 16L31 22M72 70L79 74M65 77L68 83"/>
  `);

  const helmet = id !== 'bot';
  const head = `
    <rect x="9" y="44" width="78" height="21" rx="8" fill="${helmet ? '#FFB62A' : '#FF888A'}"/>
    <rect x="16" y="27" width="64" height="54" rx="21" fill="#FFF"/>
    <path stroke="none" fill="#C4DCE9" d="M18 56Q23 74 39 74H57Q74 74 78 56V60Q78 79 59 79H37Q18 79 18 60Z"/>
    <rect x="23" y="40" width="50" height="31" rx="14" fill="${ink}" stroke="none"/>
    <path stroke="#294760" stroke-width="3" d="M28 53Q29 45 38 45H53"/>
    ${helmet ? `
      <path stroke="#55F7DD" stroke-width="6.8" d="M35 52V58M61 52V58"/>
      <path stroke="#FFF" stroke-width="3" d="M43 60Q48 66 53 60"/>` : `
      <path stroke="#55F7DD" stroke-width="4" d="M29 55Q35 45 41 55M55 55Q61 45 67 55"/>
      <path stroke="#FF9196" stroke-width="3" d="M30 60H34M62 60H66"/>
      <path stroke="#FFF" stroke-width="3" d="M41 59Q48 70 55 59"/>`}
  `;
  if (!helmet) return draw('#D7F4FF', `
    <path d="M48 18V31"/><circle cx="48" cy="15" r="7" fill="#FF888A"/>${head}
  `);

  return draw('#FFF0BE', `
    ${head}
    <path fill="#FFCA32" d="M17 36Q19 11 48 11Q77 11 79 36Z"/>
    <path stroke="none" fill="#F59A13" d="M19 35Q19 32 20 30H61Q71 29 67 19Q75 24 77 35Z"/>
    <path stroke="#FFF2A3" stroke-width="4" d="M26 28Q29 21 36 19"/>
    <path fill="#FFD751" d="M42 28L40 13Q40 9 44 9H52Q56 9 56 13L54 28" stroke-width="3.2"/>
    <path fill="#FFBD20" d="M15 34Q48 31 81 34Q86 35 85 39Q84 43 79 43Q48 40 17 43Q12 43 11 39Q10 35 15 34Z"/>
    <path stroke="#FFEB84" stroke-width="2.5" d="M17 38Q29 36.5 48 36.5"/>
  `);
}
