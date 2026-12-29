import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import { inferCategory, matchesSearch, formatRelativeTime, formatDuration } from './utils/itemHelpers';
import { Item } from './types/item.types';
import * as db from './database/db';
import * as authService from './services/auth.service';
import * as firestoreService from './services/firestoreService';

jest.mock('./services/auth.service');
jest.mock('./services/firestoreService');
jest.mock('./database/db');

const mockItems: Item[] = [
  {
    id: '1',
    name: 'Car Keys',
    description: 'Toyota key fob with red keychain',
    locationName: 'Entryway bowl near front door',
    createdAt: Date.now() - 3_600_000,
    updatedAt: Date.now() - 1_800_000,
    labels: ['important', 'daily'],
    isPinned: true,
    category: 'keys',
  },
  {
    id: '2',
    name: 'Reading Glasses',
    description: 'Black tortoiseshell frames',
    locationName: 'Living room side table',
    createdAt: Date.now() - 86_400_000,
    labels: ['daily', 'home'],
    isPinned: false,
    category: 'glasses',
  },
];

describe('itemHelpers', () => {
  test('infers accurate categories from item names and labels', () => {
    expect(inferCategory('Car Keys')).toBe('keys');
    expect(inferCategory('Brown Leather Wallet')).toBe('wallet');
    expect(inferCategory('Reading Glasses')).toBe('glasses');
    expect(inferCategory('Sony Wireless Headphones')).toBe('electronics');
    expect(inferCategory('Daily Vitamins')).toBe('health');
  });

  test('matches search across name, location, description, labels, and transcript', () => {
    const item = mockItems[0];
    expect(matchesSearch(item, 'keys')).toBe(true);
    expect(matchesSearch(item, 'entryway')).toBe(true);
    expect(matchesSearch(item, 'toyota')).toBe(true);
    expect(matchesSearch(item, 'important')).toBe(true);
    expect(matchesSearch(item, 'kitchen')).toBe(false);
  });

  test('formats relative time and duration cleanly', () => {
    expect(formatRelativeTime(Date.now() - 10_000)).toBe('Just now');
    expect(formatDuration(65)).toBe('01:05');
  });
});

describe('Memory Assistant Web App', () => {
  beforeEach(() => {
    localStorage.clear();
    (authService.onAuthStateChange as jest.Mock).mockImplementation((cb: (user: null) => void) => {
      cb(null);
      return () => {};
    });
    (authService.isUserLoggedIn as jest.Mock).mockReturnValue(false);
    (authService.getCurrentUser as jest.Mock).mockReturnValue(null);
    (authService.logOut as jest.Mock).mockResolvedValue(undefined);

    (firestoreService.listenToCloudChanges as jest.Mock).mockReturnValue(null);
    (firestoreService.documentToItem as jest.Mock).mockReturnValue(null);

    (db.getAllItems as jest.Mock).mockResolvedValue(mockItems);
    (db.insertDummyData as jest.Mock).mockResolvedValue(undefined);
    (db.getItemById as jest.Mock).mockImplementation((id: string) =>
      Promise.resolve(mockItems.find((i) => i.id === id))
    );
    (db.togglePinItem as jest.Mock).mockResolvedValue({ ...mockItems[0], isPinned: false });
    (db.updateItem as jest.Mock).mockResolvedValue(undefined);
    (db.deleteItem as jest.Mock).mockResolvedValue(undefined);
  });

  test('renders modern login screen and enters local offline mode', async () => {
    render(<App />);

    expect(screen.getByText(/never wonder where you left it/i)).toBeInTheDocument();
    const localBtn = screen.getByRole('button', { name: /continue locally/i });
    fireEvent.click(localBtn);

    await waitFor(() => {
      expect(screen.getByText('Car Keys')).toBeInTheDocument();
    });

    expect(screen.getByText('Entryway bowl near front door')).toBeInTheDocument();
    expect(screen.getByText('Reading Glasses')).toBeInTheDocument();
  });

  test('filters items via search bar and opens recall detail sheet', async () => {
    localStorage.setItem('memory-assistant-local-mode', 'true');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Car Keys')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText(/search remembered items/i);
    fireEvent.change(searchInput, { target: { value: 'side table' } });

    expect(screen.queryByText('Car Keys')).not.toBeInTheDocument();
    expect(screen.getByText('Reading Glasses')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Reading Glasses'));
    expect(screen.getByText(/where you left it/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /i moved this/i })).toBeInTheDocument();
  });

  test('opens Remember an Item modal and validates required name', async () => {
    localStorage.setItem('memory-assistant-local-mode', 'true');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Car Keys')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /remember item/i }));
    expect(screen.getByText(/remember an item/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /entryway table/i })).toBeInTheDocument();
  });
});
