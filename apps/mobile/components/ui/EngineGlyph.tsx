import React from 'react';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

export type EngineGlyphName = 'caregraph' | 'splitsense' | 'saltsense' | 'loop';

interface EngineGlyphProps {
  name: EngineGlyphName;
  size?: number;
  color?: string;
  secondaryColor?: string;
}

/**
 * Custom geometric vector brand marks for our core intelligence engines:
 * - caregraph: 360° Knowledge Graph constellation (central hub + 3 orbital nodes)
 * - splitsense: Precision dual-stream landed-cost split prism
 * - saltsense: Molecular capsule equivalence mark
 * - loop: Adaptive Care Loop orbital learning arc
 */
export const EngineGlyph: React.FC<EngineGlyphProps> = ({
  name,
  size = 18,
  color = '#2DD4BF',
  secondaryColor,
}) => {
  const accent = secondaryColor || color;

  if (name === 'caregraph') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {/* Subtle 360 orbital ring */}
        <Circle
          cx="12"
          cy="12"
          r="9"
          stroke={color}
          strokeOpacity="0.28"
          strokeWidth="1.4"
          strokeDasharray="3 2.5"
        />
        {/* Graph edges */}
        <Line x1="12" y1="12" x2="12" y2="4.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        <Line x1="12" y1="12" x2="18.5" y2="16" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        <Line x1="12" y1="12" x2="5.5" y2="16" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        {/* Orbital nodes (Member · Rx · Lab) */}
        <Circle cx="12" cy="4.2" r="2.2" fill={accent} />
        <Circle cx="18.7" cy="16.2" r="2.1" fill={color} />
        <Circle cx="5.3" cy="16.2" r="2.1" fill={color} />
        {/* Central core */}
        <Circle cx="12" cy="12" r="3" fill={color} />
        <Circle cx="12" cy="12" r="1.15" fill="#FFFFFF" />
      </Svg>
    );
  }

  if (name === 'splitsense') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {/* Input stream */}
        <Path
          d="M4 12H9.2"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Upper & lower optimized split paths */}
        <Path
          d="M9.2 12C11.4 12 12.2 6.8 15.2 6.8H19.2"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <Path
          d="M9.2 12C11.4 12 12.2 17.2 15.2 17.2H19.2"
          stroke={accent}
          strokeOpacity="0.82"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Decision prism node */}
        <Circle cx="9.2" cy="12" r="2.3" fill={color} />
        {/* Target store endpoints */}
        <Circle cx="19.2" cy="6.8" r="2.2" fill={color} />
        <Circle cx="19.2" cy="17.2" r="2.2" fill={accent} />
      </Svg>
    );
  }

  if (name === 'saltsense') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        {/* Tilted precision split-capsule molecular mark */}
        <Path
          d="M8.4 15.6L15.6 8.4"
          stroke={color}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <Rect
          x="3.6"
          y="9.2"
          width="16.8"
          height="5.6"
          rx="2.8"
          transform="rotate(-45 12 12)"
          stroke={color}
          strokeWidth="1.8"
        />
        {/* Equivalence dots */}
        <Circle cx="6.2" cy="6.2" r="1.6" fill={accent} />
        <Circle cx="17.8" cy="17.8" r="1.6" fill={accent} />
        <Path
          d="M15.8 5.2H19.2M15.8 7.6H19.2"
          stroke={color}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  // Adaptive Care Loop
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5.5 10.5A7 7 0 0 1 18.2 7.8"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <Path
        d="M18.5 13.5A7 7 0 0 1 5.8 16.2"
        stroke={accent}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <Path
        d="M16.2 4.8L18.6 8L15 8.8"
        stroke={color}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M7.8 19.2L5.4 16L9 15.2"
        stroke={accent}
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="12" r="2" fill={color} />
    </Svg>
  );
};
