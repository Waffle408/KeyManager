-- Allow keys without a cabinet (standalone / add copies).
ALTER TABLE `keys`
  MODIFY COLUMN `cabinet_id` INT UNSIGNED NULL DEFAULT NULL COMMENT 'NULL = standalone key';
