import SceneRoot from "@/scene/SceneRoot";
import { FullscreenOnTouch } from "@/components/FullscreenOnTouch";
import { PwaRegistration } from "@/components/PwaRegistration";
import { CONTENT } from "@/content/config";
import { getMusicTracks } from "@/content/music";
import { ROOMS, START_ROOM } from "@/content/rooms";

export default function Home() {
  const startRoom = ROOMS[START_ROOM];
  const musicTracks = getMusicTracks();

  return (
    <main className="app-shell">
      <h1 className="sr-only">{CONTENT.site.heading}</h1>

      {/* Static first paint: visible before the client canvas mounts. */}
      <div aria-hidden className="first-paint">
        <p className="first-paint-eyebrow">{startRoom.eyebrow}</p>
        <p className="first-paint-title">{startRoom.title}</p>
        <p className="first-paint-caption">{CONTENT.ui.shell.firstPaint}</p>
      </div>

      <SceneRoot musicTracks={musicTracks} />
      <FullscreenOnTouch />
      <PwaRegistration />
    </main>
  );
}
