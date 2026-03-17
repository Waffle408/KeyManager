-- Add key_name (from Add copies modal) and description (what the key does).
ALTER TABLE `keys`
  ADD COLUMN `key_name` VARCHAR(255) DEFAULT NULL COMMENT 'Custom name e.g. Fire key' AFTER `key_number`,
  ADD COLUMN `description` TEXT DEFAULT NULL COMMENT 'What the key does' AFTER `key_name`;
