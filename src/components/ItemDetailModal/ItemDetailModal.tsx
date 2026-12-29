import React, { useState, useEffect } from 'react';
import { Item } from '../../types/item.types';
import {
  CATEGORY_VISUALS,
  QUICK_LOCATIONS,
  formatFullDateTime,
  formatRelativeTime,
  inferCategory,
} from '../../utils/itemHelpers';
import {
  CategoryIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  EditIcon,
  ExternalLinkIcon,
  MapPinIcon,
  MicIcon,
  PinIcon,
  TrashIcon,
} from '../Icons/Icons';
import './ItemDetailModal.css';

interface ItemDetailModalProps {
  item: Item | null;
  theme: 'light' | 'dark';
  onClose: () => void;
  onEdit: (item: Item) => void;
  onDelete: (item: Item) => Promise<void>;
  onTogglePin: (item: Item) => Promise<void>;
  onQuickMove: (item: Item, newLocation: string) => Promise<void>;
}

const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  theme,
  onClose,
  onEdit,
  onDelete,
  onTogglePin,
  onQuickMove,
}) => {
  const [showMovePicker, setShowMovePicker] = useState(false);
  const [customSpot, setCustomSpot] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Reset transient UI state whenever the active item changes or modal closes
  useEffect(() => {
    setShowMovePicker(false);
    setCustomSpot('');
    setConfirmDelete(false);
    setIsBusy(false);
    setActionError(null);
  }, [item?.id]);

  if (!item) return null;

  const category = item.category || inferCategory(item.name, item.labels);
  const visual = CATEGORY_VISUALS[category];
  const tileBg = theme === 'dark' ? visual.bgDark : visual.bgLight;
  const tileFg = theme === 'dark' ? visual.fgDark : visual.fgLight;
  const updatedTime = item.updatedAt || item.createdAt;

  const mapsUrl =
    item.latitude !== undefined && item.longitude !== undefined
      ? `https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`
      : null;

  const handleSpotSave = async (spot: string) => {
    const trimmed = spot.trim();
    if (!trimmed || isBusy) return;
    setIsBusy(true);
    setActionError(null);
    try {
      await onQuickMove(item, trimmed);
      setCustomSpot('');
      setShowMovePicker(false);
    } catch (error) {
      console.error('Failed to update spot:', error);
      setActionError('Could not update location. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setActionError(null);
    try {
      await onDelete(item);
      setConfirmDelete(false);
      onClose();
    } catch (error) {
      console.error('Failed to delete item:', error);
      setActionError('Could not delete item. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      className="detail-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
    >
      <div className="detail-sheet" onClick={(e) => e.stopPropagation()}>
        {/* Visual Banner */}
        <div
          className={`detail-hero ${item.imageUrl ? 'has-photo' : ''}`}
          style={!item.imageUrl ? { background: tileBg, color: tileFg } : undefined}
        >
          {item.imageUrl ? (
            <img src={item.imageUrl} alt={item.name} />
          ) : (
            <div className="detail-hero-art">
              <div className="detail-hero-icon">
                <CategoryIcon category={category} size={36} />
              </div>
              <span>{visual.label}</span>
            </div>
          )}

          <div className="detail-hero-controls">
            <button
              type="button"
              className={`detail-pill-btn ${item.isPinned ? 'pinned' : ''}`}
              onClick={() => void onTogglePin(item)}
              disabled={isBusy}
            >
              <PinIcon size={15} filled={Boolean(item.isPinned)} />
              <span>{item.isPinned ? 'Pinned' : 'Pin'}</span>
            </button>

            <button
              type="button"
              className="detail-close-btn"
              onClick={onClose}
              aria-label="Close details"
            >
              <CloseIcon size={18} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="detail-content">
          {actionError && (
            <div className="modal-error-banner" role="alert">
              {actionError}
            </div>
          )}

          <div className="detail-title-row">
            <h2>{item.name}</h2>
            <span className="detail-timestamp" title={formatFullDateTime(updatedTime)}>
              <ClockIcon size={13} /> Updated {formatRelativeTime(updatedTime)}
            </span>
          </div>

          {/* Highlighted Location Recall Box */}
          <div className="detail-spot-card">
            <div className="detail-spot-head">
              <div className="detail-spot-label">
                <MapPinIcon size={16} />
                <span>Where you left it</span>
              </div>
              <button
                type="button"
                className="detail-move-toggle"
                onClick={() => setShowMovePicker((prev) => !prev)}
              >
                {showMovePicker ? 'Cancel' : 'I moved this'}
              </button>
            </div>

            <div className="detail-spot-value">
              {item.locationName || 'No location saved yet'}
            </div>

            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="detail-maps-link"
              >
                <span>
                  GPS: {item.latitude?.toFixed(4)}, {item.longitude?.toFixed(4)}
                </span>
                <ExternalLinkIcon size={13} />
              </a>
            )}

            {showMovePicker && (
              <div className="quick-move-panel">
                <div className="quick-move-chips">
                  {QUICK_LOCATIONS.map((spot) => (
                    <button
                      key={spot}
                      type="button"
                      className="quick-spot-chip"
                      disabled={isBusy}
                      onClick={() => void handleSpotSave(spot)}
                    >
                      {spot}
                    </button>
                  ))}
                </div>
                <form
                  className="quick-move-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSpotSave(customSpot);
                  }}
                >
                  <input
                    type="text"
                    placeholder="Or type exact spot (e.g., Top hallway shelf)..."
                    value={customSpot}
                    onChange={(e) => setCustomSpot(e.target.value)}
                    disabled={isBusy}
                  />
                  <button type="submit" disabled={isBusy || !customSpot.trim()}>
                    <CheckIcon size={15} /> Save
                  </button>
                </form>
              </div>
            )}
          </div>

          {item.description && (
            <div className="detail-section">
              <h4>Notes &amp; Description</h4>
              <p>{item.description}</p>
            </div>
          )}

          {(item.audioUrl || item.audioTranscription) && (
            <div className="detail-section detail-voice-card">
              <div className="detail-voice-head">
                <MicIcon size={15} />
                <span>Voice Memory Note</span>
              </div>
              {item.audioUrl && <audio controls src={item.audioUrl} className="detail-audio" />}
              {item.audioTranscription && (
                <blockquote className="detail-transcript">“{item.audioTranscription}”</blockquote>
              )}
            </div>
          )}

          {item.labels.length > 0 && (
            <div className="detail-section">
              <h4>Tags</h4>
              <div className="detail-tags">
                {item.labels.map((label) => (
                  <span key={label} className="detail-tag">
                    #{label}
                  </span>
                ))}
              </div>
            </div>
          )}

          {confirmDelete ? (
            <div className="detail-delete-confirm">
              <p>Delete “{item.name}” permanently?</p>
              <div className="detail-delete-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setConfirmDelete(false)}
                  disabled={isBusy}
                >
                  Keep Item
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => void handleConfirmDelete()}
                  disabled={isBusy}
                >
                  {isBusy ? 'Deleting...' : 'Yes, Delete'}
                </button>
              </div>
            </div>
          ) : (
            <div className="detail-actions">
              <button
                type="button"
                className="btn-danger-ghost"
                onClick={() => setConfirmDelete(true)}
                disabled={isBusy}
              >
                <TrashIcon size={15} /> Delete
              </button>
              <div className="detail-actions-right">
                <button type="button" className="btn-secondary" onClick={onClose}>
                  Close
                </button>
                <button type="button" className="btn-primary" onClick={() => onEdit(item)}>
                  <EditIcon size={15} /> Edit Details
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ItemDetailModal;
