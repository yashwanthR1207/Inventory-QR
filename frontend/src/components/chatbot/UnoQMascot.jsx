import { useId } from 'react';

export const UnoQMascot = ({
  size = 112,
  isThinking = false,
  isDragging = false,
  showShadow = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const height = Math.round((size * 134) / 120);

  const cloudGradId = `unoq-cloud-${uid}`;
  const bodyGradId = `unoq-body-${uid}`;
  const limbGradId = `unoq-limb-${uid}`;
  const visorGradId = `unoq-visor-${uid}`;
  const eyeGlowId = `unoq-glow-${uid}`;

  return (
    <span
      className={[
        'unoq-mascot-wrap',
        isThinking ? 'is-thinking' : '',
        isDragging ? 'is-dragging' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ width: size, height }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 120 134"
        width={size}
        height={height}
        className="unoq-mascot-svg"
      >
        <defs>
          <radialGradient id={cloudGradId} cx="36%" cy="26%" r="74%">
            <stop offset="0%" stopColor="#94bfff" />
            <stop offset="42%" stopColor="#4f82fa" />
            <stop offset="82%" stopColor="#315de0" />
            <stop offset="100%" stopColor="#203eb3" />
          </radialGradient>

          <radialGradient id={bodyGradId} cx="38%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#7aaeff" />
            <stop offset="50%" stopColor="#4678f5" />
            <stop offset="100%" stopColor="#2242bb" />
          </radialGradient>

          <radialGradient id={limbGradId} cx="35%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#6c9eff" />
            <stop offset="60%" stopColor="#3b69e8" />
            <stop offset="100%" stopColor="#1e3aa8" />
          </radialGradient>

          <linearGradient id={visorGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#10163d" />
            <stop offset="55%" stopColor="#182257" />
            <stop offset="100%" stopColor="#202f70" />
          </linearGradient>

          <filter id={eyeGlowId} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g className="unoq-clay-body">
          {/* Left & Right stubby clay feet */}
          <g className="unoq-clay-feet">
            <rect
              x="39"
              y="97"
              width="16"
              height="16"
              rx="8"
              fill={`url(#${limbGradId})`}
              stroke="#111834"
              strokeWidth="3.2"
            />
            <ellipse
              cx="45"
              cy="102"
              rx="3.6"
              ry="2"
              fill="rgba(255,255,255,0.34)"
            />

            <rect
              x="65"
              y="97"
              width="16"
              height="16"
              rx="8"
              fill={`url(#${limbGradId})`}
              stroke="#111834"
              strokeWidth="3.2"
            />
            <ellipse
              cx="71"
              cy="102"
              rx="3.6"
              ry="2"
              fill="rgba(255,255,255,0.34)"
            />
          </g>

          {/* Left & Right clay arms */}
          <g className="unoq-arm-left">
            <rect
              x="21"
              y="74"
              width="16"
              height="24"
              rx="8"
              transform="rotate(14 29 86)"
              fill={`url(#${limbGradId})`}
              stroke="#111834"
              strokeWidth="3.2"
            />
            <ellipse
              cx="27"
              cy="79"
              rx="3.2"
              ry="4.8"
              transform="rotate(14 27 79)"
              fill="rgba(255,255,255,0.32)"
            />
          </g>

          <g className="unoq-arm-right">
            <rect
              x="83"
              y="74"
              width="16"
              height="24"
              rx="8"
              transform="rotate(-14 91 86)"
              fill={`url(#${limbGradId})`}
              stroke="#111834"
              strokeWidth="3.2"
            />
            <ellipse
              cx="89"
              cy="79"
              rx="3.2"
              ry="4.8"
              transform="rotate(-14 89 79)"
              fill="rgba(255,255,255,0.32)"
            />
          </g>

          {/* Chubby clay torso */}
          <rect
            x="34"
            y="68"
            width="52"
            height="35"
            rx="18"
            fill={`url(#${bodyGradId})`}
            stroke="#111834"
            strokeWidth="3.2"
          />

          {/* Belly soft clay highlight */}
          <ellipse
            cx="50"
            cy="79"
            rx="12"
            ry="6"
            fill="rgba(255,255,255,0.16)"
          />

          {/* Chest terminal prompt: >_ */}
          <g
            stroke="#f1f7ff"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <path d="M49 82 L55 86 L49 90" />
            <path d="M60 90 L69 90" />
          </g>

          {/* Fluffy sculpted 3D clay cloud head */}
          <path
            d="
              M 32 71
              C 19 71, 13 61, 16 50
              C 10 43, 12 29, 24 27
              C 26 16, 39 10, 50 15
              C 57 7, 74 9, 80 20
              C 93 18, 104 28, 101 41
              C 109 49, 105 66, 91 70
              C 84 74, 38 74, 32 71
              Z
            "
            fill={`url(#${cloudGradId})`}
            stroke="#111834"
            strokeWidth="3.3"
            strokeLinejoin="round"
          />

          {/* Clay specular shine domes on top puffs */}
          <ellipse
            cx="42"
            cy="22"
            rx="9"
            ry="4.4"
            transform="rotate(-18 42 22)"
            fill="rgba(255,255,255,0.44)"
          />
          <ellipse
            cx="68"
            cy="19"
            rx="8.5"
            ry="4"
            transform="rotate(14 68 19)"
            fill="rgba(255,255,255,0.4)"
          />
          <ellipse
            cx="23"
            cy="37"
            rx="5"
            ry="3"
            transform="rotate(-35 23 37)"
            fill="rgba(255,255,255,0.34)"
          />

          {/* Recessed dark navy visor screen */}
          <rect
            x="29"
            y="34"
            width="62"
            height="34"
            rx="12"
            fill={`url(#${visorGradId})`}
            stroke="#0e1434"
            strokeWidth="2.8"
          />

          {/* Visor inner screen bevel */}
          <rect
            x="32"
            y="36.5"
            width="56"
            height="29"
            rx="9.5"
            fill="none"
            stroke="rgba(128, 204, 255, 0.14)"
            strokeWidth="1.2"
          />

          {/* Glowing cyan curved eyes */}
          <g
            className="unoq-mascot-eyes"
            filter={`url(#${eyeGlowId})`}
            stroke="#84f7ff"
            strokeWidth="4.3"
            strokeLinecap="round"
            fill="none"
          >
            <path d="M40 50 Q46 55 52 50" />
            <path d="M68 50 Q74 55 80 50" />
          </g>
        </g>
      </svg>

      {showShadow && <span className="unoq-mascot-shadow" />}
    </span>
  );
};
