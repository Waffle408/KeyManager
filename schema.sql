-- Key Manager - MySQL Schema
-- Supports: employees, keys, cabinets, assignments, audit_log
-- Soft-deletes/archiving and assignment history preserved

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------------
-- Departments (metadata for employees)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `departments` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_departments_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Cabinets (physical key cabinets; metadata + keys reference)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `cabinets` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `location` VARCHAR(255) DEFAULT NULL,
  `key_prefix` VARCHAR(32) DEFAULT NULL COMMENT 'e.g. MK so keys display as MK01, MK02',
  `notes` TEXT DEFAULT NULL,
  `archived_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cabinets_archived` (`archived_at`),
  KEY `idx_cabinets_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Employees (soft-delete via archived_at)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `employees` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `employee_number` VARCHAR(64) DEFAULT NULL,
  `email` VARCHAR(255) DEFAULT NULL,
  `job_title` VARCHAR(255) DEFAULT NULL,
  `department_id` INT UNSIGNED DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `archived_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_employees_employee_number` (`employee_number`),
  KEY `idx_employees_department` (`department_id`),
  KEY `idx_employees_archived` (`archived_at`),
  KEY `idx_employees_name` (`name`),
  CONSTRAINT `fk_employees_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Key systems (e.g. Building A, Warehouse – group of keys/doors)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `key_systems` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `description` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_key_systems_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Barrel types (Master, C, Drawer etc. – Master opens all doors in system)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `barrel_types` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `key_system_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(64) NOT NULL,
  `is_master` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = opens all doors in system',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_barrel_types_system` (`key_system_id`),
  CONSTRAINT `fk_barrel_types_system` FOREIGN KEY (`key_system_id`) REFERENCES `key_systems` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Keys (one row per key; createRange inserts start..end; soft-delete)
-- cabinet_id NULL = standalone key not in a cabinet/system
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `keys` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `cabinet_id` INT UNSIGNED NULL DEFAULT NULL COMMENT 'NULL = standalone key (add copies)',
  `key_system_id` INT UNSIGNED NULL DEFAULT NULL,
  `barrel_type_id` INT UNSIGNED NULL DEFAULT NULL,
  `key_number` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Numeric key label; 0 for standalone copies',
  `key_name` VARCHAR(255) DEFAULT NULL COMMENT 'Custom name e.g. Fire key (from Add copies modal)',
  `description` TEXT DEFAULT NULL COMMENT 'What the key does',
  `type` VARCHAR(64) NOT NULL DEFAULT 'physical' COMMENT 'e.g. physical, electronic',
  `notes` TEXT DEFAULT NULL,
  `archived_at` TIMESTAMP NULL DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_keys_cabinet_number` (`cabinet_id`, `key_number`),
  KEY `idx_keys_cabinet` (`cabinet_id`),
  KEY `idx_keys_key_system` (`key_system_id`),
  KEY `idx_keys_barrel_type` (`barrel_type_id`),
  KEY `idx_keys_type` (`type`),
  KEY `idx_keys_archived` (`archived_at`),
  CONSTRAINT `fk_keys_cabinet` FOREIGN KEY (`cabinet_id`) REFERENCES `cabinets` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Assignments (full history; return sets returned_at, row kept)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `assignments` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `key_id` INT UNSIGNED NOT NULL,
  `employee_id` INT UNSIGNED NOT NULL,
  `assigned_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `due_date` DATE DEFAULT NULL,
  `returned_at` TIMESTAMP NULL DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_assignments_key` (`key_id`),
  KEY `idx_assignments_employee` (`employee_id`),
  KEY `idx_assignments_returned` (`key_id`, `returned_at`) COMMENT 'Current assignment: returned_at IS NULL',
  KEY `idx_assignments_due` (`due_date`),
  CONSTRAINT `fk_assignments_key` FOREIGN KEY (`key_id`) REFERENCES `keys` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_assignments_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Audit log (generic; for create/update/archive/assign/return etc.)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audit_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `table_name` VARCHAR(64) NOT NULL,
  `record_id` VARCHAR(64) NOT NULL,
  `action` VARCHAR(32) NOT NULL COMMENT 'e.g. create, update, archive, assign, return',
  `old_values` JSON DEFAULT NULL,
  `new_values` JSON DEFAULT NULL,
  `actor` VARCHAR(255) DEFAULT NULL COMMENT 'user identifier or system',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_table_record` (`table_name`, `record_id`),
  KEY `idx_audit_created` (`created_at`),
  KEY `idx_audit_action` (`action`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Settings (organisation name, default due date, audit toggle; one row)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `settings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `key` VARCHAR(64) NOT NULL,
  `value` TEXT DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_settings_key` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Doors (physical doors; which barrel types can open is in door_access)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `doors` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `key_system_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `location` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_doors_system` (`key_system_id`),
  CONSTRAINT `fk_doors_system` FOREIGN KEY (`key_system_id`) REFERENCES `key_systems` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Door access (which barrel types can open which doors; master handled in app)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `door_access` (
  `door_id` INT UNSIGNED NOT NULL,
  `barrel_type_id` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`door_id`, `barrel_type_id`),
  CONSTRAINT `fk_door_access_door` FOREIGN KEY (`door_id`) REFERENCES `doors` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_door_access_barrel` FOREIGN KEY (`barrel_type_id`) REFERENCES `barrel_types` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
