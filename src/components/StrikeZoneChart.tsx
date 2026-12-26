import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Rect, Text as SvgText, G, Line } from 'react-native-svg';
import { HotZone } from '../types';
import { DataCard, Legend } from './DataCard';

interface StrikeZoneChartProps {
  zones: HotZone[];
  batterName: string;
}

// Standard 9-zone grid: zone number → [row, col] (0-indexed, top-left origin)
const ZONE_GRID: Record<string, [number, number]> = {
  '01': [0, 0], '02': [0, 1], '03': [0, 2],
  '04': [1, 0], '05': [1, 1], '06': [1, 2],
  '07': [2, 0], '08': [2, 1], '09': [2, 2],
};

// Outside the strike zone, each quadrant is one zone: [right half, bottom half]
const CHASE_QUADRANTS: Record<string, [number, number]> = {
  '11': [0, 0], '12': [1, 0], '13': [0, 1], '14': [1, 1],
};

const getZoneColor = (value: string): string => {
  const avg = parseFloat(value);
  if (isNaN(avg) || avg === 0) return '#E5E7EB';
  if (avg >= 0.350) return '#C62828';
  if (avg >= 0.310) return '#EF5350';
  if (avg >= 0.275) return '#FFA726';
  if (avg >= 0.240) return '#FFEE58';
  if (avg >= 0.210) return '#64B5F6';
  return '#1565C0';
};

const getTextColor = (value: string): string => {
  const avg = parseFloat(value);
  if (isNaN(avg) || avg === 0) return '#9CA3AF';
  if (avg >= 0.320 || avg < 0.220) return '#FFFFFF';
  return '#1A1A2E';
};

const formatAvg = (value: string): string => {
  const num = parseFloat(value);
  if (isNaN(num) || num === 0) return '-';
  return num.toFixed(3).replace('0.', '.');
};

export const StrikeZoneChart: React.FC<StrikeZoneChartProps> = ({
  zones,
  batterName,
}) => {
  const CELL = 54;
  const CHASE = 18;
  const PAD = 12;
  const TITLE_H = 20;
  const PLATE_H = 18;

  const zoneW = CELL * 3;
  const zoneH = CELL * 3;

  const svgW = CHASE + zoneW + CHASE + PAD * 2;
  const svgH = TITLE_H + CHASE + zoneH + CHASE + PAD + PLATE_H + PAD;

  const originX = PAD + CHASE;
  const originY = TITLE_H + PAD + CHASE;

  const zoneMap: Record<string, HotZone> = {};
  zones.forEach((z) => {
    zoneMap[z.zone.padStart(2, '0')] = z;
  });

  const renderMainZones = () =>
    Object.entries(ZONE_GRID).map(([key, [row, col]]) => {
      const zone = zoneMap[key];
      const x = originX + col * CELL;
      const y = originY + row * CELL;
      const bg = zone ? getZoneColor(zone.value) : '#E5E7EB';
      const fg = zone ? getTextColor(zone.value) : '#9CA3AF';
      const label = zone ? formatAvg(zone.value) : '-';

      return (
        <G key={key}>
          <Rect
            x={x}
            y={y}
            width={CELL}
            height={CELL}
            fill={bg}
            stroke="#FFFFFF"
            strokeWidth={1.5}
          />
          <SvgText
            x={x + CELL / 2}
            y={y + CELL / 2 + 5}
            textAnchor="middle"
            fontSize={13}
            fontWeight="bold"
            fill={fg}
          >
            {label}
          </SvgText>
        </G>
      );
    });

  const renderChaseZones = () =>
    Object.entries(CHASE_QUADRANTS).map(([key, [right, bottom]]) => {
      const zone = zoneMap[key];
      const w = CHASE + zoneW / 2;
      const h = CHASE + zoneH / 2;
      const x = originX - CHASE + right * w;
      const y = originY - CHASE + bottom * h;

      // The main grid is drawn on top, leaving an L-shaped border; the label sits in its horizontal arm.
      return (
        <G key={key}>
          <Rect
            x={x}
            y={y}
            width={w}
            height={h}
            fill={zone ? getZoneColor(zone.value) : '#F3F4F6'}
            stroke="#FFFFFF"
            strokeWidth={1.5}
          />
          {zone && (
            <SvgText
              x={x + w / 2}
              y={(bottom ? originY + zoneH : originY - CHASE) + CHASE / 2 + 4}
              textAnchor="middle"
              fontSize={10}
              fontWeight="bold"
              fill={getTextColor(zone.value)}
            >
              {formatAvg(zone.value)}
            </SvgText>
          )}
        </G>
      );
    });

  const renderStrikeZoneBorder = () => (
    <Rect
      x={originX}
      y={originY}
      width={zoneW}
      height={zoneH}
      fill="transparent"
      stroke="#374151"
      strokeWidth={2.5}
    />
  );

  const renderHomePlate = () => {
    const plateY = originY + zoneH + CHASE + 6;
    const plateW = 40;
    const plateX = originX + zoneW / 2 - plateW / 2;
    return (
      <G>
        <Rect
          x={plateX}
          y={plateY}
          width={plateW}
          height={PLATE_H - 4}
          fill="#D1D5DB"
          stroke="#6B7280"
          strokeWidth={1.5}
          rx={3}
        />
        <SvgText
          x={originX + zoneW / 2}
          y={plateY + (PLATE_H - 4) / 2 + 4}
          textAnchor="middle"
          fontSize={8}
          fontWeight="600"
          fill="#4B5563"
        >
          HOME
        </SvgText>
        <Line
          x1={originX + zoneW / 2}
          y1={originY + zoneH + CHASE}
          x2={originX + zoneW / 2}
          y2={plateY}
          stroke="#D1D5DB"
          strokeWidth={1}
          strokeDasharray="3,3"
        />
      </G>
    );
  };

  return (
    <DataCard
      title="Strike Zone Chart"
      subtitle={`${batterName} — Batting Average by Zone`}
      empty={zones.length === 0 && 'Zone data unavailable for this season'}
    >
      <View style={styles.chartWrapper}>
        <Svg width={svgW} height={svgH}>
          <SvgText
            x={svgW / 2}
            y={14}
            textAnchor="middle"
            fontSize={9}
            fontWeight="700"
            fill="#9CA3AF"
            letterSpacing={1}
          >
            CATCHER'S VIEW
          </SvgText>
          {renderChaseZones()}
          {renderMainZones()}
          {renderStrikeZoneBorder()}
          {renderHomePlate()}
        </Svg>
      </View>
      <Legend
        items={[
          { color: '#1565C0', label: 'Cold (<.210)' },
          { color: '#FFEE58', label: 'Neutral' },
          { color: '#FFA726', label: 'Warm' },
          { color: '#C62828', label: 'Hot (>.350)' },
        ]}
      />
    </DataCard>
  );
};

const styles = StyleSheet.create({
  chartWrapper: {
    alignItems: 'center',
  },
});
