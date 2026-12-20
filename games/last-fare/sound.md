# The Last Fare: sound brief

Started 2026-12-06 (forked session; the visual work happens in the other terminal).

## Direction
- Noir jazz, sparse and late at night. Main reference (listen only, never sampled or trained on):
  Miles Davis, "Générique", *Ascenseur pour l'échafaud* (1958). A lonely trumpet with long notes
  and silences, a lot of reverb, a slow upright bass, sparse piano, brushes, minor key, improvised feel.
- Ideas taken from noir scores:
  - one recurring theme for Dalva (Laura), on a lonely trumpet;
  - a short motif for the black car (The Killers);
  - one odd instrument for the suitcase, the theremin (The Third Man, Kiss Me Deadly);
  - the cab radio as a music source inside the story (Touch of Evil).
- Effects: 8 CC0 recordings from BigSoundBank (no login), only where the sound tells something:
  door, meter, flashlight, pencil, phone, tyres, garagedoor, latch. Each is cut to its first hit,
  faded and normalised in the browser (Web Audio, no ffmpeg) to a short WAV in
  `public/audio/sfx/`; source ids in `sounds.json` (`source`). Candidates and the listening page:
  `studio/outputs/last-fare/last-fare-sfx-1/` (gitignored). The other effects stay silent.
- Ambience: parked (`off`) until real recordings. The suitcase hum is made in code (Web Audio).
- Player: ink tags `# amb:`, `# sfx:`, `# music:`, with captions while a file is missing.

## Creative Commons candidates (Free Music Archive, checked 2026-12-06)

FMA shows an "AI generated?" field on each track page. Training data must be human-made and
licensed for derivatives and commercial use (CC BY or CC0).

| Track | Artist | Licence | AI generated | Use |
| --- | --- | --- | --- | --- |
| Film Noir Mobster | Geoff Harvey (Purple Planet Music) | CC BY 4.0 | No | Marco's closest match (2026-12-06); training candidate |
| Late Night Jazz Freestyle | Kirk Osamayo | CC BY 4.0 | No | listen; training candidate |
| Film Noir (album: LA, Tired of Being Your Secret, ...) | Julian Winter | CC BY-NC-ND 4.0 | No | listen only (no derivatives, no commercial use) |
| Sunset Boulevard (album) | Studio Noir | CC BY-NC-ND 3.0 | No | listen only |
| Muted Trumpet Rainy Night Dark Ballad, Jazz Noir Detective Theme, Muted Trumpet Midnight Club in Free Time | Alex Morgan | CC BY 4.0 | Yes | avoid for training (another model's output) |

## Generation test (proposed)
- ACE-Step 1.5 Base (Comfy-Org repack, Apache-2.0 tag on the repo): `acestep_v1.5_base.safetensors`
  (4.79 GB), text encoders `qwen_0.6b_ace15` (1.19 GB) and `qwen_1.7b_ace15` (3.71 GB), VAE
  `ace_1.5_vae` (0.34 GB).
- LoRA: "1951-1964 Ace Step 1.5 Base LoRA" (Civitai model 2585761, v0.2, 80 MB, trigger `19511964`;
  selling and derivatives allowed).
- Cues to try, instrumental: title theme, roadblock tension, bridge at dawn (solo trumpet),
  piano trio for the hotel.

## Test 1 (2026-12-06)
- `studio/outputs/last-fare-music-1/index.html`: 4 cues x (no LoRA, LoRA 1.0) x 2 seeds, 60 s each,
  ACE-Step 1.5 Base, 50 steps, CFG 6, shift 3. 16 clips in 213 s on an A40.
- Batch: `studio/batches/last-fare-music-1.json`; runner: `studio/scripts/audio_batch.py`.

## Keeper
- Main theme: `studio/outputs/last-fare-music-1/nolora/title_11.mp3` (no LoRA, seed 11), picked by
  Marco on 2026-12-06. Dalva's motif will come from its trumpet line.

## Cue sheet (draft, follows story/pt.ink)

Motifs:
- M1 Dalva: a few notes from title_11's trumpet. Full on the title card, alone and slower at dawn,
  last phrase under "FIM".
- M2 The suitcase: a low hum (Web Audio) that turns into a theremin when the case opens.
- M3 The black car: two low notes, bass and low brass. Optional; a stinger can do the job.

| Scene | Music | Ambience | Effects and stingers | Changes with the story |
| --- | --- | --- | --- | --- |
| Title card | title_11 in full, fading out | none | page turn | none |
| 0 Taxi rank, 2 a.m. | underscore from title_11: piano and bass only; the trumpet (M1) enters on "Me chamo Dalva" | fog, drizzle on the roof, a humming streetlamp, distant traffic | cab door, the meter flag (bandeira) clicking down when she accepts, engine start | "quádruplo": a banknote on the dashboard |
| 1 Pier | music almost gone: one slow bass pulse | lapping water, a distant foghorn, creaking ropes | the taximeter ticking (keeps time while she waits) | wait: ticking grows louder; follow: footsteps, idling engine, a lighter, M3 for the first time; touch the case: first hum (M2), music cuts out |
| 2 Roadblock | tension cue: walking bass ostinato, muted trumpet stabs, brushes | engine idling, wind | flashlight click, wooden barrier; a small comic beat on "Boa noite, motor..." | cover: tension holds; truth: music drops out; lawyer: depends on RANDOM; barrier lifts and the cue resolves |
| 3 Hotel | source music: a 1950s bolero or samba-canção on a lobby radio, thin and distant (the hotel piano trio cue, filtered) | buzzing neon, dripping gutter | | wait: the black car pulls up (M3 under the radio); go in: phone off the hook (dial tone), back door banging; drive off: tyres, a horn, the radio cut off |
| 4 Bridge at dawn | M1 on a solo trumpet, rubato, very sparse | wind, the river, a ship far away | headlights: engine approaching plus a stinger | felt_hum: the hum is louder here; heat >= 2: low police siren; seen_by_car: M3; otherwise a milk truck with clinking bottles (a comic release); "throw": the music swells and stops dead when she can't let go |
| 5 Garage, the ending | no music | the garage door rolling shut, then near silence | screwdriver on the latch; opening the case: the hum (M2) swells into the theremin | the closing lines play over the theremin's decay; "Agora sim..." in silence; M1's last phrase under "FIM" |

Resources to make:
- Music: title (have); rank underscore (cut from title_11); tension; hotel radio source; dawn trumpet;
  ending tag (cut from title_11).
- Motifs: hum and theremin (code, or generated); M3 (optional).
- Ambiences: about 6 loops (rank, pier, roadblock, hotel, bridge, garage).
- Effects: about 15 one-shots (doors, meter flag, engine, lighter, flashlight, barrier, phone, tyres,
  horn, siren, bottles, garage door, screwdriver, latch, page turn).
