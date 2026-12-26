#!/usr/bin/env node
/**
 * Backs up every stored file (ID photos, proctoring photos, practical submissions, consent forms) to a folder.
 * Supabase's daily database backup does not contain these files.
 *
 *   node scripts/sao-luu-tep.mjs /noi-luu-an-toan
 *
 * Needs NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in the environment. Signs in as the product owner; the
 * password and the 6-digit code are asked for and never written down. Only new or changed files are downloaded, and nothing is
 * ever deleted from the backup. The folder holds sensitive personal data: keep it on an encrypted disk.
 */
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

const root = process.argv[2];
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!root || !url || !key) { console.error("Cách dùng: node scripts/sao-luu-tep.mjs <thư mục>, cần biến NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_ANON_KEY."); process.exit(1); }

let hidden = false;
const out = new Writable({ write(chunk, _enc, done) { if (!hidden) process.stdout.write(chunk); done(); } });
const rl = createInterface({ input: process.stdin, output: out, terminal: Boolean(process.stdin.isTTY) });
const ask = async (text, secret) => { process.stdout.write(text); hidden = Boolean(secret); const a = await rl.question(""); hidden = false; if (secret) process.stdout.write("\n"); return a.trim(); };
const must = ({ data, error }) => { if (error) { console.error("Lỗi:", error.message); process.exit(1); } return data; };

const db = createClient(url, key, { auth: { persistSession: false } });
must(await db.auth.signInWithPassword({ email: process.env.BACKUP_EMAIL ?? (await ask("Email quản trị: ")), password: process.env.BACKUP_PASSWORD ?? (await ask("Mật khẩu: ", true)) }));
const factor = must(await db.auth.mfa.listFactors()).totp[0];
if (factor) must(await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code: await ask("Mã 6 số: ") }));

const manifestPath = path.join(root, "manifest.json");
const manifest = await readFile(manifestPath, "utf8").then(JSON.parse).catch(() => ({}));
await mkdir(root, { recursive: true });
let after = null, copied = 0, failed = 0;
for (;;) {
  const page = must(await db.rpc("app_file_manifest", { p_after: after, p_limit: 1000 }));
  if (!page.length) break;
  after = page.at(-1).id;
  for (const f of page) {
    const name = `${f.bucket}/${f.name}`;
    const target = path.resolve(root, name);
    // A stored name must never lead outside the backup folder.
    if (!target.startsWith(path.resolve(root) + path.sep)) { console.error("Bỏ qua tên lạ:", name); failed++; continue; }
    if (manifest[name]?.etag === f.etag && manifest[name]?.updated_at === f.updated_at) continue;
    const { data, error } = await db.storage.from(f.bucket).download(f.name);
    if (error) { console.error("Không tải được:", name, error.message); failed++; continue; }
    const bytes = Buffer.from(await data.arrayBuffer());
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes);
    manifest[name] = { etag: f.etag, updated_at: f.updated_at, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
    if (++copied % 100 === 0) { console.log(`${copied} file...`); await writeFile(manifestPath, JSON.stringify(manifest, null, 1)); }
  }
}
const text = JSON.stringify(manifest, null, 1);
await writeFile(manifestPath, text);
const all = Object.values(manifest);
if (!failed) must(await db.rpc("app_file_backup_record", { p_files: all.length, p_bytes: all.reduce((s, f) => s + f.size, 0), p_hash: createHash("sha256").update(text).digest("hex"), p_stored_at: process.env.BACKUP_LABEL ?? path.basename(path.resolve(root)), p_detail: { new_files: copied } }));
console.log(`Xong: ${copied} file mới, ${all.length} file trong bản sao, ${failed} lỗi.`);
rl.close();
process.exit(failed ? 1 : 0);
