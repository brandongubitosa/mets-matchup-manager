import { StyleSheet } from 'react-native';
import { COLORS, SPACING, RADIUS, FONT_SIZE } from '../constants';

/** Styles shared by the Season Builder and the season sim. */
export const seasonStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md - 2,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  backBtn: { paddingVertical: SPACING.xs, minWidth: 60 },
  backBtnText: { color: COLORS.white, fontSize: FONT_SIZE.md, fontWeight: '600' },
  headerTitle: { flex: 1, color: COLORS.white, fontSize: FONT_SIZE.lg, fontWeight: '800', textAlign: 'center' },
  content: { padding: SPACING.md, gap: SPACING.md, paddingBottom: SPACING.xxl },
  hero: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: SPACING.md, gap: SPACING.xs },
  heroEyebrow: { fontSize: FONT_SIZE.sm, color: COLORS.textSecondary, fontWeight: '600' },
  heroRecord: { fontSize: FONT_SIZE.hero, fontWeight: '900', color: COLORS.primary },
  heroSub: { fontSize: FONT_SIZE.sm, color: COLORS.textSecondary },
  simBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.secondary,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm + 2,
    alignItems: 'center',
  },
  simBtnText: { color: COLORS.white, fontSize: FONT_SIZE.base, fontWeight: '800' },
  tabActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { fontSize: FONT_SIZE.sm, fontWeight: '700', color: COLORS.textSecondary },
  tabTextActive: { color: COLORS.white },
  cardTitle: { fontSize: FONT_SIZE.base, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.xs },
  note: { fontSize: FONT_SIZE.sm, color: COLORS.textSecondary, lineHeight: 18 },
  standHeader: { flexDirection: 'row', alignItems: 'center' },
  standRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: SPACING.xs + 2, paddingHorizontal: SPACING.xs, borderRadius: RADIUS.sm },
  standRowMine: { backgroundColor: COLORS.background },
  standTeam: { flex: 1, fontSize: FONT_SIZE.md, fontWeight: '600', color: COLORS.textPrimary },
  standTeamMine: { fontWeight: '900', color: COLORS.primary },
  footnote: { fontSize: FONT_SIZE.xs, color: COLORS.textMuted, lineHeight: 16 },
});
