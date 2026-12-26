import panoramaSmall from "../assets/routes/panorama-small.webp";
import panorama from "../assets/routes/panorama.webp";
import { type Route, ROUTES } from "../guide";
import { Icon } from "./Icon";

// The landscape of the three starting points: the island on the left, the crossroads in the
// middle and the hill on the right. It is one picture (web/src/assets/routes/, see the README
// there). Where each place is in the picture is written in styles.css, under these names.
// On a screen that is wide enough, not very low, and at least as wide as it is high, the
// landscape fills the screen (see "The film" in styles.css). Narrower, the three choices no
// longer fit next to each other. Lower (a phone on its side), the choices would cover the
// walkers. Higher than wide, most of the screen under the picture would stay empty.
export const FILM_SCREEN = "(min-width: 48rem) and (min-height: 34rem) and (min-aspect-ratio: 1/1)";

const PLACE_NAMES: Record<Route, string> = {
  island: "island",
  land: "land",
  on_track: "on-track",
};

// The whole landscape, with a name tag at each of the three places. A click on a place picks
// that starting point. The sun then moves along the sky to that place and lights it, and the
// picture moves a little towards it (styles.css, "The sun").
// The choice itself is made with the three radio buttons under the
// picture (screens/Start.tsx), which say in words what each place means. So the picture is an
// extra way to choose for people who use a mouse or a finger, and screen readers skip it.
export function RoutePanorama({
  chosen,
  names,
  onChoose,
}: {
  chosen: Route | null;
  names: Record<Route, string>;
  onChoose: (route: Route) => void;
}) {
  return (
    <div className={chosen ? `panorama chosen ${PLACE_NAMES[chosen]}` : "panorama"} aria-hidden="true">
      {/* The picture, the shade and the name tags move together when a place is chosen. */}
      <div className="panorama-view">
        <img src={panorama} srcSet={`${panoramaSmall} 1000w, ${panorama} 2000w`} sizes={`${FILM_SCREEN} 130vw, (min-width: 48rem) 60rem, 100vw`} alt="" decoding="async" />
        <span className="panorama-sky">
          <span className="sun-glow" />
        </span>
        {/* The light of the sun on the land. Once a place is chosen, the rest gets a little darker. */}
        <span className="panorama-light" />
        <span className="panorama-shade" />
        {ROUTES.map((route) => (
          <span key={route} className={route === chosen ? `place ${PLACE_NAMES[route]} selected` : `place ${PLACE_NAMES[route]}`} onClick={() => onChoose(route)}>
            <span className="place-label">
              {route === chosen && <Icon name="check" />}
              {names[route]}
            </span>
          </span>
        ))}
      </div>
      {/* The sun has a layer of its own, so nothing that makes the picture darker lies over it. */}
      <div className="panorama-view panorama-sky">
        <span className="sun" />
      </div>
    </div>
  );
}

// One place from the landscape as a small round picture, with the sun above it, for the profile.
export function RoutePicture({ route }: { route: Route }) {
  return (
    <span className={`route-picture ${PLACE_NAMES[route]}`} aria-hidden="true">
      <span className="route-picture-view">
        <img src={panoramaSmall} alt="" decoding="async" />
        <span className="panorama-sky">
          <span className="sun-glow" />
          <span className="sun" />
        </span>
      </span>
    </span>
  );
}
