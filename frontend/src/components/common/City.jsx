import { Recycle, MapPin, Leaf } from "lucide-react";

function Tower({ x, y, w, color }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={345 - y} fill={color} rx="3" />
      <rect
        x={w * 0.74}
        width={w * 0.26}
        height={345 - y}
        fill="#004e42"
        opacity=".17"
      />
      {Array.from({ length: Math.floor((330 - y) / 17) }, (_, i) => (
        <path
          key={i}
          d={`M7 ${13 + i * 17}h${w * 0.74 - 11}`}
          stroke="#ecfff9"
          strokeWidth="7"
          strokeDasharray="6 4"
          opacity=".78"
        />
      ))}
    </g>
  );
}
function Tree({ x, y, s }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cy="-43" rx="20" ry="37" fill="#36b980" />
      <path d="M0 -80Q39 -17 0 -6" fill="#09885e" />
      <path
        d="M0 0V-51M0 -28l-10 -12M0 -39l7 -10"
        stroke="#075744"
        strokeWidth="3"
      />
    </g>
  );
}
export default function City() {
  return (
    <svg
      viewBox="0 0 600 450"
      aria-label="Illustration of a recycling truck following a collection route through a green city"
      role="img"
    >
      <defs>
        <clipPath id="land">
          <path d="M18 307Q7 216 96 182C133 164 143 44 284 54S430 159 515 164C613 170 647 405 390 418S35 401 18 307" />
        </clipPath>
      </defs>
      <g clipPath="url(#land)">
        <rect width="600" height="450" fill="#d8f6ea" />
        <circle cx="411" cy="145" r="61" fill="#ffe39b" />
        <path d="M0 264Q101 144 240 252T600 179V400H0" fill="#a1e4c8" />
        {[
          [90, 215, 60, "#89d6bd"],
          [175, 166, 56, "#79cdb7"],
          [316, 203, 50, "#78cfb3"],
          [370, 149, 68, "#43b59e"],
          [447, 227, 38, "#6acfae"],
          [128, 244, 73, "#42b197"],
          [246, 111, 67, "#279788"],
          [211, 234, 64, "#9ee3cb"],
          [303, 250, 54, "#4abb99"],
          [405, 198, 52, "#b0eacf"],
        ].map(([x, y, w, color]) => (
          <Tower key={x} {...{ x, y, w, color }} />
        ))}
        <path
          d="M0 285Q113 264 213 310Q327 276 400 305Q518 218 610 268V460H0"
          fill="#56c98a"
        />
        <path d="M0 331Q142 289 308 332Q420 350 600 288V450H0" fill="#a6e699" />
        {[
          [72, 330, 1.6],
          [113, 321, 1],
          [175, 322, 0.8],
          [368, 319, 1],
          [469, 325, 1.4],
          [508, 315, 1.9],
          [545, 314, 1.1],
        ].map(([x, y, s]) => (
          <Tree key={x} {...{ x, y, s }} />
        ))}
        <path d="M0 405Q260 385 600 322" stroke="#fff" strokeWidth="76" />
        <path d="M0 405Q260 385 600 322" stroke="#48716a" strokeWidth="64" />
        <path
          d="M0 415Q260 395 600 332"
          stroke="white"
          strokeWidth="4"
          strokeDasharray="29 19"
        />
      </g>
      <path
        d="M105 198C115 71 200 127 286 67S485 46 493 155"
        stroke="#078666"
        strokeDasharray="6 9"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />
      {[
        [77, 143, 56],
        [454, 89, 78],
        [253, 12, 53],
      ].map(([x, y, size]) => (
        <MapPin
          key={x}
          x={x}
          y={y}
          size={size}
          fill="#059669"
          color="white"
          strokeWidth={1.5}
        />
      ))}
      <g transform="translate(151 272) rotate(-7)">
        <ellipse
          cx="127"
          cy="120"
          rx="141"
          ry="10"
          fill="#0b3536"
          opacity=".45"
        />
        <rect x="7" y="65" width="236" height="39" rx="6" fill="#123d38" />
        <path d="M0 5Q0 -3 9 -3H158V83H9L-12 58Z" fill="#037957" />
        <path d="M15 6H148V70H15L1 52Z" fill="#10b981" />
        <Recycle x="50" y="10" size="54" color="#fff" />
        <path d="M167 90V14H220L246 58V90Z" fill="#fff" />
        <path d="M177 23H215L234 55H177Z" fill="#164e50" />
        <path d="M167 70H246V89H167Z" fill="#10b981" />
        <rect x="231" y="72" width="16" height="11" rx="3" fill="#ffd572" />
        <rect x="182" y="6" width="20" height="8" rx="3" fill="#ffad32" />
        {[36, 86, 201].map((x) => (
          <g key={x}>
            <circle cx={x} cy="102" r="23" fill="#102e32" />
            <circle cx={x} cy="102" r="11" fill="#ccdedc" />
            <circle cx={x} cy="102" r="5" fill="#557373" />
          </g>
        ))}
      </g>
      <Leaf x="47" y="90" size="36" color="#66bd87" fill="#b7edc9" />
    </svg>
  );
}
