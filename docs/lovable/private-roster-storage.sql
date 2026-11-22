-- Apply through the Lovable Cloud SQL editor. This migration contains no roster data.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('foundry-private-roster', 'foundry-private-roster', false, 4500000, array['application/json'])
on conflict (id) do nothing;

do $$
begin
  if not exists (
    select 1 from storage.buckets where id = 'foundry-private-roster' and public = false
  ) then
    raise exception 'Foundry roster storage must be private';
  end if;
end
$$;

-- Restrictive policies fence this bucket even when other, broader Storage policies exist.
create policy "Foundry roster access boundary"
on storage.objects as restrictive for select to public
using (
  bucket_id <> 'foundry-private-roster'
  or (name = 'members.json' and auth.uid() is not null and (
    public.is_approved_member(auth.uid()) or public.has_role(auth.uid(), 'admin')
  ))
);

create policy "Foundry roster upload boundary"
on storage.objects as restrictive for insert to public
with check (
  bucket_id <> 'foundry-private-roster'
  or (name = 'members.json' and public.has_role(auth.uid(), 'admin'))
);

create policy "Foundry roster update boundary"
on storage.objects as restrictive for update to public
using (
  bucket_id <> 'foundry-private-roster'
  or (name = 'members.json' and public.has_role(auth.uid(), 'admin'))
)
with check (
  bucket_id <> 'foundry-private-roster'
  or (name = 'members.json' and public.has_role(auth.uid(), 'admin'))
);

create policy "Foundry roster deletion boundary"
on storage.objects as restrictive for delete to public
using (bucket_id <> 'foundry-private-roster');

create policy "Foundry roster approved member read"
on storage.objects for select to authenticated
using (
  bucket_id = 'foundry-private-roster' and name = 'members.json'
  and (public.is_approved_member(auth.uid()) or public.has_role(auth.uid(), 'admin'))
);

create policy "Foundry roster admin import"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'foundry-private-roster' and name = 'members.json'
  and public.has_role(auth.uid(), 'admin')
);

create policy "Foundry roster admin replace"
on storage.objects for update to authenticated
using (
  bucket_id = 'foundry-private-roster' and name = 'members.json'
  and public.has_role(auth.uid(), 'admin')
)
with check (
  bucket_id = 'foundry-private-roster' and name = 'members.json'
  and public.has_role(auth.uid(), 'admin')
);

commit;
