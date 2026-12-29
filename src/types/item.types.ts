export type ItemCategory =
  | 'keys'
  | 'wallet'
  | 'glasses'
  | 'electronics'
  | 'bag'
  | 'documents'
  | 'health'
  | 'books'
  | 'other';

export interface Item {
  id: string;
  name: string;
  description?: string;
  createdAt: number;
  updatedAt?: number;
  imageUrl?: string;
  labels: string[];
  audioUrl?: string;
  audioTranscription?: string;
  latitude?: number;
  longitude?: number;
  locationName?: string;
  isPinned?: boolean;
  category?: ItemCategory;
}
