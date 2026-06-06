export type Role = 'GUEST' | 'CUSTOMER' | 'WAITER' | 'BARTENDER' | 'BOUNCER' | 'MANAGER' | 'ADMIN';

export interface User {
  id: string;
  phone: string;
  name?: string | null;
  email?: string | null;
  role: Role;
  coins: number;
  lifetimeCoins?: number;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';
  referralCode: string;
  dateOfBirth?: string | null;
}

export interface TicketTier {
  id: string;
  name: string;
  type: string;
  price: number;
  quantity: number;
  sold: number;
  remaining?: number;
  soldOut?: boolean;
  inclusions: string[];
  minSpend?: number | null;
  tableZone?: string | null;
  isEarlyBird?: boolean;
}

export interface EventSummary {
  id: string;
  name: string;
  slug: string;
  category: string;
  flyerUrl?: string | null;
  videoUrl?: string | null;
  startsAt: string;
  doorsOpenAt?: string | null;
  performerName?: string | null;
  performerPhoto?: string | null;
  dressCode?: string | null;
  ageRestriction: number;
  featured: boolean;
  fromPrice: number;
  remaining: number;
  sellingFast: boolean;
  soldOut: boolean;
}

export interface EventDetail extends EventSummary {
  description?: string | null;
  performerBio?: string | null;
  performerSocial?: Record<string, string> | null;
  dressCodeStrict?: boolean;
  ladiesFreeBefore?: string | null;
  galleryUrls?: string[];
  endsAt?: string | null;
  tiers: TicketTier[];
}

export interface MenuItem {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  effectivePrice: number;
  happyHourActive: boolean;
  photoUrl?: string | null;
  isVeg: boolean;
  alcoholPercent?: number | null;
  isBestseller: boolean;
  isSpecial: boolean;
  available: boolean;
}

export interface MenuCategory {
  id: string;
  name: string;
  icon?: string | null;
  items: MenuItem[];
}
