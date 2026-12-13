# Flight Club — reborn

**Play: https://robou.github.io/flightclub_reborn/**

An arcade-style 3D gliding simulator, originally a Java applet by the late Dan Burton
(2001–2003), rewritten for the web with Next.js and React Three Fiber — same physics,
same AI, same white low-poly sky.

Fly cross-country from thermal to thermal: get under a cumulus, circle to climb to cloud
base, then glide on along the orange arrows and race nine other pilots round the task.
Paraglider, hang glider and sailplane share one flight model; only the polar changes.

| Key | Action |
| --- | --- |
| `y` | take off (restarts the race) |
| `←` `→` | turn (hold) — choose your wing before take-off |
| `space` | circle left at the slowest speed |
| `↑` `↓` | fly faster / slower |
| `1` … `7` | camera: me, others, plan, far out, task map, eagle eyes, stay there |
| `-` `+`, wheel | camera further / closer |
| drag | rotate the camera (try it while paused) |
| `p` `q` | pause, fast forward ×10 |
| `m` `h` | sound, help |

Touch screens get on-screen buttons.

### Flight Club 3.01 (2002) — ridge & flatlands

**Play: https://robou.github.io/flightclub_reborn/?v=3.01** (or the link top left)

The earlier game: race the gaggle 100 km north over flatlands, hills and mountains, following
the road. Hills give ridge lift — fly back and forth in front of them. Hang gliders only, as
in 2002; two jets buzz the gaggle. Keys: `y` take off, `z` `x` turn, `space` work the lift
(circle under a cloud, beat along a ridge), `a` normal/fast glide, `1`…`4` views, `p` `q`.

## Development

```bash
npm install
npm run dev        # http://localhost:3000
npm run simcheck   # run the simulation headless
npm run build      # static export in out/
```

Pushing to `main` deploys to GitHub Pages (`.github/workflows/pages.yml`, branch `gh-pages`).
Architecture and porting notes: [CLAUDE.md](./CLAUDE.md).

## Credits & licence

Flight Club © 2001–2003 Dan Burton; paraglider shapes and networking by Artem Nikulchev;
resurrected by Wingman4l7 (v3.02) and Tobias Bieniek (v3.01). The original source is released
under the GNU General Public License, and so is this port ([LICENSE](./LICENSE), GPL v2).
Java sources: https://github.com/Robou/flightclub2026 (v3.02) and
https://github.com/Turbo87/flight-club (v3.01, commit `1c740bb`).
