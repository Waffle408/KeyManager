const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const mysql = require("mysql2/promise");

let mainWindow;
let connection = null;

const DB_FILE = path.join(app.getPath("userData"), "databases.json");
// Prefer path relative to this file so schema is found when running from any cwd (dev or packaged)
const SCHEMA_PATH = fs.existsSync(path.join(__dirname, "..", "schema.sql"))
  ? path.join(__dirname, "..", "schema.sql")
  : path.join(app.getAppPath(), "schema.sql");
const REQUIRED_TABLES = [
  "departments", "cabinets", "employees", "keys", "assignments", "audit_log",
  "key_systems", "barrel_types", "doors", "door_access", "settings"
];

function loadDbList() {
  if (!fs.existsSync(DB_FILE)) return [];
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function saveDbList(list) {
  fs.writeFileSync(DB_FILE, JSON.stringify(list, null, 2));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), "dist", "index.html"));
  }
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (connection) connection.end().catch(() => {});
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

function getConnection() {
  if (!connection) throw new Error("Not connected to database");
  return connection;
}

async function auditLog(conn, tableName, recordId, action, oldValues, newValues, actor = "system") {
  try {
    const [rows] = await conn.query("SELECT value FROM settings WHERE `key` = ?", ["audit_enabled"]);
    const enabled = rows.length && rows[0].value !== "0" && rows[0].value !== "false";
    if (!enabled) return;
  } catch (_) {}
  await conn.query(
    "INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, actor) VALUES (?, ?, ?, ?, ?, ?)",
    [
      tableName,
      String(recordId),
      action,
      oldValues != null ? JSON.stringify(oldValues) : null,
      newValues != null ? JSON.stringify(newValues) : null,
      actor
    ]
  );
}

/* ---------- DB ---------- */
ipcMain.removeHandler("db:list");
ipcMain.handle("db:list", () => loadDbList());

ipcMain.removeHandler("db:create");
ipcMain.handle("db:create", async (event, config) => {
  const send = (step, message) => {
    try { event.sender.send("db:create:progress", { step, message }); } catch (_) {}
  };
  const host = config?.host;
  const user = config?.user;
  const password = config?.password;
  const database = config?.database;
  const port = config?.port != null ? config.port : 3306;
  if (!host || !user || password == null || !database) throw new Error("db.create requires host, user, password, and database");
  if (!fs.existsSync(SCHEMA_PATH)) throw new Error("schema.sql not found");

  let conn = null;
  try {
    send("connecting", "Connecting to server…");
    conn = await mysql.createConnection({ host, port, user, password });
    send("creating_database", "Creating database…");
    await conn.query(`CREATE DATABASE IF NOT EXISTS ${conn.escapeId(database)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    send("running_schema", "Running schema…");
    await conn.query("USE ??", [database]);
    if (!fs.existsSync(SCHEMA_PATH)) throw new Error(`Schema file not found: ${SCHEMA_PATH}`);
    const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");
    if (!schemaSql.includes("CREATE TABLE")) throw new Error(`Schema file appears empty or invalid (path: ${SCHEMA_PATH})`);
    const statements = schemaSql
      .replace(/\r\n/g, "\n")
      .split(/;\s*[\r\n]+/)
      .map((s) => s.replace(/^\s*--[^\n]*\n/gm, "").trim())
      .filter((s) => s.length > 0);
    if (statements.length < 10) throw new Error(`Schema split produced too few statements (${statements.length}); check schema at ${SCHEMA_PATH}`);
    for (let i = 0; i < statements.length; i++) {
      const stmt = statements[i];
      if (!stmt) continue;
      try {
        await conn.query(stmt + (stmt.endsWith(";") ? "" : ";"));
      } catch (schemaErr) {
        throw new Error(`Schema statement ${i + 1} failed: ${schemaErr.message || "Schema execution failed"}`);
      }
    }
    // Use SHOW TABLES so we verify against the current database (same session as CREATE TABLE)
    const [showRows] = await conn.query("SHOW TABLES");
    const existingTables = (showRows || []).map((r) => {
      const v = Object.values(r)[0];
      return (v && String(v)).toLowerCase();
    });
    const missing = REQUIRED_TABLES.filter((t) => !existingTables.includes(t.toLowerCase()));
    if (missing.length > 0) {
      const [dbRows] = await conn.query("SELECT DATABASE() AS db");
      const currentDb = dbRows[0]?.db ?? "(null)";
      throw new Error(
        `Schema verification failed: missing tables: ${missing.join(", ")}. ` +
          `Current database: ${currentDb}. Tables found: ${existingTables.length ? existingTables.join(", ") : "(none)"}.`
      );
    }
  } finally {
    if (conn) conn.end().catch(() => {});
  }
  send("saving_profile", "Saving profile…");
  const id = Date.now();
  const list = loadDbList();
  list.push({ id, host, port, user, password, database });
  saveDbList(list);
  send("success", "Database created and profile saved.");
  return id;
});

ipcMain.removeHandler("db:connect");
ipcMain.handle("db:connect", async (_e, id) => {
  const list = loadDbList();
  const db = list.find((d) => Number(d.id) === Number(id));
  if (!db) throw new Error("Database not found");
  connection = await mysql.createConnection({
    host: db.host,
    port: db.port != null ? db.port : 3306,
    user: db.user,
    password: db.password,
    database: db.database
  });
  return true;
});

ipcMain.removeHandler("db:delete");
ipcMain.handle("db:delete", (_e, id) => {
  const idToRemove = id != null ? Number(id) : NaN;
  const list = loadDbList().filter((d) => Number(d.id) !== idToRemove);
  saveDbList(list);
  return true;
});

ipcMain.removeHandler("db:clearAll");
ipcMain.handle("db:clearAll", () => {
  saveDbList([]);
  return true;
});

/* ---------- Employees ---------- */
ipcMain.removeHandler("employees:list");
ipcMain.handle("employees:list", async (_e, activeOnly) => {
  const conn = getConnection();
  const [rows] = activeOnly === true
    ? await conn.query("SELECT * FROM employees WHERE archived_at IS NULL ORDER BY name")
    : await conn.query("SELECT * FROM employees ORDER BY name");
  return rows;
});

ipcMain.removeHandler("employees:get");
ipcMain.handle("employees:get", async (_e, id) => {
  const conn = getConnection();
  const [rows] = await conn.query("SELECT * FROM employees WHERE id = ?", [id]);
  return rows[0] ?? null;
});

ipcMain.removeHandler("employees:create");
ipcMain.handle("employees:create", async (_e, data) => {
  const conn = getConnection();
  const [r] = await conn.query(
    "INSERT INTO employees (name, department_id, email, employee_number, job_title, notes) VALUES (?, ?, ?, ?, ?, ?)",
    [data?.name ?? "", data?.department_id ?? null, data?.email ?? null, data?.employee_number ?? null, (data?.job_title ?? "").trim() || null, (data?.notes ?? "").trim() || null]
  );
  await auditLog(conn, "employees", r.insertId, "create", null, data);
  return r.insertId;
});

ipcMain.removeHandler("employees:update");
ipcMain.handle("employees:update", async (_e, id, data) => {
  const conn = getConnection();
  const [[oldRow]] = await conn.query("SELECT * FROM employees WHERE id = ?", [id]);
  if (!oldRow) throw new Error("Employee not found");
  await conn.query(
    "UPDATE employees SET name = ?, department_id = ?, email = ?, employee_number = ?, job_title = ?, notes = ? WHERE id = ?",
    [data?.name ?? "", data?.department_id ?? null, data?.email ?? null, data?.employee_number ?? null, (data?.job_title ?? "").trim() || null, (data?.notes ?? "").trim() || null, id]
  );
  await auditLog(conn, "employees", id, "update", oldRow, data);
  return true;
});

ipcMain.removeHandler("employees:archive");
ipcMain.handle("employees:archive", async (_e, id) => {
  const conn = getConnection();
  const [[oldRow]] = await conn.query("SELECT * FROM employees WHERE id = ?", [id]);
  if (!oldRow) throw new Error("Employee not found");
  await conn.query("UPDATE employees SET archived_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
  await auditLog(conn, "employees", id, "archive", oldRow, { archived_at: "now" });
  return true;
});

ipcMain.removeHandler("employees:reactivate");
ipcMain.handle("employees:reactivate", async (_e, id) => {
  const conn = getConnection();
  await conn.query("UPDATE employees SET archived_at = NULL WHERE id = ?", [id]);
  return true;
});

ipcMain.removeHandler("employees:assignments");
ipcMain.handle("employees:assignments", async (_e, employeeId) => {
  const conn = getConnection();
  const [rows] = await conn.query(
    `SELECT a.id, a.key_id, a.employee_id, a.assigned_at, a.due_date, a.returned_at, a.notes,
      k.key_number, k.key_name, k.description, k.type AS key_type, c.name AS cabinet_name, c.key_prefix AS cabinet_key_prefix
      FROM assignments a JOIN \`keys\` k ON k.id = a.key_id LEFT JOIN cabinets c ON c.id = k.cabinet_id
      WHERE a.employee_id = ? ORDER BY a.assigned_at DESC`,
    [employeeId]
  );
  return rows;
});

/* ---------- Keys ---------- */
ipcMain.removeHandler("keys:createRange");
ipcMain.handle("keys:createRange", async (_e, start, end, cabinetId, type, keySystemId, barrelTypeId, keyName, description, keyPrefix) => {
  const conn = getConnection();
  const typeVal = type ?? "physical";
  const ksId = keySystemId != null ? Number(keySystemId) : null;
  const btId = barrelTypeId != null ? Number(barrelTypeId) : null;
  const nameVal = (keyName ?? "").trim() || null;
  const descVal = (description ?? "").trim() || null;
  const prefixVal = (keyPrefix ?? "").trim() || null;
  const startNum = Number(start);
  const endNum = Number(end);
  if (endNum < startNum) throw new Error("End number must be greater than or equal to start number");
  if (prefixVal != null) {
    await conn.query("UPDATE cabinets SET key_prefix = ? WHERE id = ?", [prefixVal, cabinetId]);
  }
  const [existing] = await conn.query("SELECT key_number FROM `keys` WHERE cabinet_id = ? AND key_number >= ? AND key_number <= ?", [cabinetId, startNum, endNum]);
  const existingSet = new Set(existing.map((r) => r.key_number));
  const toInsert = [];
  for (let n = startNum; n <= endNum; n++) {
    if (!existingSet.has(n)) toInsert.push(n);
  }
  if (toInsert.length === 0) {
    const list = existing.map((r) => r.key_number).sort((a, b) => a - b);
    const sample = list.length <= 5 ? list.join(", ") : `${list.slice(0, 3).join(", ")}… (${list.length} total)`;
    throw new Error(`All key numbers ${startNum}–${endNum} already exist in this cabinet. Example: ${sample}`);
  }
  for (const n of toInsert) {
    await conn.query(
      "INSERT INTO `keys` (cabinet_id, key_system_id, barrel_type_id, key_number, key_name, description, type) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [cabinetId, ksId, btId, n, nameVal, descVal, typeVal]
    );
  }
  return { created: toInsert.length, skipped: existingSet.size };
});

ipcMain.removeHandler("keys:createCopies");
ipcMain.handle("keys:createCopies", async (_e, copies, type, keyName, description) => {
  const conn = getConnection();
  const typeVal = type ?? "physical";
  const nameVal = (keyName ?? "").trim() || null;
  const descVal = (description ?? "").trim() || null;
  const count = Math.max(1, Math.floor(Number(copies) || 1));
  for (let i = 0; i < count; i++) {
    await conn.query(
      "INSERT INTO `keys` (cabinet_id, key_system_id, barrel_type_id, key_number, key_name, description, type) VALUES (NULL, NULL, NULL, 0, ?, ?, ?)",
      [nameVal, descVal, typeVal]
    );
  }
  return { created: count, skipped: 0 };
});

ipcMain.removeHandler("keys:list");
ipcMain.handle("keys:list", async (_e, filter) => {
  const conn = getConnection();
  let sql = `SELECT k.*, c.name AS cabinet_name, c.key_prefix AS cabinet_key_prefix,
    ks.name AS key_system_name, bt.name AS barrel_type_name, bt.is_master AS barrel_is_master
    FROM \`keys\` k LEFT JOIN cabinets c ON c.id = k.cabinet_id
    LEFT JOIN key_systems ks ON ks.id = k.key_system_id LEFT JOIN barrel_types bt ON bt.id = k.barrel_type_id WHERE 1=1`;
  const params = [];
  if (filter?.cabinetId != null) { sql += " AND k.cabinet_id = ?"; params.push(filter.cabinetId); }
  if (filter?.standalone === true) { sql += " AND k.cabinet_id IS NULL"; }
  if (filter?.keySystemId != null) { sql += " AND k.key_system_id = ?"; params.push(filter.keySystemId); }
  if (filter?.barrelTypeId != null) { sql += " AND k.barrel_type_id = ?"; params.push(filter.barrelTypeId); }
  if (filter?.type != null && filter.type !== "") { sql += " AND k.type = ?"; params.push(filter.type); }
  if (filter?.archived === true) sql += " AND k.archived_at IS NOT NULL";
  else if (filter?.archived === false) sql += " AND k.archived_at IS NULL";
  sql += " ORDER BY k.cabinet_id, k.key_number";
  const [rows] = await conn.query(sql, params);
  return rows;
});

ipcMain.removeHandler("keys:assignmentsList");
ipcMain.handle("keys:assignmentsList", async () => {
  const conn = getConnection();
  const [rows] = await conn.query(
    `SELECT a.id, a.key_id, a.employee_id, a.assigned_at, a.due_date, a.notes,
      e.name AS employee_name, k.key_number, k.key_name, k.description, k.type AS key_type,
      c.name AS cabinet_name, c.key_prefix AS cabinet_key_prefix, ks.name AS key_system_name, bt.name AS barrel_type_name
      FROM assignments a JOIN employees e ON e.id = a.employee_id JOIN \`keys\` k ON k.id = a.key_id
      LEFT JOIN cabinets c ON c.id = k.cabinet_id
      LEFT JOIN key_systems ks ON ks.id = k.key_system_id LEFT JOIN barrel_types bt ON bt.id = k.barrel_type_id
      WHERE a.returned_at IS NULL ORDER BY a.assigned_at DESC`
  );
  return rows;
});

ipcMain.removeHandler("keys:doorsForKey");
ipcMain.handle("keys:doorsForKey", async (_e, keyId) => {
  const conn = getConnection();
  const [[keyRow]] = await conn.query("SELECT key_system_id, barrel_type_id FROM `keys` WHERE id = ?", [keyId]);
  if (!keyRow || !keyRow.key_system_id) return [];
  if (!keyRow.barrel_type_id) {
    const [doors] = await conn.query("SELECT d.id, d.name, d.location, d.key_system_id FROM doors d WHERE d.key_system_id = ? ORDER BY d.name", [keyRow.key_system_id]);
    return doors;
  }
  const [[bt]] = await conn.query("SELECT is_master FROM barrel_types WHERE id = ?", [keyRow.barrel_type_id]);
  if (bt?.is_master) {
    const [doors] = await conn.query("SELECT d.id, d.name, d.location, d.key_system_id FROM doors d WHERE d.key_system_id = ? ORDER BY d.name", [keyRow.key_system_id]);
    return doors;
  }
  const [doors] = await conn.query(
    `SELECT d.id, d.name, d.location, d.key_system_id FROM doors d INNER JOIN door_access da ON da.door_id = d.id AND da.barrel_type_id = ? WHERE d.key_system_id = ? ORDER BY d.name`,
    [keyRow.barrel_type_id, keyRow.key_system_id]
  );
  return doors;
});

ipcMain.removeHandler("keys:assign");
ipcMain.handle("keys:assign", async (_e, keyId, employeeId, dueDate, notes) => {
  const conn = getConnection();
  await conn.query("INSERT INTO assignments (key_id, employee_id, due_date, notes) VALUES (?, ?, ?, ?)", [keyId, employeeId, dueDate || null, (notes ?? "").trim() || null]);
  await auditLog(conn, "assignments", keyId, "assign", null, { key_id: keyId, employee_id: employeeId, due_date: dueDate, notes });
  return true;
});

ipcMain.removeHandler("keys:return");
ipcMain.handle("keys:return", async (_e, keyId) => {
  const conn = getConnection();
  const [rows] = await conn.query("SELECT id FROM assignments WHERE key_id = ? AND returned_at IS NULL ORDER BY assigned_at DESC LIMIT 1", [keyId]);
  if (rows.length === 0) throw new Error("No active assignment for this key");
  await conn.query("UPDATE assignments SET returned_at = CURRENT_TIMESTAMP WHERE id = ?", [rows[0].id]);
  await auditLog(conn, "assignments", rows[0].id, "return", null, { key_id: keyId });
  return true;
});

ipcMain.removeHandler("keys:history");
ipcMain.handle("keys:history", async (_e, keyId) => {
  const conn = getConnection();
  const [rows] = await conn.query("SELECT a.*, e.name AS employee_name FROM assignments a JOIN employees e ON e.id = a.employee_id WHERE a.key_id = ? ORDER BY a.assigned_at DESC", [keyId]);
  return rows;
});

ipcMain.removeHandler("keys:update");
ipcMain.handle("keys:update", async (_e, id, data) => {
  const conn = getConnection();
  const [[oldRow]] = await conn.query("SELECT * FROM `keys` WHERE id = ?", [id]);
  if (!oldRow) throw new Error("Key not found");
  const notes = (data?.notes ?? "").trim();
  const typeVal = data?.type != null ? data.type : oldRow.type;
  const keyName = (data?.key_name ?? "").trim() || null;
  const description = (data?.description ?? "").trim() || null;
  await conn.query("UPDATE `keys` SET type = ?, notes = ?, key_name = ?, description = ? WHERE id = ?", [typeVal, notes || null, keyName, description, id]);
  await auditLog(conn, "keys", id, "update", oldRow, { type: typeVal, notes: notes || null, key_name: keyName, description });
  return true;
});

ipcMain.removeHandler("keys:archive");
ipcMain.handle("keys:archive", async (_e, id) => {
  const conn = getConnection();
  const [[oldRow]] = await conn.query("SELECT * FROM `keys` WHERE id = ?", [id]);
  if (!oldRow) throw new Error("Key not found");
  const [active] = await conn.query("SELECT id FROM assignments WHERE key_id = ? AND returned_at IS NULL LIMIT 1", [id]);
  if (active.length) throw new Error("Cannot archive key with active assignment; return it first");
  await conn.query("UPDATE `keys` SET archived_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
  await auditLog(conn, "keys", id, "archive", oldRow, { archived_at: "now" });
  return true;
});

/* ---------- Meta ---------- */
ipcMain.removeHandler("meta:departments");
ipcMain.handle("meta:departments", async () => {
  const conn = getConnection();
  const [rows] = await conn.query("SELECT * FROM departments ORDER BY name");
  return rows;
});

ipcMain.removeHandler("meta:cabinets");
ipcMain.handle("meta:cabinets", async (_e, includeArchived) => {
  const conn = getConnection();
  const sql = includeArchived === true ? "SELECT * FROM cabinets ORDER BY name" : "SELECT * FROM cabinets WHERE archived_at IS NULL ORDER BY name";
  const [rows] = await conn.query(sql);
  return rows;
});

ipcMain.removeHandler("meta:createCabinet");
ipcMain.handle("meta:createCabinet", async (_e, data) => {
  const conn = getConnection();
  const name = (data?.name ?? "").trim();
  if (!name) throw new Error("Cabinet name is required");
  const location = (data?.location ?? "").trim() || null;
  const keyPrefix = (data?.key_prefix ?? "").trim() || null;
  const notes = (data?.notes ?? "").trim() || null;
  const [r] = await conn.query("INSERT INTO cabinets (name, location, key_prefix, notes) VALUES (?, ?, ?, ?)", [name, location, keyPrefix, notes]);
  await auditLog(conn, "cabinets", r.insertId, "create", null, { name, location, key_prefix: keyPrefix, notes });
  return r.insertId;
});

ipcMain.removeHandler("meta:updateCabinet");
ipcMain.handle("meta:updateCabinet", async (_e, id, data) => {
  const conn = getConnection();
  const [[oldRow]] = await conn.query("SELECT * FROM cabinets WHERE id = ?", [id]);
  if (!oldRow) throw new Error("Cabinet not found");
  const name = (data?.name ?? "").trim();
  if (!name) throw new Error("Cabinet name is required");
  const location = (data?.location ?? "").trim() || null;
  const keyPrefix = (data?.key_prefix ?? "").trim() || null;
  const notes = (data?.notes ?? "").trim() || null;
  await conn.query("UPDATE cabinets SET name = ?, location = ?, key_prefix = ?, notes = ? WHERE id = ?", [name, location, keyPrefix, notes, id]);
  await auditLog(conn, "cabinets", id, "update", oldRow, { name, location, key_prefix: keyPrefix, notes });
  return true;
});

ipcMain.removeHandler("meta:archiveCabinet");
ipcMain.handle("meta:archiveCabinet", async (_e, id) => {
  const conn = getConnection();
  const [[oldRow]] = await conn.query("SELECT * FROM cabinets WHERE id = ?", [id]);
  if (!oldRow) throw new Error("Cabinet not found");
  await conn.query("UPDATE cabinets SET archived_at = CURRENT_TIMESTAMP WHERE id = ?", [id]);
  await auditLog(conn, "cabinets", id, "archive", oldRow, { archived_at: "now" });
  return true;
});

ipcMain.removeHandler("meta:createDepartment");
ipcMain.handle("meta:createDepartment", async (_e, data) => {
  const conn = getConnection();
  const name = (data?.name ?? "").trim();
  if (!name) throw new Error("Department name is required");
  const [r] = await conn.query("INSERT INTO departments (name) VALUES (?)", [name]);
  return r.insertId;
});

ipcMain.removeHandler("meta:keySystems");
ipcMain.handle("meta:keySystems", async () => {
  const conn = getConnection();
  const [rows] = await conn.query("SELECT * FROM key_systems ORDER BY name");
  return rows;
});

ipcMain.removeHandler("meta:barrelTypes");
ipcMain.handle("meta:barrelTypes", async (_e, keySystemId) => {
  const conn = getConnection();
  if (keySystemId == null) {
    const [rows] = await conn.query("SELECT bt.*, ks.name AS key_system_name FROM barrel_types bt JOIN key_systems ks ON ks.id = bt.key_system_id ORDER BY ks.name, bt.name");
    return rows;
  }
  const [rows] = await conn.query("SELECT * FROM barrel_types WHERE key_system_id = ? ORDER BY is_master DESC, name", [keySystemId]);
  return rows;
});

ipcMain.removeHandler("meta:createKeySystem");
ipcMain.handle("meta:createKeySystem", async (_e, data) => {
  const conn = getConnection();
  const name = (data?.name ?? "").trim();
  if (!name) throw new Error("Key system name is required");
  const description = (data?.description ?? "").trim() || null;
  const [r] = await conn.query("INSERT INTO key_systems (name, description) VALUES (?, ?)", [name, description]);
  return r.insertId;
});

ipcMain.removeHandler("meta:createBarrelType");
ipcMain.handle("meta:createBarrelType", async (_e, data) => {
  const conn = getConnection();
  const name = (data?.name ?? "").trim();
  if (!name) throw new Error("Barrel type name is required");
  const keySystemId = data?.key_system_id;
  if (keySystemId == null) throw new Error("Key system is required");
  const isMaster = data?.is_master === true ? 1 : 0;
  const [r] = await conn.query("INSERT INTO barrel_types (key_system_id, name, is_master) VALUES (?, ?, ?)", [keySystemId, name, isMaster]);
  return r.insertId;
});

/* ---------- Doors ---------- */
ipcMain.removeHandler("doors:list");
ipcMain.handle("doors:list", async (_e, filter) => {
  const conn = getConnection();
  let sql = "SELECT d.*, ks.name AS key_system_name FROM doors d JOIN key_systems ks ON ks.id = d.key_system_id WHERE 1=1";
  const params = [];
  if (filter?.keySystemId != null) { sql += " AND d.key_system_id = ?"; params.push(filter.keySystemId); }
  sql += " ORDER BY d.key_system_id, d.name";
  const [rows] = await conn.query(sql, params);
  return rows;
});

ipcMain.removeHandler("doors:create");
ipcMain.handle("doors:create", async (_e, data) => {
  const conn = getConnection();
  const name = (data?.name ?? "").trim();
  if (!name) throw new Error("Door name is required");
  const keySystemId = data?.key_system_id;
  if (keySystemId == null) throw new Error("Key system is required");
  const location = (data?.location ?? "").trim() || null;
  const [r] = await conn.query("INSERT INTO doors (key_system_id, name, location) VALUES (?, ?, ?)", [keySystemId, name, location]);
  return r.insertId;
});

ipcMain.removeHandler("doors:getAccess");
ipcMain.handle("doors:getAccess", async (_e, doorId) => {
  const conn = getConnection();
  const [rows] = await conn.query("SELECT barrel_type_id FROM door_access WHERE door_id = ?", [doorId]);
  return rows.map((r) => r.barrel_type_id);
});

ipcMain.removeHandler("doors:setAccess");
ipcMain.handle("doors:setAccess", async (_e, doorId, barrelTypeIds) => {
  const conn = getConnection();
  await conn.query("DELETE FROM door_access WHERE door_id = ?", [doorId]);
  const ids = Array.isArray(barrelTypeIds) ? barrelTypeIds : [];
  for (const btId of ids) {
    if (btId != null) await conn.query("INSERT INTO door_access (door_id, barrel_type_id) VALUES (?, ?)", [doorId, btId]);
  }
  return true;
});

/* ---------- Settings ---------- */
ipcMain.removeHandler("settings:get");
ipcMain.handle("settings:get", async (_e, key) => {
  const conn = getConnection();
  try {
    const [rows] = await conn.query("SELECT value FROM settings WHERE `key` = ?", [key]);
    return rows.length ? rows[0].value : null;
  } catch (_) {
    return null;
  }
});

ipcMain.removeHandler("settings:set");
ipcMain.handle("settings:set", async (_e, key, value) => {
  const conn = getConnection();
  await conn.query("INSERT INTO settings (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)", [key, value != null ? String(value) : null]);
  return true;
});

/* ---------- Dashboard ---------- */
ipcMain.removeHandler("dashboard:stats");
ipcMain.handle("dashboard:stats", async () => {
  const conn = getConnection();
  const [totalKeys] = await conn.query("SELECT COUNT(*) AS c FROM `keys` WHERE archived_at IS NULL");
  const [assignedKeys] = await conn.query("SELECT COUNT(DISTINCT key_id) AS c FROM assignments WHERE returned_at IS NULL");
  const [overdueKeys] = await conn.query("SELECT COUNT(DISTINCT a.key_id) AS c FROM assignments a WHERE a.returned_at IS NULL AND a.due_date IS NOT NULL AND a.due_date < CURDATE()");
  const [activeEmployees] = await conn.query("SELECT COUNT(*) AS c FROM employees WHERE archived_at IS NULL");
  return { totalKeys: totalKeys[0].c, assignedKeys: assignedKeys[0].c, overdueKeys: overdueKeys[0].c, activeEmployees: activeEmployees[0].c };
});

ipcMain.removeHandler("dashboard:overdueList");
ipcMain.handle("dashboard:overdueList", async () => {
  const conn = getConnection();
  const [rows] = await conn.query(
    `SELECT a.id, a.key_id, a.employee_id, a.due_date, a.assigned_at, a.notes,
      e.name AS employee_name, k.key_number, k.key_name, c.name AS cabinet_name, c.key_prefix AS cabinet_key_prefix
      FROM assignments a JOIN employees e ON e.id = a.employee_id JOIN \`keys\` k ON k.id = a.key_id
      LEFT JOIN cabinets c ON c.id = k.cabinet_id
      WHERE a.returned_at IS NULL AND a.due_date IS NOT NULL AND a.due_date < CURDATE() ORDER BY a.due_date ASC`
  );
  return rows;
});

/* ---------- Reports (audit log, exports) ---------- */
ipcMain.removeHandler("reports:auditLog");
ipcMain.handle("reports:auditLog", async (_e, opts = {}) => {
  const conn = getConnection();
  const limit = Math.min(Number(opts.limit) || 5000, 50000);
  const fromDate = opts.fromDate || null;
  const toDate = opts.toDate || null;
  let sql = "SELECT id, table_name, record_id, action, old_values, new_values, actor, created_at FROM audit_log WHERE 1=1";
  const params = [];
  if (fromDate) { sql += " AND created_at >= ?"; params.push(fromDate); }
  if (toDate) { sql += " AND created_at <= ?"; params.push(toDate); }
  sql += " ORDER BY created_at DESC LIMIT ?";
  params.push(limit);
  const [rows] = await conn.query(sql, params);
  return rows;
});
