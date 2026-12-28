import { DurableObject } from 'cloudflare:workers';
import {
  ALLOWED_KINDS,
  DEFAULT_ROOM_CODE,
  DurableObjectStateLike,
  Env,
  StoredOverride,
  StoredProposal,
  constantTimeEqualBytes,
  detectImageExtension,
  extractBearerToken,
  hashPasscodePbkdf2,
  hexToBytes,
  jsonError,
  jsonResponse,
  randomHex,
  readJsonBody,
  sanitizeRoomCode,
  sortProposals,
  timingSafeEqualStr,
} from './shared';

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_UPLOAD_BYTES = 1_500_000;
const CHUNK_CHARS = 240_000;
const MAX_STORED_UPLOADS = 30;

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
    `);
    this.ctx.storage.sql.exec(
      'INSERT OR IGNORE INTO room_registry (code, updated_at) VALUES (?, ?)',
      DEFAULT_ROOM_CODE,
      Date.now()
    );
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
        .exec<{ code: string }>('SELECT code FROM room_registry ORDER BY updated_at DESC LIMIT 25')
        .toArray();
      return jsonResponse({ codes: rows.map((r) => r.code) });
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
        const item = val as { label?: unknown; kind?: unknown };
        const kind = String(item.kind ?? 'house');
        const label = String(item.label ?? '').trim().slice(0, 48);
        if (!ALLOWED_KINDS.has(kind)) continue;
        const cleanId = k.slice(0, 64);
        clean[cleanId] = { buildingId: cleanId, label, kind };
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
      if (!label && kind === 'house') {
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

    // Proposals
    if (path === '/proposals' && request.method === 'GET') {
      const proposals = sortProposals(this.readProposals()).slice(0, 100);
      return jsonResponse({
        proposals,
        pendingCount: proposals.filter((p) => p.status === 'pending').length,
      });
    }

    if (path === '/proposals' && request.method === 'POST') {
      const parsed = await readJsonBody(request);
      if (!parsed.ok) return parsed.response;
      const body = parsed.data;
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
        status: 'pending',
        createdAt: Date.now(),
      };
      const next = sortProposals([newProposal, ...proposals]);
      this.writeProposals(next);
      return jsonResponse(
        {
          ok: true,
          proposal: newProposal,
          proposals: next.slice(0, 100),
          pendingCount: next.filter((p) => p.status === 'pending').length,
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

    return jsonError('Not found', 404);
  }
}
