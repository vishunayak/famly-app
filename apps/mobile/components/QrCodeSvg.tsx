import React, { useMemo } from 'react';
import Svg, { Rect } from 'react-native-svg';
import { APP_CONFIG } from '../services/apiClient';
import { createQrMatrix } from '../services/qrMatrix';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  quietZone?: number;
  fgColor?: string;
  bgColor?: string;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({
  value,
  size = 160,
  quietZone = 3,
  fgColor = '#0F172A',
  bgColor = '#FFFFFF',
}) => {
  const matrix = useMemo(() => {
    try {
      return createQrMatrix(value);
    } catch {
      return createQrMatrix(APP_CONFIG.webOrigin);
    }
  }, [value]);

  const total = matrix.size + quietZone * 2;

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${total} ${total}`}>
      <Rect x={0} y={0} width={total} height={total} fill={bgColor} />
      {matrix.modules.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <Rect
              key={`${r}-${c}`}
              x={c + quietZone}
              y={r + quietZone}
              width={1}
              height={1}
              fill={fgColor}
            />
          ) : null
        )
      )}
    </Svg>
  );
};
