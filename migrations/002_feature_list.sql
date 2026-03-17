-- Run once on existing DBs for feature-list fields (job_title, notes, settings).
-- New DBs already have these via schema.sql.

SET NAMES utf8mb4;

-- Employees: job_title, notes (add if not exist)
ALTER TABLE `employees` ADD COLUMN `job_title` VARCHAR(255) DEFAULT NULL AFTER `email`;
ALTER TABLE `employees` ADD COLUMN `notes` TEXT DEFAULT NULL AFTER `department_id`;

-- Cabinets: notes
ALTER TABLE `cabinets` ADD COLUMN `notes` TEXT DEFAULT NULL AFTER `location`;

-- Keys: notes
ALTER TABLE `keys` ADD COLUMN `notes` TEXT DEFAULT NULL AFTER `type`;

-- Settings table
CREATE TABLE IF NOT EXISTS `settings` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `key` VARCHAR(64) NOT NULL,
  `value` TEXT DEFAULT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_settings_key` (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
