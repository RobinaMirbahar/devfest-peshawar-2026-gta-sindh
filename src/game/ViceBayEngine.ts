import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  ActiveMissionHUD,
  CameraMode,
  GameHUDSnapshot,
  GamePhase,
  MinimapBlip,
  RadioStation,
  RemotePlayer,
  TimeOfDay,
  VehicleKind,
  WeaponId,
} from '../types/game';
import { VEHICLE_LABELS } from '../types/game';
import { SindhAudioEngine } from './audio';
import {
  buildSindhCity,
  getDistrictName,
  ROAD_COORDS,
  WORLD_PLAY_LIMIT,
  type BoxCollider,
  type CityBuildResult,
} from './cityBuilder';
import {
  createCharacterMesh,
  createNameTagSprite,
  createVehicleMesh,
  type CharacterMeshBundle,
  type VehicleMeshBundle,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';

interface VehicleEntity {
  id: string;
  kind: VehicleKind;
  color: string;
  bundle: VehicleMeshBundle;
  x: number;
  y: number;
  z: number;
  vy: number;
  rotY: number;
  speed: number;
  steerAngle: number;
  health: number;
  maxHealth: number;
  isPolice: boolean;
  aiAxis: 'x' | 'z';
  aiDir: 1 | -1;
  aiRoadCoord: number;
  aiPauseTimer: number;
  occupiedByPlayer: boolean;
  smokeTimer: number;
}

interface PedEntity {
  id: string;
  bundle: CharacterMeshBundle;
  x: number;
  z: number;
  rotY: number;
  speed: number;
  health: number;
  isRival: boolean;
  fleeTimer: number;
  walkPhase: number;
  shootCooldown: number;
  alive: boolean;
}

interface PickupEntity {
  id: string;
  kind: 'cash' | 'medkit' | 'armor';
  mesh: THREE.Mesh;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

interface TracerEffect {
  line: THREE.Line;
  life: number;
}

interface ParticleEffect {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface RemoteVisual {
  root: THREE.Group;
  charBundle: CharacterMeshBundle;
  vehicleBundle: VehicleMeshBundle | null;
  vehicleKind: VehicleKind | null;
  vehicleColor: string;
  nameSprite: THREE.Sprite;
  callsign: string;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  mode: 'foot' | 'vehicle';
}

interface MissionDef {
  id: string;
  title: string;
  kind: 'checkpoint' | 'takedown' | 'escape';
  reward: number;
  timeLimit: number;
  waypoints?: Array<[number, number]>;
}

const MISSIONS: MissionDef[] = [
  {
    id: 'shahrah-express',
    title: 'Shahrah-e-Faisal Express',
    kind: 'checkpoint',
    reward: 15000,
    timeLimit: 75,
    waypoints: [
      [0, -60],
      [60, -60],
      [60, 60],
      [120, 120],
    ],
  },
  {
    id: 'saddar-syndicate',
    title: 'Saddar Syndicate Takedown',
    kind: 'takedown',
    reward: 20000,
    timeLimit: 90,
  },
  {
    id: 'clifton-escape',
    title: 'Clifton Seaview Escape',
    kind: 'escape',
    reward: 25000,
    timeLimit: 38,
  },
  {
    id: 'keamari-stunt',
    title: 'Keamari Harbor Stunt Run',
    kind: 'checkpoint',
    reward: 18000,
    timeLimit: 70,
    waypoints: [
      [-60, 60],
      [-60, 120],
      [0, 129],
      [60, 120],
    ],
  },
];

const VEHICLE_SPECS: Record<
  VehicleKind,
  { maxSpeed: number; accel: number; turn: number; hp: number }
> = {
  indus_gt: { maxSpeed: 39, accel: 28, turn: 2.6, hp: 120 },
  civic: { maxSpeed: 33, accel: 23, turn: 2.45, hp: 130 },
  sindh_police: { maxSpeed: 35, accel: 25, turn: 2.5, hp: 165 },
  mehran: { maxSpeed: 27, accel: 20, turn: 2.8, hp: 105 },
  rickshaw: { maxSpeed: 24, accel: 22, turn: 3.3, hp: 90 },
  jingle_truck: { maxSpeed: 26, accel: 16, turn: 1.95, hp: 260 },
};

const PAINT_PALETTE = ['#046a38', '#be123c', '#0284c7', '#d97706', '#f8fafc', '#1e293b'];

// Pre-allocated math helpers (zero GC inside animation loop)
const _camDesired = new THREE.Vector3();
const _lookDesired = new THREE.Vector3();
const _lookCurrent = new THREE.Vector3();

export interface EngineCallbacks {
  onHUDUpdate: (snapshot: GameHUDSnapshot) => void;
  onStatsCommit: (stats: {
    cash: number;
    missionsCompleted: number;
    takedowns: number;
    highestWanted: number;
  }) => void;
  onMultiplayerStateEmit: (payload: {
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
  }) => void;
  onMultiplayerShotEmit: (
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    weapon: WeaponId,
  ) => void;
  onMultiplayerHornEmit: () => void;
}

export class ViceBayEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio = new SindhAudioEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;

  private textures!: ProceduralTextureSet;
  private city!: CityBuildResult;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  // Player state
  private phase: GamePhase = 'TITLE';
  private playerBundle!: CharacterMeshBundle;
  private playerX = 6;
  private playerY = 0;
  private playerZ = 10;
  private playerVy = 0;
  private playerRotY = Math.PI;
  private playerWalkPhase = 0;
  private playerVehicle: VehicleEntity | null = null;
  private playerColor = '#10b981';

  private cash = 25000;
  private health = 100;
  private armor = 50;
  private wantedStars = 0;
  private wantedCooldown = 0;
  private bustTimer = 0;
  private weapon: WeaponId = 'pistol';
  private ammo: Record<WeaponId, number> = { pistol: 999, smg: 180, shotgun: 48 };
  private shootCooldown = 0;
  private missionsCompleted = 0;
  private takedowns = 0;
  private highestWanted = 0;

  // Banner notifications
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTone: 'gold' | 'emerald' | 'crimson' = 'gold';
  private bannerTimer = 0;

  // World entities
  private vehicles: VehicleEntity[] = [];
  private peds: PedEntity[] = [];
  private pickups: PickupEntity[] = [];
  private tracers: TracerEffect[] = [];
  private particles: ParticleEffect[] = [];
  private remoteVisuals = new Map<string, RemoteVisual>();

  // Mission state
  private activeMission: {
    def: MissionDef;
    waypointIdx: number;
    timeLeft: number;
    rivalsTotal: number;
    rivalsLeft: number;
  } | null = null;
  private nextMissionIndex = 0;
  private missionBeaconMesh!: THREE.Mesh;
  private missionBeaconPos = new THREE.Vector3(14, 0, -14);
  private workshopCooldown = 0;

  // Settings & controls
  private cameraMode: CameraMode = 'chase';
  private timeOfDay: TimeOfDay = 'golden';
  private keys = new Set<string>();
  private mouseShooting = false;
  private chatFocused = false;
  private hudThrottle = 0;
  private netThrottle = 0;
  private statsDirty = false;
  private statsTimer = 0;
  private sirenFlashTimer = 0;

  // Shared particle geometry
  private particleGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initialProfile?: {
      cash?: number;
      missionsCompleted?: number;
      takedowns?: number;
      highestWanted?: number;
      accentColor?: string;
    },
  ) {
    this.container = container;
    this.callbacks = callbacks;
    if (initialProfile) {
      if (typeof initialProfile.cash === 'number') this.cash = initialProfile.cash;
      if (typeof initialProfile.missionsCompleted === 'number') {
        this.missionsCompleted = initialProfile.missionsCompleted;
      }
      if (typeof initialProfile.takedowns === 'number') this.takedowns = initialProfile.takedowns;
      if (typeof initialProfile.highestWanted === 'number') {
        this.highestWanted = initialProfile.highestWanted;
      }
      if (initialProfile.accentColor) this.playerColor = initialProfile.accentColor;
    }

    this.initRendererAndScene();
    this.initWorldEntities();
    this.bindEvents();
    this.applyTimeOfDay(this.timeOfDay);
    this.emitHUD();
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 520);
    this.camera.position.set(22, 18, 36);

    // Mandatory procedural RoomEnvironment for PBR reflections on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Outdoor Rig
    this.hemiLight = new THREE.HemisphereLight(0xfde68a, 0x1e293b, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 2.2);
    this.sunLight.position.set(70, 95, 55);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 68;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    this.rimLight.position.set(-60, 45, -70);
    this.scene.add(this.rimLight);

    // Procedural Textures + Sindh/Karachi 3D City
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.city = buildSindhCity(this.textures);
    this.scene.add(this.city.group);

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initWorldEntities(): void {
    // Local Player Character (with Sindhi Ajrak shoulder drape!)
    this.playerBundle = createCharacterMesh(this.playerColor, this.textures, { isPlayer: true });
    this.playerBundle.group.position.set(this.playerX, 0, this.playerZ);
    this.scene.add(this.playerBundle.group);

    // Hero Starter Vehicles parked right outside spawn on Shahrah-e-Faisal!
    this.spawnVehicle('jingle_truck', '#046a38', -4, 4, 0, false, true);
    this.spawnVehicle('indus_gt', '#059669', 10, 4, Math.PI, false, true);
    this.spawnVehicle('rickshaw', '#15803d', 4, -8, Math.PI / 2, false, true);
    this.spawnVehicle('civic', '#f8fafc', -12, 16, 0, false, true);

    // Autonomous Karachi Traffic AI (15 cruisers across avenues)
    const trafficKinds: VehicleKind[] = [
      'civic',
      'mehran',
      'rickshaw',
      'jingle_truck',
      'indus_gt',
      'mehran',
      'rickshaw',
    ];
    for (let i = 0; i < 15; i++) {
      const axis = i % 2 === 0 ? 'z' : 'x';
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const dir: 1 | -1 = i % 3 === 0 ? -1 : 1;
      const laneOffset = dir === 1 ? -3.4 : 3.4;
      const posAlong = -110 + ((i * 37) % 220);
      const x = axis === 'z' ? road + laneOffset : posAlong;
      const z = axis === 'z' ? posAlong : road + laneOffset;
      const rotY = axis === 'z' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      const kind = trafficKinds[i % trafficKinds.length];
      const color = PAINT_PALETTE[i % PAINT_PALETTE.length];
      const v = this.spawnVehicle(kind, color, x, z, rotY, false, false);
      v.aiAxis = axis;
      v.aiDir = dir;
      v.aiRoadCoord = road;
    }

    // 2 patrolling Sindh Police Mobiles (dormant until wantedStars > 0)
    this.spawnVehicle('sindh_police', '#0f1f3d', 60 + 3.4, -30, 0, true, false);
    this.spawnVehicle('sindh_police', '#0f1f3d', -60 - 3.4, 40, Math.PI, true, false);

    // 22 Pedestrians walking sidewalks across Karachi districts
    const pedPalette = ['#d97706', '#0284c7', '#be123c', '#059669', '#7c3aed', '#e2e8f0'];
    for (let i = 0; i < 22; i++) {
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const side = i % 2 === 0 ? 9.2 : -9.2;
      const along = -105 + ((i * 43) % 210);
      const px = i % 3 === 0 ? road + side : along;
      const pz = i % 3 === 0 ? along : road + side;
      this.spawnPed(px, pz, pedPalette[i % pedPalette.length], false);
    }

    // Collectible Pickups around landmarks (PKR Cash, Medkits, Armor)
    const pickupSpots: Array<[number, number, 'cash' | 'medkit' | 'armor']> = [
      [30, -14, 'cash'],
      [-30, -14, 'armor'],
      [0, 124, 'cash'],
      [60, 134, 'cash'],
      [-30, 48, 'medkit'],
      [90, 62, 'armor'],
      [-60, -60, 'medkit'],
      [60, 0, 'cash'],
      [-90, 0, 'cash'],
    ];
    pickupSpots.forEach(([x, z, kind], idx) => {
      const color = kind === 'cash' ? 0x10b981 : kind === 'medkit' ? 0xef4444 : 0x3b82f6;
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.7, 0),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.9,
          roughness: 0.25,
          metalness: 0.5,
        }),
      );
      mesh.position.set(x, 1.15, z);
      this.scene.add(mesh);
      this.pickups.push({
        id: `pk_${idx}`,
        kind,
        mesh,
        x,
        z,
        active: true,
        respawnTimer: 0,
      });
    });

    // Golden Glowing Mission Beacon Pillar
    this.missionBeaconMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.3, 18, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.missionBeaconMesh.position.set(this.missionBeaconPos.x, 9, this.missionBeaconPos.z);
    this.scene.add(this.missionBeaconMesh);
  }

  private spawnVehicle(
    kind: VehicleKind,
    color: string,
    x: number,
    z: number,
    rotY: number,
    isPolice: boolean,
    parked: boolean,
  ): VehicleEntity {
    const bundle = createVehicleMesh(kind, color, this.textures);
    bundle.group.position.set(x, 0.03, z);
    bundle.group.rotation.y = rotY;
    this.scene.add(bundle.group);

    const spec = VEHICLE_SPECS[kind];
    const entity: VehicleEntity = {
      id: `veh_${Math.random().toString(36).slice(2, 8)}`,
      kind,
      color,
      bundle,
      x,
      y: 0.03,
      z,
      vy: 0,
      rotY,
      speed: 0,
      steerAngle: 0,
      health: spec.hp,
      maxHealth: spec.hp,
      isPolice,
      aiAxis: 'z',
      aiDir: 1,
      aiRoadCoord: 0,
      aiPauseTimer: parked ? 99999 : 0,
      occupiedByPlayer: false,
      smokeTimer: 0,
    };
    this.vehicles.push(entity);
    return entity;
  }

  private spawnPed(x: number, z: number, color: string, isRival: boolean): PedEntity {
    const bundle = createCharacterMesh(color, this.textures, { isRival });
    bundle.group.position.set(x, 0.04, z);
    this.scene.add(bundle.group);
    const ped: PedEntity = {
      id: `ped_${Math.random().toString(36).slice(2, 8)}`,
      bundle,
      x,
      z,
      rotY: Math.random() * Math.PI * 2,
      speed: isRival ? 4.4 : 2.2 + Math.random() * 1.1,
      health: isRival ? 65 : 35,
      isRival,
      fleeTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      shootCooldown: 1.2,
      alive: true,
    };
    this.peds.push(ped);
    return ped;
  }

  // ---- Public API called from React UI ----

  public startGame(): void {
    this.audio.unlock();
    this.phase = 'PLAYING';
    this.showBanner('WELCOME TO KARACHI & SINDH', 'Press F near any car or Jingle Truck to drive', 'emerald');
    this.emitHUD();
  }

  public respawnPlayer(): void {
    this.audio.unlock();
    this.phase = 'PLAYING';
    if (this.playerVehicle) {
      this.playerVehicle.occupiedByPlayer = false;
      this.playerVehicle = null;
    }
    this.playerBundle.group.visible = true;
    this.playerX = 6;
    this.playerY = 0;
    this.playerZ = 10;
    this.playerVy = 0;
    this.playerRotY = Math.PI;
    this.health = 100;
    this.armor = 50;
    this.wantedStars = 0;
    this.bustTimer = 0;
    this.activeMission = null;
    this.missionBeaconPos.set(14, 0, -14);
    this.cash = Math.max(0, this.cash - 1500);
    this.statsDirty = true;
    this.showBanner('BACK ON THE STREETS', 'Hospital bill Rs. 1,500 · Ready for action', 'gold');
    this.emitHUD();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    this.applyTimeOfDay(tod);
  }

  public setRadioStation(station: RadioStation): void {
    this.audio.setRadioStation(station);
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setChatFocused(focused: boolean): void {
    this.chatFocused = focused;
    if (focused) {
      this.keys.clear();
      this.mouseShooting = false;
    }
  }

  public applyCloudProfile(stats: {
    cash: number;
    missionsCompleted: number;
    takedowns: number;
    highestWanted: number;
    accentColor: string;
  }): void {
    this.cash = Math.max(this.cash, stats.cash);
    this.missionsCompleted = Math.max(this.missionsCompleted, stats.missionsCompleted);
    this.takedowns = Math.max(this.takedowns, stats.takedowns);
    this.highestWanted = Math.max(this.highestWanted, stats.highestWanted);
    this.playerColor = stats.accentColor;
    this.emitHUD();
  }

  public startNextMission(): void {
    if (this.phase !== 'PLAYING') return;
    const def = MISSIONS[this.nextMissionIndex % MISSIONS.length];
    this.nextMissionIndex++;

    // Remove previous rival targets
    this.peds = this.peds.filter((p) => {
      if (p.isRival) {
        this.scene.remove(p.bundle.group);
        return false;
      }
      return true;
    });

    if (def.kind === 'takedown') {
      const spots: Array<[number, number]> = [
        [24, -18],
        [40, -34],
        [20, -44],
      ];
      spots.forEach(([sx, sz]) => this.spawnPed(sx, sz, '#991b1b', true));
      this.activeMission = {
        def,
        waypointIdx: 0,
        timeLeft: def.timeLimit,
        rivalsTotal: spots.length,
        rivalsLeft: spots.length,
      };
      this.missionBeaconPos.set(30, 0, -24);
    } else if (def.kind === 'escape') {
      this.addWantedStars(3);
      this.activeMission = {
        def,
        waypointIdx: 0,
        timeLeft: def.timeLimit,
        rivalsTotal: 0,
        rivalsLeft: 0,
      };
      this.missionBeaconPos.set(-30, 0, 30);
    } else {
      const firstWp = def.waypoints![0];
      this.activeMission = {
        def,
        waypointIdx: 0,
        timeLeft: def.timeLimit,
        rivalsTotal: 0,
        rivalsLeft: 0,
      };
      this.missionBeaconPos.set(firstWp[0], 0, firstWp[1]);
    }

    this.showBanner(`MISSION: ${def.title.toUpperCase()}`, `Reward Rs. ${def.reward.toLocaleString()}`, 'gold');
    this.emitHUD();
  }

  public spawnPersonalRide(kind: VehicleKind): void {
    if (this.phase !== 'PLAYING') return;
    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;
    const spawnX = Math.max(-135, Math.min(135, px + Math.sin(this.playerRotY) * 6 + 3));
    const spawnZ = Math.max(-135, Math.min(135, pz + Math.cos(this.playerRotY) * 6));
    const color = kind === 'jingle_truck' ? '#046a38' : kind === 'rickshaw' ? '#15803d' : '#059669';
    const veh = this.spawnVehicle(kind, color, spawnX, spawnZ, this.playerRotY, false, true);
    if (this.vehicles.length > 26) {
      const oldest = this.vehicles.find((v) => !v.occupiedByPlayer && !v.isPolice);
      if (oldest) {
        this.scene.remove(oldest.bundle.group);
        this.vehicles = this.vehicles.filter((v) => v !== oldest);
      }
    }
    this.showBanner('RIDE DELIVERED', `${VEHICLE_LABELS[veh.kind]} parked nearby`, 'emerald');
  }

  public syncRemotePlayers(players: RemotePlayer[]): void {
    const incomingIds = new Set<string>();
    for (const rp of players) {
      incomingIds.add(rp.id);
      let vis = this.remoteVisuals.get(rp.id);
      if (!vis) {
        const root = new THREE.Group();
        const charBundle = createCharacterMesh(rp.accentColor, this.textures, {
          isPlayer: true,
        });
        const nameSprite = createNameTagSprite(rp.callsign, rp.accentColor);
        root.add(charBundle.group);
        root.add(nameSprite);
        root.position.set(rp.x, rp.y, rp.z);
        this.scene.add(root);

        vis = {
          root,
          charBundle,
          vehicleBundle: null,
          vehicleKind: null,
          vehicleColor: rp.vehicleColor,
          nameSprite,
          callsign: rp.callsign,
          targetX: rp.x,
          targetY: rp.y,
          targetZ: rp.z,
          targetRotY: rp.rotY,
          mode: rp.mode,
        };
        this.remoteVisuals.set(rp.id, vis);
      }

      vis.targetX = rp.x;
      vis.targetY = rp.y;
      vis.targetZ = rp.z;
      vis.targetRotY = rp.rotY;
      vis.mode = rp.mode;

      if (vis.callsign !== rp.callsign) {
        vis.root.remove(vis.nameSprite);
        vis.nameSprite.material.map?.dispose();
        vis.nameSprite.material.dispose();
        vis.nameSprite = createNameTagSprite(rp.callsign, rp.accentColor);
        vis.root.add(vis.nameSprite);
        vis.callsign = rp.callsign;
      }

      if (rp.mode === 'vehicle' && rp.vehicleKind) {
        vis.charBundle.group.visible = false;
        vis.nameSprite.position.y = rp.vehicleKind === 'jingle_truck' ? 4.4 : 3.2;
        if (vis.vehicleKind !== rp.vehicleKind || !vis.vehicleBundle) {
          if (vis.vehicleBundle) {
            vis.root.remove(vis.vehicleBundle.group);
          }
          vis.vehicleBundle = createVehicleMesh(rp.vehicleKind, rp.vehicleColor, this.textures);
          vis.root.add(vis.vehicleBundle.group);
          vis.vehicleKind = rp.vehicleKind;
        }
      } else {
        vis.charBundle.group.visible = true;
        vis.nameSprite.position.y = 2.85;
        if (vis.vehicleBundle) {
          vis.root.remove(vis.vehicleBundle.group);
          vis.vehicleBundle = null;
          vis.vehicleKind = null;
        }
      }
    }

    for (const [id, vis] of this.remoteVisuals.entries()) {
      if (!incomingIds.has(id)) {
        this.scene.remove(vis.root);
        vis.nameSprite.material.map?.dispose();
        vis.nameSprite.material.dispose();
        this.remoteVisuals.delete(id);
      }
    }
  }

  public spawnRemoteShot(
    x: number,
    y: number,
    z: number,
    dx: number,
    dz: number,
    weapon: WeaponId,
  ): void {
    this.audio.playGunshot(weapon);
    this.addTracer(x, y, z, x + dx * 38, y, z + dz * 38, 0x38bdf8);
  }

  public applyRemoteDamage(attackerName: string, amount: number): void {
    if (this.phase !== 'PLAYING') return;
    this.damagePlayer(amount, `Hit by ${attackerName}`);
  }

  public playRemoteHorn(kind: VehicleKind | null): void {
    this.audio.playHorn(kind);
  }

  // ---- Time of Day Lighting ----

  private applyTimeOfDay(tod: TimeOfDay): void {
    if (tod === 'golden') {
      const sky = 0xd98a5f;
      this.scene.background = new THREE.Color(sky);
      this.scene.fog = new THREE.FogExp2(sky, 0.0042);
      this.sunLight.color.setHex(0xffd29d);
      this.sunLight.intensity = 2.3;
      this.sunLight.position.set(85, 62, 75);
      this.hemiLight.color.setHex(0xfde68a);
      this.hemiLight.groundColor.setHex(0x283347);
      this.hemiLight.intensity = 0.85;
      this.rimLight.color.setHex(0x60a5fa);
      this.rimLight.intensity = 0.55;
      this.renderer.toneMappingExposure = 1.08;
    } else if (tod === 'night') {
      const sky = 0x0b1224;
      this.scene.background = new THREE.Color(sky);
      this.scene.fog = new THREE.FogExp2(sky, 0.0056);
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.85;
      this.sunLight.position.set(-55, 80, -45);
      this.hemiLight.color.setHex(0x3b82f6);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.55;
      this.rimLight.color.setHex(0xf59e0b);
      this.rimLight.intensity = 0.6;
      this.renderer.toneMappingExposure = 1.15;
    } else {
      const sky = 0x7ec4e8;
      this.scene.background = new THREE.Color(sky);
      this.scene.fog = new THREE.FogExp2(sky, 0.0034);
      this.sunLight.color.setHex(0xfffbeb);
      this.sunLight.intensity = 2.45;
      this.sunLight.position.set(55, 115, 45);
      this.hemiLight.color.setHex(0xe0f2fe);
      this.hemiLight.groundColor.setHex(0x475569);
      this.hemiLight.intensity = 0.95;
      this.rimLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.02;
    }
  }

  // ---- Input & Lifecycle ----

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.chatFocused) return;
    const code = e.code;
    this.keys.add(code);

    if (this.phase !== 'PLAYING') return;

    if (code === 'KeyF' || code === 'KeyE') {
      this.toggleVehicleEntry();
    } else if (code === 'Digit1') {
      this.weapon = 'pistol';
    } else if (code === 'Digit2') {
      this.weapon = 'smg';
    } else if (code === 'Digit3') {
      this.weapon = 'shotgun';
    } else if (code === 'KeyC') {
      const order: CameraMode[] = ['chase', 'topdown', 'hood'];
      this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    } else if (code === 'KeyG' && this.playerVehicle) {
      this.audio.playHorn(this.playerVehicle.kind);
      this.callbacks.onMultiplayerHornEmit();
    } else if (code === 'KeyM') {
      if (!this.activeMission) this.startNextMission();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.button === 0 && this.phase === 'PLAYING' && !this.chatFocused) {
      this.audio.unlock();
      this.mouseShooting = true;
    }
  };

  private onPointerUp = () => {
    this.mouseShooting = false;
  };

  private onResize = () => {
    if (!this.container || this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  // ---- Core Loop (with Software WebGL afterDraw pacing) ----

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  private update(dt: number): void {
    // Gentle Arabian Sea shimmer
    this.city.oceanMesh.position.y = -0.42 + Math.sin(this.elapsed * 1.4) * 0.08;
    this.missionBeaconMesh.rotation.y += dt * 1.4;
    this.missionBeaconMesh.position.set(this.missionBeaconPos.x, 9, this.missionBeaconPos.z);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }
    if (this.workshopCooldown > 0) this.workshopCooldown -= dt;

    if (this.phase === 'TITLE') {
      // Sweeping aerial showcase camera over Karachi landmarks & Clifton Seaview
      const angle = this.elapsed * 0.14;
      this.camera.position.set(Math.cos(angle) * 68, 34, Math.sin(angle) * 68);
      this.camera.lookAt(0, 6, -8);
      this.updateTrafficAndPolice(dt);
      this.updatePeds(dt);
      this.updateRemoteVisuals(dt);
      return;
    }

    if (this.phase === 'PLAYING') {
      if (this.playerVehicle) {
        this.updatePlayerVehicle(dt);
      } else {
        this.updatePlayerOnFoot(dt);
      }
      this.updateShooting(dt);
      this.updateWantedSystem(dt);
      this.updateMission(dt);
      this.updatePickups(dt);
      this.updateWorkshopCheck();
    }

    this.updateTrafficAndPolice(dt);
    this.updatePeds(dt);
    this.updateEffects(dt);
    this.updateRemoteVisuals(dt);
    this.updateCamera(dt);

    // Follow directional shadow frustum around player
    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;
    this.sunLight.target.position.set(px, 0, pz);
    this.sunLight.position.set(px + 65, 85, pz + 55);

    // Continuous procedural audio (engine RPM + Sindh Police siren)
    const speedKmh = this.playerVehicle ? Math.abs(this.playerVehicle.speed) * 3.8 : 0;
    this.audio.updateContinuous(
      Boolean(this.playerVehicle) && this.phase === 'PLAYING',
      speedKmh,
      this.playerVehicle?.kind ?? null,
      this.wantedStars > 0 && this.phase === 'PLAYING',
      this.elapsed,
    );

    // Throttled HUD update (~12Hz)
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.085) {
      this.hudThrottle = 0;
      this.emitHUD();
    }

    // Throttled multiplayer state emit (20Hz)
    this.netThrottle += dt;
    if (this.netThrottle >= 0.05) {
      this.netThrottle = 0;
      const v = this.playerVehicle;
      const speed = v ? v.speed : 0;
      const rotY = v ? v.rotY : this.playerRotY;
      this.callbacks.onMultiplayerStateEmit({
        x: v ? v.x : this.playerX,
        y: v ? v.y : this.playerY,
        z: v ? v.z : this.playerZ,
        rotY,
        vx: Math.sin(rotY) * speed,
        vz: Math.cos(rotY) * speed,
        mode: v ? 'vehicle' : 'foot',
        vehicleKind: v ? v.kind : null,
        vehicleColor: v ? v.color : this.playerColor,
        wantedStars: this.wantedStars,
        health: Math.round(this.health),
        cash: Math.round(this.cash),
        weapon: this.weapon,
      });
    }

    // Debounced Firestore cloud save trigger (every ~4s if stats changed)
    if (this.statsDirty) {
      this.statsTimer += dt;
      if (this.statsTimer >= 4.0) {
        this.statsDirty = false;
        this.statsTimer = 0;
        this.callbacks.onStatsCommit({
          cash: Math.round(this.cash),
          missionsCompleted: this.missionsCompleted,
          takedowns: this.takedowns,
          highestWanted: this.highestWanted,
        });
      }
    }
  }

  private updatePlayerOnFoot(dt: number): void {
    const forward = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const turn = (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);

    if (this.cameraMode === 'topdown') {
      // Top-down world-space directional movement
      const mx = -turn;
      const mz = -forward;
      const mag = Math.hypot(mx, mz);
      if (mag > 0.01) {
        const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 12.2 : 7.8;
        this.playerRotY = Math.atan2(mx, mz);
        const nx = this.playerX + (mx / mag) * sprint * dt;
        const nz = this.playerZ + (mz / mag) * sprint * dt;
        this.moveFootWithCollision(nx, nz);
        this.playerWalkPhase += dt * (sprint > 10 ? 14 : 9.5);
      } else {
        this.playerWalkPhase = 0;
      }
    } else {
      // Third-person tank/chase responsive controls
      this.playerRotY += turn * 3.1 * dt;
      if (forward !== 0) {
        const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 12.2 : 7.8;
        const speed = forward > 0 ? sprint : -4.8;
        const nx = this.playerX + Math.sin(this.playerRotY) * speed * dt;
        const nz = this.playerZ + Math.cos(this.playerRotY) * speed * dt;
        this.moveFootWithCollision(nx, nz);
        this.playerWalkPhase += dt * (Math.abs(speed) > 10 ? 14 : 9.5);
      } else {
        this.playerWalkPhase = 0;
      }
    }

    // Jump physics
    if (this.keys.has('Space') && this.playerY <= 0.02) {
      this.playerVy = 7.4;
    }
    this.playerVy -= 20 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY < 0) {
      this.playerY = 0;
      this.playerVy = 0;
    }

    // Animate character limbs
    const swing = Math.sin(this.playerWalkPhase) * 0.65;
    this.playerBundle.leftLeg.rotation.x = swing;
    this.playerBundle.rightLeg.rotation.x = -swing;
    this.playerBundle.leftArm.rotation.x = -swing * 0.7;
    this.playerBundle.rightArm.rotation.x = this.mouseShooting || this.keys.has('KeyJ') ? -1.35 : swing * 0.5;

    this.playerBundle.group.position.set(this.playerX, this.playerY + 0.04, this.playerZ);
    this.playerBundle.group.rotation.y = this.playerRotY;
  }

  private moveFootWithCollision(nx: number, nz: number): void {
    const cx = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nx));
    const cz = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nz));
    if (!this.hitsBuilding(cx, this.playerZ, 0.55)) {
      this.playerX = cx;
    }
    if (!this.hitsBuilding(this.playerX, cz, 0.55)) {
      this.playerZ = cz;
    }
  }

  private updatePlayerVehicle(dt: number): void {
    const v = this.playerVehicle!;
    const spec = VEHICLE_SPECS[v.kind];

    const accelInput =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const steerInput =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const handbrake = this.keys.has('Space');
    const nitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const maxSpd = nitro ? spec.maxSpeed * 1.25 : spec.maxSpeed;
    if (accelInput > 0) {
      v.speed += spec.accel * (nitro ? 1.35 : 1) * dt;
    } else if (accelInput < 0) {
      v.speed -= (v.speed > 0 ? spec.accel * 1.9 : spec.accel * 0.75) * dt;
    } else {
      v.speed *= Math.exp(-2.4 * dt);
    }

    if (handbrake) {
      v.speed *= Math.exp(-3.6 * dt);
    }
    v.speed = Math.max(-spec.maxSpeed * 0.42, Math.min(maxSpd, v.speed));

    const speedFactor = Math.min(1, Math.abs(v.speed) / 7);
    const dirSign = v.speed >= 0 ? 1 : -1;
    const turnRate = spec.turn * (handbrake ? 1.48 : 1.0) * speedFactor;
    v.rotY += steerInput * turnRate * dirSign * dt;

    // Tire smoke particles on handbrake drift or nitro launch
    if ((handbrake && Math.abs(v.speed) > 9) || (nitro && Math.abs(v.speed) > 22)) {
      if (Math.random() < 0.45) {
        this.spawnParticle(
          v.x - Math.sin(v.rotY) * 1.6,
          0.35,
          v.z - Math.cos(v.rotY) * 1.6,
          0xd1d5db,
          0.55,
        );
      }
    }

    const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
    const nz = v.z + Math.cos(v.rotY) * v.speed * dt;

    // World coastline boundary & building collisions
    const clampedX = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nx));
    const clampedZ = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nz));

    if (this.hitsBuilding(clampedX, clampedZ, Math.max(v.bundle.halfWidth, 1.25))) {
      if (Math.abs(v.speed) > 8) {
        this.audio.playCrash(Math.abs(v.speed) / 35);
        v.health -= Math.abs(v.speed) * 0.45;
        this.spawnBurst(v.x, 0.9, v.z, 0xfbbf24, 6);
      }
      v.speed = -v.speed * 0.35;
    } else {
      v.x = clampedX;
      v.z = clampedZ;
    }

    // Clifton Seaview Stunt Jump Ramp launch physics!
    const ramp = this.city.stuntRamp;
    let groundY = 0.03;
    if (
      Math.abs(v.x - ramp.x) < ramp.width * 0.55 &&
      Math.abs(v.z - ramp.z) < ramp.length * 0.55
    ) {
      const progress = (v.z - (ramp.z - ramp.length / 2)) / ramp.length;
      groundY = Math.max(0.03, progress * ramp.maxHeight);
      if (progress > 0.78 && v.speed > 18 && v.vy < 4) {
        v.vy = 9.5 + (v.speed - 18) * 0.28;
        this.cash += 500;
        this.statsDirty = true;
        this.audio.playPickup();
        this.showBanner('SEAVIEW STUNT BONUS!', '+Rs. 500 Big Air at Clifton Beach', 'gold');
      }
    }

    v.vy -= 22 * dt;
    v.y += v.vy * dt;
    if (v.y <= groundY) {
      v.y = groundY;
      v.vy = 0;
    }

    // Vehicle-to-vehicle collisions
    for (const other of this.vehicles) {
      if (other === v) continue;
      const dx = v.x - other.x;
      const dz = v.z - other.z;
      const minDist = v.bundle.halfWidth + other.bundle.halfWidth + 0.9;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist && dist > 0.01) {
        const push = (minDist - dist) * 0.5;
        const ux = dx / dist;
        const uz = dz / dist;
        v.x += ux * push;
        v.z += uz * push;
        other.x -= ux * push;
        other.z -= uz * push;
        if (Math.abs(v.speed) > 9) {
          this.audio.playCrash(Math.abs(v.speed) / 30);
          v.health -= 4;
          other.health -= 12;
          v.speed *= 0.65;
          if (other.isPolice) this.addWantedStars(1);
        }
      }
    }

    // Vehicle hitting pedestrians
    for (const ped of this.peds) {
      if (!ped.alive) continue;
      if (Math.hypot(v.x - ped.x, v.z - ped.z) < v.bundle.halfWidth + 0.75 && Math.abs(v.speed) > 7) {
        this.eliminatePed(ped, true);
      }
    }

    // Sync player coordinates with vehicle
    this.playerX = v.x;
    this.playerY = v.y;
    this.playerZ = v.z;
    this.playerRotY = v.rotY;

    // Visual wheel spin + subtle body roll/pitch
    for (const w of v.bundle.wheels) {
      w.rotation.x += v.speed * dt * 1.4;
    }
    v.bundle.group.position.set(v.x, v.y, v.z);
    v.bundle.group.rotation.y = v.rotY;
    v.bundle.group.rotation.z = THREE.MathUtils.damp(
      v.bundle.group.rotation.z,
      steerInput * speedFactor * 0.08,
      8,
      dt,
    );
    v.bundle.group.rotation.x = THREE.MathUtils.damp(
      v.bundle.group.rotation.x,
      v.y > 0.25 ? -0.14 : -accelInput * 0.035,
      7,
      dt,
    );

    // Smoke if heavily damaged, explode at 0 HP
    if (v.health < v.maxHealth * 0.35) {
      v.smokeTimer += dt;
      if (v.smokeTimer > 0.14) {
        v.smokeTimer = 0;
        this.spawnParticle(v.x, v.y + 1.4, v.z, 0x334155, 0.8);
      }
    }
    if (v.health <= 0) {
      this.explodeVehicle(v);
    }
  }

  private toggleVehicleEntry(): void {
    if (this.playerVehicle) {
      const v = this.playerVehicle;
      v.occupiedByPlayer = false;
      this.playerVehicle = null;
      this.playerX = v.x + Math.cos(v.rotY) * (v.bundle.halfWidth + 1.2);
      this.playerZ = v.z - Math.sin(v.rotY) * (v.bundle.halfWidth + 1.2);
      this.playerY = 0;
      this.playerBundle.group.visible = true;
      this.playerBundle.group.position.set(this.playerX, 0.04, this.playerZ);
      return;
    }

    let best: VehicleEntity | null = null;
    let bestDist = 5.4;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }

    if (best) {
      this.playerVehicle = best;
      best.occupiedByPlayer = true;
      this.playerBundle.group.visible = false;
      this.audio.playHorn(best.kind);
      if (best.isPolice) {
        this.addWantedStars(2);
      } else if (Math.random() < 0.32) {
        this.addWantedStars(1);
      }
      this.showBanner(VEHICLE_LABELS[best.kind].toUpperCase(), 'Press G for Desi Horn · Space to Drift', 'emerald');
    }
  }

  private updateShooting(dt: number): void {
    if (this.shootCooldown > 0) this.shootCooldown -= dt;
    const firing = this.mouseShooting || this.keys.has('KeyJ');
    if (!firing || this.shootCooldown > 0 || this.playerVehicle) return;

    if (this.ammo[this.weapon] <= 0) {
      this.weapon = 'pistol';
    }

    const rate = this.weapon === 'smg' ? 0.11 : this.weapon === 'shotgun' ? 0.62 : 0.28;
    const dmg = this.weapon === 'shotgun' ? 42 : this.weapon === 'smg' ? 18 : 26;
    this.shootCooldown = rate;
    if (this.weapon !== 'pistol') {
      this.ammo[this.weapon] = Math.max(0, this.ammo[this.weapon] - 1);
    }

    const sx = this.playerX;
    const sy = this.playerY + 1.35;
    const sz = this.playerZ;
    const dx = Math.sin(this.playerRotY);
    const dz = Math.cos(this.playerRotY);

    this.audio.playGunshot(this.weapon);
    this.callbacks.onMultiplayerShotEmit(sx, sy, sz, dx, dz, this.weapon);

    const pellets = this.weapon === 'shotgun' ? 4 : 1;
    for (let p = 0; p < pellets; p++) {
      const spread = pellets > 1 ? (p - 1.5) * 0.08 : (Math.random() - 0.5) * 0.03;
      const rdx = Math.sin(this.playerRotY + spread);
      const rdz = Math.cos(this.playerRotY + spread);
      let hitDist = 42;

      // Check peds hit
      for (const ped of this.peds) {
        if (!ped.alive) continue;
        const rx = ped.x - sx;
        const rz = ped.z - sz;
        const proj = rx * rdx + rz * rdz;
        if (proj < 0.5 || proj > hitDist) continue;
        const perp = Math.abs(rx * -rdz + rz * rdx);
        if (perp < 1.15) {
          hitDist = proj;
          ped.health -= dmg;
          this.spawnBurst(ped.x, 1.2, ped.z, 0xef4444, 4);
          if (ped.health <= 0) {
            this.eliminatePed(ped, false);
          }
          break;
        }
      }

      // Check vehicle hit
      for (const v of this.vehicles) {
        const rx = v.x - sx;
        const rz = v.z - sz;
        const proj = rx * rdx + rz * rdz;
        if (proj < 1.0 || proj > hitDist) continue;
        const perp = Math.abs(rx * -rdz + rz * rdx);
        if (perp < v.bundle.halfWidth + 0.5) {
          hitDist = proj;
          v.health -= dmg * 0.8;
          this.spawnBurst(sx + rdx * proj, 1.0, sz + rdz * proj, 0xfbbf24, 4);
          if (v.isPolice) this.addWantedStars(1);
          if (v.health <= 0) this.explodeVehicle(v);
          break;
        }
      }

      this.addTracer(sx, sy, sz, sx + rdx * hitDist, sy, sz + rdz * hitDist, 0xfef08a);
    }

    // Panic nearby pedestrians
    for (const ped of this.peds) {
      if (ped.alive && !ped.isRival && Math.hypot(ped.x - sx, ped.z - sz) < 28) {
        ped.fleeTimer = 6.5;
      }
    }
  }

  private eliminatePed(ped: PedEntity, roadkill: boolean): void {
    if (!ped.alive) return;
    ped.alive = false;
    this.scene.remove(ped.bundle.group);
    this.takedowns++;
    const reward = ped.isRival ? 3500 : 800;
    this.cash += reward;
    this.statsDirty = true;
    this.audio.playPickup();
    this.spawnBurst(ped.x, 0.8, ped.z, 0x10b981, 7);

    if (ped.isRival && this.activeMission && this.activeMission.def.kind === 'takedown') {
      this.activeMission.rivalsLeft = Math.max(0, this.activeMission.rivalsLeft - 1);
      if (this.activeMission.rivalsLeft === 0) {
        this.completeMission();
      }
    } else if (roadkill || !ped.isRival) {
      this.addWantedStars(1);
    }

    // Respawn civilian ped elsewhere
    if (!ped.isRival) {
      window.setTimeout(() => {
        if (this.disposed) return;
        const road = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
        this.spawnPed(road + 9.2, (Math.random() - 0.5) * 200, '#0284c7', false);
      }, 4500);
    }
  }

  private explodeVehicle(v: VehicleEntity): void {
    this.audio.playExplosion();
    this.spawnBurst(v.x, 1.4, v.z, 0xf97316, 18);
    this.spawnBurst(v.x, 1.8, v.z, 0xfef08a, 10);

    if (v === this.playerVehicle) {
      v.occupiedByPlayer = false;
      this.playerVehicle = null;
      this.playerBundle.group.visible = true;
      this.damagePlayer(65, 'Vehicle Destroyed');
    }

    this.addWantedStars(1);
    // Reset & reposition destroyed vehicle cleanly
    v.health = v.maxHealth;
    v.speed = 0;
    const road = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
    v.x = road + 3.4;
    v.z = -115;
    v.y = 0.03;
    v.bundle.group.position.set(v.x, v.y, v.z);
  }

  private addWantedStars(delta: number): void {
    this.wantedStars = Math.min(5, this.wantedStars + delta);
    this.wantedCooldown = 24;
    if (this.wantedStars > this.highestWanted) {
      this.highestWanted = this.wantedStars;
      this.statsDirty = true;
    }

    // Ensure enough Sindh Police Mobiles are active
    const desiredPolice = Math.min(5, Math.max(2, this.wantedStars + 1));
    const currentPolice = this.vehicles.filter((v) => v.isPolice).length;
    if (currentPolice < desiredPolice) {
      const angle = Math.random() * Math.PI * 2;
      const sx = Math.max(-130, Math.min(130, this.playerX + Math.cos(angle) * 58));
      const sz = Math.max(-130, Math.min(130, this.playerZ + Math.sin(angle) * 58));
      this.spawnVehicle('sindh_police', '#0f1f3d', sx, sz, angle, true, false);
    }
  }

  private updateWantedSystem(dt: number): void {
    if (this.wantedStars <= 0) {
      this.bustTimer = 0;
      return;
    }

    let policeNear = false;
    let policeClose = false;
    for (const v of this.vehicles) {
      if (!v.isPolice || v.occupiedByPlayer) continue;
      const dist = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (dist < 42) policeNear = true;
      if (dist < 6.8) policeClose = true;
    }

    if (!policeNear) {
      this.wantedCooldown -= dt;
      if (this.wantedCooldown <= 0) {
        this.wantedStars = Math.max(0, this.wantedStars - 1);
        this.wantedCooldown = 16;
        if (this.wantedStars === 0) {
          this.showBanner('HEAT CLEARED', 'You lost the Sindh Police patrol', 'emerald');
        }
      }
    } else {
      this.wantedCooldown = Math.min(26, this.wantedCooldown + dt * 0.5);
    }

    const playerSpeed = this.playerVehicle ? Math.abs(this.playerVehicle.speed) : 0;
    if (policeClose && playerSpeed < 4.5) {
      this.bustTimer += dt;
      this.damagePlayer(6 * dt, 'Sindh Police');
      if (this.bustTimer > 4.2 && this.phase === 'PLAYING') {
        this.phase = 'BUSTED';
        this.showBanner('BUSTED', 'Apprehended by Sindh Police Mobile', 'crimson');
        this.emitHUD();
      }
    } else {
      this.bustTimer = Math.max(0, this.bustTimer - dt);
    }
  }

  private updateWorkshopCheck(): void {
    if (this.workshopCooldown > 0) return;
    const wp = this.city.workshopPos;
    const dist = Math.hypot(this.playerX - wp.x, this.playerZ - wp.z);
    if (dist < 6.5) {
      this.workshopCooldown = 5.5;
      if (this.playerVehicle) {
        this.playerVehicle.health = this.playerVehicle.maxHealth;
        const nextPaint = PAINT_PALETTE[Math.floor(Math.random() * PAINT_PALETTE.length)];
        this.playerVehicle.color = nextPaint;
        this.playerVehicle.bundle.paintMaterial.color.set(nextPaint);
      }
      this.health = 100;
      this.armor = 100;
      const hadStars = this.wantedStars > 0;
      if (hadStars && this.cash >= 5000) {
        this.cash -= 5000;
        this.wantedStars = 0;
        this.statsDirty = true;
        this.audio.playMissionPassed();
        this.showBanner('USTAD AUTO WORKSHOP', 'Repaired, resprayed & stars cleared (-Rs. 5,000)', 'emerald');
      } else {
        this.wantedStars = 0;
        this.audio.playPickup();
        this.showBanner('USTAD AUTO WORKSHOP', 'Vehicle repaired & full armor restored', 'emerald');
      }
    }
  }

  private updateMission(dt: number): void {
    // Check if player walked/drove into idle mission beacon
    if (!this.activeMission) {
      const dist = Math.hypot(
        this.playerX - this.missionBeaconPos.x,
        this.playerZ - this.missionBeaconPos.z,
      );
      if (dist < 4.2) {
        this.startNextMission();
      }
      return;
    }

    this.activeMission.timeLeft -= dt;

    if (this.activeMission.def.kind === 'escape') {
      if (this.activeMission.timeLeft <= 0) {
        this.wantedStars = 0;
        this.completeMission();
      }
      return;
    }

    if (this.activeMission.timeLeft <= 0) {
      this.activeMission = null;
      this.missionBeaconPos.set(14, 0, -14);
      this.showBanner('MISSION FAILED', 'Time ran out — press M to retry', 'crimson');
      return;
    }

    if (this.activeMission.def.kind === 'checkpoint' && this.activeMission.def.waypoints) {
      const wp = this.activeMission.def.waypoints[this.activeMission.waypointIdx];
      if (Math.hypot(this.playerX - wp[0], this.playerZ - wp[1]) < 6.5) {
        this.audio.playPickup();
        this.activeMission.waypointIdx++;
        if (this.activeMission.waypointIdx >= this.activeMission.def.waypoints.length) {
          this.completeMission();
        } else {
          const nextWp = this.activeMission.def.waypoints[this.activeMission.waypointIdx];
          this.missionBeaconPos.set(nextWp[0], 0, nextWp[1]);
        }
      }
    }
  }

  private completeMission(): void {
    if (!this.activeMission) return;
    const reward = this.activeMission.def.reward;
    const title = this.activeMission.def.title;
    this.cash += reward;
    this.missionsCompleted++;
    this.statsDirty = true;
    this.activeMission = null;
    this.missionBeaconPos.set(14, 0, -14);
    this.audio.playMissionPassed();
    this.showBanner('MISSION PASSED!', `${title} · +Rs. ${reward.toLocaleString()}`, 'gold');
    this.emitHUD();
  }

  private updatePickups(dt: number): void {
    for (const pk of this.pickups) {
      if (!pk.active) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.active = true;
          pk.mesh.visible = true;
        }
        continue;
      }
      pk.mesh.rotation.y += dt * 2.4;
      pk.mesh.position.y = 1.15 + Math.sin(this.elapsed * 3 + pk.x) * 0.22;

      if (Math.hypot(this.playerX - pk.x, this.playerZ - pk.z) < 2.8) {
        pk.active = false;
        pk.mesh.visible = false;
        pk.respawnTimer = 25;
        this.audio.playPickup();
        if (pk.kind === 'cash') {
          this.cash += 2500;
          this.statsDirty = true;
          this.showBanner('PKR CASH STASH', '+Rs. 2,500 collected', 'emerald');
        } else if (pk.kind === 'medkit') {
          this.health = 100;
          this.showBanner('HEALTH RESTORED', 'HP 100/100', 'emerald');
        } else {
          this.armor = 100;
          this.ammo.smg = Math.min(300, this.ammo.smg + 90);
          this.ammo.shotgun = Math.min(80, this.ammo.shotgun + 18);
          this.showBanner('ARMOR & AMMO PACK', 'Full Vest + SMG & Shotgun Shells', 'gold');
        }
      }
    }
  }

  private updateTrafficAndPolice(dt: number): void {
    this.sirenFlashTimer += dt;
    const flashState = Math.floor(this.sirenFlashTimer * 7) % 2 === 0;

    for (const v of this.vehicles) {
      if (v.occupiedByPlayer) continue;

      // Animate Sindh Police flashing red/blue lightbars
      if (v.isPolice && v.bundle.sirenRed && v.bundle.sirenBlue) {
        const active = this.wantedStars > 0;
        (v.bundle.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity =
          active && flashState ? 3.2 : 0.25;
        (v.bundle.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity =
          active && !flashState ? 3.2 : 0.25;
      }

      if (v.aiPauseTimer > 100) continue; // Parked starter cars stay put

      if (v.isPolice && this.wantedStars > 0 && this.phase === 'PLAYING') {
        // Active Sindh Police Pursuit steering toward player
        const dx = this.playerX - v.x;
        const dz = this.playerZ - v.z;
        const desiredAngle = Math.atan2(dx, dz);
        let diff = desiredAngle - v.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.rotY += Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));

        const targetSpeed = 19 + this.wantedStars * 2.8;
        v.speed = THREE.MathUtils.damp(v.speed, targetSpeed, 2.5, dt);

        const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
        const nz = v.z + Math.cos(v.rotY) * v.speed * dt;
        if (!this.hitsBuilding(nx, nz, 1.5)) {
          v.x = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nx));
          v.z = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nz));
        } else {
          v.rotY += 1.2 * dt;
          v.speed *= 0.5;
        }
      } else {
        // Civilian traffic lane cruising
        const cruiseSpeed = v.kind === 'jingle_truck' ? 9.5 : v.kind === 'rickshaw' ? 11.5 : 13.5;
        v.speed = THREE.MathUtils.damp(v.speed, cruiseSpeed, 3, dt);
        const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
        const nz = v.z + Math.cos(v.rotY) * v.speed * dt;

        if (Math.abs(nx) > 132 || Math.abs(nz) > 132) {
          v.rotY += Math.PI;
        } else if (!this.hitsBuilding(nx, nz, 1.4)) {
          v.x = nx;
          v.z = nz;
        } else {
          v.rotY += Math.PI / 2;
        }
      }

      for (const w of v.bundle.wheels) {
        w.rotation.x += v.speed * dt * 1.2;
      }
      v.bundle.group.position.set(v.x, v.y, v.z);
      v.bundle.group.rotation.y = v.rotY;
    }
  }

  private updatePeds(dt: number): void {
    for (const ped of this.peds) {
      if (!ped.alive) continue;

      if (ped.isRival && this.phase === 'PLAYING') {
        const dx = this.playerX - ped.x;
        const dz = this.playerZ - ped.z;
        const dist = Math.hypot(dx, dz);
        ped.rotY = Math.atan2(dx, dz);
        if (dist > 14 && dist < 55) {
          const nx = ped.x + Math.sin(ped.rotY) * ped.speed * dt;
          const nz = ped.z + Math.cos(ped.rotY) * ped.speed * dt;
          if (!this.hitsBuilding(nx, nz, 0.6)) {
            ped.x = nx;
            ped.z = nz;
          }
          ped.walkPhase += dt * 9;
        }
        ped.shootCooldown -= dt;
        if (dist < 28 && ped.shootCooldown <= 0) {
          ped.shootCooldown = 1.45;
          this.audio.playGunshot('pistol');
          this.addTracer(ped.x, 1.35, ped.z, this.playerX, 1.2, this.playerZ, 0xf87171);
          if (Math.random() < 0.55) {
            this.damagePlayer(8, 'Saddar Syndicate');
          }
        }
      } else {
        let spd = ped.speed;
        if (ped.fleeTimer > 0) {
          ped.fleeTimer -= dt;
          ped.rotY = Math.atan2(ped.x - this.playerX, ped.z - this.playerZ);
          spd = 6.2;
        }
        const nx = ped.x + Math.sin(ped.rotY) * spd * dt;
        const nz = ped.z + Math.cos(ped.rotY) * spd * dt;
        if (Math.abs(nx) > 130 || Math.abs(nz) > 130 || this.hitsBuilding(nx, nz, 0.6)) {
          ped.rotY += Math.PI * 0.75;
        } else {
          ped.x = nx;
          ped.z = nz;
        }
        ped.walkPhase += dt * spd * 2.4;
      }

      const swing = Math.sin(ped.walkPhase) * 0.55;
      ped.bundle.leftLeg.rotation.x = swing;
      ped.bundle.rightLeg.rotation.x = -swing;
      ped.bundle.leftArm.rotation.x = -swing * 0.6;
      ped.bundle.rightArm.rotation.x = ped.isRival ? -1.25 : swing * 0.6;
      ped.bundle.group.position.set(ped.x, 0.04, ped.z);
      ped.bundle.group.rotation.y = ped.rotY;
    }
  }

  private updateRemoteVisuals(dt: number): void {
    for (const vis of this.remoteVisuals.values()) {
      vis.root.position.x = THREE.MathUtils.damp(vis.root.position.x, vis.targetX, 12, dt);
      vis.root.position.y = THREE.MathUtils.damp(vis.root.position.y, vis.targetY, 12, dt);
      vis.root.position.z = THREE.MathUtils.damp(vis.root.position.z, vis.targetZ, 12, dt);

      let diff = vis.targetRotY - vis.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      vis.root.rotation.y += diff * Math.min(1, dt * 12);
    }
  }

  private updateCamera(dt: number): void {
    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const py = this.playerVehicle ? this.playerVehicle.y : this.playerY;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;
    const rotY = this.playerVehicle ? this.playerVehicle.rotY : this.playerRotY;
    const speed = this.playerVehicle ? Math.abs(this.playerVehicle.speed) : 0;

    if (this.cameraMode === 'topdown') {
      const alt = this.playerVehicle ? 34 + speed * 0.35 : 26;
      _camDesired.set(px, alt, pz + 10);
      _lookDesired.set(px, 0, pz);
    } else if (this.cameraMode === 'hood') {
      const h = this.playerVehicle ? 1.95 : 1.78;
      _camDesired.set(px + Math.sin(rotY) * 0.8, py + h, pz + Math.cos(rotY) * 0.8);
      _lookDesired.set(px + Math.sin(rotY) * 26, py + 1.4, pz + Math.cos(rotY) * 26);
    } else {
      const dist = this.playerVehicle ? (this.playerVehicle.kind === 'jingle_truck' ? 12.5 : 9.6) : 6.8;
      const height = this.playerVehicle ? (this.playerVehicle.kind === 'jingle_truck' ? 5.6 : 4.2) : 3.5;
      _camDesired.set(px - Math.sin(rotY) * dist, py + height, pz - Math.cos(rotY) * dist);
      _lookDesired.set(px + Math.sin(rotY) * 5, py + 1.6, pz + Math.cos(rotY) * 5);
    }

    const damping = this.cameraMode === 'hood' ? 18 : 7.5;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, damping, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, damping, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, damping, dt);

    _lookCurrent.x = THREE.MathUtils.damp(_lookCurrent.x, _lookDesired.x, 12, dt);
    _lookCurrent.y = THREE.MathUtils.damp(_lookCurrent.y, _lookDesired.y, 12, dt);
    _lookCurrent.z = THREE.MathUtils.damp(_lookCurrent.z, _lookDesired.z, 12, dt);
    this.camera.lookAt(_lookCurrent);

    // Subtle speed FOV widening
    const targetFov = 60 + Math.min(14, speed * 0.36);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private damagePlayer(amount: number, source: string): void {
    if (this.phase !== 'PLAYING') return;
    let remaining = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, remaining * 0.65);
      this.armor -= absorbed;
      remaining -= absorbed;
    }
    this.health -= remaining;
    if (this.health <= 0) {
      this.health = 0;
      this.phase = 'WASTED';
      this.showBanner('WASTED', `Taken out by ${source}`, 'crimson');
      this.emitHUD();
    }
  }

  private hitsBuilding(x: number, z: number, radius: number): boolean {
    const colliders: BoxCollider[] = this.city.colliders;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  private addTracer(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    colorHex: number,
  ): void {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x1, y1, z1),
      new THREE.Vector3(x2, y2, z2),
    ]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.09 });
  }

  private spawnParticle(x: number, y: number, z: number, colorHex: number, maxLife: number): void {
    if (this.particles.length > 70) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 4,
      vy: 1.8 + Math.random() * 4,
      vz: (Math.random() - 0.5) * 4,
      life: maxLife,
      maxLife,
    });
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnParticle(x, y, z, colorHex, 0.45 + Math.random() * 0.3);
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 9.8 * dt;
      const ratio = Math.max(0, p.life / p.maxLife);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
      p.mesh.scale.setScalar(0.5 + (1 - ratio) * 1.1);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  private showBanner(text: string, subtext: string, tone: 'gold' | 'emerald' | 'crimson'): void {
    this.bannerText = text;
    this.bannerSubtext = subtext;
    this.bannerTone = tone;
    this.bannerTimer = 4.2;
  }

  private emitHUD(): void {
    let nearVehiclePrompt: string | null = null;
    if (!this.playerVehicle && this.phase === 'PLAYING') {
      for (const v of this.vehicles) {
        if (Math.hypot(v.x - this.playerX, v.z - this.playerZ) < 5.2) {
          nearVehiclePrompt = `Press F to drive ${VEHICLE_LABELS[v.kind]}`;
          break;
        }
      }
    }

    const blips: MinimapBlip[] = [
      { x: this.city.workshopPos.x, z: this.city.workshopPos.z, kind: 'workshop' },
      { x: this.missionBeaconPos.x, z: this.missionBeaconPos.z, kind: 'mission' },
    ];

    for (const v of this.vehicles) {
      if (v.isPolice && !v.occupiedByPlayer) {
        blips.push({ x: v.x, z: v.z, kind: 'police' });
      }
    }
    for (const ped of this.peds) {
      if (ped.alive && ped.isRival) {
        blips.push({ x: ped.x, z: ped.z, kind: 'target' });
      }
    }
    for (const vis of this.remoteVisuals.values()) {
      blips.push({ x: vis.root.position.x, z: vis.root.position.z, kind: 'remote', color: '#38bdf8' });
    }

    let missionHud: ActiveMissionHUD | null = null;
    if (this.activeMission) {
      const def = this.activeMission.def;
      let objective = '';
      let progressText = '';
      if (def.kind === 'checkpoint' && def.waypoints) {
        objective = 'Race through the golden beacon checkpoints';
        progressText = `${this.activeMission.waypointIdx}/${def.waypoints.length} Checkpoints`;
      } else if (def.kind === 'takedown') {
        objective = 'Eliminate Saddar Syndicate targets (red radar blips)';
        progressText = `${this.activeMission.rivalsTotal - this.activeMission.rivalsLeft}/${this.activeMission.rivalsTotal} Cleared`;
      } else {
        objective = 'Survive the 3-Star Sindh Police pursuit until timer ends';
        progressText = `Survive ${Math.ceil(this.activeMission.timeLeft)}s`;
      }
      missionHud = {
        id: def.id,
        title: def.title,
        objective,
        reward: def.reward,
        timeLeft: Math.max(0, Math.ceil(this.activeMission.timeLeft)),
        progressText,
      };
    }

    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;
    const rotY = this.playerVehicle ? this.playerVehicle.rotY : this.playerRotY;

    this.callbacks.onHUDUpdate({
      phase: this.phase,
      cash: Math.round(this.cash),
      health: Math.round(this.health),
      armor: Math.round(this.armor),
      wantedStars: this.wantedStars,
      weapon: this.weapon,
      ammo: this.ammo[this.weapon],
      inVehicle: Boolean(this.playerVehicle),
      vehicleName: this.playerVehicle ? VEHICLE_LABELS[this.playerVehicle.kind] : 'On Foot',
      vehicleHealth: this.playerVehicle
        ? Math.round((this.playerVehicle.health / this.playerVehicle.maxHealth) * 100)
        : 100,
      speedKmh: this.playerVehicle ? Math.round(Math.abs(this.playerVehicle.speed) * 3.8) : 0,
      district: getDistrictName(px, pz),
      nearVehiclePrompt,
      activeMission: missionHud,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      bannerTone: this.bannerTone,
      missionsCompleted: this.missionsCompleted,
      takedowns: this.takedowns,
      highestWanted: this.highestWanted,
      playerX: px,
      playerZ: pz,
      playerRotY: rotY,
      blips,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.audio.dispose();
    this.city.dispose();
    this.textures.dispose();
    this.particleGeo.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
