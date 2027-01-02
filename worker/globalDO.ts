import { DurableObject } from 'cloudflare:workers';
import {
  ALLOWED_KINDS,
  DEFAULT_ROOM_CODE,
  DurableObjectStateLike,
  Env,
  StoredAdSlot,
  StoredAnnouncement,
  StoredAuthUser,
  StoredOverride,
  StoredProposal,
  StoredRoomDeleteRequest,
  StoredSavedProgress,
  constantTimeEqualBytes,
  detectImageExtension,
  detectVideoExtension,
  extractBearerToken,
  hashPasscodePbkdf2,
  hexToBytes,
  jsonError,
  jsonResponse,
  randomHex,
  readJsonBody,
  sanitizeAdKind,
  sanitizeAdMediaType,
  sanitizeAdStyle,
  sanitizeAdVideoUrl,
  sanitizeAnnouncementPriority,
  sanitizeBillboardImageUrl,
  sanitizeBridgeStyle,
  sanitizeFiniteNumber,
  sanitizeGooglePictureUrl,
  sanitizeHexColor,
  sanitizeActorId,
  sanitizeRoomCode,
  sanitizeRoomCodeStrict,
  sanitizeRoomDisplayName,
  sanitizeSafeHttpsLink,
  sanitizeSavedProgress,
  sortProposals,
  timingSafeEqualStr,
  verifyGoogleIdToken,
} from './shared';

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const USER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_UPLOAD_BYTES = 1_500_000;
const MAX_VIDEO_UPLOAD_BYTES = 4_000_000;
const CHUNK_CHARS = 240_000;
const MAX_STORED_UPLOADS = 50;

type StoredAdminAuth = { salt: string; hash: string; createdAt: number };

export class GlobalStateDO extends DurableObject {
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
      CREATE TABLE IF NOT EXISTS admin_sessions (
        token TEXT PRIMARY KEY,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS room_registry (
        code TEXT PRIMARY KEY,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS uploads (
        filename TEXT PRIMARY KEY,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS upload_chunks (
        filename TEXT NOT NULL,
        idx INTEGER NOT NULL,
        data TEXT NOT NULL,
        PRIMARY KEY (filename, idx)
      );
      CREATE TABLE IF NOT EXISTS user_profiles (
        user_id TEXT PRIMARY KEY,
        email TEXT NOT NULL,
        name TEXT NOT NULL,
        picture TEXT,
        progress_json TEXT,
        updated_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS user_sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS room_delete_requests (
        id TEXT PRIMARY KEY,
        room_code TEXT NOT NULL,
        room_name TEXT NOT NULL,
        reason TEXT NOT NULL,
        submitted_by TEXT NOT NULL,
        status TEXT NOT NULL,
        admin_note TEXT,
        created_at INTEGER NOT NULL,
        reviewed_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS announcements (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        priority TEXT NOT NULL,
        created_by TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ad_slots (
        id TEXT PRIMARY KEY,
        room_code TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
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

  private readOverrides(): Record<string, StoredOverride> {
    const raw = this.getKv('overrides');
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, StoredOverride>)
        : {};
    } catch {
      return {};
    }
  }

  private writeOverrides(data: Record<string, StoredOverride>) {
    this.setKv('overrides', JSON.stringify(data));
  }

  private readProposals(): StoredProposal[] {
    const raw = this.getKv('proposals');
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StoredProposal[]) : [];
    } catch {
      return [];
    }
  }

  private writeProposals(list: StoredProposal[]) {
    this.setKv('proposals', JSON.stringify(list.slice(0, 200)));
  }

  private getEnvAdminPasscode(): string {
    return String(this.env.ADMIN_PASSCODE ?? '').trim();
  }

  private readAdminAuth(): StoredAdminAuth | null {
    const raw = this.getKv('admin_auth');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredAdminAuth>;
      if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return {
          salt: parsed.salt,
          hash: parsed.hash,
          createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
        };
      }
    } catch {
      // ignore
    }
    return null;
  }

  private getAdminAuthSource(): 'env' | 'claimed' | 'unclaimed' {
    if (this.getEnvAdminPasscode().length > 0) return 'env';
    if (this.readAdminAuth()) return 'claimed';
    return 'unclaimed';
  }

  private async verifyAdminPasscode(passcode: string): Promise<boolean> {
    if (!passcode) return false;
    const envPass = this.getEnvAdminPasscode();
    if (envPass.length > 0) {
      return timingSafeEqualStr(passcode, envPass);
    }
    const stored = this.readAdminAuth();
    if (!stored) return false;
    try {
      const derivedHex = await hashPasscodePbkdf2(passcode, stored.salt);
      return constantTimeEqualBytes(hexToBytes(derivedHex), hexToBytes(stored.hash));
    } catch {
      return false;
    }
  }

  private isTokenValid(token: string | null): boolean {
    if (!token) return false;
    const now = Date.now();
    const rows = this.ctx.storage.sql
      .exec<{ expires_at: number }>('SELECT expires_at FROM admin_sessions WHERE token = ?', token)
      .toArray();
    if (rows.length === 0) return false;
    if (now > rows[0].expires_at) {
      this.ctx.storage.sql.exec('DELETE FROM admin_sessions WHERE token = ?', token);
      return false;
    }
    return true;
  }

  private issueAdminToken(): string {
    const now = Date.now();
    this.ctx.storage.sql.exec('DELETE FROM admin_sessions WHERE expires_at < ?', now);
    const token = randomHex(32);
    this.ctx.storage.sql.exec(
      'INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)',
      token,
      now + ADMIN_SESSION_TTL_MS
    );
    return token;
  }

  private getGoogleClientId(): string {
    return String(this.env.GOOGLE_CLIENT_ID ?? '').trim();
  }

  private issueUserToken(userId: string): string {
    const now = Date.now();
    this.ctx.storage.sql.exec('DELETE FROM user_sessions WHERE expires_at < ?', now);
    const token = randomHex(32);
    this.ctx.storage.sql.exec(
      'INSERT INTO user_sessions (token, user_id, expires_at) VALUES (?, ?, ?)',
      token,
      userId,
      now + USER_SESSION_TTL_MS
    );
    return token;
  }

  private getAuthenticatedUserProfile(
    token: string | null
  ): { user: StoredAuthUser; progress: StoredSavedProgress | null } | null {
    if (!token) return null;
    const now = Date.now();
    const sessRows = this.ctx.storage.sql
      .exec<{ user_id: string; expires_at: number }>(
        'SELECT user_id, expires_at FROM user_sessions WHERE token = ?',
        token
      )
      .toArray();
    if (sessRows.length === 0) return null;
    if (now > sessRows[0].expires_at) {
      this.ctx.storage.sql.exec('DELETE FROM user_sessions WHERE token = ?', token);
      return null;
    }
    const rows = this.ctx.storage.sql
      .exec<{
        user_id: string;
        email: string;
        name: string;
        picture: string | null;
        progress_json: string | null;
      }>(
        'SELECT user_id, email, name, picture, progress_json FROM user_profiles WHERE user_id = ?',
        sessRows[0].user_id
      )
      .toArray();
    if (rows.length === 0) return null;
    const row = rows[0];
    let progress: StoredSavedProgress | null = null;
    if (row.progress_json) {
      try {
        progress = sanitizeSavedProgress(JSON.parse(row.progress_json));
      } catch {
        progress = null;
      }
    }
    return {
      user: {
        id: row.user_id,
        email: row.email,
        name: row.name,
        picture: sanitizeGooglePictureUrl(row.picture),
      },
      progress,
    };
  }

  private pruneOldUploads() {
    const rows = this.ctx.storage.sql
      .exec<{ filename: string }>('SELECT filename FROM uploads ORDER BY created_at DESC')
      .toArray();
    if (rows.length <= MAX_STORED_UPLOADS) return;
    for (const row of rows.slice(MAX_STORED_UPLOADS)) {
      this.ctx.storage.sql.exec('DELETE FROM upload_chunks WHERE filename = ?', row.filename);
      this.ctx.storage.sql.exec('DELETE FROM uploads WHERE filename = ?', row.filename);
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // Keep DEFAULT_ROOM_CODE referenced cleanly for legacy compatibility without auto-seeding
    void DEFAULT_ROOM_CODE;

    const listRoomDeleteRequests = (): StoredRoomDeleteRequest[] => {
      const rows = this.ctx.storage.sql
        .exec<{
          id: string;
          room_code: string;
          room_name: string;
          reason: string;
          submitted_by: string;
          status: string;
          admin_note: string | null;
          created_at: number;
          reviewed_at: number | null;
        }>(
          'SELECT id, room_code, room_name, reason, submitted_by, status, admin_note, created_at, reviewed_at FROM room_delete_requests ORDER BY CASE status WHEN \'pending\' THEN 0 WHEN \'approved\' THEN 1 ELSE 2 END, created_at DESC LIMIT 100'
        )
        .toArray();
      return rows.map((r) => ({
        id: r.id,
        roomCode: r.room_code,
        roomName: r.room_name,
        reason: r.reason,
        submittedBy: r.submitted_by,
        status:
          r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending',
        ...(r.admin_note ? { adminNote: r.admin_note } : {}),
        createdAt: r.created_at,
        ...(r.reviewed_at ? { reviewedAt: r.reviewed_at } : {}),
      }));
    };

    // Room registry
    if (path === '/rooms/register' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 8 * 1024);
      if (!parsed.ok) return parsed.response;
      const code = sanitizeRoomCode(parsed.data.code);
      this.ctx.storage.sql.exec(
        'INSERT INTO room_registry (code, updated_at) VALUES (?, ?) ON CONFLICT(code) DO UPDATE SET updated_at = excluded.updated_at',
        code,
        Date.now()
      );
      return jsonResponse({ ok: true, code });
    }

    if (path === '/rooms' && request.method === 'GET') {
      const rows = this.ctx.storage.sql
        .exec<{ code: string }>('SELECT code FROM room_registry ORDER BY updated_at DESC LIMIT 50')
        .toArray();
      return jsonResponse({ codes: rows.map((r) => r.code) });
    }

    // Room delete requests (User submit + Public list + Admin review)
    if (path === '/rooms/delete-requests' && request.method === 'GET') {
      const requests = listRoomDeleteRequests();
      return jsonResponse({
        requests,
        pendingCount: requests.filter((r) => r.status === 'pending').length,
      });
    }

    if (path === '/rooms/delete-requests' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 8 * 1024);
      if (!parsed.ok) return parsed.response;
      const roomCode = sanitizeRoomCodeStrict(parsed.data.roomCode);
      if (!roomCode) {
        return jsonError('Kode lokasi tidak valid.', 400);
      }
      const roomName = sanitizeRoomDisplayName(parsed.data.roomName) || roomCode;
      const reason = String(parsed.data.reason ?? '').trim().slice(0, 200);
      const submittedBy = String(parsed.data.submittedBy ?? '').trim().slice(0, 32) || 'Warga';
      if (reason.length < 3) {
        return jsonError('Tuliskan alasan penghapusan lokasi minimal 3 karakter.', 400);
      }
      const exists = this.ctx.storage.sql
        .exec<{ code: string }>('SELECT code FROM room_registry WHERE code = ?', roomCode)
        .toArray();
      if (exists.length === 0) {
        return jsonError('Lokasi tersebut tidak ditemukan atau sudah dihapus.', 404);
      }
      const id = `rdel_${Date.now()}_${randomHex(3)}`;
      const now = Date.now();
      this.ctx.storage.sql.exec(
        'INSERT INTO room_delete_requests (id, room_code, room_name, reason, submitted_by, status, admin_note, created_at, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, NULL)',
        id,
        roomCode,
        roomName,
        reason,
        submittedBy,
        'pending',
        now
      );
      const requests = listRoomDeleteRequests();
      return jsonResponse(
        {
          ok: true,
          request: requests.find((r) => r.id === id),
          requests,
          pendingCount: requests.filter((r) => r.status === 'pending').length,
        },
        201
      );
    }

    const roomDelReviewMatch = /^\/rooms\/delete-requests\/([a-zA-Z0-9_-]{1,64})\/review$/.exec(path);
    if (roomDelReviewMatch && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan. Silakan masuk sebagai Admin.', 401);
      }
      const id = roomDelReviewMatch[1];
      const parsed = await readJsonBody(request, 8 * 1024);
      if (!parsed.ok) return parsed.response;
      const action = String(parsed.data.action ?? '');
      const adminNote = String(parsed.data.adminNote ?? '').trim().slice(0, 140);
      if (action !== 'approve' && action !== 'reject') {
        return jsonError('Aksi harus "approve" atau "reject".', 400);
      }
      const found = this.ctx.storage.sql
        .exec<{ id: string; room_code: string; status: string }>(
          'SELECT id, room_code, status FROM room_delete_requests WHERE id = ?',
          id
        )
        .toArray();
      if (found.length === 0) {
        return jsonError('Pengajuan hapus lokasi tidak ditemukan.', 404);
      }
      if (found[0].status !== 'pending') {
        return jsonError('Pengajuan ini sudah ditinjau sebelumnya.', 409);
      }
      const now = Date.now();
      const nextStatus = action === 'approve' ? 'approved' : 'rejected';
      this.ctx.storage.sql.exec(
        'UPDATE room_delete_requests SET status = ?, admin_note = ?, reviewed_at = ? WHERE id = ?',
        nextStatus,
        adminNote || null,
        now,
        id
      );
      if (action === 'approve') {
        this.ctx.storage.sql.exec('DELETE FROM room_registry WHERE code = ?', found[0].room_code);
        this.ctx.storage.sql.exec(
          "UPDATE room_delete_requests SET status = 'approved', admin_note = COALESCE(admin_note, ?), reviewed_at = ? WHERE room_code = ? AND status = 'pending'",
          'Lokasi sudah dihapus oleh Admin.',
          now,
          found[0].room_code
        );
      }
      const requests = listRoomDeleteRequests();
      return jsonResponse({
        ok: true,
        roomCode: found[0].room_code,
        action,
        requests,
        pendingCount: requests.filter((r) => r.status === 'pending').length,
      });
    }

    const roomDeleteMatch = /^\/rooms\/([A-Za-z0-9_-]{3,24})$/.exec(path);
    if (roomDeleteMatch && request.method === 'DELETE') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk menghapus lokasi secara langsung.', 401);
      }
      const roomCode = sanitizeRoomCodeStrict(roomDeleteMatch[1]);
      if (!roomCode) {
        return jsonError('Kode lokasi tidak valid.', 400);
      }
      const existing = this.ctx.storage.sql
        .exec<{ code: string }>('SELECT code FROM room_registry WHERE code = ?', roomCode)
        .toArray();
      if (existing.length === 0) {
        return jsonError('Lokasi tidak ditemukan.', 404);
      }
      const now = Date.now();
      this.ctx.storage.sql.exec('DELETE FROM room_registry WHERE code = ?', roomCode);
      this.ctx.storage.sql.exec(
        "UPDATE room_delete_requests SET status = 'approved', admin_note = COALESCE(admin_note, ?), reviewed_at = ? WHERE room_code = ? AND status = 'pending'",
        'Dihapus langsung oleh Admin.',
        now,
        roomCode
      );
      const requests = listRoomDeleteRequests();
      return jsonResponse({
        ok: true,
        deletedRoom: roomCode,
        requests,
        pendingCount: requests.filter((r) => r.status === 'pending').length,
      });
    }

    // Announcements from Pak Wali (Walikota)
    const listAnnouncements = (): StoredAnnouncement[] => {
      const rows = this.ctx.storage.sql
        .exec<{
          id: string;
          title: string;
          body: string;
          priority: string;
          created_by: string;
          created_at: number;
        }>(
          'SELECT id, title, body, priority, created_by, created_at FROM announcements ORDER BY created_at DESC LIMIT 20'
        )
        .toArray();
      return rows.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        priority: sanitizeAnnouncementPriority(r.priority),
        createdBy: r.created_by,
        createdAt: r.created_at,
      }));
    };

    if (path === '/announcements' && request.method === 'GET') {
      return jsonResponse({ announcements: listAnnouncements() });
    }

    if (path === '/announcements' && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Pak Wali (Admin) diperlukan untuk mengirim pengumuman.', 401);
      }
      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) return parsed.response;
      const title = String(parsed.data.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const body = String(parsed.data.body ?? '').trim().slice(0, 400);
      const priority = sanitizeAnnouncementPriority(parsed.data.priority);
      const createdBy = 'Pak Wali (Walikota)';
      if (title.length < 2) {
        return jsonError('Judul pengumuman minimal 2 karakter.', 400);
      }
      if (body.length < 3) {
        return jsonError('Isi pengumuman minimal 3 karakter.', 400);
      }
      const id = `ann_${Date.now()}_${randomHex(3)}`;
      const createdAt = Date.now();
      this.ctx.storage.sql.exec(
        'INSERT INTO announcements (id, title, body, priority, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        id,
        title,
        body,
        priority,
        createdBy,
        createdAt
      );
      // Keep the latest 40 rows to stay tidy
      this.ctx.storage.sql.exec(
        'DELETE FROM announcements WHERE id NOT IN (SELECT id FROM announcements ORDER BY created_at DESC LIMIT 40)'
      );
      const announcement: StoredAnnouncement = {
        id,
        title,
        body,
        priority,
        createdBy,
        createdAt,
      };
      return jsonResponse(
        {
          ok: true,
          announcement,
          announcements: listAnnouncements(),
        },
        201
      );
    }

    const annDeleteMatch = /^\/announcements\/([a-zA-Z0-9_-]{1,64})$/.exec(path);
    if (annDeleteMatch && request.method === 'DELETE') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Pak Wali (Admin) diperlukan untuk menghapus pengumuman.', 401);
      }
      const annId = annDeleteMatch[1];
      this.ctx.storage.sql.exec('DELETE FROM announcements WHERE id = ?', annId);
      return jsonResponse({
        ok: true,
        deletedId: annId,
        announcements: listAnnouncements(),
      });
    }

    // Multi-slot Ads & Videotron CRUD
    const listAdSlots = (roomFilter?: string, includeAll = false): StoredAdSlot[] => {
      const rows = this.ctx.storage.sql
        .exec<{ payload_json: string }>('SELECT payload_json FROM ad_slots ORDER BY updated_at DESC LIMIT 60')
        .toArray();
      const now = Date.now();
      const result: StoredAdSlot[] = [];
      for (const r of rows) {
        try {
          const parsed = JSON.parse(r.payload_json) as StoredAdSlot;
          if (!parsed || typeof parsed.id !== 'string') continue;
          if (!includeAll) {
            if (!parsed.enabled) continue;
            if (parsed.expiresAt && parsed.expiresAt < now) continue;
          }
          if (roomFilter && parsed.roomCode && parsed.roomCode !== roomFilter) {
            continue;
          }
          result.push(parsed);
        } catch {
          // skip corrupt row
        }
      }
      return result;
    };

    const buildAdFromInput = (
      data: Record<string, unknown>,
      existing?: StoredAdSlot
    ): { ok: true; slot: StoredAdSlot } | { ok: false; error: string } => {
      const kind = sanitizeAdKind(data.kind ?? existing?.kind);
      const style = sanitizeAdStyle(data.style ?? existing?.style, kind);
      const mediaType = sanitizeAdMediaType(data.mediaType ?? existing?.mediaType);
      const title = String(data.title ?? existing?.title ?? '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 64);
      if (title.length < 2) {
        return { ok: false, error: 'Judul iklan minimal 2 karakter.' };
      }
      const description =
        typeof data.description === 'string'
          ? data.description.trim().slice(0, 260) || undefined
          : existing?.description;
      const linkUrl =
        data.linkUrl !== undefined
          ? sanitizeSafeHttpsLink(data.linkUrl)
          : existing?.linkUrl;

      let mediaUrl = '';
      let slideUrls: string[] | undefined;

      if (mediaType === 'promo') {
        mediaUrl = '';
      } else if (mediaType === 'video') {
        const cleanVideo = sanitizeAdVideoUrl(data.mediaUrl ?? existing?.mediaUrl);
        if (!cleanVideo) {
          return {
            ok: false,
            error: 'Video harus dari upload MP4/WebM atau link HTTPS langsung (.mp4/.webm).',
          };
        }
        mediaUrl = cleanVideo;
      } else if (mediaType === 'slideshow') {
        const rawSlides = Array.isArray(data.slideUrls)
          ? data.slideUrls
          : existing?.slideUrls ?? [];
        const cleanSlides = rawSlides
          .map((u) => sanitizeBillboardImageUrl(u))
          .filter((u): u is string => Boolean(u))
          .slice(0, 6);
        if (cleanSlides.length === 0) {
          return { ok: false, error: 'Tambahkan minimal 1 gambar untuk slideshow videotron.' };
        }
        slideUrls = cleanSlides;
        mediaUrl = cleanSlides[0];
      } else {
        const cleanImg = sanitizeBillboardImageUrl(data.mediaUrl ?? existing?.mediaUrl);
        if (!cleanImg) {
          return { ok: false, error: 'Unggah gambar PNG/JPG/WEBP yang valid terlebih dahulu.' };
        }
        mediaUrl = cleanImg;
      }

      const rawRoom = typeof data.roomCode === 'string' ? data.roomCode.trim() : existing?.roomCode ?? '';
      const roomCode = rawRoom ? sanitizeRoomCode(rawRoom) : '';
      const defaultW =
        kind === 'videotron' ? 7.6 : kind === 'billboard' ? 6.4 : kind === 'spanduk' ? 7.2 : kind === 'tembok' ? 4.2 : kind === 'umbul_umbul' ? 1.0 : kind === 'pohon_tiang' ? 0.9 : 2.2;
      const defaultH =
        kind === 'videotron' ? 4.2 : kind === 'billboard' ? 3.2 : kind === 'spanduk' ? 1.5 : kind === 'tembok' ? 2.4 : kind === 'umbul_umbul' ? 3.6 : kind === 'pohon_tiang' ? 1.2 : 0.9;
      const defaultY =
        kind === 'videotron' ? 5.6 : kind === 'billboard' ? 4.8 : kind === 'spanduk' ? 4.3 : kind === 'tembok' ? 2.2 : kind === 'umbul_umbul' ? 2.1 : kind === 'pohon_tiang' ? 1.7 : 0.8;

      const rawExp = data.expiresAt;
      let expiresAt: number | null = existing?.expiresAt ?? null;
      if (rawExp === null || rawExp === '') {
        expiresAt = null;
      } else if (typeof rawExp === 'number' && Number.isFinite(rawExp) && rawExp > 0) {
        expiresAt = Math.floor(rawExp);
      }

      const now = Date.now();
      return {
        ok: true,
        slot: {
          id: existing?.id ?? `ad_${now}_${randomHex(3)}`,
          roomCode,
          title,
          description,
          linkUrl,
          kind,
          style,
          mediaType,
          mediaUrl,
          slideUrls,
          x: sanitizeFiniteNumber(data.x ?? existing?.x, 0, -450, 450),
          z: sanitizeFiniteNumber(data.z ?? existing?.z, 0, -450, 450),
          y: sanitizeFiniteNumber(data.y ?? existing?.y, defaultY, 0.3, 18),
          rotY: sanitizeFiniteNumber(data.rotY ?? existing?.rotY, 0, -Math.PI * 2, Math.PI * 2),
          width: sanitizeFiniteNumber(data.width ?? existing?.width, defaultW, 0.5, 18),
          height: sanitizeFiniteNumber(data.height ?? existing?.height, defaultH, 0.5, 10),
          opacity: sanitizeFiniteNumber(data.opacity ?? existing?.opacity, 0.96, 0.35, 1),
          expiresAt,
          enabled: typeof data.enabled === 'boolean' ? data.enabled : existing?.enabled ?? true,
          createdBy: existing?.createdBy ?? 'Pak Wali (Admin)',
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        },
      };
    };

    if (path === '/ads' && request.method === 'GET') {
      const roomParam = url.searchParams.get('room');
      const roomFilter = roomParam ? sanitizeRoomCode(roomParam) : undefined;
      const includeAll =
        url.searchParams.get('all') === '1' && this.isTokenValid(extractBearerToken(request));
      return jsonResponse({ ads: listAdSlots(roomFilter, includeAll) });
    }

    if (path === '/ads' && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk memasang iklan.', 401);
      }
      const parsed = await readJsonBody(request, 64 * 1024);
      if (!parsed.ok) return parsed.response;
      const countRow = this.ctx.storage.sql
        .exec<{ c: number }>('SELECT COUNT(*) as c FROM ad_slots')
        .toArray();
      if ((countRow[0]?.c ?? 0) >= 40) {
        return jsonError('Slot iklan maksimal 40. Hapus iklan lama terlebih dahulu.', 400);
      }
      const built = buildAdFromInput(parsed.data);
      if (!built.ok) return jsonError(built.error, 400);
      this.ctx.storage.sql.exec(
        'INSERT INTO ad_slots (id, room_code, payload_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        built.slot.id,
        built.slot.roomCode,
        JSON.stringify(built.slot),
        built.slot.createdAt,
        built.slot.updatedAt
      );
      return jsonResponse(
        { ok: true, ad: built.slot, ads: listAdSlots(undefined, true) },
        201
      );
    }

    const adItemMatch = /^\/ads\/([a-zA-Z0-9_-]{1,64})$/.exec(path);
    if (adItemMatch && request.method === 'PUT') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk mengubah iklan.', 401);
      }
      const adId = adItemMatch[1];
      const existingRows = this.ctx.storage.sql
        .exec<{ payload_json: string }>('SELECT payload_json FROM ad_slots WHERE id = ?', adId)
        .toArray();
      if (existingRows.length === 0) return jsonError('Iklan tidak ditemukan.', 404);
      let existing: StoredAdSlot;
      try {
        existing = JSON.parse(existingRows[0].payload_json) as StoredAdSlot;
      } catch {
        return jsonError('Data iklan rusak.', 500);
      }
      const parsed = await readJsonBody(request, 64 * 1024);
      if (!parsed.ok) return parsed.response;
      const built = buildAdFromInput(parsed.data, existing);
      if (!built.ok) return jsonError(built.error, 400);
      this.ctx.storage.sql.exec(
        'UPDATE ad_slots SET room_code = ?, payload_json = ?, updated_at = ? WHERE id = ?',
        built.slot.roomCode,
        JSON.stringify(built.slot),
        built.slot.updatedAt,
        adId
      );
      return jsonResponse({ ok: true, ad: built.slot, ads: listAdSlots(undefined, true) });
    }

    if (adItemMatch && request.method === 'DELETE') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk menghapus iklan.', 401);
      }
      const adId = adItemMatch[1];
      this.ctx.storage.sql.exec('DELETE FROM ad_slots WHERE id = ?', adId);
      return jsonResponse({ ok: true, deletedId: adId, ads: listAdSlots(undefined, true) });
    }

    // Admin auth endpoints
    if (path === '/admin/status' && request.method === 'GET') {
      const source = this.getAdminAuthSource();
      const token = extractBearerToken(request);
      return jsonResponse({
        configured: source !== 'unclaimed',
        source,
        authenticated: this.isTokenValid(token),
      });
    }

    if (path === '/admin/claim' && request.method === 'POST') {
      if (this.getAdminAuthSource() !== 'unclaimed') {
        return jsonError('Password Admin sudah dikonfigurasi. Silakan masuk.', 403);
      }
      const parsed = await readJsonBody(request, 8 * 1024);
      if (!parsed.ok) return parsed.response;
      const password = String(parsed.data.password ?? '');
      if (password.length < 6 || password.length > 128) {
        return jsonError('Password Admin minimal 6 karakter.', 400);
      }
      const salt = randomHex(16);
      const hash = await hashPasscodePbkdf2(password, salt);
      const record: StoredAdminAuth = { salt, hash, createdAt: Date.now() };
      const inserted = this.ctx.storage.sql.exec(
        "INSERT OR IGNORE INTO kv (key, value) VALUES ('admin_auth', ?)",
        JSON.stringify(record)
      );
      void inserted;
      const stored = this.readAdminAuth();
      if (!stored || stored.hash !== hash) {
        return jsonError('Admin sudah diklaim lebih dulu.', 409);
      }
      const token = this.issueAdminToken();
      return jsonResponse({ ok: true, token, source: 'claimed' }, 201);
    }

    if (path === '/admin/login' && request.method === 'POST') {
      const source = this.getAdminAuthSource();
      if (source === 'unclaimed') {
        return jsonError('Belum ada password Admin. Buat password pertama dulu.', 400);
      }
      const parsed = await readJsonBody(request, 8 * 1024);
      if (!parsed.ok) return parsed.response;
      const password = String(parsed.data.password ?? '');
      const ok = await this.verifyAdminPasscode(password);
      if (!ok) {
        return jsonError('Password Admin salah.', 401);
      }
      const token = this.issueAdminToken();
      return jsonResponse({ ok: true, token, source });
    }

    if (path === '/admin/logout' && request.method === 'POST') {
      const token = extractBearerToken(request);
      if (token) {
        this.ctx.storage.sql.exec('DELETE FROM admin_sessions WHERE token = ?', token);
      }
      return jsonResponse({ ok: true });
    }

    // Google Sign-In & Cloud Profile endpoints
    if (path === '/auth/config' && request.method === 'GET') {
      const clientId = this.getGoogleClientId();
      return jsonResponse(
        {
          configured: clientId.length > 0,
          clientId: clientId.length > 0 ? clientId : null,
        },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (path === '/auth/google' && request.method === 'POST') {
      const clientId = this.getGoogleClientId();
      if (!clientId) {
        return jsonError('Login Google belum diaktifkan. Atur GOOGLE_CLIENT_ID di server.', 503);
      }
      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) return parsed.response;
      const credential = typeof parsed.data.credential === 'string' ? parsed.data.credential : '';
      const identity = await verifyGoogleIdToken(credential, clientId);
      if (!identity) {
        return jsonError('Token Google tidak valid atau sudah kedaluwarsa.', 401);
      }
      const now = Date.now();
      this.ctx.storage.sql.exec(
        `INSERT INTO user_profiles (user_id, email, name, picture, progress_json, updated_at, created_at)
         VALUES (?, ?, ?, ?, NULL, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           email = excluded.email,
           name = excluded.name,
           picture = excluded.picture,
           updated_at = excluded.updated_at`,
        identity.sub,
        identity.email,
        identity.name,
        identity.picture,
        now,
        now
      );
      const token = this.issueUserToken(identity.sub);
      const loaded = this.getAuthenticatedUserProfile(token);
      if (!loaded) {
        return jsonError('Gagal memuat profil akun.', 500);
      }
      return jsonResponse({
        ok: true,
        token,
        user: loaded.user,
        progress: loaded.progress,
      });
    }

    if (path === '/auth/me' && request.method === 'GET') {
      const loaded = this.getAuthenticatedUserProfile(extractBearerToken(request));
      if (!loaded) {
        return jsonError('Sesi tidak valid. Silakan masuk ulang dengan Google.', 401);
      }
      return jsonResponse({
        ok: true,
        user: loaded.user,
        progress: loaded.progress,
      });
    }

    if (path === '/auth/profile' && request.method === 'PUT') {
      const loaded = this.getAuthenticatedUserProfile(extractBearerToken(request));
      if (!loaded) {
        return jsonError('Sesi tidak valid. Silakan masuk ulang dengan Google.', 401);
      }
      const parsed = await readJsonBody(request, 32 * 1024);
      if (!parsed.ok) return parsed.response;
      const cleanProgress = sanitizeSavedProgress(parsed.data.progress ?? parsed.data);
      if (!cleanProgress) {
        return jsonError('Data progres tidak valid.', 400);
      }
      const now = Date.now();
      this.ctx.storage.sql.exec(
        'UPDATE user_profiles SET progress_json = ?, updated_at = ? WHERE user_id = ?',
        JSON.stringify(cleanProgress),
        now,
        loaded.user.id
      );
      return jsonResponse({
        ok: true,
        user: loaded.user,
        progress: cleanProgress,
      });
    }

    if (path === '/auth/logout' && request.method === 'POST') {
      const token = extractBearerToken(request);
      if (token) {
        this.ctx.storage.sql.exec('DELETE FROM user_sessions WHERE token = ?', token);
      }
      return jsonResponse({ ok: true });
    }

    // Overrides
    if (path === '/overrides' && request.method === 'GET') {
      const overrides = this.readOverrides();
      const pendingCount = this.readProposals().filter((p) => p.status === 'pending').length;
      return jsonResponse({ overrides, pendingCount });
    }

    if (path === '/overrides' && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan. Silakan masuk sebagai Admin.', 401);
      }
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const incoming = parsed.data.overrides;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        return jsonError('Invalid overrides payload', 400);
      }
      const clean: Record<string, StoredOverride> = {};
      for (const [k, val] of Object.entries(incoming as Record<string, unknown>)) {
        if (!val || typeof val !== 'object') continue;
        const item = val as {
          label?: unknown;
          kind?: unknown;
          style?: unknown;
          color?: unknown;
          demolished?: unknown;
        };
        const kind = String(item.kind ?? 'house');
        const label = String(item.label ?? '').trim().slice(0, 48);
        if (!ALLOWED_KINDS.has(kind)) continue;
        const cleanId = k.slice(0, 64);
        const cleanStyle = sanitizeBridgeStyle(item.style);
        const cleanColor = sanitizeHexColor(item.color);
        clean[cleanId] = {
          buildingId: cleanId,
          label,
          kind,
          ...(cleanStyle ? { style: cleanStyle } : {}),
          ...(cleanColor ? { color: cleanColor } : {}),
          ...(item.demolished === true ? { demolished: true } : {}),
        };
      }
      this.writeOverrides(clean);
      return jsonResponse({ ok: true, overrides: clean });
    }

    const overrideIdMatch = /^\/overrides\/([a-zA-Z0-9_-]{1,64})$/.exec(path);
    if (overrideIdMatch && request.method === 'PUT') {
      const buildingId = overrideIdMatch[1];
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const kind = String(parsed.data.kind ?? 'house').trim();
      const label = String(parsed.data.label ?? '').trim().slice(0, 48);
      if (!ALLOWED_KINDS.has(kind)) {
        return jsonError('Jenis bangunan tidak valid.', 400);
      }
      const cleanStyle = sanitizeBridgeStyle(parsed.data.style);
      const cleanColor = sanitizeHexColor(parsed.data.color);
      if (!label && kind === 'house' && !cleanStyle && !cleanColor) {
        return jsonError('Isi label bangunan atau pilih jenis khusus.', 400);
      }
      if (parsed.data.demolished === true && !this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk menghancurkan objek.', 401);
      }
      const current = this.readOverrides();
      current[buildingId] = {
        buildingId,
        label,
        kind,
        ...(cleanStyle ? { style: cleanStyle } : {}),
        ...(cleanColor ? { color: cleanColor } : {}),
        ...(parsed.data.demolished === true ? { demolished: true } : {}),
      };
      this.writeOverrides(current);
      return jsonResponse({ ok: true, override: current[buildingId], overrides: current });
    }

    if (overrideIdMatch && request.method === 'DELETE') {
      const buildingId = overrideIdMatch[1];
      const current = this.readOverrides();
      if (!(buildingId in current)) {
        return jsonError('Bangunan override tidak ditemukan.', 404);
      }
      delete current[buildingId];
      this.writeOverrides(current);
      return jsonResponse({ ok: true, overrides: current });
    }

    // Proposals: Admin sees all; regular citizens see only their own proposals
    if (path === '/proposals' && request.method === 'GET') {
      const isAdmin = this.isTokenValid(extractBearerToken(request));
      const all = sortProposals(this.readProposals());
      let visible: StoredProposal[];
      if (isAdmin) {
        visible = all.slice(0, 100);
      } else {
        const actorId =
          sanitizeActorId(request.headers.get('X-Client-Id')) ||
          sanitizeActorId(url.searchParams.get('actorId'));
        visible = actorId
          ? all.filter((p) => p.submittedById && p.submittedById === actorId).slice(0, 100)
          : [];
      }
      return jsonResponse({
        proposals: visible,
        pendingCount: visible.filter((p) => p.status === 'pending').length,
      });
    }

    if (path === '/proposals' && request.method === 'POST') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      const isAdmin = this.isTokenValid(extractBearerToken(request));
      const actorId =
        sanitizeActorId(request.headers.get('X-Client-Id')) ||
        sanitizeActorId(body.submittedById);
      const buildingId = String(body.buildingId ?? '').trim().slice(0, 64);
      const actionType = body.actionType === 'demolish' ? 'demolish' : 'modify';
      const roomCode = sanitizeRoomCode(body.roomCode ?? body.room);
      const currentKindRaw = String(body.currentKind ?? '').trim();
      const currentKind = ALLOWED_KINDS.has(currentKindRaw) ? currentKindRaw : 'house';
      const proposedLabel = String(body.proposedLabel ?? '').trim().slice(0, 48);
      const proposedKindRaw = String(
        body.proposedKind ?? (actionType === 'demolish' ? currentKind : '')
      ).trim();
      const proposedKind = ALLOWED_KINDS.has(proposedKindRaw) ? proposedKindRaw : '';
      const reason = String(body.reason ?? '').trim().slice(0, 200);
      const submittedBy = String(body.submittedBy ?? '').trim().slice(0, 40) || 'Warga Dinoyo';

      if (!buildingId || !/^[a-zA-Z0-9_-]+$/.test(buildingId)) {
        return jsonError('ID bangunan tidak valid.', 400);
      }
      if (!ALLOWED_KINDS.has(proposedKind)) {
        return jsonError('Jenis bangunan tidak valid.', 400);
      }
      if (actionType === 'demolish') {
        if (reason.length < 3) {
          return jsonError('Tulis alasan penghancuran bangunan minimal 3 karakter.', 400);
        }
      } else if (!proposedLabel && proposedKind === 'house') {
        return jsonError('Isi nama/label baru atau pilih jenis bangunan khusus.', 400);
      }

      const overrides = this.readOverrides();
      const existingOv = overrides[buildingId];
      const proposals = this.readProposals();
      const currentLabel =
        existingOv?.label ??
        (typeof body.currentLabel === 'string' ? body.currentLabel.trim().slice(0, 48) : undefined);

      const newProposal: StoredProposal = {
        id: `prop_${Date.now()}_${randomHex(3)}`,
        buildingId,
        actionType,
        ...(actionType === 'demolish' ? { roomCode } : {}),
        currentLabel: currentLabel || undefined,
        currentKind: existingOv?.kind ?? currentKind,
        proposedLabel:
          actionType === 'demolish' ? proposedLabel || currentLabel || 'Bangunan' : proposedLabel,
        proposedKind,
        reason: reason || undefined,
        submittedBy,
        ...(actorId ? { submittedById: actorId } : {}),
        status: 'pending',
        createdAt: Date.now(),
      };
      const next = sortProposals([newProposal, ...proposals]);
      this.writeProposals(next);
      const visible = isAdmin
        ? next.slice(0, 100)
        : actorId
          ? next.filter((p) => p.submittedById && p.submittedById === actorId).slice(0, 100)
          : [newProposal];
      return jsonResponse(
        {
          ok: true,
          proposal: newProposal,
          proposals: visible,
          pendingCount: visible.filter((p) => p.status === 'pending').length,
        },
        201
      );
    }

    const reviewMatch = /^\/proposals\/([a-zA-Z0-9_-]{1,64})\/review$/.exec(path);
    if (reviewMatch && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan. Silakan masuk sebagai Admin.', 401);
      }
      const id = reviewMatch[1];
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const action = String(parsed.data.action ?? '');
      const adminNote = String(parsed.data.adminNote ?? '').trim().slice(0, 140);
      if (action !== 'approve' && action !== 'reject') {
        return jsonError('Aksi harus "approve" atau "reject".', 400);
      }

      const proposals = this.readProposals();
      const idx = proposals.findIndex((p) => p.id === id);
      if (idx === -1) return jsonError('Usulan tidak ditemukan.', 404);
      const target = proposals[idx];
      if (target.status !== 'pending') {
        return jsonError('Usulan ini sudah ditinjau sebelumnya.', 409);
      }

      const updated: StoredProposal = {
        ...target,
        status: action === 'approve' ? 'approved' : 'rejected',
        adminNote: adminNote || undefined,
        reviewedAt: Date.now(),
      };
      proposals[idx] = updated;

      const overrides = this.readOverrides();
      if (action === 'approve') {
        if (target.actionType === 'demolish') {
          if (!target.buildingId.startsWith('cb_')) {
            overrides[target.buildingId] = {
              buildingId: target.buildingId,
              label: target.currentLabel ?? target.proposedLabel ?? '',
              kind: target.currentKind ?? target.proposedKind ?? 'house',
              demolished: true,
            };
            this.writeOverrides(overrides);
          }
        } else {
          overrides[target.buildingId] = {
            buildingId: target.buildingId,
            label: target.proposedLabel,
            kind: target.proposedKind,
          };
          this.writeOverrides(overrides);
        }
      }

      const sorted = sortProposals(proposals);
      this.writeProposals(sorted);
      return jsonResponse({
        ok: true,
        proposal: updated,
        overrides,
        proposals: sorted.slice(0, 100),
        pendingCount: sorted.filter((p) => p.status === 'pending').length,
      });
    }

    // Billboard image uploads (chunked base64 in SQLite — no R2 required)
    if (path === '/uploads/billboard' && request.method === 'POST') {
      const parsed = await readJsonBody(request, 2_500_000);
      if (!parsed.ok) return parsed.response;
      const dataUrl = typeof parsed.data.dataUrl === 'string' ? parsed.data.dataUrl.trim() : '';
      const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        return jsonError('Format gambar harus PNG, JPG, atau WEBP.', 400);
      }
      const b64 = match[2];
      let binary: string;
      try {
        binary = atob(b64);
      } catch {
        return jsonError('Data gambar tidak valid.', 400);
      }
      if (binary.length === 0 || binary.length > MAX_UPLOAD_BYTES) {
        return jsonError('Ukuran gambar maksimal 1.5 MB.', 413);
      }
      const headerBytes = new Uint8Array(Math.min(16, binary.length));
      for (let i = 0; i < headerBytes.length; i++) {
        headerBytes[i] = binary.charCodeAt(i);
      }
      const detected = detectImageExtension(headerBytes);
      if (!detected) {
        return jsonError('Isi file bukan gambar PNG/JPG/WEBP yang valid.', 400);
      }

      const filename = `${crypto.randomUUID()}.${detected.ext}`;
      this.ctx.storage.sql.exec(
        'INSERT INTO uploads (filename, mime, size, created_at) VALUES (?, ?, ?, ?)',
        filename,
        detected.mime,
        binary.length,
        Date.now()
      );
      let idx = 0;
      for (let offset = 0; offset < b64.length; offset += CHUNK_CHARS) {
        this.ctx.storage.sql.exec(
          'INSERT INTO upload_chunks (filename, idx, data) VALUES (?, ?, ?)',
          filename,
          idx,
          b64.slice(offset, offset + CHUNK_CHARS)
        );
        idx += 1;
      }
      this.pruneOldUploads();
      return jsonResponse({ ok: true, imageUrl: `/api/uploads/billboard/${filename}` }, 201);
    }

    const uploadGetMatch = /^\/uploads\/billboard\/([a-f0-9-]{36}\.(?:png|jpg|webp))$/.exec(path);
    if (uploadGetMatch && request.method === 'GET') {
      const filename = uploadGetMatch[1];
      const meta = this.ctx.storage.sql
        .exec<{ mime: string }>('SELECT mime FROM uploads WHERE filename = ?', filename)
        .toArray();
      if (meta.length === 0) {
        return jsonError('Gambar tidak ditemukan.', 404);
      }
      const chunks = this.ctx.storage.sql
        .exec<{ data: string }>(
          'SELECT data FROM upload_chunks WHERE filename = ? ORDER BY idx ASC',
          filename
        )
        .toArray();
      const b64 = chunks.map((c) => c.data).join('');
      let binary: string;
      try {
        binary = atob(b64);
      } catch {
        return jsonError('Data gambar rusak.', 500);
      }
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        out[i] = binary.charCodeAt(i);
      }
      return new Response(out, {
        status: 200,
        headers: {
          'Content-Type': meta[0].mime,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    // Videotron video uploads (Admin only, MP4/WebM magic-byte checked, max 4 MB, chunked in SQLite)
    if (path === '/uploads/video' && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk mengunggah video videotron.', 401);
      }
      const parsed = await readJsonBody(request, 6_000_000);
      if (!parsed.ok) return parsed.response;
      const dataUrl = typeof parsed.data.dataUrl === 'string' ? parsed.data.dataUrl.trim() : '';
      const match = /^data:video\/(mp4|webm);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!match) {
        return jsonError('Format video harus MP4 atau WebM.', 400);
      }
      const b64 = match[2];
      let binary: string;
      try {
        binary = atob(b64);
      } catch {
        return jsonError('Data video tidak valid.', 400);
      }
      if (binary.length === 0 || binary.length > MAX_VIDEO_UPLOAD_BYTES) {
        return jsonError('Ukuran video maksimal 4 MB.', 413);
      }
      const headerBytes = new Uint8Array(Math.min(16, binary.length));
      for (let i = 0; i < headerBytes.length; i++) {
        headerBytes[i] = binary.charCodeAt(i);
      }
      const detected = detectVideoExtension(headerBytes);
      if (!detected) {
        return jsonError('Isi file bukan video MP4/WebM yang valid.', 400);
      }
      const filename = `${crypto.randomUUID()}.${detected.ext}`;
      this.ctx.storage.sql.exec(
        'INSERT INTO uploads (filename, mime, size, created_at) VALUES (?, ?, ?, ?)',
        filename,
        detected.mime,
        binary.length,
        Date.now()
      );
      let idx = 0;
      for (let offset = 0; offset < b64.length; offset += CHUNK_CHARS) {
        this.ctx.storage.sql.exec(
          'INSERT INTO upload_chunks (filename, idx, data) VALUES (?, ?, ?)',
          filename,
          idx,
          b64.slice(offset, offset + CHUNK_CHARS)
        );
        idx += 1;
      }
      this.pruneOldUploads();
      return jsonResponse({ ok: true, videoUrl: `/api/uploads/video/${filename}` }, 201);
    }

    const videoGetMatch = /^\/uploads\/video\/([a-f0-9-]{36}\.(?:mp4|webm))$/.exec(path);
    if (videoGetMatch && request.method === 'GET') {
      const filename = videoGetMatch[1];
      const meta = this.ctx.storage.sql
        .exec<{ mime: string }>('SELECT mime FROM uploads WHERE filename = ?', filename)
        .toArray();
      if (meta.length === 0) {
        return jsonError('Video tidak ditemukan.', 404);
      }
      const chunks = this.ctx.storage.sql
        .exec<{ data: string }>(
          'SELECT data FROM upload_chunks WHERE filename = ? ORDER BY idx ASC',
          filename
        )
        .toArray();
      const b64 = chunks.map((c) => c.data).join('');
      let binary: string;
      try {
        binary = atob(b64);
      } catch {
        return jsonError('Data video rusak.', 500);
      }
      const total = binary.length;
      const out = new Uint8Array(total);
      for (let i = 0; i < total; i++) {
        out[i] = binary.charCodeAt(i);
      }
      const rangeHeader = request.headers.get('range');
      if (rangeHeader) {
        const rm = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
        if (rm) {
          const start = rm[1] ? Math.min(total - 1, Number(rm[1])) : 0;
          const end = rm[2] ? Math.min(total - 1, Number(rm[2])) : total - 1;
          if (start <= end && start >= 0) {
            return new Response(out.subarray(start, end + 1), {
              status: 206,
              headers: {
                'Content-Type': meta[0].mime,
                'Content-Range': `bytes ${start}-${end}/${total}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': String(end - start + 1),
                'X-Content-Type-Options': 'nosniff',
                'Cache-Control': 'public, max-age=86400',
              },
            });
          }
        }
      }
      return new Response(out, {
        status: 200,
        headers: {
          'Content-Type': meta[0].mime,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(total),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=86400',
        },
      });
    }

    // ---- Custom 3D Models (.glb) Upload & Catalog (Admin-only write, public read) ----
    if (path === '/uploads/model' && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk mengunggah model 3D (.glb).', 401);
      }
      const arrBuf = await request.arrayBuffer();
      const bytes = new Uint8Array(arrBuf);
      const MAX_GLB_BYTES = 15 * 1024 * 1024;
      if (bytes.byteLength < 12) {
        return jsonError('File .glb tidak valid atau kosong.', 400);
      }
      if (bytes.byteLength > MAX_GLB_BYTES) {
        return jsonError('Ukuran file .glb setelah kompres maksimal 15 MB.', 413);
      }
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const magic = dv.getUint32(0, true);
      const version = dv.getUint32(4, true);
      const totalLen = dv.getUint32(8, true);
      if (magic !== 0x46546c67 || version !== 2 || totalLen < 12 || totalLen > bytes.byteLength + 4) {
        return jsonError('Isi file bukan format GLB (glTF 2.0 binary) yang valid.', 400);
      }
      const filename = `${crypto.randomUUID()}.glb`;
      const rawStep = 32768;
      const parts: string[] = [];
      for (let i = 0; i < bytes.byteLength; i += rawStep) {
        const slice = bytes.subarray(i, Math.min(bytes.byteLength, i + rawStep));
        let s = '';
        for (let j = 0; j < slice.length; j++) s += String.fromCharCode(slice[j]);
        parts.push(s);
      }
      const b64 = btoa(parts.join(''));
      this.ctx.storage.sql.exec(
        'INSERT INTO uploads (filename, mime, size, created_at) VALUES (?, ?, ?, ?)',
        filename,
        'model/gltf-binary',
        bytes.byteLength,
        Date.now()
      );
      let idx = 0;
      for (let offset = 0; offset < b64.length; offset += CHUNK_CHARS) {
        this.ctx.storage.sql.exec(
          'INSERT INTO upload_chunks (filename, idx, data) VALUES (?, ?, ?)',
          filename,
          idx,
          b64.slice(offset, offset + CHUNK_CHARS)
        );
        idx += 1;
      }
      return jsonResponse(
        { ok: true, modelUrl: `/api/uploads/model/${filename}`, sizeBytes: bytes.byteLength },
        201
      );
    }

    const modelGetMatch = /^\/uploads\/model\/([a-f0-9-]{36}\.glb)$/.exec(path);
    if (modelGetMatch && request.method === 'GET') {
      const filename = modelGetMatch[1];
      const meta = this.ctx.storage.sql
        .exec<{ mime: string }>('SELECT mime FROM uploads WHERE filename = ?', filename)
        .toArray();
      if (meta.length === 0) {
        return jsonError('Model 3D tidak ditemukan.', 404);
      }
      const chunks = this.ctx.storage.sql
        .exec<{ data: string }>(
          'SELECT data FROM upload_chunks WHERE filename = ? ORDER BY idx ASC',
          filename
        )
        .toArray();
      const b64 = chunks.map((c) => c.data).join('');
      let binary: string;
      try {
        binary = atob(b64);
      } catch {
        return jsonError('Data model rusak.', 500);
      }
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
      return new Response(out, {
        status: 200,
        headers: {
          'Content-Type': 'model/gltf-binary',
          'Content-Length': String(out.byteLength),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=31536000, immutable',
        },
      });
    }

    if (path === '/custom-models' && request.method === 'GET') {
      const raw = this.getKv('custom_models');
      let models: unknown[] = [];
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) models = parsed;
        } catch {
          models = [];
        }
      }
      return jsonResponse({ ok: true, models });
    }

    if (path === '/custom-models' && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk menambahkan model 3D.', 401);
      }
      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      const label = String(body.label ?? '').trim().slice(0, 40);
      if (label.length < 2) {
        return jsonError('Isi nama model minimal 2 karakter.', 400);
      }
      const allowedCats = new Set(['rumah', 'usaha', 'gedung', 'jalan', 'kendaraan', 'properti']);
      const rawCat = String(body.category ?? 'gedung').trim();
      const category = allowedCats.has(rawCat) ? rawCat : 'gedung';
      const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
      const localRe = /^\/api\/uploads\/model\/([a-f0-9-]{36}\.glb)$/;
      let cleanUrl: string | null = null;
      if (localRe.test(rawUrl)) {
        cleanUrl = rawUrl;
      } else {
        try {
          const u = new URL(rawUrl);
          if (u.protocol === 'https:' && !u.username && !u.password && /\.glb$/i.test(u.pathname)) {
            cleanUrl = u.toString();
          }
        } catch {
          cleanUrl = null;
        }
      }
      if (!cleanUrl) {
        return jsonError(
          'URL model harus hasil unggahan server atau tautan HTTPS langsung berakhiran .glb.',
          400
        );
      }
      const clampNum = (v: unknown, min: number, max: number, fallback: number) => {
        const n = Number(v);
        if (!Number.isFinite(n)) return fallback;
        return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
      };
      const rawColor = typeof body.color === 'string' ? body.color.trim() : '';
      const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#22c55e';
      const id = `cm_${Date.now().toString(36)}_${crypto.randomUUID().replace(/-/g, '').slice(0, 6)}`;
      const model = {
        id,
        label,
        shortLabel: label.length > 16 ? `${label.slice(0, 15).trim()}…` : label,
        category,
        url: cleanUrl,
        source: 'custom',
        width: clampNum(body.width, 1, 300, 20),
        depth: clampNum(body.depth, 1, 300, 16),
        height: clampNum(body.height, 0.5, 100, 12),
        reward: 35000,
        color,
        custom: true,
        note: String(body.note ?? '').trim().slice(0, 80) || 'Aset 3D custom unggahan Pak Wali',
        ...(Number.isFinite(Number(body.sizeBytes)) && Number(body.sizeBytes) > 0
          ? { sizeBytes: Math.floor(Number(body.sizeBytes)) }
          : {}),
        ...(Number.isFinite(Number(body.originalSizeBytes)) && Number(body.originalSizeBytes) > 0
          ? { originalSizeBytes: Math.floor(Number(body.originalSizeBytes)) }
          : {}),
        createdAt: Date.now(),
      };
      const raw = this.getKv('custom_models');
      let current: Array<{ id: string; url: string }> = [];
      if (raw) {
        try {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) current = arr;
        } catch {
          current = [];
        }
      }
      if (current.length >= 60) {
        return jsonError('Batas maksimal 60 aset 3D custom tercapai.', 400);
      }
      const next = [model, ...current];
      this.setKv('custom_models', JSON.stringify(next));
      return jsonResponse({ ok: true, model, models: next }, 201);
    }

    const putAdMatch = /^\/custom-models\/([a-z0-9_]{2,40})\/ad$/.exec(path);
    if (putAdMatch && request.method === 'PUT') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk mengatur iklan kendaraan.', 401);
      }
      const id = putAdMatch[1];
      const parsed = await readJsonBody(request, 16 * 1024);
      if (!parsed.ok) return parsed.response;
      const raw = this.getKv('custom_models');
      let current: Array<Record<string, unknown> & { id: string }> = [];
      if (raw) {
        try {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) current = arr;
        } catch {
          current = [];
        }
      }
      const idx = current.findIndex((m) => m.id === id);
      if (idx < 0) {
        return jsonError('Model 3D custom tidak ditemukan.', 404);
      }
      const bodyAd = parsed.data.ad;
      let nextAd: Record<string, unknown> | undefined;
      if (bodyAd && typeof bodyAd === 'object') {
        const o = bodyAd as Record<string, unknown>;
        const title = String(o.title ?? '').trim().slice(0, 36);
        const subtitle = String(o.subtitle ?? '').trim().slice(0, 48);
        const rawImg = typeof o.imageUrl === 'string' ? o.imageUrl.trim() : '';
        let imageUrl: string | undefined;
        if (/^\/api\/uploads\/billboard\/[a-f0-9-]{36}\.(png|jpe?g|webp)$/i.test(rawImg)) {
          imageUrl = rawImg;
        } else if (rawImg) {
          try {
            const u = new URL(rawImg);
            if (u.protocol === 'https:' && !u.username && !u.password) imageUrl = u.toString();
          } catch {
            imageUrl = undefined;
          }
        }
        const rawBg = typeof o.bgColor === 'string' ? o.bgColor.trim() : '';
        const rawText = typeof o.textColor === 'string' ? o.textColor.trim() : '';
        const bgColor = /^#[0-9a-fA-F]{6}$/.test(rawBg) ? rawBg : '#facc15';
        const textColor = /^#[0-9a-fA-F]{6}$/.test(rawText) ? rawText : '#111827';
        nextAd = {
          enabled: Boolean(o.enabled && (title || imageUrl)),
          title,
          ...(subtitle ? { subtitle } : {}),
          bgColor,
          textColor,
          ...(imageUrl ? { imageUrl } : {}),
          showSides: o.showSides !== false,
          showRear: o.showRear !== false,
        };
      }
      const updated: Record<string, unknown> & { id: string } = { ...current[idx] };
      if (nextAd) {
        updated.ad = nextAd;
      } else {
        delete updated.ad;
      }
      const next = [...current];
      next[idx] = updated;
      this.setKv('custom_models', JSON.stringify(next));
      return jsonResponse({ ok: true, model: updated, models: next });
    }

    const delModelMatch = /^\/custom-models\/([a-z0-9_]{2,40})$/.exec(path);
    if (delModelMatch && request.method === 'DELETE') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk menghapus model 3D.', 401);
      }
      const id = delModelMatch[1];
      const raw = this.getKv('custom_models');
      let current: Array<{ id: string; url: string }> = [];
      if (raw) {
        try {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) current = arr;
        } catch {
          current = [];
        }
      }
      const target = current.find((m) => m.id === id);
      if (!target) {
        return jsonError('Model 3D custom tidak ditemukan.', 404);
      }
      const next = current.filter((m) => m.id !== id);
      this.setKv('custom_models', JSON.stringify(next));
      const localMatch = /^\/api\/uploads\/model\/([a-f0-9-]{36}\.glb)$/.exec(target.url || '');
      if (localMatch) {
        this.ctx.storage.sql.exec('DELETE FROM upload_chunks WHERE filename = ?', localMatch[1]);
        this.ctx.storage.sql.exec('DELETE FROM uploads WHERE filename = ?', localMatch[1]);
      }
      return jsonResponse({ ok: true, models: next });
    }

    // Custom Character GLB Catalog (multiple characters, public GET, strictly admin-only add/edit/delete)
    const customCharIdRe = /^[a-zA-Z0-9_-]{2,48}$/;
    const localGlbRe = /^\/api\/uploads\/model\/([a-f0-9-]{36}\.glb)$/;
    const sanitizeCharUrl = (rawUrl: unknown): string | null => {
      const s = typeof rawUrl === 'string' ? rawUrl.trim() : '';
      if (localGlbRe.test(s)) return s;
      try {
        const u = new URL(s);
        if (u.protocol === 'https:' && !u.username && !u.password && /\.glb$/i.test(u.pathname)) {
          return u.toString();
        }
      } catch {
        return null;
      }
      return null;
    };
    const normalizeCharItem = (raw: unknown, fallbackId: string): Record<string, unknown> | null => {
      if (!raw || typeof raw !== 'object') return null;
      const obj = raw as Record<string, unknown>;
      const cleanUrl = sanitizeCharUrl(obj.modelUrl);
      if (!cleanUrl) return null;
      const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
      const id = customCharIdRe.test(rawId) ? rawId : fallbackId;
      const rawRot = Number(obj.rotDeg);
      const rotDeg: 0 | 90 | 180 | 270 =
        rawRot === 90 || rawRot === 180 || rawRot === 270 ? rawRot : 0;
      const rawH = Number(obj.targetHeight);
      const targetHeight = Number.isFinite(rawH)
        ? Math.max(0.8, Math.min(2.3, Math.round(rawH * 100) / 100))
        : 1.65;
      const toStrList = (arr: unknown, max: number): string[] =>
        Array.isArray(arr)
          ? Array.from(
              new Set(
                arr
                  .filter((x): x is string => typeof x === 'string')
                  .map((s) => s.trim().slice(0, 64))
                  .filter(Boolean)
              )
            ).slice(0, max)
          : [];
      const rawNpcRole = typeof obj.npcRole === 'string' ? obj.npcRole.trim().toLowerCase() : '';
      const npcRole: 'maling' | 'preman' | undefined =
        rawNpcRole === 'maling' || rawNpcRole === 'preman' ? rawNpcRole : undefined;
      return {
        id,
        modelUrl: cleanUrl,
        label: String(obj.label ?? '').trim().slice(0, 40) || 'Model Upload',
        fileName: String(obj.fileName ?? 'karakter.glb').trim().slice(0, 80) || 'karakter.glb',
        sizeBytes: Math.max(0, Math.floor(Number(obj.sizeBytes) || 0)),
        rotDeg,
        targetHeight,
        updatedAt: Number(obj.updatedAt) || Date.now(),
        clipNames: toStrList(obj.clipNames, 24),
        nodeNames: toStrList(obj.nodeNames, 64),
        materialNames: toStrList(obj.materialNames, 32),
        ...(npcRole ? { npcRole } : {}),
      };
    };
    const readCharList = (): Array<Record<string, unknown> & { id: string; modelUrl: string }> => {
      const raw = this.getKv('custom_character');
      if (!raw) return [];
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item, idx) => normalizeCharItem(item, `cc_legacy_${idx + 1}`))
            .filter(
              (x): x is Record<string, unknown> & { id: string; modelUrl: string } => x !== null
            );
        }
        const single = normalizeCharItem(parsed, 'cc_default');
        return single
          ? [single as Record<string, unknown> & { id: string; modelUrl: string }]
          : [];
      } catch {
        return [];
      }
    };
    const cleanupCharGlb = (
      url: string | undefined,
      remaining: Array<{ modelUrl: string }>
    ) => {
      if (!url) return;
      const localMatch = localGlbRe.exec(url);
      if (!localMatch) return;
      if (remaining.some((c) => c.modelUrl === url)) return;
      const catRaw = this.getKv('custom_models');
      if (catRaw) {
        try {
          const arr = JSON.parse(catRaw);
          if (Array.isArray(arr) && arr.some((m) => m?.url === url)) return;
        } catch {
          // ignore
        }
      }
      this.ctx.storage.sql.exec('DELETE FROM upload_chunks WHERE filename = ?', localMatch[1]);
      this.ctx.storage.sql.exec('DELETE FROM uploads WHERE filename = ?', localMatch[1]);
    };

    if (path === '/custom-character' && request.method === 'GET') {
      const characters = readCharList();
      return jsonResponse(
        { ok: true, characters, config: characters[0] ?? null },
        200,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (path === '/custom-character' && request.method === 'POST') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk mengatur karakter .glb.', 401);
      }
      const parsed = await readJsonBody(request, 32 * 1024);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
      if (!sanitizeCharUrl(body.modelUrl)) {
        return jsonError(
          'URL model karakter harus hasil unggahan server atau tautan HTTPS .glb yang valid.',
          400
        );
      }
      const current = readCharList();
      const rawId = typeof body.id === 'string' ? body.id.trim() : '';
      const existingIdx =
        rawId && customCharIdRe.test(rawId) ? current.findIndex((c) => c.id === rawId) : -1;
      const prev = existingIdx >= 0 ? current[existingIdx] : null;
      if (existingIdx < 0 && current.length >= 20) {
        return jsonError('Maksimal 20 karakter kustom sudah tercapai.', 400);
      }
      const id =
        prev?.id ??
        (rawId && customCharIdRe.test(rawId)
          ? rawId
          : `cc_${Date.now().toString(36)}_${crypto.randomUUID().replace(/-/g, '').slice(0, 6)}`);
      const entry = normalizeCharItem(
        {
          id,
          modelUrl: body.modelUrl,
          label: body.label ?? prev?.label ?? '',
          fileName: body.fileName ?? prev?.fileName ?? 'karakter.glb',
          sizeBytes: body.sizeBytes ?? prev?.sizeBytes ?? 0,
          rotDeg: body.rotDeg ?? prev?.rotDeg ?? 0,
          targetHeight: body.targetHeight ?? prev?.targetHeight ?? 1.65,
          updatedAt: Date.now(),
          clipNames: body.clipNames ?? prev?.clipNames ?? [],
          nodeNames: body.nodeNames ?? prev?.nodeNames ?? [],
          materialNames: body.materialNames ?? prev?.materialNames ?? [],
          npcRole: body.npcRole !== undefined ? body.npcRole : prev?.npcRole,
        },
        id
      ) as (Record<string, unknown> & { id: string; modelUrl: string }) | null;
      if (!entry) return jsonError('Data karakter tidak valid.', 400);
      const next = [...current];
      if (existingIdx >= 0) next[existingIdx] = entry;
      else next.push(entry);
      this.setKv('custom_character', JSON.stringify(next));
      if (prev && prev.modelUrl !== entry.modelUrl) {
        cleanupCharGlb(prev.modelUrl, next);
      }
      return jsonResponse(
        { ok: true, character: entry, characters: next, config: next[0] ?? null },
        existingIdx >= 0 ? 200 : 201
      );
    }

    const customCharItemMatch = /^\/custom-character\/([a-zA-Z0-9_-]{2,48})$/.exec(path);
    if (customCharItemMatch && request.method === 'PUT') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk mengubah karakter .glb.', 401);
      }
      const id = customCharItemMatch[1];
      const parsed = await readJsonBody(request, 32 * 1024);
      if (!parsed.ok) return parsed.response;
      const current = readCharList();
      const idx = current.findIndex((c) => c.id === id);
      if (idx < 0) return jsonError('Karakter kustom tidak ditemukan.', 404);
      const prev = current[idx];
      const updated = normalizeCharItem(
        { ...prev, ...parsed.data, id, updatedAt: Date.now() },
        id
      ) as (Record<string, unknown> & { id: string; modelUrl: string }) | null;
      if (!updated) return jsonError('Data pembaruan karakter tidak valid.', 400);
      const next = [...current];
      next[idx] = updated;
      this.setKv('custom_character', JSON.stringify(next));
      if (prev.modelUrl !== updated.modelUrl) {
        cleanupCharGlb(prev.modelUrl, next);
      }
      return jsonResponse({ ok: true, character: updated, characters: next, config: next[0] ?? null });
    }

    if (customCharItemMatch && request.method === 'DELETE') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk menghapus karakter .glb.', 401);
      }
      const id = customCharItemMatch[1];
      const current = readCharList();
      const target = current.find((c) => c.id === id);
      if (!target) return jsonError('Karakter kustom tidak ditemukan.', 404);
      const next = current.filter((c) => c.id !== id);
      this.setKv('custom_character', JSON.stringify(next));
      cleanupCharGlb(target.modelUrl, next);
      return jsonResponse({ ok: true, characters: next, config: next[0] ?? null });
    }

    if (path === '/custom-character' && request.method === 'DELETE') {
      if (!this.isTokenValid(extractBearerToken(request))) {
        return jsonError('Akses Admin diperlukan untuk menghapus karakter .glb.', 401);
      }
      const current = readCharList();
      this.setKv('custom_character', '[]');
      for (const item of current) {
        cleanupCharGlb(item.modelUrl, []);
      }
      return jsonResponse({ ok: true, characters: [], config: null });
    }

    return jsonError('Not found', 404);
  }
}
