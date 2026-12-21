"use client";

import { useEffect, useState } from "react";
import { CONTENT } from "@/content/config";

const PROFILE_PHOTO = "/profile/me.webp";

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
    return <div className="h-full w-full animate-pulse bg-neutral-800" />;
  }

  return (
    <img
      src={PROFILE_PHOTO}
      alt={CONTENT.profile.name}
      loading="lazy"
      decoding="async"
      className="h-full w-full object-cover object-top grayscale"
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
  const row = stacked
    ? "space-y-0.5"
    : "flex items-baseline justify-between gap-2";

  const facts: { label: string; value: string; script?: boolean }[] = [
    { label: labels.name, value: CONTENT.profile.name, script: true },
    { label: labels.role, value: CONTENT.profile.role },
    { label: labels.location, value: CONTENT.profile.location },
    { label: labels.projects, value: String(CONTENT.profile.projectsShipped) },
  ];

  return (
    <dl className={`${compact ? "space-y-0.5" : "space-y-1.5"} ${className}`}>
      {facts.map((fact) => (
        <div key={fact.label} className={row}>
          <dt
            className={`uppercase tracking-[0.18em] text-white/40 ${
              compact ? "text-[0.55rem]" : "text-[0.75rem]"
            }`}
          >
            {fact.label}
          </dt>
          <dd
            className={`break-words text-white ${
              compact
                ? fact.script
                  ? "font-script text-sm leading-4"
                  : "font-mono text-[0.68rem] leading-4"
                : fact.script
                  ? "font-script text-lg"
                  : "font-mono text-sm leading-5"
            } ${stacked ? "" : "min-w-0 truncate text-right"}`}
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
      <div className="flex flex-col items-end gap-1">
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
          className="glass pointer-events-auto flex h-16 w-16 cursor-pointer touch-none items-center justify-center overflow-hidden rounded-lg p-1 transition hover:border-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95"
        >
          <div className="h-full w-full overflow-hidden rounded-md bg-black/80">
            <ProfileAvatar />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-end gap-1">
      <div className="glass w-fit rounded-md p-1.5">
        <div className="flex items-center gap-2">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-sm bg-black/80 sm:h-14 sm:w-14">
            <ProfileAvatar delayMs={1200} />
          </div>

          <ProfileFacts stacked compact className="min-w-0" />
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenOptions}
        className="glass-chip pointer-events-auto inline-flex min-h-8 items-center gap-1 rounded-md px-2 py-1 text-[0.68rem] font-medium uppercase tracking-[0.14em] text-white/75 transition hover:border-white hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <span>{CONTENT.ui.profileFacts.menuMobile}</span>
      </button>
    </div>
  );
}
