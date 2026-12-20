CREATE TABLE "player_sports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"sport" "sport" NOT NULL,
	"skill_level" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_sports_profile_sport_unique" UNIQUE("profile_id","sport"),
	CONSTRAINT "player_sports_skill_level_range" CHECK ("player_sports"."skill_level" BETWEEN 1 AND 5)
);
--> statement-breakpoint
ALTER TABLE "player_sports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "player_sports" ADD CONSTRAINT "player_sports_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE no action ON UPDATE no action;