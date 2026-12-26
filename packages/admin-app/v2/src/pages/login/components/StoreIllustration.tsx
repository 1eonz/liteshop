/** 登录页专用原创橱窗插画，几何坐标局限在 SVG 画布，色彩全部跟随共享主题。 */
export default function StoreIllustration() {
  return (
    <svg className="store-art" viewBox="0 0 660 440" aria-hidden="true" fill="none">
      {/* 窗外的日光和远景用浅色轮廓衬托门店，避免用真实受限商品作为登录素材。 */}
      <circle cx="330" cy="230" r="206" fill="var(--color-paper)" opacity=".58" />
      <path d="M54 365h552M22 395h600M88 136h37m-19-19v38M514 77h32m-16-16v32"
        stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" opacity=".42" />
      <ellipse cx="328" cy="397" rx="270" ry="18" fill="var(--color-accent)" opacity=".12" />
      {/* 前后错开的门面和雨棚，使用实体深色区分光照面。 */}
      <g stroke="var(--color-accent)" strokeWidth="4" strokeLinejoin="round">
        <path d="M158 146h331v245H158z" fill="var(--color-paper)" />
        <path d="M489 146l31 21v224h-31z" fill="var(--color-accent)" />
        <path d="M174 220h160v139H174zM354 219h112v172H354z" fill="var(--color-tint)" />
        <path d="M368 234h84v94h-84zM173 345h161v19H173z" fill="var(--color-paper)" />
        <path d="m203 271 35-35m-20 50 41-41m146 33 27-27m-11 32 12-12"
          opacity=".32" strokeLinecap="round" />
        <path d="M371 316h15" strokeLinecap="round" />
        <path d="M145 98h351l37 71v12H118v-12z" fill="var(--color-paper)" />
        <path d="M145 98h56l-15 71h-68zm117 0h57v71h-67zm117 0h59l18 71h-68zm117 0 37 71h-18z"
          fill="var(--color-accent)" />
        <path d="M118 169h415" />
        <path d="M118 169v16c0 33 68 33 68 0v-16zm134 0v16c0 33 67 33 67 0v-16zm136 0v16c0 33 68 33 68 0v-16z"
          fill="var(--color-accent)" />
        <path d="M186 169v16c0 33 66 33 66 0v-16zm133 0v16c0 33 69 33 69 0v-16zm137 0v16c0 33 77 33 77 0v-16z"
          fill="var(--color-paper)" />
        {/* 店门前的组货箱，深浅两面保留纸箱折痕和封签。 */}
        <path d="M410 343h102v57H410zM485 302h77v48h-77zM512 350h78v50h-78z"
          fill="var(--color-tint)" />
        <path d="M448 343h24v21h-24zM511 302h22v18h-22zM539 350h25v19h-25z"
          fill="var(--color-paper)" />
        <path d="M422 388h20m83 0h15" />
        {/* 左侧绿植形成向上伸展的动势。 */}
        <path d="M109 355c-6-76-37-65-58-106 66-5 58 65 58 106Zm2-11c-10-80 10-84 31-111 12 42-20 62-31 111Z"
          fill="var(--color-accent)" />
        <path d="M107 347c0-41-30-33-62-50 3 36 43 26 62 50Zm5 1c4-35 16-37 53-47-9 37-35 29-53 47Z"
          fill="var(--color-paper)" />
        <path d="M73 341h75l-11 59H84z" fill="var(--color-accent)" />
        <path d="M70 341h80v12H70z" fill="var(--color-paper)" />
      </g>
    </svg>
  )
}
