import dayjs from 'dayjs';

export const inr = (n: number) => `₹${(n ?? 0).toLocaleString('en-IN')}`;

export const fmtDate = (d: string | Date) => dayjs(d).format('ddd, MMM D');
export const fmtDateLong = (d: string | Date) => dayjs(d).format('dddd, MMMM D, YYYY');
export const fmtTime = (d: string | Date) => dayjs(d).format('h:mm A');
export const fmtDay = (d: string | Date) => dayjs(d).format('dddd');
export const fmtDateTime = (d: string | Date) => dayjs(d).format('ddd, MMM D · h:mm A');

export const categoryLabel: Record<string, string> = {
  DJ_NIGHT: 'DJ Night',
  LADIES_NIGHT: 'Ladies Night',
  THEME_PARTY: 'Theme Party',
  LIVE_MUSIC: 'Live Music',
  SPECIAL: 'Special',
};

export const tierLabel: Record<string, string> = {
  BRONZE: 'Bronze',
  SILVER: 'Silver',
  GOLD: 'Gold',
  PLATINUM: 'Platinum',
};

export const tierColor: Record<string, string> = {
  BRONZE: '#cd7f32',
  SILVER: '#c0c0c0',
  GOLD: '#c8a96e',
  PLATINUM: '#e5e4e2',
};
