// Pintu masuk tunggal untuk token dan komponen bersama PahamIn.
// Layar mengimpor dari sini; gaya tidak disalin ulang di tiap layar.

export { colors, fonts, motion, radius, sizes, space, tones, type } from './theme';
export { FadeIn, PressableScale, useReducedMotion } from './components/motion';
export {
  Body,
  Card,
  Display,
  Divider,
  Glow,
  Heading,
  Label,
  Mono,
  Screen,
  SectionHeader,
  Title,
  Wordmark,
  contentWidth,
} from './components/layout';
export { Button, TextField } from './components/controls';
export {
  AttemptDots,
  Badge,
  Banner,
  EmptyState,
  ErrorBanner,
  ListItem,
  Loading,
  Meter,
  Metric,
  Skeleton,
  SkeletonCard,
  StatusPill,
} from './components/feedback';
export { TabBar } from './components/TabBar';
export { BackBar } from './components/BackBar';

// Backend mengirim tier huruf kecil ("free", "pro").
export function tierLabel(tier) {
  if (!tier) return '-';
  return tier.charAt(0).toUpperCase() + tier.slice(1);
}

export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}, ${pad(d.getHours())}.${pad(d.getMinutes())}`;
}
