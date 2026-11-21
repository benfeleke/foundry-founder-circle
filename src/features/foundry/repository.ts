import { queryOptions } from "@tanstack/react-query";
import type { Enums } from "@/integrations/supabase/types";
import { foundry, type IntroductionReason, type ProfileForm } from "./database";

const previewFields =
  "id, full_name, photo_url, headline, industry, city, country, is_demo, companies(name), memberships(status, affiliation, house), profile_skills(skills(name)), locations(id, city, country, latitude, longitude)" as const;
const memberFields =
  "id, full_name, photo_url, headline, industry, city, country, is_demo, companies(name, website), memberships(status, affiliation, house, approved_at), profile_skills(skills(name)), locations(id, city, country, latitude, longitude), bio, linkedin_url, created_at, updated_at, startup_stage, startup_description" as const;

export async function getAccount(userId: string) {
  const [profile, role] = await Promise.all([
    foundry
      .from("profiles")
      .select("id, full_name, memberships(status)")
      .eq("user_id", userId)
      .maybeSingle(),
    foundry.rpc("has_role", { _user_id: userId, _role: "admin" }),
  ]);
  if (profile.error) throw profile.error;
  if (role.error) throw role.error;
  return {
    profileId: profile.data?.id ?? null,
    name: profile.data?.full_name ?? "",
    status: profile.data?.memberships?.status ?? "pending",
    isAdmin: role.data,
  };
}

async function getDirectory() {
  const pageSize = 250;
  const rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await foundry
      .from("profiles")
      .select(previewFields)
      .eq("visibility", "members")
      .not("memberships", "is", null)
      .eq("memberships.status", "approved")
      .order("full_name")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

async function getMember(id: string) {
  const profile = await foundry
    .from("profiles")
    .select(memberFields)
    .eq("id", id)
    .eq("visibility", "members")
    .eq("memberships.status", "approved")
    .not("memberships", "is", null)
    .maybeSingle();
  if (profile.error) throw profile.error;
  if (!profile.data) return null;

  const [extras, contacts] = await Promise.all([
    getProfileExtras(id),
    foundry.rpc("foundry_shared_contacts", { p_profile_id: id }),
  ]);
  if (contacts.error) throw contacts.error;
  return { ...profile.data, ...extras, contacts: contacts.data[0] ?? null };
}

async function getProfileExtras(id: string) {
  const [employment, opportunities] = await Promise.all([
    foundry
      .from("employment_history")
      .select("id, title, start_date, end_date, companies(name)")
      .eq("profile_id", id)
      .order("start_date", { ascending: false, nullsFirst: false })
      .order("id"),
    foundry
      .from("opportunities")
      .select("id, description")
      .eq("profile_id", id)
      .order("description"),
  ]);
  if (employment.error) throw employment.error;
  if (opportunities.error) throw opportunities.error;
  return { employment: employment.data, opportunities: opportunities.data };
}

async function getProfileForm(id: string): Promise<ProfileForm> {
  const [profile, contacts, extras] = await Promise.all([
    foundry
      .from("profiles")
      .select(`${memberFields}, location_id, visibility`)
      .eq("id", id)
      .single(),
    foundry
      .from("profile_private")
      .select("contact_email, whatsapp_number, share_email, share_whatsapp")
      .eq("profile_id", id)
      .maybeSingle(),
    getProfileExtras(id),
  ]);
  if (profile.error) throw profile.error;
  if (contacts.error) throw contacts.error;
  const p = profile.data;
  const c = contacts.data;
  return {
    full_name: p.full_name,
    photo_url: p.photo_url ?? "",
    headline: p.headline ?? "",
    industry: p.industry ?? "",
    bio: p.bio ?? "",
    city: p.city ?? "",
    country: p.country ?? "",
    linkedin_url: p.linkedin_url ?? "",
    company: p.companies?.name ?? "",
    location_id: p.location_id ?? "",
    startup_stage: p.startup_stage ?? "",
    startup_description: p.startup_description ?? "",
    visibility: p.visibility,
    contact_email: c?.contact_email ?? "",
    whatsapp_number: c?.whatsapp_number ?? "",
    share_email: c?.share_email ?? false,
    share_whatsapp: c?.share_whatsapp ?? false,
    skills: skillNames(p),
    employment: extras.employment.map((job) => ({
      company: job.companies?.name ?? "",
      title: job.title,
      start_date: job.start_date,
      end_date: job.end_date,
    })),
    opportunities: extras.opportunities.map((row) => row.description),
  };
}

async function listLocations() {
  const { data, error } = await foundry
    .from("locations")
    .select("id, city, country")
    .order("city")
    .order("country");
  if (error) throw error;
  return data;
}

async function listIntroductions(profileId: string) {
  const { data, error } = await foundry
    .from("introduction_requests")
    .select(
      "id, requester_id, recipient_id, reason, message, status, created_at, updated_at, requester:profiles!introduction_requests_requester_id_fkey(full_name), recipient:profiles!introduction_requests_recipient_id_fkey(full_name)",
    )
    .or(`requester_id.eq.${profileId},recipient_id.eq.${profileId}`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

async function listMemberships() {
  const { data, error } = await foundry
    .from("memberships")
    .select("profile_id, status, affiliation, house, profiles(full_name, is_demo)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export const foundryQueries = {
  account: (uid: string) =>
    queryOptions({
      queryKey: ["foundry", uid, "account"],
      queryFn: () => getAccount(uid),
    }),
  directory: (uid: string) =>
    queryOptions({
      queryKey: ["foundry", uid, "directory"],
      queryFn: getDirectory,
    }),
  member: (uid: string, id: string) =>
    queryOptions({
      queryKey: ["foundry", uid, "member", id],
      queryFn: () => getMember(id),
    }),
  profileForm: (uid: string, id: string) =>
    queryOptions({
      queryKey: ["foundry", uid, "profile-form", id],
      queryFn: () => getProfileForm(id),
    }),
  locations: (uid: string) =>
    queryOptions({
      queryKey: ["foundry", uid, "locations"],
      queryFn: listLocations,
    }),
  introductions: (uid: string, profileId: string) =>
    queryOptions({
      queryKey: ["foundry", uid, "introductions", profileId],
      queryFn: () => listIntroductions(profileId),
    }),
  memberships: (uid: string) =>
    queryOptions({
      queryKey: ["foundry", uid, "memberships"],
      queryFn: listMemberships,
    }),
};

export async function saveProfile(data: ProfileForm) {
  const { error } = await foundry.rpc("foundry_save_profile", { p_data: data });
  if (error) throw error;
}

export async function createIntroduction(
  sender: string,
  recipient: string,
  reason: IntroductionReason,
  message: string,
) {
  const { error } = await foundry.from("introduction_requests").insert({
    requester_id: sender,
    recipient_id: recipient,
    reason,
    message,
  });
  if (error?.code === "23505")
    throw new Error("You already have a pending request to this member.");
  if (error) throw error;
}

export async function answerIntroduction(id: string, status: "accepted" | "declined") {
  const { data, error } = await foundry
    .from("introduction_requests")
    .update({ status })
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This request is no longer awaiting your response.");
}

export async function setMembershipStatus(id: string, status: Enums<"membership_status">) {
  const { error } = await foundry.rpc("set_membership_status", {
    _profile_id: id,
    _status: status,
  });
  if (error) throw error;
}

export async function setAffiliation(
  id: string,
  affiliation: "current" | "alumni" | null,
  house: string,
) {
  const { error } = await foundry.rpc("foundry_set_affiliation", {
    p_profile_id: id,
    p_affiliation: affiliation,
    p_house: house,
  });
  if (error) throw error;
}

export function skillNames(profile: { profile_skills: { skills: { name: string } | null }[] }) {
  return profile.profile_skills.flatMap(({ skills }) => (skills ? [skills.name] : [])).sort();
}

export function messageFrom(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export type DirectoryMember = Awaited<ReturnType<typeof getDirectory>>[number];
export type Member = NonNullable<Awaited<ReturnType<typeof getMember>>>;
export type Introduction = Awaited<ReturnType<typeof listIntroductions>>[number];
export type Membership = Awaited<ReturnType<typeof listMemberships>>[number];
