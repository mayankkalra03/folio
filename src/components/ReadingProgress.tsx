import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '@/theme';
import { formatProgressPercent } from '@/utils/format';

interface ReadingProgressProps {
  progress: number;
  currentPage?: number;
  pageCount?: number;
  hidePageCounts?: boolean;
  showLabel?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}

export function ReadingProgress({
  progress,
  currentPage,
  pageCount,
  hidePageCounts = false,
  showLabel = false,
  compact = false,
  style,
}: ReadingProgressProps) {
  const { colors, typography } = useTheme();
  const clamped = Math.max(0, Math.min(1, progress));

  return (
    <View style={style}>
      <View
        style={[
          styles.track,
          {
            height: compact ? 2 : 3,
            backgroundColor: colors.border,
          },
        ]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${Math.max(clamped > 0 ? 3 : 0, Math.round(clamped * 100))}%`,
              backgroundColor: colors.accent,
            },
          ]}
        />
      </View>

      {showLabel ? (
        <View style={styles.labelRow}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {!hidePageCounts && pageCount && pageCount > 0 && currentPage
              ? `Page ${currentPage} of ${pageCount}`
              : clamped >= 0.995
                ? 'Finished'
                : clamped <= 0
                  ? 'Not started'
                  : `${formatProgressPercent(clamped)} read`}
          </Text>
          {!hidePageCounts && pageCount && pageCount > 0 ? (
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {formatProgressPercent(clamped)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
});
