# The Last Fare (A Última Corrida): episode 1 outline

Draft for Marco's approval, 2026-12-06. Technical notes in English; story text will be written
in Portuguese first, English second.

- Length: about 10 minutes, one night, from 2 a.m. to dawn.
- City: nameless, foggy, 1950s. No real places.
- Violence off screen, nothing sexualized.

## Cast

- Dalva: a newspaper reporter out of work since March (she wrote for the Diário), driving a night
  cab to pay the rent. Yellow cab-company uniform and peaked cap, brunette, red lips. Alone,
  practical, curious, short on money. The episode is her typed account of that night, so the
  player shows the text being typed (decided 2026-12-06).
- Aurélio (placeholder name): the passenger. Well dressed, worn out, never lets go of the suitcase.
- Sargento Moura: a cop at a roadblock. Tired, not stupid.
- The black car: two men we never see clearly, only hats, cigarettes and headlights.

## State (ink variables)

- `trust`: how much Aurélio trusts Dalva (goes up when she covers for him).
- `heat`: how much Moura suspects her (goes up when she lies badly or runs).
- `saw_men`: she saw the men in the black car at the pier.
- `felt_hum`: she touched the suitcase and felt it humming and warm. This foreshadows the glow.

## Scenes

0. Taxi rank, 2 a.m. Fog, Dalva's cab is the last one in line. Aurélio gets in with the suitcase
   and offers three times the fare for three stops before dawn.
   - Choices: accept / ask what's in the case (he won't say; `trust` -1) / push for more money.
   - Every choice leads to the ride. The money is the hook.
1. The pier. He gets out and leaves the case on the back seat: "Fique de olho nela."
   - Wait in the cab: nothing happens, slow tension.
   - Follow him: she sees him talk to the black car and come back without a deal (`saw_men`).
   - Touch the case: it's locked, warm and humming faintly (`felt_hum`).
   - He comes back shaken. Back in the cab, he lets something slip if `trust` is high.
2. Roadblock. Moura stops the cab: someone has been asking about a man with a suitcase.
   - Cover for him (`trust` +1, `heat` +1 if a second lie is needed).
   - Tell the truth (`trust` -1; Moura notes the plate).
   - Let Aurélio do the talking (a coin flip on `heat`).
3. Hotel doorway. Aurélio goes in: "Se eu não voltar em dez minutos, vai para a ponte e joga a
   mala no rio."
   - Wait: the black car pulls up across the street.
   - Go in after him: an empty lobby and a phone off the hook. He's gone.
   - Drive off now (`heat` +1).
   - In every branch Dalva ends up alone with the case.
4. The bridge at dawn. She stands at the rail with the case.
   - Clip: headlights through the fog, the black car on the bridge (or Moura's car if `heat` is
     high).
   - She can't make herself throw it.
5. Final scene, the same for everyone. Back in the cab, or at the garage, she opens the case. The
   contents are never shown, only the light on her face. "Agora sim, estou encrencada."
   - A closing line changes with the state: who saw her (the black car, Moura or nobody), what
     she knows about Aurélio, and whether the hum warned her.
   - Hook for episode 2.

## Shot list (first pass)

| id | what | notes |
| --- | --- | --- |
| rank | taxi rank in fog, yellow cab, Dalva leaning on it | cover image, wide |
| cab-front | Dalva at the wheel, seen from the back seat | recurring, consistency test |
| cab-back | Aurélio in the back seat hugging the suitcase, mirror with Dalva's eyes | recurring |
| pier | pier in fog, a black car with its lights on, two hats | wide, silhouettes |
| roadblock | Moura's flashlight at the driver's window | night, hard light |
| hotel | hotel entrance, neon and fog, the cab waiting | wide |
| bridge | Dalva at the bridge rail at dawn with the case | wide, cold light |
| glow | close-up, Dalva's face lit from below by the open case | the ending |
| clip: headlights | first frame: empty bridge in fog; last frame: headlights close | MiniMax |

That's 8 images and 1 clip. Variants come later if the placeholder build shows they're needed.

## Languages

The player picks a language at the start (PT or EN). Each language gets its own ink file with the
same knots, choices and tags (`pt.ink`, `en.ink`). A small check makes sure the two files keep the
same structure. Images are shared.
