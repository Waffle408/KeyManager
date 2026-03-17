-- Add key_prefix to cabinets so keys can display as MK01, MK02 etc.
ALTER TABLE `cabinets`
  ADD COLUMN `key_prefix` VARCHAR(32) DEFAULT NULL COMMENT 'e.g. MK so keys display as MK01, MK02' AFTER `location`;
