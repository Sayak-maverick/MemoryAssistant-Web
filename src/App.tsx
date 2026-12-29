import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Item } from './types/item.types';
import ItemCard from './components/ItemCard/ItemCard';
import LoginPage from './pages/LoginPage/LoginPage';
import AddEditItemModal from './components/AddEditItemModal/AddEditItemModal';
import ItemDetailModal from './components/ItemDetailModal/ItemDetailModal';
import ToastContainer, { ToastMessage } from './components/Toast/Toast';
import {
  BrandLogoIcon,
  CloseIcon,
  CloudIcon,
  CloudOffIcon,
  GridIcon,
  ListIcon,
  LogOutIcon,
  MapPinIcon,
  MicIcon,
  MoonIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SunIcon,
} from './components/Icons/Icons';
import {
  onAuthStateChange,
  logOut,
  isUserLoggedIn,
  getCurrentUser,
} from './services/auth.service';
import {
  CloudSyncStatus,
  listenToCloudChanges,
  documentToItem,
  onSyncStatusChange,
  resetCloudSyncState,
} from './services/firestoreService';
import {
  getAllItems,
  insertDummyData,
  deleteItem,
  togglePinItem,
  updateItem,
  mergeItemsFromCloud,
} from './database/db';
import { getGreeting, matchesSearch } from './utils/itemHelpers';
import './App.css';

type FilterPreset = 'all' | 'pinned' | 'located' | 'voice' | 'photo';
type SortOption = 'recent' | 'pinned' | 'az';
type ViewMode = 'grid' | 'list';

const SEEDED_STORAGE_KEY = 'memory-assistant-seeded-v1';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const stored = localStorage.getItem('memory-assistant-theme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

function getInitialLocalMode(): boolean {
  try {
    return localStorage.getItem('memory-assistant-local-mode') === 'true';
  } catch {
    return false;
  }
}

function hasAlreadySeeded(): boolean {
  try {
    return localStorage.getItem(SEEDED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function markSeeded(): void {
  try {
    localStorage.setItem(SEEDED_STORAGE_KEY, 'true');
  } catch {
    // Ignore
  }
}

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(isUserLoggedIn());
  const [userEmail, setUserEmail] = useState<string | null>(getCurrentUser()?.email || null);
  const [isLocalMode, setIsLocalMode] = useState(getInitialLocalMode);
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('memory-assistant-theme', theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    const unsubscribe = onAuthStateChange((user) => {
      setIsLoggedIn(user !== null);
      setUserEmail(user?.email || null);
      resetCloudSyncState();
      if (user) {
        setIsLocalMode(false);
        try {
          localStorage.removeItem('memory-assistant-local-mode');
        } catch {
          // Ignore
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const handleContinueOffline = () => {
    setIsLocalMode(true);
    try {
      localStorage.setItem('memory-assistant-local-mode', 'true');
    } catch {
      // Ignore
    }
  };

  const handleExitToLogin = async () => {
    if (isLoggedIn) {
      try {
        await logOut();
      } catch (error) {
        console.error('Logout failed:', error);
      }
    }
    setIsLocalMode(false);
    try {
      localStorage.removeItem('memory-assistant-local-mode');
    } catch {
      // Ignore
    }
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  if (!isLoggedIn && !isLocalMode) {
    return (
      <LoginPage
        onLoginSuccess={() => setIsLoggedIn(true)}
        onContinueOffline={handleContinueOffline}
      />
    );
  }

  return (
    <HomeScreen
      isAuthenticated={isLoggedIn}
      userEmail={userEmail}
      theme={theme}
      onToggleTheme={toggleTheme}
      onExitAuth={handleExitToLogin}
    />
  );
}

interface HomeScreenProps {
  isAuthenticated: boolean;
  userEmail: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onExitAuth: () => void;
}

function HomeScreen({
  isAuthenticated,
  userEmail,
  theme,
  onToggleTheme,
  onExitAuth,
}: HomeScreenProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activePreset, setActivePreset] = useState<FilterPreset>('all');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('pinned');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(
    isAuthenticated ? 'syncing' : 'local'
  );
  const [syncReason, setSyncReason] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshItems = useCallback(async () => {
    const itemsFromDB = await getAllItems();
    setItems(itemsFromDB);
  }, []);

  // Subscribe to cloud sync status updates
  useEffect(() => {
    return onSyncStatusChange((status, reason) => {
      setSyncStatus(status);
      setSyncReason(reason);
    });
  }, []);

  // Load local items on mount (seed sample items ONLY once on genuine first visit)
  useEffect(() => {
    let active = true;
    async function loadItems() {
      try {
        const itemsFromDB = await getAllItems();
        if (!active) return;

        if (itemsFromDB.length === 0 && !hasAlreadySeeded()) {
          await insertDummyData();
          markSeeded();
          const seeded = await getAllItems();
          if (active) setItems(seeded);
        } else {
          if (itemsFromDB.length > 0) markSeeded();
          setItems(itemsFromDB);
        }
      } catch (error) {
        console.error('Error loading items:', error);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadItems();
    return () => {
      active = false;
    };
  }, []);

  // Subscribe to real-time Firestore updates when authenticated (Last-Write-Wins + delete aware)
  useEffect(() => {
    if (!isAuthenticated) return;
    const unsubscribe = listenToCloudChanges(async (snapshot) => {
      if (!snapshot) return;

      const upserted: Item[] = [];
      const removedIds: string[] = [];

      if (typeof snapshot.docChanges === 'function') {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            removedIds.push(change.doc.id);
          } else {
            const parsed = documentToItem(change.doc.data());
            if (parsed) upserted.push(parsed);
          }
        });
      } else {
        snapshot.forEach((docSnap) => {
          const parsed = documentToItem(docSnap.data());
          if (parsed) upserted.push(parsed);
        });
      }

      if (upserted.length > 0 || removedIds.length > 0) {
        const changed = await mergeItemsFromCloud(upserted, removedIds);
        if (changed) {
          await refreshItems();
        }
      }
    });
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [isAuthenticated, refreshItems]);

  // Keyboard shortcuts: "/" focuses search, "Escape" closes modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if (e.key === '/' && !isInputFocused && !modalState && !selectedItemId) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (modalState) {
          setModalState(null);
        } else if (selectedItemId) {
          setSelectedItemId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalState, selectedItemId]);

  const stats = useMemo(() => {
    return {
      total: items.length,
      pinned: items.filter((i) => i.isPinned).length,
      located: items.filter((i) => Boolean(i.locationName || i.latitude !== undefined)).length,
      voice: items.filter((i) => Boolean(i.audioUrl || i.audioTranscription)).length,
      photo: items.filter((i) => Boolean(i.imageUrl)).length,
    };
  }, [items]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach((item) => {
      item.labels.forEach((label) => {
        const key = label.trim().toLowerCase();
        if (key) counts.set(key, (counts.get(key) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [items]);

  const filteredItems = useMemo(() => {
    const result = items.filter((item) => {
      if (!matchesSearch(item, searchQuery)) return false;
      if (activePreset === 'pinned' && !item.isPinned) return false;
      if (activePreset === 'located' && !item.locationName && item.latitude === undefined) return false;
      if (activePreset === 'voice' && !item.audioUrl && !item.audioTranscription) return false;
      if (activePreset === 'photo' && !item.imageUrl) return false;
      if (activeTag && !item.labels.map((l) => l.toLowerCase()).includes(activeTag)) return false;
      return true;
    });

    return [...result].sort((a, b) => {
      if (sortBy === 'az') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'pinned') {
        const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
        if (pinDiff !== 0) return pinDiff;
      }
      return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt);
    });
  }, [items, searchQuery, activePreset, activeTag, sortBy]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) || null,
    [items, selectedItemId]
  );

  const editingItem = useMemo(
    () => (modalState && modalState !== 'add' ? items.find((i) => i.id === modalState) : undefined),
    [items, modalState]
  );

  const handleTogglePin = async (item: Item, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const updated = await togglePinItem(item.id);
    await refreshItems();
    if (updated) {
      pushToast(
        updated.isPinned ? `Pinned “${updated.name}”` : `Unpinned “${updated.name}”`,
        'info'
      );
    }
  };

  const handleQuickMove = async (item: Item, newLocation: string) => {
    await updateItem({
      ...item,
      locationName: newLocation,
      updatedAt: Date.now(),
    });
    await refreshItems();
    pushToast(`Moved “${item.name}” to ${newLocation}`);
  };

  const handleDeleteFromDetail = async (item: Item) => {
    await deleteItem(item.id);
    await refreshItems();
    pushToast(`Removed “${item.name}”`, 'danger');
  };

  const hasActiveFilters = Boolean(searchQuery.trim() || activePreset !== 'all' || activeTag);

  const clearFilters = () => {
    setSearchQuery('');
    setActivePreset('all');
    setActiveTag(null);
  };

  const syncBadgeLabel = !isAuthenticated
    ? 'Local Mode'
    : syncStatus === 'synced'
    ? 'Cloud Synced'
    : syncStatus === 'syncing'
    ? 'Syncing...'
    : 'Saved Locally';

  const syncBadgeTitle = !isAuthenticated
    ? 'Saving locally on this device via IndexedDB'
    : syncStatus === 'synced'
    ? `Cloud sync active (${userEmail || 'Signed in'})`
    : syncReason || 'Changes are saved locally on this device.';

  const isCloudLive = isAuthenticated && syncStatus === 'synced';

  return (
    <div className="app-shell">
      {/* Top Navigation */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-brand">
            <span className="brand-badge">
              <BrandLogoIcon size={24} />
            </span>
            <div className="brand-copy">
              <span className="brand-title">Memory Assistant</span>
              <span className="brand-subtitle">Personal Recall Vault</span>
            </div>
          </div>

          <div className="topbar-actions">
            <div className={`sync-pill ${isCloudLive ? 'cloud' : 'local'}`} title={syncBadgeTitle}>
              {isCloudLive ? <CloudIcon size={14} /> : <CloudOffIcon size={14} />}
              <span>{syncBadgeLabel}</span>
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <MoonIcon size={17} /> : <SunIcon size={17} />}
            </button>

            <button type="button" className="add-item-cta" onClick={() => setModalState('add')}>
              <PlusIcon size={16} />
              <span>Remember Item</span>
            </button>

            <button
              type="button"
              className="account-btn"
              onClick={onExitAuth}
              title={isAuthenticated ? `Sign out (${userEmail || ''})` : 'Sign in for cloud sync'}
            >
              <LogOutIcon size={15} />
              <span>{isAuthenticated ? 'Sign Out' : 'Sign In'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="workspace">
        {/* Hero Recall Header */}
        <section className="recall-hero">
          <div className="recall-hero-top">
            <div>
              <p className="recall-greeting">{getGreeting()}</p>
              <h1>Where did I leave it?</h1>
            </div>

            <div className="recall-stats" aria-label="Vault summary">
              <div className="stat-chip">
                <strong>{stats.total}</strong>
                <span>Items</span>
              </div>
              <div className="stat-chip accent">
                <strong>{stats.pinned}</strong>
                <span>Pinned</span>
              </div>
              <div className="stat-chip">
                <strong>{stats.located}</strong>
                <span>Located</span>
              </div>
            </div>
          </div>

          {/* Search Bar */}
          <div className="search-shell">
            <span className="search-icon">
              <SearchIcon size={19} />
            </span>
            <input
              ref={searchInputRef}
              type="search"
              className="search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items, spots, descriptions, or voice notes..."
              aria-label="Search remembered items"
            />
            {searchQuery ? (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <CloseIcon size={16} />
              </button>
            ) : (
              <kbd className="search-kbd" aria-hidden="true">
                /
              </kbd>
            )}
          </div>
        </section>

        {/* Filter & Sort Controls */}
        <section className="controls-bar" aria-label="Filter and sort items">
          <div className="filter-pills">
            <button
              type="button"
              className={`filter-pill ${activePreset === 'all' && !activeTag ? 'active' : ''}`}
              onClick={() => {
                setActivePreset('all');
                setActiveTag(null);
              }}
            >
              All <span>{stats.total}</span>
            </button>
            <button
              type="button"
              className={`filter-pill ${activePreset === 'pinned' ? 'active' : ''}`}
              onClick={() => setActivePreset((p) => (p === 'pinned' ? 'all' : 'pinned'))}
            >
              <PinIcon size={13} filled={activePreset === 'pinned'} /> Pinned{' '}
              <span>{stats.pinned}</span>
            </button>
            <button
              type="button"
              className={`filter-pill ${activePreset === 'located' ? 'active' : ''}`}
              onClick={() => setActivePreset((p) => (p === 'located' ? 'all' : 'located'))}
            >
              <MapPinIcon size={13} /> Located <span>{stats.located}</span>
            </button>
            {stats.voice > 0 && (
              <button
                type="button"
                className={`filter-pill ${activePreset === 'voice' ? 'active' : ''}`}
                onClick={() => setActivePreset((p) => (p === 'voice' ? 'all' : 'voice'))}
              >
                <MicIcon size={13} /> Voice <span>{stats.voice}</span>
              </button>
            )}

            {allTags.length > 0 && <span className="pill-divider" aria-hidden="true" />}

            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className={`filter-pill tag ${activeTag === tag ? 'active' : ''}`}
                onClick={() => setActiveTag((prev) => (prev === tag ? null : tag))}
              >
                #{tag}
              </button>
            ))}
          </div>

          <div className="view-controls">
            <select
              className="sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort items"
            >
              <option value="pinned">Pinned first</option>
              <option value="recent">Recently updated</option>
              <option value="az">Name (A–Z)</option>
            </select>

            <div className="view-toggle" role="group" aria-label="Layout view">
              <button
                type="button"
                className={viewMode === 'grid' ? 'active' : ''}
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                aria-pressed={viewMode === 'grid'}
                title="Grid view"
              >
                <GridIcon size={15} />
              </button>
              <button
                type="button"
                className={viewMode === 'list' ? 'active' : ''}
                onClick={() => setViewMode('list')}
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                title="List view"
              >
                <ListIcon size={15} />
              </button>
            </div>
          </div>
        </section>

        {/* Items Display */}
        {isLoading ? (
          <div className="skeleton-grid" aria-busy="true" aria-label="Loading items">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="skeleton-card" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <BrandLogoIcon size={36} />
            </div>
            <h2>Your memory vault is ready</h2>
            <p>
              Save everyday essentials with a quick photo, voice note, or spot so you never have to
              search the house again.
            </p>
            <button type="button" className="add-item-cta" onClick={() => setModalState('add')}>
              <PlusIcon size={16} /> Remember Your First Item
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="empty-state">
            <h2>No matching items found</h2>
            <p>
              Try a different keyword, room name, or tag — or clear your current filters to view all{' '}
              {items.length} remembered items.
            </p>
            {hasActiveFilters && (
              <button type="button" className="clear-filters-btn" onClick={clearFilters}>
                Clear search &amp; filters
              </button>
            )}
          </div>
        ) : (
          <section
            className={viewMode === 'grid' ? 'items-grid' : 'items-list'}
            aria-label="Remembered items"
          >
            {filteredItems.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                viewMode={viewMode}
                theme={theme}
                onOpen={() => setSelectedItemId(item.id)}
                onTogglePin={(e) => void handleTogglePin(item, e)}
              />
            ))}
          </section>
        )}
      </main>

      {/* Mobile Floating Action Button */}
      <button
        type="button"
        className="mobile-fab"
        onClick={() => setModalState('add')}
        aria-label="Remember new item"
      >
        <PlusIcon size={24} />
      </button>

      {/* Item Recall Detail Sheet */}
      <ItemDetailModal
        item={selectedItem}
        theme={theme}
        onClose={() => setSelectedItemId(null)}
        onEdit={(item) => {
          setSelectedItemId(null);
          setModalState(item.id);
        }}
        onDelete={handleDeleteFromDetail}
        onTogglePin={(item) => handleTogglePin(item)}
        onQuickMove={handleQuickMove}
      />

      {/* Add / Edit Item Modal */}
      <AddEditItemModal
        isOpen={modalState !== null}
        itemId={modalState === 'add' ? undefined : modalState || undefined}
        initialItem={editingItem}
        onClose={() => setModalState(null)}
        onSaved={async (message) => {
          await refreshItems();
          setModalState(null);
          pushToast(message);
        }}
      />

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
