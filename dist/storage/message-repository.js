import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
function remoteHash(value) {
    return value ? crypto.createHash("sha256").update(value, "utf8").digest("hex") : null;
}
export class MessageRepository {
    cipher;
    database;
    constructor(databasePath, cipher) {
        this.cipher = cipher;
        this.database = new DatabaseSync(databasePath);
        this.database.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        remote_message_hash TEXT UNIQUE,
        direction TEXT NOT NULL,
        source TEXT NOT NULL,
        content_ciphertext TEXT NOT NULL,
        content_nonce TEXT NOT NULL,
        content_tag TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        status TEXT NOT NULL,
        error_code TEXT
      );
      CREATE INDEX IF NOT EXISTS messages_created_at_idx ON messages(created_at DESC);
      CREATE TABLE IF NOT EXISTS attachments (
        id TEXT PRIMARY KEY,
        message_id TEXT NOT NULL REFERENCES messages(id),
        kind TEXT NOT NULL,
        filename_ciphertext TEXT NOT NULL,
        filename_nonce TEXT NOT NULL,
        filename_tag TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size INTEGER NOT NULL,
        sha256 TEXT,
        status TEXT NOT NULL,
        error_code TEXT,
        local_file TEXT
      );
      CREATE INDEX IF NOT EXISTS attachments_message_idx ON attachments(message_id);
    `);
    }
    insert(message) {
        const encrypted = this.cipher.encrypt(message.content);
        try {
            this.database
                .prepare(`
          INSERT INTO messages (
            id, remote_message_hash, direction, source,
            content_ciphertext, content_nonce, content_tag,
            created_at, status, error_code
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
                .run(message.id, remoteHash(message.remoteMessageId), message.direction, message.source, encrypted.ciphertext, encrypted.nonce, encrypted.tag, message.createdAt, message.status, message.errorCode ?? null);
            return true;
        }
        catch (error) {
            if (String(error).includes("UNIQUE constraint failed"))
                return false;
            throw error;
        }
    }
    list(options) {
        const limit = Math.max(1, Math.min(options.limit, 100));
        const rows = (options.before === undefined
            ? this.database
                .prepare("SELECT * FROM messages ORDER BY created_at DESC, id DESC LIMIT ?")
                .all(limit)
            : this.database
                .prepare("SELECT * FROM messages WHERE created_at < ? ORDER BY created_at DESC, id DESC LIMIT ?")
                .all(options.before, limit));
        return rows.map((row) => this.toRecord(row));
    }
    get(id) {
        const row = this.database.prepare("SELECT * FROM messages WHERE id = ?").get(id);
        return row ? this.toRecord(row) : undefined;
    }
    updateStatus(id, status, errorCode) {
        this.database
            .prepare("UPDATE messages SET status = ?, error_code = ? WHERE id = ?")
            .run(status, errorCode ?? null, id);
    }
    insertAttachment(attachment) {
        const encrypted = this.cipher.encrypt(attachment.fileName);
        this.database.prepare(`
      INSERT INTO attachments (
        id, message_id, kind, filename_ciphertext, filename_nonce, filename_tag,
        mime_type, size, sha256, status, error_code, local_file
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(attachment.id, attachment.messageId, attachment.kind, encrypted.ciphertext, encrypted.nonce, encrypted.tag, attachment.mimeType, attachment.size, attachment.sha256 ?? null, attachment.status, attachment.errorCode ?? null, attachment.localFile ?? null);
    }
    updateAttachment(id, values) {
        const encryptedName = values.fileName ? this.cipher.encrypt(values.fileName) : undefined;
        this.database.prepare(`
      UPDATE attachments SET status = ?, error_code = ?, local_file = COALESCE(?, local_file),
        sha256 = COALESCE(?, sha256), size = COALESCE(?, size), mime_type = COALESCE(?, mime_type),
        filename_ciphertext = COALESCE(?, filename_ciphertext), filename_nonce = COALESCE(?, filename_nonce), filename_tag = COALESCE(?, filename_tag)
      WHERE id = ?
    `).run(values.status, values.errorCode ?? null, values.localFile ?? null, values.sha256 ?? null, values.size ?? null, values.mimeType ?? null, encryptedName?.ciphertext ?? null, encryptedName?.nonce ?? null, encryptedName?.tag ?? null, id);
    }
    getAttachment(id) {
        const row = this.database.prepare("SELECT * FROM attachments WHERE id = ?").get(id);
        return row ? this.toAttachment(row, true) : undefined;
    }
    listAttachments(messageId) {
        const rows = this.database.prepare("SELECT * FROM attachments WHERE message_id = ? ORDER BY id").all(messageId);
        return rows.map((row) => this.toAttachment(row, false));
    }
    listStoredAttachments() {
        const rows = this.database.prepare("SELECT * FROM attachments WHERE local_file IS NOT NULL").all();
        return rows.map((row) => this.toAttachment(row, true));
    }
    countSince(timestamp) {
        const rows = this.database
            .prepare("SELECT direction, COUNT(*) AS count FROM messages WHERE created_at >= ? GROUP BY direction")
            .all(timestamp);
        const result = { inbound: 0, outbound: 0 };
        for (const row of rows)
            result[row.direction] = Number(row.count);
        return result;
    }
    close() {
        this.database.close();
    }
    toRecord(row) {
        return {
            id: row.id,
            direction: row.direction,
            source: row.source,
            content: this.cipher.decrypt({
                ciphertext: row.content_ciphertext,
                nonce: row.content_nonce,
                tag: row.content_tag,
            }),
            createdAt: Number(row.created_at),
            status: row.status,
            errorCode: row.error_code ?? undefined,
            attachments: this.listAttachments(row.id),
        };
    }
    toAttachment(row, includePrivate) {
        const attachment = {
            id: String(row.id), messageId: String(row.message_id), kind: row.kind,
            fileName: this.cipher.decrypt({ ciphertext: String(row.filename_ciphertext), nonce: String(row.filename_nonce), tag: String(row.filename_tag) }),
            mimeType: String(row.mime_type), size: Number(row.size), sha256: row.sha256 ? String(row.sha256) : undefined,
            status: row.status, errorCode: row.error_code ? String(row.error_code) : undefined,
        };
        if (includePrivate && row.local_file)
            attachment.localFile = String(row.local_file);
        return attachment;
    }
}
//# sourceMappingURL=message-repository.js.map