# WheelDrive

**[Play it in your browser](https://set0panda.github.io/WheelDrive/)** with a steering wheel or the keyboard.

A 3D driving simulator for a steering wheel, made for a Logitech G29, with three modes:

- **Driving test in Spain**: drive an automatic through a Spanish town while an examiner gives directions in Spanish and marks you with the DGT's fault list.
- **Free drive in the city**: the same town with no examiner and no marks. Traffic can be empty, quiet, normal or busy, and there is a street map. Hitting something just stops you.
- **Race circuit**: a 2.5 km track with start lights, lap timing and two cars. The *formula car* has huge grip and brakes and passes 280 km/h. The *rally car* has four-wheel drive, slides, and copes with grass. Each keeps its own best lap.

The test and free drive use the same driving school car, and both let you pick the time of day and the weather.

Runs in Chrome or Edge with no install. The copy on your PC also works without internet.

## Start it

Double-click `Start WheelDrive.bat`, or run `py serve.py --open`. It opens <http://127.0.0.1:8141/>. Keep the small window open while you play.

Then **press any button on the wheel**: browsers hide controllers until you do. Always use that same address and browser, because settings and best laps are saved there.

## Menus

The home screen has the three modes, *Settings*, *Wheel setup* and *Full screen*. Pausing (Options or Esc) offers resume, restart, change car (circuit) and quit to the home screen.

Menus work from the wheel: paddles or D-pad to move, D-pad left and right to change a setting, Cross to select, Circle to go back. In *Wheel setup* the buttons are being tested, so use Options to leave it.

The home screen starts on the mode you played last. Resuming while the car is moving counts down from three. During a test, *Restart* and *Quit* ask for a second press. The screen stays awake while you drive, and if you get stuck off the road the game shows which button puts you back.

## Controls

| | G29 (default) | Keyboard |
|---|---|---|
| Steer, throttle, brake | wheel and pedals | arrows or WASD |
| Pause / resume | Options | Esc |
| Shift up / down | right / left paddle | E / Q |
| Handbrake (city: press once on, throttle releases it) | Cross | Space |
| Next / previous camera | Triangle | C / V, or 1 to 8 |
| Back to track | Circle | T |
| Restart / mute | – | R / M |
| Indicators left / right | L2 / R2 | Z / X |
| Hazard lights | L2 + R2 together | H |
| Headlights / wipers | Square / Share | L / K |
| Look left / right | L3 / R3 | F / G |

**Gears** (Settings): *Automatic* is the default and needs only throttle and brake, no gear stick or clutch. To reverse, stop and pull the left paddle; right paddle to go forward. In the city it behaves like a real automatic: the display shows P, R or D, and the car creeps at walking pace when you let go of the brake, so hold the brake at a red light. In reverse the centre screen in the cockpit shows a rear camera. *Paddles* and *H-pattern shifter* are the manual options.

**City steering** (Settings): *Light* is the default and needs little turning to park, then firms up with speed. *Medium* and *Like a real car* need more. The race circuit uses *Rotation for full lock* in Wheel setup.

**Cameras:** cockpit, bonnet, bumper, chase, far chase, top-down (good for parking), side and rear. The game remembers your choice for the city and the circuit separately.

**Graphics** (Settings): choose *Fast* if it stutters.

## Time of day and weather

Before a test or a free drive, choose *Day*, *Sunset* or *Night*, and *Clear*, *Cloudy*, *Rain* or *Fog*. *Surprise me* picks for you. The race circuit is always a clear day.

- **Rain** makes the road slippery, so braking takes longer. Fog cuts how far you can see.
- **Lights:** headlights and wipers come on by themselves. Choose *I use the switches* to practise doing it yourself. In the test, forgetting them is a leve; ignoring the examiner's reminder is an eliminatoria (DGT sections 12.1, 12.3 and 14.1).

## The driving test

Choose *Practice* (a line under the examiner says what to do next, and each mistake is explained as it happens; the line can be switched off) or *Exam* (no hints, and one eliminatoria ends it, as on the day). Both finish with parallel parking and a report. The menu remembers your most common mistakes.

You fail with 1 eliminatoria, 2 deficientes, 1 deficiente and 5 leves, or 10 leves. Severities follow the DGT's *Criterios de calificación* (September 2019) and each fault in the report shows its section number. Check with your driving school for anything newer.

**To park:** pass the free space, stop, pull the left paddle (Q) for reverse, back in, then press the handbrake.

**Not simulated:** the vehicle-check questions, motorways and overtaking, cyclists, main beam and fog lights, clutch control and stalling. The game cannot see your eyes, so mirror checks are a tip in the report, never a fault. In the test, speeds are always in km/h.

It is practice for rules, signs, priorities and Spanish instructions. It does not replace lessons.

## Wheel setup

*Wheel setup > Guided setup* asks you to turn the wheel and press each pedal. It copes with inverted pedals, throttle and brake sharing one axis, and wheels that do not rest at centre. To change one control, press its *Assign* button and then the wheel button you want; if that button was in use, the two swap. The D-pad cannot be assigned. The same screen has centring, rotation range, sensitivity, dead zones and live bars. If the wheel is unplugged the game pauses and picks it up again when it returns.

If the wheel is heavy to turn by hand, that is usually its own centring spring: lower it in G HUB, or try *Wheel setup > Switch spring off* (Chrome or Edge, **not yet tested on a real wheel**). If it turns by itself or feels limp, look at the centring spring and operating range in Logitech G HUB. *Wheel rotation* in the game should match G HUB's operating range (900° unless changed).

**Throttle does nothing?** If the pedal reports "fully pressed" all the time, the game ignores it until it is released, so the car cannot shoot off, and tells you so. Tap the pedal a few times and check the pedal cable at the wheel. Until it is fixed, *Wheel setup > Swap throttle and clutch pedals* lets you drive an automatic with the clutch pedal.

## Force feedback (experimental, off)

Browsers have no standard force feedback for wheels. The setup screen can send Logitech's own motor commands over WebHID, in Chrome or Edge only. It has **not been tested on a real wheel**. Hold the wheel, start at a low strength, and use *Flip direction* if it pulls into bends.

## Files

- `js/input.js` wheel and keyboard, `js/setup.js` setup screen, `js/ffb.js` force feedback
- `js/specs.js` how each car drives, `js/racecars.js` the two circuit cars
- `js/physics.js` car, `js/track.js` circuit and lap timer, `js/world.js` graphics, `js/audio.js` sound, `js/main.js` game loop
- `js/town.js` streets and rules, `js/traffic.js` cars and pedestrians, `js/exam.js` the examiner and fault list, `js/free.js` free drive, `js/townview.js` town graphics, `js/weather.js` time of day, rain, fog and lamps, `js/looks.js` sky, reflections, textures, cars and trees, `js/voice.js` Spanish voice
- `tools/` pretend wheel, autopilot and checks (instructions inside). Run them at <http://localhost:8141/>, which has separate storage, so your own settings are never touched
- `vendor/` Three.js r188 (MIT)
