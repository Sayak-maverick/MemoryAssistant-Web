import React, { useState, useEffect, useRef } from 'react';
import { Item } from '../../types/item.types';
import { addItem, updateItem, deleteItem, getItemById } from '../../database/db';
import { detectLabels, suggestItemName } from '../../services/visionService';
import { AudioRecorder, transcribeAudio } from '../../services/audioService';
import { getCurrentLocation, isGeolocationSupported } from '../../services/locationService';
import { compressImageFile } from '../../utils/imageUtils';
import {
  QUICK_LABELS,
  QUICK_LOCATIONS,
  formatDuration,
  generateId,
  inferCategory,
} from '../../utils/itemHelpers';
import {
  CameraIcon,
  CheckIcon,
  CloseIcon,
  MapPinIcon,
  MicIcon,
  PinIcon,
  PlusIcon,
  SparklesIcon,
  StopIcon,
  TrashIcon,
} from '../Icons/Icons';
import './AddEditItemModal.css';

interface AddEditItemModalProps {
  isOpen: boolean;
  itemId?: string;
  initialItem?: Item;
  onClose: () => void;
  onSaved: (message: string) => void | Promise<void>;
}

const AddEditItemModal: React.FC<AddEditItemModalProps> = ({
  isOpen,
  itemId,
  initialItem,
  onClose,
  onSaved,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [labelsList, setLabelsList] = useState<string[]>([]);
  const [labelInput, setLabelInput] = useState('');
  const [isPinned, setIsPinned] = useState(false);

  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [isDetectingLabels, setIsDetectingLabels] = useState(false);
  const [suggestedLabels, setSuggestedLabels] = useState<string[]>([]);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  const [audioUrl, setAudioUrl] = useState<string | undefined>(undefined);
  const [audioTranscription, setAudioTranscription] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const audioRecorderRef = useRef<AudioRecorder | null>(null);

  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);
  const [locationName, setLocationName] = useState('');
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isEditMode = Boolean(itemId);

  useEffect(() => {
    if (!isRecording) {
      setRecordingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    if (!isOpen) {
      audioRecorderRef.current?.cancelRecording();
      setIsRecording(false);
      setIsLoading(false);
      setIsTranscribing(false);
      setIsDetectingLabels(false);
      setIsFetchingLocation(false);
      setShowDeleteDialog(false);
      setFormError(null);
      return;
    }

    let cancelled = false;

    // Reset ALL transient states cleanly every time the modal opens
    setIsLoading(false);
    setIsRecording(false);
    setIsTranscribing(false);
    setIsDetectingLabels(false);
    setIsFetchingLocation(false);
    setFormError(null);
    setShowDeleteDialog(false);
    setSuggestedLabels([]);
    setLabelInput('');

    const hydrateFromItem = (item: Item) => {
      setName(item.name);
      setDescription(item.description || '');
      setLabelsList(Array.isArray(item.labels) ? [...item.labels] : []);
      setIsPinned(Boolean(item.isPinned));
      setImageUrl(item.imageUrl);
      setAudioUrl(item.audioUrl);
      setAudioTranscription(item.audioTranscription || '');
      setLatitude(item.latitude);
      setLongitude(item.longitude);
      setLocationName(item.locationName || '');
    };

    if (itemId) {
      // Synchronous hydration from parent state avoids blank-form flash
      if (initialItem && initialItem.id === itemId) {
        hydrateFromItem(initialItem);
      } else {
        getItemById(itemId).then((item) => {
          if (!cancelled && item) {
            hydrateFromItem(item);
          }
        });
      }
    } else {
      setName('');
      setDescription('');
      setLabelsList([]);
      setIsPinned(false);
      setImageUrl(undefined);
      setAudioUrl(undefined);
      setAudioTranscription('');
      setLatitude(undefined);
      setLongitude(undefined);
      setLocationName('');
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, itemId, initialItem]);

  useEffect(() => {
    return () => {
      audioRecorderRef.current?.cancelRecording();
    };
  }, []);

  const addLabelChip = (raw: string) => {
    const cleaned = raw.trim().toLowerCase();
    if (!cleaned) return;
    setLabelsList((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]));
  };

  const removeLabelChip = (target: string) => {
    setLabelsList((prev) => prev.filter((item) => item !== target));
  };

  const handleLabelKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      e.stopPropagation();
      if (labelInput.trim()) {
        addLabelChip(labelInput);
        setLabelInput('');
      }
    } else if (e.key === 'Backspace' && !labelInput && labelsList.length > 0) {
      setLabelsList((prev) => prev.slice(0, -1));
    }
  };

  const processImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setFormError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }

    setFormError(null);
    try {
      const dataUrl = await compressImageFile(file);
      setImageUrl(dataUrl);

      setIsDetectingLabels(true);
      try {
        const detectedLabels = await detectLabels(dataUrl);
        setSuggestedLabels(detectedLabels);

        setName((prevName) =>
          !prevName.trim() && detectedLabels.length > 0 ? suggestItemName(detectedLabels) : prevName
        );

        setLabelsList((prevLabels) =>
          prevLabels.length === 0 && detectedLabels.length > 0
            ? detectedLabels.slice(0, 4)
            : prevLabels
        );
      } catch (error) {
        console.warn('AI label detection unavailable:', error);
      } finally {
        setIsDetectingLabels(false);
      }
    } catch (error) {
      console.error('Failed to process image:', error);
      setFormError('Could not load that image. Please try another photo.');
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so picking the same file again triggers onChange
    e.target.value = '';
    if (file) {
      void processImageFile(file);
    }
  };

  const handleDropPhoto = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingPhoto(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processImageFile(file);
    }
  };

  const startRecording = async () => {
    setFormError(null);
    try {
      if (!audioRecorderRef.current) {
        audioRecorderRef.current = new AudioRecorder();
      }
      await audioRecorderRef.current.startRecording();
      setIsRecording(true);
    } catch (error) {
      console.error('Failed to start recording:', error);
      setFormError('Could not access microphone. Please allow microphone permission in your browser.');
    }
  };

  const stopRecording = async () => {
    try {
      if (!audioRecorderRef.current) return;
      const dataUrl = await audioRecorderRef.current.stopRecording();
      setAudioUrl(dataUrl);
      setIsRecording(false);

      setIsTranscribing(true);
      const transcription = await transcribeAudio(dataUrl);
      if (transcription) {
        setAudioTranscription(transcription);
      }
    } catch (error) {
      console.error('Failed to stop recording:', error);
      setIsRecording(false);
      setFormError('Voice recording could not be saved. Please try again.');
    } finally {
      setIsTranscribing(false);
    }
  };

  const deleteAudio = () => {
    setAudioUrl(undefined);
    setAudioTranscription('');
    audioRecorderRef.current?.cancelRecording();
  };

  const handleCaptureGPS = async () => {
    setFormError(null);
    if (!isGeolocationSupported()) {
      setFormError('Geolocation is not supported by this browser.');
      return;
    }

    setIsFetchingLocation(true);
    try {
      const locationData = await getCurrentLocation();
      setLatitude(locationData.latitude);
      setLongitude(locationData.longitude);
      setLocationName(locationData.locationName);
    } catch (error: any) {
      console.error('Location error:', error);
      setFormError(
        error?.message || 'Unable to fetch GPS location. You can still type the spot manually.'
      );
    } finally {
      setIsFetchingLocation(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setFormError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Please enter a name for this item.');
      return;
    }

    const pendingLabel = labelInput.trim().toLowerCase();
    const finalLabels =
      pendingLabel && !labelsList.includes(pendingLabel)
        ? [...labelsList, pendingLabel]
        : labelsList;

    setIsLoading(true);
    try {
      const trimmedLocation = locationName.trim() || undefined;
      const inferredCategory = inferCategory(trimmedName, finalLabels);
      const now = Date.now();

      if (isEditMode && itemId) {
        const existingItem = (await getItemById(itemId)) || initialItem;
        const updatedItem: Item = {
          id: itemId,
          createdAt: existingItem?.createdAt ?? now,
          name: trimmedName,
          description: description.trim() || undefined,
          labels: finalLabels,
          imageUrl,
          audioUrl,
          audioTranscription: audioTranscription.trim() || undefined,
          latitude,
          longitude,
          locationName: trimmedLocation,
          isPinned,
          category: inferredCategory,
          updatedAt: now,
        };
        await updateItem(updatedItem);
        await onSaved(`Updated “${trimmedName}”`);
      } else {
        const newItem: Item = {
          id: generateId(),
          name: trimmedName,
          description: description.trim() || undefined,
          createdAt: now,
          updatedAt: now,
          labels: finalLabels,
          imageUrl,
          audioUrl,
          audioTranscription: audioTranscription.trim() || undefined,
          latitude,
          longitude,
          locationName: trimmedLocation,
          isPinned,
          category: inferredCategory,
        };
        await addItem(newItem);
        await onSaved(`Remembered “${trimmedName}”`);
      }
      onClose();
    } catch (error) {
      console.error('Error saving item:', error);
      setFormError('Failed to save item. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!itemId || isLoading) return;
    setIsLoading(true);
    try {
      await deleteItem(itemId);
      setShowDeleteDialog(false);
      await onSaved(`Removed “${name || 'item'}”`);
      onClose();
    } catch (error) {
      console.error('Error deleting item:', error);
      setFormError('Failed to delete item.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="modal-overlay"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label={isEditMode ? 'Edit Item' : 'Remember New Item'}
      >
        <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <div>
              <h2>{isEditMode ? 'Edit Item' : 'Remember an Item'}</h2>
              <p>Save a spot, snapshot, or quick voice note so you can find it effortlessly.</p>
            </div>
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close modal"
            >
              <CloseIcon size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="modal-form" noValidate>
            {formError && (
              <div className="modal-error-banner" role="alert">
                {formError}
              </div>
            )}

            {/* Section 1: What is it? */}
            <section className="form-card">
              <div className="form-card-title-row">
                <h3>1. Item Details</h3>
                <button
                  type="button"
                  className={`pin-toggle-pill ${isPinned ? 'active' : ''}`}
                  onClick={() => setIsPinned((prev) => !prev)}
                >
                  <PinIcon size={14} filled={isPinned} />
                  <span>{isPinned ? 'Pinned Essential' : 'Pin to Top'}</span>
                </button>
              </div>

              <div className="field-group">
                <label htmlFor="item-name">
                  Item Name <span className="required">*</span>
                </label>
                <input
                  type="text"
                  id="item-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Car Keys, Reading Glasses, Passport"
                  disabled={isLoading}
                  required
                  autoFocus
                />
              </div>

              <div className="field-group">
                <label htmlFor="item-description">Helpful Details</label>
                <textarea
                  id="item-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Color, case, pouch, or any memory cue..."
                  rows={2}
                  disabled={isLoading}
                />
              </div>
            </section>

            {/* Section 2: Where did you leave it? */}
            <section className="form-card">
              <div className="form-card-title-row">
                <h3>2. Where Did You Leave It?</h3>
                <button
                  type="button"
                  className="gps-btn"
                  onClick={handleCaptureGPS}
                  disabled={isFetchingLocation || isLoading}
                >
                  <MapPinIcon size={14} />
                  <span>{isFetchingLocation ? 'Locating...' : 'Use Current GPS'}</span>
                </button>
              </div>

              <div className="field-group">
                <input
                  type="text"
                  id="item-location"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  placeholder="e.g., Entryway bowl near front door"
                  disabled={isLoading}
                />
              </div>

              <div className="quick-chip-row">
                {QUICK_LOCATIONS.map((spot) => (
                  <button
                    key={spot}
                    type="button"
                    className={`choice-chip ${locationName === spot ? 'selected' : ''}`}
                    onClick={() => setLocationName(spot)}
                    disabled={isLoading}
                  >
                    {spot}
                  </button>
                ))}
              </div>

              {latitude !== undefined && longitude !== undefined && (
                <div className="gps-badge-row">
                  <span>
                    GPS coordinates saved: {latitude.toFixed(4)}, {longitude.toFixed(4)}
                  </span>
                  <button
                    type="button"
                    className="inline-link-btn"
                    onClick={() => {
                      setLatitude(undefined);
                      setLongitude(undefined);
                    }}
                  >
                    Clear GPS
                  </button>
                </div>
              )}
            </section>

            {/* Section 3: Photo & AI Tagging */}
            <section className="form-card">
              <div className="form-card-title-row">
                <h3>3. Photo &amp; AI Object Tagging</h3>
                {isDetectingLabels && (
                  <span className="ai-status-pill">
                    <SparklesIcon size={13} /> Analyzing image...
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                id="item-photo"
                accept="image/*"
                onChange={handleImageChange}
                disabled={isLoading}
                className="visually-hidden-input"
              />

              {imageUrl ? (
                <div className="photo-preview-box">
                  <img src={imageUrl} alt="Item preview" />
                  <div className="photo-preview-actions">
                    <button
                      type="button"
                      className="photo-action-btn"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isLoading}
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      className="photo-action-btn danger"
                      onClick={() => {
                        setImageUrl(undefined);
                        setSuggestedLabels([]);
                      }}
                      disabled={isLoading}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`photo-dropzone ${isDraggingPhoto ? 'dragging' : ''}`}
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingPhoto(true);
                  }}
                  onDragLeave={() => setIsDraggingPhoto(false)}
                  onDrop={handleDropPhoto}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                >
                  <span className="dropzone-icon">
                    <CameraIcon size={22} />
                  </span>
                  <strong>Drop a photo here or click to upload</strong>
                  <span>Auto-compressed &amp; tagged with AI</span>
                </div>
              )}

              {suggestedLabels.length > 0 && !isDetectingLabels && (
                <div className="ai-suggestions">
                  <span className="ai-suggestions-label">
                    <SparklesIcon size={13} /> AI detected (tap to add):
                  </span>
                  <div className="quick-chip-row">
                    {suggestedLabels.map((lbl) => {
                      const active = labelsList.includes(lbl);
                      return (
                        <button
                          key={lbl}
                          type="button"
                          className={`choice-chip ${active ? 'selected' : ''}`}
                          onClick={() => (active ? removeLabelChip(lbl) : addLabelChip(lbl))}
                        >
                          {active ? '✓ ' : '+ '}
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Section 4: Voice Memory Note */}
            <section className="form-card">
              <div className="form-card-title-row">
                <h3>4. Voice Memory Note</h3>
                {isTranscribing && (
                  <span className="ai-status-pill">
                    <SparklesIcon size={13} /> Transcribing...
                  </span>
                )}
              </div>

              {!audioUrl ? (
                <button
                  type="button"
                  className={`voice-record-btn ${isRecording ? 'recording' : ''}`}
                  onClick={isRecording ? stopRecording : startRecording}
                  disabled={isLoading || isTranscribing}
                >
                  {isRecording ? (
                    <>
                      <span className="rec-dot" />
                      <StopIcon size={16} />
                      <span>Stop Recording ({formatDuration(recordingSeconds)})</span>
                    </>
                  ) : (
                    <>
                      <MicIcon size={16} />
                      <span>Record Voice Note (15+ languages)</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="voice-saved-box">
                  <audio controls src={audioUrl} className="voice-audio-el" />
                  <div className="field-group">
                    <label htmlFor="audio-transcript">Transcription</label>
                    <textarea
                      id="audio-transcript"
                      rows={2}
                      value={audioTranscription}
                      onChange={(e) => setAudioTranscription(e.target.value)}
                      placeholder="Auto-transcribed speech appears here (you can also edit it)..."
                    />
                  </div>
                  <button
                    type="button"
                    className="inline-danger-btn"
                    onClick={deleteAudio}
                    disabled={isLoading}
                  >
                    <TrashIcon size={14} /> Remove voice note
                  </button>
                </div>
              )}
            </section>

            {/* Section 5: Labels / Tags */}
            <section className="form-card">
              <h3>5. Labels</h3>
              <div className="tag-builder">
                {labelsList.map((label) => (
                  <span key={label} className="editable-tag">
                    #{label}
                    <button
                      type="button"
                      onClick={() => removeLabelChip(label)}
                      aria-label={`Remove tag ${label}`}
                    >
                      <CloseIcon size={12} />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  onKeyDown={handleLabelKeyDown}
                  onBlur={() => {
                    if (labelInput.trim()) {
                      addLabelChip(labelInput);
                      setLabelInput('');
                    }
                  }}
                  placeholder={
                    labelsList.length === 0 ? 'Type a tag and press Enter...' : 'Add tag...'
                  }
                  disabled={isLoading}
                />
              </div>

              <div className="quick-chip-row">
                {QUICK_LABELS.map((tag) => {
                  const selected = labelsList.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      className={`choice-chip ${selected ? 'selected' : ''}`}
                      onClick={() => (selected ? removeLabelChip(tag) : addLabelChip(tag))}
                    >
                      {selected ? '✓ ' : '+ '}
                      {tag}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Actions */}
            <div className="modal-footer">
              {isEditMode && (
                <button
                  type="button"
                  className="modal-delete-btn"
                  onClick={() => setShowDeleteDialog(true)}
                  disabled={isLoading}
                >
                  <TrashIcon size={15} /> Delete
                </button>
              )}
              <div className="modal-footer-right">
                <button
                  type="button"
                  className="modal-cancel-btn"
                  onClick={onClose}
                  disabled={isLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="modal-save-btn"
                  disabled={isLoading || !name.trim()}
                >
                  {isEditMode ? <CheckIcon size={16} /> : <PlusIcon size={16} />}
                  <span>
                    {isLoading ? 'Saving...' : isEditMode ? 'Save Changes' : 'Remember Item'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {showDeleteDialog && (
        <div className="modal-overlay nested" onClick={() => setShowDeleteDialog(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <h3>Delete “{name}”?</h3>
            <p>This permanently removes the item from your vault and synced devices.</p>
            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="modal-cancel-btn"
                onClick={() => setShowDeleteDialog(false)}
                disabled={isLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="confirm-delete-btn"
                onClick={handleDelete}
                disabled={isLoading}
              >
                {isLoading ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AddEditItemModal;
