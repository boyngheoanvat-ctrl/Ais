import express from "express";
import helmet from "helmet";
import pg from "pg";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false } });
const adminKey = process.env.ADMIN_API_KEY;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", async (_req, res) => {
  try { await pool.query("SELECT 1"); res.json({ ok: true, database: "connected" }); }
  catch { res.status(503).json({ ok: false, database: "disconnected" }); }
});

app.use("/api", (req, res, next) => {
  if (!adminKey) return res.status(503).json({ error: "Server chưa cấu hình ADMIN_API_KEY." });
  const supplied = req.get("x-admin-key") || "";
  const a = Buffer.from(supplied);
  const b = Buffer.from(adminKey);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: "Unauthorized" });
  next();
});

await pool.query(`
  CREATE TABLE IF NOT EXISTS accounts (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    plan TEXT NOT NULL DEFAULT 'unknown' CHECK (plan IN ('free','plus','unknown')),
    status TEXT NOT NULL DEFAULT 'pending',
    source TEXT NOT NULL DEFAULT 'manual',
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);
await pool.query("ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_status_check");
await pool.query("ALTER TABLE accounts ADD CONSTRAINT accounts_status_check CHECK (status IN ('pending','signup_started','signup_completed','verification_required','payment_pending','payment_required','plus_active','inactive'))");
await pool.query("ALTER TABLE accounts ALTER COLUMN status SET DEFAULT 'pending'");

const cardIssuerConfigured = Boolean(process.env.NIUM_API_BASE && process.env.NIUM_API_TOKEN && process.env.NIUM_CLIENT_HASH_ID && process.env.NIUM_CUSTOMER_HASH_ID && process.env.NIUM_WALLET_HASH_ID && process.env.NIUM_CARD_PRODUCT_ID && process.env.NIUM_PROGRAM_APPROVED === "true" && process.env.NIUM_CARD_ADAPTER_VERIFIED === "true");

const providers = [
  {
    id: "nium_cards",
    name: "Nium Virtual Cards",
    category: "Phát hành thẻ Visa/Mastercard qua API",
    docs: "https://docs.nium.com/docs/cards",
    eligibility: "Cần hợp đồng chương trình phát hành, khu vực được duyệt, KYC/KYB, funding account và cardProductId do Nium cấp. Chưa thể phát hành thẻ thật nếu thiếu cấu hình và phê duyệt.",
    ready: false,
    configured: cardIssuerConfigured,
    credentials: ["NIUM_API_BASE", "NIUM_API_TOKEN", "NIUM_CLIENT_HASH_ID", "NIUM_CUSTOMER_HASH_ID", "NIUM_WALLET_HASH_ID", "NIUM_CARD_PRODUCT_ID"],
    approvalRequired: ["NIUM_PROGRAM_APPROVED=true", "NIUM_CARD_ADAPTER_VERIFIED=true"],
    availableInVietnam: "subject_to_issuer_approval"
  },
  {
    id: "airwallex_issuing",
    name: "Airwallex Issuing",
    category: "Phát hành thẻ ảo qua API",
    docs: "https://www.airwallex.com/docs/issuing/get-started/create-cards",
    eligibility: "API phát hành thẻ cần được bật riêng, tài khoản doanh nghiệp đã onboarding và có số dư. Airwallex ghi Issuing tại Việt Nam là Coming Soon; không thể mặc định cấp thẻ cho doanh nghiệp đăng ký tại Việt Nam.",
    ready: Boolean(process.env.AIRWALLEX_CLIENT_ID && process.env.AIRWALLEX_API_KEY),
    credentials: ["AIRWALLEX_CLIENT_ID", "AIRWALLEX_API_KEY"],
    availableInVietnam: false
  },
  {
    id: "momo_merchant",
    name: "MoMo Merchant API",
    category: "Cổng thanh toán merchant",
    docs: "https://developers.momo.vn/v3/vi/docs/payment/api/payment-api/init/",
    eligibility: "Dành cho merchant được MoMo phê duyệt. API tạo thanh toán cho giao dịch của merchant; không phải API nạp tiền vào ChatGPT hoặc phương thức để tự thanh toán checkout của OpenAI.",
    ready: Boolean(process.env.MOMO_PARTNER_CODE && process.env.MOMO_ACCESS_KEY && process.env.MOMO_SECRET_KEY),
    credentials: ["MOMO_PARTNER_CODE", "MOMO_ACCESS_KEY", "MOMO_SECRET_KEY"],
    availableInVietnam: true
  }
];

app.get("/api/providers", (_req, res) => {
  res.json({
    discovery: "curated_registry",
    checkedAt: new Date().toISOString(),
    providers: providers.map(({ id, name, category, docs, eligibility, ready, configured, credentials, availableInVietnam }) => ({
      id, name, category, docs, eligibility, ready, configured, missingCredentials: credentials.filter(key => !process.env[key]), availableInVietnam
    }))
  });
});

app.get("/api/cards/status", (_req, res) => {
  res.json({ provider: "nium", ready: false, configured: cardIssuerConfigured, message: "Card issuance is disabled: the issuer-specific Add Card V2 integration and approved secure card-data retrieval flow have not been implemented and validated." });
});

app.post("/api/cards", async (req, res) => {
  if (!cardIssuerConfigured) return res.status(503).json({ error: "Nium chưa cấp quyền chương trình phát hành hoặc Render chưa có đủ cấu hình API. Chưa thể tạo thẻ thật." });
  return res.status(501).json({ error: "Cấu hình đã đủ biến môi trường nhưng adapter phát hành chưa được xác thực với endpoint và hợp đồng API riêng của chương trình Nium. Không tạo thẻ cho tới khi xác minh." });
});

app.get("/api/backup", async (_req, res) => {
  const { rows } = await pool.query("SELECT id,email,plan,status,source,notes,created_at,updated_at FROM accounts ORDER BY id ASC");
  res.setHeader("Content-Disposition", 'attachment; filename="eri-account-backup.json"');
  res.json({ schemaVersion: 1, exportedAt: new Date().toISOString(), accounts: rows });
});

app.post("/api/backup/restore", async (req, res) => {
  const accounts = req.body?.accounts;
  if (!Array.isArray(accounts) || accounts.length > 2000) return res.status(400).json({ error: "Tệp sao lưu không hợp lệ hoặc vượt quá 2000 hồ sơ." });
  const plans = new Set(["free", "plus", "unknown"]);
  const statuses = new Set(["pending","signup_started","signup_completed","verification_required","payment_pending","payment_required","plus_active","inactive"]);
  const client = await pool.connect();
  let restored = 0;
  try {
    await client.query("BEGIN");
    for (const item of accounts) {
      if (!item || typeof item.email !== "string" || !item.email || !plans.has(item.plan) || !statuses.has(item.status)) continue;
      const result = await client.query(
        "INSERT INTO accounts(email,plan,status,source,notes) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO NOTHING",
        [item.email.slice(0,320), item.plan, item.status, String(item.source || "backup").slice(0,80), String(item.notes || "").slice(0,1000)]
      );
      restored += result.rowCount;
    }
    await client.query("COMMIT");
    res.json({ ok: true, restored, skipped: accounts.length - restored });
  } catch {
    await client.query("ROLLBACK");
    res.status(500).json({ error: "Không thể khôi phục bản sao lưu." });
  } finally {
    client.release();
  }
});

app.get("/api/accounts", async (_req, res) => {
  const { rows } = await pool.query("SELECT id,email,plan,status,source,notes,created_at,updated_at FROM accounts ORDER BY id DESC LIMIT 2000");
  res.json(rows);
});

app.post("/api/accounts", async (req, res) => {
  const { email, notes = "" } = req.body || {};
  const generated = !email;
  const recordEmail = generated
    ? `eri-${crypto.randomBytes(6).toString("hex")}@record.invalid`
    : String(email).trim().toLowerCase();
  const emailParts = recordEmail.split("@");
  const invalidEmail = emailParts.length !== 2 || !emailParts[0] || !emailParts[1] || !emailParts[1].includes(".") || recordEmail.split("").some(ch => ch.charCodeAt(0) <= 32);
  if (!generated && invalidEmail) return res.status(400).json({ error: "Email không hợp lệ." });
  try {
    const { rows } = await pool.query(
      "INSERT INTO accounts(email,plan,status,source,notes) VALUES($1,'unknown',$4,$2,$3) RETURNING id,email,plan,status,source,notes,created_at,updated_at",
      [recordEmail,generated ? "official_signup_workflow" : "manual",String(notes).slice(0,1000),generated ? "signup_started" : "pending"]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === "23505") return res.status(409).json({ error: "Email đã có trong danh sách." });
    res.status(500).json({ error: "Không thể lưu bản ghi." });
  }
});

app.patch("/api/accounts/:id", async (req, res) => {
  const { status, notes } = req.body || {};
  const allowed = ["pending","signup_started","signup_completed","verification_required","payment_pending","payment_required","plus_active","inactive"];
  if (status !== undefined && !allowed.includes(status)) return res.status(400).json({ error: "Trạng thái không hợp lệ." });
  const nextPlan = status === "plus_active" ? "plus" : null;
  const { rows } = await pool.query(
    "UPDATE accounts SET plan=COALESCE($1,plan),status=COALESCE($2,status),notes=COALESCE($3,notes),updated_at=NOW() WHERE id=$4 RETURNING id,email,plan,status,source,notes,created_at,updated_at",
    [nextPlan,status ?? null,notes === undefined ? null : String(notes).slice(0,1000),req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: "Không tìm thấy bản ghi." });
  res.json(rows[0]);
});

app.delete("/api/accounts/:id", async (req, res) => {
  const result = await pool.query("DELETE FROM accounts WHERE id=$1", [req.params.id]);
  if (!result.rowCount) return res.status(404).json({ error: "Không tìm thấy bản ghi." });
  res.status(204).end();
});

app.listen(port, () => console.log(`ERI Account Manager listening on ${port}`));
