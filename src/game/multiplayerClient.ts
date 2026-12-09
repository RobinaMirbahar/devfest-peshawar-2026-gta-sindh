import type { ChatMessageItem, RemotePlayer, VehicleKind, WeaponId } from '../types/game';

export interface MultiplayerCallbacks {
  onConnectionChange: (connected: boolean, selfId: string | null, roomId: string) => void;
  onPlayersSync: (players: RemotePlayer[]) => void;
  onChatHistory: (messages: ChatMessageItem[]) => void;
  onChatMessage: (message: ChatMessageItem) => void;
  onRemoteShot: (data: {
    shooterId: string;
    x: number;
    y: number;
    z: number;
    dx: number;
    dz: number;
    weapon: WeaponId;
  }) => void;
  onDamagedByPlayer: (attackerName: string, amount: number) => void;
  onRemoteHorn: (vehicleKind: VehicleKind | null, x?: number, z?: number) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private disposed = false;
  private enabled = false;

  private selfId: string | null = null;
  private accountUid: string | null = null;
  private roomId = 'karachi-central';
  private callsign = 'SindhDriver';
  private accentColor = '#10b981';
  private cash = 25000;

  private playersMap = new Map<string, RemotePlayer>();
  private callbacks: MultiplayerCallbacks;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(
    accountUid: string,
    roomId: string,
    callsign: string,
    accentColor: string,
    cash: number,
  ): void {
    if (!accountUid) return;
    this.enabled = true;
    this.accountUid = accountUid;
    this.roomId = roomId;
    this.callsign = callsign;
    this.accentColor = accentColor;
    this.cash = cash;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendJoin();
      return;
    }

    this.openSocket();
  }

  public disconnect(): void {
    this.enabled = false;
    this.accountUid = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.playersMap.clear();
    this.callbacks.onPlayersSync([]);
    this.callbacks.onConnectionChange(false, null, this.roomId);
  }

  public updateProfile(callsign: string, accentColor: string): void {
    this.callsign = callsign;
    this.accentColor = accentColor;
    if (!this.enabled) return;
    this.send({ type: 'player:profile', callsign, accentColor });
  }

  public switchRoom(roomId: string): void {
    this.roomId = roomId;
    this.playersMap.clear();
    this.callbacks.onPlayersSync([]);
    if (!this.enabled || !this.accountUid) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendJoin();
    } else {
      this.openSocket();
    }
  }

  public sendState(payload: {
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
  }): void {
    this.cash = payload.cash;
    if (!this.enabled) return;
    this.send({ type: 'player:state', ...payload });
  }

  public sendShot(x: number, y: number, z: number, dx: number, dz: number, weapon: WeaponId): void {
    if (!this.enabled) return;
    this.send({ type: 'player:shot', x, y, z, dx, dz, weapon });
  }

  public sendHorn(vehicleKind: VehicleKind | null = null): void {
    if (!this.enabled) return;
    this.send({ type: 'player:horn', vehicleKind });
  }

  public sendChat(text: string): void {
    if (!this.enabled) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    this.send({ type: 'chat:send', text: trimmed.slice(0, 140) });
  }

  private openSocket(): void {
    if (this.disposed || !this.enabled || !this.accountUid) return;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.sendJoin();
    };

    ws.onmessage = (event) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'room:init') {
        this.selfId = String(msg.selfId ?? '');
        const list = Array.isArray(msg.players) ? (msg.players as RemotePlayer[]) : [];
        this.playersMap.clear();
        for (const p of list) {
          if (p.id !== this.selfId) {
            this.playersMap.set(p.id, p);
          }
        }
        this.callbacks.onConnectionChange(true, this.selfId, String(msg.roomId ?? this.roomId));
        this.callbacks.onPlayersSync(Array.from(this.playersMap.values()));
        if (Array.isArray(msg.chat)) {
          this.callbacks.onChatHistory(msg.chat as ChatMessageItem[]);
        }
        return;
      }

      if (msg.type === 'player:joined' && msg.player) {
        const p = msg.player as RemotePlayer;
        if (p.id && p.id !== this.selfId) {
          this.playersMap.set(p.id, p);
          this.callbacks.onPlayersSync(Array.from(this.playersMap.values()));
        }
        return;
      }

      if (msg.type === 'player:left' && typeof msg.id === 'string') {
        if (this.playersMap.delete(msg.id)) {
          this.callbacks.onPlayersSync(Array.from(this.playersMap.values()));
        }
        return;
      }

      if (msg.type === 'world:snapshot' && Array.isArray(msg.players)) {
        const nextIds = new Set<string>();
        for (const p of msg.players as RemotePlayer[]) {
          if (p.id === this.selfId) continue;
          nextIds.add(p.id);
          this.playersMap.set(p.id, p);
        }
        for (const existingId of Array.from(this.playersMap.keys())) {
          if (!nextIds.has(existingId)) {
            this.playersMap.delete(existingId);
          }
        }
        this.callbacks.onPlayersSync(Array.from(this.playersMap.values()));
        return;
      }

      if (msg.type === 'chat:message' && msg.message) {
        this.callbacks.onChatMessage(msg.message as ChatMessageItem);
        return;
      }

      if (msg.type === 'player:shot') {
        this.callbacks.onRemoteShot({
          shooterId: String(msg.shooterId ?? ''),
          x: Number(msg.x ?? 0),
          y: Number(msg.y ?? 1.3),
          z: Number(msg.z ?? 0),
          dx: Number(msg.dx ?? 0),
          dz: Number(msg.dz ?? 1),
          weapon: (msg.weapon as WeaponId) || 'pistol',
        });
        return;
      }

      if (msg.type === 'player:damaged') {
        this.callbacks.onDamagedByPlayer(
          String(msg.attackerName ?? 'Rival'),
          Number(msg.amount ?? 12),
        );
        return;
      }

      if (msg.type === 'player:horn') {
        this.callbacks.onRemoteHorn(
          (msg.vehicleKind as VehicleKind) || null,
          typeof msg.x === 'number' ? msg.x : undefined,
          typeof msg.z === 'number' ? msg.z : undefined,
        );
      }
    };

    ws.onclose = (ev) => {
      this.callbacks.onConnectionChange(false, this.selfId, this.roomId);
      // Do not auto-reconnect if evicted by newer login on same account or signed out
      if (ev.code === 4001 || !this.enabled || this.disposed) return;
      if (this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.openSocket();
        }, 2000);
      }
    };

    ws.onerror = () => {
      // handled by onclose
    };
  }

  private sendJoin(): void {
    if (!this.accountUid) return;
    this.send({
      type: 'player:join',
      accountUid: this.accountUid,
      roomId: this.roomId,
      callsign: this.callsign,
      accentColor: this.accentColor,
      cash: this.cash,
    });
  }

  private send(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.disconnect();
  }
}
