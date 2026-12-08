import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { SimulationEvent, TankState } from '@shrimply/shared';
import type { TankVisualWorld } from '../game/tankVisuals';

export interface TankRuntime {
  tankRef: MutableRefObject<TankState>;
  worldRef: MutableRefObject<TankVisualWorld>;
  setTank: Dispatch<SetStateAction<TankState>>;
  announceSimEvents: (events: SimulationEvent[]) => void;
}
