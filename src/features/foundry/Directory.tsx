import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  foundryQueries,
  createIntroduction,
  messageFrom,
  type DirectoryMember,
} from "./repository";
import type { IntroductionReason } from "./database";
import {
  cityLabel,
  directoryFacets,
  emptyFilters,
  filterDirectory,
  groupLocations,
  type DirectoryFilters,
  type DirectoryView,
} from "./search";
import { Globe } from "./Globe";
import { HostedRoster } from "./HostedRoster";
import { Icon } from "./icons";

export function Directory() {
  const [userId, setUserId] = useState("");
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
  }, []);
  return userId ? (
    <HostedRoster userId={userId}>
      <Network userId={userId} />
    </HostedRoster>
  ) : (
    <main className="directory-notice">Loading your account…</main>
  );
}

function Network({ userId }: { userId: string }) {
  const cache = useQueryClient(),
    navigate = useNavigate();
  const account = useQuery(foundryQueries.account(userId));
  const directory = useQuery({
    ...foundryQueries.directory(userId),
    enabled: account.data?.status === "approved",
  });
  const [view, setView] = useState<DirectoryView>("overview"),
    [filters, setFilters] = useState<DirectoryFilters>(emptyFilters),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState("");
  const [profile, setProfile] = useState<
      | (DirectoryMember & {
          bio?: string | null;
          startup_description?: string | null;
          updated_at?: string;
          contacts?: { email: string | null; whatsapp: string | null } | null;
        })
      | null
    >(null),
    [intro, setIntro] = useState(false),
    [reason, setReason] = useState<IntroductionReason>("Collaborate"),
    [message, setMessage] = useState("");
  const rows = directory.data ?? [],
    facets = useMemo(() => directoryFacets(rows), [rows]),
    matches = useMemo(
      () => filterDirectory(rows, view, filters, query),
      [rows, view, filters, query],
    ),
    locations = useMemo(() => groupLocations(rows), [rows]);
  const request = useMutation({
    mutationFn: () =>
      profile && account.data?.profileId
        ? createIntroduction(account.data.profileId, profile.id, reason, message.trim())
        : Promise.reject(Error("Complete your profile first.")),
    onSuccess: async () => {
      setIntro(false);
      setMessage("");
      await cache.invalidateQueries({ queryKey: ["foundry", userId] });
    },
  });
  const pick = (label: string) => {
    const place = locations.find((p) => p.label === label);
    setSelected(place?.key ?? "");
    setFilters((v) => ({ ...v, city: place?.key ?? "" }));
  };
  if (account.isPending) return <main className="directory-notice">Loading member access…</main>;
  if (account.isError)
    return (
      <main role="alert" className="directory-notice">
        Couldn’t verify membership. {messageFrom(account.error, "Refresh and try again.")}
      </main>
    );
  if (account.data?.status !== "approved")
    return (
      <main className="directory-notice">
        <h1>Welcome to Foundry Networks</h1>
        <p>Your membership is {account.data?.status}. An administrator must approve access.</p>
        <Link to="/profile">Complete your profile</Link>
      </main>
    );
  if (directory.isPending) return <main className="directory-notice">Loading the directory…</main>;
  if (directory.isError)
    return (
      <main role="alert" className="directory-notice">
        Couldn’t load the directory. {messageFrom(directory.error, "Refresh and try again.")}
      </main>
    );
  const select = (key: keyof DirectoryFilters, values: string[]) => (
    <select
      aria-label={`Filter by ${key}`}
      value={filters[key]}
      onChange={(e) => {
        const value = e.target.value;
        setFilters((v) => ({ ...v, [key]: value }));
        if (key === "city") setSelected(value);
      }}
    >
      <option value="">
        All{" "}
        {key === "city"
          ? "cities"
          : key === "skill"
            ? "skills"
            : key === "company"
              ? "companies"
              : "industries"}
      </option>
      {values.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
  const groups =
    view === "members" ? ["current"] : view === "alumni" ? ["alumni"] : ["current", "alumni"];
  return (
    <div className="foundry">
      <header className="site-header">
        <Link to="/directory" className="brand">
          <span className="brand-emblem">✳</span>
          <span className="brand-type">
            <strong>FOUNDRY</strong>
            <small>NETWORKS</small>
          </span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          {(["overview", "members", "alumni", "network"] as DirectoryView[]).map((v) => (
            <button key={v} className={view === v ? "active" : ""} onClick={() => setView(v)}>
              {v === "network" ? "Explore map" : v[0]?.toUpperCase() + v.slice(1)}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <span className="private-label">PRIVATE MEMBER NETWORK</span>
          <details className="account-menu">
            <summary className="avatar-button">{account.data?.name.slice(0, 2) || "FN"}</summary>
            <div className="account-options">
              <Link to="/profile">My profile</Link>
              <Link to="/intros">Introductions</Link>
              <Link to="/admin">Memberships</Link>
              <button
                onClick={async () => {
                  await supabase.auth.signOut();
                  await navigate({ to: "/auth", replace: true });
                }}
              >
                Sign out
              </button>
            </div>
          </details>
        </div>
      </header>
      <div className="preview-strip">
        ✳ INTERACTIVE NETWORK PREVIEW · MEMBER PROVIDED INFORMATION
      </div>
      <main className="dashboard">
        <Globe
          locations={locations}
          selected={selected}
          filterLabel={facets.city.find(([key]) => key === selected)?.[1] ?? ""}
          onPick={pick}
          builders={rows.length}
          industries={facets.industry.length}
        />
        <section className="discovery-panel">
          <div className="discovery-intro">
            <div className="discovery-kicker">
              <span className="green-pulse" /> THE FOUNDRY COLLECTIVE / DIRECTORY
            </div>
            <h2>
              Who do you want
              <br />
              to <em>connect with?</em>
            </h2>
            <p>Find your next collaborator, advisor, cofounder, or warm introduction.</p>
          </div>
          <form className="search-card" role="search" onSubmit={(e) => e.preventDefault()}>
            <label className="search-card-top" htmlFor="q">
              <Icon name="spark" /> SEARCH THE FOUNDRY NETWORK
            </label>
            <div className="search-entry">
              <input
                id="q"
                type="search"
                placeholder="Search founders, skills, companies…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Icon name="arrow" />
            </div>
            <div className="search-card-bottom">Member shared profiles</div>
          </form>
          <div className="directory-tools">
            <div className="filters">
              {select("industry", facets.industry)}
              {select("skill", facets.skill)}
              {select("company", facets.company)}
              <select
                aria-label="Filter by city"
                value={filters.city}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setFilters((v) => ({ ...v, city: e.target.value }));
                }}
              >
                <option value="">All cities</option>
                {facets.city.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              {Object.values(filters).some(Boolean) && (
                <button
                  className="text-control"
                  onClick={() => {
                    setFilters(emptyFilters);
                    setSelected("");
                  }}
                >
                  Clear filters ×
                </button>
              )}
            </div>
            <div className="search-feedback" aria-live="polite">
              {matches.length} matching profiles
            </div>
          </div>
          <div className="directory-sections">
            {groups.map((kind) => {
              const people = matches.filter((p) => p.memberships?.affiliation === kind);
              return (
                <section className="directory-section" key={kind}>
                  <div className="section-header">
                    <div>
                      <div className="eyebrow">
                        {kind === "current" ? "CURRENT MEMBERS" : "THE ALUMNI CIRCLE"}
                      </div>
                      <h3>
                        Foundry {kind === "current" ? "Members" : "Alumni"}{" "}
                        <span className="count">{String(people.length).padStart(2, "0")}</span>
                      </h3>
                    </div>
                  </div>
                  <div className="member-list">
                    {people.map((p) => (
                      <button className="member-card" key={p.id} onClick={() => setProfile(p)}>
                        <span className="member-avatar">
                          {p.full_name
                            .split(/\s+/)
                            .map((n) => n[0])
                            .slice(0, 2)}
                        </span>
                        <span className="member-copy">
                          <strong>{p.full_name}</strong>
                          <span className="member-role">{p.headline}</span>
                          <span className="microtag">
                            {[p.companies?.name, p.industry].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="microtag location">{cityLabel(p)}</span>
                      </button>
                    ))}
                    {!people.length && <div className="empty-state">No matching {kind}.</div>}
                  </div>
                </section>
              );
            })}
          </div>
          <div className="end-note">
            <strong>Better together, further together.</strong>
            <p>Profiles and locations come from information members choose to share.</p>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <span>FOUNDRY NETWORKS / A WORLD OF BUILDERS</span>
        <span>Community showcase</span>
        <Link to="/profile">Your profile</Link>
      </footer>
      {profile &&
        createPortal(
          <>
            <div
              className="foundry-shade"
              onClick={() => {
                setProfile(null);
                setIntro(false);
              }}
            />
            <aside role="dialog" aria-modal="true" className="foundry-dialog profile-drawer">
              <button
                className="close-btn"
                aria-label="Close profile"
                onClick={() => setProfile(null)}
              >
                ×
              </button>
              <div className="drawer-inner">
                <div className="profile-intro">
                  <span className="member-avatar large">{profile.full_name.slice(0, 2)}</span>
                  <div>
                    <h2>{profile.full_name}</h2>
                    <div className="profile-position">{profile.headline}</div>
                    <span className="profile-badge">
                      {profile.memberships?.affiliation === "alumni"
                        ? "Foundry Alumni"
                        : "Foundry Member"}
                    </span>
                  </div>
                </div>
                <div className="profile-summary">
                  <div className="summary-kicker">ABOUT THIS BUILDER</div>
                  <p>{profile.bio || "Biography not provided."}</p>
                </div>
                {[
                  ["01", "Identity", profile.full_name],
                  ["02", "Membership", profile.memberships?.house],
                  ["03", "Professional background", profile.headline],
                  ["04", "Startup information", profile.startup_description],
                  [
                    "05",
                    "Expertise",
                    profile.profile_skills
                      .map((x) => x.skills?.name)
                      .filter(Boolean)
                      .join(" · "),
                  ],
                  ["06", "Location", cityLabel(profile)],
                  [
                    "07",
                    "Contact information",
                    profile.contacts
                      ? [profile.contacts.email, profile.contacts.whatsapp]
                          .filter(Boolean)
                          .join(" · ")
                      : "Private",
                  ],
                  ["08", "Opportunities", ""],
                  ["09", "Relationships", ""],
                  [
                    "10",
                    "Activity",
                    profile.updated_at
                      ? new Date(profile.updated_at).toLocaleDateString()
                      : "No activity recorded",
                  ],
                ].map(([n, title, value]) => (
                  <section className="profile-group" key={n}>
                    <h3 className="profile-group-heading">
                      <span>{n}</span>
                      {title}
                    </h3>
                    <p>{value || "Not provided"}</p>
                  </section>
                ))}
                <button
                  className="primary-btn"
                  disabled={profile.is_demo}
                  onClick={() => setIntro(true)}
                >
                  Request introduction
                </button>
              </div>
            </aside>
            {intro && (
              <form
                className="foundry-dialog modal-dialog"
                onSubmit={(e) => {
                  e.preventDefault();
                  request.mutate();
                }}
              >
                <div className="modal-top">
                  <h2>Request an introduction</h2>
                  <button type="button" className="close-btn" onClick={() => setIntro(false)}>
                    ×
                  </button>
                </div>
                <label htmlFor="reason">Reason</label>
                <select
                  id="reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value as IntroductionReason)}
                >
                  {(
                    [
                      "Collaborate",
                      "Mentoring",
                      "Hiring",
                      "Investment",
                      "Learn",
                    ] as IntroductionReason[]
                  ).map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                <label htmlFor="message">Personal message</label>
                <textarea
                  id="message"
                  minLength={10}
                  maxLength={600}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
                <button className="primary-btn" disabled={request.isPending}>
                  Send request
                </button>
                {request.isError && (
                  <p role="alert">{messageFrom(request.error, "Could not send request.")}</p>
                )}
              </form>
            )}
          </>,
          document.body,
        )}
    </div>
  );
}
