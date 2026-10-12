ALTER TABLE "saved_items" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE saved_items SET updated_at=saved_at;
--> statement-breakpoint
CREATE FUNCTION touch_saved_item_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW IS DISTINCT FROM OLD THEN NEW.updated_at=now(); END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER saved_item_updated_at BEFORE UPDATE ON saved_items
FOR EACH ROW EXECUTE FUNCTION touch_saved_item_updated_at();
--> statement-breakpoint
CREATE FUNCTION touch_related_saved_item() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN RETURN NEW; END IF;
  IF TG_OP='DELETE' THEN
    UPDATE saved_items SET updated_at=now() WHERE id=OLD.item_id;
    RETURN OLD;
  END IF;
  UPDATE saved_items SET updated_at=now() WHERE id=NEW.item_id;
  IF TG_OP='UPDATE' AND OLD.item_id IS DISTINCT FROM NEW.item_id THEN
    UPDATE saved_items SET updated_at=now() WHERE id=OLD.item_id;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER asset_touches_saved_item AFTER INSERT OR UPDATE OR DELETE ON archived_assets
FOR EACH ROW EXECUTE FUNCTION touch_related_saved_item();
--> statement-breakpoint
CREATE TRIGGER membership_touches_saved_item AFTER INSERT OR UPDATE OR DELETE ON item_collections
FOR EACH ROW EXECUTE FUNCTION touch_related_saved_item();
