---
name: ticket-ambiente-casa
description: >-
  Write the Linear ticket for modelling one more area of Mariano's house in
  the El hogar 3D app (repo marianoggf/cocina-3d), ready for another agent to
  build it. The photos, videos and marked measurements come from that area's
  folder in his Drive, under "Casa fotos por Mariano para projecto con claude"
  (Living, Entrada, Galería…). The whole-house plan comes from the repo. Checks
  that the folder has everything, reads every photo, the full video and the
  plan, works out how the area connects to what is already modelled, then files
  the ticket in the "El hogar" project and attaches the folder and the plan. Use
  on "/ticket-ambiente-casa <zona>", and on asks like "armá la tarea para la
  galería", "creá el ticket de la entrada como el del living" or "hacé lo mismo
  que con el living para <zona>". It writes the ticket only and never starts
  modelling.
---

# Ticket for one area of the house

El hogar is a Rails app wrapping a Three.js model of Mariano's house. The
kitchen was modelled first. Each new area gets one Linear ticket written so that
a fresh agent can build it with no other context, and build it well: the result
depends on the ticket.

**The reference ticket is
[MAR-96](https://linear.app/marianoggf/issue/MAR-96), the living room.** Read it
with `get_issue` before writing. Copy its structure, its depth and its tone, not
its facts.

Talk to Mariano in Rioplatense Spanish and keep the replies short. The ticket is
in Spanish too.

## What is where

| What | Where |
| --- | --- |
| Photos, videos, marked measurements | Drive folder "Casa fotos por Mariano para projecto con claude" (`1mA_JwmSI8am7YO89zOgNv1VZ3UKdzbFO`), one subfolder per area |
| Plan of the whole house | `~/Projects/personal/cocina-3d/docs/planos/plano-casa.jpg` (1703 × 2901), also [on GitHub](https://github.com/marianoggf/cocina-3d/blob/main/docs/planos/plano-casa.jpg) |
| The model | `~/Projects/personal/cocina-3d/public/cocina/src/`: `dims.js` holds every measurement and explains the coordinates |
| Tickets | Linear, team **Marian** (key MAR), project **El hogar** |

Don't use email as a source. If something is only in an email, ask Mariano to
put it in the Drive folder.

## 1. Find the area and check the folder

1. Find the area's subfolder:
   `search_files` with `parentId = '1mA_JwmSI8am7YO89zOgNv1VZ3UKdzbFO'`.
   If no folder clearly matches the area, ask which one.
2. List everything in the folder: `parentId = '<folder id>'`.
   - Follow `nextPageToken` until it runs out. The first page is often short.
   - Go into any subfolders.
3. Sort the files into four kinds:
   - **Marked measurements:** photos Mariano annotated, with descriptive names
     like `Altura paso living.jpg`.
   - **Raw laser photos:** the meter in hand.
   - **General photos:** taken with the phone, named `AAAAMMDD_HHMMSS.jpg`.
   - **Videos.**
4. If Mariano said what should be in the folder, compare and name what is
   missing. Name a photo by what it shows ("la vista general desde el sillón"),
   never by its number alone.

## 2. Read everything

Don't save tokens here. A detail missed now becomes a wrong wall later.

- **Every photo:** use `download_file_content`; images come back viewable.
- **Every video, complete.** Drive's connector refuses files over 10 MB.
  1. Download the file in Chrome with
     `https://drive.google.com/uc?export=download&id=<id>`, which saves it to
     `~/Downloads`. Use the `browser-access` skill to reach the browser.
  2. Extract frames at 1 to 2 fps:
     `ffmpeg -i <video> -vf "fps=1,scale=1000:-1" f%02d.jpg`.
  3. Read them in contact sheets, six to nine frames each:
     `magick montage … -tile 3x -geometry +3+3`.
  4. Note what each stretch of seconds shows.
- **The plan.**
  1. Crop the area and its neighbours with `magick -crop` and read them at a
     good scale.
  2. Take the scale from a known dimension, for example the kitchen's 5,70
     label, which spans about 475 px, or about 83 px per metre.
  3. Write down every dimension printed on the walls, the openings (P = puerta,
     V = ventana, PV = puerta ventana) and the room numbers.

### Measurements

- **Marked photos are fact.** Use Mariano's own label for what each one measures
  and cite the file. They override any interpretation, yours included.
- **Raw photos of the Einhell meter:**
  - The screen shows up to three readings. The bottom one is always the latest,
    and it measures what is in the background of that photo.
  - Pair it with the background. If there is no marked photo for it, say what
    you read and from which photo.
- **The plan is design intent.** Where it disagrees with the laser, the laser
  wins, as it did in the kitchen: 5,70 × 3,26 in the plan, 5,60 × 3,414 measured.
  Walls or partitions that appear only in the photos or the video are real.
  Build them as seen, and say so in the ticket.

## 3. Work out how it joins what exists

1. Read `dims.js`, `main.js` (`VIEWS`) and any modules for areas already built,
   such as `living.js`.
2. In Linear, list the issues in the El hogar project to see what is done or in
   progress. Check there is no ticket for this area yet, so you don't file a
   duplicate.
3. On the plan, trace the real path from this area to the modelled ones: which
   door, passage or opening, and on which wall.
   - Say it plainly in the ticket.
   - Never assume two rooms connect through the room in between. The living room
     joins the kitchen through a short passage, not through the hall.
4. Give approximate model coordinates for the area's walls and openings.
   - Measure them on the plan from an edge that is already modelled.
   - Give a tolerance, ±0,2 m.
   - Tell the agent to measure again before fixing them.
5. Note each opening's orientation for the sun. In the model, -z points
   southeast.

## 4. Write the ticket

Create it with `save_issue`:

- team `Marian`, project `El hogar`
- assignee `me`, state `Todo`, priority High
- title `Modelar <área> tal cual está, conectado a <lo que ya existe>`
- `links`: the Drive folder ("Fotos y video de <área> (Drive)") and the plan
  ("Plano de la casa (repo)")

Use the sections of MAR-96, in this order:

1. **Intro.**
   - What gets added, and the area's numbers on the plan.
   - The default scope: the space as it is today, with no new functionality.
     Fixed curtains, no selector, unless Mariano asked for more.
   - An `> [!IMPORTANT]` callout: the result matters more than the cost, so the
     agent should not save tokens or time, should look at every source and should
     correct until the model looks like the photos.
2. **Cómo se conecta.** The path found in step 3.
3. **Qué incluir.**
   - Architecture: walls, floor, ceiling, every opening and its material.
   - Fixed textiles.
   - Each piece of furniture, with its material, colour and position relative to
     walls and windows.
   - Decoration.
   - Appliances, switches and lights.
   - What shows outside, as a simple backdrop.
   - The new views, at least one per space, and a top view of the whole house.
4. **Qué dejar afuera.**
   - Always: pets, loose items (laptops, cables, remotes, papers, bags, pet
     bowls), and anything temporary.
   - Neighbouring rooms appear only as walls and doors.
5. **Fuentes.**
   - The folder, linked, grouped by kind, with times or names and what each
     group shows.
   - The plan in the repo.
   - What each stretch of the video shows.
6. **Medidas.**
   - Plan dimensions, wall by wall.
   - Laser heights, each with its marked file.
   - The rule for reading the meter.
   - What has to be estimated, and how: by proportion, against measured heights
     and tile size.
   - Where the plan and the photos disagree, and which one wins.
7. **Listo cuando.**
   - Each new view looks like a photo or a video frame taken from the same point.
   - The areas already built still work and look the same.
   - The "baja" quality setting stays smooth.
8. **Agent notes**, in a `>>> Agent notes` collapsible:
   - effort first: don't save tokens, and record the decisions taken;
   - repo and how to run it: `bin/dev`, the developer sign-in, `bin/rails test`,
     `RBENV_VERSION`;
   - the ticket's own branch, never main, and no deploy, push or PR unless
     Mariano asks;
   - where each thing goes: `dims.js` with the source of each measurement, one
     module for the area, `VIEWS`;
   - the coordinates;
   - what not to break: the lights, the curtain light, `frost.js`, on-demand
     rendering, existing views;
   - performance: instance anything repeated;
   - how to get each source, with folder id and file ids;
   - the suggested order: sources, architecture, windows and light, furniture,
     views;
   - checking with headless screenshots placed side by side with the photos;
   - a final comment on the ticket with those comparisons and the estimated
     measurements.

Mark something "a confirmar" only when no source settles it.

## 5. Review it before replying

Go through the ticket against the sources once more, claim by claim:

- each connection against the plan;
- each piece of furniture and its position against the photos and the video;
- each measurement against its file.

Fix what doesn't hold. This pass caught three wrong facts in MAR-96: the kitchen
connection, which opening a height belonged to, and how many leaves the sliding
door had.

## Reply

Keep it short, in Spanish:

- the ticket, linked;
- anything missing from the Drive folder;
- open doubts;
- which measurements would improve the result if Mariano took them.

End by saying the modelling hasn't started.

## Never

- Start modelling, branch, commit or deploy: this skill only writes the ticket.
- Change anything in Drive: read only.
- Write Mariano's email or any personal data into the ticket or the repo.
