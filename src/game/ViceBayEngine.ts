import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  ActiveMissionHUD,
  CameraMode,
  GameHUDSnapshot,
  GamePhase,
  KarachiZoneId,
  MinimapBlip,
  RadioStation,
  RemotePlayer,
  TimeOfDay,
  TrafficSignalHUD,
  VehicleKind,
  WeaponId,
} from '../types/game';
import { KARACHI_ZONES, VEHICLE_LABELS } from '../types/game';
import { SindhAudioEngine } from './audio';
import { PED_URDU_LINES, type VoiceGender } from './urduVoicePrompts';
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
  createSpeechBubbleSprite,
  createVehicleMesh,
  setCharacterWeapon,
  type CharacterMeshBundle,
  type VehicleMeshBundle,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  evaluateIntersectionSignal,
  findUpcomingSignal,
  getSynchronizedWorldTimeSec,
  KARACHI_SIGNAL_INTERSECTIONS,
  type IntersectionLightState,
} from './trafficSignals';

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
  isSnatcher: boolean;
  snatchCooldown: number;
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
  gender: VoiceGender;
  fleeTimer: number;
  walkPhase: number;
  shootCooldown: number;
  alive: boolean;
  walkAxis: 'x' | 'z';
  walkDir: 1 | -1;
  roadCoord: number;
  sideSign: 1 | -1;
  state: 'stroll' | 'pause' | 'startled' | 'flee';
  stateTimer: number;
  cornerCooldown: number;
  voiceCooldown: number;
  voicePitch: number;
  fleeFromX: number;
  fleeFromZ: number;
  speechSprite: THREE.Sprite | null;
  speechTimer: number;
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
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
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
  kind: 'checkpoint' | 'snatcher_chase' | 'bus_route' | 'escape';
  reward: number;
  timeLimit: number;
  objectiveHint: string;
  waypoints?: Array<{ x: number; z: number; label: string }>;
}

const MISSIONS: MissionDef[] = [
  {
    id: 'burns-road-biryani',
    title: 'Burns Road Biryani Express',
    kind: 'checkpoint',
    reward: 18000,
    timeLimit: 78,
    objectiveHint: 'Deliver hot Karachi Biryani before it cools down',
    waypoints: [
      { x: 30, z: -12, label: 'Burns Road Pickup' },
      { x: 0, z: 32, label: 'Shahrah-e-Faisal' },
      { x: 0, z: 72, label: 'Teen Talwar Clifton' },
      { x: 60, z: 120, label: 'Clifton Seaview Drop' },
    ],
  },
  {
    id: 'cd70-snatcher-hunt',
    title: 'CD-70 Mobile Snatcher Pursuit',
    kind: 'snatcher_chase',
    reward: 25000,
    timeLimit: 95,
    objectiveHint: 'Ram or stop fleeing CD-70 snatchers (orange diamond blips)',
  },
  {
    id: 'w11-rush-hour',
    title: 'W-11 Bus Rush Hour Route',
    kind: 'bus_route',
    reward: 22000,
    timeLimit: 85,
    objectiveHint: 'Stop at Karachi bus stands to pick up passengers',
    waypoints: [
      { x: 0, z: 76, label: 'Teen Talwar Stop' },
      { x: 30, z: -8, label: 'Saddar Empress Stand' },
      { x: -30, z: -8, label: 'Mazar-e-Quaid Gate' },
      { x: -60, z: 12, label: 'Numaish Green Line' },
    ],
  },
  {
    id: 'keamari-escape',
    title: 'Keamari Harbor Heat Escape',
    kind: 'escape',
    reward: 26000,
    timeLimit: 38,
    objectiveHint: 'Outrun the 3-Star Sindh Police Mobile chase',
  },
];

const VEHICLE_SPECS: Record<
  VehicleKind,
  { maxSpeed: number; accel: number; turn: number; hp: number }
> = {
  indus_gt: { maxSpeed: 40, accel: 29, turn: 2.65, hp: 125 },
  civic: { maxSpeed: 34, accel: 24, turn: 2.5, hp: 135 },
  sindh_police: { maxSpeed: 36, accel: 26, turn: 2.55, hp: 170 },
  cd70: { maxSpeed: 35, accel: 31, turn: 3.55, hp: 75 },
  mehran: { maxSpeed: 28, accel: 21, turn: 2.85, hp: 110 },
  bolan: { maxSpeed: 26, accel: 19, turn: 2.6, hp: 145 },
  rickshaw: { maxSpeed: 25, accel: 23, turn: 3.35, hp: 95 },
  w11_bus: { maxSpeed: 27, accel: 17, turn: 1.95, hp: 280 },
  peoples_bus: { maxSpeed: 28, accel: 18, turn: 1.9, hp: 300 },
  green_line: { maxSpeed: 30, accel: 19, turn: 1.82, hp: 320 },
  jingle_truck: { maxSpeed: 26, accel: 16, turn: 1.9, hp: 290 },
};

const PAINT_PALETTE = ['#046a38', '#be123c', '#0284c7', '#d97706', '#f8fafc', '#1e293b'];
const KAMEEZ_PALETTE = [
  '#f1ede4',
  '#0f766e',
  '#1e3a5f',
  '#7c2d12',
  '#3f6212',
  '#4c1d95',
  '#0369a1',
  '#9f1239',
];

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
  onMultiplayerHornEmit: (vehicleKind: VehicleKind | null) => void;
}

export class ViceBayEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio = new SindhAudioEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private isMobileDevice = false;
  private renderPaused = false;
  private tabHidden = typeof document !== 'undefined' ? document.hidden : false;
  private contextLost = false;
  private frameId = 0;
  private loopIsRaf = false;
  private loopScheduled = false;
  private tickFn: (() => void) | null = null;
  private disposed = false;
  private lastFrameMs = 0;
  private elapsed = 0;

  private textures!: ProceduralTextureSet;
  private city!: CityBuildResult;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  // Player state
  private phase: GamePhase = 'TITLE';
  private selectedZoneId: KarachiZoneId = 'whole_karachi';
  private playerBundle!: CharacterMeshBundle;
  private playerX = 6;
  private playerY = 0;
  private playerZ = 10;
  private playerVy = 0;
  private playerRotY = Math.PI;
  private playerWalkPhase = 0;
  private playerVehicle: VehicleEntity | null = null;
  private playerColor = '#059669';

  private cash = 25000;
  private health = 100;
  private armor = 50;
  private wantedStars = 0;
  private wantedCooldown = 0;
  private bustTimer = 0;
  private weapon: WeaponId = 'pistol';
  private ammo: Record<WeaponId, number> = { pistol: 999, smg: 180, shotgun: 48 };
  private shootCooldown = 0;
  private muzzleFlashTimer = 0;
  private recoilTimer = 0;
  private missionsCompleted = 0;
  private takedowns = 0;
  private highestWanted = 0;
  private snatchersStopped = 0;

  // Snatcher alert state
  private snatcherAlert: string | null = null;
  private snatcherAlertTimer = 0;
  private dispatchIntervalTimer = 18;

  // Banner notifications
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTone: 'gold' | 'emerald' | 'crimson' = 'gold';
  private bannerTimer = 0;

  // Synchronized Karachi traffic signals
  private signalStates: IntersectionLightState[] = KARACHI_SIGNAL_INTERSECTIONS.map((def) =>
    evaluateIntersectionSignal(def, getSynchronizedWorldTimeSec()),
  );
  private currentPlayerSignal: TrafficSignalHUD | null = null;
  private playerStoppedAtRedId: string | null = null;
  private redLightAudioCooldown = 0;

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
    targetsTotal: number;
    targetsLeft: number;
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

  private detectMobileDevice(): boolean {
    if (typeof window === 'undefined') return false;
    const coarsePointer =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return coarsePointer || navigator.maxTouchPoints > 0 || window.innerWidth < 900;
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.isMobileDevice = this.detectMobileDevice();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobileDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    // Cap pixelRatio to 1.0 on software WebGL and 1.5 across mobile/desktop GPUs for cross-browser stability
    const maxPixelRatio = this.isSoftwareGl ? 1 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    // Simplify shadows on mobile devices (BasicShadowMap + 512px) for steady 60 FPS
    this.renderer.shadowMap.type = this.isMobileDevice
      ? THREE.BasicShadowMap
      : THREE.PCFSoftShadowMap;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.style.userSelect = 'none';
    (canvas.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 520);
    this.camera.position.set(22, 18, 36);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xfde68a, 0x1e293b, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 2.25);
    this.sunLight.position.set(70, 95, 55);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowMapSize = this.isMobileDevice ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = this.isMobileDevice ? 200 : 260;
    const d = this.isMobileDevice ? 46 : 68;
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

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.city = buildSindhCity(this.textures);
    this.scene.add(this.city.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initWorldEntities(): void {
    // Local Player in Smooth Shalwar Kameez + Sindhi Ajrak Shawl + Sindhi Topi!
    this.playerBundle = createCharacterMesh(this.playerColor, this.textures, {
      isPlayer: true,
      hasAjrak: true,
      hasSindhiTopi: true,
    });
    this.playerBundle.group.position.set(this.playerX, 0, this.playerZ);
    this.scene.add(this.playerBundle.group);

    // Authentic Karachi Hero Fleet parked cleanly along asphalt road shoulders (never on footpaths!)
    this.spawnVehicle('w11_bus', '#0c4a6e', -3.2, 18, 0, false, true, false);
    this.spawnVehicle('peoples_bus', '#dc2626', -3.2, -24, 0, false, true, false);
    this.spawnVehicle('cd70', '#dc2626', 3.2, 16, Math.PI, false, true, false);
    this.spawnVehicle('indus_gt', '#059669', 3.2, 24, Math.PI, false, true, false);
    this.spawnVehicle('rickshaw', '#15803d', 20, -3.2, -Math.PI / 2, false, true, false);
    this.spawnVehicle('jingle_truck', '#046a38', -24, 3.2, Math.PI / 2, false, true, false);

    // Authentic Karachi Autonomous Traffic AI (strictly on asphalt lanes with generous spacing)
    const trafficKinds: VehicleKind[] = [
      'w11_bus',
      'peoples_bus',
      'green_line',
      'bolan',
      'cd70',
      'rickshaw',
      'civic',
      'mehran',
      'jingle_truck',
      'bolan',
      'peoples_bus',
      'cd70',
      'rickshaw',
      'indus_gt',
      'w11_bus',
    ];
    for (let i = 0; i < trafficKinds.length; i++) {
      const axis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const dir: 1 | -1 = i % 3 === 0 ? -1 : 1;
      // Consistent two-way separated asphalt lanes:
      // z-road: dir +1 (+Z) drives on x = road - 3.2, dir -1 (-Z) drives on x = road + 3.2
      // x-road: dir +1 (+X) drives on z = road + 3.2, dir -1 (-X) drives on z = road - 3.2
      const laneOffset = axis === 'z' ? (dir === 1 ? -3.2 : 3.2) : dir === 1 ? 3.2 : -3.2;
      let posAlong = -104 + ((i * 41) % 208);
      // Avoid spawning directly on top of Teen Talwar roundabout (0, 60) or spawn plaza (0, 0)
      if (road === 0 && Math.abs(posAlong - 60) < 18) posAlong = 92;
      if (road === 0 && Math.abs(posAlong) < 30) posAlong = -44;

      const x = axis === 'z' ? road + laneOffset : posAlong;
      const z = axis === 'z' ? posAlong : road + laneOffset;
      const rotY =
        axis === 'z' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? Math.PI / 2 : -Math.PI / 2;
      const kind = trafficKinds[i];
      const color =
        kind === 'peoples_bus'
          ? '#dc2626'
          : kind === 'green_line'
            ? '#047857'
            : kind === 'bolan'
              ? '#f8fafc'
              : kind === 'cd70'
                ? '#dc2626'
                : PAINT_PALETTE[i % PAINT_PALETTE.length];
      const v = this.spawnVehicle(kind, color, x, z, rotY, false, false, false);
      v.aiAxis = axis;
      v.aiDir = dir;
      v.aiRoadCoord = road;
    }

    // 3 Fleeing Karachi Mobile & Bike Snatchers on Honda CD-70s (spawned strictly on asphalt roads!)
    const sn1 = this.spawnSnatcherBike(60 - 3.2, -32, 0);
    sn1.aiAxis = 'z';
    sn1.aiDir = 1;
    sn1.aiRoadCoord = 60;
    const sn2 = this.spawnSnatcherBike(-60 + 3.2, 34, Math.PI);
    sn2.aiAxis = 'z';
    sn2.aiDir = -1;
    sn2.aiRoadCoord = -60;
    const sn3 = this.spawnSnatcherBike(28, -60 + 3.2, Math.PI / 2);
    sn3.aiAxis = 'x';
    sn3.aiDir = 1;
    sn3.aiRoadCoord = -60;

    // 2 Patrolling Sindh Police Mobiles (in proper separated directional lanes!)
    const pol1 = this.spawnVehicle('sindh_police', '#0f1f3d', 60 - 3.2, -88, 0, true, false, false);
    pol1.aiAxis = 'z';
    pol1.aiDir = 1;
    pol1.aiRoadCoord = 60;
    const pol2 = this.spawnVehicle(
      'sindh_police',
      '#0f1f3d',
      -60 + 3.2,
      88,
      Math.PI,
      true,
      false,
      false,
    );
    pol2.aiAxis = 'z';
    pol2.aiDir = -1;
    pol2.aiRoadCoord = -60;

    // 26 Karachi & Peshawar Citizens walking along raised sidewalks in Shalwar Kameez + Sindhi Ajrak + Sindhi Topi!
    for (let i = 0; i < 26; i++) {
      const road = ROAD_COORDS[i % ROAD_COORDS.length];
      const rawSide: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const sideSign: 1 | -1 = road <= -120 ? 1 : road >= 120 ? -1 : rawSide;
      const walkAxis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
      const walkDir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const along = -96 + ((i * 37) % 192);
      const lane = road + sideSign * 9.6;
      const px = walkAxis === 'z' ? lane : along;
      const pz = walkAxis === 'z' ? along : lane;
      this.spawnPed(
        px,
        pz,
        KAMEEZ_PALETTE[i % KAMEEZ_PALETTE.length],
        false,
        i % 5 !== 0, // 80% wear Sindhi Ajrak shawls or traditional Sindhi attire
        i % 2 === 0, // 50% wear embroidered Sindhi Topi caps
        { walkAxis, walkDir, roadCoord: road, sideSign },
      );
    }

    // 4 nearby Shahrah-e-Faisal sidewalk pedestrians so streets feel alive right next to spawn
    const nearSpawnPeds: Array<{ z: number; side: 1 | -1; dir: 1 | -1; color: string }> = [
      { z: -6, side: 1, dir: 1, color: '#059669' },
      { z: 6, side: -1, dir: -1, color: '#f1ede4' },
      { z: 18, side: 1, dir: -1, color: '#b91c1c' },
      { z: 28, side: -1, dir: 1, color: '#0284c7' },
    ];
    nearSpawnPeds.forEach((p, idx) => {
      this.spawnPed(p.side * 9.6, p.z, p.color, false, true, idx % 2 === 0, {
        walkAxis: 'z',
        walkDir: p.dir,
        roadCoord: 0,
        sideSign: p.side,
      });
    });

    // Collectible Pickups around Karachi landmarks
    const pickupSpots: Array<[number, number, 'cash' | 'medkit' | 'armor']> = [
      [30, -14, 'cash'],
      [-30, -14, 'armor'],
      [0, 74, 'cash'],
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
      new THREE.CylinderGeometry(2.3, 2.3, 18, 24, 1, true),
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

  private spawnSnatcherBike(x: number, z: number, rotY: number): VehicleEntity {
    const v = this.spawnVehicle('cd70', '#111827', x, z, rotY, false, false, true);
    // Add crisp orange roof marker cone above snatcher bike so players spot mobile snatchers immediately
    const alertMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xf97316,
        emissiveIntensity: 1.8,
      }),
    );
    alertMarker.position.set(0, 2.35, 0);
    v.bundle.group.add(alertMarker);
    return v;
  }

  private spawnVehicle(
    kind: VehicleKind,
    color: string,
    x: number,
    z: number,
    rotY: number,
    isPolice: boolean,
    parked: boolean,
    isSnatcher: boolean,
  ): VehicleEntity {
    const bundle = createVehicleMesh(kind, color, this.textures, {
      withSnatcherRider: isSnatcher,
    });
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
      health: isSnatcher ? 55 : spec.hp,
      maxHealth: isSnatcher ? 55 : spec.hp,
      isPolice,
      isSnatcher,
      snatchCooldown: 6,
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

  private spawnPed(
    x: number,
    z: number,
    color: string,
    isRival: boolean,
    hasAjrak = true,
    hasSindhiTopi = false,
    sidewalk?: {
      walkAxis: 'x' | 'z';
      walkDir: 1 | -1;
      roadCoord: number;
      sideSign: 1 | -1;
    },
  ): PedEntity {
    const bundle = createCharacterMesh(color, this.textures, {
      isRival,
      hasAjrak,
      hasSindhiTopi,
    });

    const walkAxis = sidewalk?.walkAxis ?? (Math.random() > 0.5 ? 'z' : 'x');
    const walkDir = sidewalk?.walkDir ?? (Math.random() > 0.5 ? 1 : -1);
    const roadCoord =
      sidewalk?.roadCoord ??
      ROAD_COORDS.reduce((best, r) =>
        Math.abs((walkAxis === 'z' ? x : z) - r) < Math.abs((walkAxis === 'z' ? x : z) - best)
          ? r
          : best,
      );
    const rawSign: 1 | -1 =
      sidewalk?.sideSign ?? ((walkAxis === 'z' ? x : z) >= roadCoord ? 1 : -1);
    const sideSign: 1 | -1 = roadCoord <= -120 ? 1 : roadCoord >= 120 ? -1 : rawSign;
    const initRotY =
      walkAxis === 'z' ? (walkDir > 0 ? 0 : Math.PI) : walkDir > 0 ? Math.PI / 2 : -Math.PI / 2;

    bundle.group.position.set(x, 0.18, z);
    bundle.group.rotation.y = initRotY;
    this.scene.add(bundle.group);
    const gender: VoiceGender =
      isRival || hasSindhiTopi ? 'male' : Math.random() < 0.45 ? 'female' : 'male';

    const ped: PedEntity = {
      id: `ped_${Math.random().toString(36).slice(2, 8)}`,
      bundle,
      x,
      z,
      rotY: initRotY,
      speed: isRival ? 4.4 : 2.0 + Math.random() * 1.0,
      health: isRival ? 65 : 35,
      isRival,
      gender,
      fleeTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      shootCooldown: 1.2,
      alive: true,
      walkAxis,
      walkDir,
      roadCoord,
      sideSign,
      state: 'stroll',
      stateTimer: 4 + Math.random() * 8,
      cornerCooldown: 0,
      voiceCooldown: 0,
      voicePitch: 0.94 + Math.random() * 0.14,
      fleeFromX: x,
      fleeFromZ: z,
      speechSprite: null,
      speechTimer: 0,
    };
    this.peds.push(ped);
    return ped;
  }

  // ---- Public API called from React UI ----

  public selectKarachiZone(zoneId: KarachiZoneId, customLandmark?: string): void {
    const zone = KARACHI_ZONES.find((z) => z.id === zoneId) ?? KARACHI_ZONES[0];
    this.selectedZoneId = zone.id;

    if (this.playerVehicle) {
      this.playerVehicle.x = zone.spawnX;
      this.playerVehicle.z = zone.spawnZ;
      this.playerVehicle.y = 0.03;
      this.playerVehicle.rotY = zone.spawnRotY;
      this.playerVehicle.speed = 0;
      this.playerVehicle.bundle.group.position.set(zone.spawnX, 0.03, zone.spawnZ);
      this.playerVehicle.bundle.group.rotation.y = zone.spawnRotY;
    }
    this.playerX = zone.spawnX;
    this.playerY = 0;
    this.playerZ = zone.spawnZ;
    this.playerRotY = zone.spawnRotY;
    this.playerBundle.group.position.set(this.playerX, 0.04, this.playerZ);
    this.playerBundle.group.rotation.y = this.playerRotY;

    if (this.phase === 'PLAYING') {
      this.audio.playPickup();
      this.showBanner(
        (customLandmark || zone.shortName).toUpperCase(),
        `Live Google Maps Sector · ${zone.name}`,
        'emerald',
      );
    }
    this.emitHUD();
  }

  public startGame(zoneId?: KarachiZoneId): void {
    this.audio.startMusic();
    if (zoneId) {
      this.selectKarachiZone(zoneId);
    }
    this.phase = 'PLAYING';
    // Immediately switch from throttled lobby loop to full 60 FPS gameplay loop
    this.cancelScheduledFrame();
    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();

    const zone = KARACHI_ZONES.find((z) => z.id === this.selectedZoneId) ?? KARACHI_ZONES[0];
    this.showBanner(
      `KARACHI LIVE: ${zone.shortName.toUpperCase()}`,
      'Drive W-11 Bus, Peoples Red Bus, CD-70 & stop mobile snatchers!',
      'emerald',
    );
    if (this.audio.getRadioStation() !== 'off') {
      this.audio.playRadioIntro(this.audio.getRadioStation());
    }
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
    const zone = KARACHI_ZONES.find((z) => z.id === this.selectedZoneId) ?? KARACHI_ZONES[0];
    this.playerX = zone.spawnX;
    this.playerY = 0;
    this.playerZ = zone.spawnZ;
    this.playerVy = 0;
    this.playerRotY = zone.spawnRotY;
    this.health = 100;
    this.armor = 50;
    this.wantedStars = 0;
    this.bustTimer = 0;
    this.activeMission = null;
    this.missionBeaconPos.set(14, 0, -14);
    this.cash = Math.max(0, this.cash - 1500);
    this.statsDirty = true;
    this.showBanner('BACK ON KARACHI STREETS', 'Hospital bill Rs. 1,500 · Ready for action', 'gold');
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

  public setVirtualKey(code: string, pressed: boolean): void {
    this.audio.unlock();
    if (pressed) {
      this.keys.add(code);
    } else {
      this.keys.delete(code);
    }
  }

  public setVirtualShooting(pressed: boolean): void {
    this.audio.unlock();
    this.mouseShooting = pressed;
    if (pressed) {
      this.fireWeapon();
    }
  }

  public triggerVehicleEntry(): void {
    if (this.phase !== 'PLAYING') return;
    this.audio.unlock();
    this.toggleVehicleEntry();
  }

  public triggerHorn(): void {
    if (this.phase !== 'PLAYING' || !this.playerVehicle) return;
    this.audio.unlock();
    this.audio.playHorn(this.playerVehicle.kind, 1);
    this.callbacks.onMultiplayerHornEmit(this.playerVehicle.kind);
    this.alertPedsToHazard(this.playerVehicle.x, this.playerVehicle.z, 17, 'horn');
  }

  public cycleWeapon(): void {
    if (this.phase !== 'PLAYING') return;
    this.audio.unlock();
    const order: WeaponId[] = ['pistol', 'smg', 'shotgun'];
    this.weapon = order[(order.indexOf(this.weapon) + 1) % order.length];
    setCharacterWeapon(this.playerBundle, this.weapon);
    this.emitHUD();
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

    if (def.kind === 'snatcher_chase') {
      // Ensure 3 active CD-70 snatchers are roaming nearby
      const activeSnatchers = this.vehicles.filter((v) => v.isSnatcher).length;
      for (let i = activeSnatchers; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        this.spawnSnatcherBike(
          Math.max(-110, Math.min(110, this.playerX + Math.cos(ang) * 38)),
          Math.max(-110, Math.min(110, this.playerZ + Math.sin(ang) * 38)),
          ang,
        );
      }
      this.activeMission = {
        def,
        waypointIdx: 0,
        timeLeft: def.timeLimit,
        targetsTotal: 3,
        targetsLeft: 3,
      };
      this.audio.playSnatcherAlert();
      this.triggerSnatcherAlert('DISPATCH: Stop 3 fleeing CD-70 mobile snatchers across Karachi!');
    } else if (def.kind === 'escape') {
      this.addWantedStars(3);
      this.activeMission = {
        def,
        waypointIdx: 0,
        timeLeft: def.timeLimit,
        targetsTotal: 0,
        targetsLeft: 0,
      };
      this.missionBeaconPos.set(-30, 0, 30);
    } else {
      const firstWp = def.waypoints![0];
      this.activeMission = {
        def,
        waypointIdx: 0,
        timeLeft: def.timeLimit,
        targetsTotal: 0,
        targetsLeft: 0,
      };
      this.missionBeaconPos.set(firstWp.x, 0, firstWp.z);
      if (def.kind === 'bus_route') {
        this.audio.playConductorWhistle();
      }
    }

    this.audio.playMissionBriefing(def.kind);
    this.showBanner(
      `MISSION: ${def.title.toUpperCase()}`,
      `${def.objectiveHint} · Rs. ${def.reward.toLocaleString()}`,
      'gold',
    );
    this.emitHUD();
  }

  public spawnPersonalRide(kind: VehicleKind): void {
    if (this.phase !== 'PLAYING') return;
    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;
    const spawnX = Math.max(-132, Math.min(132, px + Math.sin(this.playerRotY) * 6.5 + 3));
    const spawnZ = Math.max(-132, Math.min(132, pz + Math.cos(this.playerRotY) * 6.5));
    const color =
      kind === 'peoples_bus'
        ? '#dc2626'
        : kind === 'green_line'
          ? '#047857'
          : kind === 'w11_bus'
            ? '#0c4a6e'
            : kind === 'cd70'
              ? '#dc2626'
              : kind === 'bolan'
                ? '#f8fafc'
                : kind === 'jingle_truck'
                  ? '#046a38'
                  : kind === 'rickshaw'
                    ? '#15803d'
                    : '#059669';
    const veh = this.spawnVehicle(kind, color, spawnX, spawnZ, this.playerRotY, false, true, false);
    if (this.vehicles.length > 32) {
      const oldest = this.vehicles.find(
        (v) => !v.occupiedByPlayer && !v.isPolice && !v.isSnatcher,
      );
      if (oldest) {
        this.scene.remove(oldest.bundle.group);
        this.vehicles = this.vehicles.filter((v) => v !== oldest);
      }
    }
    this.audio.playHorn(kind);
    this.showBanner('KARACHI RIDE DELIVERED', `${VEHICLE_LABELS[veh.kind]} parked nearby`, 'emerald');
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
          hasAjrak: true,
          hasSindhiTopi: true,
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
        const tallBus =
          rp.vehicleKind === 'jingle_truck' ||
          rp.vehicleKind === 'w11_bus' ||
          rp.vehicleKind === 'peoples_bus' ||
          rp.vehicleKind === 'green_line';
        vis.nameSprite.position.y = tallBus ? 4.3 : 3.1;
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
        setCharacterWeapon(vis.charBundle, rp.weapon);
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
    this.alertPedsToHazard(x, z, 32, 'gunfire');
  }

  public applyRemoteDamage(attackerName: string, amount: number): void {
    if (this.phase !== 'PLAYING') return;
    this.damagePlayer(amount, `Hit by ${attackerName}`);
  }

  public playRemoteHorn(kind: VehicleKind | null, x?: number, z?: number): void {
    let volumeScale = 0.85;
    if (typeof x === 'number' && typeof z === 'number') {
      const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
      const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;
      const dist = Math.hypot(x - px, z - pz);
      if (dist > 140) return;
      volumeScale = Math.max(0.25, 1 - dist / 140);
    }
    this.audio.playHorn(kind, volumeScale);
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
    this.audio.unlock();
    if (this.chatFocused) return;
    const code = e.code;
    this.keys.add(code);

    if (this.phase !== 'PLAYING') return;

    if (code === 'KeyF' || code === 'KeyE') {
      if (!e.repeat) this.toggleVehicleEntry();
    } else if (code === 'Digit1') {
      this.weapon = 'pistol';
      setCharacterWeapon(this.playerBundle, this.weapon);
      this.emitHUD();
    } else if (code === 'Digit2') {
      this.weapon = 'smg';
      setCharacterWeapon(this.playerBundle, this.weapon);
      this.emitHUD();
    } else if (code === 'Digit3') {
      this.weapon = 'shotgun';
      setCharacterWeapon(this.playerBundle, this.weapon);
      this.emitHUD();
    } else if (code === 'KeyQ') {
      if (!e.repeat) this.cycleWeapon();
    } else if (code === 'KeyJ') {
      this.fireWeapon();
    } else if (code === 'KeyC') {
      const order: CameraMode[] = ['chase', 'topdown', 'hood'];
      this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    } else if (code === 'KeyG' && this.playerVehicle) {
      if (!e.repeat) this.triggerHorn();
    } else if (code === 'KeyM') {
      if (!this.activeMission) this.startNextMission();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (
      e.pointerType === 'mouse' &&
      e.button === 0 &&
      this.phase === 'PLAYING' &&
      !this.chatFocused
    ) {
      this.mouseShooting = true;
      this.fireWeapon();
    }
  };

  private onPointerUp = () => {
    this.mouseShooting = false;
  };

  public setRenderPaused(paused: boolean): void {
    this.renderPaused = paused;
    if (paused) {
      this.cancelScheduledFrame();
    } else {
      this.lastFrameMs = performance.now();
      this.scheduleNextFrame();
    }
  }

  private onVisibilityChange = () => {
    this.tabHidden = typeof document !== 'undefined' ? document.hidden : false;
    if (this.tabHidden) {
      this.keys.clear();
      this.mouseShooting = false;
      this.cancelScheduledFrame();
    } else {
      this.lastFrameMs = performance.now();
      this.scheduleNextFrame();
    }
  };

  private onResize = () => {
    if (!this.container || this.disposed) return;
    this.isMobileDevice = this.detectMobileDevice();
    const maxPixelRatio = this.isSoftwareGl ? 1 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.cancelScheduledFrame();
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.lastFrameMs = performance.now();
    this.onResize();
    this.scheduleNextFrame();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private cancelScheduledFrame(): void {
    if (!this.loopScheduled) return;
    if (this.loopIsRaf) {
      cancelAnimationFrame(this.frameId);
    } else {
      window.clearTimeout(this.frameId);
    }
    this.frameId = 0;
    this.loopScheduled = false;
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.loopScheduled || !this.tickFn) return;
    if (this.tabHidden || this.renderPaused || this.contextLost) return;

    this.loopScheduled = true;
    if (this.phase === 'TITLE') {
      // Gently throttle lobby backdrop (~2.5 FPS) so mobile devices save battery while lobby is open
      this.loopIsRaf = false;
      this.frameId = window.setTimeout(this.tickFn, 400);
    } else if (this.isSoftwareGl) {
      this.loopIsRaf = false;
      this.afterDraw(this.tickFn);
    } else {
      this.loopIsRaf = true;
      this.frameId = requestAnimationFrame(this.tickFn);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed || this.tabHidden || this.renderPaused || this.contextLost) {
        if (sync) gl.deleteSync(sync);
        this.loopScheduled = false;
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
    this.lastFrameMs = performance.now();
    const tick = () => {
      this.loopScheduled = false;
      if (this.disposed || this.tabHidden || this.renderPaused || this.contextLost) {
        return;
      }

      const nowMs = performance.now();
      const dt = Math.min(Math.max((nowMs - this.lastFrameMs) / 1000, 0), 0.05);
      this.lastFrameMs = nowMs;
      this.elapsed += dt;

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      this.scheduleNextFrame();
    };
    this.tickFn = tick;
    // Render one establishing frame immediately if visible, then enter scheduled loop
    if (!this.tabHidden && !this.renderPaused && !this.contextLost) {
      this.loopScheduled = true;
      this.loopIsRaf = true;
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private update(dt: number): void {
    this.city.oceanMesh.position.y = -0.42 + Math.sin(this.elapsed * 1.4) * 0.08;
    this.missionBeaconMesh.rotation.y += dt * 1.4;
    this.missionBeaconMesh.position.set(this.missionBeaconPos.x, 9, this.missionBeaconPos.z);

    // Synchronize all 8 major Karachi intersection traffic signals with wall clock
    const syncTimeSec = getSynchronizedWorldTimeSec();
    for (let i = 0; i < KARACHI_SIGNAL_INTERSECTIONS.length; i++) {
      this.signalStates[i] = evaluateIntersectionSignal(KARACHI_SIGNAL_INTERSECTIONS[i], syncTimeSec);
    }
    this.city.updateTrafficSignals(this.signalStates);

    if (this.redLightAudioCooldown > 0) this.redLightAudioCooldown -= dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }
    if (this.snatcherAlertTimer > 0) {
      this.snatcherAlertTimer -= dt;
      if (this.snatcherAlertTimer <= 0) {
        this.snatcherAlert = null;
      }
    }
    if (this.workshopCooldown > 0) this.workshopCooldown -= dt;

    if (this.phase === 'TITLE') {
      const angle = this.elapsed * 0.14;
      this.camera.position.set(Math.cos(angle) * 68, 34, Math.sin(angle) * 68);
      this.camera.lookAt(0, 6, 12);
      this.updateTrafficAndPolice(dt);
      this.updatePeds(dt);
      this.updateRemoteVisuals(dt);
      return;
    }

    if (this.phase === 'PLAYING') {
      if (this.playerVehicle) {
        this.updatePlayerVehicle(dt);
      } else {
        this.currentPlayerSignal = null;
        this.playerStoppedAtRedId = null;
        this.updatePlayerOnFoot(dt);
      }
      this.updateShooting(dt);
      this.updateWantedSystem(dt);
      this.updateMission(dt);
      this.updatePickups(dt);
      this.updateWorkshopCheck();
      this.updateSnatcherDispatch(dt);
    }

    this.updateTrafficAndPolice(dt);
    if (this.phase === 'PLAYING' && !this.playerVehicle) {
      this.resolvePlayerVehicleCollisions();
      this.playerBundle.group.position.set(this.playerX, this.playerY + 0.04, this.playerZ);
    }
    this.updatePeds(dt);
    this.updateEffects(dt);
    this.updateRemoteVisuals(dt);
    this.updateCamera(dt);

    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;
    this.sunLight.target.position.set(px, 0, pz);
    this.sunLight.position.set(px + 65, 85, pz + 55);

    const speedKmh = this.playerVehicle ? Math.abs(this.playerVehicle.speed) * 3.8 : 0;
    this.audio.updateContinuous(
      Boolean(this.playerVehicle) && this.phase === 'PLAYING',
      speedKmh,
      this.playerVehicle?.kind ?? null,
      this.wantedStars > 0 && this.phase === 'PLAYING',
      this.elapsed,
    );

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.085) {
      this.hudThrottle = 0;
      this.emitHUD();
    }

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

  private triggerSnatcherAlert(msg: string): void {
    this.snatcherAlert = msg;
    this.snatcherAlertTimer = 7.0;
  }

  private updateSnatcherDispatch(dt: number): void {
    this.dispatchIntervalTimer -= dt;
    if (this.dispatchIntervalTimer <= 0) {
      this.dispatchIntervalTimer = 26;
      const snatcher = this.vehicles.find((v) => v.isSnatcher);
      if (snatcher) {
        const area = getDistrictName(snatcher.x, snatcher.z);
        this.triggerSnatcherAlert(
          `ALERT: CD-70 Mobile/Bike Snatchers near ${area}! Chase & stop for Rs. 12,000`,
        );
      }
    }
  }

  private eliminateSnatcher(snatcher: VehicleEntity): void {
    if (!snatcher.isSnatcher) return;
    const sx = snatcher.x;
    const sz = snatcher.z;
    const srot = snatcher.rotY;

    // Remove the fleeing snatcher bike with masked rider
    this.scene.remove(snatcher.bundle.group);
    this.vehicles = this.vehicles.filter((v) => v !== snatcher);

    // Leave behind a clean drivable Honda CD-70 bike for the player!
    this.spawnVehicle('cd70', '#dc2626', sx, sz, srot, false, true, false);

    this.snatchersStopped++;
    this.takedowns++;
    this.cash += 12000;
    this.wantedStars = Math.max(0, this.wantedStars - 1);
    this.statsDirty = true;
    this.audio.playMissionPassed();
    this.spawnBurst(sx, 1.1, sz, 0xf97316, 12);

    this.showBanner(
      'MOBILE SNATCHER STOPPED!',
      'Recovered stolen phone & CD-70 · Hero Bounty +Rs. 12,000',
      'emerald',
    );
    this.snatcherAlert = null;

    if (this.activeMission && this.activeMission.def.kind === 'snatcher_chase') {
      this.activeMission.targetsLeft = Math.max(0, this.activeMission.targetsLeft - 1);
      if (this.activeMission.targetsLeft === 0) {
        this.completeMission();
      }
    }

    // Respawn a fresh fleeing snatcher across Karachi 14 seconds later
    window.setTimeout(() => {
      if (this.disposed) return;
      const road = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
      this.spawnSnatcherBike(road + 3.4, (Math.random() - 0.5) * 180, Math.random() * Math.PI * 2);
    }, 14000);
  }

  private updatePlayerOnFoot(dt: number): void {
    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const turn =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);

    if (this.cameraMode === 'topdown') {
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

    if (this.keys.has('Space') && this.playerY <= 0.02) {
      this.playerVy = 7.4;
    }
    this.playerVy -= 20 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY < 0) {
      this.playerY = 0;
      this.playerVy = 0;
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        this.playerBundle.muzzleFlash.visible = false;
      }
    }
    if (this.recoilTimer > 0) {
      this.recoilTimer = Math.max(0, this.recoilTimer - dt);
    }

    const swing = Math.sin(this.playerWalkPhase) * 0.65;
    this.playerBundle.leftLeg.rotation.x = swing;
    this.playerBundle.rightLeg.rotation.x = -swing;
    this.playerBundle.leftArm.rotation.x = -swing * 0.7;
    const isAiming = this.mouseShooting || this.keys.has('KeyJ') || this.recoilTimer > 0;
    const recoilKick = this.recoilTimer > 0 ? (this.recoilTimer / 0.14) * 0.24 : 0;
    // Keep weapon arm visibly raised in ready pose (-1.18) and angled slightly out (-0.18) so 3D weapon is clearly seen
    this.playerBundle.rightArm.rotation.x = isAiming
      ? -1.52 - recoilKick
      : -1.18 + swing * 0.14;
    this.playerBundle.rightArm.rotation.z = isAiming ? -0.08 : -0.2;

    this.resolvePlayerVehicleCollisions();
    this.resolvePlayerBuildingOverlap();

    this.playerBundle.group.position.set(this.playerX, this.playerY + 0.04, this.playerZ);
    this.playerBundle.group.rotation.y = this.playerRotY;
  }

  private resolvePlayerBuildingOverlap(radius = 0.62): void {
    for (let i = 0; i < this.city.colliders.length; i++) {
      const c = this.city.colliders[i];
      const minX = c.minX - radius;
      const maxX = c.maxX + radius;
      const minZ = c.minZ - radius;
      const maxZ = c.maxZ + radius;
      if (this.playerX > minX && this.playerX < maxX && this.playerZ > minZ && this.playerZ < maxZ) {
        const dLeft = this.playerX - minX;
        const dRight = maxX - this.playerX;
        const dTop = this.playerZ - minZ;
        const dBottom = maxZ - this.playerZ;
        const m = Math.min(dLeft, dRight, dTop, dBottom);
        if (m === dLeft) this.playerX = minX - 0.01;
        else if (m === dRight) this.playerX = maxX + 0.01;
        else if (m === dTop) this.playerZ = minZ - 0.01;
        else this.playerZ = maxZ + 0.01;
      }
    }
    this.playerX = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, this.playerX));
    this.playerZ = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, this.playerZ));
  }

  private moveFootWithCollision(nx: number, nz: number): void {
    const cx = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nx));
    const cz = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nz));
    if (!this.hitsBuilding(cx, this.playerZ, 0.62)) {
      this.playerX = cx;
    }
    if (!this.hitsBuilding(this.playerX, cz, 0.62)) {
      this.playerZ = cz;
    }
    this.resolvePlayerVehicleCollisions();
    this.resolvePlayerBuildingOverlap();
  }

  private pushPlayerOutOfVehicleOBB(
    vx: number,
    vz: number,
    rotY: number,
    halfWidth: number,
    halfLength: number,
    playerRadius = 0.6,
  ): boolean {
    const halfW = halfWidth + playerRadius;
    const halfL = halfLength + playerRadius;

    const dx = this.playerX - vx;
    const dz = this.playerZ - vz;
    const maxR = halfW + halfL + 0.5;
    if (dx * dx + dz * dz > maxR * maxR) return false;

    // Transform player (x, z) into the vehicle's local rotated frame
    // Local +Z (forward) = (sin(rotY), cos(rotY)), Local +X (side) = (cos(rotY), -sin(rotY))
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const localX = dx * cosR - dz * sinR;
    const localZ = dx * sinR + dz * cosR;

    const overlapX = halfW - Math.abs(localX);
    const overlapZ = halfL - Math.abs(localZ);
    if (overlapX <= 0 || overlapZ <= 0) return false;

    // Minimum Translation Vector (MTV): push cleanly along the shortest overlap axis so the player slides smoothly
    let pushLocalX = 0;
    let pushLocalZ = 0;
    if (overlapX <= overlapZ) {
      pushLocalX = (localX >= 0 ? 1 : -1) * (overlapX + 0.015);
    } else {
      pushLocalZ = (localZ >= 0 ? 1 : -1) * (overlapZ + 0.015);
    }

    const pushWorldX = pushLocalX * cosR + pushLocalZ * sinR;
    const pushWorldZ = -pushLocalX * sinR + pushLocalZ * cosR;

    const candX = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, this.playerX + pushWorldX));
    const candZ = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, this.playerZ + pushWorldZ));

    if (!this.hitsBuilding(candX, candZ, 0.55)) {
      this.playerX = candX;
      this.playerZ = candZ;
      return true;
    }

    // If the shortest push hits a building wall, try sliding along the orthogonal vehicle axis instead
    const altLocalX = overlapX <= overlapZ ? 0 : (localX >= 0 ? 1 : -1) * (overlapX + 0.015);
    const altLocalZ = overlapX <= overlapZ ? (localZ >= 0 ? 1 : -1) * (overlapZ + 0.015) : 0;
    const altX = Math.max(
      -WORLD_PLAY_LIMIT,
      Math.min(WORLD_PLAY_LIMIT, this.playerX + altLocalX * cosR + altLocalZ * sinR),
    );
    const altZ = Math.max(
      -WORLD_PLAY_LIMIT,
      Math.min(WORLD_PLAY_LIMIT, this.playerZ - altLocalX * sinR + altLocalZ * cosR),
    );
    if (!this.hitsBuilding(altX, altZ, 0.55)) {
      this.playerX = altX;
      this.playerZ = altZ;
    }
    return true;
  }

  private resolvePlayerVehicleCollisions(): void {
    for (let pass = 0; pass < 2; pass++) {
      let pushed = false;
      for (let i = 0; i < this.vehicles.length; i++) {
        const v = this.vehicles[i];
        if (v === this.playerVehicle) continue;
        if (
          this.pushPlayerOutOfVehicleOBB(
            v.x,
            v.z,
            v.rotY,
            v.bundle.halfWidth,
            v.bundle.halfLength,
          )
        ) {
          pushed = true;
        }
      }
      for (const vis of this.remoteVisuals.values()) {
        if (vis.mode !== 'vehicle' || !vis.vehicleBundle) continue;
        if (
          this.pushPlayerOutOfVehicleOBB(
            vis.root.position.x,
            vis.root.position.z,
            vis.root.rotation.y,
            vis.vehicleBundle.halfWidth,
            vis.vehicleBundle.halfLength,
          )
        ) {
          pushed = true;
        }
      }
      if (!pushed) break;
    }
  }

  private isPointInsideAnyVehicle(px: number, pz: number, playerRadius = 0.6): boolean {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const halfW = v.bundle.halfWidth + playerRadius;
      const halfL = v.bundle.halfLength + playerRadius;
      const dx = px - v.x;
      const dz = pz - v.z;
      const maxR = halfW + halfL + 0.5;
      if (dx * dx + dz * dz > maxR * maxR) continue;
      const cosR = Math.cos(v.rotY);
      const sinR = Math.sin(v.rotY);
      const localX = dx * cosR - dz * sinR;
      const localZ = dx * sinR + dz * cosR;
      if (Math.abs(localX) < halfW && Math.abs(localZ) < halfL) {
        return true;
      }
    }
    return false;
  }

  private getDistanceToVehicleOBB(px: number, pz: number, v: VehicleEntity): number {
    const dx = px - v.x;
    const dz = pz - v.z;
    const cosR = Math.cos(v.rotY);
    const sinR = Math.sin(v.rotY);
    const localX = dx * cosR - dz * sinR;
    const localZ = dx * sinR + dz * cosR;
    const edgeX = Math.max(0, Math.abs(localX) - v.bundle.halfWidth);
    const edgeZ = Math.max(0, Math.abs(localZ) - v.bundle.halfLength);
    return Math.hypot(edgeX, edgeZ);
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

    // Check synchronized Karachi traffic signal ahead of player vehicle
    const signalApproach = findUpcomingSignal(v.x, v.z, v.rotY, this.signalStates, 36);
    let enforcedRedStop = false;

    if (signalApproach) {
      // Stop-line zone: white painted line sits at 10.2m from intersection center.
      // Only enforce when approaching from outside the intersection (>= 8.2m) so cars mid-junction clear safely.
      if (
        signalApproach.color === 'red' &&
        signalApproach.distToCenter >= 8.2 &&
        signalApproach.distToCenter <= 13.8
      ) {
        enforcedRedStop = true;
        if (this.playerStoppedAtRedId !== signalApproach.intersection.id) {
          this.playerStoppedAtRedId = signalApproach.intersection.id;
          if (this.redLightAudioCooldown <= 0) {
            this.audio.playConductorWhistle();
            this.redLightAudioCooldown = 4.0;
          }
          this.showBanner(
            'RED SIGNAL · STOP',
            `${signalApproach.intersection.name} — Hold ${signalApproach.secondsLeft}s for GREEN`,
            'crimson',
          );
        }
      } else if (
        signalApproach.color === 'green' &&
        this.playerStoppedAtRedId === signalApproach.intersection.id
      ) {
        this.playerStoppedAtRedId = null;
        this.cash += 250;
        this.statsDirty = true;
        this.audio.playPickup();
        this.showBanner(
          'GREEN SIGNAL · GO!',
          `Safe stop at ${signalApproach.intersection.name} (+Rs. 250)`,
          'emerald',
        );
      }

      this.currentPlayerSignal = {
        intersectionName: signalApproach.intersection.name,
        color: signalApproach.color,
        secondsLeft: signalApproach.secondsLeft,
        enforcedStop: enforcedRedStop,
      };
    } else {
      this.currentPlayerSignal = null;
      this.playerStoppedAtRedId = null;
    }

    const maxSpd = nitro ? spec.maxSpeed * 1.25 : spec.maxSpeed;
    if (enforcedRedStop && accelInput >= 0) {
      // Force player car to come to a crisp stop behind the red-light stop line
      v.speed = Math.max(0, v.speed - 46 * dt);
      if (v.speed < 0.25) v.speed = 0;
    } else if (accelInput > 0) {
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

    let nx = v.x + Math.sin(v.rotY) * v.speed * dt;
    let nz = v.z + Math.cos(v.rotY) * v.speed * dt;

    // Hard stop-line barrier at major intersections during RED light (never blocks reversing away)
    if (enforcedRedStop && signalApproach && v.speed >= 0) {
      const stopMargin = 10.6;
      if (signalApproach.axis === 'ns') {
        const nextDist = (signalApproach.intersection.z - nz) * signalApproach.dirSign;
        if (nextDist < stopMargin) {
          nz = signalApproach.intersection.z - signalApproach.dirSign * stopMargin;
          v.speed = 0;
        }
      } else {
        const nextDist = (signalApproach.intersection.x - nx) * signalApproach.dirSign;
        if (nextDist < stopMargin) {
          nx = signalApproach.intersection.x - signalApproach.dirSign * stopMargin;
          v.speed = 0;
        }
      }
    }

    const clampedX = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nx));
    const clampedZ = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, nz));

    if (this.hitsBuilding(clampedX, clampedZ, Math.max(v.bundle.halfWidth, 1.15))) {
      if (Math.abs(v.speed) > 8) {
        this.audio.playCrash(Math.abs(v.speed) / 35);
        v.health -= Math.abs(v.speed) * 0.42;
        this.spawnBurst(v.x, 0.9, v.z, 0xfbbf24, 6);
      }
      v.speed = -v.speed * 0.35;
    } else {
      v.x = clampedX;
      v.z = clampedZ;
    }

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

    // Vehicle-to-vehicle collisions (including ramming fleeing CD-70 snatchers!)
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const other = this.vehicles[i];
      if (other === v) continue;
      const hit = this.resolveVehiclePairOBB(v, other);
      if (hit) {
        if (other.isSnatcher && Math.abs(v.speed) > 7.5) {
          this.audio.playCrash(0.8);
          this.eliminateSnatcher(other);
          continue;
        }
        if (Math.abs(v.speed) > 10) {
          this.audio.playCrash(Math.abs(v.speed) / 30);
          v.health -= 4;
          other.health -= 10;
          v.speed *= 0.6;
          // Only intentionally ramming a police mobile hard triggers wanted stars
          if (other.isPolice && Math.abs(v.speed) > 10.5) {
            this.addWantedStars(1);
          }
        }
      }
    }

    for (const ped of this.peds) {
      if (!ped.alive) continue;
      if (Math.hypot(v.x - ped.x, v.z - ped.z) < v.bundle.halfWidth + 0.75 && Math.abs(v.speed) > 7) {
        this.eliminatePed(ped, true);
      }
    }

    this.playerX = v.x;
    this.playerY = v.y;
    this.playerZ = v.z;
    this.playerRotY = v.rotY;

    for (const w of v.bundle.wheels) {
      w.rotation.x += v.speed * dt * 1.4;
    }
    v.bundle.group.position.set(v.x, v.y, v.z);
    v.bundle.group.rotation.y = v.rotY;
    const tiltAmount = v.kind === 'cd70' ? 0.28 : 0.075;
    v.bundle.group.rotation.z = THREE.MathUtils.damp(
      v.bundle.group.rotation.z,
      steerInput * speedFactor * tiltAmount,
      8,
      dt,
    );
    v.bundle.group.rotation.x = THREE.MathUtils.damp(
      v.bundle.group.rotation.x,
      v.y > 0.25 ? -0.14 : -accelInput * 0.035,
      7,
      dt,
    );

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

      const cosR = Math.cos(v.rotY);
      const sinR = Math.sin(v.rotY);
      const sideOffset = v.bundle.halfWidth + 1.0;
      const rearOffset = v.bundle.halfLength + 1.0;

      // Priority exit spots: driver-side door (halfWidth + 1.0), opposite door, rear, front
      const exitCandidates: Array<[number, number]> = [
        [v.x + cosR * sideOffset, v.z - sinR * sideOffset],
        [v.x - cosR * sideOffset, v.z + sinR * sideOffset],
        [v.x - sinR * rearOffset, v.z - cosR * rearOffset],
        [v.x + sinR * rearOffset, v.z + cosR * rearOffset],
      ];

      let chosenX = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, exitCandidates[0][0]));
      let chosenZ = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, exitCandidates[0][1]));
      for (const [rawX, rawZ] of exitCandidates) {
        const cx = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, rawX));
        const cz = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, rawZ));
        if (!this.hitsBuilding(cx, cz, 0.55) && !this.isPointInsideAnyVehicle(cx, cz, 0.6)) {
          chosenX = cx;
          chosenZ = cz;
          break;
        }
      }

      this.playerX = chosenX;
      this.playerZ = chosenZ;
      this.playerY = 0;
      this.resolvePlayerVehicleCollisions();
      this.playerBundle.group.visible = true;
      this.playerBundle.group.position.set(this.playerX, 0.04, this.playerZ);
      return;
    }

    let best: VehicleEntity | null = null;
    let bestDist = 2.8;
    for (const v of this.vehicles) {
      if (v.isSnatcher) continue;
      const d = this.getDistanceToVehicleOBB(this.playerX, this.playerZ, v);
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
      // Only stealing an official Sindh Police Mobile triggers police pursuit — civilian cars & buses are free to drive!
      if (best.isPolice) {
        this.addWantedStars(2);
      }
      this.showBanner(
        VEHICLE_LABELS[best.kind].toUpperCase(),
        'Press G for Karachi Horn · Stop at RED signals',
        'emerald',
      );
    }
  }

  private updateShooting(dt: number): void {
    if (this.shootCooldown > 0) this.shootCooldown -= dt;
    const firing = this.mouseShooting || this.keys.has('KeyJ');
    if (firing) {
      this.fireWeapon();
    }
  }

  public fireWeapon(): void {
    if (this.phase !== 'PLAYING' || this.shootCooldown > 0 || this.playerVehicle) return;
    this.audio.unlock();

    if (this.ammo[this.weapon] <= 0) {
      this.weapon = 'pistol';
      setCharacterWeapon(this.playerBundle, this.weapon);
    }

    const rate = this.weapon === 'smg' ? 0.11 : this.weapon === 'shotgun' ? 0.62 : 0.28;
    const dmg = this.weapon === 'shotgun' ? 42 : this.weapon === 'smg' ? 18 : 26;
    this.shootCooldown = rate;
    if (this.weapon !== 'pistol') {
      this.ammo[this.weapon] = Math.max(0, this.ammo[this.weapon] - 1);
    }

    // Visual muzzle flash + arm recoil kick right at barrel tip
    this.playerBundle.muzzleFlash.visible = true;
    this.playerBundle.muzzleFlash.rotation.z = Math.random() * Math.PI;
    const flashScale = this.weapon === 'shotgun' ? 1.55 : this.weapon === 'smg' ? 1.05 : 0.9;
    this.playerBundle.muzzleFlash.scale.setScalar(flashScale);
    this.muzzleFlashTimer = 0.065;
    this.recoilTimer = 0.14;

    const dx = Math.sin(this.playerRotY);
    const dz = Math.cos(this.playerRotY);
    const rightX = Math.cos(this.playerRotY);
    const rightZ = -Math.sin(this.playerRotY);
    const barrelForward = this.weapon === 'shotgun' ? 1.35 : this.weapon === 'smg' ? 1.18 : 0.92;
    const sx = this.playerX + rightX * 0.34 + dx * barrelForward;
    const sy = this.playerY + 1.5;
    const sz = this.playerZ + rightZ * 0.34 + dz * barrelForward;

    this.audio.playGunshot(this.weapon);
    this.spawnBurst(sx, sy, sz, 0xfef08a, 3);
    this.callbacks.onMultiplayerShotEmit(sx, sy, sz, dx, dz, this.weapon);

    const pellets = this.weapon === 'shotgun' ? 4 : 1;
    for (let p = 0; p < pellets; p++) {
      const spread = pellets > 1 ? (p - 1.5) * 0.08 : (Math.random() - 0.5) * 0.025;
      const rdx = Math.sin(this.playerRotY + spread);
      const rdz = Math.cos(this.playerRotY + spread);
      let hitDist = 48;

      for (const ped of this.peds) {
        if (!ped.alive) continue;
        const rx = ped.x - sx;
        const rz = ped.z - sz;
        const proj = rx * rdx + rz * rdz;
        if (proj < 0.3 || proj > hitDist) continue;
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

      for (const v of this.vehicles) {
        const rx = v.x - sx;
        const rz = v.z - sz;
        const proj = rx * rdx + rz * rdz;
        if (proj < 0.5 || proj > hitDist) continue;
        const perp = Math.abs(rx * -rdz + rz * rdx);
        const hitRadius = v.isSnatcher
          ? Math.max(v.bundle.halfWidth + 1.1, 1.85)
          : v.bundle.halfWidth + 0.7;
        if (perp < hitRadius) {
          hitDist = proj;
          v.health -= v.isSnatcher ? dmg * 1.45 : dmg * 0.9;
          this.spawnBurst(sx + rdx * proj, 1.05, sz + rdz * proj, 0xfbbf24, 5);
          if (v.isSnatcher) {
            if (v.health <= 0) {
              this.eliminateSnatcher(v);
            }
          } else {
            if (v.isPolice) this.addWantedStars(1);
            if (v.health <= 0) this.explodeVehicle(v);
          }
          break;
        }
      }

      this.addTracer(sx, sy, sz, sx + rdx * hitDist, sy - 0.08, sz + rdz * hitDist, 0xfde047);
    }

    this.alertPedsToHazard(sx, sz, 34, 'gunfire');
    this.emitHUD();
  }

  private eliminatePed(ped: PedEntity, roadkill: boolean): void {
    if (!ped.alive) return;
    ped.alive = false;
    this.clearPedSpeech(ped);
    this.scene.remove(ped.bundle.group);
    this.takedowns++;
    const reward = ped.isRival ? 3500 : 800;
    this.cash += reward;
    this.statsDirty = true;
    this.audio.playPickup();
    this.spawnBurst(ped.x, 0.8, ped.z, 0x10b981, 7);

    if (roadkill || !ped.isRival) {
      this.addWantedStars(1);
    }

    if (!ped.isRival) {
      window.setTimeout(() => {
        if (this.disposed) return;
        const road = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
        const sideSign: 1 | -1 = road <= -120 ? 1 : road >= 120 ? -1 : Math.random() > 0.5 ? 1 : -1;
        const walkAxis: 'x' | 'z' = Math.random() > 0.5 ? 'z' : 'x';
        const walkDir: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
        const along = (Math.random() - 0.5) * 190;
        const lane = road + sideSign * 9.6;
        this.spawnPed(
          walkAxis === 'z' ? lane : along,
          walkAxis === 'z' ? along : lane,
          KAMEEZ_PALETTE[Math.floor(Math.random() * KAMEEZ_PALETTE.length)],
          false,
          true,
          Math.random() > 0.45,
          { walkAxis, walkDir, roadCoord: road, sideSign },
        );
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
    v.health = v.maxHealth;
    v.speed = 0;
    const road = ROAD_COORDS[Math.floor(Math.random() * ROAD_COORDS.length)];
    v.x = road + 3.4;
    v.z = -115;
    v.y = 0.03;
    v.bundle.group.position.set(v.x, v.y, v.z);
  }

  private addWantedStars(delta: number): void {
    const prevStars = this.wantedStars;
    this.wantedStars = Math.min(5, this.wantedStars + delta);
    this.wantedCooldown = 24;
    if (this.wantedStars > this.highestWanted) {
      this.highestWanted = this.wantedStars;
      this.statsDirty = true;
    }

    if (this.wantedStars > prevStars) {
      this.audio.playPoliceCallout(this.wantedStars >= 3 ? 'high_heat' : 'pursuit');
    }

    const desiredPolice = Math.min(5, Math.max(2, this.wantedStars + 1));
    const currentPolice = this.vehicles.filter((v) => v.isPolice).length;
    if (currentPolice < desiredPolice) {
      const angle = Math.random() * Math.PI * 2;
      const sx = Math.max(-130, Math.min(130, this.playerX + Math.cos(angle) * 58));
      const sz = Math.max(-130, Math.min(130, this.playerZ + Math.sin(angle) * 58));
      this.spawnVehicle('sindh_police', '#0f1f3d', sx, sz, angle, true, false, false);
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
          this.audio.playPoliceCallout('cleared');
          this.showBanner('HEAT CLEARED', 'You lost the Sindh Police patrol', 'emerald');
        }
      }
    } else {
      this.wantedCooldown = Math.min(26, this.wantedCooldown + dt * 0.5);
      this.audio.playPoliceCallout(this.wantedStars >= 3 ? 'high_heat' : 'pursuit');
    }

    const playerSpeed = this.playerVehicle ? Math.abs(this.playerVehicle.speed) : 0;
    if (policeClose && playerSpeed < 4.5) {
      this.bustTimer += dt;
      this.damagePlayer(6 * dt, 'Sindh Police');
      if (this.bustTimer > 4.2 && this.phase === 'PLAYING') {
        this.phase = 'BUSTED';
        this.audio.playPoliceCallout('busted');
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
        this.showBanner(
          'USTAD AUTO WORKSHOP',
          'Repaired, resprayed & stars cleared (-Rs. 5,000)',
          'emerald',
        );
      } else {
        this.wantedStars = 0;
        this.audio.playPickup();
        this.showBanner('USTAD AUTO WORKSHOP', 'Vehicle repaired & full armor restored', 'emerald');
      }
    }
  }

  private updateMission(dt: number): void {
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
      this.audio.playMissionFailed();
      this.showBanner('MISSION FAILED', 'Time ran out — press M to retry', 'crimson');
      return;
    }

    if (
      (this.activeMission.def.kind === 'checkpoint' ||
        this.activeMission.def.kind === 'bus_route') &&
      this.activeMission.def.waypoints
    ) {
      const wp = this.activeMission.def.waypoints[this.activeMission.waypointIdx];
      if (Math.hypot(this.playerX - wp.x, this.playerZ - wp.z) < 7.2) {
        if (this.activeMission.def.kind === 'bus_route') {
          this.audio.playConductorWhistle();
        } else {
          this.audio.playPickup();
        }
        this.activeMission.waypointIdx++;
        if (this.activeMission.waypointIdx >= this.activeMission.def.waypoints.length) {
          this.completeMission();
        } else {
          const nextWp = this.activeMission.def.waypoints[this.activeMission.waypointIdx];
          this.missionBeaconPos.set(nextWp.x, 0, nextWp.z);
          this.showBanner(`STOP CLEARED: ${wp.label}`, `Next: ${nextWp.label}`, 'emerald');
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
    this.audio.playMissionPassed(true);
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

      if (v.isPolice && v.bundle.sirenRed && v.bundle.sirenBlue) {
        const active = this.wantedStars > 0;
        (v.bundle.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity =
          active && flashState ? 3.2 : 0.25;
        (v.bundle.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity =
          active && !flashState ? 3.2 : 0.25;
      }

      if (v.aiPauseTimer > 100) continue;

      // KARACHI CD-70 MOBILE & BIKE SNATCHER AI
      if (v.isSnatcher) {
        if (v.snatchCooldown > 0) v.snatchCooldown -= dt;
        const distToPlayer = Math.hypot(this.playerX - v.x, this.playerZ - v.z);

        // If player is on foot nearby and cooldown ready, swoop in to snatch mobile/cash!
        if (this.phase === 'PLAYING' && !this.playerVehicle && distToPlayer < 24 && v.snatchCooldown <= 0) {
          const desired = Math.atan2(this.playerX - v.x, this.playerZ - v.z);
          v.rotY = THREE.MathUtils.lerp(v.rotY, desired, Math.min(1, dt * 4));
          v.speed = THREE.MathUtils.damp(v.speed, 19, 3, dt);

          if (distToPlayer < 3.6) {
            v.snatchCooldown = 18;
            const stolen = Math.min(this.cash, 2500);
            this.cash -= stolen;
            this.statsDirty = true;
            this.audio.playSnatcherAlert();
            this.audio.playHorn('cd70');
            this.triggerSnatcherAlert(
              `MOBILE SNATCHED! -Rs. ${stolen.toLocaleString()} — Chase & ram the CD-70 snatcher!`,
            );
            this.showBanner(
              'MOBILE SNATCHED ON CD-70!',
              'Grab a ride or shoot the fleeing bike to recover +Rs. 12,000!',
              'crimson',
            );
            // Flee away fast after snatching!
            v.rotY += Math.PI;
          }
        } else if (this.phase === 'PLAYING' && distToPlayer < 28 && v.snatchCooldown > 0) {
          // Fleeing away from pursuing player!
          const fleeAngle = Math.atan2(v.x - this.playerX, v.z - this.playerZ);
          let diff = fleeAngle - v.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          v.rotY += Math.max(-2.8 * dt, Math.min(2.8 * dt, diff));
          v.speed = THREE.MathUtils.damp(v.speed, 21.5, 3, dt);
        } else {
          v.speed = THREE.MathUtils.damp(v.speed, 16.5, 3, dt);
        }

        const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
        const nz = v.z + Math.cos(v.rotY) * v.speed * dt;
        if (Math.abs(nx) > 130 || Math.abs(nz) > 130 || this.hitsBuilding(nx, nz, 1.2)) {
          v.rotY += Math.PI * 0.65;
        } else {
          v.x = nx;
          v.z = nz;
        }
      } else if (v.isPolice && this.wantedStars > 0 && this.phase === 'PLAYING') {
        const dx = this.playerX - v.x;
        const dz = this.playerZ - v.z;
        let desiredAngle = Math.atan2(dx, dz);

        // Steer around large buses or vehicles directly ahead so police never clip into buses!
        const fwdX = Math.sin(v.rotY);
        const fwdZ = Math.cos(v.rotY);
        for (let j = 0; j < this.vehicles.length; j++) {
          const other = this.vehicles[j];
          if (other === v || other === this.playerVehicle) continue;
          const rx = other.x - v.x;
          const rz = other.z - v.z;
          const ahead = rx * fwdX + rz * fwdZ;
          if (ahead > 0.5 && ahead < v.bundle.halfLength + other.bundle.halfLength + 6.5) {
            const lat = rx * -fwdZ + rz * fwdX;
            if (Math.abs(lat) < v.bundle.halfWidth + other.bundle.halfWidth + 1.6) {
              desiredAngle += lat >= 0 ? -0.9 : 0.9;
              break;
            }
          }
        }

        let diff = desiredAngle - v.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.rotY += Math.max(-2.8 * dt, Math.min(2.8 * dt, diff));

        const targetSpeed = 18.5 + this.wantedStars * 2.6;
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
        // STRICT KARACHI ASPHALT LANE-LOCKED AI TRAFFIC (zero cars driving on footpaths!)
        const cruiseSpeed =
          v.kind === 'jingle_truck' ||
          v.kind === 'w11_bus' ||
          v.kind === 'peoples_bus' ||
          v.kind === 'green_line'
            ? 10.2
            : v.kind === 'rickshaw' || v.kind === 'bolan'
              ? 11.8
              : v.kind === 'cd70'
                ? 15.2
                : 13.5;

        // Snap/align heading & lateral offset to asphalt lane so vehicles NEVER stray onto footpaths
        const targetRotY =
          v.aiAxis === 'z'
            ? v.aiDir === 1
              ? 0
              : Math.PI
            : v.aiDir === 1
              ? Math.PI / 2
              : -Math.PI / 2;
        let rotDiff = targetRotY - v.rotY;
        while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
        while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
        v.rotY += rotDiff * Math.min(1, dt * 8);

        const laneOffset =
          v.aiAxis === 'z' ? (v.aiDir === 1 ? -3.2 : 3.2) : v.aiDir === 1 ? 3.2 : -3.2;
        const targetLaneCoord = v.aiRoadCoord + laneOffset;
        if (v.aiAxis === 'z') {
          v.x = THREE.MathUtils.damp(v.x, targetLaneCoord, 6, dt);
        } else {
          v.z = THREE.MathUtils.damp(v.z, targetLaneCoord, 6, dt);
        }

        // 1. Check upcoming synchronized Karachi traffic signal
        const aiSignal = findUpcomingSignal(v.x, v.z, v.rotY, this.signalStates, 22);
        let mustStop = false;
        let followSpeedCap = cruiseSpeed;
        if (aiSignal) {
          if (
            aiSignal.color === 'red' &&
            aiSignal.distToCenter >= 8.8 &&
            aiSignal.distToCenter <= 16.5
          ) {
            mustStop = true;
          } else if (
            aiSignal.color === 'amber' &&
            aiSignal.distToCenter >= 11.4 &&
            aiSignal.distToCenter <= 16.5
          ) {
            mustStop = true;
          }
        }

        // 2. Check for ANY vehicle directly ahead in the same lane (stop behind stopped cars, match speed behind slower buses!)
        if (!mustStop) {
          const fwdX = Math.sin(v.rotY);
          const fwdZ = Math.cos(v.rotY);
          for (let j = 0; j < this.vehicles.length; j++) {
            const other = this.vehicles[j];
            if (other === v) continue;
            const rx = other.x - v.x;
            const rz = other.z - v.z;
            const ahead = rx * fwdX + rz * fwdZ;
            const safeStopGap = v.bundle.halfLength + other.bundle.halfLength + 4.2;
            const slowDownGap = safeStopGap + 6.5;
            if (ahead > 0.2 && ahead < slowDownGap) {
              const lateral = Math.abs(rx * -fwdZ + rz * fwdX);
              const lateralLimit = v.bundle.halfWidth + other.bundle.halfWidth + 1.1;
              if (lateral < lateralLimit) {
                if (ahead < safeStopGap || Math.abs(other.speed) < 2.2) {
                  mustStop = true;
                  break;
                } else {
                  followSpeedCap = Math.min(followSpeedCap, Math.max(0, other.speed * 0.9));
                }
              }
            }
          }
        }

        if (mustStop) {
          v.speed = Math.max(0, v.speed - 32 * dt);
          if (v.speed < 0.22) v.speed = 0;
        } else {
          v.speed = THREE.MathUtils.damp(v.speed, followSpeedCap, 3.2, dt);
        }

        if (v.speed > 0.05) {
          const nx = v.x + Math.sin(v.rotY) * v.speed * dt;
          const nz = v.z + Math.cos(v.rotY) * v.speed * dt;
          const posAlong = v.aiAxis === 'z' ? nz : nx;

          // Cleanly turn around into opposite asphalt lane at road bounds (never drive off asphalt!)
          if (posAlong * v.aiDir > 122) {
            v.aiDir = v.aiDir === 1 ? -1 : 1;
            v.rotY =
              v.aiAxis === 'z'
                ? v.aiDir === 1
                  ? 0
                  : Math.PI
                : v.aiDir === 1
                  ? Math.PI / 2
                  : -Math.PI / 2;
            const nextLane =
              v.aiAxis === 'z' ? (v.aiDir === 1 ? -3.2 : 3.2) : v.aiDir === 1 ? 3.2 : -3.2;
            if (v.aiAxis === 'z') v.x = v.aiRoadCoord + nextLane;
            else v.z = v.aiRoadCoord + nextLane;
          } else if (Math.hypot(nx, nz - 60) < 11.5) {
            // Avoid Teen Talwar monument at (0, 60): smoothly switch onto perpendicular road at (0, 60)
            if (v.aiAxis === 'z' && v.aiRoadCoord === 0) {
              v.aiAxis = 'x';
              v.aiRoadCoord = 60;
              v.aiDir = v.aiDir === 1 ? 1 : -1;
            } else if (v.aiAxis === 'x' && v.aiRoadCoord === 60) {
              v.aiAxis = 'z';
              v.aiRoadCoord = 0;
              v.aiDir = v.aiDir === 1 ? -1 : 1;
            }
          } else if (!this.hitsBuilding(nx, nz, Math.max(v.bundle.halfWidth, 1.35))) {
            v.x = nx;
            v.z = nz;
          } else {
            // If blocked by any structure, reverse direction cleanly on the same asphalt road
            v.aiDir = v.aiDir === 1 ? -1 : 1;
          }
        }
      }

      for (const w of v.bundle.wheels) {
        w.rotation.x += v.speed * dt * 1.2;
      }
      v.bundle.group.position.set(v.x, v.y, v.z);
      v.bundle.group.rotation.y = v.rotY;
    }

    // FULL RIGID-BODY OBB SEPARATION PASS: Guarantees NO two vehicles (police, buses, cars) EVER merge or overlap!
    for (let i = 0; i < this.vehicles.length; i++) {
      const a = this.vehicles[i];
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const b = this.vehicles[j];
        if (a.occupiedByPlayer || b.occupiedByPlayer) continue;
        if (this.resolveVehiclePairOBB(a, b)) {
          a.bundle.group.position.set(a.x, a.y, a.z);
          b.bundle.group.position.set(b.x, b.y, b.z);
        }
      }
    }
  }

  /**
   * 2D Separating Axis Theorem (SAT) oriented bounding-box collision resolution between two vehicles.
   * Prevents long buses, trucks, police mobiles, and cars from ever merging or clipping through each other.
   */
  private resolveVehiclePairOBB(a: VehicleEntity, b: VehicleEntity): boolean {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    const aL = a.bundle.halfLength + 0.18;
    const aW = a.bundle.halfWidth + 0.16;
    const bL = b.bundle.halfLength + 0.18;
    const bW = b.bundle.halfWidth + 0.16;

    const maxR = aL + bL + 0.6;
    if (dx * dx + dz * dz > maxR * maxR) return false;

    const aFx = Math.sin(a.rotY);
    const aFz = Math.cos(a.rotY);
    const aRx = aFz;
    const aRz = -aFx;

    const bFx = Math.sin(b.rotY);
    const bFz = Math.cos(b.rotY);
    const bRx = bFz;
    const bRz = -bFx;

    const axes: Array<[number, number]> = [
      [aFx, aFz],
      [aRx, aRz],
      [bFx, bFz],
      [bRx, bRz],
    ];

    let minOverlap = Infinity;
    let pushX = 1;
    let pushZ = 0;

    for (let k = 0; k < 4; k++) {
      const ux = axes[k][0];
      const uz = axes[k][1];
      const projCenter = dx * ux + dz * uz;
      const rA = aL * Math.abs(aFx * ux + aFz * uz) + aW * Math.abs(aRx * ux + aRz * uz);
      const rB = bL * Math.abs(bFx * ux + bFz * uz) + bW * Math.abs(bRx * ux + bRz * uz);
      const overlap = rA + rB - Math.abs(projCenter);
      if (overlap <= 0) return false;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        const sign = projCenter >= 0 ? 1 : -1;
        pushX = ux * sign;
        pushZ = uz * sign;
      }
    }

    const totalPush = minOverlap + 0.05;
    const aStatic = a.aiPauseTimer > 100 && !a.occupiedByPlayer;
    const bStatic = b.aiPauseTimer > 100 && !b.occupiedByPlayer;
    const weightA = aStatic && !bStatic ? 0 : !aStatic && bStatic ? 1 : 0.5;
    const weightB = 1 - weightA;

    const nextAx = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, a.x + pushX * totalPush * weightA));
    const nextAz = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, a.z + pushZ * totalPush * weightA));
    if (!this.hitsBuilding(nextAx, nextAz, Math.max(a.bundle.halfWidth, 1.1))) {
      a.x = nextAx;
      a.z = nextAz;
    }

    const nextBx = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, b.x - pushX * totalPush * weightB));
    const nextBz = Math.max(-WORLD_PLAY_LIMIT, Math.min(WORLD_PLAY_LIMIT, b.z - pushZ * totalPush * weightB));
    if (!this.hitsBuilding(nextBx, nextBz, Math.max(b.bundle.halfWidth, 1.1))) {
      b.x = nextBx;
      b.z = nextBz;
    }

    // Damp speeds when AI vehicles collide so they separate cleanly instead of grinding together
    if (!a.occupiedByPlayer) a.speed *= 0.45;
    if (!b.occupiedByPlayer) b.speed *= 0.45;
    return true;
  }

  private clearPedSpeech(ped: PedEntity): void {
    if (!ped.speechSprite) return;
    ped.bundle.group.remove(ped.speechSprite);
    ped.speechSprite.material.map?.dispose();
    ped.speechSprite.material.dispose();
    ped.speechSprite = null;
    ped.speechTimer = 0;
  }

  private triggerPedReaction(
    ped: PedEntity,
    category: 'gunfire' | 'vehicle' | 'horn',
    hazardX: number,
    hazardZ: number,
    speakAloud: boolean,
  ): void {
    ped.fleeFromX = hazardX;
    ped.fleeFromZ = hazardZ;

    if (category === 'gunfire') {
      ped.state = 'startled';
      ped.stateTimer = 0.45;
      ped.fleeTimer = 6.8;
    } else if (category === 'vehicle') {
      ped.state = 'startled';
      ped.stateTimer = 0.52;
      ped.fleeTimer = 3.4;
    } else {
      ped.state = 'startled';
      ped.stateTimer = 0.4;
      ped.fleeTimer = 2.0;
    }

    if (ped.voiceCooldown <= 0) {
      ped.voiceCooldown = category === 'gunfire' ? 4.5 : 3.2;
      const pool = PED_URDU_LINES[category][ped.gender];
      const chosen = pool[Math.floor(Math.random() * pool.length)];

      this.clearPedSpeech(ped);
      const sprite = createSpeechBubbleSprite(
        chosen.roman,
        category === 'gunfire' ? 'danger' : 'warn',
      );
      ped.bundle.group.add(sprite);
      ped.speechSprite = sprite;
      ped.speechTimer = 2.6;

      if (speakAloud && this.phase === 'PLAYING') {
        this.audio.playPedVoiceLine(category, chosen.roman, ped.gender, ped.voicePitch);
      }
    }
  }

  private alertPedsToHazard(
    hx: number,
    hz: number,
    radius: number,
    category: 'gunfire' | 'vehicle' | 'horn',
  ): void {
    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;
    let closestPed: PedEntity | null = null;
    let closestDist = Infinity;

    const affected: PedEntity[] = [];
    for (const ped of this.peds) {
      if (!ped.alive || ped.isRival) continue;
      const d = Math.hypot(ped.x - hx, ped.z - hz);
      if (d < radius) {
        affected.push(ped);
        const distToPlayer = Math.hypot(ped.x - px, ped.z - pz);
        if (distToPlayer < closestDist) {
          closestDist = distToPlayer;
          closestPed = ped;
        }
      }
    }

    for (const ped of affected) {
      const shouldSpeak = ped === closestPed && closestDist < 38;
      this.triggerPedReaction(ped, category, hx, hz, shouldSpeak);
    }
  }

  private isOnSidewalkPad(x: number, z: number): boolean {
    if (Math.abs(x) > 113 || Math.abs(z) > 113) return false;
    for (let i = 0; i < ROAD_COORDS.length; i++) {
      if (Math.abs(x - ROAD_COORDS[i]) < 7.8 || Math.abs(z - ROAD_COORDS[i]) < 7.8) {
        return false;
      }
    }
    return true;
  }

  private hasFastVehicleNear(x: number, z: number, radius: number): boolean {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (Math.abs(v.speed) < 3.5) continue;
      if (Math.hypot(v.x - x, v.z - z) < radius) return true;
    }
    return false;
  }

  private updatePeds(dt: number): void {
    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;

    for (const ped of this.peds) {
      if (!ped.alive) continue;

      if (ped.cornerCooldown > 0) ped.cornerCooldown -= dt;
      if (ped.voiceCooldown > 0) ped.voiceCooldown -= dt;
      if (ped.speechTimer > 0) {
        ped.speechTimer -= dt;
        if (ped.speechTimer <= 0) {
          this.clearPedSpeech(ped);
        }
      }

      // Check for speeding vehicles passing dangerously close to startle civilian pedestrians
      if (!ped.isRival && ped.state !== 'startled') {
        for (let i = 0; i < this.vehicles.length; i++) {
          const v = this.vehicles[i];
          const absSpd = Math.abs(v.speed);
          if (absSpd < 5.2) continue;
          const dx = ped.x - v.x;
          const dz = ped.z - v.z;
          const dist = Math.hypot(dx, dz);
          const triggerDist = v.bundle.halfWidth + (v.occupiedByPlayer ? 5.6 : 4.2);
          if (dist < triggerDist) {
            // Check whether vehicle is heading toward or brushing past the pedestrian
            const fwdX = Math.sin(v.rotY) * (v.speed >= 0 ? 1 : -1);
            const fwdZ = Math.cos(v.rotY) * (v.speed >= 0 ? 1 : -1);
            const ahead = dx * fwdX + dz * fwdZ;
            if (ahead > -2.5 && ahead < v.bundle.halfLength + 7.5) {
              const nearPlayer = Math.hypot(ped.x - px, ped.z - pz) < 34;
              this.triggerPedReaction(ped, 'vehicle', v.x, v.z, nearPlayer);
              break;
            }
          }
        }
      }

      let spd = ped.speed;
      let moveX = 0;
      let moveZ = 0;
      let jumpOffsetY = 0;

      if (ped.state === 'startled') {
        ped.stateTimer -= dt;
        // Startled hop & sideways evade away from the hazard
        const awayAngle = Math.atan2(ped.x - ped.fleeFromX, ped.z - ped.fleeFromZ);
        ped.rotY = awayAngle;
        spd = 3.2;
        moveX = Math.sin(awayAngle) * spd * dt;
        moveZ = Math.cos(awayAngle) * spd * dt;
        jumpOffsetY = Math.sin(Math.max(0, ped.stateTimer / 0.52) * Math.PI) * 0.34;
        if (ped.stateTimer <= 0) {
          ped.state = 'flee';
        }
      } else if (ped.state === 'flee' || ped.fleeTimer > 0) {
        ped.fleeTimer -= dt;
        const awayAngle = Math.atan2(ped.x - ped.fleeFromX, ped.z - ped.fleeFromZ);
        ped.rotY = awayAngle;
        spd = 6.2;
        moveX = Math.sin(awayAngle) * spd * dt;
        moveZ = Math.cos(awayAngle) * spd * dt;
        if (ped.fleeTimer <= 0) {
          ped.state = 'stroll';
          ped.stateTimer = 5 + Math.random() * 7;
          // Re-anchor smoothly to the nearest sidewalk edge after fleeing
          const nearestRoad = ROAD_COORDS.reduce((best, r) =>
            Math.abs((ped.walkAxis === 'z' ? ped.x : ped.z) - r) <
            Math.abs((ped.walkAxis === 'z' ? ped.x : ped.z) - best)
              ? r
              : best,
          );
          ped.roadCoord = nearestRoad;
          const rawSide: 1 | -1 = (ped.walkAxis === 'z' ? ped.x : ped.z) >= nearestRoad ? 1 : -1;
          ped.sideSign = nearestRoad <= -120 ? 1 : nearestRoad >= 120 ? -1 : rawSide;
        }
      } else if (ped.state === 'pause') {
        ped.stateTimer -= dt;
        spd = 0;
        if (ped.stateTimer <= 0) {
          ped.state = 'stroll';
          ped.stateTimer = 5 + Math.random() * 9;
        }
      } else {
        // DYNAMIC SIDEWALK STROLLING AI
        ped.stateTimer -= dt;
        if (ped.stateTimer <= 0 && this.isOnSidewalkPad(ped.x, ped.z)) {
          ped.state = 'pause';
          ped.stateTimer = 1.4 + Math.random() * 2.2;
          spd = 0;
        } else {
          const targetLane = ped.roadCoord + ped.sideSign * 9.6;
          const along = ped.walkAxis === 'z' ? ped.z : ped.x;
          const lateral = ped.walkAxis === 'z' ? ped.x : ped.z;

          // Detect approaching block corner (rCross - walkDir * 9.6)
          if (ped.cornerCooldown <= 0) {
            for (let i = 0; i < ROAD_COORDS.length; i++) {
              const rCross = ROAD_COORDS[i];
              const cornerPos = rCross - ped.walkDir * 9.6;
              if (Math.abs(along - cornerPos) < 1.05) {
                const atOuterEdge =
                  (rCross <= -120 && ped.walkDir < 0) || (rCross >= 120 && ped.walkDir > 0);
                const crosswalkX = ped.walkAxis === 'z' ? targetLane : rCross;
                const crosswalkZ = ped.walkAxis === 'z' ? rCross : targetLane;
                const unsafeCrosswalk = this.hasFastVehicleNear(crosswalkX, crosswalkZ, 13.5);

                if (atOuterEdge || unsafeCrosswalk || Math.random() < 0.65) {
                  // Turn cleanly 90 degrees onto the perpendicular sidewalk around this city block corner
                  const oldWalkDir = ped.walkDir;
                  const oldSideSign = ped.sideSign;
                  ped.walkAxis = ped.walkAxis === 'z' ? 'x' : 'z';
                  ped.roadCoord = rCross;
                  const nextSide: 1 | -1 = -oldWalkDir as 1 | -1;
                  ped.sideSign =
                    rCross <= -120 ? 1 : rCross >= 120 ? -1 : nextSide;
                  ped.walkDir = oldSideSign;
                  ped.cornerCooldown = 2.6;
                } else {
                  // Safe crosswalk: briskly continue across the intersection to the next sidewalk
                  ped.cornerCooldown = 4.2;
                }
                break;
              }
            }
          }

          // Smooth lateral correction onto the exact raised sidewalk lane
          const laneAfterTurn = ped.roadCoord + ped.sideSign * 9.6;
          const latDelta = laneAfterTurn - lateral;
          const latCorr = Math.max(-2.2, Math.min(2.2, latDelta * 2.4));
          const inCrosswalk = !this.isOnSidewalkPad(ped.x, ped.z);
          spd = inCrosswalk ? ped.speed * 1.38 : ped.speed;

          if (ped.walkAxis === 'z') {
            moveX = latCorr * dt;
            moveZ = ped.walkDir * spd * dt;
          } else {
            moveX = ped.walkDir * spd * dt;
            moveZ = latCorr * dt;
          }

          const desiredRot = Math.atan2(moveX, moveZ);
          let diff = desiredRot - ped.rotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          ped.rotY += diff * Math.min(1, dt * 8);
        }
      }

      const nx = ped.x + moveX;
      const nz = ped.z + moveZ;
      if (Math.abs(nx) > 128 || Math.abs(nz) > 128 || this.hitsBuilding(nx, nz, 0.6)) {
        ped.walkDir = (ped.walkDir * -1) as 1 | -1;
        ped.rotY += Math.PI;
      } else {
        ped.x = nx;
        ped.z = nz;
      }

      if (spd > 0.2) {
        ped.walkPhase += dt * spd * 2.5;
      }

      const swing = spd > 0.2 ? Math.sin(ped.walkPhase) * (ped.state === 'flee' ? 0.78 : 0.52) : 0;
      ped.bundle.leftLeg.rotation.x = swing;
      ped.bundle.rightLeg.rotation.x = -swing;

      if (ped.state === 'startled') {
        // Hands thrown up in alarm!
        ped.bundle.leftArm.rotation.x = -2.45;
        ped.bundle.rightArm.rotation.x = -2.45;
      } else if (ped.state === 'flee') {
        // Frantic arms-pumping sprint
        ped.bundle.leftArm.rotation.x = -1.15 - swing * 0.7;
        ped.bundle.rightArm.rotation.x = -1.15 + swing * 0.7;
      } else {
        ped.bundle.leftArm.rotation.x = -swing * 0.55;
        ped.bundle.rightArm.rotation.x = swing * 0.55;
      }

      const groundY = this.isOnSidewalkPad(ped.x, ped.z) ? 0.18 : 0.04;
      ped.bundle.group.position.set(ped.x, groundY + jumpOffsetY, ped.z);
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

    const isBigBus =
      this.playerVehicle &&
      (this.playerVehicle.kind === 'jingle_truck' ||
        this.playerVehicle.kind === 'w11_bus' ||
        this.playerVehicle.kind === 'peoples_bus' ||
        this.playerVehicle.kind === 'green_line');

    if (this.cameraMode === 'topdown') {
      const alt = this.playerVehicle ? 34 + speed * 0.35 : 26;
      _camDesired.set(px, alt, pz + 10);
      _lookDesired.set(px, 0, pz);
    } else if (this.cameraMode === 'hood') {
      const h = isBigBus ? 2.55 : this.playerVehicle ? 1.85 : 1.78;
      _camDesired.set(px + Math.sin(rotY) * 0.8, py + h, pz + Math.cos(rotY) * 0.8);
      _lookDesired.set(px + Math.sin(rotY) * 26, py + 1.4, pz + Math.cos(rotY) * 26);
    } else {
      const dist = this.playerVehicle ? (isBigBus ? 13.2 : 9.4) : 6.6;
      const height = this.playerVehicle ? (isBigBus ? 5.8 : 4.2) : 3.4;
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
    const start = new THREE.Vector3(x1, y1, z1);
    const end = new THREE.Vector3(x2, y2, z2);
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;

    // Bold glowing 3D bullet tracer streak (clearly visible across desktop & mobile screens)
    const geo = new THREE.BoxGeometry(0.065, 0.065, dist);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.16, maxLife: 0.16 });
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
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (tr.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, tr.life / tr.maxLife);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.1, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const ratio = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(0.35 + ratio * 0.85);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = ratio * 0.85;
    }
  }

  private showBanner(text: string, subtext: string, tone: 'gold' | 'emerald' | 'crimson'): void {
    this.bannerText = text;
    this.bannerSubtext = subtext;
    this.bannerTone = tone;
    this.bannerTimer = 4.4;
  }

  private emitHUD(): void {
    let nearVehiclePrompt: string | null = null;
    if (!this.playerVehicle && this.phase === 'PLAYING') {
      for (const v of this.vehicles) {
        if (v.isSnatcher) continue;
        if (this.getDistanceToVehicleOBB(this.playerX, this.playerZ, v) < 2.8) {
          nearVehiclePrompt = `Press F to drive ${VEHICLE_LABELS[v.kind]}`;
          break;
        }
      }
    }

    const blips: MinimapBlip[] = [
      { x: this.city.workshopPos.x, z: this.city.workshopPos.z, kind: 'workshop' },
      { x: this.missionBeaconPos.x, z: this.missionBeaconPos.z, kind: 'mission' },
    ];

    const px = this.playerVehicle ? this.playerVehicle.x : this.playerX;
    const pz = this.playerVehicle ? this.playerVehicle.z : this.playerZ;

    for (const v of this.vehicles) {
      if (v.occupiedByPlayer) continue;
      if (v.isPolice) {
        blips.push({ x: v.x, z: v.z, kind: 'police', rotY: v.rotY });
      } else if (v.isSnatcher) {
        blips.push({ x: v.x, z: v.z, kind: 'snatcher', rotY: v.rotY });
      } else if (Math.hypot(v.x - px, v.z - pz) < 135) {
        const isLarge =
          v.kind === 'w11_bus' ||
          v.kind === 'peoples_bus' ||
          v.kind === 'green_line' ||
          v.kind === 'jingle_truck';
        blips.push({
          x: v.x,
          z: v.z,
          kind: 'vehicle',
          color: v.color,
          rotY: v.rotY,
          isLarge,
        });
      }
    }

    for (const ped of this.peds) {
      if (!ped.alive || !ped.isRival) continue;
      blips.push({ x: ped.x, z: ped.z, kind: 'target' });
    }

    for (const vis of this.remoteVisuals.values()) {
      blips.push({
        x: vis.root.position.x,
        z: vis.root.position.z,
        kind: 'remote',
        color: '#38bdf8',
      });
    }

    let missionHud: ActiveMissionHUD | null = null;
    if (this.activeMission) {
      const def = this.activeMission.def;
      let objective = def.objectiveHint;
      let progressText = '';
      if ((def.kind === 'checkpoint' || def.kind === 'bus_route') && def.waypoints) {
        const nextWp = def.waypoints[this.activeMission.waypointIdx];
        objective = nextWp ? `Head to ${nextWp.label}` : def.objectiveHint;
        progressText = `${this.activeMission.waypointIdx}/${def.waypoints.length} Stops`;
      } else if (def.kind === 'snatcher_chase') {
        progressText = `${this.activeMission.targetsTotal - this.activeMission.targetsLeft}/${this.activeMission.targetsTotal} Snatchers Stopped`;
      } else {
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
      selectedZoneId: this.selectedZoneId,
      nearVehiclePrompt,
      activeMission: missionHud,
      snatcherAlert: this.snatcherAlert,
      snatchersStopped: this.snatchersStopped,
      trafficSignal: this.playerVehicle ? this.currentPlayerSignal : null,
      signalDots: this.signalStates.map((s) => ({
        x: s.x,
        z: s.z,
        ns: s.ns,
        ew: s.ew,
      })),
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
    this.cancelScheduledFrame();
    for (const ped of this.peds) {
      this.clearPedSpeech(ped);
    }

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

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
