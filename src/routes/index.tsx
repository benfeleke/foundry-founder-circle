import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Icon } from "@/features/foundry/icons";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Foundry Networks | A world of builders" },
      {
        name: "description",
        content: "Discover the people and possibility inside the Foundry founder community.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setSignedIn(Boolean(data.user)));
  }, []);

  return (
    <div className="foundry">
      <header className="site-header">
        <Link to="/" className="brand" aria-label="Foundry Networks home">
          <span className="brand-emblem" aria-hidden="true">
            ✳
          </span>
          <span className="brand-type">
            <strong>FOUNDRY</strong>
            <small>NETWORKS</small>
          </span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <Link to="/directory">Members</Link>
          <Link to="/directory">Alumni</Link>
          <Link to="/directory">Explore map</Link>
        </nav>
        <div className="header-actions">
          <span className="private-label">A PRIVATE FOUNDER COMMUNITY</span>
          <Link className="primary-btn" to={signedIn ? "/directory" : "/auth"}>
            {signedIn ? "Enter network" : "Member sign in"} <Icon name="arrow" small />
          </Link>
        </div>
      </header>
      <div className="preview-strip">
        ✳ A WORLD OF BUILDERS <span>·</span> FOUNDERS CONNECTED ACROSS BORDERS
      </div>
      <main className="dashboard">
        <section className="world-panel" aria-labelledby="welcome">
          <div className="world-heading">
            <div className="overline">
              <span className="overline-rule" /> ONE COMMUNITY. NO BORDERS.
            </div>
            <h1 id="welcome">
              A world of
              <br />
              <em>builders.</em>
            </h1>
            <p>
              Exceptional people are closer than you think. Explore the connections that make
              Foundry, Foundry.
            </p>
            <Link to={signedIn ? "/directory" : "/auth"} className="primary-btn">
              Discover the network <Icon name="arrow" />
            </Link>
          </div>
          <div className="globe-zone home-globe" aria-label="Connected founders around the world">
            <div className="globe-orbit orbit-outer" />
            <div className="globe-orbit orbit-inner" />
            <div className="globe-halo" />
            <img
              className="home-globe-image"
              src="/foundry/earth-texture.jpg"
              alt="Earth viewed as a warm marble globe"
            />
            <span className="globe-north" aria-hidden="true">
              N
            </span>
            <span className="globe-caption">
              FOUNDERS, ONE WORLD <span>✳</span>
            </span>
          </div>
          <div className="left-quote">
            <span>“</span> The people you surround yourself with change what you believe is
            possible. <span className="quote-star">✦</span>
          </div>
        </section>
        <section className="discovery-panel home-panel">
          <div className="discovery-kicker">
            <span className="green-pulse" /> THE FOUNDRY COLLECTIVE
          </div>
          <div className="heading-line">
            <h2>
              Build something
              <br />
              with your <em>people.</em>
            </h2>
            <span className="heading-asterisk" aria-hidden="true">
              ✳
            </span>
          </div>
          <p>Meet the founders, operators and collaborators who make a good idea go further.</p>
          <div className="home-links">
            <Link to="/directory" className="home-link">
              <span>
                <span className="eyebrow">THE COMMUNITY</span>
                <strong>Meet Foundry members</strong>
                <small>Search people, skills and shared interests.</small>
              </span>
              <Icon name="arrow" />
            </Link>
            <Link to="/directory" className="home-link">
              <span>
                <span className="eyebrow">THE ALUMNI CIRCLE</span>
                <strong>Find a founder who’s been there</strong>
                <small>Discover experience across the Foundry network.</small>
              </span>
              <Icon name="arrow" />
            </Link>
            <Link to="/profile" className="home-link">
              <span>
                <span className="eyebrow">YOUR PLACE IN THE NETWORK</span>
                <strong>Make your profile yours</strong>
                <small>Share what you’re building and how to connect.</small>
              </span>
              <Icon name="arrow" />
            </Link>
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <span>
          FOUNDRY NETWORKS <span className="sep">/</span> A WORLD OF BUILDERS
        </span>
        <span>Member powered connections</span>
        <Link to={signedIn ? "/directory" : "/auth"}>
          Enter the network <Icon name="arrow" small />
        </Link>
      </footer>
    </div>
  );
}
