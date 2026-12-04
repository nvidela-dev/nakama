ALTER TABLE prospects ADD COLUMN found_on date;

CREATE FUNCTION prospect_source_found_on(document jsonb) RETURNS date
LANGUAGE sql STABLE STRICT AS $$
  SELECT CASE
    WHEN value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND pg_input_is_valid(value,'date')
      THEN value::date
    WHEN value ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9:.]+(Z|[+-][0-9]{2}:?[0-9]{2})$'
      AND pg_input_is_valid(value,'timestamptz')
      THEN (value::timestamptz AT TIME ZONE 'America/Montevideo')::date
  END
  FROM (SELECT coalesce(document#>>'{business,created_at}',document#>>'{dossier,created_at}',
                        document#>>'{index,created_at}') AS value) source
$$;

UPDATE prospects p SET found_on=s.found_on
FROM (SELECT catalogue_id, prospect_id, min(prospect_source_found_on(payload)) AS found_on
      FROM prospect_sources GROUP BY catalogue_id, prospect_id) s
WHERE p.catalogue_id=s.catalogue_id AND p.id=s.prospect_id AND s.found_on IS NOT NULL;

-- Set the default after backfill so undated legacy businesses do not all become new today.
ALTER TABLE prospects ALTER COLUMN found_on SET DEFAULT ((now() AT TIME ZONE 'America/Montevideo')::date);
CREATE INDEX prospects_by_discovery_date ON prospects(catalogue_id,found_on);

CREATE FUNCTION record_prospect_source_discovery() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE source_day date := prospect_source_found_on(NEW.payload);
BEGIN
  IF source_day IS NOT NULL THEN
    UPDATE prospects SET found_on=source_day
    WHERE catalogue_id=NEW.catalogue_id AND id=NEW.prospect_id
      AND (found_on IS NULL OR found_on>source_day);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER record_source_discovery AFTER INSERT OR UPDATE OF payload ON prospect_sources
FOR EACH ROW EXECUTE FUNCTION record_prospect_source_discovery();
