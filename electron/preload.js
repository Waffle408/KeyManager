const { contextBridge, ipcRenderer } = require("electron");

const db = {
  list: () => ipcRenderer.invoke("db:list"),
  create: (config, onProgress) => {
    const handler = (_e, data) => onProgress && onProgress(data);
    ipcRenderer.on("db:create:progress", handler);
    return ipcRenderer
      .invoke("db:create", config)
      .finally(() => ipcRenderer.removeListener("db:create:progress", handler));
  },
  connect: (id) => ipcRenderer.invoke("db:connect", id),
  delete: (id) => ipcRenderer.invoke("db:delete", id),
  clearAll: () => ipcRenderer.invoke("db:clearAll")
};

const employees = {
  list: (activeOnly) => ipcRenderer.invoke("employees:list", activeOnly),
  get: (id) => ipcRenderer.invoke("employees:get", id),
  create: (data) => ipcRenderer.invoke("employees:create", data),
  update: (id, data) => ipcRenderer.invoke("employees:update", id, data),
  archive: (id) => ipcRenderer.invoke("employees:archive", id),
  reactivate: (id) => ipcRenderer.invoke("employees:reactivate", id),
  assignments: (employeeId) => ipcRenderer.invoke("employees:assignments", employeeId)
};

const keys = {
  createRange: (start, end, cabinetId, type, keySystemId, barrelTypeId, keyName, description, keyPrefix) =>
    ipcRenderer.invoke("keys:createRange", start, end, cabinetId, type, keySystemId, barrelTypeId, keyName, description, keyPrefix),
  createCopies: (copies, type, keyName, description) =>
    ipcRenderer.invoke("keys:createCopies", copies, type, keyName, description),
  list: (filter) => ipcRenderer.invoke("keys:list", filter),
  assign: (keyId, employeeId, dueDate, notes) =>
    ipcRenderer.invoke("keys:assign", keyId, employeeId, dueDate, notes),
  return: (keyId) => ipcRenderer.invoke("keys:return", keyId),
  update: (id, data) => ipcRenderer.invoke("keys:update", id, data),
  archive: (id) => ipcRenderer.invoke("keys:archive", id),
  history: (keyId) => ipcRenderer.invoke("keys:history", keyId),
  assignmentsList: () => ipcRenderer.invoke("keys:assignmentsList"),
  doorsForKey: (keyId) => ipcRenderer.invoke("keys:doorsForKey", keyId)
};

const meta = {
  departments: () => ipcRenderer.invoke("meta:departments"),
  cabinets: (includeArchived) => ipcRenderer.invoke("meta:cabinets", includeArchived),
  createDepartment: (data) => ipcRenderer.invoke("meta:createDepartment", data),
  createCabinet: (data) => ipcRenderer.invoke("meta:createCabinet", data),
  updateCabinet: (id, data) => ipcRenderer.invoke("meta:updateCabinet", id, data),
  archiveCabinet: (id) => ipcRenderer.invoke("meta:archiveCabinet", id),
  keySystems: () => ipcRenderer.invoke("meta:keySystems"),
  barrelTypes: (keySystemId) => ipcRenderer.invoke("meta:barrelTypes", keySystemId),
  createKeySystem: (data) => ipcRenderer.invoke("meta:createKeySystem", data),
  createBarrelType: (data) => ipcRenderer.invoke("meta:createBarrelType", data)
};

const doors = {
  list: (filter) => ipcRenderer.invoke("doors:list", filter),
  create: (data) => ipcRenderer.invoke("doors:create", data),
  getAccess: (doorId) => ipcRenderer.invoke("doors:getAccess", doorId),
  setAccess: (doorId, barrelTypeIds) => ipcRenderer.invoke("doors:setAccess", doorId, barrelTypeIds)
};

const settings = {
  get: (key) => ipcRenderer.invoke("settings:get", key),
  set: (key, value) => ipcRenderer.invoke("settings:set", key, value)
};

const dashboard = {
  stats: () => ipcRenderer.invoke("dashboard:stats"),
  overdueList: () => ipcRenderer.invoke("dashboard:overdueList")
};

const reports = {
  auditLog: (opts) => ipcRenderer.invoke("reports:auditLog", opts)
};

contextBridge.exposeInMainWorld("api", { db, employees, keys, meta, doors, settings, dashboard, reports });
