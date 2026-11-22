import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Globe } from "./Globe";
import { Icon } from "./icons";
import { readPrivateRoster, importPrivateRoster, type RosterMember } from "./private-roster-data";
import { foundryQueries } from "./repository";
import type { GlobeLocation } from "./search";
import { usPhoneState } from "./us-phone-state";

const hub = {
  key: "",
  label: "San Francisco, connection hub",
  lat: 37.7749,
  lng: -122.4194,
  count: 0,
};
const normalize = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const digits = (value: string) => value.replace(/\D/g, "");
const rank = (member: RosterMember) => (member.photo ? (member.name ? 0 : 1) : 2);
const displayName = (member: RosterMember) =>
  member.professional?.fullName || member.name || "Name unavailable";

function indexText(data: unknown): string[] {
  if (typeof data === "string") return [data];
  if (Array.isArray(data)) return data.flatMap(indexText);
  if (data && typeof data === "object")
    return Object.entries(data)
      .filter(([key]) => key !== "photo" && key !== "lat" && key !== "lng")
      .flatMap(([, value]) => indexText(value));
  return [];
}

export function HostedRoster({ userId, children }: { userId: string; children: ReactNode }) {
  const client = useQueryClient();
  const account = useQuery(foundryQueries.account(userId));
  const [fileToImport, setFileToImport] = useState<File | null>(null);
  const rosterKey = ["hosted-foundry-roster", userId];
  const approved = account.data?.status === "approved";
  const showAccounts = new URLSearchParams(window.location.search).get("view") === "accounts";
  const roster = useQuery({
    queryKey: rosterKey,
    queryFn: readPrivateRoster,
    enabled: approved && !showAccounts,
    gcTime: 0,
    retry: false,
  });
  const upload = useMutation({
    mutationFn: importPrivateRoster,
    onSuccess: () => {
      setFileToImport(null);
      return client.invalidateQueries({ queryKey: rosterKey });
    },
  });
  const adminImport = account.data?.isAdmin && (
    <div className="roster-import">
      <label>
        Import private roster JSON{" "}
        <input
          type="file"
          accept=".json,application/json"
          disabled={upload.isPending}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) setFileToImport(file);
            event.currentTarget.value = "";
          }}
        />
      </label>
      {fileToImport && (
        <button
          type="button"
          disabled={upload.isPending}
          onClick={() => upload.mutate(fileToImport)}
        >
          {roster.data ? "Replace private roster" : "Import private roster"}
        </button>
      )}
      {upload.isPending && <p>Importing roster…</p>}
      {upload.isSuccess && <p role="status">Roster saved to private storage.</p>}
      {upload.isError && (
        <p role="alert">Import failed. Check the file and the private storage policies.</p>
      )}
    </div>
  );
  if (approved && !showAccounts && roster.isPending)
    return <main aria-busy="true">Loading the private roster…</main>;
  if (!approved || showAccounts || !roster.data)
    return (
      <>
        {adminImport}
        {children}
      </>
    );
  return (
    <>
      {adminImport}
      <Roster members={roster.data} />
    </>
  );
}

function Avatar({ member, large = false }: { member: RosterMember; large?: boolean }) {
  return (
    <span aria-hidden="true" className={"member-avatar hosted-avatar" + (large ? " large" : "")}>
      {member.photo ? (
        <img src={member.photo} alt="" loading="lazy" />
      ) : (
        displayName(member)
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
      )}
    </span>
  );
}

function Roster({ members }: { members: RosterMember[] }) {
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("");
  const [stateName, setStateName] = useState("");
  const usMode = region === "United States";
  const [selected, setSelected] = useState<RosterMember | null>(() => {
    const id = Number(new URLSearchParams(window.location.search).get("member"));
    return members[id - 1] ?? null;
  });
  const [panelHeight, setPanelHeight] = useState<number>();
  const canvasColumn = useRef<HTMLDivElement>(null);
  const profile = useRef<HTMLDialogElement>(null);
  function selectRegion(label: string) {
    setRegion(label);
    setStateName("");
  }
  const pickLocation = useCallback(
    (key: string) => {
      if (usMode) setStateName(key);
      else selectRegion(key);
    },
    [usMode],
  );
  const { regions, states, indexed, mapped, usTotal, usMapped } = useMemo(() => {
    const points = new Map<string, GlobeLocation>();
    const statePoints = new Map<string, GlobeLocation>();
    let usTotal = 0;
    let usMapped = 0;
    const indexed = [...members]
      .sort((a, b) => rank(a) - rank(b))
      .map((member) => {
        const region = member.numberingRegion;
        if (region) {
          const point = points.get(region.code) ?? {
            key: region.name,
            label: region.name,
            lat: region.lat,
            lng: region.lng,
            count: 0,
          };
          point.count++;
          points.set(region.code, point);
        }
        const state = usPhoneState(member.phone, region?.code);
        if (region?.code === "US") usTotal++;
        if (state) {
          const point = statePoints.get(state.name) ?? {
            key: state.name,
            label: state.name,
            lat: state.lat,
            lng: state.lng,
            count: 0,
          };
          point.count++;
          statePoints.set(state.name, point);
          usMapped++;
        }
        return {
          member,
          state,
          text: normalize(indexText([member, state]).join(" ")),
          phone: digits(member.phone || ""),
        };
      });
    return {
      indexed,
      usTotal,
      usMapped,
      states: [hub, ...[...statePoints.values()].sort((a, b) => a.label.localeCompare(b.label))],
      regions: [hub, ...[...points.values()].sort((a, b) => a.label.localeCompare(b.label))],
      mapped: [...points.values()].reduce((total, point) => total + point.count, 0),
    };
  }, [members]);

  useEffect(() => {
    const target = canvasColumn.current;
    if (!target) return;
    const resize = new ResizeObserver(() => setPanelHeight(target.getBoundingClientRect().height));
    resize.observe(target);
    return () => resize.disconnect();
  }, []);
  useEffect(() => {
    const dialog = profile.current;
    if (selected && dialog && !dialog.open) dialog.showModal();
  }, [selected]);

  const terms = normalize(search).split(" ").filter(Boolean);
  const phoneSearch = /^\+?[\d\s().-]+$/.test(search.trim()) ? digits(search) : "";
  const visible = indexed.filter(
    ({ member, state, text, phone }) =>
      (!region || member.numberingRegion?.name === region) &&
      (!stateName || state?.name === stateName) &&
      ((phoneSearch && phone.includes(phoneSearch)) || terms.every((term) => text.includes(term))),
  );
  const details = selected?.professional;
  const selectedState = selected && usPhoneState(selected.phone, selected.numberingRegion?.code);
  return (
    <main className="foundry hosted-roster">
      <div className="dashboard hosted-roster-grid">
        <div ref={canvasColumn}>
          <Globe
            locations={usMode ? states : regions}
            selected={usMode ? stateName : region}
            filterLabel={usMode ? stateName || "U.S. states" : region}
            onPick={pickLocation}
            builders={usMode ? usMapped : mapped}
            industries={usMode ? usTotal - usMapped : members.length - mapped}
            phoneRegions
            usStates={usMode}
          />
        </div>
        <section
          className="discovery-panel hosted-roster-panel"
          style={
            panelHeight
              ? ({ "--roster-height": panelHeight + "px" } as React.CSSProperties)
              : undefined
          }
        >
          <div className="discovery-intro">
            <div className="discovery-kicker">
              <span className="green-pulse" /> PRIVATE FOUNDRY NETWORK
            </div>
            <h2>
              Foundry <em>Members</em>
            </h2>
            <p>San Francisco connects to the regions assigned to members’ phone numbers.</p>
            <a className="text-control" href="/directory?view=accounts">
              Open account directory
            </a>
          </div>
          <form className="search-card" role="search" onSubmit={(event) => event.preventDefault()}>
            <label className="search-card-top" htmlFor="hosted-roster-search">
              <Icon name="spark" /> SEARCH FOUNDRY MEMBERS
            </label>
            <div className="search-entry">
              <input
                id="hosted-roster-search"
                type="search"
                placeholder="Name, school, startup, industry, or phone…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </form>
          <div className="directory-tools">
            <label className="filter-field">
              Phone region{" "}
              <select value={region} onChange={(event) => selectRegion(event.target.value)}>
                <option value="">All regions</option>
                {regions.slice(1).map((point) => (
                  <option key={point.key} value={point.key}>
                    {point.label} ({point.count})
                  </option>
                ))}
              </select>
            </label>
            {usMode && (
              <label className="filter-field">
                U.S. state{" "}
                <select value={stateName} onChange={(event) => setStateName(event.target.value)}>
                  <option value="">All states</option>
                  {states.slice(1).map((point) => (
                    <option key={point.key} value={point.key}>
                      {point.label} ({point.count})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p className="search-feedback" aria-live="polite">
              {visible.length} members
            </p>
          </div>
          <div
            className="member-list hosted-member-list"
            tabIndex={0}
            role="region"
            aria-label="Foundry member results"
          >
            {visible.map(({ member, state }) => (
              <button
                className="member-card"
                key={members.indexOf(member)}
                type="button"
                onClick={() => setSelected(member)}
              >
                <Avatar member={member} />
                <span className="member-data">
                  <span className="member-name">{displayName(member)}</span>
                  {member.professional?.headline && (
                    <span className="member-role">{member.professional.headline}</span>
                  )}
                  <span className="member-role">{member.phone ?? "Phone unavailable"}</span>
                  {state && (
                    <span className="microtag hosted-phone-state">
                      {state.name} · {state.areaCode}
                    </span>
                  )}
                </span>
              </button>
            ))}
            {visible.length === 0 && <p className="empty-state">No matching Foundry members.</p>}
          </div>
        </section>
      </div>
      <dialog
        ref={profile}
        aria-labelledby="hosted-profile-title"
        className="hosted-profile-drawer"
        onClose={() => setSelected(null)}
      >
        {selected && (
          <>
            <div className="drawer-topbar">
              <span className="text">FOUNDRY NETWORKS / MEMBER PROFILE</span>
              <button
                type="button"
                className="close-btn"
                aria-label="Close profile"
                onClick={() => profile.current?.close()}
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="drawer-inner">
              <div className="profile-intro">
                <Avatar member={selected} large />
                <div>
                  <h2 id="hosted-profile-title">{displayName(selected)}</h2>
                  <p className="profile-position">
                    {[details?.headline, details?.organization].filter(Boolean).join(" at ")}
                  </p>
                  <span className="profile-badge">Foundry group member</span>
                </div>
              </div>
              <ProfileActions key={members.indexOf(selected)} id={members.indexOf(selected) + 1} />
              {details?.summary && (
                <div className="profile-summary">
                  <div className="summary-kicker">ABOUT THIS BUILDER</div>
                  <p>{details.summary}</p>
                </div>
              )}
              <ProfileSection
                number="01"
                title="Identity"
                fields={[
                  ["Full name", displayName(selected)],
                  ["Group", "All Foundry Members"],
                ]}
              />
              <ProfileSection
                number="02"
                title="Professional background"
                fields={[
                  ["Current role", details?.headline],
                  ["Organization", details?.organization],
                  ["Education", details?.education],
                  ["Experience", details?.experience?.join(" · ")],
                  ["Location", details?.location],
                ]}
              />
              <ProfileSection
                number="03"
                title="Contact information"
                fields={[
                  ["WhatsApp phone number", selected.phone],
                  ["Phone numbering region", selected.numberingRegion?.name],
                  ...(selectedState
                    ? [
                        ["U.S. area code", selectedState.name + " · " + selectedState.areaCode] as [
                          string,
                          ReactNode,
                        ],
                      ]
                    : []),
                  [
                    "Professional profile",
                    details?.linkedin && (
                      <a href={details.linkedin} target="_blank" rel="noreferrer">
                        LinkedIn
                      </a>
                    ),
                  ],
                ]}
              />
              {details?.sources?.length ? (
                <ProfileSection
                  number="04"
                  title="Sources"
                  fields={details.sources.map((source) => [
                    source.label,
                    <a href={source.url} target="_blank" rel="noreferrer">
                      View source
                    </a>,
                  ])}
                />
              ) : null}
            </div>
          </>
        )}
      </dialog>
    </main>
  );
}

function ProfileActions({ id }: { id: number }) {
  const saveKey = "foundry-private-bookmark-" + id;
  const draftKey = "foundry-private-introduction-" + id;
  const [saved, setSaved] = useState(() => localStorage.getItem(saveKey) === "1");
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState(() => localStorage.getItem(draftKey) ?? "");
  const [status, setStatus] = useState("");
  return (
    <>
      <div className="profile-actions">
        <button className="primary-btn" type="button" onClick={() => setWriting(!writing)}>
          <Icon name="message" /> Request introduction
        </button>
        <button
          className="secondary-btn"
          type="button"
          aria-pressed={saved}
          onClick={() => {
            if (saved) localStorage.removeItem(saveKey);
            else localStorage.setItem(saveKey, "1");
            setSaved(!saved);
          }}
        >
          {saved ? "Saved" : "Save"}
        </button>
        <button
          className="secondary-btn"
          type="button"
          onClick={async () => {
            const url = new URL(window.location.href);
            url.searchParams.set("member", String(id));
            try {
              await navigator.clipboard.writeText(url.href);
              setStatus("Profile link copied.");
            } catch {
              setStatus("Could not copy the profile link.");
            }
          }}
        >
          <Icon name="link" /> Copy link
        </button>
      </div>
      {writing && (
        <form
          className="editor-panel"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.trim()) return;
            localStorage.setItem(draftKey, draft.trim());
            setStatus("Introduction draft saved on this device.");
            setWriting(false);
          }}
        >
          <label className="form-field">
            Introduction draft{" "}
            <textarea
              required
              maxLength={600}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <div className="actions-row">
            <button className="primary-btn" type="submit">
              Save draft
            </button>
          </div>
        </form>
      )}
      {status && (
        <p role="status" className="contact-note">
          {status}
        </p>
      )}
    </>
  );
}

function ProfileSection({
  number,
  title,
  fields,
}: {
  number: string;
  title: string;
  fields: [string, ReactNode][];
}) {
  return (
    <section className="profile-group">
      <h3 className="profile-group-heading">
        <span>{number}</span>
        {title}
      </h3>
      <dl className="info-grid">
        {fields.map(([label, value]) => (
          <div className="info-field" key={label}>
            <dt className="info-label">{label}</dt>
            <dd className={"info-value" + (value ? "" : " faint")}>{value || "Not provided"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
