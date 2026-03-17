# Migrations

Run these against an **existing** database if you created it before the schema change.

## `Unknown column 'c.key_prefix' in 'field list'`

Your `cabinets` table is missing the `key_prefix` column. Run:

```bash
mysql -u YOUR_USER -p YOUR_DATABASE < migrations/003_add_cabinet_key_prefix.sql
```

Example:

```bash
mysql -u root -p key_manager < migrations/003_add_cabinet_key_prefix.sql
```

This adds `key_prefix` to `cabinets` so keys can display as MK01, MK02, etc. After running it, restart the app; the dashboard overdue list and key labels will work with prefixes.

## Standalone keys (Add standalone key not in a cabinet)

To allow "Add standalone key" to create keys that are not in any cabinet (standalone keys), run:

```bash
mysql -u YOUR_USER -p YOUR_DATABASE < migrations/004_keys_standalone_no_cabinet.sql
```

This makes `keys.cabinet_id` nullable so keys can exist without a cabinet.
