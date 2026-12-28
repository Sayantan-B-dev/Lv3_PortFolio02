"use client";

import { useEffect, useState } from "react";
import { CONTENT } from "@/content/config";
import { LINKS } from "@/content/portfolio";

const PROFILE_PHOTO = LINKS.photo;

/**
 * The profile picture. It replaces the old rotating 3D preview, so the card
 * and the menu show the same portrait and load nothing extra for WebGL.
 */
export function ProfileAvatar({ delayMs = 0 }: { delayMs?: number }) {
  const [ready, setReady] = useState(delayMs === 0);

  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setReady(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs, ready]);

  if (!ready) {
    return <div className="profile-avatar-placeholder" />;
  }

  return (
    <img
      src={PROFILE_PHOTO}
      alt={CONTENT.profile.name}
      loading="eager"
      decoding="async"
      className="profile-avatar-image"
    />
  );
}

type ProfileFactsProps = {
  className?: string;
  /** Stack labels over values in the narrow corner card so nothing truncates. */
  stacked?: boolean;
  /** Smaller type for the corner card. */
  compact?: boolean;
};

export function ProfileFacts({
  className = "",
  stacked = false,
  compact = false,
}: ProfileFactsProps) {
  const labels = CONTENT.ui.profileFacts;

  const facts: { label: string; value: string; script?: boolean }[] = [
    { label: labels.name, value: CONTENT.profile.name, script: true },
    { label: labels.role, value: CONTENT.profile.role },
    { label: labels.location, value: CONTENT.profile.location },
    { label: labels.projects, value: String(CONTENT.profile.projectsShipped) },
  ];

  return (
    <dl
      className={`profile-facts${compact ? " is-compact" : ""}${stacked ? " is-stacked" : ""} ${className}`}
    >
      {facts.map((fact) => (
        <div key={fact.label} className="profile-fact-row">
          <dt className="profile-fact-label">{fact.label}</dt>
          <dd
            className={`profile-fact-value${fact.script ? " is-script" : ""}`}
          >
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type ProfileCardProps = {
  onOpenOptions: () => void;
  /** Touch layout: the avatar alone is the menu button. */
  compact?: boolean;
};

export function ProfileCard({
  onOpenOptions,
  compact = false,
}: ProfileCardProps) {
  if (compact) {
    return (
      <div className="profile-card-compact">
        <div
          role="button"
          tabIndex={0}
          aria-label={CONTENT.ui.profileFacts.openMenu}
          onClick={onOpenOptions}
          onKeyDown={(event) => {
            if (event.key !== "Enter" && event.key !== " ") return;
            event.preventDefault();
            onOpenOptions();
          }}
          className="glass profile-card-avatar-button"
        >
          <div className="profile-card-avatar-frame">
            <ProfileAvatar />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-card">
      <div className="glass profile-card-panel">
        <div className="profile-card-row">
          <div className="profile-card-avatar">
            <ProfileAvatar delayMs={1200} />
          </div>

          <ProfileFacts stacked compact className="profile-facts-card" />
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenOptions}
        className="glass-chip profile-card-menu"
      >
        <span>{CONTENT.ui.profileFacts.menuMobile}</span>
      </button>
    </div>
  );
}
