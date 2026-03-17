<template>
  <div class="app">
    <!-- Login -->
    <div v-if="!connected" class="login-screen">
    <aside class="panel panel-left">
      <h2 class="panel-title">Saved databases</h2>
      <button type="button" class="btn-new" @click="startNew">
        + New database
      </button>
      <ul class="db-list" role="list">
        <li
          v-for="db in profiles"
          :key="db.id"
          class="db-item"
          :class="{ selected: selectedId === db.id }"
          @click="selectProfile(db)"
        >
          <span class="db-name">{{ db.database }}</span>
          <span class="db-host">{{ db.host }}{{ db.port && db.port !== 3306 ? `:${db.port}` : '' }}</span>
        </li>
        <li v-if="profiles.length === 0 && !loading" class="db-item empty">
          No saved databases
        </li>
      </ul>
    </aside>
    <main class="panel panel-right">
      <template v-if="isNew">
        <h2 class="panel-title">New database</h2>
        <p class="hint">Create a MySQL database and run the Key Manager schema. The profile will be saved.</p>
        <form class="form" @submit.prevent="createDatabase">
          <label class="field">
            <span class="label">Host</span>
            <input v-model="form.host" type="text" required placeholder="127.0.0.1" />
          </label>
          <label class="field">
            <span class="label">Port</span>
            <input v-model.number="form.port" type="number" min="1" max="65535" placeholder="3306" />
          </label>
          <label class="field">
            <span class="label">User</span>
            <input v-model="form.user" type="text" required placeholder="root" />
          </label>
          <label class="field">
            <span class="label">Password</span>
            <input v-model="form.password" type="password" placeholder="••••••••" />
          </label>
          <label class="field">
            <span class="label">Database name</span>
            <input v-model="form.database" type="text" required placeholder="key_manager" />
          </label>
          <div v-if="creating" class="create-progress">
            <ul class="progress-steps">
              <li v-for="(step, i) in createSteps" :key="i" class="step-done">
                <span class="step-icon">✓</span>
                {{ step }}
              </li>
              <li v-if="createProgress" class="step-current">
                <span class="step-spinner" aria-hidden="true"></span>
                {{ createProgress }}
              </li>
            </ul>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary" :disabled="creating">
              {{ creating ? 'Creating…' : 'Create database' }}
            </button>
          </div>
        </form>
      </template>
      <template v-else-if="selected">
        <h2 class="panel-title">Connection details</h2>
        <dl class="details">
          <div class="detail-row">
            <dt>Host</dt>
            <dd>{{ selected.host }}{{ selected.port && selected.port !== 3306 ? `:${selected.port}` : '' }}</dd>
          </div>
          <div class="detail-row">
            <dt>User</dt>
            <dd>{{ selected.user }}</dd>
          </div>
          <div class="detail-row">
            <dt>Database</dt>
            <dd>{{ selected.database }}</dd>
          </div>
        </dl>
        <div class="form-actions">
          <button type="button" class="btn btn-primary" :disabled="connecting" @click="connect">
            {{ connecting ? 'Connecting…' : 'Connect' }}
          </button>
          <button type="button" class="btn btn-danger" :disabled="deleting" @click="deleteProfile">
            {{ deleting ? 'Deleting…' : 'Delete' }}
          </button>
        </div>
        <p v-if="connectSuccess" class="success">{{ connectSuccess }}</p>
      </template>
      <template v-else>
        <h2 class="panel-title">Key Manager</h2>
        <p class="hint">Select a saved database on the left or create a new one.</p>
      </template>
      <p v-if="error" class="error">{{ error }}</p>
    </main>
    </div>

    <!-- Main app (after connect) -->
    <div v-else class="app-shell">
      <header class="app-header">
        <h1 class="app-title">{{ settingsOrgName || 'Key Manager' }}</h1>
        <input
          v-model="globalSearch"
          type="search"
          class="global-search"
          placeholder="Search employees, keys, cabinets…"
          aria-label="Global search"
        />
        <button type="button" class="btn btn-outline2" @click="disconnect">Disconnect</button>
      </header>
      <nav class="app-tabs" role="tablist">
        <button type="button" class="tab" :class="{ active: currentView === 'dashboard' }" @click="switchTab('dashboard')">Dashboard</button>
        <button type="button" class="tab" :class="{ active: currentView === 'keys' }" @click="switchTab('keys')">Keys</button>
        <button type="button" class="tab" :class="{ active: currentView === 'employees' }" @click="switchTab('employees')">Employees</button>
        <button type="button" class="tab" :class="{ active: currentView === 'handover' }" @click="switchTab('handover')">Handovers</button>
        <button type="button" class="tab" :class="{ active: currentView === 'reports' }" @click="switchTab('reports')">Reports</button>
        <button type="button" class="tab" :class="{ active: currentView === 'settings' }" @click="switchTab('settings')">Settings</button>
      </nav>
      <div class="app-body">
        <main class="app-main">
          <!-- Dashboard -->
          <section v-if="currentView === 'dashboard'" class="view view-full">
            <h2>Dashboard</h2>
            <div class="dashboard-stats">
              <div class="stat-card">
                <span class="stat-value">{{ dashboardStats.totalKeys }}</span>
                <span class="stat-label">Total keys</span>
              </div>
              <div class="stat-card">
                <span class="stat-value">{{ dashboardStats.assignedKeys }}</span>
                <span class="stat-label">Assigned</span>
              </div>
              <div class="stat-card">
                <span class="stat-value">{{ dashboardStats.totalKeys - dashboardStats.assignedKeys }}</span>
                <span class="stat-label">Available</span>
              </div>
              <div class="stat-card alert" v-if="dashboardStats.overdueKeys > 0">
                <span class="stat-value">{{ dashboardStats.overdueKeys }}</span>
                <span class="stat-label">Overdue</span>
              </div>
              <div class="stat-card">
                <span class="stat-value">{{ dashboardStats.activeEmployees }}</span>
                <span class="stat-label">Active employees</span>
              </div>
            </div>
            <div v-if="overdueList.length > 0" class="card">
              <h3>Overdue key assignments</h3>
              <table class="data-table">
                <thead>
                  <tr><th>Key</th><th>Employee</th><th>Due date</th><th>Assigned</th></tr>
                </thead>
                <tbody>
                  <tr v-for="a in overdueList" :key="a.id">
                    <td>{{ displayKeyLabel(a) }}</td>
                    <td>{{ a.employee_name }}</td>
                    <td>{{ formatDate(a.due_date) }}</td>
                    <td>{{ formatDate(a.assigned_at) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="card">
              <h3>Current assignments (keys out)</h3>
              <p v-if="dashboardAssignments.length === 0" class="hint">No keys currently assigned.</p>
              <table v-else class="data-table">
                <thead>
                  <tr><th>Key</th><th>Employee</th><th>Assigned</th><th>Due date</th></tr>
                </thead>
                <tbody>
                  <tr v-for="a in dashboardAssignments" :key="a.id">
                    <td>{{ displayKeyLabel(a) }}{{ a.key_system_name ? ` (${a.key_system_name})` : '' }}</td>
                    <td>{{ a.employee_name }}</td>
                    <td>{{ formatDate(a.assigned_at) }}</td>
                    <td>{{ formatDate(a.due_date) || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section v-else-if="currentView === 'employees'" class="view view-split">
            <div class="list-panel">
              <div class="toolbar">
                <input v-model="employeeSearch" type="search" class="search-input" placeholder="Search name, email, number…" />
                <div class="filter-toggle">
                  <button type="button" class="btn btn-small" :class="{ active: employeeFilter === 'active' }" @click="employeeFilter = 'active'">Active</button>
                  <button type="button" class="btn btn-small" :class="{ active: employeeFilter === 'archived' }" @click="employeeFilter = 'archived'">Archived</button>
                  <button type="button" class="btn btn-small" :class="{ active: employeeFilter === 'all' }" @click="employeeFilter = 'all'">All</button>
                </div>
                <button type="button" class="btn btn-primary" @click="openEmployeeModal('create')">Add employee</button>
              </div>
              <ul class="item-list employee-button-list2">
                <li
                  v-for="e in filteredEmployees"
                  :key="e.id"
                  class="item-row"
                  :class="{ selected: selectedEmployeeId === e.id }"
                  @click="selectEmployee(e.id)"
                >
                  <span class="item-title">{{ e.name }}</span>
                  <span class="item-meta">{{ e.employee_number || e.email || '—' }}</span>
                </li>
              </ul>
            </div>
            <div class="detail-panel">
              <template v-if="selectedEmployee">
                <h3>{{ selectedEmployee.name }}</h3>
                <dl class="detail-dl">
                  <dt>Employee #</dt><dd>{{ selectedEmployee.employee_number || '—' }}</dd>
                  <dt>Email</dt><dd>{{ selectedEmployee.email || '—' }}</dd>
                  <dt>Job title</dt><dd>{{ selectedEmployee.job_title || '—' }}</dd>
                  <dt>Department</dt><dd>{{ departmentName(selectedEmployee.department_id) }}</dd>
                  <dt>Status</dt><dd>{{ selectedEmployee.archived_at ? 'Archived' : 'Active' }}</dd>
                  <dt>Notes</dt><dd>{{ selectedEmployee.notes || '—' }}</dd>
                </dl>
                <div class="form-actions">
                  <button type="button" class="btn btn-primary" @click="openEmployeeModal('edit', selectedEmployee)">Edit</button>
                  <button v-if="selectedEmployee.archived_at" type="button" class="btn btn-outline" @click="reactivateEmployee(selectedEmployee.id)">Reactivate</button>
                  <button v-else type="button" class="btn btn-danger" @click="confirmArchiveEmployee(selectedEmployee.id)">Archive</button>
                </div>
                <h4>Assigned keys (current + history)</h4>
                <ul v-if="employeeAssignments.length" class="sub-list">
                  <li v-for="a in employeeAssignments" :key="a.id">
                    {{ displayKeyLabel(a) }} — {{ formatDate(a.assigned_at) }}{{ a.returned_at ? ` (returned ${formatDate(a.returned_at)})` : ' (out)' }}
                  </li>
                </ul>
                <p v-else class="hint">No key assignments.</p>
              </template>
              <p v-else class="hint">Select an employee from the list.</p>
            </div>
          </section>

          <section v-else-if="currentView === 'keys'" class="view view-split view-keys">
            <div class="list-panel">
              <div class="toolbar">
                <input v-model="keySearch" type="search" class="search-input" placeholder="Search key #, cabinet…" />
                <label class="field field-inline">
<span class="label">Cabinet</span>

                    <select v-model="keyFilterCabinet" class="filter-select">
                    <option value="">All</option>
                    <option v-for="c in cabinets" :key="c.id" :value="c.id">{{ c.name }}</option>
                  </select>
                </label>
                <label class="field field-inline">
  <span class="label">Barrel</span>
  <select v-model="keyFilterBarrel" class="filter-select">
    <option value="">All</option>
    <option
      v-for="b in barrelTypes"
      :key="b.id"
      :value="b.id"
    >
      {{ b.name }}
    </option>
  </select>
</label>
                <label class="field field-inline">
                  <span class="label">Status</span>
                  <select v-model="keyFilterStatus" class="filter-select">
                    <option value="">All</option>
                    <option value="available">Available</option>
                    <option value="assigned">Assigned</option>
                  </select>
                </label>
                <button type="button" class="btn btn-primary" @click="showKeyRangeForm = true">Create key range</button>
                <button type="button" class="btn btn-outline" @click="showKeyCopiesForm = true">Add standalone key</button>
              </div>
              <ul class="item-list">
                <li
                  v-for="k in filteredKeys"
                  :key="k.id"
                  class="item-row"
                  :class="{ selected: selectedKeyId === k.id }"
                  @click="selectKey(k.id)"
                >
                  <span class="item-title">{{ displayKeyLabel(k) }}</span>
                  <span class="item-meta">{{ assignmentStatus(k.id) }} · {{ k.type }}</span>
                </li>
              </ul>
            </div>
            <div class="detail-panel">
              <template v-if="selectedKey">
                <h3>{{ displayKeyLabel(selectedKey) }}</h3>
                <dl class="detail-dl">
                  <dt>Key name</dt><dd>{{ selectedKey.key_name || '—' }}</dd>
                  <dt>Description</dt><dd>{{ selectedKey.description || '—' }}</dd>
                  <dt>Cabinet</dt><dd>{{ selectedKey.cabinet_name || '—' }}</dd>
                  <dt>Key label</dt><dd>{{ formatKeyLabel(selectedKey) }}</dd>
                  <dt>Key system</dt><dd>{{ selectedKey.key_system_name || '—' }}</dd>
                  <dt>Barrel type</dt><dd>{{ selectedKey.barrel_type_name ? (selectedKey.barrel_type_name + (selectedKey.barrel_is_master ? ' (Master)' : '')) : '—' }}</dd>
                  <dt>Type</dt><dd>{{ selectedKey.type }}</dd>
                  <dt>Status</dt><dd>{{ selectedKey.archived_at ? 'Archived' : assignmentStatus(selectedKey.id) }}</dd>
                  <dt>Notes</dt><dd>{{ selectedKey.notes || '—' }}</dd>
                </dl>
                <div class="form-actions" v-if="!selectedKey.archived_at">
                  <button type="button" class="btn btn-primary" @click="openKeyEditModal(selectedKey)">Edit</button>
                  <button type="button" class="btn btn-small" @click="openKeyDoors(selectedKey.id)">Doors</button>
                  <button type="button" class="btn btn-small" @click="openKeyHistory(selectedKey.id)">History</button>
                  <button type="button" class="btn btn-danger" @click="confirmArchiveKey(selectedKey.id)">Archive</button>
                </div>
              </template>
              <p v-else class="hint">Select a key from the list.</p>
            </div>
            <!-- Add standalone key: keys without cabinet -->
            <div v-if="showKeyCopiesForm" class="modal-overlay" @click.self="showKeyCopiesForm = false">
              <div class="modal" role="dialog">
                <h3>Add standalone key</h3>
                <p class="hint">Create keys not in a cabinet or key system. Give them a name and optional description.</p>
                <form @submit.prevent="createKeyCopies">
                  <label class="field">
                    <span class="label">Key name</span>
                    <input v-model="keyCopiesForm.keyName" type="text" placeholder="e.g. Fire key" required />
                  </label>
                  <label class="field">
                    <span class="label">Description</span>
                    <textarea v-model="keyCopiesForm.description" rows="2" placeholder="What the key does"></textarea>
                  </label>
                  <label class="field">
                    <span class="label">Copies</span>
                    <input v-model.number="keyCopiesForm.copies" type="number" min="1" required placeholder="How many to create" />
                  </label>
                  <label class="field">
                    <span class="label">Type</span>
                    <input v-model="keyCopiesForm.type" type="text" placeholder="physical" />
                  </label>
                  <div class="form-actions">
                    <button type="submit" class="btn btn-primary" :disabled="savingKeyCopies">Create</button>
                    <button type="button" class="btn btn-outline" @click="showKeyCopiesForm = false">Cancel</button>
                  </div>
                </form>
              </div>
            </div>
            <!-- Create key range: open in modal -->
            <div v-if="showKeyRangeForm" class="modal-overlay" @click.self="showKeyRangeForm = false">
              <div class="modal" role="dialog">
                <h3>Create key range</h3>
                <form @submit.prevent="createKeyRange">
                  <label class="field">
                    <span class="label">Cabinet</span>
                    <select v-model="keyRangeForm.cabinetId" required @change="onKeyRangeCabinetChange">
                      <option value="">Select cabinet</option>
                      <option v-for="c in cabinets" :key="c.id" :value="c.id">{{ c.name }}</option>
                    </select>
                  </label>
                  <label class="field">
                    <span class="label">Key prefix</span>
                    <input v-model="keyRangeForm.keyPrefix" type="text" placeholder="e.g. MK for MK01, MK02" />
                  </label>
                  <label class="field">
                    <span class="label">Key name</span>
                    <input v-model="keyRangeForm.keyName" type="text" placeholder="e.g. Main corridor" />
                  </label>
                  <label class="field">
                    <span class="label">Description</span>
                    <textarea v-model="keyRangeForm.description" rows="2" placeholder="What the key does"></textarea>
                  </label>
                  <label class="field">
                    <span class="label">Key system</span>
                    <select v-model="keyRangeForm.keySystemId">
                      <option value="">—</option>
                      <option v-for="ks in keySystems" :key="ks.id" :value="ks.id">{{ ks.name }}</option>
                    </select>
                  </label>
                  <label class="field">
                    <span class="label">Barrel type</span>
                    <select v-model="keyRangeForm.barrelTypeId">
                      <option value="">—</option>
                      <option v-for="bt in barrelTypesForForm" :key="bt.id" :value="bt.id">{{ bt.name }}{{ bt.is_master ? ' (Master)' : '' }}</option>
                    </select>
                  </label>
                  <label class="field">
                    <span class="label">Start number</span>
                    <input v-model.number="keyRangeForm.start" type="number" min="0" required />
                  </label>
                  <label class="field">
                    <span class="label">End number</span>
                    <input v-model.number="keyRangeForm.end" type="number" min="0" required />
                  </label>
                  <label class="field">
                    <span class="label">Type</span>
                    <input v-model="keyRangeForm.type" type="text" placeholder="physical" />
                  </label>
                  <div class="form-actions">
                    <button type="submit" class="btn btn-primary" :disabled="savingKeyRange">Create</button>
                    <button type="button" class="btn btn-outline" @click="showKeyRangeForm = false">Cancel</button>
                  </div>
                </form>
              </div>
            </div>
            <p v-if="appError" class="error">{{ appError }}</p>
          </section>

          <section v-else-if="currentView === 'handover'" class="view view-handover">
            <h2>Hand over</h2>
            <div class="handover-layout">
              <div class="handover-form-card card">
                <h3>Assign keys to employee</h3>
                <p class="hint">Select one or more keys, then choose the employee and optional due date.</p>
                <form @submit.prevent="assignKeys">
                  <label class="field">
                    <span class="label">Keys</span>
                    <input v-model="handoverKeySearch" type="search" class="handover-search-input" placeholder="Search available keys…" />
                    <div class="key-multi-select">
                      <div class="key-multi-select-toolbar">
                        <button type="button" class="btn btn-small" @click="selectAllAvailableKeys">Select all</button>
                        <button type="button" class="btn btn-small" @click="handOverForm.keyIds = []">Clear</button>
                      </div>
                      <ul class="key-multi-select-list">
                        <li v-for="k in filteredAvailableKeys" :key="k.id" class="key-multi-select-item">
                          <label class="checkbox-item">
                            <input type="checkbox" :value="k.id" v-model="handOverForm.keyIds" />
                            <span>{{ displayKeyLabel(k) }}{{ k.key_system_name ? ` (${k.key_system_name})` : '' }}</span>
                          </label>
                        </li>
                        <li v-if="filteredAvailableKeys.length === 0" class="hint">{{ availableKeys.length === 0 ? 'No available keys.' : 'No keys match search.' }}</li>
                      </ul>
                    </div>
                  </label>
<label class="field">
  <span class="label">Employee</span>

  <input
    v-model="handoverEmployeeSearch"
    type="search"
    class="handover-search-input"
    placeholder="Search employees…"
  />

  <div class="employee-button-list">
    <button
      v-for="e in filteredHandoverEmployees"
      :key="e.id"
      type="button"
      class="employee-button"
      :class="{ selected: handOverForm.employeeId === e.id }"
      @click="handOverForm.employeeId = e.id"
    >
      {{ e.name }}
    </button>
  </div>
</label>

                  <label class="field">
                    <span class="label">Due date</span>
                    <input v-model="handOverForm.dueDate" type="date" />
                  </label>
                  <label class="field">
                    <span class="label">Handover notes</span>
                    <textarea v-model="handOverForm.notes" rows="2" placeholder="Optional"></textarea>
                  </label>
                  <div class="form-actions">
                    <button type="submit" class="btn btn-primary" :disabled="savingHandOver || handOverForm.keyIds.length === 0">
                      Assign {{ handOverForm.keyIds.length ? handOverForm.keyIds.length : '' }} key{{ handOverForm.keyIds.length !== 1 ? 's' : '' }}
                    </button>
                  </div>
                </form>
              </div>
              <div class="handover-assignments-card card employee-button-list2">
                <h3>Current assignments</h3>
                <input v-model="handoverAssignmentsSearch" type="search" class="handover-search-input" placeholder="Search by key or employee…" />
                <div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Key</th>
                        <th>Employee</th>
                        <th>Assigned</th>
                        <th>Due</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="a in filteredAssignmentsList" :key="a.id">
                        <td>{{ displayKeyLabel(a) }}{{ a.key_system_name ? ` (${a.key_system_name})` : '' }}</td>
                        <td>{{ a.employee_name }}</td>
                        <td>{{ formatDate(a.assigned_at) }}</td>
                        <td>{{ a.due_date ? formatDate(a.due_date) : '—' }}</td>
                        <td>
                          <button type="button" class="btn btn-small btn-primary" @click="confirmReturnKey(a)">Return</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p v-if="filteredAssignmentsList.length === 0" class="hint">{{ assignmentsList.length === 0 ? 'No keys currently assigned.' : 'No assignments match search.' }}</p>
              </div>
            </div>
            <p v-if="appError" class="error">{{ appError }}</p>
          </section>

          <section v-else-if="currentView === 'doors'" class="view">
            <div class="toolbar"><button type="button" class="btn btn-outline" @click="currentView = 'settings'">← Back to Settings</button></div>
            <h2>Doors</h2>
            <div class="toolbar">
              <button type="button" class="btn btn-primary" @click="showDoorForm = true">Add door</button>
            </div>
            <div v-if="showDoorForm" class="card form-card">
              <h3>New door</h3>
              <form @submit.prevent="createDoor">
                <label class="field">
                  <span class="label">Key system</span>
                  <select v-model="doorForm.key_system_id" required>
                    <option value="">Select key system</option>
                    <option v-for="ks in keySystems" :key="ks.id" :value="ks.id">{{ ks.name }}</option>
                  </select>
                </label>
                <label class="field">
                  <span class="label">Name</span>
                  <input v-model="doorForm.name" type="text" required />
                </label>
                <label class="field">
                  <span class="label">Location</span>
                  <input v-model="doorForm.location" type="text" />
                </label>
                <div class="form-actions">
                  <button type="submit" class="btn btn-primary" :disabled="savingDoor">Save</button>
                  <button type="button" class="btn btn-outline" @click="showDoorForm = false">Cancel</button>
                </div>
              </form>
            </div>
            <div v-if="editingDoorAccess" class="card form-card">
              <h3>Opened by ({{ doorAccessName }})</h3>
              <p class="hint">Select which barrel types can open this door. Master keys open all doors in the system.</p>
              <div class="checkbox-list">
                <label v-for="bt in barrelTypesForDoor" :key="bt.id" class="checkbox-item">
                  <input type="checkbox" :value="bt.id" v-model="doorAccessIds" />
                  {{ bt.name }}{{ bt.is_master ? ' (Master)' : '' }}
                </label>
              </div>
              <div class="form-actions">
                <button type="button" class="btn btn-primary" @click="saveDoorAccess">Save</button>
                <button type="button" class="btn btn-outline" @click="editingDoorAccess = null">Cancel</button>
              </div>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Key system</th>
                    <th>Location</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="d in doorsList" :key="d.id">
                    <td>{{ d.name }}</td>
                    <td>{{ d.key_system_name }}</td>
                    <td>{{ d.location || '—' }}</td>
                    <td>
                      <button type="button" class="btn btn-small" @click="editDoorAccess(d)">Opened by</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="appError" class="error">{{ appError }}</p>
          </section>

          <section v-else-if="currentView === 'keySystems'" class="view">
            <div class="toolbar"><button type="button" class="btn btn-outline" @click="currentView = 'settings'">← Back to Settings</button></div>
            <h2>Key systems</h2>
            <div class="toolbar">
              <button type="button" class="btn btn-primary" @click="showKeySystemForm = true">Add key system</button>
            </div>
            <div v-if="showKeySystemForm" class="card form-card">
              <h3>New key system</h3>
              <form @submit.prevent="createKeySystem">
                <label class="field">
                  <span class="label">Name</span>
                  <input v-model="keySystemForm.name" type="text" required />
                </label>
                <label class="field">
                  <span class="label">Description</span>
                  <input v-model="keySystemForm.description" type="text" />
                </label>
                <div class="form-actions">
                  <button type="submit" class="btn btn-primary" :disabled="savingKeySystem">Save</button>
                  <button type="button" class="btn btn-outline" @click="showKeySystemForm = false">Cancel</button>
                </div>
              </form>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="ks in keySystems" :key="ks.id">
                    <td>{{ ks.name }}</td>
                    <td>{{ ks.description || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="appError" class="error">{{ appError }}</p>
          </section>

          <section v-else-if="currentView === 'barrelTypes'" class="view">
            <div class="toolbar"><button type="button" class="btn btn-outline" @click="currentView = 'settings'">← Back to Settings</button></div>
            <h2>Barrel types</h2>
            <div class="toolbar">
              <button type="button" class="btn btn-primary" @click="showBarrelTypeForm = true">Add barrel type</button>
            </div>
            <div v-if="showBarrelTypeForm" class="card form-card">
              <h3>New barrel type</h3>
              <form @submit.prevent="createBarrelType">
                <label class="field">
                  <span class="label">Key system</span>
                  <select v-model="barrelTypeForm.key_system_id" required>
                    <option value="">Select key system</option>
                    <option v-for="ks in keySystems" :key="ks.id" :value="ks.id">{{ ks.name }}</option>
                  </select>
                </label>
                <label class="field">
                  <span class="label">Name</span>
                  <input v-model="barrelTypeForm.name" type="text" required placeholder="e.g. Master, C, Drawer" />
                </label>
                <label class="field checkbox-item">
                  <input type="checkbox" v-model="barrelTypeForm.is_master" />
                  <span class="label">Master (opens all doors in this system)</span>
                </label>
                <div class="form-actions">
                  <button type="submit" class="btn btn-primary" :disabled="savingBarrelType">Save</button>
                  <button type="button" class="btn btn-outline" @click="showBarrelTypeForm = false">Cancel</button>
                </div>
              </form>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Key system</th>
                    <th>Name</th>
                    <th>Master</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="bt in barrelTypes" :key="bt.id">
                    <td>{{ bt.key_system_name || '—' }}</td>
                    <td>{{ bt.name }}</td>
                    <td>{{ bt.is_master ? 'Yes' : 'No' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="appError" class="error">{{ appError }}</p>
          </section>

          <section v-else-if="currentView === 'cabinets'" class="view view-split">
            <div class="list-panel">
              <div class="toolbar">
                <button type="button" class="btn btn-outline" @click="currentView = 'settings'">← Back to Settings</button>
                <input v-model="cabinetSearch" type="search" class="search-input" placeholder="Search cabinets…" />
                <button type="button" class="btn btn-primary" @click="openCabinetModal('create')">Add cabinet</button>
              </div>
              <ul class="item-list">
                <li
                  v-for="c in filteredCabinets"
                  :key="c.id"
                  class="item-row"
                  :class="{ selected: selectedCabinetId === c.id }"
                  @click="selectCabinet(c.id)"
                >
                  <span class="item-title">{{ c.name }}</span>
                  <span class="item-meta">{{ c.location || '—' }} · {{ c.archived_at ? 'Archived' : 'Active' }}</span>
                </li>
              </ul>
            </div>
            <div class="detail-panel">
              <template v-if="selectedCabinet">
                <h3>{{ selectedCabinet.name }}</h3>
                <dl class="detail-dl">
                  <dt>Name</dt><dd>{{ selectedCabinet.name }}</dd>
                  <dt>Location</dt><dd>{{ selectedCabinet.location || '—' }}</dd>
                  <dt>Key prefix</dt><dd>{{ selectedCabinet.key_prefix || '—' }}</dd>
                  <dt>Notes</dt><dd>{{ selectedCabinet.notes || '—' }}</dd>
                  <dt>Status</dt><dd>{{ selectedCabinet.archived_at ? 'Archived' : 'Active' }}</dd>
                </dl>
                <h4>Keys in cabinet</h4>
                <ul v-if="cabinetKeysList.length" class="sub-list">
                  <li v-for="k in cabinetKeysList" :key="k.id">{{ formatKeyLabel(k) }} — {{ assignmentStatus(k.id) }}</li>
                </ul>
                <p v-else class="hint">No keys in this cabinet.</p>
                <div class="form-actions" v-if="!selectedCabinet.archived_at">
                  <button type="button" class="btn btn-primary" @click="openCabinetModal('edit', selectedCabinet)">Edit</button>
                  <button type="button" class="btn btn-danger" @click="confirmArchiveCabinet(selectedCabinet.id)">Archive</button>
                </div>
              </template>
              <p v-else class="hint">Select a cabinet from the list.</p>
            </div>
            <p v-if="appError" class="error">{{ appError }}</p>
          </section>

          <section v-else-if="currentView === 'departments'" class="view">
            <div class="toolbar"><button type="button" class="btn btn-outline" @click="currentView = 'settings'">← Back to Settings</button></div>
            <h2>Departments</h2>
            <div class="toolbar">
              <button type="button" class="btn btn-primary" @click="showDepartmentForm = true">
                Add department
              </button>
            </div>
            <div v-if="showDepartmentForm" class="card form-card">
              <h3>New department</h3>
              <form @submit.prevent="createDepartment">
                <label class="field">
                  <span class="label">Name</span>
                  <input v-model="departmentForm.name" type="text" required />
                </label>
                <div class="form-actions">
                  <button type="submit" class="btn btn-primary" :disabled="savingDepartment">Save</button>
                  <button type="button" class="btn btn-outline" @click="showDepartmentForm = false">Cancel</button>
                </div>
              </form>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="d in departments" :key="d.id">
                    <td>{{ d.name }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-if="appError" class="error">{{ appError }}</p>
          </section>

          <section v-else-if="currentView === 'reports'" class="view view-full">
            <h2>Reports</h2>
            <p class="hint">Generate and download reports as CSV spreadsheets. Open in Excel or any spreadsheet app.</p>
            <div class="reports-grid">
              <div class="card report-card">
                <h3>Audit log</h3>
                <p class="report-desc">All audit trail entries (assignments, returns, create/update/archive). Up to 10,000 rows.</p>
                <button type="button" class="btn btn-primary" :disabled="reportGenerating !== null && reportGenerating !== 'audit'" @click="downloadReportAuditLog">
                  {{ reportGenerating === 'audit' ? 'Generating…' : 'Download CSV' }}
                </button>
              </div>
              <div class="card report-card">
                <h3>Assigned keys to employees</h3>
                <p class="report-desc">Spreadsheet of all keys currently out: key, employee, assigned date, due date, notes.</p>
                <button type="button" class="btn btn-primary" :disabled="reportGenerating !== null && reportGenerating !== 'assigned'" @click="downloadReportAssignedKeys">
                  {{ reportGenerating === 'assigned' ? 'Generating…' : 'Download CSV' }}
                </button>
              </div>
              <div class="card report-card">
                <h3>Overdue assignments</h3>
                <p class="report-desc">Keys past due date (not yet returned). Key, employee, due date, assigned date.</p>
                <button type="button" class="btn btn-primary" :disabled="reportGenerating !== null && reportGenerating !== 'overdue'" @click="downloadReportOverdue">
                  {{ reportGenerating === 'overdue' ? 'Generating…' : 'Download CSV' }}
                </button>
              </div>
              <div class="card report-card">
                <h3>Keys inventory</h3>
                <p class="report-desc">All active keys: name, label, cabinet, key system, barrel type, type, description.</p>
                <button type="button" class="btn btn-primary" :disabled="reportGenerating !== null && reportGenerating !== 'keys'" @click="downloadReportAllKeys">
                  {{ reportGenerating === 'keys' ? 'Generating…' : 'Download CSV' }}
                </button>
              </div>
              <div class="card report-card">
                <h3>Employees</h3>
                <p class="report-desc">All employees with department and count of keys currently assigned.</p>
                <button type="button" class="btn btn-primary" :disabled="reportGenerating !== null && reportGenerating !== 'employees'" @click="downloadReportEmployees">
                  {{ reportGenerating === 'employees' ? 'Generating…' : 'Download CSV' }}
                </button>
              </div>
            </div>
          </section>

          <section v-else-if="currentView === 'settings'" class="view view-full">
            <h2>Settings</h2>
            <div class="card">
              <h3>Organisation</h3>
              <label class="field">
                <span class="label">Organisation name</span>
                <input v-model="settingsOrgNameInput" type="text" placeholder="Key Manager" />
              </label>
              <button type="button" class="btn btn-primary" @click="saveSettingsOrgName">Save</button>
            </div>
            <div class="card">
              <h3>Assignments</h3>
              <label class="field">
                <span class="label">Default due date (days from today)</span>
                <input v-model.number="settingsDefaultDueDays" type="number" min="0" />
              </label>
              <button type="button" class="btn btn-primary" @click="saveSettingsDefaultDueDays">Save</button>
            </div>
            <div class="card">
              <h3>Audit</h3>
              <label class="checkbox-item">
                <input type="checkbox" v-model="settingsAuditEnabled" />
                <span class="label">Enable audit logging</span>
              </label>
              <button type="button" class="btn btn-primary" @click="saveSettingsAudit">Save</button>
            </div>
            <div class="card">
              <h3>Database profiles</h3>
              <p class="hint">Saved connections (view / delete). Reconnect from login screen.</p>
              <ul class="db-profile-list">
                <li v-for="db in profiles" :key="db.id">
                  {{ db.database }} @ {{ db.host }}
                  <button type="button" class="btn btn-small btn-danger" @click="confirmDeleteProfile(db.id)">Delete</button>
                </li>
              </ul>
            </div>
            <div class="card">
              <h3>Metadata &amp; setup</h3>
              <p class="hint">Manage cabinets, key systems, barrel types, doors, and departments.</p>
              <div class="settings-links">
                <button type="button" class="btn btn-outline" @click="currentView = 'cabinets'">Cabinets</button>
                <button type="button" class="btn btn-outline" @click="currentView = 'keySystems'">Key systems</button>
                <button type="button" class="btn btn-outline" @click="currentView = 'barrelTypes'">Barrel types</button>
                <button type="button" class="btn btn-outline" @click="currentView = 'doors'">Doors</button>
                <button type="button" class="btn btn-outline" @click="currentView = 'departments'">Departments</button>
              </div>
            </div>
          </section>
        </main>
      </div>

      <!-- Modals -->
      <div v-if="modalOpen" class="modal-overlay" @click.self="modalOpen = null">
        <div class="modal" role="dialog">
          <template v-if="modalOpen === 'employee-create' || modalOpen === 'employee-edit'">
            <h3>{{ modalOpen === 'employee-edit' ? 'Edit employee' : 'New employee' }}</h3>
            <form @submit.prevent="submitEmployeeModal">
              <label class="field">
                <span class="label">Full name</span>
                <input v-model="employeeForm.name" type="text" required />
              </label>
              <label class="field">
                <span class="label">Employee number / staff ID</span>
                <input v-model="employeeForm.employee_number" type="text" />
              </label>
              <label class="field">
                <span class="label">Email</span>
                <input v-model="employeeForm.email" type="email" />
              </label>
              <label class="field">
                <span class="label">Job title</span>
                <input v-model="employeeForm.job_title" type="text" />
              </label>
              <label class="field">
                <span class="label">Department</span>
                <select v-model="employeeForm.department_id">
                  <option :value="null">—</option>
                  <option v-for="d in departments" :key="d.id" :value="d.id">{{ d.name }}</option>
                </select>
              </label>
              <label class="field">
                <span class="label">Notes</span>
                <textarea v-model="employeeForm.notes" rows="2"></textarea>
              </label>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary" :disabled="savingEmployee">Save</button>
                <button type="button" class="btn btn-outline" @click="modalOpen = null">Cancel</button>
              </div>
            </form>
          </template>
          <template v-else-if="modalOpen === 'key-edit'">
            <h3>Edit key</h3>
            <form @submit.prevent="submitKeyEdit">
              <label class="field">
                <span class="label">Key name</span>
                <input v-model="keyForm.keyName" type="text" placeholder="e.g. Fire key" />
              </label>
              <label class="field">
                <span class="label">Description</span>
                <textarea v-model="keyForm.description" rows="2" placeholder="What the key does"></textarea>
              </label>
              <label class="field">
                <span class="label">Type</span>
                <input v-model="keyForm.type" type="text" placeholder="physical" />
              </label>
              <label class="field">
                <span class="label">Notes</span>
                <textarea v-model="keyForm.notes" rows="2"></textarea>
              </label>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary" :disabled="savingKeyEdit">Save</button>
                <button type="button" class="btn btn-outline" @click="modalOpen = null">Cancel</button>
              </div>
            </form>
          </template>
          <template v-else-if="modalOpen === 'key-doors'">
            <h3>Doors this key opens</h3>
            <ul v-if="keyDoorsList.length" class="door-list">
              <li v-for="d in keyDoorsList" :key="d.id">{{ d.name }}{{ d.location ? ` (${d.location})` : '' }}</li>
            </ul>
            <p v-else class="hint">No doors (set key system and barrel type on key).</p>
            <button type="button" class="btn btn-primary" @click="modalOpen = null">Close</button>
          </template>
          <template v-else-if="modalOpen === 'key-history'">
            <h3>Assignment history</h3>
            <table v-if="keyHistoryList.length" class="data-table mini">
              <thead><tr><th>Employee</th><th>Assigned</th><th>Returned</th></tr></thead>
              <tbody>
                <tr v-for="a in keyHistoryList" :key="a.id">
                  <td>{{ a.employee_name }}</td>
                  <td>{{ formatDate(a.assigned_at) }}</td>
                  <td>{{ a.returned_at ? formatDate(a.returned_at) : '—' }}</td>
                </tr>
              </tbody>
            </table>
            <p v-else class="hint">No assignment history.</p>
            <button type="button" class="btn btn-primary" @click="modalOpen = null">Close</button>
          </template>
          <template v-else-if="modalOpen === 'cabinet-create' || modalOpen === 'cabinet-edit'">
            <h3>{{ modalOpen === 'cabinet-edit' ? 'Edit cabinet' : 'New cabinet' }}</h3>
            <form @submit.prevent="submitCabinetModal">
              <label class="field">
                <span class="label">Name</span>
                <input v-model="cabinetForm.name" type="text" required />
              </label>
              <label class="field">
                <span class="label">Location</span>
                <input v-model="cabinetForm.location" type="text" placeholder="Optional" />
              </label>
              <label class="field">
                <span class="label">Key prefix</span>
                <input v-model="cabinetForm.key_prefix" type="text" placeholder="e.g. MK (keys show as MK01, MK02)" maxlength="32" />
              </label>
              <label class="field">
                <span class="label">Notes</span>
                <textarea v-model="cabinetForm.notes" rows="2"></textarea>
              </label>
              <div class="form-actions">
                <button type="submit" class="btn btn-primary" :disabled="savingCabinet || savingCabinetEdit">Save</button>
                <button type="button" class="btn btn-outline" @click="modalOpen = null">Cancel</button>
              </div>
            </form>
          </template>
          <template v-else-if="modalOpen === 'confirm'">
            <h3>{{ confirmConfig.title }}</h3>
            <p>{{ confirmConfig.message }}</p>
            <div class="form-actions">
              <button type="button" class="btn btn-primary" @click="confirmConfig.onConfirm()">Confirm</button>
              <button type="button" class="btn btn-outline" @click="modalOpen = null">Cancel</button>
            </div>
          </template>
          <template v-else-if="modalOpen === 'error'">
            <h3>Error</h3>
            <p>{{ errorMessage }}</p>
            <button type="button" class="btn btn-primary" @click="modalOpen = null">OK</button>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';

const profiles = ref([]);
const selectedId = ref(null);
const loading = ref(true);
const creating = ref(false);
const connecting = ref(false);
const deleting = ref(false);
const error = ref('');
const connectSuccess = ref('');
const createProgress = ref('');
const createSteps = ref([]);

const connected = ref(false);
const currentView = ref('dashboard');
const globalSearch = ref('');
const settingsOrgName = ref('');
const dashboardStats = ref({ totalKeys: 0, assignedKeys: 0, overdueKeys: 0, activeEmployees: 0 });
const overdueList = ref([]);
const dashboardAssignments = ref([]);
const employees = ref([]);
const departments = ref([]);
const cabinets = ref([]);
const keysList = ref([]);
const appError = ref('');
const employeeSearch = ref('');
const employeeFilter = ref('active'); // 'active' | 'archived' | 'all'
const selectedEmployeeId = ref(null);
const employeeAssignments = ref([]);
const modalOpen = ref(null);
const confirmConfig = ref({ title: '', message: '', onConfirm: () => {} });
const errorMessage = ref('');
const savingEmployee = ref(false);
const employeeForm = ref({
  name: '',
  department_id: null,
  email: '',
  employee_number: '',
  job_title: '',
  notes: ''
});
const employeeEditId = ref(null);
const settingsOrgNameInput = ref('');
const settingsDefaultDueDays = ref(7);
const settingsAuditEnabled = ref(true);
const showKeyRangeForm = ref(false);
const savingKeyRange = ref(false);
const keyRangeForm = ref({
  cabinetId: '',
  keyPrefix: '',
  keySystemId: '',
  barrelTypeId: '',
  keyName: '',
  description: '',
  start: 0,
  end: 0,
  type: 'physical'
});
const showKeyCopiesForm = ref(false);
const savingKeyCopies = ref(false);
const keyCopiesForm = ref({ keyName: '', description: '', copies: 1, type: 'physical' });
const keySystems = ref([]);
const barrelTypes = ref([]);
const doorsList = ref([]);
const assignmentsList = ref([]);
const reportGenerating = ref(null);
const handOverForm = ref({ keyIds: [], employeeId: '', dueDate: '', notes: '' });
const savingHandOver = ref(false);
const handoverKeySearch = ref('');
const handoverEmployeeSearch = ref('');
const handoverAssignmentsSearch = ref('');
const doorForm = ref({ key_system_id: '', name: '', location: '' });
const showDoorForm = ref(false);
const savingDoor = ref(false);
const editingDoorAccess = ref(null);
const doorAccessIds = ref([]);
const keySystemForm = ref({ name: '', description: '' });
const showKeySystemForm = ref(false);
const savingKeySystem = ref(false);
const barrelTypeForm = ref({ key_system_id: '', name: '', is_master: false });
const showBarrelTypeForm = ref(false);
const savingBarrelType = ref(false);
const showCabinetForm = ref(false);
const savingCabinet = ref(false);
const cabinetForm = ref({ name: '', location: '', key_prefix: '', notes: '' });
const keySearch = ref('');
const keyFilterCabinet = ref('');
const keyFilterStatus = ref(''); // '' | 'available' | 'assigned'
const selectedKeyId = ref(null);
const keyForm = ref({ keyName: '', description: '', type: 'physical', notes: '' });
const keyEditId = ref(null);
const savingKeyEdit = ref(false);
const keyDoorsList = ref([]);
const keyHistoryList = ref([]);
const selectedCabinetId = ref(null);
const cabinetKeysList = ref([]);
const cabinetEditId = ref(null);
const savingCabinetEdit = ref(false);
const cabinetSearch = ref('');
const showDepartmentForm = ref(false);
const savingDepartment = ref(false);
const departmentForm = ref({ name: '' });

const form = ref({
  host: '127.0.0.1',
  port: 3306,
  user: 'root',
  password: '',
  database: 'key_manager'
});

const isNew = computed(() => selectedId.value === 'new');
const selected = computed(() => profiles.value.find(p => p.id === selectedId.value));

const filteredEmployees = computed(() => {
  let list = employees.value;
  if (employeeFilter.value === 'active') list = list.filter(e => !e.archived_at);
  else if (employeeFilter.value === 'archived') list = list.filter(e => e.archived_at);
  const q = (employeeSearch.value || '').toLowerCase().trim();
  const g = (globalSearch.value || '').toLowerCase().trim();
  if (q) list = list.filter(e => {
    const name = (e.name || '').toLowerCase();
    const email = (e.email || '').toLowerCase();
    const num = (e.employee_number || '').toLowerCase();
    return name.includes(q) || email.includes(q) || num.includes(q);
  });
  if (g && currentView.value === 'employees') list = list.filter(e => {
    const name = (e.name || '').toLowerCase();
    const email = (e.email || '').toLowerCase();
    const num = (e.employee_number || '').toLowerCase();
    return name.includes(g) || email.includes(g) || num.includes(g);
  });
  return list;
});

const selectedEmployee = computed(() => {
  if (!selectedEmployeeId.value) return null;
  return employees.value.find(e => e.id === selectedEmployeeId.value) || null;
});

const barrelTypesForForm = computed(() => {
  const ksId = keyRangeForm.value.keySystemId;
  if (!ksId) return barrelTypes.value.filter(bt => bt.key_system_id == null);
  return barrelTypes.value.filter(bt => Number(bt.key_system_id) === Number(ksId));
});

const availableKeys = computed(() => {
  const assignedIds = new Set(assignmentsList.value.map(a => a.key_id));
  return keysList.value.filter(k => !assignedIds.has(k.id));
});

const filteredAvailableKeys = computed(() => {
  const list = availableKeys.value;
  const q = (handoverKeySearch.value || '').toLowerCase().trim();
  if (!q) return list;
  return list.filter(k => {
    const label = formatKeyLabel(k);
    const cabinet = (k.cabinet_name || '').toLowerCase();
    const system = (k.key_system_name || '').toLowerCase();
    return label.toLowerCase().includes(q) || cabinet.includes(q) || system.includes(q);
  });
});

const filteredAssignmentsList = computed(() => {
  const list = assignmentsList.value;
  const q = (handoverAssignmentsSearch.value || '').toLowerCase().trim();
  if (!q) return list;
  return list.filter(a => {
    const keyLabel = (a.cabinet_name || '') + ' ' + (formatKeyLabel(a) || '');
    const employee = (a.employee_name || '').toLowerCase();
    return keyLabel.toLowerCase().includes(q) || employee.includes(q);
  });
});

const filteredHandoverEmployees = computed(() => {
  const list = employees.value;
  const q = (handoverEmployeeSearch.value || '').toLowerCase().trim();
  if (!q) return list;
  return list.filter(e => {
    const name = (e.name || '').toLowerCase();
    const email = (e.email || '').toLowerCase();
    const num = (e.employee_number || '').toLowerCase();
    return name.includes(q) || email.includes(q) || num.includes(q);
  });
});
const SEARCHABLE_KEY_FIELDS = [
  'key_number',
  'key_name',
  'description',
  'cabinet_name'
];
const keyFilterBarrel = ref('');

const filteredKeys = computed(() => {
  let list = keysList.value;

  const q = (keySearch.value || '').toLowerCase().trim();
  const g = (globalSearch.value || '').toLowerCase().trim();

  if (keyFilterCabinet.value) {
    list = list.filter(k =>
      Number(k.cabinet_id) === Number(keyFilterCabinet.value)
    );
  }
if (keyFilterBarrel.value) {
  list = list.filter(
    k => Number(k.barrel_type_id) === Number(keyFilterBarrel.value)
  );
}

  if (keyFilterStatus.value === 'assigned') {
    const assignedIds = new Set(assignmentsList.value.map(a => a.key_id));
    list = list.filter(k => assignedIds.has(k.id));
  } else if (keyFilterStatus.value === 'available') {
    const assignedIds = new Set(assignmentsList.value.map(a => a.key_id));
    list = list.filter(k => !assignedIds.has(k.id));
  }

  const matchesSearch = (k, term) =>
    SEARCHABLE_KEY_FIELDS.some(field =>
      String(k[field] ?? '')
        .toLowerCase()
        .includes(term)
    );

  if (q) {
    list = list.filter(k => matchesSearch(k, q));
  }

  if (g && currentView.value === 'keys') {
    list = list.filter(k => matchesSearch(k, g));
  }

  return list;
});

const selectedKey = computed(() => {
  if (!selectedKeyId.value) return null;
  return keysList.value.find(k => k.id === selectedKeyId.value) || null;
});

const filteredCabinets = computed(() => {
  let list = cabinets.value;
  const q = (cabinetSearch.value || '').toLowerCase().trim();
  const g = (globalSearch.value || '').toLowerCase().trim();
  if (q) list = list.filter(c => (c.name || '').toLowerCase().includes(q) || (c.location || '').toLowerCase().includes(q));
  if (g && currentView.value === 'cabinets') list = list.filter(c => (c.name || '').toLowerCase().includes(g) || (c.location || '').toLowerCase().includes(g));
  return list;
});

const selectedCabinet = computed(() => {
  if (!selectedCabinetId.value) return null;
  return cabinets.value.find(c => c.id === selectedCabinetId.value) || null;
});

const barrelTypesForDoor = computed(() => {
  if (!editingDoorAccess.value) return [];
  const door = doorsList.value.find(d => d.id === editingDoorAccess.value);
  if (!door) return [];
  return barrelTypes.value.filter(bt => Number(bt.key_system_id) === Number(door.key_system_id));
});

const doorAccessName = computed(() => {
  if (!editingDoorAccess.value) return '';
  const door = doorsList.value.find(d => d.id === editingDoorAccess.value);
  return door ? door.name : '';
});

async function loadList() {
  loading.value = true;
  error.value = '';
  try {
    profiles.value = await window.api.db.list();
  } catch (e) {
    error.value = e.message || 'Failed to load databases';
  } finally {
    loading.value = false;
  }
}

function startNew() {
  selectedId.value = 'new';
  error.value = '';
  connectSuccess.value = '';
  form.value = {
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '',
    database: 'key_manager'
  };
}

function selectProfile(db) {
  selectedId.value = db.id;
  error.value = '';
  connectSuccess.value = '';
}

const PROGRESS_MESSAGES = {
  connecting: 'Connecting to server…',
  connected: 'Connected successfully.',
  creating_database: 'Creating database…',
  database_created: 'Database created.',
  running_schema: 'Running schema…',
  creating_tables: 'Creating tables…',
  tables_created: 'Tables created.',
  verifying: 'Verifying tables…',
  verified: 'Tables verified.',
  saving_profile: 'Saving profile…',
  success: 'Database created and profile saved.'
};

function onCreateProgress({ step, message }) {
  const text = message || PROGRESS_MESSAGES[step] || step;
  const doneSteps = ['connected', 'database_created', 'tables_created', 'verified', 'success'];
  if (doneSteps.includes(step)) {
    createSteps.value.push(text);
    if (step === 'success') createProgress.value = '';
  } else {
    createProgress.value = text;
  }
}

async function createDatabase() {
  creating.value = true;
  error.value = '';
  createProgress.value = '';
  createSteps.value = [];
  try {
    const config = {
      host: form.value.host || '127.0.0.1',
      port: form.value.port || 3306,
      user: form.value.user,
      password: form.value.password,
      database: form.value.database
    };
    await window.api.db.create(config, onCreateProgress);
    await loadList();
    selectedId.value = null;
  } catch (e) {
    error.value = e.message || 'Failed to create database';
  } finally {
    creating.value = false;
    createProgress.value = '';
    createSteps.value = [];
  }
}

async function connect() {
  if (!selectedId.value || selectedId.value === 'new') return;
  connecting.value = true;
  error.value = '';
  connectSuccess.value = '';
  try {
    await window.api.db.connect(selectedId.value);
    connectSuccess.value = 'Connected successfully.';
    connected.value = true;
    await loadAppData();
    currentView.value = 'dashboard';
    await loadDashboard();
    settingsOrgName.value = (await window.api.settings.get('organisation_name')) || '';
  } catch (e) {
    error.value = e.message || 'Connection failed';
  } finally {
    connecting.value = false;
  }
}

function disconnect() {
  connected.value = false;
  employees.value = [];
  departments.value = [];
  cabinets.value = [];
  keysList.value = [];
  keySystems.value = [];
  barrelTypes.value = [];
  doorsList.value = [];
  assignmentsList.value = [];
  selectedEmployeeId.value = null;
  modalOpen.value = null;
  appError.value = '';
}

const TABS = ['dashboard', 'keys', 'employees', 'handover', 'reports', 'settings'];

async function switchTab(tab) {
  currentView.value = tab;
  appError.value = '';
  if (tab === 'dashboard') await loadDashboard();
  if (tab === 'employees') await loadEmployeesAll();
  if (tab === 'keys') {
    await loadKeys();
    await loadAssignmentsList();
  }
  if (tab === 'handover') {
    await loadKeys();
    await loadAssignmentsList();
  }
  if (tab === 'settings') await loadSettings();
}

async function loadDashboard() {
  try {
    const [stats, overdue, assignments] = await Promise.all([
      window.api.dashboard.stats(),
      window.api.dashboard.overdueList(),
      window.api.keys.assignmentsList()
    ]);
    dashboardStats.value = stats;
    overdueList.value = overdue || [];
    dashboardAssignments.value = assignments || [];
  } catch (e) {
    showError(e.message || 'Failed to load dashboard');
  }
}

function escapeCsvCell(val) {
  if (val == null) return '';
  const s = String(val);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function downloadCsv(filename, columns, rows) {
  const headerRow = columns.map((c) => escapeCsvCell(c.label)).join(',');
  const dataRows = rows.map((row) => columns.map((c) => escapeCsvCell(row[c.key])).join(','));
  const csv = [headerRow, ...dataRows].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function downloadReportAuditLog() {
  if (reportGenerating.value) return;
  reportGenerating.value = 'audit';
  appError.value = '';
  try {
    const data = await window.api.reports.auditLog({ limit: 10000 });
    const columns = [
      { key: 'id', label: 'ID' },
      { key: 'created_at', label: 'Date' },
      { key: 'table_name', label: 'Table' },
      { key: 'record_id', label: 'Record ID' },
      { key: 'action', label: 'Action' },
      { key: 'actor', label: 'Actor' },
      { key: 'old_values', label: 'Old values' },
      { key: 'new_values', label: 'New values' }
    ];
    const rows = data.map((r) => ({
      id: r.id,
      created_at: r.created_at,
      table_name: r.table_name,
      record_id: r.record_id,
      action: r.action,
      actor: r.actor ?? '',
      old_values: typeof r.old_values === 'object' ? JSON.stringify(r.old_values) : r.old_values,
      new_values: typeof r.new_values === 'object' ? JSON.stringify(r.new_values) : r.new_values
    }));
    downloadCsv(`audit-log-${new Date().toISOString().slice(0, 10)}.csv`, columns, rows);
  } catch (e) {
    showError(e.message || 'Failed to generate audit log report');
  } finally {
    reportGenerating.value = null;
  }
}

async function downloadReportAssignedKeys() {
  if (reportGenerating.value) return;
  reportGenerating.value = 'assigned';
  appError.value = '';
  try {
    const data = await window.api.keys.assignmentsList();
    const columns = [
      { key: 'key', label: 'Key' },
      { key: 'key_system', label: 'Key system' },
      { key: 'employee', label: 'Employee' },
      { key: 'assigned_date', label: 'Assigned date' },
      { key: 'due_date', label: 'Due date' },
      { key: 'notes', label: 'Notes' }
    ];
    const rows = data.map((a) => ({
      key: displayKeyLabel(a),
      key_system: a.key_system_name ?? '',
      employee: a.employee_name ?? '',
      assigned_date: formatDate(a.assigned_at) ?? '',
      due_date: formatDate(a.due_date) ?? '',
      notes: a.notes ?? ''
    }));
    downloadCsv(`assigned-keys-${new Date().toISOString().slice(0, 10)}.csv`, columns, rows);
  } catch (e) {
    showError(e.message || 'Failed to generate assigned keys report');
  } finally {
    reportGenerating.value = null;
  }
}

async function downloadReportOverdue() {
  if (reportGenerating.value) return;
  reportGenerating.value = 'overdue';
  appError.value = '';
  try {
    const data = await window.api.dashboard.overdueList();
    const columns = [
      { key: 'key', label: 'Key' },
      { key: 'employee', label: 'Employee' },
      { key: 'due_date', label: 'Due date' },
      { key: 'assigned_date', label: 'Assigned date' },
      { key: 'notes', label: 'Notes' }
    ];
    const rows = data.map((a) => ({
      key: displayKeyLabel(a),
      employee: a.employee_name ?? '',
      due_date: formatDate(a.due_date) ?? '',
      assigned_date: formatDate(a.assigned_at) ?? '',
      notes: a.notes ?? ''
    }));
    downloadCsv(`overdue-assignments-${new Date().toISOString().slice(0, 10)}.csv`, columns, rows);
  } catch (e) {
    showError(e.message || 'Failed to generate overdue report');
  } finally {
    reportGenerating.value = null;
  }
}

async function downloadReportAllKeys() {
  if (reportGenerating.value) return;
  reportGenerating.value = 'keys';
  appError.value = '';
  try {
    const data = await window.api.keys.list({ archived: false });
    const columns = [
      { key: 'key_name', label: 'Key name' },
      { key: 'label', label: 'Label' },
      { key: 'cabinet', label: 'Cabinet' },
      { key: 'key_system', label: 'Key system' },
      { key: 'barrel_type', label: 'Barrel type' },
      { key: 'type', label: 'Type' },
      { key: 'description', label: 'Description' }
    ];
    const rows = data.map((k) => ({
      key_name: k.key_name ?? '',
      label: formatKeyLabel(k),
      cabinet: k.cabinet_name ?? '—',
      key_system: k.key_system_name ?? '',
      barrel_type: k.barrel_type_name ?? '',
      type: k.type ?? 'physical',
      description: k.description ?? ''
    }));
    downloadCsv(`keys-inventory-${new Date().toISOString().slice(0, 10)}.csv`, columns, rows);
  } catch (e) {
    showError(e.message || 'Failed to generate keys inventory');
  } finally {
    reportGenerating.value = null;
  }
}

async function downloadReportEmployees() {
  if (reportGenerating.value) return;
  reportGenerating.value = 'employees';
  appError.value = '';
  try {
    const employeesList = await window.api.employees.list(false);
    const assignmentsListData = await window.api.keys.assignmentsList();
    const keyCountByEmployee = {};
    for (const a of assignmentsListData) {
      keyCountByEmployee[a.employee_id] = (keyCountByEmployee[a.employee_id] || 0) + 1;
    }
    const columns = [
      { key: 'name', label: 'Name' },
      { key: 'employee_number', label: 'Employee number' },
      { key: 'email', label: 'Email' },
      { key: 'job_title', label: 'Job title' },
      { key: 'department', label: 'Department' },
      { key: 'keys_assigned', label: 'Keys currently assigned' }
    ];
    const deptNames = {};
    for (const d of departments.value) deptNames[d.id] = d.name;
    const rows = employeesList.map((e) => ({
      name: e.name ?? '',
      employee_number: e.employee_number ?? '',
      email: e.email ?? '',
      job_title: e.job_title ?? '',
      department: deptNames[e.department_id] ?? '',
      keys_assigned: keyCountByEmployee[e.id] ?? 0
    }));
    downloadCsv(`employees-${new Date().toISOString().slice(0, 10)}.csv`, columns, rows);
  } catch (e) {
    showError(e.message || 'Failed to generate employees report');
  } finally {
    reportGenerating.value = null;
  }
}

async function loadEmployeesAll() {
  try {
    employees.value = await window.api.employees.list(false);
  } catch (e) {
    showError(e.message || 'Failed to load employees');
  }
}

async function loadSettings() {
  try {
    settingsOrgName.value = (await window.api.settings.get('organisation_name')) || '';
    settingsOrgNameInput.value = settingsOrgName.value;
    const due = await window.api.settings.get('default_due_days');
    settingsDefaultDueDays.value = due != null ? Number(due) : 7;
    const audit = await window.api.settings.get('audit_enabled');
    settingsAuditEnabled.value = audit !== '0' && audit !== 'false';
    profiles.value = await window.api.db.list();
  } catch (_) {}
}

function showError(msg) {
  errorMessage.value = msg;
  modalOpen.value = 'error';
}

function openEmployeeModal(mode, employee = null) {
  employeeEditId.value = mode === 'edit' && employee ? employee.id : null;
  employeeForm.value = {
    name: employee?.name ?? '',
    department_id: employee?.department_id ?? null,
    email: employee?.email ?? '',
    employee_number: employee?.employee_number ?? '',
    job_title: employee?.job_title ?? '',
    notes: employee?.notes ?? ''
  };
  modalOpen.value = mode === 'edit' ? 'employee-edit' : 'employee-create';
}

async function submitEmployeeModal() {
  savingEmployee.value = true;
  appError.value = '';
  try {
    if (employeeEditId.value) {
      await window.api.employees.update(employeeEditId.value, {
        name: employeeForm.value.name,
        department_id: employeeForm.value.department_id,
        email: employeeForm.value.email,
        employee_number: employeeForm.value.employee_number,
        job_title: employeeForm.value.job_title,
        notes: employeeForm.value.notes
      });
    } else {
      await window.api.employees.create({
        name: employeeForm.value.name,
        department_id: employeeForm.value.department_id,
        email: employeeForm.value.email,
        employee_number: employeeForm.value.employee_number,
        job_title: employeeForm.value.job_title,
        notes: employeeForm.value.notes
      });
    }
    modalOpen.value = null;
    await loadEmployeesAll();
  } catch (e) {
    showError(e.message || 'Failed to save employee');
  } finally {
    savingEmployee.value = false;
  }
}

function selectEmployee(id) {
  selectedEmployeeId.value = id;
  if (id) loadEmployeeAssignments(id);
}

async function loadEmployeeAssignments(employeeId) {
  try {
    employeeAssignments.value = await window.api.employees.assignments(employeeId);
  } catch (_) {
    employeeAssignments.value = [];
  }
}

async function reactivateEmployee(id) {
  try {
    await window.api.employees.reactivate(id);
    await loadEmployeesAll();
    selectedEmployeeId.value = null;
  } catch (e) {
    showError(e.message || 'Failed to reactivate');
  }
}

function confirmArchiveEmployee(id) {
  confirmConfig.value = {
    title: 'Archive employee',
    message: 'Archive this employee? They can be reactivated later.',
    onConfirm: async () => {
      try {
        await window.api.employees.archive(id);
        modalOpen.value = null;
        await loadEmployeesAll();
        selectedEmployeeId.value = null;
      } catch (e) {
        showError(e.message || 'Failed to archive');
      }
    }
  };
  modalOpen.value = 'confirm';
}

async function saveSettingsOrgName() {
  try {
    await window.api.settings.set('organisation_name', settingsOrgNameInput.value);
    settingsOrgName.value = settingsOrgNameInput.value;
  } catch (e) {
    showError(e.message || 'Failed to save');
  }
}

async function saveSettingsDefaultDueDays() {
  try {
    await window.api.settings.set('default_due_days', String(settingsDefaultDueDays.value));
  } catch (e) {
    showError(e.message || 'Failed to save');
  }
}

async function saveSettingsAudit() {
  try {
    await window.api.settings.set('audit_enabled', settingsAuditEnabled.value ? '1' : '0');
  } catch (e) {
    showError(e.message || 'Failed to save');
  }
}

function confirmDeleteProfile(id) {
  confirmConfig.value = {
    title: 'Delete database profile',
    message: 'Remove this saved connection? The database itself is not deleted.',
    onConfirm: async () => {
      try {
        await window.api.db.delete(id);
        modalOpen.value = null;
        profiles.value = await window.api.db.list();
      } catch (e) {
        showError(e.message || 'Failed to delete');
      }
    }
  };
  modalOpen.value = 'confirm';
}

function departmentName(id) {
  if (id == null) return '—';
  const d = departments.value.find((x) => x.id === id);
  return d ? d.name : '—';
}

async function loadAppData() {
  appError.value = '';
  try {
    const [emp, dept, cab, ks, bt] = await Promise.all([
      window.api.employees.list(true),
      window.api.meta.departments(),
      window.api.meta.cabinets(),
      window.api.meta.keySystems(),
      window.api.meta.barrelTypes()
    ]);
    employees.value = emp;
    departments.value = dept;
    cabinets.value = cab;
    keySystems.value = ks;
    barrelTypes.value = bt;
    if (currentView.value === 'keys') await Promise.all([loadKeys(), loadAssignmentsList()]);
    if (currentView.value === 'handover') await loadAssignmentsList();
    if (currentView.value === 'doors') await loadDoors();
  } catch (e) {
    appError.value = e.message || 'Failed to load data';
  }
}

async function loadKeySystems() {
  try {
    keySystems.value = await window.api.meta.keySystems();
  } catch (e) {
    appError.value = e.message || 'Failed to load key systems';
  }
}

async function loadAssignmentsList() {
  appError.value = '';
  try {
    assignmentsList.value = await window.api.keys.assignmentsList();
  } catch (e) {
    appError.value = e.message || 'Failed to load assignments';
  }
}

async function loadDoors() {
  appError.value = '';
  try {
    doorsList.value = await window.api.doors.list();
  } catch (e) {
    appError.value = e.message || 'Failed to load doors';
  }
}

function assignmentStatus(keyId) {
  const a = assignmentsList.value.find(x => x.key_id === keyId);
  return a ? `Assigned to ${a.employee_name}` : 'Available';
}

function formatDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  return isNaN(d.getTime()) ? val : d.toLocaleDateString();
}

/** Key label with optional cabinet prefix, e.g. MK02 or 02; keys without cabinet show key_name from modal or fallback */
function formatKeyLabel(row) {
  if (!row || row.key_number == null) return '—';
  const n = Number(row.key_number);
  const prefix = (row.cabinet_key_prefix || '').trim();
  if (!prefix && (n === 0 || row.cabinet_id == null)) return (row.key_name && row.key_name.trim()) || '—';
  if (prefix) {
    const numStr = n < 100 ? String(n).padStart(2, '0') : String(n);
    return prefix + numStr;
  }
  return String(n);
}

/** Display name for a key: when cabinet assigned show cabinet + label; otherwise key_name or key label */
function displayKeyLabel(row) {
  if (!row) return '—';
  const cabinet = (row.cabinet_name || '').trim();
  const label = formatKeyLabel(row);
  if (cabinet || row.cabinet_id != null) return cabinet ? `${cabinet} ${label}` : (label || '—');
  const name = (row.key_name || '').trim();
  return name || label || '—';
}

function keySystemName(id) {
  const ks = keySystems.value.find(k => k.id === id);
  return ks ? ks.name : '—';
}

async function loadKeys() {
  appError.value = '';
  try {
    keysList.value = await window.api.keys.list({ archived: false });
  } catch (e) {
    appError.value = e.message || 'Failed to load keys';
  }
}

function selectKey(id) {
  selectedKeyId.value = id;
}

function openKeyEditModal(key) {
  keyEditId.value = key.id;
  keyForm.value = {
    keyName: key.key_name || '',
    description: key.description || '',
    type: key.type || 'physical',
    notes: key.notes || ''
  };
  modalOpen.value = 'key-edit';
}

async function submitKeyEdit() {
  if (!keyEditId.value) return;
  savingKeyEdit.value = true;
  appError.value = '';
  try {
    await window.api.keys.update(keyEditId.value, {
      key_name: keyForm.value.keyName || null,
      description: keyForm.value.description || null,
      type: keyForm.value.type,
      notes: keyForm.value.notes
    });
    modalOpen.value = null;
    await loadKeys();
  } catch (e) {
    showError(e.message || 'Failed to update key');
  } finally {
    savingKeyEdit.value = false;
  }
}

function confirmArchiveKey(id) {
  confirmConfig.value = {
    title: 'Archive key',
    message: 'Archive this key? It must not have an active assignment. You can reactivate later if needed.',
    onConfirm: async () => {
      try {
        await window.api.keys.archive(id);
        modalOpen.value = null;
        selectedKeyId.value = null;
        await loadKeys();
        await loadAssignmentsList();
      } catch (e) {
        showError(e.message || 'Failed to archive key');
      }
    }
  };
  modalOpen.value = 'confirm';
}

function openKeyDoors(keyId) {
  appError.value = '';
  window.api.keys.doorsForKey(keyId).then((doors) => {
    keyDoorsList.value = doors;
    modalOpen.value = 'key-doors';
  }).catch((e) => {
    showError(e.message || 'Failed to load doors');
  });
}

function openKeyHistory(keyId) {
  appError.value = '';
  window.api.keys.history(keyId).then((rows) => {
    keyHistoryList.value = rows;
    modalOpen.value = 'key-history';
  }).catch((e) => {
    showError(e.message || 'Failed to load history');
  });
}

async function createEmployee() {
  savingEmployee.value = true;
  appError.value = '';
  try {
    await window.api.employees.create({
      name: employeeForm.value.name,
      department_id: employeeForm.value.department_id || null,
      email: employeeForm.value.email || null,
      employee_number: employeeForm.value.employee_number || null
    });
    employeeForm.value = { name: '', department_id: null, email: '', employee_number: '' };
    showEmployeeForm.value = false;
    employees.value = await window.api.employees.list(true);
  } catch (e) {
    appError.value = e.message || 'Failed to create employee';
  } finally {
    savingEmployee.value = false;
  }
}

async function archiveEmployee(id) {
  appError.value = '';
  try {
    await window.api.employees.archive(id);
    employees.value = await window.api.employees.list(true);
  } catch (e) {
    appError.value = e.message || 'Failed to archive';
  }
}

async function createKeyCopies() {
  const copies = Math.max(1, Math.floor(Number(keyCopiesForm.value.copies) || 1));
  savingKeyCopies.value = true;
  appError.value = '';
  try {
    const result = await window.api.keys.createCopies(
      copies,
      keyCopiesForm.value.type || 'physical',
      keyCopiesForm.value.keyName || null,
      keyCopiesForm.value.description || null
    );
    keyCopiesForm.value = { keyName: '', description: '', copies: 1, type: 'physical' };
    showKeyCopiesForm.value = false;
    await loadKeys();
    if (result && typeof result === 'object' && result.created != null) {
      errorMessage.value = `Created ${result.created} key(s).`;
      modalOpen.value = 'error';
    }
  } catch (e) {
    showError(e.message || 'Failed to add standalone key');
  } finally {
    savingKeyCopies.value = false;
  }
}

async function createKeyRange() {
  const cid = keyRangeForm.value.cabinetId;
  if (!cid) return;
  savingKeyRange.value = true;
  appError.value = '';
  try {
    const result = await window.api.keys.createRange(
      keyRangeForm.value.start,
      keyRangeForm.value.end,
      Number(cid),
      keyRangeForm.value.type || 'physical',
      keyRangeForm.value.keySystemId || null,
      keyRangeForm.value.barrelTypeId || null,
      keyRangeForm.value.keyName || null,
      keyRangeForm.value.description || null,
      keyRangeForm.value.keyPrefix || null
    );
    keyRangeForm.value = { cabinetId: '', keyPrefix: '', keySystemId: '', barrelTypeId: '', keyName: '', description: '', start: 0, end: 0, type: 'physical' };
    showKeyRangeForm.value = false;
    await loadKeys();
    if (result && typeof result === 'object' && result.created != null) {
      const msg = result.skipped > 0
        ? `Created ${result.created} key(s). ${result.skipped} number(s) already existed and were skipped.`
        : `Created ${result.created} key(s).`;
      errorMessage.value = msg;
      modalOpen.value = 'error';
    }
  } catch (e) {
    showError(e.message || 'Failed to create key range');
  } finally {
    savingKeyRange.value = false;
  }
}

function onKeyRangeCabinetChange() {
  const id = keyRangeForm.value.cabinetId;
  const cab = cabinets.value.find((c) => Number(c.id) === Number(id));
  keyRangeForm.value.keyPrefix = cab?.key_prefix ?? '';
}

function selectAllAvailableKeys() {
  handOverForm.value.keyIds = filteredAvailableKeys.value.map(k => k.id);
}

async function assignKeys() {
  const keyIds = handOverForm.value.keyIds;
  if (!keyIds || keyIds.length === 0 || !handOverForm.value.employeeId) return;
  savingHandOver.value = true;
  appError.value = '';
  const dueDate = handOverForm.value.dueDate || null;
  const notes = handOverForm.value.notes || null;
  const employeeId = handOverForm.value.employeeId;
  let assigned = 0;
  const errors = [];
  try {
    for (const keyId of keyIds) {
      try {
        await window.api.keys.assign(keyId, employeeId, dueDate, notes);
        assigned++;
      } catch (e) {
        errors.push(e.message || 'Failed');
      }
    }
    handOverForm.value = { keyIds: [], employeeId: '', dueDate: '', notes: '' };
    await loadAssignmentsList();
    await loadKeys();
    if (assigned > 0) {
      const msg = errors.length > 0
        ? `Assigned ${assigned} key(s). ${errors.length} failed.`
        : `Assigned ${assigned} key(s).`;
      errorMessage.value = msg;
      modalOpen.value = 'error';
    }
    if (errors.length > 0 && assigned === 0) showError(errors[0]);
  } catch (e) {
    showError(e.message || 'Failed to assign keys');
  } finally {
    savingHandOver.value = false;
  }
}

function confirmReturnKey(assignment) {
  confirmConfig.value = {
    title: 'Return key',
    message: `Return "${displayKeyLabel(assignment)}" from ${assignment.employee_name}?`,
    onConfirm: async () => {
      try {
        await window.api.keys.return(assignment.key_id);
        modalOpen.value = null;
        await loadAssignmentsList();
        await loadKeys();
      } catch (e) {
        showError(e.message || 'Failed to return key');
      }
    }
  };
  modalOpen.value = 'confirm';
}

async function createDoor() {
  if (!doorForm.value.key_system_id || !doorForm.value.name) return;
  savingDoor.value = true;
  appError.value = '';
  try {
    await window.api.doors.create({
      key_system_id: doorForm.value.key_system_id,
      name: doorForm.value.name,
      location: doorForm.value.location || undefined
    });
    doorForm.value = { key_system_id: '', name: '', location: '' };
    showDoorForm.value = false;
    await loadDoors();
  } catch (e) {
    appError.value = e.message || 'Failed to create door';
  } finally {
    savingDoor.value = false;
  }
}

async function editDoorAccess(door) {
  appError.value = '';
  try {
    const ids = await window.api.doors.getAccess(door.id);
    doorAccessIds.value = [...ids];
    editingDoorAccess.value = door.id;
  } catch (e) {
    appError.value = e.message || 'Failed to load door access';
  }
}

async function saveDoorAccess() {
  if (editingDoorAccess.value == null) return;
  appError.value = '';
  try {
    await window.api.doors.setAccess(editingDoorAccess.value, doorAccessIds.value);
    editingDoorAccess.value = null;
  } catch (e) {
    appError.value = e.message || 'Failed to save door access';
  }
}

async function createKeySystem() {
  if (!keySystemForm.value.name) return;
  savingKeySystem.value = true;
  appError.value = '';
  try {
    await window.api.meta.createKeySystem({
      name: keySystemForm.value.name,
      description: keySystemForm.value.description || undefined
    });
    keySystemForm.value = { name: '', description: '' };
    showKeySystemForm.value = false;
    await loadKeySystems();
    barrelTypes.value = await window.api.meta.barrelTypes();
  } catch (e) {
    appError.value = e.message || 'Failed to create key system';
  } finally {
    savingKeySystem.value = false;
  }
}

async function createBarrelType() {
  if (!barrelTypeForm.value.key_system_id || !barrelTypeForm.value.name) return;
  savingBarrelType.value = true;
  appError.value = '';
  try {
    await window.api.meta.createBarrelType({
      key_system_id: barrelTypeForm.value.key_system_id,
      name: barrelTypeForm.value.name,
      is_master: barrelTypeForm.value.is_master
    });
    barrelTypeForm.value = { key_system_id: '', name: '', is_master: false };
    showBarrelTypeForm.value = false;
    barrelTypes.value = await window.api.meta.barrelTypes();
  } catch (e) {
    appError.value = e.message || 'Failed to create barrel type';
  } finally {
    savingBarrelType.value = false;
  }
}

function openCabinetModal(mode, cabinet = null) {
  cabinetEditId.value = mode === 'edit' && cabinet ? cabinet.id : null;
  cabinetForm.value = {
    name: cabinet?.name ?? '',
    location: cabinet?.location ?? '',
    key_prefix: cabinet?.key_prefix ?? '',
    notes: cabinet?.notes ?? ''
  };
  modalOpen.value = mode === 'edit' ? 'cabinet-edit' : 'cabinet-create';
}

async function submitCabinetModal() {
  const isEdit = !!cabinetEditId.value;
  if (isEdit) savingCabinetEdit.value = true;
  else savingCabinet.value = true;
  appError.value = '';
  try {
    if (isEdit) {
      await window.api.meta.updateCabinet(cabinetEditId.value, {
        name: cabinetForm.value.name,
        location: cabinetForm.value.location || undefined,
        key_prefix: cabinetForm.value.key_prefix || undefined,
        notes: cabinetForm.value.notes || undefined
      });
    } else {
      await window.api.meta.createCabinet({
        name: cabinetForm.value.name,
        location: cabinetForm.value.location || undefined,
        key_prefix: cabinetForm.value.key_prefix || undefined,
        notes: cabinetForm.value.notes || undefined
      });
    }
    modalOpen.value = null;
    cabinets.value = await window.api.meta.cabinets(true);
    if (selectedCabinetId.value && isEdit) {
      const c = cabinets.value.find(x => x.id === cabinetEditId.value);
      if (c) selectedCabinetId.value = c.id;
    }
    if (selectedCabinetId.value) loadCabinetKeys(selectedCabinetId.value);
  } catch (e) {
    showError(e.message || 'Failed to save cabinet');
  } finally {
    savingCabinet.value = false;
    savingCabinetEdit.value = false;
  }
}

function confirmArchiveCabinet(id) {
  confirmConfig.value = {
    title: 'Archive cabinet',
    message: 'Archive this cabinet? Keys inside remain but the cabinet will be hidden from active lists. You can reactivate later.',
    onConfirm: async () => {
      try {
        await window.api.meta.archiveCabinet(id);
        modalOpen.value = null;
        selectedCabinetId.value = null;
        cabinetKeysList.value = [];
        cabinets.value = await window.api.meta.cabinets(true);
      } catch (e) {
        showError(e.message || 'Failed to archive cabinet');
      }
    }
  };
  modalOpen.value = 'confirm';
}

function selectCabinet(id) {
  selectedCabinetId.value = id;
  if (id) loadCabinetKeys(id);
}

async function loadCabinetKeys(cabinetId) {
  try {
    cabinetKeysList.value = await window.api.keys.list({ cabinetId: Number(cabinetId), archived: false });
  } catch (e) {
    cabinetKeysList.value = [];
  }
}

async function createDepartment() {
  savingDepartment.value = true;
  appError.value = '';
  try {
    await window.api.meta.createDepartment({ name: departmentForm.value.name });
    departmentForm.value = { name: '' };
    showDepartmentForm.value = false;
    departments.value = await window.api.meta.departments();
  } catch (e) {
    appError.value = e.message || 'Failed to create department';
  } finally {
    savingDepartment.value = false;
  }
}

async function deleteProfile() {
  if (selectedId.value == null || selectedId.value === 'new') return;
  const id = Number(selectedId.value);
  if (Number.isNaN(id)) return;
  deleting.value = true;
  error.value = '';
  try {
    await window.api.db.delete(id);
    selectedId.value = null;
    await loadList();
  } catch (e) {
    error.value = e.message || 'Failed to delete';
  } finally {
    deleting.value = false;
  }
}

watch(currentView, async (v) => {
  if (!connected.value) return;
  if (v === 'keys') {
    await loadKeys();
    await loadAssignmentsList();
  }
  if (v === 'handover') {
    await loadKeys();
    await loadAssignmentsList();
  }
  if (v === 'cabinets') {
    cabinets.value = await window.api.meta.cabinets(true);
    await loadAssignmentsList();
    if (selectedCabinetId.value) loadCabinetKeys(selectedCabinetId.value);
  }
  if (v === 'doors') await loadDoors();
  if (v === 'keySystems') await loadKeySystems();
  if (v === 'barrelTypes') barrelTypes.value = await window.api.meta.barrelTypes();
});

onMounted(loadList);
</script>

<style scoped>
.login-screen {
  display: flex;
  min-height: 100vh;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 14px;
}

.panel {
  padding: 1.25rem;
}
.employee-button-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 200px;
  overflow-y: auto;
}
.employee-button-list2 {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 500px;
  overflow-y: auto;
}


.employee-button {
  text-align: left;
  padding: 8px 10px;
  border: 1px solid #ccc;
  background: #fff;
  cursor: pointer;
  border-radius: 4px;
}

.employee-button:hover {
  background: #f5f5f5;
}

.employee-button.selected {
  background: #e6f0ff;
  border-color: #3b82f6;
}

.panel-left {
  width: 280px;
  min-width: 280px;
  background: #f0f0f0;
  border-right: 1px solid #ccc;
  display: flex;
  flex-direction: column;
}

.panel-right {
  flex: 1;
  background: #fff;
  min-width: 0;
}

.panel-title {
  margin: 0 0 1rem 0;
  font-size: 1rem;
  font-weight: 600;
  color: #333;
}

.btn-new {
  margin-bottom: 1rem;
  padding: 0.5rem 0.75rem;
  width: 100%;
  text-align: left;
  background: #fff;
  border: 1px solid #ccc;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.btn-new:hover {
  background: #f5f5f5;
  border-color: #999;
}

.db-list {
  list-style: none;
  margin: 0;
  padding: 0;
  flex: 1;
  overflow: auto;
}

.db-item {
  padding: 0.6rem 0.75rem;
  border-radius: 4px;
  cursor: pointer;
  margin-bottom: 2px;
}

.db-item:hover {
  background: #e5e5e5;
}

.db-item.selected {
  background: #d0e3f4;
  border: 1px solid #7eb8e8;
}

.db-item.empty {
  color: #666;
  cursor: default;
}

.db-item.empty:hover {
  background: transparent;
}

.db-name {
  display: block;
  font-weight: 500;
  color: #333;
}

.db-host {
  display: block;
  font-size: 12px;
  color: #666;
  margin-top: 2px;
}

.hint {
  color: #666;
  margin: 0 0 1rem 0;
  font-size: 13px;
}

.form {
  max-width: 360px;
}

.field {
  display: block;
  margin-bottom: 1rem;
}

.label {
  display: block;
  margin-bottom: 0.25rem;
  font-weight: 500;
  color: #333;
}

.field input {
  width: 100%;
  padding: 0.5rem 0.6rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
  box-sizing: border-box;
}

.field input:focus {
  outline: none;
  border-color: #0078d4;
  box-shadow: 0 0 0 1px #0078d4;
}

.field-inline {
  display: inline-block;
  margin-right: 0.75rem;
  margin-bottom: 0;
}

.field-inline .label { margin-right: 0.25rem; }

.filter-select {
  padding: 0.35rem 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 13px;
}

.door-list {
  list-style: none;
  margin: 0 0 1rem 0;
  padding: 0;
}

.door-list li { padding: 0.25rem 0; }

.data-table.mini { font-size: 13px; }
.data-table.mini th, .data-table.mini td { padding: 0.35rem 0.5rem; }

.settings-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.details {
  margin: 0 0 1.5rem 0;
  max-width: 360px;
}

.detail-row {
  display: flex;
  padding: 0.4rem 0;
  border-bottom: 1px solid #eee;
}

.detail-row:last-child {
  border-bottom: none;
}

.detail-row dt {
  width: 100px;
  flex-shrink: 0;
  color: #666;
  font-weight: 500;
}

.detail-row dd {
  margin: 0;
  color: #333;
}

.create-progress {
  margin: 1rem 0;
  padding: 1rem;
  background: #f5f9fc;
  border-radius: 6px;
  border: 1px solid #d0e3f4;
}

.progress-steps {
  list-style: none;
  margin: 0;
  padding: 0;
}

.step-done {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0;
  color: #107c10;
  font-size: 14px;
}

.step-icon {
  font-weight: bold;
}

.step-current {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0 0.25rem 0;
  color: #333;
  font-size: 14px;
}

.step-spinner {
  width: 14px;
  height: 14px;
  border: 2px solid #d0e3f4;
  border-top-color: #0078d4;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.form-actions {
  margin-top: 1rem;
}

.btn {
  padding: 0.5rem 1.25rem;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  border: none;
}

.btn-primary {
  background: #0078d4;
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  background: #106ebe;
}

.btn-primary:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-danger {
  background: #c42b1c;
  color: #fff;
  margin-left: 0.5rem;
}

.btn-danger:hover:not(:disabled) {
  background: #a82417;
}

.btn-danger:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.error {
  margin-top: 1rem;
  padding: 0.5rem 0.75rem;
  background: #fde8e8;
  color: #c00;
  border-radius: 4px;
  font-size: 13px;
}

.success {
  margin-top: 1rem;
  padding: 0.5rem 0.75rem;
  background: #e6f4ea;
  color: #107c10;
  border-radius: 4px;
  font-size: 13px;
}

/* App shell */
.app {
  min-height: 100vh;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  font-size: 14px;
}

.app-shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1.25rem;
  background: #ffb509ff;
  color: #fff;
}

.app-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
}

.app-tabs {
  display: flex;
  gap: 2px;
  padding: 0 1rem;
  background: #e8e8e8;
  border-bottom: 1px solid #ccc;
}

.app-tabs .tab {
  padding: 0.6rem 1rem;
  background: transparent;
  border: none;
  cursor: pointer;
  font-size: 14px;
  color: #333;
  border-bottom: 2px solid transparent;
}

.app-tabs .tab:hover {
  background: #ddd;
}

.app-tabs .tab.active {
  background: #fff;
  font-weight: 600;
  border-bottom-color: #0078d4;
}

.app-body {
  display: flex;
  flex: 1;
  min-height: 0;
}

.global-search {
  flex: 1;
  max-width: 320px;
  padding: 0.4rem 0.75rem;
  margin: 0 1rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
}

.app-nav {
  width: 200px;
  padding: 1rem 0;
  background: #f0f0f0;
  border-right: 1px solid #ccc;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item {
  padding: 0.5rem 1rem;
  text-align: left;
  background: transparent;
  border: none;
  cursor: pointer;
  font-size: 14px;
  color: #333;
}

.nav-item:hover {
  background: #e5e5e5;
}

.nav-item.active {
  background: #d0e3f4;
  font-weight: 600;
}

.dashboard-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.reports-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1rem;
  margin-top: 1rem;
}

.report-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.report-card .report-desc {
  font-size: 13px;
  color: #555;
  margin: 0;
  flex: 1;
}

.stat-card {
  min-width: 120px;
  padding: 1rem 1.25rem;
  background: #f5f5f5;
  border-radius: 8px;
  border: 1px solid #ddd;
}

.stat-card.alert {
  background: #fde8e8;
  border-color: #f0c0c0;
}

.stat-value {
  display: block;
  font-size: 1.5rem;
  font-weight: 700;
  color: #333;
}

.stat-label {
  font-size: 12px;
  color: #666;
}

.view-split {
  display: flex;
  flex-direction: row;
  flex: 1;
  min-height: 0;
  gap: 0;
  overflow: hidden;
}

/* Keys page: list fixed height so it scrolls; detail on the right */
.view-keys .list-panel .item-list {
  max-height: 500px;
  flex: 0 1 auto;
}

.view-full {
  padding: 1.25rem;
}

/* Handover page */
.view-handover {
  padding: 1.25rem;
}

.handover-layout {
  display: grid;
  grid-template-columns: minmax(280px, 1fr) minmax(320px, 1.5fr);
  gap: 1.5rem;
  align-items: start;
}

@media (max-width: 800px) {
  .handover-layout {
    grid-template-columns: 1fr;
  }
}

.handover-form-card,
.handover-assignments-card {
  padding: 1.25rem;
  border: 1px solid #ddd;
  border-radius: 8px;
  background: #fafafa;
}

.handover-form-card h3,
.handover-assignments-card h3 {
  margin: 0 0 0.5rem 0;
  font-size: 1.1rem;
  color: #333;
}

.handover-search-input {
  width: 100%;
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
  box-sizing: border-box;
}

.handover-search-input:focus {
  outline: none;
  border-color: #0078d4;
}

.key-multi-select {
  border: 1px solid #ccc;
  border-radius: 6px;
  background: #fff;
  max-height: 200px;
  display: flex;
  flex-direction: column;
}

.key-multi-select-toolbar {
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid #eee;
  display: flex;
  gap: 0.5rem;
}

.key-multi-select-list {
  list-style: none;
  margin: 0;
  padding: 0.5rem 0;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

.key-multi-select-item {
  padding: 0.35rem 0.75rem;
  border-bottom: none;
}

.key-multi-select-item .checkbox-item {
  margin: 0;
}

.key-multi-select-item label {
  cursor: pointer;
  display: block;
  font-weight: normal;
}

.list-panel {
  width: 320px;
  min-width: 320px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid #ddd;
  background: #fafafa;
}

.list-panel .search-input {
  width: 100%;
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.5rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
  box-sizing: border-box;
}

.list-panel .toolbar {
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.filter-toggle {
  display: flex;
  gap: 4px;
}

.filter-toggle .btn.active {
  background: #0078d4;
  color: #fff;
}

.item-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

.item-row {
  padding: 0.6rem 1rem;
  cursor: pointer;
  border-bottom: 1px solid #eee;
}

.item-row:hover {
  background: #eee;
}

.item-row.selected {
  background: #d0e3f4;
}

.item-title {
  display: block;
  font-weight: 500;
  color: #333;
}

.item-meta {
  display: block;
  font-size: 12px;
  color: #666;
  margin-top: 2px;
}

.detail-panel {
  flex: 1;
  min-height: 0;
  padding: 1.25rem;
  overflow-y: auto;
  background: #fff;
}

.detail-dl {
  margin: 0 0 1rem 0;
}

.detail-dl dt {
  font-size: 12px;
  color: #666;
  margin-top: 0.5rem;
}

.detail-dl dd {
  margin: 0;
  font-size: 14px;
}

.sub-list {
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 14px;
}

.sub-list li {
  padding: 0.25rem 0;
  border-bottom: 1px solid #eee;
}

.db-profile-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.db-profile-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 0;
  border-bottom: 1px solid #eee;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal {
  background: #fff;
  padding: 1.5rem;
  border-radius: 8px;
  min-width: 360px;
  max-width: 90vw;
  max-height: 90vh;
  overflow: auto;
}

.modal h3 {
  margin: 0 0 1rem 0;
  font-size: 1.125rem;
}

.modal textarea {
  width: 100%;
  padding: 0.5rem 0.6rem;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 14px;
  font-family: inherit;
  box-sizing: border-box;
}

.app-main {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 1.25rem;
  overflow: hidden;
  background: #fff;
}

.app-main .view {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.app-main .view.view-split {
  flex-direction: row;
}

.app-main .view.view-full,
.app-main .view.view-handover {
  overflow-y: auto;
}

.view h2 {
  margin: 0 0 1rem 0;
  font-size: 1.25rem;
}

.toolbar {
  margin-bottom: 1rem;
}

.card {
  padding: 1rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  margin-bottom: 1rem;
}

.form-card h3 {
  margin: 0 0 1rem 0;
  font-size: 1rem;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.data-table th,
.data-table td {
  padding: 0.5rem 0.75rem;
  text-align: left;
  border-bottom: 1px solid #eee;
}

.data-table th {
  font-weight: 600;
  color: #333;
  background: #f9f9f9;
}

.table-wrap {
  overflow: auto;
}

.btn-outline {
  background: transparent;
  color: #333;
  border: 1px solid #999;
}

.btn-outline:hover {
  background: #f0f0f0;
}

.btn-small {
  padding: 0.25rem 0.5rem;
  font-size: 12px;
}

.checkbox-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.checkbox-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 14px;
}

.checkbox-item input[type="checkbox"] {
  margin: 0;
}
</style>
