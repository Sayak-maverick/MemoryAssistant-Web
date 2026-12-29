import { Item, ItemCategory } from '../types/item.types';

export const QUICK_LOCATIONS = [
  'Entryway Table',
  'Nightstand',
  'Kitchen Counter',
  'Office Desk',
  'Coat Pocket',
  'Living Room',
  'Car Console',
  'Backpack / Purse',
];

export const QUICK_LABELS = [
  'important',
  'daily',
  'home',
  'work',
  'electronics',
  'travel',
  'health',
  'backup',
];

export function inferCategory(name: string, labels: string[] = []): ItemCategory {
  const haystack = `${name} ${labels.join(' ')}`.toLowerCase();

  if (/\b(key|keys|keychain|keychains|fob|fobs)\b/.test(haystack)) return 'keys';
  if (/\b(wallet|wallets|purse|purses|card|cards|badge|badges|id|passport|passports|license)\b/.test(haystack)) return 'wallet';
  if (/\b(glass|glasses|spectacle|spectacles|sunglass|sunglasses|lens|lenses|contact|contacts)\b/.test(haystack)) return 'glasses';
  if (
    /\b(phone|phones|charger|chargers|cable|cables|headphone|headphones|earbud|earbuds|airpod|airpods|watch|watches|laptop|laptops|tablet|tablets|remote|remotes|electronics|camera|cameras|mouse)\b/.test(
      haystack
    )
  ) {
    return 'electronics';
  }
  if (/\b(bag|bags|backpack|backpacks|tote|totes|luggage|suitcase|suitcases|umbrella|coat|jacket)\b/.test(haystack)) return 'bag';
  if (/\b(med|meds|medicine|medicines|pill|pills|inhaler|vitamin|vitamins|prescription|health|medical)\b/.test(haystack)) {
    return 'health';
  }
  if (/\b(doc|docs|document|documents|folder|folders|file|files|paper|papers|certificate|tax|contract|mail)\b/.test(haystack)) {
    return 'documents';
  }
  if (/\b(book|books|notebook|notebooks|journal|journals|diary|pen|pens)\b/.test(haystack)) return 'books';
  return 'other';
}

export interface CategoryVisual {
  label: string;
  bgLight: string;
  fgLight: string;
  bgDark: string;
  fgDark: string;
}

export const CATEGORY_VISUALS: Record<ItemCategory, CategoryVisual> = {
  keys: {
    label: 'Keys',
    bgLight: '#FDF1F3',
    fgLight: '#B91C36',
    bgDark: 'rgba(244, 63, 94, 0.14)',
    fgDark: '#FDA4AF',
  },
  wallet: {
    label: 'Wallet & ID',
    bgLight: '#EDF2FB',
    fgLight: '#14326B',
    bgDark: 'rgba(59, 130, 246, 0.16)',
    fgDark: '#93C5FD',
  },
  glasses: {
    label: 'Eyewear',
    bgLight: '#F1F5FB',
    fgLight: '#1E4080',
    bgDark: 'rgba(96, 165, 250, 0.14)',
    fgDark: '#BFDBFE',
  },
  electronics: {
    label: 'Electronics',
    bgLight: '#EAEFF8',
    fgLight: '#0F2552',
    bgDark: 'rgba(37, 99, 235, 0.18)',
    fgDark: '#93C5FD',
  },
  bag: {
    label: 'Bags & Gear',
    bgLight: '#F4F6FA',
    fgLight: '#284170',
    bgDark: 'rgba(148, 163, 184, 0.16)',
    fgDark: '#CBD5E1',
  },
  health: {
    label: 'Health',
    bgLight: '#FCEFF2',
    fgLight: '#C41E3A',
    bgDark: 'rgba(225, 29, 72, 0.16)',
    fgDark: '#FB7185',
  },
  documents: {
    label: 'Documents',
    bgLight: '#F7F2F4',
    fgLight: '#8E1B30',
    bgDark: 'rgba(196, 30, 58, 0.16)',
    fgDark: '#FDA4AF',
  },
  books: {
    label: 'Reading',
    bgLight: '#EEF3FA',
    fgLight: '#1B3B7A',
    bgDark: 'rgba(59, 130, 246, 0.14)',
    fgDark: '#93C5FD',
  },
  other: {
    label: 'Everyday',
    bgLight: '#F2F4F8',
    fgLight: '#334666',
    bgDark: 'rgba(148, 163, 184, 0.14)',
    fgDark: '#CBD5E1',
  },
};

export function formatRelativeTime(timestamp: number): string {
  const now = Date.now();
  const diff = Math.max(0, now - timestamp);

  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) {
    const mins = Math.floor(diff / 60_000);
    return `${mins} min ago`;
  }
  if (diff < 86_400_000) {
    const hrs = Math.floor(diff / 3_600_000);
    return hrs === 1 ? '1 hr ago' : `${hrs} hrs ago`;
  }
  if (diff < 172_800_000) {
    return 'Yesterday';
  }
  if (diff < 604_800_000) {
    const days = Math.floor(diff / 86_400_000);
    return `${days} days ago`;
  }

  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function matchesSearch(item: Item, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  return (
    item.name.toLowerCase().includes(q) ||
    (item.description?.toLowerCase().includes(q) ?? false) ||
    (item.locationName?.toLowerCase().includes(q) ?? false) ||
    (item.audioTranscription?.toLowerCase().includes(q) ?? false) ||
    item.labels.some((label) => label.toLowerCase().includes(q))
  );
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
