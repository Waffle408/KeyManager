# If you see `Unknown column 'c.key_prefix' in 'field list'`

**Preferred fix:** Run the migration so the column exists:

```bash
mysql -u YOUR_USER -p YOUR_DATABASE < migrations/003_add_cabinet_key_prefix.sql
```

**Temporary fix:** If you can't run the migration yet, in `electron/main.js` find the `dashboard:overdueList` handler and change the SELECT so it does **not** include `c.key_prefix AS cabinet_key_prefix`. Use:

```sql
SELECT a.id, a.key_id, a.employee_id, a.due_date, a.assigned_at, a.notes,
  e.name AS employee_name, k.key_number, c.name AS cabinet_name
  FROM assignments a
  ...
```

(i.e. remove `c.key_prefix AS cabinet_key_prefix` from the SELECT list). The overdue list will work; key labels will show numbers only until you run the migration and add the column back to the query.
