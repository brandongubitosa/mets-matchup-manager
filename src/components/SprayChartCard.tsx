import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Text as SvgText, Circle } from 'react-native-svg';
import { SprayChartData } from '../services/mlbApi';
import { DataCard } from './DataCard';

interface SprayChartCardProps {
  data: SprayChartData | null;
  batterName: string;
}

const getZoneColor = (pct: number): string => {
  if (pct >= 0.35) return '#1E3A8A';
  if (pct >= 0.28) return '#1D4ED8';
  if (pct >= 0.22) return '#3B82F6';
  if (pct >= 0.16) return '#93C5FD';
  return '#DBEAFE';
};

const getTextColor = (pct: number): string => (pct >= 0.22 ? '#FFFFFF' : '#1E3A8A');

// Convert clockwise-from-north angle + radius to SVG x,y
const polar = (angleDeg: number, r: number, cx: number, cy: number) => ({
  x: cx + r * Math.sin((angleDeg * Math.PI) / 180),
  y: cy - r * Math.cos((angleDeg * Math.PI) / 180),
});

const wedgePath = (
  startAngle: number,
  endAngle: number,
  innerR: number,
  outerR: number,
  cx: number,
  cy: number
): string => {
  const is = polar(startAngle, innerR, cx, cy);
  const ie = polar(endAngle, innerR, cx, cy);
  const os = polar(startAngle, outerR, cx, cy);
  const oe = polar(endAngle, outerR, cx, cy);
  return [
    `M ${is.x.toFixed(2)} ${is.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 0 1 ${ie.x.toFixed(2)} ${ie.y.toFixed(2)}`,
    `L ${oe.x.toFixed(2)} ${oe.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 0 0 ${os.x.toFixed(2)} ${os.y.toFixed(2)}`,
    'Z',
  ].join(' ');
};

const foulLinePath = (angleDeg: number, r: number, cx: number, cy: number): string => {
  const start = polar(angleDeg, 20, cx, cy);
  const end = polar(angleDeg, r, cx, cy);
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} L ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
};

const SECTIONS: Array<{ key: keyof Omit<SprayChartData, 'total'>; label: string; startAngle: number; endAngle: number }> = [
  { key: 'leftField',       label: 'LF',  startAngle: -45, endAngle: -27 },
  { key: 'leftCenterField', label: 'LCF', startAngle: -27, endAngle:  -9 },
  { key: 'centerField',     label: 'CF',  startAngle:  -9, endAngle:   9 },
  { key: 'rightCenterField',label: 'RCF', startAngle:   9, endAngle:  27 },
  { key: 'rightField',      label: 'RF',  startAngle:  27, endAngle:  45 },
];

export const SprayChartCard: React.FC<SprayChartCardProps> = ({
  data,
  batterName,
}) => {
  const W = 280;
  const H = 200;
  const cx = W / 2;
  const cy = H - 20;
  const INNER_R = 38;
  const OUTER_R = 155;
  const LABEL_R = (INNER_R + OUTER_R) / 2;

  return (
    <DataCard
      title="Spray Chart"
      subtitle={`${batterName} — share of balls in play by field (${new Date().getFullYear()} season; MLB index, zones sum to 100)`}
      empty={!data && 'Spray chart data unavailable'}
    >
      {data && (
        <View style={styles.chartWrapper}>
          <Svg width={W} height={H}>
            <Path
              d={foulLinePath(-45, OUTER_R + 10, cx, cy)}
              stroke="#9CA3AF"
              strokeWidth={1.5}
              strokeDasharray="4,3"
              fill="none"
            />
            <Path
              d={foulLinePath(45, OUTER_R + 10, cx, cy)}
              stroke="#9CA3AF"
              strokeWidth={1.5}
              strokeDasharray="4,3"
              fill="none"
            />

            {SECTIONS.map((section) => {
              const count = data[section.key];
              const pct = count / data.total;
              const midAngle = (section.startAngle + section.endAngle) / 2;
              const labelPt = polar(midAngle, LABEL_R, cx, cy);

              return (
                <React.Fragment key={section.key}>
                  <Path
                    d={wedgePath(section.startAngle, section.endAngle, INNER_R, OUTER_R, cx, cy)}
                    fill={getZoneColor(pct)}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                  <SvgText
                    x={labelPt.x}
                    y={labelPt.y - 6}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight="700"
                    fill={getTextColor(pct)}
                  >
                    {section.label}
                  </SvgText>
                  <SvgText
                    x={labelPt.x}
                    y={labelPt.y + 8}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight="800"
                    fill={getTextColor(pct)}
                  >
                    {Math.round(pct * 100)}%
                  </SvgText>
                </React.Fragment>
              );
            })}

            <Path
              d={`M ${polar(-45, OUTER_R, cx, cy).x.toFixed(2)} ${polar(-45, OUTER_R, cx, cy).y.toFixed(2)} A ${OUTER_R} ${OUTER_R} 0 0 1 ${polar(45, OUTER_R, cx, cy).x.toFixed(2)} ${polar(45, OUTER_R, cx, cy).y.toFixed(2)}`}
              fill="none"
              stroke="#374151"
              strokeWidth={2}
            />

            <Circle cx={cx} cy={cy} r={10} fill="#D1D5DB" stroke="#6B7280" strokeWidth={1.5} />
            <SvgText x={cx} y={cy + 4} textAnchor="middle" fontSize={7} fontWeight="700" fill="#4B5563">
              HOME
            </SvgText>
          </Svg>

        </View>
      )}
    </DataCard>
  );
};

const styles = StyleSheet.create({
  chartWrapper: {
    alignItems: 'center',
  },
});
