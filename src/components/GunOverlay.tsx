"use client";

type GunOverlayProps = {
  shotPulse: number;
  coarsePointer: boolean;
  disabled: boolean;
  onFire: () => void;
};

export function GunOverlay({
  shotPulse,
  coarsePointer,
  disabled,
  onFire,
}: GunOverlayProps) {
  return (
    <div
      className={`pointer-events-none absolute z-30 ${
        coarsePointer ? "bottom-40 right-4" : "bottom-4 right-[21rem]"
      }`}
    >
      <div
        key={shotPulse}
        className={`relative origin-bottom-right ${
          shotPulse > 0 ? "gun-recoil" : ""
        }`}
      >
        <svg
          viewBox="0 0 160 110"
          aria-hidden
          className={`drop-shadow-[0_8px_10px_rgba(0,0,0,0.45)] ${
            coarsePointer ? "h-16 w-24" : "h-24 w-36"
          }`}
        >
          <g
            fill="#f4f1ea"
            stroke="#111111"
            strokeWidth="4"
            strokeLinejoin="round"
          >
            <path d="M18 34h104v22H82l-8 12H50l6-12H18z" />
            <path d="M38 68h28l-8 32H30z" />
            <path d="M70 56h16l4 18H74z" />
            <path d="M122 40h18v8h-18z" />
          </g>
          <rect x="30" y="41" width="48" height="7" fill="#bdb9b0" />
          <rect x="104" y="46" width="22" height="4" fill="#111111" />
        </svg>
        {shotPulse > 0 ? (
          <span
            key={`flash-${shotPulse}`}
            aria-hidden
            className="muzzle-flash absolute right-0 top-3 block h-7 w-7 rounded-full bg-white"
          />
        ) : null}
      </div>

      {coarsePointer ? (
        <button
          type="button"
          disabled={disabled}
          aria-label="Fire"
          onPointerDown={(event) => {
            event.preventDefault();
            onFire();
          }}
          className="pointer-events-auto mt-2 flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/70 bg-black/55 text-[0.6rem] font-bold uppercase tracking-[0.18em] text-white backdrop-blur transition active:scale-95 disabled:opacity-40"
        >
          Fire
        </button>
      ) : null}
    </div>
  );
}
