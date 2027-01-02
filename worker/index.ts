import { fetchOverpassDinoyo, fetchOverpassRoadsOnly } from './osm';
import {
  DEFAULT_DINOYO_CENTER,
  Env,
  ExecutionContextLike,
  jsonError,
  jsonResponse,
  makeRoomCodeFromName,
  readJsonBody,
  sanitizeRoomCode,
  sanitizeRoomCodeStrict,
  sanitizeRoomDisplayName,
} from './shared';

export { RoomDO } from './roomDO';
export { GlobalStateDO } from './globalDO';

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const osmCache = new Map<string, { fetchedAt: number; payload: unknown }>();

function getGlobalStub(env: Env) {
  return env.GLOBAL.get(env.GLOBAL.idFromName('global'));
}

function getRoomStub(env: Env, roomCode: string) {
  return env.ROOM.get(env.ROOM.idFromName(roomCode));
}

function registerRoomAsync(env: Env, ctx: ExecutionContextLike, roomCode: string) {
  const stub = getGlobalStub(env);
  ctx.waitUntil(
    stub
      .fetch('https://global/rooms/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: roomCode }),
      })
      .catch(() => {
        // non-fatal registry update
      })
  );
}

async function resolveRoomCodeAndBody(
  request: Request,
  queryRoom: string | null
): Promise<{ roomCode: string; forwardBody?: string }> {
  if (request.method === 'GET' || request.method === 'DELETE' || request.method === 'HEAD') {
    return { roomCode: sanitizeRoomCode(queryRoom) };
  }
  const text = await request.text();
  let roomFromBody: unknown = undefined;
  if (text.trim()) {
    try {
      const parsed = JSON.parse(text) as { room?: unknown };
      if (parsed && typeof parsed === 'object') roomFromBody = parsed.room;
    } catch {
      // let DO return clean 400
    }
  }
  return {
    roomCode: sanitizeRoomCode(roomFromBody ?? queryRoom),
    forwardBody: text,
  };
}

async function forwardToRoom(
  env: Env,
  roomCode: string,
  targetPath: string,
  request: Request,
  forwardBody?: string
): Promise<Response> {
  const stub = getRoomStub(env, roomCode);
  const headers = new Headers(request.headers);
  headers.delete('X-Is-Admin');
  headers.delete('X-User-Id');
  headers.delete('X-User-Name');
  headers.set('X-Room-Code', roomCode);
  const authHeader = headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    let isAdmin = false;
    try {
      const statusRes = await getGlobalStub(env).fetch('https://global/admin/status', {
        method: 'GET',
        headers: { Authorization: authHeader },
      });
      if (statusRes.ok) {
        const sj = (await statusRes.json()) as { authenticated?: boolean };
        if (sj.authenticated) {
          isAdmin = true;
          headers.set('X-Is-Admin', '1');
        }
      }
    } catch {
      // treat as non-admin on lookup error
    }
    if (!isAdmin && targetPath.startsWith('/buildings')) {
      try {
        const meRes = await getGlobalStub(env).fetch('https://global/auth/me', {
          method: 'GET',
          headers: { Authorization: authHeader },
        });
        if (meRes.ok) {
          const mj = (await meRes.json()) as {
            ok?: boolean;
            user?: { id?: string; name?: string };
          };
          const uid = typeof mj.user?.id === 'string' ? mj.user.id.trim().slice(0, 64) : '';
          if (uid && /^[a-zA-Z0-9._:-]+$/.test(uid)) {
            headers.set('X-User-Id', `g:${uid}`);
            const uname = typeof mj.user?.name === 'string' ? mj.user.name.trim().slice(0, 32) : '';
            if (uname) {
              headers.set('X-User-Name', encodeURIComponent(uname));
            }
          }
        }
      } catch {
        // treat as unauthenticated user on lookup error
      }
    }
  }
  const init: RequestInit = {
    method: request.method,
    headers,
  };
  if (request.method !== 'GET' && request.method !== 'HEAD' && forwardBody !== undefined) {
    init.body = forwardBody;
  }
  return stub.fetch(`https://room${targetPath}?room=${encodeURIComponent(roomCode)}`, init);
}

async function forwardToGlobal(
  env: Env,
  targetPath: string,
  request: Request
): Promise<Response> {
  const stub = getGlobalStub(env);
  return stub.fetch(`https://global${targetPath}`, request);
}

function broadcastToAllRooms(env: Env, ctx: ExecutionContextLike, payload: unknown) {
  ctx.waitUntil(
    (async () => {
      try {
        const regRes = await getGlobalStub(env).fetch('https://global/rooms');
        if (!regRes.ok) return;
        const regJson = (await regRes.json()) as { codes?: string[] };
        const codes = Array.isArray(regJson.codes) ? regJson.codes.slice(0, 50) : [];
        const body = JSON.stringify(payload);
        await Promise.all(
          codes.map((code) =>
            getRoomStub(env, code)
              .fetch(`https://room/broadcast?room=${encodeURIComponent(code)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Room-Code': code },
                body,
              })
              .catch(() => {})
          )
        );
      } catch {
        // non-fatal broadcast
      }
    })()
  );
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContextLike): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // 1. WebSocket multiplayer upgrades -> RoomDO (Hibernation API)
    if (pathname === '/ws') {
      const upgradeHeader = request.headers.get('Upgrade');
      if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
        return new Response('Expected Upgrade: websocket', { status: 426 });
      }
      const roomCode = sanitizeRoomCode(url.searchParams.get('room'));
      registerRoomAsync(env, ctx, roomCode);
      const stub = getRoomStub(env, roomCode);
      const targetUrl = `https://room/ws?room=${encodeURIComponent(roomCode)}`;
      return stub.fetch(targetUrl, {
        method: request.method,
        headers: request.headers,
      });
    }

    // 2. OpenStreetMap Overpass proxy with in-isolate cache
    if (pathname === '/api/osm/dinoyo' && request.method === 'GET') {
      const qLat = Number.parseFloat(url.searchParams.get('lat') ?? '');
      const qLon = Number.parseFloat(url.searchParams.get('lon') ?? '');
      const force = url.searchParams.get('force') === '1';
      const roadsOnly = url.searchParams.get('roadsOnly') === '1';

      const validLat = Number.isFinite(qLat) && qLat >= -85 && qLat <= 85;
      const validLon = Number.isFinite(qLon) && qLon >= -180 && qLon <= 180;
      const center =
        validLat && validLon
          ? { lat: Math.round(qLat * 100000) / 100000, lon: Math.round(qLon * 100000) / 100000 }
          : DEFAULT_DINOYO_CENTER;

      const key = `${roadsOnly ? 'r' : 'f'}:${center.lat},${center.lon}`;
      const cached = osmCache.get(key);
      if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        return jsonResponse(cached.payload);
      }

      try {
        const payload = roadsOnly
          ? await fetchOverpassRoadsOnly(center)
          : await fetchOverpassDinoyo(center);
        osmCache.set(key, { fetchedAt: Date.now(), payload });
        return jsonResponse(payload);
      } catch (err) {
        return jsonResponse({
          source: 'fallback_needed',
          center,
          reason: err instanceof Error ? err.message : 'OSM unavailable',
        });
      }
    }

    // 3. Rooms listing, creation, deletion & delete requests
    if (pathname === '/api/rooms' && request.method === 'GET') {
      const globalStub = getGlobalStub(env);
      const regRes = await globalStub.fetch('https://global/rooms');
      if (!regRes.ok) return jsonResponse({ rooms: [] });
      const regJson = (await regRes.json()) as { codes?: string[] };
      const codes = Array.isArray(regJson.codes) ? regJson.codes.slice(0, 50) : [];

      const summaries = await Promise.all(
        codes.map(async (code) => {
          try {
            const r = await getRoomStub(env, code).fetch(
              `https://room/summary?room=${encodeURIComponent(code)}`
            );
            if (!r.ok) return null;
            return (await r.json()) as {
              code: string;
              displayName?: string;
              createdBy?: string;
              createdById?: string;
              onlineCount: number;
              roadCount: number;
              buildingCount: number;
              center: { lat: number; lon: number };
              boundary?: Array<{ lat: number; lon: number }>;
              founderEarnings?: number;
              localAnnouncement?: { id: string; text: string; senderName: string; createdAt: number };
              updatedAt: number;
            };
          } catch {
            return null;
          }
        })
      );

      const rooms = summaries
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => b.onlineCount - a.onlineCount || b.updatedAt - a.updatedAt);
      return jsonResponse({ rooms });
    }

    if (pathname === '/api/rooms' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) return parsed.response;
      const name = sanitizeRoomDisplayName(parsed.data.name);
      if (name.length < 2) {
        return jsonError('Nama lokasi minimal 2 karakter.', 400);
      }
      const lat = Number(parsed.data.lat);
      const lon = Number(parsed.data.lon);
      if (
        !Number.isFinite(lat) ||
        lat < -85 ||
        lat > 85 ||
        !Number.isFinite(lon) ||
        lon < -180 ||
        lon > 180
      ) {
        return jsonError('Pilih titik koordinat lokasi di peta terlebih dahulu.', 400);
      }
      const createdBy = String(parsed.data.createdBy ?? '').trim().slice(0, 32) || 'Warga';
      const createdById =
        String(request.headers.get('X-Client-Id') ?? parsed.data.createdById ?? '')
          .trim()
          .slice(0, 64);
      const roomCode = makeRoomCodeFromName(name);

      const initHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Room-Code': roomCode,
      };
      if (createdById) initHeaders['X-Client-Id'] = createdById;
      const initRes = await getRoomStub(env, roomCode).fetch(
        `https://room/init?room=${encodeURIComponent(roomCode)}`,
        {
          method: 'POST',
          headers: initHeaders,
          body: JSON.stringify({
            displayName: name,
            createdBy,
            ...(createdById ? { createdById } : {}),
            lat,
            lon,
            ...(parsed.data.boundary !== undefined ? { boundary: parsed.data.boundary } : {}),
          }),
        }
      );
      if (!initRes.ok) {
        return initRes;
      }
      const initJson = (await initRes.json()) as {
        ok?: boolean;
        room?: unknown;
        buildings?: unknown;
      };
      await getGlobalStub(env).fetch('https://global/rooms/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: roomCode }),
      });
      return jsonResponse(
        { ok: true, room: initJson.room, buildings: initJson.buildings ?? [] },
        201
      );
    }

    if (
      pathname === '/api/rooms/delete-requests' &&
      (request.method === 'GET' || request.method === 'POST')
    ) {
      return forwardToGlobal(env, '/rooms/delete-requests', request);
    }

    const roomDelReviewApiMatch =
      /^\/api\/rooms\/delete-requests\/([a-zA-Z0-9_-]{1,64})\/review$/.exec(pathname);
    if (roomDelReviewApiMatch && request.method === 'POST') {
      const res = await forwardToGlobal(env, pathname.slice('/api'.length), request);
      if (res.ok) {
        try {
          const data = (await res.clone().json()) as {
            ok?: boolean;
            action?: string;
            roomCode?: string;
          };
          if (data.ok && data.action === 'approve' && data.roomCode) {
            const clean = sanitizeRoomCodeStrict(data.roomCode);
            if (clean) {
              ctx.waitUntil(
                getRoomStub(env, clean)
                  .fetch(`https://room/destroy?room=${encodeURIComponent(clean)}`, {
                    method: 'DELETE',
                    headers: { 'X-Room-Code': clean },
                  })
                  .catch(() => {})
              );
            }
          }
        } catch {
          // ignore
        }
      }
      return res;
    }

    const roomDeleteApiMatch = /^\/api\/rooms\/([A-Za-z0-9_-]{3,24})$/.exec(pathname);
    if (roomDeleteApiMatch && request.method === 'DELETE') {
      const clean = sanitizeRoomCodeStrict(roomDeleteApiMatch[1]);
      if (!clean) {
        return jsonError('Kode lokasi tidak valid.', 400);
      }
      const res = await forwardToGlobal(env, `/rooms/${clean}`, request);
      if (res.ok) {
        ctx.waitUntil(
          getRoomStub(env, clean)
            .fetch(`https://room/destroy?room=${encodeURIComponent(clean)}`, {
              method: 'DELETE',
              headers: { 'X-Room-Code': clean },
            })
            .catch(() => {})
        );
      }
      return res;
    }

    // 3b. Global Announcements from Pak Wali (Walikota)
    if (pathname === '/api/announcements' && request.method === 'GET') {
      return forwardToGlobal(env, '/announcements', request);
    }

    if (pathname === '/api/announcements' && request.method === 'POST') {
      const res = await forwardToGlobal(env, '/announcements', request);
      if (res.ok) {
        try {
          const data = (await res.clone().json()) as { ok?: boolean; announcement?: unknown };
          if (data.ok && data.announcement) {
            broadcastToAllRooms(env, ctx, {
              type: 'announcement:new',
              announcement: data.announcement,
            });
          }
        } catch {
          // ignore
        }
      }
      return res;
    }

    const annDeleteApiMatch = /^\/api\/announcements\/([a-zA-Z0-9_-]{1,64})$/.exec(pathname);
    if (annDeleteApiMatch && request.method === 'DELETE') {
      const res = await forwardToGlobal(env, pathname.slice('/api'.length), request);
      if (res.ok) {
        broadcastToAllRooms(env, ctx, {
          type: 'announcement:deleted',
          id: annDeleteApiMatch[1],
        });
      }
      return res;
    }

    // 4. Room-scoped endpoints -> RoomDO
    if (pathname === '/api/rooms/center' && request.method === 'POST') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      registerRoomAsync(env, ctx, roomCode);
      return forwardToRoom(env, roomCode, '/center', request, forwardBody);
    }

    if (pathname === '/api/rooms/boundary' && request.method === 'POST') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      registerRoomAsync(env, ctx, roomCode);
      return forwardToRoom(env, roomCode, '/boundary', request, forwardBody);
    }

    if (pathname === '/api/rooms/announcement' && request.method === 'POST') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      return forwardToRoom(env, roomCode, '/announcement', request, forwardBody);
    }

    if (pathname === '/api/rooms/commission/claim' && request.method === 'POST') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      return forwardToRoom(env, roomCode, '/commission/claim', request, forwardBody);
    }

    if (pathname === '/api/osm/custom-roads' && request.method === 'GET') {
      const roomCode = sanitizeRoomCode(url.searchParams.get('room'));
      const res = await getRoomStub(env, roomCode).fetch(
        `https://room/state?room=${encodeURIComponent(roomCode)}`
      );
      const data = (await res.json()) as {
        room: string;
        center: unknown;
        roads: unknown;
      };
      return jsonResponse({ room: data.room, center: data.center, roads: data.roads });
    }

    if (pathname === '/api/osm/custom-roads' && request.method === 'POST') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      registerRoomAsync(env, ctx, roomCode);
      return forwardToRoom(env, roomCode, '/roads', request, forwardBody);
    }

    const customRoadIdMatch = /^\/api\/osm\/custom-roads\/([a-zA-Z0-9_-]{1,64})$/.exec(pathname);
    if (customRoadIdMatch && (request.method === 'PUT' || request.method === 'DELETE')) {
      if (request.method === 'PUT') {
        const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
          request,
          url.searchParams.get('room')
        );
        registerRoomAsync(env, ctx, roomCode);
        return forwardToRoom(env, roomCode, `/roads/${customRoadIdMatch[1]}`, request, forwardBody);
      }
      const roomCode = sanitizeRoomCode(url.searchParams.get('room'));
      return forwardToRoom(env, roomCode, `/roads/${customRoadIdMatch[1]}`, request);
    }

    if (pathname === '/api/osm/custom-buildings' && request.method === 'GET') {
      const roomCode = sanitizeRoomCode(url.searchParams.get('room'));
      const res = await getRoomStub(env, roomCode).fetch(
        `https://room/state?room=${encodeURIComponent(roomCode)}`
      );
      const data = (await res.json()) as {
        room: string;
        center: unknown;
        buildings: unknown;
      };
      return jsonResponse({ room: data.room, center: data.center, buildings: data.buildings });
    }

    if (pathname === '/api/osm/custom-buildings' && request.method === 'POST') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      registerRoomAsync(env, ctx, roomCode);
      return forwardToRoom(env, roomCode, '/buildings', request, forwardBody);
    }

    const customBuildingIdMatch = /^\/api\/osm\/custom-buildings\/([a-zA-Z0-9_-]{1,64})$/.exec(
      pathname
    );
    if (customBuildingIdMatch && (request.method === 'PUT' || request.method === 'DELETE')) {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      registerRoomAsync(env, ctx, roomCode);
      return forwardToRoom(
        env,
        roomCode,
        `/buildings/${customBuildingIdMatch[1]}`,
        request,
        forwardBody
      );
    }

    if (pathname === '/api/osm/reset-world' && request.method === 'POST') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      return forwardToRoom(env, roomCode, '/reset', request, forwardBody);
    }

    if (pathname === '/api/osm/facility-levels' && request.method === 'GET') {
      const roomCode = sanitizeRoomCode(url.searchParams.get('room'));
      const res = await getRoomStub(env, roomCode).fetch(
        `https://room/state?room=${encodeURIComponent(roomCode)}`
      );
      const data = (await res.json()) as { room: string; facilityLevels: unknown };
      return jsonResponse({ room: data.room, facilityLevels: data.facilityLevels });
    }

    if (pathname === '/api/osm/facility-levels' && request.method === 'PUT') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      registerRoomAsync(env, ctx, roomCode);
      return forwardToRoom(env, roomCode, '/facilities', request, forwardBody);
    }

    if (pathname === '/api/osm/road-widths' && request.method === 'GET') {
      const roomCode = sanitizeRoomCode(url.searchParams.get('room'));
      const res = await getRoomStub(env, roomCode).fetch(
        `https://room/state?room=${encodeURIComponent(roomCode)}`
      );
      const data = (await res.json()) as { room: string; roadWidths?: Record<string, number> };
      return jsonResponse({ room: data.room, roadWidths: data.roadWidths ?? {} });
    }

    if (pathname === '/api/osm/road-widths' && request.method === 'PUT') {
      const { roomCode, forwardBody } = await resolveRoomCodeAndBody(
        request,
        url.searchParams.get('room')
      );
      registerRoomAsync(env, ctx, roomCode);
      return forwardToRoom(env, roomCode, '/road-widths', request, forwardBody);
    }

    // 5. Global endpoints -> GlobalStateDO
    const reviewApiMatch = /^\/api\/osm\/proposals\/([a-zA-Z0-9_-]{1,64})\/review$/.exec(pathname);
    if (reviewApiMatch && request.method === 'POST') {
      const res = await forwardToGlobal(env, pathname.slice('/api/osm'.length), request);
      if (res.ok) {
        try {
          const data = (await res.clone().json()) as {
            ok?: boolean;
            proposal?: {
              actionType?: string;
              status?: string;
              buildingId?: string;
              roomCode?: string;
            };
          };
          const prop = data.proposal;
          if (
            data.ok &&
            prop &&
            prop.actionType === 'demolish' &&
            prop.status === 'approved' &&
            typeof prop.buildingId === 'string' &&
            prop.buildingId.startsWith('cb_') &&
            /^[a-zA-Z0-9_-]{1,64}$/.test(prop.buildingId)
          ) {
            const roomCode = sanitizeRoomCode(prop.roomCode);
            ctx.waitUntil(
              getRoomStub(env, roomCode)
                .fetch(
                  `https://room/buildings/${prop.buildingId}?room=${encodeURIComponent(roomCode)}`,
                  {
                    method: 'DELETE',
                    headers: { 'X-Room-Code': roomCode, 'X-Is-Admin': '1' },
                  }
                )
                .catch(() => {
                  // non-fatal if already deleted
                })
            );
          }
        } catch {
          // ignore JSON parse issues
        }
      }
      return res;
    }

    if (
      pathname === '/api/osm/overrides' ||
      pathname.startsWith('/api/osm/overrides/') ||
      pathname === '/api/osm/proposals' ||
      pathname.startsWith('/api/osm/proposals/')
    ) {
      return forwardToGlobal(env, pathname.slice('/api/osm'.length), request);
    }

    if (pathname === '/api/auth/config' && request.method === 'GET') {
      const clientId = String(env.GOOGLE_CLIENT_ID ?? '').trim();
      return jsonResponse(
        {
          configured: clientId.length > 0,
          clientId: clientId.length > 0 ? clientId : null,
        },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (pathname === '/api/ads' && request.method === 'GET') {
      return forwardToGlobal(env, `/ads${url.search}`, request);
    }

    if (pathname === '/api/ads' && request.method === 'POST') {
      const res = await forwardToGlobal(env, '/ads', request);
      if (res.ok) {
        broadcastToAllRooms(env, ctx, { type: 'ads:changed' });
      }
      return res;
    }

    const adApiMatch = /^\/api\/ads\/([a-zA-Z0-9_-]{1,64})$/.exec(pathname);
    if (adApiMatch && (request.method === 'PUT' || request.method === 'DELETE')) {
      const res = await forwardToGlobal(env, pathname.slice('/api'.length), request);
      if (res.ok) {
        broadcastToAllRooms(env, ctx, { type: 'ads:changed' });
      }
      return res;
    }

    if (
      pathname.startsWith('/api/auth/') ||
      pathname.startsWith('/api/admin/') ||
      pathname === '/api/uploads/billboard' ||
      pathname.startsWith('/api/uploads/billboard/') ||
      pathname === '/api/uploads/video' ||
      pathname.startsWith('/api/uploads/video/') ||
      pathname === '/api/uploads/model' ||
      pathname.startsWith('/api/uploads/model/') ||
      pathname === '/api/custom-models' ||
      pathname.startsWith('/api/custom-models/') ||
      pathname === '/api/custom-character' ||
      pathname.startsWith('/api/custom-character/')
    ) {
      return forwardToGlobal(env, pathname.slice('/api'.length), request);
    }

    if (pathname.startsWith('/api/')) {
      return jsonError('Endpoint tidak ditemukan.', 404);
    }

    // 6. Static frontend SPA assets
    return env.ASSETS.fetch(request);
  },
};
