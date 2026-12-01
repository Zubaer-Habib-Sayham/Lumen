-- Console games now get artwork (Wikipedia), and PC-game misses get another try with better matching.
UPDATE titles t SET meta_status = 'pending', meta_tries = 0
FROM sections s
WHERE s.id = t.section_id AND s.slug IN ('console-games', 'pc-games') AND t.meta_status IN ('skip', 'miss');
