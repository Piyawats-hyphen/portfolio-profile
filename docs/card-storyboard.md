# UNFOLD, option A: the resume is a pop-up card

Working notes for the redesign on branch `redesign/unfold`. Local only, nothing pushed.

## The rule

Nothing appears out of nowhere. Every piece is cut from the resume, every motion has a cause you can see,
and the camera never cuts or fades.

## How the card works (origamic architecture, one sheet, 90 degrees)

- The A4 resume (210 x 297 mm) has one main crease across the middle (148.5 mm from the top).
  The top half becomes the **wall**, the bottom half stays on the desk as the **floor**.
- Each building is a strip of the sheet, cut free on its two long sides, that crosses the crease.
  It has three folds: floor fold, front-top fold, top-wall fold. When the wall stands at 90 degrees,
  the strip forms a box: a front face (parallel to the wall) and a top face (parallel to the floor).
- Box of depth `D` and front height `Hb`: in the flat sheet, with `s` = distance from the crease
  (positive towards the viewer), the floor fold is at `s = D`, the front-top fold at `s = D - Hb`,
  the top-wall fold at `s = -Hb`.
- Any point of the standing card at height `y` and depth `z` comes from the flat sheet at `s = z - y`.
- For a wall angle `a` (0 = flat, 90 = standing), the whole card is one shear of the standing shape:
  `Y = y * sin(a)`, `Z = z - y * cos(a)`. Every face moves rigidly, so this is real paper physics.
- The shape above the box (roof, tower, chimney, globe) stays in the plane of the front face.
  It is cut free from the top face except along its base. Rules that keep it buildable:
  its height `e <= D` (so it never cuts into the wall), and its base is narrower than the box,
  so the front face stays hinged to the top face at the sides.
- The project name is printed on the part of the strip that becomes the front face, upright,
  so it stands up as the building's sign. No letters fly anywhere.

## Layout of the flat resume (mm from the top-left corner)

Wall half (0 to 148.5):
- 13.5 RESUME, location
- 31 name, 40 title, 46.5 company, 50.5 rule
- 57.5 to 68 intro (3 lines)
- 76 to 93 the four proof numbers
- 97 rule, 104 SELECTED WORK
- 108 to 148.5 the upper parts of the six building strips

Floor half (148.5 to 297):
- 148.5 to 178.5 the lower parts of the six fronts; ground line at 178.5 (every building has D = 30)
- about 187 the dotted route; the guide figure printed at its left end
- 196 to 240 MORE WORK: an ink river and the 11 other projects as small numbered houses
- 246 to 276 SKILLS
- 287 contact

Six buildings, left to right (width x box height x roof height, mm):
thoth 24 x 34 x 28, twin 30 x 24 x 26, radar 24 x 18 x 25, sysight 26 x 28 x 10,
helpdesk 22 x 26 x 18, modernize 28 x 26 x 16.

## Storyboard

The opening is a cut film timed to the music (`src/card/score.js`, `src/card/shots.js`). Once the
resume has printed, a start page covers the screen: "Click to start" in large type, a reminder to
turn on the sound and turn up the volume, and a note that the volume can be turned down at the top
right. The whole page is the button. The click starts the music, and the music is the
clock. Times are music time. Black bars close in to 2.39:1 for the film and open again after it.

| Beat | Time | What you see | Why it is believable |
|---|---|---|---|
| 0 Desk | before the click | Lamp clicks on. The resume slides into the light and prints line by line (this is the loading bar). Then the start page fades in over it. | Same as now. |
| 0 Lights down | 0 to 0.7 s | The room goes dark; black until the first sound. | A cinema before the film. |
| 1 Cuts | 0.7 to 3.5 s | Aerial: the camera comes down over the card, banking, as a glint runs along the knife cuts. | The cuts were always there, the light shows them. |
| 2 Fold-up | 2.4 to 6.2 s | Close on the guide, still printed flat, with his flagship rising behind him (3.5 s); low in front of IT Helpdesk as it rises (4.9 s); a fast push at the crease (5.6 s); street level looking up as the wall slams upright on the impact (6.2 s), with a shake and a flash. | One linked mechanism: the wall drives every box. Holes stay where the strips left the floor and wall. |
| 3 Sunset | 6.2 to 11.9 s | Close on the Thoth AI platform sign as the lamp's light slides off it (7.0 s); the radar globe from below (8.4 s); a banking flight along the rooftops (9.1 s). The lamp arrives behind the card on the hit at 11.9 s: the wall glows and the watermark sun lights up. The glow follows the lamp's real position. | Paper is translucent; a watermark is thinner paper, so it glows when lit from behind. |
| 4 Guide | 11.2 to 14.7 s | At the guide's feet: he peels up off the floor and is upright on the 11.9 s hit, dark against the lit paper. The lights come up (13.3 s). | It was cut from the sheet; its outline stays as a hole. |
| 4 Title | 14.7 to 20.3 s | He turns to face along his street (14.7 s); over his shoulder down the street through the riser (16.1 s); on the heaviest hit (17.5 s) high and wide over the whole city, with the name and job from data.js as a title. | |
| 5 Walk | the visitor's pace | "Scroll to continue" (on phones "Swipe up to continue"): first big in the middle of the screen with a rolling mouse wheel (a sliding fingertip on phones) for 3.5 s, then a smaller cue stays until the visitor moves; moving on ends both. Each scroll walks the guide to the next of the six buildings; a paper note beside it gives the name, summary, role, period, facts and a photo from data.js, with "Read the full story". A rail on the right jumps to any stop. Arrow keys, Page keys and swipes work too. | Jointed paper puppet rocking from foot to foot; it was cut from the sheet, so its hole stays at the start. |
| 6 Ride (later) | | A paper boat on the ink river past the 11 houses of MORE WORK. | |
| 7 Fly (later) | | A paper crane carries the guide over SKILLS to the contact block. | |
| 8 Everything | the last scroll | The camera pulls back until the whole card fits. The 11 houses of MORE WORK spring up off the river bank one after another, left to right, and stay up: they were cut out like the guide, and standing up says "click me". Hover shows the name of any building or house; click opens its full story. A contact card (photo, name, job, email, phone, LinkedIn, place, all from data.js) comes in beside the card, with "Read the whole resume" and the PDF. | Each house was cut from the sheet along its outline; its hole stays in the floor. |
| 9 Reader | on a click | Clicking the paper at the last stop, or "Read the whole resume": the houses and the guide lie down, the wall folds flat, the lamp swings back over the front, and the camera turns to look straight down at the page, which fills the width of the screen. Scroll (or drag) to read down it; Ctrl and the wheel or a pinch zooms; buildings and houses still open their stories. "Stand it up again" (or Esc) reverses it all. | The opening run backwards: the same hinges, the same lamp. |

Controls: Skip (to the walk), Sound (on and off), a volume slider beside it (top right, there from
the start page on; turning it up also turns the sound on), "Fold it again". The music plays on under
the walk, not timed to it.
Reduced motion: no film and no music, straight to the walk with the card standing. The text version stays.

## Deviation from the proposal

The proposal said the sun is a round hole in the wall. A hole would already show in the flat resume
before anything happens. A watermark gives the same effect with no hole: invisible in front light,
glowing when the lamp is behind the paper.

The portrait (`public/person.jpeg`) is printed as a round photo inside the watermark sun, upper
right of the resume. In front light it is a resume photo; with the lamp behind the wall, the thin paper
around it glows and the photo shows through like a slide.

## Build order

1. `src/card/`: layout, print (paper and ink at any resolution), card mesh, app. The old
   `src/unfold/` journey stays on disk untouched until the new one replaces it.
2. Prototype of beats 0 to 4, then screenshots at each beat. Then, at the user's request, the opening
   as a cut film timed to the music, and the walk as a scroll walk (the user steers it).
3. Later: beats 6 and 7, the boat ride and the crane flight.
