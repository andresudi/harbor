<!-- Classification: PUBLIC -->
# Harbor

A portfolio you can sail. The page opens as a plain profile; **Set sail** loads a small 3D harbor where each featured project is a place to visit.

**Live:** https://andresudi.github.io/harbor/

![The harbor from the starting position: a boat, a lit workshop on an islet, a house and a bridge across the water](.github/preview.png)

## What is in it

- A profile page in static HTML. Profile, projects, contact and social links work without JavaScript, while the harbor is loading, and if it fails to load.
- A harbor to sail freely, with a camera that follows the boat and never turns.
- One playable project so far: the workshop for [Repo Q&A MCP](https://github.com/andresudi/repo-qa-mcp). A radio asks which service receives an event, a pulse travels a cable between miniature servers, and a panel explains the project. The services in that scene are made up.

## Controls

| | |
| --- | --- |
| Phone | Touch the water, slide and hold to steer. Lift to stop. |
| Desktop | Drag and hold, or use WASD or the arrow keys. |
| At the pier | **Enter workshop**, or press Enter. |
| In the workshop | Tap the scene or press Enter to ask the radio. |

The whole journey can be completed with a keyboard alone, and it respects `prefers-reduced-motion`.

## Run it

Needs Node 20.19+ or 22.12+ (`.nvmrc` pins 24.22.1).

```bash
npm install
npm run dev        # http://localhost:5173
```

To try it on a phone on the same Wi-Fi, serve the production build and open the `Network:` address it prints:

```bash
npm run build
npx vite preview --host
```

Add `?stats=1` to the address to see the load time and frame rate.

## Tests

```bash
npm test           # unit tests for the game rules
npm run test:e2e   # builds, then runs the browser tests in headless Chromium
```

## How it is put together

```text
src/
├── game/     # the rules, with no Three.js: harbor layout, steering, boat movement, journey state, the radio script
├── world/    # draws what game/ decides: renderer and loop, scenery, workshop desk, camera
├── ui/       # HTML over the canvas: buttons, captions, name tags, the project dialog
└── main.js   # owns the journey state and the 3D world's lifetime
```

Three.js is downloaded only when **Set sail** is pressed, so the profile page stays light and a 3D failure cannot take the links down. Everything the visitor reads or presses is HTML laid over the canvas. All geometry is built in code from Three.js primitives; there are no model or texture files.

`prototype/index.html` is the earlier 2D prototype, kept as the reference for how steering should feel.
