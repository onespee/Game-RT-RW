import { DurableObject } from 'cloudflare:workers';
import {
  ALLOWED_KINDS,
  ALLOWED_ROAD_KINDS,
  ChatMessage,
  DEFAULT_DINOYO_CENTER,
  DEFAULT_FACILITY_LEVELS,
  DEFAULT_ROOM_CODE,
  DurableObjectStateLike,
  DurableObjectWebSocketLike,
  Env,
  PeerPlayer,
  RoomData,
  RoomLocalAnnouncement,
  STARTER_MAX_AREA_M2,
  EXPANDED_AREA_UNLOCK_BUILDINGS,
  StoredCustomBuilding,
  StoredCustomRoad,
  arePointsInsideBoundary,
  canDeleteCustomBuilding,
  canManageRoom,
  computeBoundaryAreaM2,
  getBuildingCommission,
  getMaxAreaForBuildings,
  getRoadCommission,
  isPointInsideBoundary,
  jsonError,
  jsonResponse,
  randomHex,
  readJsonBody,
  sanitizeActorId,
  sanitizeAppearance,
  sanitizeBillboardImageUrl,
  sanitizeBoundary,
  sanitizeBridgeStyle,
  sanitizeFacilityLevels,
  sanitizeHexColor,
  sanitizeName,
  sanitizeRoadStyle,
  sanitizeRoadWidths,
  sanitizeRole,
  sanitizeRoomCode,
} from './shared';

type LiveInvite = {
  inviteId: string;
  game: 'karambol' | 'catur';
  fromId: string;
  fromName: string;
  toId: string;
  createdAt: number;
};

type LiveMatch = {
  matchId: string;
  game: 'karambol' | 'catur';
  players: [{ id: string; name: string }, { id: string; name: string }];
  startedAt: number;
};

const INVITE_TTL_MS = 2 * 60 * 1000;
const MATCH_TTL_MS = 2 * 60 * 60 * 1000;

export class RoomDO extends DurableObject {
  declare ctx: DurableObjectStateLike;
  declare env: Env;

  constructor(ctx: DurableObjectStateLike, env: Env) {
    super(ctx, env);
    this.initSchema();
  }

  private initSchema() {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS invites (
        invite_id TEXT PRIMARY KEY,
        game TEXT NOT NULL,
        from_id TEXT NOT NULL,
        from_name TEXT NOT NULL,
        to_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS matches (
        match_id TEXT PRIMARY KEY,
        game TEXT NOT NULL,
        p0_id TEXT NOT NULL,
        p0_name TEXT NOT NULL,
        p1_id TEXT NOT NULL,
        p1_name TEXT NOT NULL,
        started_at INTEGER NOT NULL
      );
    `);
  }

  private getKv(key: string): string | null {
    const rows = this.ctx.storage.sql
      .exec<{ value: string }>('SELECT value FROM kv WHERE key = ?', key)
      .toArray();
    return rows.length > 0 ? rows[0].value : null;
  }

  private setKv(key: string, value: string) {
    this.ctx.storage.sql.exec(
      'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key,
      value
    );
  }

  private getRoomCode(hint?: string | null): string {
    if (hint) {
      const clean = sanitizeRoomCode(hint);
      const saved = this.getKv('room_code');
      if (saved !== clean) this.setKv('room_code', clean);
      return clean;
    }
    return this.getKv('room_code') ?? DEFAULT_ROOM_CODE;
  }

  private readRoomData(): RoomData {
    const raw = this.getKv('room_data');
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<RoomData>;
        const center =
          parsed.center &&
          typeof parsed.center.lat === 'number' &&
          typeof parsed.center.lon === 'number' &&
          Number.isFinite(parsed.center.lat) &&
          Number.isFinite(parsed.center.lon)
            ? { lat: parsed.center.lat, lon: parsed.center.lon }
            : { ...DEFAULT_DINOYO_CENTER };
        const boundary = sanitizeBoundary(parsed.boundary);
        const localAnn =
          parsed.localAnnouncement &&
          typeof parsed.localAnnouncement === 'object' &&
          typeof parsed.localAnnouncement.text === 'string' &&
          parsed.localAnnouncement.text.trim()
            ? {
                id: String(parsed.localAnnouncement.id ?? `la_${Date.now()}`),
                text: parsed.localAnnouncement.text.trim().slice(0, 140),
                senderName: String(parsed.localAnnouncement.senderName ?? 'Pendiri').slice(0, 32),
                createdAt: Number(parsed.localAnnouncement.createdAt) || Date.now(),
              }
            : undefined;
        const founderEarnings =
          Number.isFinite(Number(parsed.founderEarnings)) && Number(parsed.founderEarnings) > 0
            ? Math.floor(Number(parsed.founderEarnings))
            : 0;
        const roadWidths = sanitizeRoadWidths(parsed.roadWidths);
        return {
          displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
          createdBy: typeof parsed.createdBy === 'string' ? parsed.createdBy : undefined,
          createdById: typeof parsed.createdById === 'string' ? parsed.createdById : undefined,
          center,
          ...(boundary ? { boundary } : {}),
          roads: Array.isArray(parsed.roads) ? parsed.roads : [],
          buildings: Array.isArray(parsed.buildings) ? parsed.buildings : [],
          facilityLevels: sanitizeFacilityLevels(parsed.facilityLevels),
          ...(Object.keys(roadWidths).length > 0 ? { roadWidths } : {}),
          ...(founderEarnings > 0 ? { founderEarnings } : {}),
          ...(localAnn ? { localAnnouncement: localAnn } : {}),
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        };
      } catch {
        // fall through to default
      }
    }
    return {
      center: { ...DEFAULT_DINOYO_CENTER },
      roads: [],
      buildings: [],
      facilityLevels: { ...DEFAULT_FACILITY_LEVELS },
      updatedAt: Date.now(),
    };
  }

  private writeRoomData(data: RoomData) {
    const boundary = sanitizeBoundary(data.boundary);
    const founderEarnings =
      Number.isFinite(Number(data.founderEarnings)) && Number(data.founderEarnings) > 0
        ? Math.floor(Number(data.founderEarnings))
        : 0;
    const roadWidths = sanitizeRoadWidths(data.roadWidths);
    const sanitized: RoomData = {
      ...(data.displayName ? { displayName: data.displayName } : {}),
      ...(data.createdBy ? { createdBy: data.createdBy } : {}),
      ...(data.createdById ? { createdById: data.createdById } : {}),
      center: data.center,
      ...(boundary ? { boundary } : {}),
      roads: Array.isArray(data.roads) ? data.roads.slice(0, 200) : [],
      buildings: Array.isArray(data.buildings) ? data.buildings.slice(0, 300) : [],
      facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
      ...(Object.keys(roadWidths).length > 0 ? { roadWidths } : {}),
      ...(founderEarnings > 0 ? { founderEarnings } : {}),
      ...(data.localAnnouncement ? { localAnnouncement: data.localAnnouncement } : {}),
      updatedAt: Date.now(),
    };
    this.setKv('room_data', JSON.stringify(sanitized));
  }

  private readChat(): ChatMessage[] {
    const raw = this.getKv('chat');
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-50) : [];
    } catch {
      return [];
    }
  }

  private writeChat(chat: ChatMessage[]) {
    this.setKv('chat', JSON.stringify(chat.slice(-50)));
  }

  private pruneExpiredGameState() {
    const now = Date.now();
    this.ctx.storage.sql.exec('DELETE FROM invites WHERE created_at < ?', now - INVITE_TTL_MS);
    this.ctx.storage.sql.exec('DELETE FROM matches WHERE started_at < ?', now - MATCH_TTL_MS);
  }

  private getPeerFromSocket(ws: DurableObjectWebSocketLike): PeerPlayer | null {
    try {
      const att = ws.deserializeAttachment() as { id?: unknown } | null;
      if (att && typeof att.id === 'string' && att.id.length > 0) {
        return att as unknown as PeerPlayer;
      }
    } catch {
      // ignore
    }
    return null;
  }

  private findUniquePeers(excludeClientId?: string): PeerPlayer[] {
    const map = new Map<string, PeerPlayer>();
    for (const sock of this.ctx.getWebSockets()) {
      const peer = this.getPeerFromSocket(sock);
      if (!peer) continue;
      if (excludeClientId && peer.id === excludeClientId) continue;
      const existing = map.get(peer.id);
      if (!existing || peer.updatedAt >= existing.updatedAt) {
        map.set(peer.id, peer);
      }
    }
    return Array.from(map.values());
  }

  private broadcast(payload: unknown, excludeClientId?: string) {
    const serialized = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets()) {
      if (excludeClientId) {
        const peer = this.getPeerFromSocket(sock);
        if (peer && peer.id === excludeClientId) continue;
      }
      try {
        sock.send(serialized);
      } catch {
        // ignore closed/broken socket
      }
    }
  }

  private sendToClient(clientId: string, payload: unknown) {
    const serialized = JSON.stringify(payload);
    for (const sock of this.ctx.getWebSockets()) {
      const peer = this.getPeerFromSocket(sock);
      if (peer && peer.id === clientId) {
        try {
          sock.send(serialized);
        } catch {
          // ignore
        }
      }
    }
  }

  private hasActiveSocketForClient(clientId: string, excludeSocket?: WebSocket): boolean {
    for (const sock of this.ctx.getWebSockets()) {
      if (excludeSocket && sock === excludeSocket) continue;
      const peer = this.getPeerFromSocket(sock);
      if (peer && peer.id === clientId) return true;
    }
    return false;
  }

  private cleanupClient(clientId: string, roomCode: string, socket?: WebSocket) {
    if (this.hasActiveSocketForClient(clientId, socket)) return;

    const matches = this.ctx.storage.sql
      .exec<{
        match_id: string;
        p0_id: string;
        p1_id: string;
      }>('SELECT match_id, p0_id, p1_id FROM matches WHERE p0_id = ? OR p1_id = ?', clientId, clientId)
      .toArray();
    for (const m of matches) {
      const otherId = m.p0_id === clientId ? m.p1_id : m.p0_id;
      this.sendToClient(otherId, {
        type: 'game:ended',
        room: roomCode,
        matchId: m.match_id,
        reason: 'opponent_left',
      });
      this.ctx.storage.sql.exec('DELETE FROM matches WHERE match_id = ?', m.match_id);
    }

    this.ctx.storage.sql.exec('DELETE FROM invites WHERE from_id = ? OR to_id = ?', clientId, clientId);
    this.broadcast({ type: 'peer:left', room: roomCode, clientId }, clientId);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = this.getRoomCode(url.searchParams.get('room') ?? request.headers.get('X-Room-Code'));

    if (url.pathname === '/ws') {
      const upgradeHeader = request.headers.get('Upgrade');
      if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
        return new Response('Expected Upgrade: websocket', { status: 426 });
      }
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair) as unknown as [WebSocket, DurableObjectWebSocketLike];
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client } as ResponseInit);
    }

    if (url.pathname === '/summary' && request.method === 'GET') {
      const data = this.readRoomData();
      const onlineCount = this.findUniquePeers().length;
      return jsonResponse({
        code: roomCode,
        displayName:
          data.displayName || (roomCode === DEFAULT_ROOM_CODE ? 'RT 01 / RW 05 Dinoyo' : roomCode),
        ...(data.createdBy ? { createdBy: data.createdBy } : {}),
        ...(data.createdById ? { createdById: data.createdById } : {}),
        onlineCount,
        roadCount: data.roads.length,
        buildingCount: data.buildings.length,
        center: data.center,
        ...(data.boundary ? { boundary: data.boundary } : {}),
        ...(data.founderEarnings ? { founderEarnings: data.founderEarnings } : {}),
        ...(data.localAnnouncement ? { localAnnouncement: data.localAnnouncement } : {}),
        updatedAt: data.updatedAt,
      });
    }

    if (url.pathname === '/init' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) return parsed.response;
      const lat = Number(parsed.data.lat);
      const lon = Number(parsed.data.lon);
      if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
        return jsonError('Koordinat lokasi tidak valid.', 400);
      }
      const displayName = String(parsed.data.displayName ?? '').trim().slice(0, 48);
      const createdBy = String(parsed.data.createdBy ?? '').trim().slice(0, 32);
      const createdById =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(parsed.data.createdById) ||
        undefined;
      const centerLat = Math.round(lat * 1000000) / 1000000;
      const centerLon = Math.round(lon * 1000000) / 1000000;
      const boundary = sanitizeBoundary(parsed.data.boundary);
      if (boundary && computeBoundaryAreaM2(boundary) > STARTER_MAX_AREA_M2) {
        return jsonError(
          `Luas awal maksimal ${STARTER_MAX_AREA_M2.toLocaleString('id-ID')} m². Perluasan terbuka setelah 5 bangunan berdiri.`,
          400
        );
      }
      const balaiBuilding: StoredCustomBuilding = {
        id: `cb_balai_${Date.now()}_${randomHex(3)}`,
        label: `Balai RT ${displayName || roomCode}`.slice(0, 48),
        kind: 'balai_rt',
        lat: centerLat,
        lon: centerLon,
        width: 8.5,
        depth: 6.5,
        height: 4.5,
        rotDeg: 0,
        createdAt: Date.now(),
      };
      const fresh: RoomData = {
        displayName: displayName || roomCode,
        ...(createdBy ? { createdBy } : {}),
        ...(createdById ? { createdById } : {}),
        center: {
          lat: centerLat,
          lon: centerLon,
        },
        ...(boundary ? { boundary } : {}),
        roads: [],
        buildings: [balaiBuilding],
        facilityLevels: { ...DEFAULT_FACILITY_LEVELS },
        updatedAt: Date.now(),
      };
      this.writeRoomData(fresh);
      this.writeChat([]);
      return jsonResponse(
        {
          ok: true,
          room: {
            code: roomCode,
            displayName: fresh.displayName,
            ...(fresh.createdBy ? { createdBy: fresh.createdBy } : {}),
            ...(fresh.createdById ? { createdById: fresh.createdById } : {}),
            onlineCount: 0,
            roadCount: 0,
            buildingCount: fresh.buildings.length,
            center: fresh.center,
            ...(fresh.boundary ? { boundary: fresh.boundary } : {}),
            updatedAt: fresh.updatedAt,
          },
          buildings: fresh.buildings,
        },
        201
      );
    }

    if (url.pathname === '/destroy' && request.method === 'DELETE') {
      this.broadcast({ type: 'room:deleted', room: roomCode });
      for (const sock of this.ctx.getWebSockets()) {
        try {
          sock.close(1000, 'room_deleted');
        } catch {
          // ignore
        }
      }
      this.ctx.storage.sql.exec('DELETE FROM kv');
      this.ctx.storage.sql.exec('DELETE FROM invites');
      this.ctx.storage.sql.exec('DELETE FROM matches');
      return jsonResponse({ ok: true, room: roomCode });
    }

    if (url.pathname === '/broadcast' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) return parsed.response;
      this.broadcast(parsed.data);
      return jsonResponse({ ok: true });
    }

    if (url.pathname === '/state' && request.method === 'GET') {
      const data = this.readRoomData();
      return jsonResponse({
        room: roomCode,
        displayName:
          data.displayName || (roomCode === DEFAULT_ROOM_CODE ? 'RT 01 / RW 05 Dinoyo' : roomCode),
        center: data.center,
        ...(data.boundary ? { boundary: data.boundary } : {}),
        roads: data.roads,
        buildings: data.buildings,
        facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
        roadWidths: sanitizeRoadWidths(data.roadWidths),
      });
    }

    if (url.pathname === '/boundary' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) return parsed.response;
      const rawBoundary = parsed.data.boundary;
      let nextBoundary: Array<{ lat: number; lon: number }> | undefined;
      if (rawBoundary === null || (Array.isArray(rawBoundary) && rawBoundary.length === 0)) {
        nextBoundary = undefined;
      } else {
        const cleaned = sanitizeBoundary(rawBoundary);
        if (!cleaned) {
          return jsonError('Garis batas wilayah minimal 3 titik koordinat valid.', 400);
        }
        nextBoundary = cleaned;
      }
      const data = this.readRoomData();
      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(parsed.data.actorId) ||
        sanitizeActorId(url.searchParams.get('actorId'));
      if (!canManageRoom(data, actorId, isAdmin)) {
        return jsonError('Hanya Pendiri wilayah atau Pak Wali yang bisa merevisi garis batas.', 403);
      }
      if (nextBoundary && !isAdmin) {
        const maxArea = getMaxAreaForBuildings(data.buildings.length);
        const area = computeBoundaryAreaM2(nextBoundary);
        if (area > maxArea) {
          return jsonError(
            data.buildings.length >= EXPANDED_AREA_UNLOCK_BUILDINGS
              ? `Luas batas maksimal ${maxArea.toLocaleString('id-ID')} m².`
              : `Luas batas (${area.toLocaleString('id-ID')} m²) melebihi batas awal ${maxArea.toLocaleString('id-ID')} m². Bangun ${EXPANDED_AREA_UNLOCK_BUILDINGS - data.buildings.length} bangunan lagi untuk membuka perluasan!`,
            400
          );
        }
      }
      this.writeRoomData({
        ...data,
        boundary: nextBoundary,
        updatedAt: Date.now(),
      });
      this.broadcast({
        type: 'world:boundary',
        room: roomCode,
        boundary: nextBoundary ?? null,
      });
      return jsonResponse({
        ok: true,
        room: roomCode,
        boundary: nextBoundary ?? null,
      });
    }

    if (url.pathname === '/announcement' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 8 * 1024);
      if (!parsed.ok) return parsed.response;
      const text = String(parsed.data.text ?? '').trim().replace(/\s+/g, ' ').slice(0, 140);
      if (!text) return jsonError('Isi pengumuman lokal terlebih dahulu.', 400);
      const data = this.readRoomData();
      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(parsed.data.actorId);
      if (!canManageRoom(data, actorId, isAdmin)) {
        return jsonError('Hanya Pendiri wilayah atau Pak Wali yang bisa mengirim pengumuman lokal.', 403);
      }
      const senderName =
        String(parsed.data.senderName ?? '').trim().slice(0, 32) ||
        (isAdmin ? 'Pak Wali' : data.createdBy || 'Pendiri');
      const announcement: RoomLocalAnnouncement = {
        id: `la_${Date.now()}_${randomHex(3)}`,
        text,
        senderName,
        createdAt: Date.now(),
      };
      this.writeRoomData({ ...data, localAnnouncement: announcement, updatedAt: Date.now() });
      this.broadcast({ type: 'room:announcement', room: roomCode, announcement });
      return jsonResponse({ ok: true, room: roomCode, announcement }, 201);
    }

    if (url.pathname === '/commission/claim' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 4 * 1024);
      if (!parsed.ok) return parsed.response;
      const data = this.readRoomData();
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(parsed.data.actorId);
      if (!data.createdById || actorId !== data.createdById) {
        return jsonError('Hanya Pendiri wilayah ini yang bisa mengambil komisi.', 403);
      }
      const claimed = Math.max(0, Math.floor(Number(data.founderEarnings) || 0));
      if (claimed > 0) {
        this.writeRoomData({ ...data, founderEarnings: 0, updatedAt: Date.now() });
      }
      return jsonResponse({ ok: true, room: roomCode, claimed });
    }

    if (url.pathname === '/center' && request.method === 'POST') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const lat = Number(parsed.data.lat);
      const lon = Number(parsed.data.lon);
      if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
        return jsonError('Koordinat pusat RT tidak valid.', 400);
      }
      const data = this.readRoomData();
      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(parsed.data.actorId);
      if (!canManageRoom(data, actorId, isAdmin)) {
        return jsonError('Hanya Pendiri wilayah atau Pak Wali yang bisa memindahkan Titik RT.', 403);
      }
      const nextCenter = {
        lat: Math.round(lat * 1000000) / 1000000,
        lon: Math.round(lon * 1000000) / 1000000,
      };
      this.writeRoomData({ ...data, center: nextCenter, updatedAt: Date.now() });
      this.broadcast({ type: 'world:center', room: roomCode, center: nextCenter });
      return jsonResponse({ ok: true, room: roomCode, center: nextCenter });
    }

    if (url.pathname === '/roads' && request.method === 'POST') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      const name = String(body.name ?? '').trim().slice(0, 40);
      const rawKind = String(body.kind ?? 'gang_sedang').trim();
      const kind = ALLOWED_ROAD_KINDS.has(rawKind) ? rawKind : 'gang_sedang';
      const rawWidth = Number(body.width ?? 5.2);
      const minW = kind === 'saluran_air' ? 0.8 : 1.5;
      const width = Number.isFinite(rawWidth) ? Math.min(14, Math.max(minW, rawWidth)) : 5.2;
      const style = sanitizeRoadStyle(body.style);
      const color = sanitizeHexColor(body.color);
      const rawPoints = body.points;

      if (!name) {
        return jsonError('Isi nama jalur terlebih dahulu (mis. Jl. Dinoyo, Trotoar, Sungai, Saluran Air).', 400);
      }
      if (!Array.isArray(rawPoints) || rawPoints.length < 2 || rawPoints.length > 30) {
        return jsonError('Titik garis jalur harus berjumlah 2 sampai 30 titik.', 400);
      }

      const points: Array<{ lat: number; lon: number }> = [];
      for (const pt of rawPoints) {
        if (!pt || typeof pt !== 'object') {
          return jsonError('Format titik jalur tidak valid.', 400);
        }
        const p = pt as { lat?: unknown; lon?: unknown };
        const lat = Number(p.lat);
        const lon = Number(p.lon);
        if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
          return jsonError('Koordinat titik jalur di luar jangkauan.', 400);
        }
        points.push({
          lat: Math.round(lat * 1000000) / 1000000,
          lon: Math.round(lon * 1000000) / 1000000,
        });
      }

      const road: StoredCustomRoad = {
        id: `cr_${Date.now()}_${randomHex(3)}`,
        name,
        kind,
        width: Math.round(width * 10) / 10,
        ...(style ? { style } : {}),
        ...(color ? { color } : {}),
        points,
        createdAt: Date.now(),
      };
      const data = this.readRoomData();
      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      if (!isAdmin && !arePointsInsideBoundary(points, data.boundary)) {
        return jsonError('Jalur melewati garis batas wilayah! Gambar di dalam batas atau revisi garis di Peta.', 400);
      }
      const nextRoads = [road, ...data.roads].slice(0, 200);
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(body.actorId);
      let nextEarnings = Math.max(0, Math.floor(Number(data.founderEarnings) || 0));
      let commissionAmount = 0;
      if (data.createdById && actorId && actorId !== data.createdById) {
        commissionAmount = getRoadCommission(road.kind ?? '');
        nextEarnings += commissionAmount;
      }
      this.writeRoomData({
        ...data,
        roads: nextRoads,
        ...(nextEarnings > 0 ? { founderEarnings: nextEarnings } : {}),
        updatedAt: Date.now(),
      });
      this.broadcast({ type: 'road:created', room: roomCode, road });
      if (commissionAmount > 0) {
        this.broadcast({
          type: 'room:commission',
          room: roomCode,
          amount: commissionAmount,
          pending: nextEarnings,
          itemLabel: road.name,
        });
      }
      return jsonResponse({ ok: true, room: roomCode, road, roads: nextRoads }, 201);
    }

    const roadUpdateMatch = /^\/roads\/([a-zA-Z0-9_-]{1,64})$/.exec(url.pathname);
    if (roadUpdateMatch && request.method === 'PUT') {
      const id = roadUpdateMatch[1];
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      const data = this.readRoomData();
      const current = [...data.roads];
      const idx = current.findIndex((r) => r.id === id);
      if (idx === -1) return jsonError('Gang/jalan tidak ditemukan.', 404);
      const prev = current[idx];
      const nextColor =
        body.color !== undefined
          ? body.color === null || body.color === ''
            ? undefined
            : sanitizeHexColor(body.color)
          : prev.color;
      const nextStyle =
        body.style !== undefined
          ? body.style === null || body.style === ''
            ? undefined
            : sanitizeRoadStyle(body.style)
          : prev.style;
      const minW = prev.kind === 'saluran_air' ? 0.8 : 1.5;
      let nextWidth = prev.width;
      if (body.width !== undefined) {
        const rawW = Number(body.width);
        if (!Number.isFinite(rawW)) {
          return jsonError('Lebar jalur tidak valid.', 400);
        }
        nextWidth = Math.round(Math.min(14, Math.max(minW, rawW)) * 10) / 10;
      }
      let nextName = prev.name;
      if (body.name !== undefined) {
        const trimmed = String(body.name ?? '').trim().slice(0, 40);
        if (trimmed) nextName = trimmed;
      }
      const updated: StoredCustomRoad = {
        ...prev,
        name: nextName,
        width: nextWidth,
        ...(nextColor ? { color: nextColor } : { color: undefined }),
        ...(nextStyle ? { style: nextStyle } : { style: undefined }),
      };
      current[idx] = updated;
      this.writeRoomData({ ...data, roads: current, updatedAt: Date.now() });
      this.broadcast({ type: 'road:updated', room: roomCode, road: updated });
      return jsonResponse({ ok: true, room: roomCode, road: updated, roads: current });
    }

    const roadDeleteMatch = /^\/roads\/([a-zA-Z0-9_-]{1,64})$/.exec(url.pathname);
    if (roadDeleteMatch && request.method === 'DELETE') {
      const id = roadDeleteMatch[1];
      const data = this.readRoomData();
      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(url.searchParams.get('actorId'));
      if (!canManageRoom(data, actorId, isAdmin)) {
        return jsonError('Hanya Pendiri wilayah atau Pak Wali yang bisa menghapus jalur.', 403);
      }
      const nextRoads = data.roads.filter((r) => r.id !== id);
      if (nextRoads.length === data.roads.length) {
        return jsonError('Gang/jalan tidak ditemukan.', 404);
      }
      this.writeRoomData({ ...data, roads: nextRoads, updatedAt: Date.now() });
      this.broadcast({ type: 'road:deleted', room: roomCode, id });
      return jsonResponse({ ok: true, room: roomCode, roads: nextRoads });
    }

    if (url.pathname === '/buildings' && request.method === 'POST') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      const label = String(body.label ?? '').trim().slice(0, 48);
      const kind = String(body.kind ?? 'house').trim();
      const lat = Number(body.lat);
      const lon = Number(body.lon);
      const rawW = Number(body.width ?? 8.5);
      const rawD = Number(body.depth ?? 7);
      const rawH = Number(body.height ?? 4.2);
      const rawRot = Number(body.rotDeg ?? 0);

      if (!ALLOWED_KINDS.has(kind)) {
        return jsonError('Jenis bangunan tidak valid.', 400);
      }
      if (!Number.isFinite(lat) || lat < -85 || lat > 85 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
        return jsonError('Koordinat bangunan di luar jangkauan.', 400);
      }

      const sanitizePolygon = (raw: unknown): Array<{ lat: number; lon: number }> | undefined => {
        if (!Array.isArray(raw)) return undefined;
        const pts: Array<{ lat: number; lon: number }> = [];
        for (const item of raw.slice(0, 24)) {
          if (!item || typeof item !== 'object') continue;
          const plat = Number((item as { lat?: unknown }).lat);
          const plon = Number((item as { lon?: unknown }).lon);
          if (!Number.isFinite(plat) || plat < -85 || plat > 85 || !Number.isFinite(plon) || plon < -180 || plon > 180) {
            continue;
          }
          pts.push({
            lat: Math.round(plat * 1000000) / 1000000,
            lon: Math.round(plon * 1000000) / 1000000,
          });
        }
        return pts.length >= 3 ? pts : undefined;
      };

      const width = Number.isFinite(rawW) ? Math.min(300, Math.max(0.8, rawW)) : 8.5;
      const depth = Number.isFinite(rawD) ? Math.min(300, Math.max(0.6, rawD)) : 7;
      const height = Number.isFinite(rawH) ? Math.min(100, Math.max(0.5, rawH)) : 4.2;
      const rotDeg = Number.isFinite(rawRot) ? ((rawRot % 360) + 360) % 360 : 0;
      const imageUrl = sanitizeBillboardImageUrl(body.imageUrl);
      const style = sanitizeBridgeStyle(body.style);
      const color = sanitizeHexColor(body.color);
      const polygon = sanitizePolygon(body.polygon);

      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      const rawVerifiedUserId = String(request.headers.get('X-User-Id') ?? '').trim();
      const verifiedUserId = /^g:[a-zA-Z0-9._:-]{1,64}$/.test(rawVerifiedUserId)
        ? rawVerifiedUserId
        : '';
      if (!isAdmin && !verifiedUserId) {
        return jsonError(
          'Mode Tamu hanya bisa berkeliling & mengobrol. Silakan masuk dengan akun Google untuk membangun.',
          401
        );
      }
      let verifiedUserName = '';
      const rawUserName = String(request.headers.get('X-User-Name') ?? '').trim();
      if (rawUserName) {
        try {
          verifiedUserName = decodeURIComponent(rawUserName).trim().slice(0, 32);
        } catch {
          verifiedUserName = rawUserName.slice(0, 32);
        }
      }
      const requestedCreatorName = String(body.createdByName ?? '').trim().slice(0, 32);
      const ownerId = isAdmin ? 'admin' : verifiedUserId;
      const ownerName = isAdmin
        ? 'Pak Wali'
        : requestedCreatorName || verifiedUserName || 'Warga';

      const building: StoredCustomBuilding = {
        id: `cb_${Date.now()}_${randomHex(3)}`,
        label,
        kind,
        lat: Math.round(lat * 1000000) / 1000000,
        lon: Math.round(lon * 1000000) / 1000000,
        width: Math.round(width * 10) / 10,
        depth: Math.round(depth * 10) / 10,
        height: Math.round(height * 10) / 10,
        rotDeg: Math.round(rotDeg),
        ...(polygon ? { polygon } : {}),
        ...(imageUrl ? { imageUrl } : {}),
        ...(style ? { style } : {}),
        ...(color ? { color } : {}),
        createdById: ownerId,
        createdByName: ownerName,
        createdAt: Date.now(),
      };

      const data = this.readRoomData();
      if (!isAdmin) {
        if (!isPointInsideBoundary({ lat: building.lat, lon: building.lon }, data.boundary)) {
          return jsonError('Posisi bangunan di luar garis batas wilayah! Geser ke dalam garis atau revisi batas di Peta.', 400);
        }
        if (building.polygon && data.boundary && data.boundary.length >= 3) {
          const allInside = building.polygon.every((p) => isPointInsideBoundary(p, data.boundary));
          if (!allInside) {
            return jsonError('Semua titik garis bangunan harus berada di dalam batas wilayah.', 400);
          }
        }
      }
      const nextBuildings = [building, ...data.buildings].slice(0, 300);
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(body.actorId);
      let nextEarnings = Math.max(0, Math.floor(Number(data.founderEarnings) || 0));
      let commissionAmount = 0;
      if (data.createdById && actorId && actorId !== data.createdById) {
        commissionAmount = getBuildingCommission(building.kind);
        nextEarnings += commissionAmount;
      }
      this.writeRoomData({
        ...data,
        buildings: nextBuildings,
        ...(nextEarnings > 0 ? { founderEarnings: nextEarnings } : {}),
        updatedAt: Date.now(),
      });
      this.broadcast({ type: 'building:created', room: roomCode, building });
      if (commissionAmount > 0) {
        this.broadcast({
          type: 'room:commission',
          room: roomCode,
          amount: commissionAmount,
          pending: nextEarnings,
          itemLabel: building.label || building.kind,
        });
      }
      return jsonResponse({ ok: true, room: roomCode, building, buildings: nextBuildings }, 201);
    }

    const buildingIdMatch = /^\/buildings\/([a-zA-Z0-9_-]{1,64})$/.exec(url.pathname);
    if (buildingIdMatch && request.method === 'PUT') {
      const id = buildingIdMatch[1];
      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      const rawVerifiedUserId = String(request.headers.get('X-User-Id') ?? '').trim();
      const verifiedUserId = /^g:[a-zA-Z0-9._:-]{1,64}$/.test(rawVerifiedUserId)
        ? rawVerifiedUserId
        : '';
      if (!isAdmin && !verifiedUserId) {
        return jsonError(
          'Mode Tamu hanya bisa berkeliling & mengobrol. Silakan masuk dengan akun Google untuk mengubah bangunan.',
          401
        );
      }
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      const data = this.readRoomData();
      const current = [...data.buildings];
      const idx = current.findIndex((b) => b.id === id);
      if (idx === -1) return jsonError('Bangunan tidak ditemukan.', 404);

      const prev = current[idx];
      const kind = body.kind !== undefined ? String(body.kind).trim() : prev.kind;
      if (!ALLOWED_KINDS.has(kind)) return jsonError('Jenis bangunan tidak valid.', 400);

      const label = body.label !== undefined ? String(body.label).trim().slice(0, 48) : prev.label;
      const rawLat = body.lat !== undefined ? Number(body.lat) : prev.lat;
      const rawLon = body.lon !== undefined ? Number(body.lon) : prev.lon;
      if (
        !Number.isFinite(rawLat) ||
        rawLat < -85 ||
        rawLat > 85 ||
        !Number.isFinite(rawLon) ||
        rawLon < -180 ||
        rawLon > 180
      ) {
        return jsonError('Koordinat bangunan di luar jangkauan.', 400);
      }

      const rawW = body.width !== undefined ? Number(body.width) : prev.width;
      const rawD = body.depth !== undefined ? Number(body.depth) : prev.depth;
      const rawH = body.height !== undefined ? Number(body.height) : prev.height;
      const rawRot = body.rotDeg !== undefined ? Number(body.rotDeg) : prev.rotDeg;
      const nextImageUrl =
        body.imageUrl !== undefined
          ? body.imageUrl === null || body.imageUrl === ''
            ? undefined
            : sanitizeBillboardImageUrl(body.imageUrl)
          : prev.imageUrl;
      const nextStyle =
        body.style !== undefined
          ? body.style === null || body.style === ''
            ? undefined
            : sanitizeBridgeStyle(body.style)
          : prev.style;
      const nextColor =
        body.color !== undefined
          ? body.color === null || body.color === ''
            ? undefined
            : sanitizeHexColor(body.color)
          : prev.color;

      let nextPolygon = prev.polygon;
      if (body.polygon === null) {
        nextPolygon = undefined;
      } else if (Array.isArray(body.polygon)) {
        const pts: Array<{ lat: number; lon: number }> = [];
        for (const item of body.polygon.slice(0, 24)) {
          if (!item || typeof item !== 'object') continue;
          const plat = Number((item as { lat?: unknown }).lat);
          const plon = Number((item as { lon?: unknown }).lon);
          if (!Number.isFinite(plat) || plat < -85 || plat > 85 || !Number.isFinite(plon) || plon < -180 || plon > 180) {
            continue;
          }
          pts.push({
            lat: Math.round(plat * 1000000) / 1000000,
            lon: Math.round(plon * 1000000) / 1000000,
          });
        }
        nextPolygon = pts.length >= 3 ? pts : undefined;
      }

      const updated: StoredCustomBuilding = {
        ...prev,
        label,
        kind,
        lat: Math.round(rawLat * 1000000) / 1000000,
        lon: Math.round(rawLon * 1000000) / 1000000,
        width: Number.isFinite(rawW) ? Math.round(Math.min(300, Math.max(0.8, rawW)) * 10) / 10 : prev.width,
        depth: Number.isFinite(rawD) ? Math.round(Math.min(300, Math.max(0.6, rawD)) * 10) / 10 : prev.depth,
        height: Number.isFinite(rawH) ? Math.round(Math.min(100, Math.max(0.5, rawH)) * 10) / 10 : prev.height,
        rotDeg: Number.isFinite(rawRot) ? Math.round(((rawRot % 360) + 360) % 360) : prev.rotDeg,
        polygon: nextPolygon,
        imageUrl: nextImageUrl,
        ...(nextStyle ? { style: nextStyle } : { style: undefined }),
        ...(nextColor ? { color: nextColor } : { color: undefined }),
        createdById: prev.createdById,
        createdByName: prev.createdByName,
      };
      if (!isAdmin) {
        if (!isPointInsideBoundary({ lat: updated.lat, lon: updated.lon }, data.boundary)) {
          return jsonError('Posisi bangunan di luar garis batas wilayah! Geser ke dalam garis atau revisi batas di Peta.', 400);
        }
        if (updated.polygon && data.boundary && data.boundary.length >= 3) {
          const allInside = updated.polygon.every((p) => isPointInsideBoundary(p, data.boundary));
          if (!allInside) {
            return jsonError('Semua titik garis bangunan harus berada di dalam batas wilayah.', 400);
          }
        }
      }
      current[idx] = updated;
      this.writeRoomData({ ...data, buildings: current, updatedAt: Date.now() });
      this.broadcast({ type: 'building:updated', room: roomCode, building: updated });
      return jsonResponse({ ok: true, room: roomCode, building: updated, buildings: current });
    }

    if (buildingIdMatch && request.method === 'DELETE') {
      const id = buildingIdMatch[1];
      const data = this.readRoomData();
      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      const rawVerifiedUserId = String(request.headers.get('X-User-Id') ?? '').trim();
      const verifiedUserId = /^g:[a-zA-Z0-9._:-]{1,64}$/.test(rawVerifiedUserId)
        ? rawVerifiedUserId
        : '';
      if (!isAdmin && !verifiedUserId) {
        return jsonError(
          'Mode Tamu hanya bisa berkeliling & mengobrol. Silakan masuk dengan akun Google untuk menghancurkan bangunan buatanmu.',
          401
        );
      }
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(url.searchParams.get('actorId'));
      const target = data.buildings.find((b) => b.id === id);
      if (!target) {
        return jsonError('Bangunan tidak ditemukan.', 404);
      }
      if (!canDeleteCustomBuilding(target, { isAdmin, verifiedUserId, clientId: actorId })) {
        return jsonError(
          target.createdByName
            ? `Hanya pembuat (${target.createdByName}) atau Pak Wali (Admin) yang dapat menghancurkan bangunan ini.`
            : 'Hanya pembuat bangunan ini atau Pak Wali (Admin) yang dapat menghancurkannya.',
          403
        );
      }
      const nextBuildings = data.buildings.filter((b) => b.id !== id);
      this.writeRoomData({ ...data, buildings: nextBuildings, updatedAt: Date.now() });
      this.broadcast({ type: 'building:deleted', room: roomCode, id });
      return jsonResponse({ ok: true, room: roomCode, buildings: nextBuildings });
    }

    if (url.pathname === '/reset' && request.method === 'POST') {
      const data = this.readRoomData();
      const isAdmin = request.headers.get('X-Is-Admin') === '1';
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(url.searchParams.get('actorId'));
      if (!canManageRoom(data, actorId, isAdmin)) {
        return jsonError('Hanya Pendiri wilayah atau Pak Wali yang bisa mengosongkan wilayah.', 403);
      }
      this.writeRoomData({ ...data, roads: [], buildings: [], updatedAt: Date.now() });
      this.broadcast({ type: 'world:reset', room: roomCode });
      return jsonResponse({ ok: true, room: roomCode, roads: [], buildings: [] });
    }

    if (url.pathname === '/facilities' && request.method === 'PUT') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const data = this.readRoomData();
      const nextLevels = sanitizeFacilityLevels(parsed.data.facilityLevels ?? parsed.data);
      this.writeRoomData({ ...data, facilityLevels: nextLevels, updatedAt: Date.now() });
      this.broadcast({ type: 'facilities:updated', room: roomCode, facilityLevels: nextLevels });
      return jsonResponse({ ok: true, room: roomCode, facilityLevels: nextLevels });
    }

    if (url.pathname === '/road-widths' && request.method === 'PUT') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      const data = this.readRoomData();
      const nextWidths = sanitizeRoadWidths(data.roadWidths);
      if (typeof body.roadId === 'string') {
        const roadId = body.roadId.trim();
        if (!/^[a-zA-Z0-9_-]{1,80}$/.test(roadId)) {
          return jsonError('ID jalan tidak valid.', 400);
        }
        if (body.width === null || body.width === undefined) {
          delete nextWidths[roadId];
        } else {
          const rawW = Number(body.width);
          if (!Number.isFinite(rawW)) {
            return jsonError('Lebar jalur tidak valid.', 400);
          }
          nextWidths[roadId] = Math.round(Math.min(14, Math.max(0.8, rawW)) * 10) / 10;
        }
      } else if (body.roadWidths && typeof body.roadWidths === 'object' && !Array.isArray(body.roadWidths)) {
        const merged = sanitizeRoadWidths({ ...nextWidths, ...(body.roadWidths as Record<string, unknown>) });
        for (const k of Object.keys(nextWidths)) delete nextWidths[k];
        Object.assign(nextWidths, merged);
      } else {
        return jsonError('Data lebar jalan tidak valid.', 400);
      }
      const cleanWidths = sanitizeRoadWidths(nextWidths);
      this.writeRoomData({ ...data, roadWidths: cleanWidths, updatedAt: Date.now() });
      this.broadcast({ type: 'road-widths:updated', room: roomCode, roadWidths: cleanWidths });
      return jsonResponse({ ok: true, room: roomCode, roadWidths: cleanWidths });
    }

    return jsonError('Not found', 404);
  }

  async webSocketMessage(ws: DurableObjectWebSocketLike, message: string | ArrayBuffer) {
    const rawStr =
      typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (rawStr.length > 16000) return;

    let msg: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawStr);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      msg = parsed as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type ?? '');
    const roomCode = this.getRoomCode();

    if (type === 'join') {
      const nextRoom = this.getRoomCode(typeof msg.room === 'string' ? msg.room : roomCode);
      const clientIdRaw = String(msg.clientId ?? '').trim().slice(0, 64);
      const clientId = /^[a-zA-Z0-9_-]{3,64}$/.test(clientIdRaw)
        ? clientIdRaw
        : `p_${randomHex(6)}`;
      const name = sanitizeName(msg.name);
      const role = sanitizeRole(msg.role);
      const x = Number.isFinite(Number(msg.x)) ? Math.max(-260, Math.min(260, Number(msg.x))) : 0;
      const z = Number.isFinite(Number(msg.z)) ? Math.max(-260, Math.min(260, Number(msg.z))) : 4.5;
      const yaw = Number.isFinite(Number(msg.yaw)) ? Number(msg.yaw) : Math.PI;

      const appearance = sanitizeAppearance(msg.appearance);
      const peer: PeerPlayer = {
        id: clientId,
        name,
        role,
        ...(appearance ? { appearance } : {}),
        x: Math.round(x * 100) / 100,
        z: Math.round(z * 100) / 100,
        yaw: Math.round(yaw * 1000) / 1000,
        moving: false,
        updatedAt: Date.now(),
      };

      // Close stale duplicate sockets for this clientId silently
      for (const sock of this.ctx.getWebSockets()) {
        if (sock === ws) continue;
        const att = this.getPeerFromSocket(sock);
        if (att && att.id === clientId) {
          try {
            sock.serializeAttachment({ ...att, id: '' });
            sock.close(1000, 'replaced');
          } catch {
            // ignore
          }
        }
      }

      ws.serializeAttachment(peer);

      const data = this.readRoomData();
      const peers = this.findUniquePeers(clientId);
      const chat = this.readChat();

      try {
        ws.send(
          JSON.stringify({
            type: 'init',
            room: nextRoom,
            clientId,
            peers,
            chat,
            center: data.center,
            boundary: data.boundary ?? null,
            createdBy: data.createdBy ?? null,
            createdById: data.createdById ?? null,
            founderEarnings: data.founderEarnings ?? 0,
            localAnnouncement: data.localAnnouncement ?? null,
            roads: data.roads,
            buildings: data.buildings,
            facilityLevels: sanitizeFacilityLevels(data.facilityLevels),
            roadWidths: sanitizeRoadWidths(data.roadWidths),
          })
        );
      } catch {
        // ignore
      }

      this.broadcast({ type: 'peer:joined', room: nextRoom, peer }, clientId);
      return;
    }

    const self = this.getPeerFromSocket(ws);
    if (!self) return;

    if (type === 'move') {
      const rawX = Number(msg.x);
      const rawZ = Number(msg.z);
      const rawYaw = Number(msg.yaw);
      if (!Number.isFinite(rawX) || !Number.isFinite(rawZ) || !Number.isFinite(rawYaw)) return;
      const nextAppearance =
        msg.appearance !== undefined ? sanitizeAppearance(msg.appearance) : undefined;
      const updated: PeerPlayer = {
        ...self,
        x: Math.round(Math.max(-260, Math.min(260, rawX)) * 100) / 100,
        z: Math.round(Math.max(-260, Math.min(260, rawZ)) * 100) / 100,
        yaw: Math.round(rawYaw * 1000) / 1000,
        moving: Boolean(msg.moving),
        role: msg.role !== undefined ? sanitizeRole(msg.role) : self.role,
        name: msg.name !== undefined ? sanitizeName(msg.name, self.name) : self.name,
        ...(nextAppearance ? { appearance: nextAppearance } : {}),
        updatedAt: Date.now(),
      };
      ws.serializeAttachment(updated);
      this.broadcast({ type: 'peer:moved', room: roomCode, peer: updated }, self.id);
      return;
    }

    if (type === 'chat') {
      const text = String(msg.text ?? '').trim().slice(0, 180);
      if (!text) return;
      const chatMsg: ChatMessage = {
        id: `cm_${Date.now()}_${randomHex(3)}`,
        room: roomCode,
        senderId: self.id,
        senderName: self.name,
        senderRole: self.role,
        text,
        createdAt: Date.now(),
      };
      const chat = this.readChat();
      chat.push(chatMsg);
      this.writeChat(chat);
      this.broadcast({ type: 'chat:new', room: roomCode, message: chatMsg });
      return;
    }

    if (type === 'dm:send') {
      const toClientId = String(msg.toClientId ?? '').trim();
      const text = String(msg.text ?? '').trim().slice(0, 220);
      if (!toClientId || toClientId === self.id || !text) return;
      if (!this.hasActiveSocketForClient(toClientId)) return;
      const dm = {
        id: `dm_${Date.now()}_${randomHex(3)}`,
        room: roomCode,
        fromClientId: self.id,
        fromName: self.name,
        toClientId,
        text,
        createdAt: Date.now(),
      };
      // Strictly deliver only to sender and recipient — never broadcast or persist to public room chat
      this.sendToClient(toClientId, { type: 'dm:new', room: roomCode, message: dm });
      this.sendToClient(self.id, { type: 'dm:new', room: roomCode, message: dm });
      return;
    }

    if (type === 'game:invite') {
      this.pruneExpiredGameState();
      const game = msg.game === 'karambol' || msg.game === 'catur' ? msg.game : null;
      const toId = String(msg.toId ?? '').trim();
      if (!game || !toId || toId === self.id || !this.hasActiveSocketForClient(toId)) return;
      const invite: LiveInvite = {
        inviteId: `gi_${Date.now()}_${randomHex(3)}`,
        game,
        fromId: self.id,
        fromName: self.name,
        toId,
        createdAt: Date.now(),
      };
      this.ctx.storage.sql.exec(
        'INSERT INTO invites (invite_id, game, from_id, from_name, to_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        invite.inviteId,
        invite.game,
        invite.fromId,
        invite.fromName,
        invite.toId,
        invite.createdAt
      );
      this.sendToClient(toId, {
        type: 'game:invited',
        room: roomCode,
        invite,
      });
      return;
    }

    if (type === 'game:decline') {
      const inviteId = String(msg.inviteId ?? '').trim();
      const rows = this.ctx.storage.sql
        .exec<{ from_id: string; to_id: string }>(
          'SELECT from_id, to_id FROM invites WHERE invite_id = ?',
          inviteId
        )
        .toArray();
      if (rows.length === 0 || rows[0].to_id !== self.id) return;
      this.ctx.storage.sql.exec('DELETE FROM invites WHERE invite_id = ?', inviteId);
      this.sendToClient(rows[0].from_id, {
        type: 'game:declined',
        room: roomCode,
        inviteId,
        byName: self.name,
      });
      return;
    }

    if (type === 'game:accept') {
      this.pruneExpiredGameState();
      const inviteId = String(msg.inviteId ?? '').trim();
      const rows = this.ctx.storage.sql
        .exec<{ game: 'karambol' | 'catur'; from_id: string; from_name: string; to_id: string }>(
          'SELECT game, from_id, from_name, to_id FROM invites WHERE invite_id = ?',
          inviteId
        )
        .toArray();
      if (rows.length === 0 || rows[0].to_id !== self.id) return;
      const inv = rows[0];
      this.ctx.storage.sql.exec('DELETE FROM invites WHERE invite_id = ?', inviteId);
      if (!this.hasActiveSocketForClient(inv.from_id)) return;

      const match: LiveMatch = {
        matchId: `gm_${Date.now()}_${randomHex(3)}`,
        game: inv.game,
        players: [
          { id: inv.from_id, name: inv.from_name },
          { id: self.id, name: self.name },
        ],
        startedAt: Date.now(),
      };
      this.ctx.storage.sql.exec(
        'INSERT INTO matches (match_id, game, p0_id, p0_name, p1_id, p1_name, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        match.matchId,
        match.game,
        match.players[0].id,
        match.players[0].name,
        match.players[1].id,
        match.players[1].name,
        match.startedAt
      );
      const payload = { type: 'game:started', room: roomCode, match };
      this.sendToClient(match.players[0].id, payload);
      this.sendToClient(match.players[1].id, payload);
      return;
    }

    if (type === 'game:action') {
      const matchId = String(msg.matchId ?? '').trim();
      const rows = this.ctx.storage.sql
        .exec<{ p0_id: string; p1_id: string }>(
          'SELECT p0_id, p1_id FROM matches WHERE match_id = ?',
          matchId
        )
        .toArray();
      if (rows.length === 0) return;
      const match = rows[0];
      if (match.p0_id !== self.id && match.p1_id !== self.id) return;
      const action =
        msg.action && typeof msg.action === 'object' && !Array.isArray(msg.action)
          ? (msg.action as Record<string, unknown>)
          : null;
      if (!action) return;
      if (JSON.stringify(action).length > 12000) return;
      const otherId = match.p0_id === self.id ? match.p1_id : match.p0_id;
      this.sendToClient(otherId, {
        type: 'game:action',
        room: roomCode,
        matchId,
        fromId: self.id,
        action,
      });
      return;
    }

    if (type === 'game:leave') {
      const matchId = String(msg.matchId ?? '').trim();
      const rows = this.ctx.storage.sql
        .exec<{ p0_id: string; p1_id: string }>(
          'SELECT p0_id, p1_id FROM matches WHERE match_id = ?',
          matchId
        )
        .toArray();
      if (rows.length === 0) return;
      const match = rows[0];
      if (match.p0_id !== self.id && match.p1_id !== self.id) return;
      const otherId = match.p0_id === self.id ? match.p1_id : match.p0_id;
      this.ctx.storage.sql.exec('DELETE FROM matches WHERE match_id = ?', matchId);
      this.sendToClient(otherId, {
        type: 'game:ended',
        room: roomCode,
        matchId,
        reason: 'opponent_left',
        byName: self.name,
      });
    }
  }

  async webSocketClose(ws: DurableObjectWebSocketLike, code: number, reason: string) {
    const peer = this.getPeerFromSocket(ws);
    if (peer) {
      this.cleanupClient(peer.id, this.getRoomCode(), ws);
    }
    try {
      ws.close(code, reason);
    } catch {
      // ignore
    }
  }

  async webSocketError(ws: DurableObjectWebSocketLike) {
    const peer = this.getPeerFromSocket(ws);
    if (peer) {
      this.cleanupClient(peer.id, this.getRoomCode(), ws);
    }
  }
}
