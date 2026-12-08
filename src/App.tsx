import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHUD } from './components/GameHUD';
import { LeaderboardModal } from './components/LeaderboardModal';
import { TitleOverlay } from './components/TitleOverlay';
import { auth, signInWithGoogle, signOutPlayer } from './firebase';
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
  RadioStation,
  RoomSummary,
  TimeOfDay,
  VehicleKind,
} from './types/game';

const DEFAULT_ROOMS: RoomSummary[] = [
  { id: 'karachi-central', label: 'Karachi Central (Saddar & Clifton)', playerCount: 0 },
  { id: 'seaview-drift', label: 'Clifton Seaview Drift Club', playerCount: 0 },
  { id: 'hyderabad-hwy', label: 'Indus Highway Free Roam', playerCount: 0 },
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
  nearVehiclePrompt: null,
  activeMission: null,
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
  const [radio, setRadio] = useState<RadioStation>('off');
  const [muted, setMuted] = useState(false);

  const [callsign, setCallsign] = useState<string>(() => {
    return localStorage.getItem('vb_callsign') || 'SindhRider';
  });
  const [accentColor, setAccentColor] = useState<string>(() => {
    return localStorage.getItem('vb_accent') || '#059669';
  });
  const [roomId, setRoomId] = useState<string>('karachi-central');
  const [rooms, setRooms] = useState<RoomSummary[]>(DEFAULT_ROOMS);
  const [wsConnected, setWsConnected] = useState(false);
  const [onlineCount, setOnlineCount] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);

  // Firebase Auth & Leaderboard state
  const [user, setUser] = useState<User | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardEntries, setLeaderboardEntries] = useState<PlayerProfileRecord[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  const callsignRef = useRef(callsign);
  const accentRef = useRef(accentColor);
  callsignRef.current = callsign;
  accentRef.current = accentColor;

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

  // Mount Three.js 3D Engine + Live WebSocket Multiplayer Client once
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
      onRemoteHorn: (kind) => {
        engineRef.current?.playRemoteHorn(kind);
      },
    });
    mpRef.current = mp;

    const engine = new ViceBayEngine(
      container,
      {
        onHUDUpdate: (snapshot) => setHud(snapshot),
        onStatsCommit: (stats) => {
          if (auth.currentUser?.emailVerified) {
            void saveMyProfile({
              callsign: sanitizeCallsignInput(callsignRef.current),
              accentColor: sanitizeAccentColor(accentRef.current),
              cash: stats.cash,
              missionsCompleted: stats.missionsCompleted,
              takedowns: stats.takedowns,
              highestWanted: stats.highestWanted,
              isPublic: true,
            }).catch(() => {
              // surfaced via handleFirestoreError logs
            });
          }
        },
        onMultiplayerStateEmit: (payload) => {
          mp.sendState(payload);
        },
        onMultiplayerShotEmit: (x, y, z, dx, dz, weapon) => {
          mp.sendShot(x, y, z, dx, dz, weapon);
        },
        onMultiplayerHornEmit: () => {
          mp.sendHorn();
        },
      },
      { accentColor: accentRef.current },
    );
    engineRef.current = engine;

    mp.connect(roomId, callsignRef.current, accentRef.current, INITIAL_HUD.cash);

    return () => {
      mp.dispose();
      mpRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Firebase Auth listener & Cloud Profile Hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) return;
      try {
        const saved = await loadMyProfile(nextUser.uid);
        if (saved) {
          setCallsign(saved.callsign);
          setAccentColor(saved.accentColor);
          localStorage.setItem('vb_callsign', saved.callsign);
          localStorage.setItem('vb_accent', saved.accentColor);
          engineRef.current?.applyCloudProfile(saved);
          mpRef.current?.updateProfile(saved.callsign, saved.accentColor);
        } else if (nextUser.emailVerified) {
          const initialName = sanitizeCallsignInput(
            nextUser.displayName?.split(' ')[0] || callsignRef.current,
          );
          setCallsign(initialName);
          await saveMyProfile({
            callsign: initialName,
            accentColor: sanitizeAccentColor(accentRef.current),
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
    });
    return unsub;
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    if (!auth.currentUser) {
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
    try {
      await signInWithGoogle();
      if (leaderboardOpen) {
        await refreshLeaderboard();
      }
    } catch {
      // user closed popup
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
    <div className="relative h-full w-full overflow-hidden bg-[#0b0d14]">
      {/* Isolated WebGL Canvas Container (never re-mounted on React HUD updates) */}
      <div ref={mountRef} className="h-full w-full" />

      {hud.phase === 'TITLE' ? (
        <TitleOverlay
          callsign={callsign}
          onCallsignChange={handleCallsignChange}
          accentColor={accentColor}
          onAccentColorChange={handleAccentChange}
          roomId={roomId}
          onRoomChange={handleRoomChange}
          rooms={rooms}
          userEmail={user?.email ?? null}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onOpenLeaderboard={handleOpenLeaderboard}
          onStartGame={() => engineRef.current?.startGame()}
          wsConnected={wsConnected}
          onlineCount={onlineCount}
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
          roomId={roomId}
          onlineCount={onlineCount}
          chatMessages={chatMessages}
          onSendChat={(text) => mpRef.current?.sendChat(text)}
          onChatFocusChange={(focused) => engineRef.current?.setChatFocused(focused)}
        />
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
