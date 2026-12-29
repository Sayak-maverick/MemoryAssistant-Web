import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import {
  inferCategory,
  matchesSearch,
  formatRelativeTime,
  formatDuration,
  generateId,
} from './utils/itemHelpers';
import { Item } from './types/item.types';
import * as db from './database/db';
import * as authService from './services/auth.service';
import * as firestoreService from './services/firestoreService';

jest.mock('./services/auth.service');
jest.mock('./services/firestoreService');
jest.mock('./database/db');

let store: Item[] = [];

function createInitialItems(): Item[] {
  return [
    {
      id: 'item-1',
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
      id: 'item-2',
      name: 'Everyday Wallet',
      description: 'Brown leather bifold',
      locationName: 'Bedroom nightstand — top tray',
      createdAt: Date.now() - 7_200_000,
      updatedAt: Date.now() - 5_400_000,
      labels: ['important', 'daily'],
      isPinned: true,
      category: 'wallet',
    },
    {
      id: 'item-3',
      name: 'Reading Glasses',
      description: 'Black tortoiseshell frames',
      locationName: 'Living room side table',
      createdAt: Date.now() - 86_400_000,
      labels: ['daily', 'home'],
      isPinned: false,
      category: 'glasses',
    },
  ];
}

describe('itemHelpers', () => {
  test('infers accurate categories from item names and labels', () => {
    expect(inferCategory('Car Keys')).toBe('keys');
    expect(inferCategory('Brown Leather Wallet')).toBe('wallet');
    expect(inferCategory('Reading Glasses')).toBe('glasses');
    expect(inferCategory('Sony Wireless Headphones')).toBe('electronics');
    expect(inferCategory('Daily Vitamins')).toBe('health');
  });

  test('matches search across name, location, description, labels, and transcript', () => {
    const item: Item = {
      ...createInitialItems()[0],
      audioTranscription: 'Left beside the garage door',
    };
    expect(matchesSearch(item, 'keys')).toBe(true);
    expect(matchesSearch(item, 'entryway')).toBe(true);
    expect(matchesSearch(item, 'toyota')).toBe(true);
    expect(matchesSearch(item, 'important')).toBe(true);
    expect(matchesSearch(item, 'garage door')).toBe(true);
    expect(matchesSearch(item, 'kitchen')).toBe(false);
  });

  test('formats relative time, duration, and unique IDs cleanly', () => {
    expect(formatRelativeTime(Date.now() - 10_000)).toBe('Just now');
    expect(formatDuration(65)).toBe('01:05');
    const id1 = generateId();
    const id2 = generateId();
    expect(id1).toBeTruthy();
    expect(id1).not.toEqual(id2);
  });
});

describe('Memory Assistant Web App — Full QA Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    store = createInitialItems();

    (authService.onAuthStateChange as jest.Mock).mockImplementation((cb: (user: null) => void) => {
      cb(null);
      return () => {};
    });
    (authService.isUserLoggedIn as jest.Mock).mockReturnValue(false);
    (authService.getCurrentUser as jest.Mock).mockReturnValue(null);
    (authService.logOut as jest.Mock).mockResolvedValue(undefined);

    (firestoreService.listenToCloudChanges as jest.Mock).mockReturnValue(null);
    (firestoreService.documentToItem as jest.Mock).mockReturnValue(null);
    (firestoreService.resetCloudSyncState as jest.Mock).mockImplementation(() => {});
    (firestoreService.onSyncStatusChange as jest.Mock).mockImplementation((cb) => {
      cb('local', null);
      return () => {};
    });

    (db.getAllItems as jest.Mock).mockImplementation(() => Promise.resolve([...store]));
    (db.insertDummyData as jest.Mock).mockImplementation(() => {
      store = createInitialItems();
      return Promise.resolve();
    });
    (db.getItemById as jest.Mock).mockImplementation((id: string) =>
      Promise.resolve(store.find((i) => i.id === id))
    );
    (db.addItem as jest.Mock).mockImplementation((item: Item) => {
      store = [item, ...store];
      return Promise.resolve(item);
    });
    (db.updateItem as jest.Mock).mockImplementation((item: Item) => {
      store = store.map((i) => (i.id === item.id ? item : i));
      return Promise.resolve(item);
    });
    (db.togglePinItem as jest.Mock).mockImplementation((id: string) => {
      const target = store.find((i) => i.id === id);
      if (!target) return Promise.resolve(undefined);
      const updated = { ...target, isPinned: !target.isPinned, updatedAt: Date.now() };
      store = store.map((i) => (i.id === id ? updated : i));
      return Promise.resolve(updated);
    });
    (db.deleteItem as jest.Mock).mockImplementation((id: string) => {
      store = store.filter((i) => i.id !== id);
      return Promise.resolve();
    });
    (db.mergeItemsFromCloud as jest.Mock).mockResolvedValue(false);
  });

  test('renders modern login screen and enters local offline mode', async () => {
    render(<App />);

    expect(screen.getByText(/never wonder where you left it/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /continue locally/i }));

    await waitFor(() => {
      expect(screen.getByText('Car Keys')).toBeInTheDocument();
    });
    expect(screen.getByText('Entryway bowl near front door')).toBeInTheDocument();
  });

  test('edits Car Keys details and saves cleanly without hanging', async () => {
    localStorage.setItem('memory-assistant-local-mode', 'true');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Car Keys')).toBeInTheDocument();
    });

    // Open Car Keys detail sheet -> Edit Details
    fireEvent.click(screen.getByText('Car Keys'));
    fireEvent.click(screen.getByRole('button', { name: /edit details/i }));

    const nameInput = screen.getByLabelText(/item name/i) as HTMLInputElement;
    expect(nameInput.value).toBe('Car Keys');

    fireEvent.change(nameInput, { target: { value: 'Car Keys (Updated)' } });
    fireEvent.change(screen.getByPlaceholderText(/entryway bowl/i), {
      target: { value: 'Garage hook by door' },
    });

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    // Modal closes and updated values appear immediately
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Car Keys (Updated)')).toBeInTheDocument();
    expect(screen.getByText('Garage hook by door')).toBeInTheDocument();
  });

  test('adds a new item and persists immediately', async () => {
    localStorage.setItem('memory-assistant-local-mode', 'true');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Car Keys')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /remember item/i }));
    fireEvent.change(screen.getByLabelText(/item name/i), {
      target: { value: 'Passport Pouch' },
    });
    fireEvent.click(screen.getByRole('button', { name: /office desk/i }));

    const submitBtns = screen.getAllByRole('button', { name: /remember item/i });
    fireEvent.click(submitBtns[submitBtns.length - 1]);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Passport Pouch')).toBeInTheDocument();
    expect(screen.getByText('Office Desk')).toBeInTheDocument();
  });

  test('updates location via "I moved this" and deletes an item cleanly', async () => {
    localStorage.setItem('memory-assistant-local-mode', 'true');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Everyday Wallet')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Everyday Wallet'));
    fireEvent.click(screen.getByRole('button', { name: /i moved this/i }));
    fireEvent.click(screen.getByRole('button', { name: /kitchen counter/i }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /entryway table/i })).not.toBeInTheDocument();
    });
    expect(screen.getAllByText('Kitchen Counter').length).toBeGreaterThan(0);

    // Delete from detail modal
    fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
    fireEvent.click(screen.getByRole('button', { name: /yes, delete/i }));

    await waitFor(() => {
      expect(screen.queryByText('Everyday Wallet')).not.toBeInTheDocument();
    });
  });

  test('honestly displays Saved Locally badge when authenticated but Cloud Firestore is unavailable', async () => {
    (authService.isUserLoggedIn as jest.Mock).mockReturnValue(true);
    (authService.getCurrentUser as jest.Mock).mockReturnValue({ email: 'user@example.com' });
    (authService.onAuthStateChange as jest.Mock).mockImplementation((cb) => {
      cb({ email: 'user@example.com' });
      return () => {};
    });
    (firestoreService.onSyncStatusChange as jest.Mock).mockImplementation((cb) => {
      cb('unavailable', 'Cloud Firestore API disabled');
      return () => {};
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('Car Keys')).toBeInTheDocument();
    });
    expect(screen.getByText('Saved Locally')).toBeInTheDocument();
    expect(screen.queryByText('Cloud Synced')).not.toBeInTheDocument();
  });

  test('does not resurrect sample items when user has deleted all items', async () => {
    localStorage.setItem('memory-assistant-local-mode', 'true');
    localStorage.setItem('memory-assistant-seeded-v1', 'true');
    store = [];

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/your memory vault is ready/i)).toBeInTheDocument();
    });
    expect(db.insertDummyData).not.toHaveBeenCalled();
  });
});
