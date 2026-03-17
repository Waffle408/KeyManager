-- Run this once on existing databases that were created before doors/key systems were added.
-- New databases created via the app already have these tables (schema.sql).

SET NAMES utf8mb4;

-- Key systems
CREATE TABLE IF NOT EXISTS `key_systems` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL,
  `description` VARCHAR(500) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_key_systems_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Barrel types
CREATE TABLE IF NOT EXISTS `barrel_types` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `key_system_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(64) NOT NULL,
  `is_master` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_barrel_types_system` (`key_system_id`),
  CONSTRAINT `fk_barrel_types_system` FOREIGN KEY (`key_system_id`) REFERENCES `key_systems` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Doors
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

-- Door access
CREATE TABLE IF NOT EXISTS `door_access` (
  `door_id` INT UNSIGNED NOT NULL,
  `barrel_type_id` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`door_id`, `barrel_type_id`),
  CONSTRAINT `fk_door_access_door` FOREIGN KEY (`door_id`) REFERENCES `doors` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_door_access_barrel` FOREIGN KEY (`barrel_type_id`) REFERENCES `barrel_types` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add columns to keys (run only if your keys table doesn't have them yet).
-- If you get "Duplicate column name", the columns already exist; re-run is safe after commenting out the ALTERs.
ALTER TABLE `keys` ADD COLUMN `key_system_id` INT UNSIGNED NULL DEFAULT NULL AFTER `cabinet_id`;
ALTER TABLE `keys` ADD COLUMN `barrel_type_id` INT UNSIGNED NULL DEFAULT NULL AFTER `key_system_id`;
ALTER TABLE `keys` ADD KEY `idx_keys_key_system` (`key_system_id`);
ALTER TABLE `keys` ADD KEY `idx_keys_barrel_type` (`barrel_type_id`);
