# WheelDrive

A driving simulator that runs in the browser. Practise the Spanish driving test, or drive the real streets of Castellón, Valencia and the towns between them.

**[Play it here](https://set0panda.github.io/WheelDrive/)**: nothing to install, and it works with a steering wheel, a gamepad or the keyboard. Use Chrome or Edge on a computer.

![Driving through Valencia](docs/valencia.jpg)

## What you can do

- **Take the driving test.** An examiner gives directions in Spanish, with English underneath, and marks you with the DGT's own fault list. The report shows where each mistake happened, and you can try that turn again.
- **Learn step by step.** Eight short chapters, from leaving P to roundabouts and parallel parking.
- **Practise parking and reversing.** Seven short exercises in a yard with no traffic, each with a plan of the way to do it and up to three stars.
- **Drive real streets.** Eight towns built from OpenStreetMap, and the 62 km of motorway that join them, with satnav, traffic, rain, fog, snow and night.
- **Share the road.** Cyclists, e-scooters, buses, delivery vans, and children who may run out.

| | |
|---|---|
| ![The driving test](docs/test.jpg) | ![Castellón on a rainy night](docs/night.jpg) |
| ![The motorway](docs/motorway.jpg) | ![The home screen](docs/menu.jpg) |

## Controls

| | Keyboard | Gamepad | Wheel (G29) |
|---|---|---|---|
| Steer | ← → | left stick | wheel |
| Throttle, brake | ↑ ↓ | RT, LT | pedals |
| Park to Drive | hold ↓, then E | hold LT, then RB | brake, then right paddle |
| Indicators | Z, X | LB, RB | paddles |
| Pause | Esc | Menu | Options |

The rest are in the game under *Controls*, and in the [guide](docs/GUIDE.md#controls). Other wheels work too: *Wheel setup* asks you to turn the wheel and press each pedal.

## Good to know

- It is practice for rules, signs, priorities and Spanish instructions. It does not replace lessons.
- Streets, one-way rules and most street names are real. Shop fronts, parked cars and some houses are invented, so do not use it to find your way.
- There is no proven force feedback: browsers do not offer it for wheels.
- Your settings and results stay in your own browser. There is no account. With Edge's or Chrome's natural voices, the phrases being read are sent to Microsoft or Google.

## Run it yourself

On Windows, download the repository and double-click `Start WheelDrive.bat` (it needs Python). Anywhere else, run `python serve.py --open`. There is no build step: it is plain JavaScript and [Three.js](https://threejs.org/). The [guide](docs/GUIDE.md) explains the files, the checks in `tools/`, and how to add a town.

## Credits

Built with the help of AI (Claude Code). Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, under the [Open Database License](https://opendatacommons.org/licenses/odbl/); the files in `cities/` are derived from it and share that licence. Three.js is under the MIT licence.
