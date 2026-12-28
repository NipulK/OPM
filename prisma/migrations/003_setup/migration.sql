ALTER TABLE "Workspace" ADD COLUMN details jsonb NOT NULL DEFAULT '{}';
CREATE TABLE "Profile" (
 owner uuid PRIMARY KEY, draft jsonb NOT NULL DEFAULT '{}',
 revision integer NOT NULL DEFAULT 0,
 primary_id uuid REFERENCES "Workspace"(id)
);
INSERT INTO "Profile"(owner,primary_id)
 SELECT owner,(array_agg(id))[1] FROM "Workspace" GROUP BY owner HAVING count(*)=1;
ALTER TABLE "Profile" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "Profile" FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON "Profile" TO platform_runtime;
CREATE POLICY own_profile ON "Profile" TO platform_runtime
 USING (owner = nullif(current_setting('app.actor', true),'')::uuid)
 WITH CHECK (owner = nullif(current_setting('app.actor', true),'')::uuid
 AND (primary_id IS NULL OR EXISTS (SELECT FROM "Workspace" WHERE id=primary_id)));
