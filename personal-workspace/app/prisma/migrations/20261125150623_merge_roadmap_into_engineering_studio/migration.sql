INSERT INTO user_modules (user_id, module, created_at)
  SELECT user_id, 'engineering-studio', now() FROM user_modules WHERE module = 'roadmap'
  ON CONFLICT (user_id, module) DO NOTHING;
DELETE FROM user_modules WHERE module = 'roadmap';
