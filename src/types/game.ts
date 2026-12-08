export type GamePhase = 'TITLE' | 'PLAYING' | 'WASTED' | 'BUSTED';

export type VehicleKind =
  | 'jingle_truck'
  | 'rickshaw'
  | 'civic'
  | 'mehran'
  | 'indus_gt'
  | 'sindh_police';

export type WeaponId = 'pistol' | 'smg' | 'shotgun';

export type CameraMode = 'chase' | 'topdown' | 'hood';

export type TimeOfDay = 'golden' | 'night' | 'noon';

export type RadioStation = 'off' | 'sindh_beats' | 'karachi_nights';

export interface RemotePlayer {
  id: string;
  roomId: string;
  callsign: string;
  accentColor: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  vx: number;
  vz: number;
  mode: 'foot' | 'vehicle';
  vehicleKind: VehicleKind | null;
  vehicleColor: string;
  wantedStars: number;
  health: number;
  cash: number;
  weapon: WeaponId;
}

export interface ChatMessageItem {
  id: string;
  senderId: string;
  callsign: string;
  accentColor: string;
  text: string;
  timestamp: number;
}

export interface RoomSummary {
  id: string;
  label: string;
  playerCount: number;
}

export interface ActiveMissionHUD {
  id: string;
  title: string;
  objective: string;
  reward: number;
  timeLeft: number;
  progressText: string;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: 'police' | 'mission' | 'workshop' | 'remote' | 'target' | 'vehicle';
  color?: string;
}

export interface GameHUDSnapshot {
  phase: GamePhase;
  cash: number;
  health: number;
  armor: number;
  wantedStars: number;
  weapon: WeaponId;
  ammo: number;
  inVehicle: boolean;
  vehicleName: string;
  vehicleHealth: number;
  speedKmh: number;
  district: string;
  nearVehiclePrompt: string | null;
  activeMission: ActiveMissionHUD | null;
  bannerText: string | null;
  bannerSubtext: string | null;
  bannerTone: 'gold' | 'emerald' | 'crimson';
  missionsCompleted: number;
  takedowns: number;
  highestWanted: number;
  playerX: number;
  playerZ: number;
  playerRotY: number;
  blips: MinimapBlip[];
}

export const VEHICLE_LABELS: Record<VehicleKind, string> = {
  jingle_truck: 'Bedford Jingle Truck',
  rickshaw: 'Chingchi Auto-Rickshaw',
  civic: 'Civic Turbo RS',
  mehran: 'Mehran Boss Hatch',
  indus_gt: 'Indus GT Coupe',
  sindh_police: 'Sindh Police Mobile',
};

export const WEAPON_LABELS: Record<WeaponId, string> = {
  pistol: '9mm Pistol',
  smg: 'MP5 Compact',
  shotgun: '12G Pump',
};
