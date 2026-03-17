// Add this handler to your electron/main.js (after keys:createRange).
// keys:createCopies — create N keys without specifying numbers (e.g. fire keys).
// Assigns the next available key_number(s) in the cabinet.

ipcMain.removeHandler("keys:createCopies");
ipcMain.handle("keys:createCopies", async (_e, cabinetId, copies, type, keySystemId, barrelTypeId) => {
  const conn = getConnection();
  const typeVal = type ?? "physical";
  const ksId = keySystemId != null ? Number(keySystemId) : null;
  const btId = barrelTypeId != null ? Number(barrelTypeId) : null;
  const count = Math.max(1, Math.floor(Number(copies) || 1));

  const [[row]] = await conn.query(
    "SELECT COALESCE(MAX(key_number), 0) AS max_num FROM `keys` WHERE cabinet_id = ?",
    [cabinetId]
  );
  const startNum = (row?.max_num ?? 0) + 1;

  for (let i = 0; i < count; i++) {
    await conn.query(
      "INSERT INTO `keys` (cabinet_id, key_system_id, barrel_type_id, key_number, type) VALUES (?, ?, ?, ?, ?)",
      [cabinetId, ksId, btId, startNum + i, typeVal]
    );
  }
  return { created: count, skipped: 0 };
});
