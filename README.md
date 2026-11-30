<!-- Classification: PUBLIC -->
# Harbor

A portfolio you can sail. The site opens straight into a procedural 3D terraced island built with Three.js, where every featured project is an interactive place to visit — paired with a thin overlay menu, autopilot sailing, and an automatic HTML fallback when JavaScript or WebGL is unavailable.

**Live:** https://andresudi.github.io/harbor/

![Harbor: a dense terraced coastal island of painted plank houses, red-and-white lighthouse, candi bentar summit gate, rock arch, and a red-sailed jung in the bay](.github/preview-island.png)

## What is in it

- **Direct 3D island entry with thin overlay:** Opens into the 3D harbor with always-reachable LinkedIn and GitHub links, an **About / Projects / Contact** menu (autopilot sails the boat around the island to each destination), and a static HTML fallback when JavaScript or WebGL is unavailable.
- **Living coast:** Graded shallow-to-deep water with soft shadows and adaptive quality tiers (`high` with GTAO + tilt-shift + FXAA; `low` with vertex-baked contact shade), circling gulls, moored rowboats, a western outrigger fisherman who waves when you ring the boat bell, and an eastern silver fish school that splits as you approach the rock arch.
- **7 interactive projects across 5 island destinations:**

| Category | Project | Destination & interaction | Source / Demo |
| --- | --- | --- | --- |
| Developer Tools | **Repo Q&A MCP** | Workshop — ask the radio which service consumes an event, watch the pulse trace across miniature servers, and open the **Why I built this** sketchbook | [GitHub](https://github.com/andresudi/repo-qa-mcp) |
| Developer Tools | **MySQL MCP Go** | Workshop dock — run a read-only query in the **Cargo ledger** to highlight waiting crate `C-07` vs loaded crate `C-12` | [GitHub](https://github.com/andresudi/mysql-mcp-go) |
| 3D & Apps | **Palembang 3D** | Ampera pier — pull the lever / tap **Raise the span** to lift the miniature Ampera Bridge and let a pinisi sail through | [Live demo](https://andresudi.github.io/palembang-3d/) · [GitHub](https://github.com/andresudi/palembang-3d) |
| 3D & Apps | **Wilwatikta** | Summit gate — light the oil lamps and step through the red-brick *candi bentar* into a miniature Majapahit courtyard | [GitHub](https://github.com/andresudi/wilwatikta) |
| 3D & Apps | **Yoga Fieldbook** | Andre’s terrace — rotate a wooden *Warrior II* figure on its turntable and open the pose library | [Live demo](https://yoga-fieldbook.netlify.app/poses) · [GitHub](https://github.com/andresudi/your-practice) |
| Blockchain | **Voting Smart Contract** | Lighthouse cape — cast a vote in a simulated contract ballot box; the first vote locks the address and blocks a second vote | [GitHub](https://github.com/andresudi/Voting-Smart-Contract) |
| Blockchain | **DIndieMusicStreaming** | Lighthouse cape — pay 10 tokens into a simulated jukebox chute that splits 90% to the Artist jar and 10% to the Platform jar | [GitHub](https://github.com/andresudi/DIndieMusicStreaming) |

All interactive demos run locally in the browser with example data (made-up services in the radio trace, read-only cargo records, and simulated smart contracts with no wallet connection).

## Controls

| | |
| --- | --- |
| Phone | Touch the water, slide and hold to steer; lift to stop. Tap **Ring bell** to greet the western fisherman. |
| Desktop | Drag and hold, or use WASD / arrow keys. Press `B` or click **Ring bell**. |
| At any dock | Select a dock action button, or press `Enter` for the primary action. |
| Quick jump | Use **About**, **Projects**, or **Contact** in the bottom bar to sail automatically (any touch or key cancels autopilot). |

The entire journey works with a keyboard alone, respects `prefers-reduced-motion` (instant jumps, calm water/clouds, static bell/wave states, and immediate demo outcomes), and serves every profile link and project without JavaScript.

## Run it

Needs Node 20.19+ or 22.12+ (`.nvmrc` pins 24.22.1).

```bash
npm install
npm run dev        # http://localhost:5173
```

To try the production bundle on a phone on the same Wi-Fi, open the `Network:` address printed by Vite:

```bash
npm run build
npx vite preview --host
```

Query flags for inspection:
- `?stats=1` shows load time, frame rate, and active quality tier.
- `?quality=low` or `?quality=high` forces the rendering tier.

## Tests

```bash
npm test           # Vitest unit tests for pure game, autopilot, coastal life, bell & exhibit rules
npm run test:e2e   # Builds and runs Playwright E2E across desktop Chromium, phone Chromium, and iPhone WebKit
```

## How it is put together

```text
src/
├── game/          # Pure rules with no Three.js: island layout, autopilot, boat, input, journey, catalog, coastalLife, bell, contracts, exhibits/
├── world/         # Draws what game/ decides: renderer & exhibit registry, camera rig, boatMesh, workshopScene, island/, exhibits/
├── ui/            # HTML over the canvas: thin overlay, 7-project menu, dock controls, machine labels, modal dialogs
└── main.js        # Owns the journey state, autopilot coordination, and the 3D world's lifetime
```

All 3D geometry is built procedurally in code from Three.js primitives (with small runtime canvas textures where needed) — there are no external model, texture, font, or audio files. `prototype/index.html` is the earlier 2D prototype kept as a steering feel reference.
