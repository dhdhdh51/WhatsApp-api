-- Detect app uninstall (Firebase says the push token is dead) and missing alarm settings on the phone.
ALTER TABLE app_tokens ADD COLUMN IF NOT EXISTS uninstalled_at DATETIME NULL COMMENT 'Firebase: app no longer installed on this device' AFTER mdm_owner;
ALTER TABLE app_tokens ADD COLUMN IF NOT EXISTS perm_missing VARCHAR(60) NULL COMMENT 'phone settings the alarm needs but are off (overlay,fullscreen,battery)' AFTER uninstalled_at;
ALTER TABLE app_tokens ADD COLUMN IF NOT EXISTS pinged_at DATETIME NULL COMMENT 'last silent install check' AFTER perm_missing;
ALTER TABLE bcs ADD COLUMN IF NOT EXISTS app_uninstalled_at DATETIME NULL COMMENT 'app removed from the phone (no live install left)' AFTER app_version;
