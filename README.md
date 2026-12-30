# Cave Explorer Shader

Dive into an endless subterranean world with this Cave Explorer shader.

![Opening frame](images/screen.png)

## Usage

Extract the folder and open **index.html** in desktop Chrome or Edge with WebGL 2 and hardware acceleration enabled. The app runs offline. No build step or server is required.

## Video Sample

Smooth, anti-aliased rendering of the cave shader over a 6-second clip.

https://github.com/user-attachments/assets/dcbfb30a-1322-4941-b039-b028a09f28a8

## First shot

The app opens in **Cinematic** at 14 seconds with **Torch · rear**, **720 × 720** square framing, seed 43 and route offset 0. Both the preview and the export default to Cinematic. The output selector uses the short edge. You can also select a vertical or landscape frame. The starting frame sharpens over eight samples while paused. Wait for **8/8 spp**, then use Save PNG for a still or Play to follow the explorer.

For the two ten-second camera moves, keep Cinematic selected in the top bar. Choose **Torch · rear** for the approach from behind, or **Torch · front** for the arc towards the side. Press **14 s** before playing or exporting each shot. The camera eases back to a wider view after the close-up. Endless walk keeps a steady following distance.

The **Still · 65:118** shape with 1040 × 1888 output matches the earlier stills. Fine and Ultra increase the export to 16 and 32 samples respectively. They are computationally expensive. If the controls respond slowly, lower Preview to High or Draft. Preview resolution and export resolution are separate.

## Character and terrain in V6

At **14 s**, choose **Portrait** under View for a close look at the eyes, hands and fabric. Use the wheel to zoom, or drag slightly to examine a three-quarter view. Choose **Torch · front** for the full outfit and flame. Restore the starting composition with Reset.

The face uses millimetre-scale cross sections, a sculpted nose and orbital region, separate curved eyelid surfaces, individual lashes and brows, layered lips and a procedural iris. The hair has tapered flyaways and interpolated strand directions. The gathered blouse has a turned neckline, cuffs, and a filtered weave. The leather straps have stitched edges. Separate hand poses follow the torch and the free wrist.

**Fine bump** under Geology controls chipped edges and erosion without rebuilding the terrain. At zero, the older, broad mineral grain is still visible. **Rock relief** changes the geometry as well. Try **Cavern only** and tilt down a little to see the banks and wet sediment.

## Light and material controls

- **Ambient occlusion** adjusts contact shading beneath the hem, around stones, between folds and in crevices. Set it to zero to disable the screen-space horizon pass contribution. Procedural cavity tints and the ground contact shadow remain.
- **Skin scattering** and **Rock scattering** scale the light integrated below each surface and its local diffusion. Try low values for sharper surface contrast and higher values for softer translucent edges.
- **Wetness** sets the thin water film on stone. **Reflections** adjusts the secondary reflected light. The stream and pools are separate geometry.
- **Mist density** controls volumetric extinction and scattering. Torch power, cold light, rim light and exposure affect the balance between nearby surfaces and the deeper passages.

## Explore

- To see the seated opening and the transition to walking, set View to Cinematic and rewind.
- **Endless walk** starts behind the explorer. **Cavern only** removes the figure and flame and moves an invisible warm light with the camera. Set Torch power to zero for a cool-only view.
- Use Landmark for a particular chamber, or change World seed under Geology to generate a new route. Drag to rotate the camera, scroll to zoom, and double-click to reset the view.
- Space toggles playback. The arrow keys step one output frame. H toggles the controls.
- When paused, automatic refinement uses 4, 8 or 12 samples in High, Cinematic and Ultra previews. Draft uses one sample. Playback uses a single sample per frame at up to Cinematic quality. Choose Draft for slower hardware.

## Movie export

Render movie starts at the current playhead by default. The initial duration is ten seconds. Select At 0 seconds to include the opening. The movie is silent. The app uses WebCodecs with H.264 MP4 or VP9/VP8 WebM according to browser support. Try one second at 360 or 540 first. Keep the tab visible. The movie is held in memory until download. Escape or Cancel stops the job.

The aperture is a radius in metres. Set it to zero for a pinhole camera. A zero focus distance follows the subject automatically. Lens sampling and half-frame motion blur require multiple samples. Quick, High, Cinematic, Fine and Ultra use 1, 4, 8, 16 and 32 samples respectively. Export is rendered at the selected pixel dimensions, independently of preview resolution.

## Optional batch renderer

**render.py** drives the same JavaScript and GLSL in headless Chromium and saves lossless PNG frames. It uses the same geometry and material definitions as the app. Only this option requires Python and Playwright.

For macOS, open Terminal in the extracted project folder. Install the browser tools once.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install playwright
.venv/bin/python -m playwright install chromium
```

To render the four preview angles, run

```sh
.venv/bin/python render.py --camera hero --time 14 --samples 4
.venv/bin/python render.py --camera back --time 14 --samples 4
.venv/bin/python render.py --camera portrait --time 14 --samples 4
.venv/bin/python render.py --mode cave --camera film --time 1 --size 720x720 --samples 2
```

For a one-second sequence of individually numbered frames, run

```sh
.venv/bin/python render.py --mode walk --camera back --time 0 --frames 24 --fps 24 --size 360x640 --quality 1 --samples 4 --shutter 0.5 --output walking
```

Choose a fresh output directory for each shot. Use --resume only when continuing a render with the same settings. Use --browser with a local Chromium executable or --software for a slow fallback. The --quality setting selects the lighting pass independently from --samples. Levels 0 through 3 use 14, 32, 64 and 96 mist steps and 256, 448, 768 and 1024 pixels per torch shadow face.

## How it works

All scene geometry, surface textures and motion are generated from equations and seeded noise. The app loads no models, images, precomputed frames or neural weights. The offline runtime libraries in vendor are Three.js r147 and MP4 and WebM muxers from the supplied V3 package.

- **geology.js** streams five 16 m sectors with a continuous eroded floor, bridges, scree, water, calcite curtains and dripstone clusters. A warped distance field forms rounded fissures. Cubic interpolation smooths the loose stones and their silhouettes. Gravel density follows sediment deposits.
- **sculpt.js** evaluates bounded signed distance fields for the lower walls, the transition to the floor, and both hands. Smooth unions join tilted strata and rounded stones. Smooth subtraction cuts undercuts. A surface nets pass extracts indexed triangles when a sector loads. Hand meshes are extracted once, then transformed as the character moves. The large vault and the central floor retain their continuous parametric surfaces.
- **mineral.js** builds two periodic 3D relief fields with elevation and signed gradients. A mipmapped cellular field adds chipped edges, silt and broken specular highlights to the broader mineral grain.
- **explorer.js** builds a figure from lofted cross sections, subdivided eyelid and lip surfaces, layered hair ribbons, gathered sleeves, a doubled hem, transformed hand sculpts, leather straps and a wrapped torch.
- **engine.js** handles streaming, camera motion, lens jitter, cube shadows, a mirrored camera clipped against the local floor, depth prepass, particles and linear sample accumulation.
- **shaders.js** implements the material, shadow, fog, flame, contact shading, reflection and tone mapping passes. Draft skips the mirrored camera. The volumetric passes integrate mist and flame along the camera ray. The scene uses rasterized triangles for visible surfaces. A separate ray march starts at nearby skin and mineral surfaces and samples below it along a refracted direction. It estimates the path to the torch using the cube depth map and applies wavelength-dependent extinction. Skin, calcite and denser stone use distinct penetration depths. A material-aware screen-space filter approximates lateral diffusion. Ambient occlusion samples the horizon at multiple distances and rejects depth discontinuities when reconstructing normals.
- **studio.js** handles the controls, progressive preview, still capture and movie encoding.

This is a procedural interpretation of the references. The figure has a simplified rig and the face retains a sculpted appearance in close-up. Fingers, garments and hair can intersect during movement. Single scattering, indirect light and calcite transmission are approximations. A shadow map cannot resolve every internal layer, especially when a separate object blocks the light. Screen-space effects miss geometry outside the frame. Water combines a local reflection plane with ripples and screen-space traces. Fine glints can shimmer in motion. The camera follows a guided path and extreme orbit angles can pass through rock.

## Tests

Run `node tests/geometry.cjs` from this directory. The test checks finite vertices and valid indices at 15 poses, checks hand and bank geometry, checks the heights on either side of sector boundaries, verifies repeatable generation, and samples all five profile families over 100 sectors. No Node packages are required.

With the Playwright environment installed, run `.venv/bin/python tests/lighting.py` to validate the defaults and compare a fixed portrait with each scattering, occlusion and fine bump slider set to zero in turn. The test compares canvas pixels and checks for browser errors. Use --software for a software WebGL run.

Run `.venv/bin/python tests/export.py` with a WebCodecs-capable browser to check all five frame shapes, the camera reset, square PNG download and short movie export. The test uses a temporary output directory.
