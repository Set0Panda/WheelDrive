// The cars you can drive. Mass in kg, torque in Nm around `peak` rpm, brake in N, steer = degrees at the
// front wheels on full lock, gears = reverse then first to top. up/down: when the automatic changes gear,
// with a light foot and what a heavy one adds. motor: an electric motor drives the wheels through one gear,
// with `power` in watts and `regen` the pull in m/s² when you lift off. sound: which engine you hear.
// spin: the motor's own limit, where the petrol engine beside it has a different one.
const BASE = { mass: 1260, torque: 114, peak: 3900, width: 4900, idle: 850, redline: 6400, grip: 1.18, rear: 1.13, df: 0.9, drag: 0.46, brake: 15500, steer: 30, front: 0, off: 0.45, mud: 0.16, slide: 0.1, stiff: 11, shift: 0.24, final: 3.9, gears: [3.4, 3.45, 1.95, 1.32, 1.0, 0.8, 0.68], g: 14, up: [2700, 3300], down: [1250, 1500], quick: 1.6, sound: 'petrol' };
export const SPECS = {
  petrol: { ...BASE, name: 'Petrol hatchback', body: 'hatch', color: 0xe9e9e6, note: 'Small and light, about 80 hp. It needs revs to pick up speed, so you hear it working.' },
  diesel: { ...BASE, name: 'Diesel SUV', body: 'suv', color: 0x27405e, mass: 1490, torque: 196, peak: 2150, width: 3000, idle: 800, redline: 4700, brake: 18300, drag: 0.56, gears: [3.3, 3.35, 1.85, 1.2, 0.88, 0.7, 0.58], final: 3.15, up: [1750, 1900], down: [1050, 700], quick: 1.3, sound: 'diesel', note: 'Heavier and taller. Strong from low revs and changes up early, with a short wait for the turbo.' },
  hybrid: { ...BASE, name: 'Hybrid saloon', body: 'saloon', color: 0xb9bec2, mass: 1400, torque: 150, idle: 1100, redline: 5200, spin: 10500, brake: 17200, drag: 0.42, gears: [1, 1], final: 9, motor: true, power: 68000, regen: 0.6, quick: 2.2, note: 'Pulls away silently on its battery. The petrol engine starts by itself when you ask for more, and there are no gear changes.' },
  electric: { ...BASE, name: 'Electric', body: 'ev', color: 0x8fc4c8, mass: 1590, torque: 172, idle: 0, redline: 10500, brake: 19500, drag: 0.42, gears: [1, 1], final: 9.5, motor: true, power: 85000, regen: 1.15, quick: 3, sound: null, note: 'Heavy but quick to answer, with no gears and almost no noise. It slows down clearly when you lift off the throttle.' },
};
SPECS.road = SPECS.petrol;
