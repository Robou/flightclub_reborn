import { create } from 'zustand';
import type { HudSnapshot } from '@/lib/sim/Game';

/** UI-facing state only; the simulation never re-renders React per frame. */
export interface UiState extends HudSnapshot {
  help: boolean;
  muted: boolean;
}

export const useHud = create<UiState>(() => ({
  lines: ['Flight Club is loading...', '', ''],
  instruments: false,
  compassX: 0,
  compassY: 1,
  vario: 0,
  varioMax: 0.3,
  prompting: false,
  gliderType: 1,
  paused: false,
  speedy: false,
  cameraMode: 2,
  help: false,
  muted: false,
}));
