-- 037_rename_food_interest_label.sql
-- Update food interest Georgian label from confusing "რესტორნების აღმოჩენა" to "კულინარია".
-- Non-destructive catalog label update; preserves interest UUIDs and user selections.

BEGIN;

UPDATE public.interests
SET
    name = 'კულინარია',
    name_ka = 'კულინარია',
    aliases = ARRAY['food', 'restaurants', 'dining', 'gourmet', 'culinary', 'კულინარია', 'გასტრონომია', 'კვება']::TEXT[]
WHERE slug = 'food';

COMMIT;
