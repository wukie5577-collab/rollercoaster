# Crimson Comet

A steel rollercoaster you ride from the front seat, in a browser tab, built in three.js. The chain
clicks you up a 65 metre lift hill, the whole park opens out below, the train hangs at the top for a
moment and then goes down at 86 degrees. After that: a vertical loop, a corkscrew, airtime hills, a
dive past the trees and over the lake, a dark tunnel that bursts back into sunlight, and the brakes
into the station. Then it goes again. The coaster, the park, the crowd, the sky, the water, the sound
and the interface are all made in code. There are no image files, 3D models or audio recordings
behind any of it.

![Shots from the ride: the first drop, the loop, the corkscrew, the tunnel and the lake](media/reel.webp)

*Shots from the film, which `tools/record.mjs` draws frame by frame from the running build. Nothing
in it is composited and nothing is retouched.*

<p align="center">
  <a href="https://starknightt.github.io/rollercoaster/"><img src="https://img.shields.io/badge/ride_it-live-e5383b" alt="Ride it live"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-e5383b" alt="MIT license"></a>
  <a href="https://github.com/StarKnightt/rollercoaster/stargazers"><img src="https://img.shields.io/github/stars/StarKnightt/rollercoaster?style=flat&color=e5383b" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/prasenx"><img src="https://raw.githubusercontent.com/StarKnightt/StarKnightt/main/assets/support/bmc-button.png" alt="Buy me a coffee" height="44"></a>&nbsp;&nbsp;<a href="https://github.com/sponsors/StarKnightt"><img src="https://raw.githubusercontent.com/StarKnightt/StarKnightt/main/assets/support/github-sponsor.svg" alt="Sponsor on GitHub" height="44"></a>
</p>

**Ride it: https://starknightt.github.io/rollercoaster/**

Press **Ride it** for the front seat, or **Watch from the park** to see it from outside.

**Read the brief it was built from: [PROMPT.md](PROMPT.md).** Unedited. Three notes were added during
the build: new rules for cutting the film, one to keep the coaster steel because several of the
reference photos of drops show wooden ones, and, after the first draft clips, a call for a realism
pass on the crowd, clouds, trees, lawn, distance and train.

It uses WebGPU where the browser has it and falls back to WebGL2 where it does not. It was built and
measured on an RTX 4060. A loading screen stays up while the park is built: 13 to 18 seconds on a
first visit on that machine, most of it compiling shaders. Browsers hold sound until your first click
or tap.

## Running it locally

Open `index.html` in a current browser. It is a single self-contained file of about 1 MB that runs
straight from disk, with three.js bundled in.

To change it:

```
git clone https://github.com/StarKnightt/rollercoaster.git
cd rollercoaster
pnpm install
pnpm dev        # live development server
pnpm build      # rebuilds index.html
```

GitHub Pages serves the root `index.html`, so a change ships when the rebuilt file is pushed.

![The top of the lift hill from the front seat, the park spread out below](media/01-top-of-the-lift.webp)

## Controls

| Key or action | What it does |
|---|---|
| Click, then move the mouse | Look around from the front seat. **Esc** frees the mouse |
| Drag (mouse or finger) | Look around |
| **C** or the camera button | Front seat, or the cinematic cameras |
| **M** or the speaker button | Sound on and off |
| **F** or the corner button | Full screen |
| **R** or double click | Look straight ahead again |
| **Enter** or **Space** | Ride, from the start screen |

The two gauges show speed and height above the park. The bar along the top shows how far round the
lap you are.

| URL option | Effect |
|---|---|
| `cine` | Starts on the cinematic cameras |
| `hud=0` | No interface at all, and the ride starts by itself (for recording) |
| `h=0..1` | Time of day: 0 is bright afternoon (default), 1 is golden hour |
| `q=high` or `q=low` | Quality tier. Phones get `low` on their own |

## WebXR and the motion-in-depth dots

In a browser that can open an immersive VR session (the Quest browser, or desktop Chrome with a PC headset), the
start screen shows **Ride in VR**. The page then runs on the WebGL2 backend, which is what headset browsers support,
and in the session:

- the rider sits in the front seat; the headset owns the head, and the code-driven head dip, sway and wheel shake of
  the flat view are gone;
- the post-processing pass (lens barrel, motion blur, bloom, grade) is bypassed: it cannot draw to the XR framebuffer;
- the cinematic cameras are off; no cuts in a headset;
- the park's own use of render layers 1 and 2 is moved to 4 and 5, since three.js reserves 1 and 2 for the two eyes;
- headset browsers get the `xr` quality tier, built for a standalone headset: no sun shadows, a thin crowd, few park
  trees, no flowers, a sparse far woodland. It cuts the front-seat view from about 700 draw calls and 7 million
  triangles to about 160 and 1.8 million (measured in headless Chrome). `q=xrhigh` keeps shadows for a PC headset;
  `q=low` or `q=high` overrides;
- both eyes are drawn in one pass where the headset has `OVR_multiview2` (`mv=0` turns it off), with fixed foveation
  (`fov=0..1`, default 1) and an optional smaller eye buffer (`xrscale=0.5..1`).

The page also carries the motion-in-depth dot overlay from *Adaptation-Inspired Motion-in-Depth Stimulation for
Cybersickness Mitigation in Virtual Reality*, with the open parameters taken from the author's own WebXR study app.
100 grey spheres in a 40° forward cone ride with the front car, 3 to 8 m away, each 0.10 to 0.20° when generated
(±20 %), fading in and out over 3 s (sin²) with its own phase, and drawn on one of every three frames. Approaching
dots move toward the rider, receding dots away, both inside 3 to 8 m. Peripheral dots leave a central cone clear.

| URL option | Effect |
|---|---|
| `mid=off\|approach\|peripheral\|recede` | Dots during the ride (default `off`) |
| `pre=off\|none\|static\|approach\|recede` | Pre-adaptation on black before the ride, with a fixation cross; `none` is the cross alone |
| `pretime=20` | Seconds of pre-adaptation |
| `dotspeed=6` or `dotspeed=match` | Radial dot speed in m/s, or the train's own speed |
| `cone=40` `excl=20` `n=100` `rmin=3` `rmax=8` `amax=1` `gate=3` `light=0.75` `dark=0.30` | Stimulus parameters |
| `desk=15` | Dot enlargement on a flat screen; the headset always gets the paper's size |
| `fix=3` `fixdist=5.5` | Fixation cross size (degrees) and distance (m) |
| `speed=1` | Ride time scale, 0.25 to 1 |
| `fps=90` | Frame rate asked of the headset |
| `xr=0` / `xr=1` | Never use WebXR (keep WebGPU) / always take the WebXR path |

WebXR pages need https or localhost. On a Quest over USB: `pnpm preview`, then `adb reverse tcp:4173 tcp:4173` and
open `http://localhost:4173/?mid=peripheral` in the Quest browser.

The XR path was checked in headless Chrome with Meta's Immersive Web Emulation Runtime (a Quest 3 profile), **not on
a real headset**. Frame rate on a standalone headset is unmeasured.

## The cinematic cameras

Cinematic mode works like a film crew placed round the ride. It cuts between them by where the train
is, so that every cut has something about to happen in it.

| Where the train is | Camera |
|---|---|
| Station | Above the queue, then beside the curve as it rolls out |
| Lift hill | Craning up from the crowd, then bolted ahead of the front car looking back at the riders |
| The top and the drop | A drone at the summit, then faces in the crowd as it comes down at them |
| Loop and corkscrew | A long lens beside the loop, down in the grass as it screams out of it, a drone flying just ahead and looking back along the train, a platform beside the corkscrew |
| Airtime hills and the lake | Low by the track, a drone wheeling round, at water level, alongside the front car |
| Tunnel and home | Waiting at the tunnel mouth, the drone alongside again, then rising over the whole park as it brakes |

It also drops into the front seat for the best moments in between.

![The train going over the top of the vertical loop](media/02-vertical-loop.webp)

## What is in it

- **About 7,000 lines of JavaScript** across 47 files in `src/`, blank and comment lines aside.
- **The ride:** 1,226 m of red tubular track with a box spine and white tubular supports, a chain
  lift, and a train of four open cars with lap bars. Fifteen riders put their hands up around you,
  and your own hands are on the bar. About 92 seconds a lap, up to 123 km/h.
- **The park:** a lake with paddle boats and a fountain, a ferris wheel, a carousel, chair swings, a
  drop tower, teacups, a circus tent, food stands with striped awnings, flags and bunting, a formal
  garden, palms and shade trees, the entrance gate and car park.
- **The crowd:** up to 1,500 people walking, queuing, sitting, waving and looking up.
- **Beyond the fence:** woodland running into blue haze, fields, a village, a church, hot-air balloons
  and birds.

![The neon tunnel with daylight at the far end](media/03-tunnel.webp)

## How it works

### The track decides everything

The line is a list of control points turned into a smooth curve with banking, a corkscrew roll and a
loop. Speed along it comes from the height lost, less drag and friction, with the chain and the
brakes taking over where they should. The same numbers drive the camera shake, the riders' arms, the
screams and the wind.

### The front seat

A wide lens with a little barrel distortion, head movement from the g-forces, vibration from the
wheels, a nudge from each tooth of the lift chain, and motion blur from per-pixel velocity. In the
tunnel the exposure opens up, so the exit blows out and settles.

![Over the lake from the front seat](media/04-lake-dive.webp)

### Light, sky and water

One sun with four shadow cascades out to 400 m. The cumulus are a 3D noise volume, ray-marched into a
map once while loading and then sampled, so they cost almost nothing per frame. Distance haze and reflections use the same sky. The
lake has one planar mirror, depth colour, ripples and a sandy shore.

### Crowds and plants

People, riders, trees and flowers are instanced, with simpler models far away and per-frame culling
for the crowd. The people are posed in the vertex shader, and their walking cadence follows their
speed so their feet do not skate. Their clothes, faces and fabric folds are drawn in the fragment
shader. Near the camera, blades of grass grow out of the lawn in the same colours as the ground.

![The midway: umbrellas, balloons, the carousel and the ferris wheel](media/05-midway.webp)

### Sound without samples

Everything is synthesised with Web Audio as you ride: chain and ratchet clicks, wheel rumble and rail
joints, wind that rises with speed, brakes, the tunnel's echo, screams, crowd murmur, birds and an
original park waltz that fades in when you are near the ground. The recorder logs the ride frame by
frame and the same engine renders the matching soundtrack offline.

## Performance

One whole lap in each mode, live in headless Chromium at 1920×1080 on the high tier on an RTX 4060,
measured on 8 December 2026 with `node tools/frames.mjs`, starting after the loading screen. These are
times between frames, in milliseconds, and headless runs are not locked to a display's refresh rate.

| Mode and part | Frames | Median | 95th | 99th | Worst | Over 20 ms |
|---|---:|---:|---:|---:|---:|---:|
| Front seat, lift hill | 3,943 | 6.9 | 9.0 | 10.2 | 15.6 | 0 |
| Front seat, first drop | 1,098 | 7.7 | 11.2 | 12.6 | 16.4 | 0 |
| **Front seat, whole lap** | **14,591** | **7.0** | **10.5** | **12.2** | **20.8** | **1** |
| Cinematic, lift hill | 4,250 | 6.4 | 8.9 | 10.3 | 17.8 | 0 |
| Cinematic, first drop | 1,122 | 7.7 | 10.5 | 11.9 | 14.9 | 0 |
| **Cinematic, whole lap** | **13,718** | **7.4** | **11.9** | **13.8** | **18.0** | **0** |

The 99th percentile is inside the 16.7 ms that 60 fps allows. The laps peaked at 1,037 draw calls and
13.1 million triangles. They ran in the bright afternoon light, so golden hour is not covered by these
numbers.

On phones the `low` tier turns off the lake mirror, motion blur and bloom, thins the crowd and the
plants and renders fewer pixels. It was tested in emulated phone sizes on the desktop GPU, **not on a
real phone**.

![Golden hour over the whole park](media/06-golden-park.webp)

## What is not good enough yet

The check was my own: fixed views set beside the reference photos, not an independent critic.

- People are jointed figures built in code. Up close the faces are plain and the hands are mittens, so
  riders and bystanders still read as mannequins.
- The train is small against the structure, so wide outside views have less punch than the front
  seat.
- Leaves are cards. When a camera passes close to a tree they look large and flat.
- Past about half a kilometre each tree is a twenty-sided dome, and the village houses are plain
  boxes.
- Seen from straight above, the lake reads as flat teal.
- The park is more saturated than the photographs, on purpose, and the high wide views are lower in
  contrast than them because of the haze.
- The screams are synthesised and sound more like a choir than like people.
- A first visit loads for 13 to 18 seconds, mostly while the shaders compile one after another.
- The drone camera sometimes brushes past palm fronds on the way home.
- The WebGL2 fallback was tested only by hiding WebGPU in Chromium. Safari, Firefox and real phones
  are untested.

## The film

`pnpm video` records ten clips into `media/cinematic/`, frame by frame from the ride itself, with no
screen recording. Each picture is drawn at 2880×1620 and scaled to 1920×1080 while the ride advances
exactly 1/60 s, then encoded at 60 fps with NVENC, with the soundtrack rendered by the game's own
audio engine. `pnpm cut` joins nine of them into a short film: the first drop first, front seat and
outside alternating, the light going from afternoon to golden hour. The video files are not in the
repository.

## Tools

The capture and test tools drive the real build in Chromium and refuse to run on anything but an
NVIDIA GPU. They were written for Windows. Install their browser once with
`pnpm exec playwright install chromium`.

| Command | What it does |
|---|---|
| `pnpm check` | The [world-taste](https://github.com/StarKnightt/world-taste) check: fixed cameras, measured and set beside reference photos, in `.world-check/`. Set `WORLD_TASTE` to your copy of the skill folder; the photos are not in the repository |
| `node tools/frames.mjs` | Live frame times for a whole lap, front seat and cinematic |
| `pnpm perf` | Cost of single frames, CPU and GPU back to back |
| `node tools/play.mjs` | Plays it like a visitor on desktop and phone sizes, with and without WebGPU |
| `node tools/shot.mjs` | Screenshots of named views; fails on any page error |
| `pnpm video`, `pnpm cut` | The film. Needs ffmpeg with NVENC on the PATH |

## Layout

```
index.html      the built ride, one self-contained file
src/
  main.js       boot, frame loop, URL options
  world.js      puts the park together
  track/        layout, curve, rails, ties and supports
  ride/         speed and forces round the lap
  train/        cars, lap bars, riders, your hands
  park/         terrain, lake, plants, rides, stalls, crowd, station, tunnel, decoration
  render/       renderer, sky and clouds, sun and shadows, time of day, post-processing
  camera/       the front seat, fixed views and the cinematic director
  audio/        the synthesised soundtrack, live and offline
  ui/           start screen and controls
  core/         math, procedural textures and shapes, shared uniforms
tools/          capture, check, timing and film scripts
media/          the pictures on this page
```

## Zero assets

There is no `TextureLoader`, `GLTFLoader`, `RGBELoader`, `AudioLoader`, `fetch`, `XMLHttpRequest`,
`new Image` or `createImageBitmap` anywhere in `src/`. Textures are drawn on a canvas or computed in
shaders at load. The pictures in `media/` are output of the ride, not input to it.

## How it was built

Claude Sonnet 5.5 built it in Claude Code from the brief in [PROMPT.md](PROMPT.md), using the
[world-taste](https://github.com/StarKnightt/world-taste) skill for art direction. The direction was
a custom "summer park afternoon", with the dials at realism 8, density 9 and life 9.

## Credits

Built with [three.js](https://threejs.org) (MIT), Vite and Playwright.

The reference photos were used only as local visual targets while building. They are not part of the
ride, and `refs/` is not committed or shipped. All are from Wikimedia Commons (licence texts:
https://creativecommons.org/licenses/):

| Reference | Author | Licence |
|---|---|---|
| [On-ride view from the top of the lift hill, steel looping coaster behind, Racer 75, July 2001 - ThrillZing](https://commons.wikimedia.org/wiki/File:On-ride_view_from_the_top_of_the_lift_hill,_steel_looping_coaster_behind,_Racer_75,_July_2001_-_ThrillZing.jpg) | ThrillZing | CC BY 4.0 |
| [On-ride view down the twin tracks, water slides and a looping coaster beyond, Racer 75, July 2001 - ThrillZing](https://commons.wikimedia.org/wiki/File:On-ride_view_down_the_twin_tracks,_water_slides_and_a_looping_coaster_beyond,_Racer_75,_July_2001_-_ThrillZing.jpg) | ThrillZing | CC BY 4.0 |
| [The drop of the roller coaster Orion, at Kings Island](https://commons.wikimedia.org/wiki/File:The_drop_of_the_roller_coaster_Orion,_at_Kings_Island.png) | Airtime Thrills Raw Footage | CC BY 4.0 |
| [On-ride view from Twister descending into the tangled wooden structure, July 2003 - ThrillZing](https://commons.wikimedia.org/wiki/File:On-ride_view_from_Twister_descending_into_the_tangled_wooden_structure,_July_2003_-_ThrillZing.jpg) | ThrillZing | CC BY 4.0 |
| [Phantom's Revenge second drop](https://commons.wikimedia.org/wiki/File:Phantom%27s_Revenge_second_drop.jpg) | Larry Pieniazek, User:Lar , (primary) | CC BY 2.5 |
| [Phoenix riders with their hands up descending a hill, July 2003 - ThrillZing](https://commons.wikimedia.org/wiki/File:Phoenix_riders_with_their_hands_up_descending_a_hill,_July_2003_-_ThrillZing.jpg) | ThrillZing | CC BY 4.0 |
| [Viper's first drop 2010](https://commons.wikimedia.org/wiki/File:Viper%27s_first_drop_2010.jpg) | ttarasiuk | CC BY 2.0 |
| [Cedar Point aerial view of Raptor (3525)](https://commons.wikimedia.org/wiki/File:Cedar_Point_aerial_view_of_Raptor_%283525%29.jpg) | Gregory Varnum | CC BY-SA 3.0 |
| [Cedar Point aerial view of Raptor (3521)](https://commons.wikimedia.org/wiki/File:Cedar_Point_aerial_view_of_Raptor_%283521%29.jpg) | Gregory Varnum | CC BY-SA 3.0 |
| [Entry to Port Aventura - panoramio](https://commons.wikimedia.org/wiki/File:Entry_to_Port_Aventura_-_panoramio.jpg) | Andrei Dan Suciu | CC BY 3.0 |
| [Santa Cruz Beach by Boardwalk - panoramio](https://commons.wikimedia.org/wiki/File:Santa_Cruz_Beach_by_Boardwalk_-_panoramio.jpg) | photophat | CC BY 3.0 |
| [Walibi Belgium - Entrée du parc (10)](https://commons.wikimedia.org/wiki/File:Walibi_Belgium_-_Entr%C3%A9e_du_parc_%2810%29.jpg) | Jérémy-Günther-Heinz Jähnick | CC BY-SA 3.0 |
| [Yellow lift structure with red coaster track against blue sky, Top Thrill Dragster, September 2007 - ThrillZing](https://commons.wikimedia.org/wiki/File:Yellow_lift_structure_with_red_coaster_track_against_blue_sky,_Top_Thrill_Dragster,_September_2007_-_ThrillZing.jpg) | ThrillZing | CC BY 4.0 |
| [Millennium Force Lift Hill from the Frontier Trail - panoramio](https://commons.wikimedia.org/wiki/File:Millennium_Force_Lift_Hill_from_the_Frontier_Trail_-_panoramio.jpg) | Mr. Prawo Jazdy | CC BY-SA 3.0 |
| [Millennium Force (Lift, train, and trees) (cropped)](https://commons.wikimedia.org/wiki/File:Millennium_Force_%28Lift,_train,_and_trees%29_%28cropped%29.jpg) | Jeremy Thompson | CC BY 2.0 |
| [Millennium Force hills over the lagoon](https://commons.wikimedia.org/wiki/File:Millennium_Force_hills_over_the_lagoon.jpg) | Jeremy Thompson from United States of America | CC BY 2.0 |
| [Green steel coaster train cresting hill, purple supports, Chang, July 2002 - ThrillZing](https://commons.wikimedia.org/wiki/File:Green_steel_coaster_train_cresting_hill,_purple_supports,_Chang,_July_2002_-_ThrillZing.jpg) | ThrillZing | CC BY 4.0 |

## Licence

MIT. See [LICENSE](LICENSE).

Built by [Prasenjit Nayak](https://prasen.dev) ([@prasenx](https://x.com/prasenx)).
