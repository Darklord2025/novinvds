import { useId } from "react";

/** Decorative, original product artwork; contains no account or live telemetry. */
export default function ServiceIllustration({
  kind = "vps",
  className = "",
}: {
  kind?: string;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const surface = `url(#${id}-surface)`,
    edge = `url(#${id}-edge)`;
  const rack = (x: number, y: number, count = 3) => (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={`translate(0 ${i * 31})`}>
          <path
            d="m0 20 78-35 96 40-78 36Z"
            fill={surface}
            stroke="#a8c6f5"
            strokeOpacity=".45"
          />
          <path d="m0 20 96 41v25L0 45Z" fill="#193d75" />
          <path d="m96 61 78-36v25L96 86Z" fill={edge} />
          <path
            d="m15 37 51 22m-51-14 34 14"
            stroke="#779fcf"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="152" cy="48" r="3" fill="#71eddc" />
          <circle cx="140" cy="54" r="3" fill="#78abff" />
        </g>
      ))}
    </g>
  );
  return (
    <svg
      className={`nv-product-art nv-product-art-${kind} ${className}`}
      viewBox="0 0 360 240"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`${id}-surface`}
          x1="0"
          y1="0"
          x2="180"
          y2="70"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#f1f7ff" />
          <stop offset="1" stopColor="#779fdc" />
        </linearGradient>
        <linearGradient
          id={`${id}-edge`}
          x1="90"
          y1="0"
          x2="180"
          y2="90"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#4c86e5" />
          <stop offset="1" stopColor="#20437c" />
        </linearGradient>
        <linearGradient
          id={`${id}-glass`}
          x1="40"
          y1="30"
          x2="300"
          y2="220"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#d8ebff" stopOpacity=".9" />
          <stop offset="1" stopColor="#508be4" stopOpacity=".22" />
        </linearGradient>
      </defs>
      <ellipse cx="185" cy="205" rx="127" ry="21" fill="#32578f" opacity=".1" />
      <ellipse
        className="nv-art-ring"
        cx="180"
        cy="137"
        rx="156"
        ry="74"
        stroke="#5b98df"
        strokeOpacity=".25"
        strokeDasharray="4 8"
      />
      {kind === "vps" && (
        <>
          {rack(88, 54)}
          <path
            d="m230 76 32-15 31 15v34l-31 15-32-15Z"
            fill={`url(#${id}-glass)`}
            stroke="#8fbbf8"
          />
          <path
            d="m246 86 16 8 16-8m-16 8v18"
            stroke="#d3edff"
            strokeWidth="3"
          />
          <path
            d="M55 134h25M271 156h29v-34"
            stroke="#34bfb8"
            strokeWidth="2"
            strokeDasharray="5 5"
          />
          <circle cx="55" cy="134" r="6" fill="#75d6db" />
        </>
      )}
      {kind === "dedicated" && (
        <>
          <path
            d="m111 30 90-17 63 31v143l-88 37-65-33Z"
            fill="#173462"
            stroke="#668ac3"
          />
          <path d="m111 30 65 32 88-18M176 62v162" stroke="#7b9fd4" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i} transform={`translate(184 ${71 + i * 25})`}>
              <path d="m0 0 68-28v17L0 18Z" fill={edge} stroke="#719bd7" />
              <path d="m9 6 31-12" stroke="#91b9eb" strokeWidth="2" />
              <circle cx="55" cy="-15" r="2.5" fill="#69e1d1" />
            </g>
          ))}
          <path d="m79 139-27 12 26 13 27-12Z" fill="#a4c7f6" />
          <path
            d="m52 151 26 13v20l-26-13m26-7 27-12v20l-27 12"
            fill="#4c80d0"
          />
        </>
      )}
      {kind === "hosting" && (
        <>
          <rect
            x="70"
            y="38"
            width="231"
            height="151"
            rx="12"
            fill={`url(#${id}-glass)`}
            stroke="#7da9e1"
            strokeWidth="2"
          />
          <path d="M71 66h229" stroke="#7da9e1" />
          <g fill="#4e7da9">
            <circle cx="86" cy="52" r="3" />
            <circle cx="97" cy="52" r="3" />
            <circle cx="108" cy="52" r="3" />
          </g>
          <rect x="89" y="84" width="89" height="79" rx="6" fill="#2c609e" />
          <path
            d="m111 122 13 14 26-29"
            stroke="#85edda"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M193 91h84m-84 17h61m-61 31h78m-78 16h58"
            stroke="#6c94c5"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <rect
            x="45"
            y="151"
            width="90"
            height="53"
            rx="9"
            fill="#f2f7ff"
            stroke="#98b9e5"
          />
          <path
            d="M61 169h58m-58 17h37"
            stroke="#6796ce"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      )}
      {kind === "network" && (
        <>
          <path d="m90 109 92-41 94 41-94 43Z" fill={surface} />
          <path d="m90 109 92 43v31l-92-42Z" fill="#1b4078" />
          <path d="m182 152 94-43v31l-94 43Z" fill={edge} />
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={`m${103 + i * 14} ${128 + i * 6} 9 4v9l-9-4Z`}
              fill="#80e7d8"
            />
          ))}
          <path
            d="M122 78V40H75m147 43V40h59M72 157H39v37m235-48h40v46"
            stroke="#67a5e5"
            strokeWidth="2"
          />
          {[
            [57, 27],
            [265, 26],
            [23, 183],
            [296, 180],
          ].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <rect
                width="34"
                height="27"
                rx="6"
                fill={`url(#${id}-glass)`}
                stroke="#79a9de"
              />
              <path d="M10 10h14m-14 7h8" stroke="#8ad9e1" strokeWidth="2" />
            </g>
          ))}
        </>
      )}
      {kind === "addons" && (
        <>
          {[
            [106, 43],
            [189, 70],
            [106, 128],
          ].map(([x, y], i) => (
            <g key={x + y} transform={`translate(${x} ${y})`}>
              <path
                d="m0 20 43-20 43 20v48L43 89 0 68Z"
                fill={i === 1 ? edge : `url(#${id}-glass)`}
                stroke="#92b7e9"
              />
              <path
                d="m25 37 18-8 18 8v22l-18 9-18-9Z"
                stroke={i === 1 ? "#9ce9dc" : "#4b82c4"}
                strokeWidth="3"
              />
              <path
                d="M43 29V16m0 52v11M25 37 12 30m49 29 13 6"
                stroke="#82abd8"
                strokeWidth="3"
              />
            </g>
          ))}
        </>
      )}
      {kind === "support" && (
        <>
          <rect
            x="75"
            y="64"
            width="210"
            height="125"
            rx="13"
            fill={`url(#${id}-glass)`}
            stroke="#7ca8df"
          />
          <path
            d="M93 86h48m-48 15h29"
            stroke="#83a9d5"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path
            d="M141 126v-15a40 40 0 0 1 80 0v15"
            stroke="#2a5997"
            strokeWidth="12"
          />
          <rect x="129" y="115" width="25" height="38" rx="10" fill="#4d8be1" />
          <rect x="208" y="115" width="25" height="38" rx="10" fill="#4d8be1" />
          <path d="M221 151v13h-36" stroke="#2a5997" strokeWidth="5" />
          <rect x="174" y="158" width="21" height="12" rx="6" fill="#52cbbb" />
          <path
            d="M278 46h36v31h-12l-12 11V77h-12Z"
            fill="#d9f2f4"
            stroke="#64bbc3"
          />
          <circle cx="290" cy="61" r="2" fill="#347d97" />
          <circle cx="301" cy="61" r="2" fill="#347d97" />
        </>
      )}
      {![
        "vps",
        "dedicated",
        "hosting",
        "network",
        "addons",
        "support",
      ].includes(kind) && (
        <>
          <circle
            cx="180"
            cy="117"
            r="77"
            fill={`url(#${id}-glass)`}
            stroke="#719cd2"
            strokeWidth="2"
          />
          <ellipse
            cx="180"
            cy="117"
            rx="33"
            ry="77"
            stroke="#719cd2"
            strokeWidth="2"
          />
          <ellipse
            cx="180"
            cy="117"
            rx="77"
            ry="29"
            stroke="#719cd2"
            strokeWidth="2"
          />
          <path d="M103 117h154" stroke="#719cd2" strokeWidth="2" />
          <rect
            x="66"
            y="139"
            width="228"
            height="49"
            rx="12"
            fill="#f3f8ff"
            stroke="#8db3e4"
          />
          <path
            d="M84 163h133"
            stroke="#7ba0d0"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="263" cy="161" r="9" stroke="#3972bc" strokeWidth="3" />
          <path d="m269 168 8 8" stroke="#3972bc" strokeWidth="3" />
        </>
      )}
      <circle
        className="nv-art-signal"
        cx="298"
        cy="108"
        r="4"
        fill="#68c9d6"
      />
      <circle cx="59" cy="87" r="3" fill="#679fe8" opacity=".65" />
    </svg>
  );
}
