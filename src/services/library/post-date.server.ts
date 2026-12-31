import { sql } from 'drizzle-orm'

// Parse only full source calendar dates. Never infer a year or use the save date.
// Validate the day before make_date so malformed captured metadata cannot break browsing.
export function instagramPostDate() {
  return sql<
    string | null
  >`(select case when y between 1 and 9999 and m between 1 and 12
    then case when d between 1 and extract(day from (make_date(y,m,1) + interval '1 month - 1 day'))
      then to_char(make_date(y,m,d), 'YYYY-MM-DD') end end
    from (select
      case when raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then substring(raw,1,4)::int
        when raw ~ '^[A-Za-z]+ [0-9]{1,2}, [0-9]{4}$' then right(raw,4)::int end as y,
      case when raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then substring(raw,6,2)::int
        when raw ~ '^[A-Za-z]+ [0-9]{1,2}, [0-9]{4}$' then array_position(array['january','february','march','april','may','june','july','august','september','october','november','december'], lower(split_part(raw,' ',1))) end as m,
      case when raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then right(raw,2)::int
        when raw ~ '^[A-Za-z]+ [0-9]{1,2}, [0-9]{4}$' then replace(split_part(raw,' ',2),',','')::int end as d
      from (select case when saved_items.source = 'instagram' then trim(saved_items.source_metadata->>'publishedDateText') end as raw) date_text
    ) parts)`
}
