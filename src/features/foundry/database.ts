import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json, Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";

type Schema = Database["public"];
type Affiliation = "current" | "alumni";
export type IntroductionReason = "Collaborate" | "Mentoring" | "Hiring" | "Investment" | "Learn";

type Extend<Table, Columns> = Table extends {
  Row: infer Row;
  Insert: infer Insert;
  Update: infer Update;
}
  ? Omit<Table, "Row" | "Insert" | "Update"> & {
      Row: Row & Columns;
      Insert: Insert & Partial<Columns>;
      Update: Update & Partial<Columns>;
    }
  : never;

type ForeignKey<Name extends string, Column extends string, Relation extends string> = {
  foreignKeyName: Name;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Relation;
  referencedColumns: ["id"];
};

type NewTable<Row, Relationships extends unknown[] = []> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: Relationships;
};

type LocationRow = {
  id: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
};
type EmploymentRow = {
  id: string;
  profile_id: string;
  company_id: string;
  title: string;
  start_date: string | null;
  end_date: string | null;
};
type OpportunityRow = { id: string; profile_id: string; description: string };
type ContactColumns = {
  contact_email: string | null;
  share_email: boolean;
  share_whatsapp: boolean;
};
type ProfileColumns = {
  location_id: string | null;
  startup_stage: string | null;
  startup_description: string | null;
};
type ProfileTable = Extend<Schema["Tables"]["profiles"], ProfileColumns>;

type FoundrySchema = Omit<Schema, "Tables" | "Functions"> & {
  Tables: Omit<
    Schema["Tables"],
    "profiles" | "memberships" | "profile_private" | "introduction_requests"
  > & {
    profiles: Omit<ProfileTable, "Relationships"> & {
      Relationships: [
        ...ProfileTable["Relationships"],
        ForeignKey<"profiles_location_id_fkey", "location_id", "locations">,
      ];
    };
    memberships: Extend<
      Schema["Tables"]["memberships"],
      { affiliation: Affiliation | null; house: string | null }
    >;
    profile_private: Extend<Schema["Tables"]["profile_private"], ContactColumns>;
    introduction_requests: Extend<
      Schema["Tables"]["introduction_requests"],
      { reason: IntroductionReason | null }
    >;
    locations: NewTable<LocationRow>;
    employment_history: NewTable<
      EmploymentRow,
      [ForeignKey<"employment_history_company_id_fkey", "company_id", "companies">]
    >;
    opportunities: NewTable<OpportunityRow>;
  };
  Functions: Schema["Functions"] & {
    foundry_shared_contacts: {
      Args: { p_profile_id: string };
      Returns: { email: string | null; whatsapp: string | null }[];
    };
    foundry_save_profile: { Args: { p_data: Json }; Returns: undefined };
    foundry_set_affiliation: {
      Args: { p_profile_id: string; p_affiliation: Affiliation | null; p_house: string };
      Returns: undefined;
    };
  };
};

// These additions describe the SQL submitted for Lovable review. The generated
// client and its base types stay managed by Lovable.
export const foundry = supabase as unknown as SupabaseClient<
  Omit<Database, "public"> & { public: FoundrySchema }
>;
export type ProfileForm = Pick<Tables<"profiles">, "full_name" | "visibility"> & {
  [
    K in
      | "headline"
      | "photo_url"
      | "industry"
      | "bio"
      | "city"
      | "country"
      | "linkedin_url"
      | "startup_stage"
      | "startup_description"
      | "contact_email"
      | "whatsapp_number"
      | "company"
      | "location_id"
  ]: string;
} & Pick<ContactColumns, "share_email" | "share_whatsapp"> & {
    skills: string[];
    employment: {
      company: string;
      title: string;
      start_date: string | null;
      end_date: string | null;
    }[];
    opportunities: string[];
  };
