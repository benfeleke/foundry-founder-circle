import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

const bucket = "foundry-private-roster";
const objectName = "members.json";
const maxBytes = 4_500_000;

const httpsUrl = z
  .string()
  .url()
  .refine((url) => new URL(url).protocol === "https:");
const professional = z.object({
  fullName: z.string().optional(),
  headline: z.string().optional(),
  organization: z.string().optional(),
  education: z.string().optional(),
  location: z.string().optional(),
  summary: z.string().optional(),
  experience: z.array(z.string()).optional(),
  linkedin: httpsUrl.optional(),
  sources: z.array(z.object({ label: z.string(), url: httpsUrl })).optional(),
});

const roster = z
  .array(
    z.object({
      name: z.string().nullable(),
      phone: z
        .string()
        .regex(/^\+\d{7,15}$/)
        .nullable(),
      photo: z
        .string()
        .regex(/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i)
        .nullable(),
      professional: professional.optional(),
      numberingRegion: z
        .object({
          code: z.string().regex(/^[A-Z]{2}$/),
          name: z.string(),
          lat: z.number().min(-90).max(90),
          lng: z.number().min(-180).max(180),
        })
        .nullable(),
    }),
  )
  .min(1)
  .max(3000);

export type RosterMember = z.infer<typeof roster>[number];

export async function readPrivateRoster() {
  const { data, error } = await supabase.storage.from(bucket).download(objectName);
  if (error) throw error;
  return roster.parse(JSON.parse(await data.text()));
}

export async function importPrivateRoster(file: File) {
  if (file.size > maxBytes) throw new Error("The roster file exceeds 4.5 MB.");
  const members = roster.parse(JSON.parse(await file.text()));
  const json = new Blob([JSON.stringify(members)], { type: "application/json" });
  const { error } = await supabase.storage.from(bucket).upload(objectName, json, {
    upsert: true,
    cacheControl: "0",
    contentType: "application/json",
  });
  if (error) throw error;
}
