/**
 * ProfileSelectionCoordinator (Single Source of Truth)
 *
 * Explicitly separates:
 * - ActiveAppliedProfileId (pushed to the controller/bridge)
 * - InspectedProfileId (currently viewed/edited in UI)
 * - IsAutoSwitchPaused (true if HasUnsavedDraft, IsPinned, IsQuietMode, or IsProfileLocked)
 *
 * Also manages a local per-session Undo stack for inspected profile edits.
 */

export type AutoSwitchPauseReason =
  | 'none'
  | 'unsaved-draft'
  | 'pinned'
  | 'quiet-mode'
  | 'profile-locked';

export interface ProfileSelectionState<TProfile = unknown> {
  activeAppliedProfileId: string | null;
  inspectedProfileId: string | null;
  catalogUpdatePinnedProfileId: string | null;
  pendingCatalogReload: boolean;
  hasUnsavedDraft: boolean;
  isPinned: boolean;
  isQuietMode: boolean;
  isProfileLocked: boolean;
  isAutoSwitchPaused: boolean;
  pauseReason: AutoSwitchPauseReason;
  canUndo: boolean;
  undoDepth: number;
  lastUndoSnapshot: TProfile | null;
}

export class ProfileSelectionCoordinator<TProfile = unknown> {
  private activeAppliedProfileId: string | null = null;
  private inspectedProfileId: string | null = null;
  private hasUnsavedDraft = false;
  private isPinned = false;
  private isQuietMode = false;
  private isProfileLocked = false;
  private catalogUpdatePinnedProfileId: string | null = null;
  private pendingCatalogReload = false;
  private undoStack: TProfile[] = [];
  private readonly maxUndoDepth = 20;

  private computePauseReason(): AutoSwitchPauseReason {
    if (this.hasUnsavedDraft) return 'unsaved-draft';
    if (this.isProfileLocked) return 'profile-locked';
    if (this.isPinned) return 'pinned';
    if (this.isQuietMode) return 'quiet-mode';
    return 'none';
  }

  setActiveAppliedProfile(profileId: string | null): void {
    this.activeAppliedProfileId = profileId;
    if (this.inspectedProfileId === null && profileId !== null) {
      this.inspectedProfileId = profileId;
    }
  }

  setInspectedProfile(profileId: string | null): void {
    if (this.inspectedProfileId !== profileId) {
      this.inspectedProfileId = profileId;
      this.hasUnsavedDraft = false;
      this.undoStack = [];
    }
  }

  markDraft(dirty: boolean, previousSnapshot?: TProfile): void {
    if (dirty && previousSnapshot !== undefined) {
      this.undoStack.push(structuredClone(previousSnapshot));
      if (this.undoStack.length > this.maxUndoDepth) {
        this.undoStack.shift();
      }
    }
    this.hasUnsavedDraft = dirty;
  }

  undoLastEdit(): TProfile | null {
    const previous = this.undoStack.pop() ?? null;
    if (this.undoStack.length === 0) {
      this.hasUnsavedDraft = false;
    }
    return previous;
  }

  commitDraft(): void {
    this.hasUnsavedDraft = false;
    this.undoStack = [];
  }

  setPinned(pinned: boolean): void {
    this.isPinned = pinned;
  }

  setQuietMode(quiet: boolean): void {
    this.isQuietMode = quiet;
  }

  setProfileLocked(locked: boolean): void {
    this.isProfileLocked = locked;
  }

  /**
   * Pins the active profile for the duration of an active game session so hot
   * catalog updates cannot mutate or swap parameters mid-game.
   */
  pinActiveProfileForSession(profileId?: string | null): void {
    const target = profileId ?? this.activeAppliedProfileId;
    if (!target) return;
    this.catalogUpdatePinnedProfileId = target;
    this.isPinned = true;
  }

  markPendingCatalogReload(): void {
    if (this.catalogUpdatePinnedProfileId !== null) {
      this.pendingCatalogReload = true;
    }
  }

  unpinActiveProfileForSession(): { hadPendingCatalogReload: boolean } {
    const hadPendingCatalogReload = this.pendingCatalogReload;
    this.catalogUpdatePinnedProfileId = null;
    this.pendingCatalogReload = false;
    this.isPinned = false;
    return { hadPendingCatalogReload };
  }

  /**
   * Returns true if auto-switch is allowed to apply a newly detected game profile.
   */
  canAutoSwitchTo(targetProfileId: string | null): boolean {
    if (this.computePauseReason() !== 'none') {
      return false;
    }
    return targetProfileId !== this.activeAppliedProfileId;
  }

  getState(): ProfileSelectionState<TProfile> {
    const pauseReason = this.computePauseReason();
    return {
      activeAppliedProfileId: this.activeAppliedProfileId,
      inspectedProfileId: this.inspectedProfileId,
      catalogUpdatePinnedProfileId: this.catalogUpdatePinnedProfileId,
      pendingCatalogReload: this.pendingCatalogReload,
      hasUnsavedDraft: this.hasUnsavedDraft,
      isPinned: this.isPinned,
      isQuietMode: this.isQuietMode,
      isProfileLocked: this.isProfileLocked,
      isAutoSwitchPaused: pauseReason !== 'none',
      pauseReason,
      canUndo: this.undoStack.length > 0,
      undoDepth: this.undoStack.length,
      lastUndoSnapshot: this.undoStack.length > 0 ? this.undoStack[this.undoStack.length - 1] : null
    };
  }
}
