-- Correct username-prefixed Instagram post classification without removing items or owner data.
WITH candidates AS (
 SELECT i.id, m[4] AS post_id,
 'https://www.instagram.com/' || m[3] || '/' || m[4] || '/' AS canonical
 FROM saved_items i CROSS JOIN LATERAL regexp_match(i.canonical_url,
 '^https?://(www\.|m\.)?instagram\.com/([A-Za-z0-9._]+/)?(p|reel|tv)/([A-Za-z0-9_-]+)/?(\?[^#]*)?$') m
 WHERE i.source IN ('web','instagram')
)
UPDATE saved_items i SET source='instagram',source_id=c.post_id,
 canonical_url=CASE WHEN NOT EXISTS(SELECT 1 FROM saved_items other WHERE other.canonical_url=c.canonical AND other.id<>i.id)
 AND NOT EXISTS(SELECT 1 FROM candidates other WHERE other.canonical=c.canonical AND other.id<c.id)
 THEN c.canonical ELSE i.canonical_url END
FROM candidates c WHERE i.id=c.id
AND (i.source<>'instagram' OR i.source_id IS DISTINCT FROM c.post_id OR i.canonical_url<>c.canonical);
--> statement-breakpoint
-- Preserve the requested selection count while making historical queued counts explicit.
UPDATE capture_jobs j SET name='Refresh ' || counts.total || ' posts (' || substring(j.name from '[0-9]+') || ' selected)'
FROM (SELECT job_id,count(*)::text AS total FROM capture_job_items GROUP BY job_id) counts
WHERE j.id=counts.job_id AND j.name ~ '^Refresh [0-9]+ selected posts$'
AND substring(j.name from '[0-9]+')<>counts.total;
