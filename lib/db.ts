import "server-only";

/**
 * Tiny database layer.
 * - Production (Hostinger): MySQL via DATABASE_URL=mysql://user:pass@127.0.0.1:3306/db
 * - Local preview: a SQLite file in ./local-data (no setup needed)
 * Only plain SQL that works on both is used.
 */

type Row = Record<string, any>;
type Driver = {
  all(sql: string, params?: any[]): Promise<Row[]>;
  run(sql: string, params?: any[]): Promise<{ changes: number }>;
};

const MYSQL_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) PRIMARY KEY, email VARCHAR(191) UNIQUE, phone VARCHAR(20) UNIQUE, created_at BIGINT NOT NULL
  ) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS login_codes (
    email VARCHAR(191) PRIMARY KEY, code_hash VARCHAR(64) NOT NULL, expires_at BIGINT NOT NULL,
    attempts INT NOT NULL DEFAULT 0, sent_count INT NOT NULL DEFAULT 0, window_start BIGINT NOT NULL
  ) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    k VARCHAR(191) PRIMARY KEY, hits INT NOT NULL DEFAULT 0, window_start BIGINT NOT NULL
  ) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash VARCHAR(64) PRIMARY KEY, user_id VARCHAR(36) NOT NULL, expires_at BIGINT NOT NULL
  ) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS orders (
    id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) NOT NULL, product_slug VARCHAR(120) NOT NULL,
    amount INT NOT NULL, coupon_code VARCHAR(60), razorpay_order_id VARCHAR(60) UNIQUE,
    razorpay_payment_id VARCHAR(60), status VARCHAR(20) NOT NULL, created_at BIGINT NOT NULL, paid_at BIGINT
  ) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS purchases (
    user_id VARCHAR(36) NOT NULL, product_slug VARCHAR(120) NOT NULL, order_id VARCHAR(36),
    progress INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL, PRIMARY KEY (user_id, product_slug)
  ) CHARACTER SET utf8mb4`,
  // One-tap sign-in sent after a guest checkout pays — no code to type. See lib/magicLink.ts.
  `CREATE TABLE IF NOT EXISTS magic_links (
    token_hash VARCHAR(64) PRIMARY KEY, user_id VARCHAR(36) NOT NULL, expires_at BIGINT NOT NULL, used_at BIGINT
  ) CHARACTER SET utf8mb4`,
  // Answers and numbers from the house-cost ad page (/ghar-kharch), and the report made for each buyer. See lib/ghar.
  `CREATE TABLE IF NOT EXISTS house_leads (
    id VARCHAR(36) PRIMARY KEY, mobile VARCHAR(20) NOT NULL, name VARCHAR(191), answers TEXT NOT NULL,
    low BIGINT NOT NULL, high BIGINT NOT NULL, lang VARCHAR(2) NOT NULL, source VARCHAR(40), order_id VARCHAR(36) UNIQUE,
    report_html MEDIUMTEXT, created_at BIGINT NOT NULL
  ) CHARACTER SET utf8mb4`,
  // Browser details of an order not yet paid, for Meta's server-side count. Deleted when it is paid, or after 7 days. See lib/meta.ts.
  `CREATE TABLE IF NOT EXISTS meta_orders (
    order_id VARCHAR(36) PRIMARY KEY, browser TEXT NOT NULL, created_at BIGINT NOT NULL
  ) CHARACTER SET utf8mb4`,
  // WhatsApp (lib/whatsapp.ts). who = "+91…", or WhatsApp's own id for a person who hides the number.
  // wa_chats: the answers given so far in a chat. wa_seen: messages already handled (as a hash). wa_stops: never write first to these.
  `CREATE TABLE IF NOT EXISTS wa_chats (who VARCHAR(150) PRIMARY KEY, state TEXT NOT NULL, updated_at BIGINT NOT NULL) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS wa_seen (id VARCHAR(64) PRIMARY KEY, seen_at BIGINT NOT NULL) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS wa_stops (who VARCHAR(150) PRIMARY KEY, stopped_at BIGINT NOT NULL) CHARACTER SET utf8mb4`,
  // wa_forms: the random address of one chat's form page (app/ghar-chat).
  `CREATE TABLE IF NOT EXISTS wa_forms (id VARCHAR(40) PRIMARY KEY, who VARCHAR(150) NOT NULL, made_at BIGINT NOT NULL) CHARACTER SET utf8mb4`,
  // wa_chain: the follow-up of one number, at most 2 messages (lib/ghar/waFollow.ts).
  `CREATE TABLE IF NOT EXISTS wa_chain (
    mobile VARCHAR(20) PRIMARY KEY, lead_id VARCHAR(36) NOT NULL, step INT NOT NULL, next_at BIGINT, ended VARCHAR(20), created_at BIGINT NOT NULL
  ) CHARACTER SET utf8mb4`,
  // wa_sales: a report on its way into a chat; url = '' when it was bought on the site. done = files already sent; next_at = when to look again (lib/ghar/waSale.ts).
  `CREATE TABLE IF NOT EXISTS wa_sales (
    order_id VARCHAR(36) PRIMARY KEY, who VARCHAR(150) NOT NULL, url VARCHAR(191) NOT NULL, expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL,
    next_at BIGINT, done INT NOT NULL DEFAULT 0, tries INT NOT NULL DEFAULT 0, sent_at BIGINT
  ) CHARACTER SET utf8mb4`,
  // Opened pages, and where the person behind an estimate or an order came from (ref = its id). For the owner's dashboard, see lib/dash.ts.
  `CREATE TABLE IF NOT EXISTS visits (
    id BIGINT PRIMARY KEY AUTO_INCREMENT, sid VARCHAR(22) NOT NULL, path VARCHAR(191) NOT NULL, utm TEXT, ref VARCHAR(191), device VARCHAR(10), created_at BIGINT NOT NULL, KEY visits_sid (sid), KEY visits_at (created_at)
  ) CHARACTER SET utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sources (ref VARCHAR(36) PRIMARY KEY, utm TEXT NOT NULL, created_at BIGINT NOT NULL) CHARACTER SET utf8mb4`,
  // What happened to the payment window of an order: asked, shown, closed, failed, blocked (lib/ghar/paySteps.ts). app = Facebook's or Instagram's own browser.
  `CREATE TABLE IF NOT EXISTS pay_steps (
    id BIGINT PRIMARY KEY AUTO_INCREMENT, order_id VARCHAR(36) NOT NULL, step VARCHAR(10) NOT NULL, reason VARCHAR(60), detail VARCHAR(200), app VARCHAR(10), created_at BIGINT NOT NULL, KEY pay_steps_order (order_id)
  ) CHARACTER SET utf8mb4`,
  // wa_sent: every follow-up message. id = the end of its payment button's address (app/ghar-pay), and what Meta's delivered / read notices bring back.
  // step: 1 = the budget, 2 = the question of the next day, 3 = the word 5 hours after an answer, 4 = a paid report. wamid = WhatsApp's own id, which a press of a button names.
  `CREATE TABLE IF NOT EXISTS wa_sent (
    id VARCHAR(40) PRIMARY KEY, who VARCHAR(150) NOT NULL, mobile VARCHAR(20) NOT NULL, lead_id VARCHAR(36) NOT NULL, step INT NOT NULL, wamid VARCHAR(191), sent_at BIGINT NOT NULL,
    delivered_at BIGINT, read_at BIGINT, failed_at BIGINT, opened_at BIGINT, talk_at BIGINT, stop_at BIGINT
  ) CHARACTER SET utf8mb4`,
  // The owner's calls to a number from the admin lists. pending_at = Call was pressed and "did you talk?" is not answered yet. result = "talked" or "again".
  `CREATE TABLE IF NOT EXISTS lead_calls (
    mobile VARCHAR(20) PRIMARY KEY, pending_at BIGINT, result VARCHAR(10), result_at BIGINT
  ) CHARACTER SET utf8mb4`,
  // The form of the passes (lib/pass.ts): who bought which order, and the WhatsApp line shown under the number. fresh = the account had never been used before this order.
  `CREATE TABLE IF NOT EXISTS pass_orders (
    order_id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) NOT NULL, name VARCHAR(191) NOT NULL, mobile VARCHAR(20) NOT NULL, wa_line VARCHAR(10) NOT NULL,
    fresh INT NOT NULL, lang VARCHAR(2) NOT NULL, signed_at BIGINT, created_at BIGINT NOT NULL, KEY pass_orders_user (user_id)
  ) CHARACTER SET utf8mb4`,
  // One monthly pass, from its approval to its end. It never writes into purchases: books bought for good stay untouched.
  // state: new, live, pending (a debit failed, more tries follow), paused (by the buyer in the UPI app), stopped, failed, done, expired (never paid), double (paid twice, to be refunded).
  // cut_ok = Razorpay has confirmed the end of the autopay. flag = something for the owner to look at.
  `CREATE TABLE IF NOT EXISTS pass_subs (
    id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) NOT NULL, rzp_sub VARCHAR(60) NOT NULL UNIQUE, pay_url VARCHAR(191), state VARCHAR(10) NOT NULL,
    first_amount INT NOT NULL, monthly INT NOT NULL, start_at BIGINT NOT NULL, paid_until BIGINT, email_key VARCHAR(191) NOT NULL, mobile VARCHAR(20) NOT NULL,
    first_paid_at BIGINT, stop_at BIGINT, stopped_by VARCHAR(10), cut_ok INT NOT NULL DEFAULT 0, trouble_at BIGINT, reminded_for BIGINT, looked_at BIGINT, flag VARCHAR(20),
    created_at BIGINT NOT NULL, KEY pass_subs_user (user_id), KEY pass_subs_state (state)
  ) CHARACTER SET utf8mb4`,
  // Razorpay plans made so far (k = key id + amount): a plan cannot be changed, so a new monthly price gets a new one.
  `CREATE TABLE IF NOT EXISTS pass_plans (k VARCHAR(80) PRIMARY KEY, plan_id VARCHAR(60) NOT NULL) CHARACTER SET utf8mb4`,
  // The page a monthly pass reader is on, for books not in purchases.
  `CREATE TABLE IF NOT EXISTS pass_pages (
    user_id VARCHAR(36) NOT NULL, product_slug VARCHAR(120) NOT NULL, page INT NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (user_id, product_slug)
  ) CHARACTER SET utf8mb4`,
];

// Columns added after the first release. Each runs once; "duplicate column" errors are ignored.
const MIGRATIONS = [
  "ALTER TABLE purchases ADD COLUMN expires_at BIGINT NULL",
  // Mobile login: users may sign up with a phone only, so email becomes optional.
  "ALTER TABLE users ADD COLUMN phone VARCHAR(20) NULL",
  "CREATE UNIQUE INDEX users_phone ON users (phone)",
  "ALTER TABLE users MODIFY email VARCHAR(191) NULL",
  "ALTER TABLE sessions ADD COLUMN created_at BIGINT NULL",
  // Checkout info (name/WhatsApp/address) collected alongside payment, and the owner's
  // super-admin activate/deactivate switch.
  "ALTER TABLE users ADD COLUMN name VARCHAR(191) NULL",
  "ALTER TABLE users ADD COLUMN whatsapp VARCHAR(20) NULL",
  "ALTER TABLE users ADD COLUMN address VARCHAR(255) NULL",
  "ALTER TABLE users ADD COLUMN city VARCHAR(120) NULL",
  "ALTER TABLE users ADD COLUMN active TINYINT(1) NULL DEFAULT 1",
  // Profile photo (app/account — the Profile page).
  "ALTER TABLE users ADD COLUMN photo_url VARCHAR(500) NULL",
  // Password sign-in (replaces the 6-digit-code login; codes now only recover a forgotten password).
  "ALTER TABLE users ADD COLUMN password_hash VARCHAR(255) NULL",
  // Owner's private note on an order (admin order detail page).
  "ALTER TABLE orders ADD COLUMN notes TEXT NULL",
  // A second product bought in the same payment (the seven books with the house-cost report). See lib/ghar/books.ts.
  "ALTER TABLE orders ADD COLUMN addon_slug VARCHAR(120) NULL",
  // An estimate copied for an order with books points at the estimate it came from.
  "ALTER TABLE house_leads ADD COLUMN parent_id VARCHAR(36) NULL",
  // WhatsApp follow-up: when the number was given under the WhatsApp line, and which wording it was. NULL = not shown, or a box left empty: never message.
  "ALTER TABLE house_leads ADD COLUMN wa_yes_at BIGINT NULL",
  "ALTER TABLE house_leads ADD COLUMN wa_line VARCHAR(10) NULL",
  // How the building work is done, as answered on WhatsApp: given (full contract given), togive (still to be given), self.
  "ALTER TABLE house_leads ADD COLUMN work VARCHAR(10) NULL",
  "CREATE INDEX wa_sent_mobile ON wa_sent (mobile, sent_at)",
  // When a paid report went out in the template sk_report_ready. The four papers follow when its button is pressed.
  "ALTER TABLE wa_sales ADD COLUMN ready_at BIGINT NULL",
  // The offer the owner sends by hand from the admin list, and what was said on the phone about WhatsApp (lib/ghar/waHand.ts).
  "ALTER TABLE wa_sent ADD COLUMN by_hand INT NULL",
  "ALTER TABLE lead_calls ADD COLUMN yes_at BIGINT NULL",
  "ALTER TABLE lead_calls ADD COLUMN no_at BIGINT NULL",
  "ALTER TABLE lead_calls ADD COLUMN own_at BIGINT NULL",
];

// SQLite accepts the same statements once the MySQL-only table option is removed.
const SQLITE_SCHEMA = MYSQL_SCHEMA.map((s) => s.replace(/\s*CHARACTER SET utf8mb4$/, "").replace("BIGINT PRIMARY KEY AUTO_INCREMENT", "INTEGER PRIMARY KEY AUTOINCREMENT").replace(/, KEY \w+ \(\w+\)/g, ""));

async function mysqlDriver(url: string): Promise<Driver> {
  const mysql = await import("mysql2/promise");
  const pool = mysql.createPool({ uri: url, connectionLimit: 5, charset: "utf8mb4" });
  for (const s of MYSQL_SCHEMA) await pool.query(s);
  for (const m of MIGRATIONS) await pool.query(m).catch(() => {});
  return {
    async all(sql, params = []) {
      const [rows] = await pool.query(sql, params);
      return rows as Row[];
    },
    async run(sql, params = []) {
      const [res]: any = await pool.query(sql, params);
      return { changes: res.affectedRows ?? 0 };
    },
  };
}

async function sqliteDriver(): Promise<Driver> {
  const fs = await import("fs");
  const path = await import("path");
  const sqliteModule = "node:sqlite"; // built into Node 22.5+, used only for local preview
  const { DatabaseSync } = (await import(/* webpackIgnore: true */ sqliteModule)) as any;
  const dir = path.join(process.cwd(), "local-data");
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, "preview.sqlite"));
  for (const s of SQLITE_SCHEMA) db.exec(s);
  for (const m of MIGRATIONS) { try { db.exec(m.replace(" NULL", "")); } catch { /* already added */ } }
  // SQLite cannot drop NOT NULL with ALTER: rebuild an old preview users table once so email can be empty.
  const emailCol = (db.prepare("PRAGMA table_info(users)").all() as Row[]).find((c) => c.name === "email");
  if (emailCol?.notnull) {
    db.exec(`BEGIN;
      CREATE TABLE users_new (id VARCHAR(36) PRIMARY KEY, email VARCHAR(191) UNIQUE, phone VARCHAR(20) UNIQUE, created_at BIGINT NOT NULL);
      INSERT INTO users_new (id, email, phone, created_at) SELECT id, email, phone, created_at FROM users;
      DROP TABLE users; ALTER TABLE users_new RENAME TO users; COMMIT;`);
  }
  return {
    async all(sql, params = []) {
      return db.prepare(sql).all(...params) as Row[];
    },
    async run(sql, params = []) {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes) };
    },
  };
}

let driver: Promise<Driver> | null = null;

function getDriver() {
  if (!driver) {
    const url = process.env.DATABASE_URL || "";
    if (url.startsWith("mysql://")) driver = mysqlDriver(url);
    else if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL (MySQL) is required in production");
    else driver = sqliteDriver();
    driver.catch(() => { driver = null; });
  }
  return driver;
}

export async function all<T = Row>(sql: string, params: any[] = []) {
  return (await (await getDriver()).all(sql, params)) as T[];
}

export async function one<T = Row>(sql: string, params: any[] = []) {
  return (await all<T>(sql, params))[0] ?? null;
}

export async function run(sql: string, params: any[] = []) {
  return (await getDriver()).run(sql, params);
}
