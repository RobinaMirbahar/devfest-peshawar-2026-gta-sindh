export type GamePhase = 'TITLE' | 'PLAYING' | 'WASTED' | 'BUSTED';

export type VehicleKind =
  | 'jingle_truck'
  | 'w11_bus'
  | 'peoples_bus'
  | 'green_line'
  | 'bolan'
  | 'cd70'
  | 'rickshaw'
  | 'civic'
  | 'mehran'
  | 'indus_gt'
  | 'sindh_police';

export type WeaponId = 'pistol' | 'smg' | 'shotgun';

export type CameraMode = 'chase' | 'topdown' | 'hood';

export type TimeOfDay = 'golden' | 'night' | 'noon';

export type RadioStation = 'off' | 'sindh_beats' | 'karachi_nights';

export type KarachiZoneId =
  | 'whole_karachi'
  | 'clifton_seaview'
  | 'saddar_empress'
  | 'mazar_numaish'
  | 'shahrah_faisal'
  | 'keamari_dha'
  | 'peshawar_qissa_khwani'
  | 'peshawar_brt';

export interface KarachiZoneConfig {
  id: KarachiZoneId;
  name: string;
  shortName: string;
  center: { lat: number; lng: number };
  zoom: number;
  searchQuery: string;
  spawnX: number;
  spawnZ: number;
  spawnRotY: number;
  accent: string;
}

export const KARACHI_ZONES: KarachiZoneConfig[] = [
  {
    id: 'whole_karachi',
    name: 'Whole Karachi & Sindh (Full Roam)',
    shortName: 'Whole Karachi',
    center: { lat: 24.8607, lng: 67.0011 },
    zoom: 12,
    searchQuery: 'famous landmarks in Karachi Pakistan',
    spawnX: 6,
    spawnZ: 10,
    spawnRotY: Math.PI,
    accent: '#10b981',
  },
  {
    id: 'clifton_seaview',
    name: 'Karachi · Clifton, Teen Talwar & Seaview',
    shortName: 'Clifton & Seaview',
    center: { lat: 24.8138, lng: 67.0300 },
    zoom: 14,
    searchQuery: 'Clifton Beach Teen Talwar Karachi',
    spawnX: 0,
    spawnZ: 112,
    spawnRotY: 0,
    accent: '#0284c7',
  },
  {
    id: 'saddar_empress',
    name: 'Karachi · Saddar & Empress Market',
    shortName: 'Saddar & Empress',
    center: { lat: 24.8615, lng: 67.0285 },
    zoom: 15,
    searchQuery: 'Empress Market Burns Road Saddar Karachi',
    spawnX: 30,
    spawnZ: -8,
    spawnRotY: Math.PI,
    accent: '#be123c',
  },
  {
    id: 'mazar_numaish',
    name: 'Karachi · Mazar-e-Quaid & Numaish',
    shortName: 'Mazar & Numaish',
    center: { lat: 24.8754, lng: 67.0410 },
    zoom: 15,
    searchQuery: 'Mazar-e-Quaid Numaish Karachi',
    spawnX: -30,
    spawnZ: -8,
    spawnRotY: Math.PI,
    accent: '#f59e0b',
  },
  {
    id: 'shahrah_faisal',
    name: 'Karachi · Shahrah-e-Faisal Expressway',
    shortName: 'Shahrah-e-Faisal',
    center: { lat: 24.8670, lng: 67.0725 },
    zoom: 14,
    searchQuery: 'Shahrah-e-Faisal Nursery Karsaz Karachi',
    spawnX: 0,
    spawnZ: 0,
    spawnRotY: Math.PI / 2,
    accent: '#059669',
  },
  {
    id: 'keamari_dha',
    name: 'Karachi · Keamari Port & DHA Phase 8',
    shortName: 'Keamari & DHA',
    center: { lat: 24.8120, lng: 66.9820 },
    zoom: 14,
    searchQuery: 'Keamari Port Karachi Harbour',
    spawnX: 60,
    spawnZ: 74,
    spawnRotY: 0,
    accent: '#ea580c',
  },
  {
    id: 'peshawar_qissa_khwani',
    name: 'Peshawar · Qissa Khwani & Bab-e-Khyber',
    shortName: 'Peshawar · Khyber',
    center: { lat: 34.0080, lng: 71.5735 },
    zoom: 14,
    searchQuery: 'Qissa Khwani Bazaar Bala Hisar Fort Peshawar Pakistan',
    spawnX: -90,
    spawnZ: -68,
    spawnRotY: Math.PI,
    accent: '#b45309',
  },
  {
    id: 'peshawar_brt',
    name: 'Peshawar · Saddar & Zu Peshawar BRT',
    shortName: 'Peshawar · Zu BRT',
    center: { lat: 34.0045, lng: 71.5450 },
    zoom: 14,
    searchQuery: 'Saddar Bazaar University Road Peshawar Pakistan',
    spawnX: -60,
    spawnZ: -20,
    spawnRotY: 0,
    accent: '#0d9488',
  },
];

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
  kind: 'police' | 'mission' | 'workshop' | 'remote' | 'target' | 'vehicle' | 'snatcher';
  color?: string;
  rotY?: number;
  isLarge?: boolean;
}

export interface TrafficSignalHUD {
  intersectionName: string;
  color: 'red' | 'amber' | 'green';
  secondsLeft: number;
  enforcedStop: boolean;
}

export interface MinimapSignalDot {
  x: number;
  z: number;
  ns: 'red' | 'amber' | 'green';
  ew: 'red' | 'amber' | 'green';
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
  selectedZoneId: KarachiZoneId;
  nearVehiclePrompt: string | null;
  activeMission: ActiveMissionHUD | null;
  snatcherAlert: string | null;
  snatchersStopped: number;
  trafficSignal: TrafficSignalHUD | null;
  signalDots: MinimapSignalDot[];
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
  w11_bus: 'W-11 Decorated Minibus',
  peoples_bus: 'Peoples Bus Service (Red)',
  green_line: 'Green Line BRT Bus',
  bolan: 'Suzuki Bolan (Carry Dabba)',
  cd70: 'Honda CD-70 Motorbike',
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
