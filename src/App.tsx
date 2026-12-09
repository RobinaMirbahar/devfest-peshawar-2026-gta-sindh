import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHUD } from './components/GameHUD';
import { KarachiGoogleMap } from './components/KarachiGoogleMap';
import { LeaderboardModal } from './components/LeaderboardModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  auth,
  completeRedirectSignIn,
  setFirestoreOnlineMode,
  signInWithGoogle,
  signOutPlayer,
} from './firebase';
import { MultiplayerClient } from './game/multiplayerClient';
import { ViceBayEngine } from './game/ViceBayEngine';
import {
  fetchLeaderboard,
  loadMyProfile,
  sanitizeAccentColor,
  sanitizeCallsignInput,
  saveMyProfile,
  type PlayerProfileRecord,
} from './services/profileService';
import type {
  CameraMode,
  ChatMessageItem,
  GameHUDSnapshot,
  KarachiZoneId,
  RadioStation,
  RoomSummary,
  TimeOfDay,
  VehicleKind,
} from './types/game';

const DEFAULT_ROOMS: RoomSummary[] = [
  { id: 'karachi-central', label: 'Sindh · Karachi Central (Saddar & Clifton)', playerCount: 0 },
  { id: 'peshawar-khyber', label: 'Peshawar · Qissa Khwani & Bab-e-Khyber', playerCount: 0 },
  { id: 'sindh-peshawar-gt', label: 'Sindh & Peshawar GT Road Free Roam', playerCount: 0 },
  { id: 'seaview-drift', label: 'Clifton Seaview Drift Club', playerCount: 0 },
];

const INITIAL_HUD: GameHUDSnapshot = {
  phase: 'TITLE',
  cash: 25000,
  health: 100,
  armor: 50,
  wantedStars: 0,
  weapon: 'pistol',
  ammo: 999,
  inVehicle: false,
  vehicleName: 'On Foot',
  vehicleHealth: 100,
  speedKmh: 0,
  district: 'Shahrah-e-Faisal',
  selectedZoneId: 'whole_karachi',
  nearVehiclePrompt: null,
  activeMission: null,
  snatcherAlert: null,
  snatchersStopped: 0,
  trafficSignal: null,
  signalDots: [],
  bannerText: null,
  bannerSubtext: null,
  bannerTone: 'gold',
  missionsCompleted: 0,
  takedowns: 0,
  highestWanted: 0,
  playerX: 6,
  playerZ: 10,
  playerRotY: Math.PI,
  blips: [],
};

function ViceBayApp() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ViceBayEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);

  const [hud, setHud] = useState<GameHUDSnapshot>(INITIAL_HUD);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('golden');
  const [radio, setRadio] = useState<RadioStation>('sindh_beats');
  const [muted, setMuted] = useState(false);

  const [selectedZoneId, setSelectedZoneId] = useState<KarachiZoneId>('whole_karachi');
  const [karachiMapOpen, setKarachiMapOpen] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [callsign, setCallsign] = useState<string>(() => {
    return localStorage.getItem('vb_callsign') || 'SindhRider';
  });
  const [accentColor, setAccentColor] = useState<string>(() => {
    return localStorage.getItem('vb_accent') || '#059669';
  });
  const [roomId, setRoomId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('room');
      if (param && DEFAULT_ROOMS.some((r) => r.id === param)) {
        return param;
      }
    }
    return 'karachi-central';
  });
  const [rooms, setRooms] = useState<RoomSummary[]>(DEFAULT_ROOMS);
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);

  // Firebase Auth, Solo Offline mode & Leaderboard state
  const [user, setUser] = useState<User | null>(null);
  const [soloOffline, setSoloOffline] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<PlayerProfileRecord[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const callsignRef = useRef(callsign);
  const accentRef = useRef(accentColor);
  const roomIdRef = useRef(roomId);
  const soloOfflineRef = useRef(soloOffline);
  callsignRef.current = callsign;
  accentRef.current = accentColor;
  roomIdRef.current = roomId;
  soloOfflineRef.current = soloOffline;

  // Demo-key quota banner listener
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Pause heavy 3D rendering whenever Google Maps or Leaderboard modal is open
  useEffect(() => {
    engineRef.current?.setRenderPaused(karachiMapOpen || leaderboardOpen);
  }, [karachiMapOpen, leaderboardOpen]);

  // Poll live multiplayer room player counts on Title Screen
  useEffect(() => {
    let active = true;
    const loadRooms = async () => {
      try {
        const res = await fetch('/api/rooms');
        if (!res.ok) return;
        const data = (await res.json()) as { rooms?: RoomSummary[] };
        if (active && Array.isArray(data.rooms) && data.rooms.length > 0) {
          setRooms(data.rooms);
        }
      } catch {
        // ignore transient network error
      }
    };
    void loadRooms();
    const timer = window.setInterval(() => {
      if (hud.phase === 'TITLE') void loadRooms();
    }, 6000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [hud.phase]);

  // Mount Three.js 3D Engine + Multiplayer Client shell once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const mp = new MultiplayerClient({
      onConnectionChange: (connected) => {
        setWsConnected(connected);
      },
      onPlayersSync: (players) => {
        setOnlineCount(players.length);
        engineRef.current?.syncRemotePlayers(players);
      },
      onChatHistory: (messages) => {
        setChatMessages(messages);
      },
      onChatMessage: (message) => {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev.slice(-29), message];
        });
      },
      onRemoteShot: (data) => {
        engineRef.current?.spawnRemoteShot(
          data.x,
          data.y,
          data.z,
          data.dx,
          data.dz,
          data.weapon,
        );
      },
      onDamagedByPlayer: (attackerName, amount) => {
        engineRef.current?.applyRemoteDamage(attackerName, amount);
      },
      onRemoteHorn: (kind, x, z) => {
        engineRef.current?.playRemoteHorn(kind, x, z);
      },
    });
    mpRef.current = mp;

    const engine = new ViceBayEngine(
      container,
      {
        onHUDUpdate: (snapshot) => setHud(snapshot),
        onStatsCommit: (stats) => {
          if (!soloOfflineRef.current && auth.currentUser?.emailVerified) {
            void saveMyProfile({
              callsign: sanitizeCallsignInput(callsignRef.current),
              accentColor: sanitizeAccentColor(accentRef.current),
              cash: stats.cash,
              missionsCompleted: stats.missionsCompleted,
              takedowns: stats.takedowns,
              highestWanted: stats.highestWanted,
              isPublic: true,
            }).catch(() => {
              // logged in profileService
            });
          }
        },
        onMultiplayerStateEmit: (payload) => {
          mp.sendState(payload);
        },
        onMultiplayerShotEmit: (x, y, z, dx, dz, weapon) => {
          mp.sendShot(x, y, z, dx, dz, weapon);
        },
        onMultiplayerHornEmit: (vehicleKind) => {
          mp.sendHorn(vehicleKind);
        },
      },
      { accentColor: accentRef.current },
    );
    engineRef.current = engine;

    return () => {
      mp.dispose();
      mpRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Firebase Auth listener: skip Firestore listeners/network completely when in Solo Offline mode
  useEffect(() => {
    void completeRedirectSignIn();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setAuthNotice(null);
        setSoloOffline(false);
        soloOfflineRef.current = false;
      }
      if (!nextUser || soloOfflineRef.current) {
        mpRef.current?.disconnect();
        setChatMessages([]);
        setOnlineCount(0);
        void setFirestoreOnlineMode(false);
        return;
      }

      await setFirestoreOnlineMode(true);

      let activeCallsign = callsignRef.current;
      let activeAccent = accentRef.current;
      let activeCash = INITIAL_HUD.cash;

      try {
        const saved = await loadMyProfile(nextUser.uid);
        if (saved) {
          activeCallsign = saved.callsign;
          activeAccent = saved.accentColor;
          activeCash = saved.cash;
          setCallsign(saved.callsign);
          setAccentColor(saved.accentColor);
          localStorage.setItem('vb_callsign', saved.callsign);
          localStorage.setItem('vb_accent', saved.accentColor);
          engineRef.current?.applyCloudProfile(saved);
        } else if (nextUser.emailVerified) {
          activeCallsign = sanitizeCallsignInput(
            nextUser.displayName?.split(' ')[0] || callsignRef.current,
          );
          setCallsign(activeCallsign);
          localStorage.setItem('vb_callsign', activeCallsign);
          await saveMyProfile({
            callsign: activeCallsign,
            accentColor: sanitizeAccentColor(activeAccent),
            cash: INITIAL_HUD.cash,
            missionsCompleted: 0,
            takedowns: 0,
            highestWanted: 0,
            isPublic: true,
          });
        }
      } catch {
        // logged in profileService
      }

      mpRef.current?.connect(
        nextUser.uid,
        roomIdRef.current,
        sanitizeCallsignInput(activeCallsign),
        sanitizeAccentColor(activeAccent),
        activeCash,
      );
    });
    return unsub;
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    if (soloOfflineRef.current || !auth.currentUser) {
      setLeaderboardEntries([]);
      return;
    }
    setLeaderboardLoading(true);
    try {
      const list = await fetchLeaderboard();
      setLeaderboardEntries(list);
    } catch {
      setLeaderboardEntries([]);
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  const handleOpenLeaderboard = () => {
    setLeaderboardOpen(true);
    void refreshLeaderboard();
  };

  const handleSignIn = async () => {
    setAuthNotice(null);
    const outcome = await signInWithGoogle();
    if (outcome.status === 'signed_in') {
      if (leaderboardOpen) {
        await refreshLeaderboard();
      }
    } else if (outcome.status === 'blocked' && outcome.message) {
      setAuthNotice(outcome.message);
    }
  };

  const handleSignOut = async () => {
    await signOutPlayer();
    setLeaderboardEntries([]);
  };

  const handleCallsignChange = (val: string) => {
    setCallsign(val);
    localStorage.setItem('vb_callsign', val);
    mpRef.current?.updateProfile(sanitizeCallsignInput(val), accentColor);
  };

  const handleAccentChange = (hex: string) => {
    setAccentColor(hex);
    localStorage.setItem('vb_accent', hex);
    mpRef.current?.updateProfile(sanitizeCallsignInput(callsign), hex);
  };

  const handleRoomChange = (nextRoom: string) => {
    setRoomId(nextRoom);
    setChatMessages([]);
    mpRef.current?.switchRoom(nextRoom);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('room', nextRoom);
        window.history.replaceState({}, '', url.toString());
      } catch {
        // ignore history API errors in restricted frames
      }
    }
  };

  const handleSelectZone = (zoneId: KarachiZoneId) => {
    setSelectedZoneId(zoneId);
    engineRef.current?.selectKarachiZone(zoneId);
  };

  const handleDeployAtZone = (zoneId: KarachiZoneId, customLandmark?: string) => {
    setSelectedZoneId(zoneId);
    engineRef.current?.selectKarachiZone(zoneId, customLandmark);
    setKarachiMapOpen(false);
    if (hud.phase === 'TITLE') {
      engineRef.current?.startGame(zoneId);
    }
  };

  const handleCameraChange = (mode: CameraMode) => {
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
  };

  const handleTimeOfDayChange = (tod: TimeOfDay) => {
    setTimeOfDay(tod);
    engineRef.current?.setTimeOfDay(tod);
  };

  const handleRadioChange = (station: RadioStation) => {
    setRadio(station);
    engineRef.current?.setRadioStation(station);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.setMuted(next);
  };

  const handleSpawnRide = (kind: VehicleKind) => {
    engineRef.current?.spawnPersonalRide(kind);
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#0b0d14] select-none">
      {/* Demo-Key Google Maps Quota Banner */}
      {quotaExceeded && (
        <div className="fixed left-0 right-0 top-0 z-50 border-b border-amber-400/40 bg-amber-950/95 px-4 py-2 text-center text-xs font-medium text-amber-200 shadow-lg">
          This preview uses a shared Google Maps demo key whose daily quota has been reached.
          Connect your own Google Cloud project in AI Studio&apos;s Google Maps settings to restore
          live maps.
        </div>
      )}

      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        className="h-full w-full select-none"
        style={{ touchAction: 'none', WebkitUserSelect: 'none', userSelect: 'none' }}
      />

      {hud.phase === 'TITLE' ? (
        <TitleOverlay
          callsign={callsign}
          onCallsignChange={handleCallsignChange}
          accentColor={accentColor}
          onAccentColorChange={handleAccentChange}
          roomId={roomId}
          onRoomChange={handleRoomChange}
          rooms={rooms}
          selectedZoneId={selectedZoneId}
          onSelectZone={handleSelectZone}
          onDeployAtZone={handleDeployAtZone}
          userEmail={user?.email ?? null}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onOpenLeaderboard={handleOpenLeaderboard}
          onStartMultiplayer={() => {
            setSoloOffline(false);
            soloOfflineRef.current = false;
            engineRef.current?.startGame(selectedZoneId);
          }}
          onStartSolo={() => {
            setSoloOffline(true);
            soloOfflineRef.current = true;
            mpRef.current?.disconnect();
            void setFirestoreOnlineMode(false);
            engineRef.current?.startGame(selectedZoneId);
          }}
          wsConnected={wsConnected}
          onlineCount={onlineCount}
          authNotice={authNotice}
        />
      ) : (
        <GameHUD
          hud={hud}
          cameraMode={cameraMode}
          onCameraChange={handleCameraChange}
          timeOfDay={timeOfDay}
          onTimeOfDayChange={handleTimeOfDayChange}
          radio={radio}
          onRadioChange={handleRadioChange}
          muted={muted}
          onToggleMute={handleToggleMute}
          onStartMission={() => engineRef.current?.startNextMission()}
          onSpawnRide={handleSpawnRide}
          onRespawn={() => engineRef.current?.respawnPlayer()}
          onOpenLeaderboard={handleOpenLeaderboard}
          onOpenKarachiMap={() => {
            setKarachiMapOpen(true);
            engineRef.current?.setChatFocused(true);
          }}
          userEmail={user?.email ?? null}
          onSignIn={handleSignIn}
          roomId={roomId}
          onlineCount={onlineCount}
          chatMessages={chatMessages}
          onSendChat={(text) => mpRef.current?.sendChat(text)}
          onChatFocusChange={(focused) => engineRef.current?.setChatFocused(focused)}
          onVirtualKey={(code, pressed) => engineRef.current?.setVirtualKey(code, pressed)}
          onVirtualShoot={(pressed) => engineRef.current?.setVirtualShooting(pressed)}
          onToggleVehicle={() => engineRef.current?.triggerVehicleEntry()}
          onHorn={() => engineRef.current?.triggerHorn()}
          onCycleWeapon={() => engineRef.current?.cycleWeapon()}
        />
      )}

      {/* In-Game Sindh & Peshawar Google Maps / Earth Sector Switcher Modal */}
      {karachiMapOpen && hud.phase === 'PLAYING' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-6">
          <div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0c101b] p-4 shadow-2xl sm:p-6">
            <KarachiGoogleMap
              selectedZoneId={selectedZoneId}
              playerX={hud.playerX}
              playerZ={hud.playerZ}
              onSelectZone={handleSelectZone}
              onDeployAtZone={(zoneId, landmark) => {
                engineRef.current?.setChatFocused(false);
                handleDeployAtZone(zoneId, landmark);
              }}
              onClose={() => {
                setKarachiMapOpen(false);
                engineRef.current?.setChatFocused(false);
              }}
            />
          </div>
        </div>
      )}

      <LeaderboardModal
        open={leaderboardOpen}
        onClose={() => setLeaderboardOpen(false)}
        entries={leaderboardEntries}
        loading={leaderboardLoading}
        signedIn={Boolean(user)}
        onSignIn={handleSignIn}
        currentUid={user?.uid}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ViceBayApp />
    </ErrorBoundary>
  );
}
