import React from 'react';
import { Item } from '../../types/item.types';
import {
  CATEGORY_VISUALS,
  formatRelativeTime,
  inferCategory,
} from '../../utils/itemHelpers';
import {
  CategoryIcon,
  ClockIcon,
  MapPinIcon,
  MicIcon,
  PinIcon,
} from '../Icons/Icons';
import './ItemCard.css';

interface ItemCardProps {
  item: Item;
  viewMode: 'grid' | 'list';
  theme: 'light' | 'dark';
  onOpen: () => void;
  onTogglePin: (e: React.MouseEvent) => void;
}

const ItemCard: React.FC<ItemCardProps> = ({
  item,
  viewMode,
  theme,
  onOpen,
  onTogglePin,
}) => {
  const category = item.category || inferCategory(item.name, item.labels);
  const visual = CATEGORY_VISUALS[category];
  const timestamp = item.updatedAt || item.createdAt;
  const tileBg = theme === 'dark' ? visual.bgDark : visual.bgLight;
  const tileFg = theme === 'dark' ? visual.fgDark : visual.fgLight;

  if (viewMode === 'list') {
    return (
      <article
        className={`item-row ${item.isPinned ? 'is-pinned' : ''}`}
        onClick={onOpen}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen();
          }
        }}
      >
        <div
          className="item-row-thumb"
          style={!item.imageUrl ? { background: tileBg, color: tileFg } : undefined}
        >
          {item.imageUrl ? (
            <img src={item.imageUrl} alt={item.name} />
          ) : (
            <CategoryIcon category={category} size={22} />
          )}
        </div>

        <div className="item-row-body">
          <div className="item-row-top">
            <h3 className="item-card-title">{item.name}</h3>
            {item.locationName && (
              <span className="item-location-pill">
                <MapPinIcon size={13} />
                <span>{item.locationName}</span>
              </span>
            )}
          </div>

          {(item.description || item.audioTranscription) && (
            <p className="item-card-desc">
              {item.description || `“${item.audioTranscription}”`}
            </p>
          )}

          <div className="item-row-meta">
            {item.audioUrl && (
              <span className="item-media-chip">
                <MicIcon size={12} /> Voice note
              </span>
            )}
            {item.labels.slice(0, 3).map((label) => (
              <span key={label} className="item-tag-chip">
                {label}
              </span>
            ))}
          </div>
        </div>

        <div className="item-row-right">
          <button
            type="button"
            className={`item-pin-btn ${item.isPinned ? 'active' : ''}`}
            onClick={onTogglePin}
            aria-label={item.isPinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
            title={item.isPinned ? 'Pinned essential' : 'Pin to top'}
          >
            <PinIcon size={16} filled={Boolean(item.isPinned)} />
          </button>
          <span className="item-time">
            <ClockIcon size={12} />
            {formatRelativeTime(timestamp)}
          </span>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`item-card ${item.isPinned ? 'is-pinned' : ''}`}
      onClick={onOpen}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div
        className={`item-card-media ${item.imageUrl ? 'has-photo' : ''}`}
        style={!item.imageUrl ? { background: tileBg, color: tileFg } : undefined}
      >
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.name} loading="lazy" />
        ) : (
          <div className="item-card-art">
            <div className="item-art-circle">
              <CategoryIcon category={category} size={30} />
            </div>
            <span className="item-art-label">{visual.label}</span>
          </div>
        )}

        <div className="item-media-overlay">
          <div className="item-media-badges">
            {item.audioUrl && (
              <span className="media-pill" title="Includes voice note">
                <MicIcon size={12} /> Voice
              </span>
            )}
          </div>
          <button
            type="button"
            className={`item-pin-btn floating ${item.isPinned ? 'active' : ''}`}
            onClick={onTogglePin}
            aria-label={item.isPinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
            title={item.isPinned ? 'Pinned essential' : 'Pin to top'}
          >
            <PinIcon size={15} filled={Boolean(item.isPinned)} />
          </button>
        </div>
      </div>

      <div className="item-card-body">
        <div className="item-card-head">
          <h3 className="item-card-title">{item.name}</h3>
        </div>

        {item.locationName ? (
          <div className="item-location-pill">
            <MapPinIcon size={13} />
            <span>{item.locationName}</span>
          </div>
        ) : (
          <div className="item-location-muted">No spot recorded yet</div>
        )}

        {(item.description || item.audioTranscription) && (
          <p className="item-card-desc">
            {item.description || `“${item.audioTranscription}”`}
          </p>
        )}

        <div className="item-card-footer">
          <div className="item-card-tags">
            {item.labels.slice(0, 3).map((label) => (
              <span key={label} className="item-tag-chip">
                {label}
              </span>
            ))}
            {item.labels.length > 3 && (
              <span className="item-tag-more">+{item.labels.length - 3}</span>
            )}
          </div>
          <span className="item-time">
            <ClockIcon size={12} />
            {formatRelativeTime(timestamp)}
          </span>
        </div>
      </div>
    </article>
  );
};

export default ItemCard;
