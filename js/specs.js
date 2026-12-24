// How each car drives, and how the circuit cars are described on the choice screen.
// mass kg, torque Nm at its peak rpm, grip, df = downforce per (m/s)^2, front = share of drive to the front wheels,
// off = how much grass hurts, slide = how far the tail may step out before the aids catch it
export const SPECS = {
  road: { mass: 1260, torque: 410, peak: 4900, width: 5400, idle: 900, redline: 7400, grip: 1.18, rear: 1.13, df: 0.9, drag: 0.46, brake: 15500, steer: 30, front: 0, off: 0.45, mud: 0.16, slide: 0.1, stiff: 11, shift: 0.16, final: 3.7, gears: [3.1, 3.2, 2.15, 1.6, 1.25, 1.02, 0.85], g: 14 },
  f1: { mass: 800, torque: 580, peak: 10200, width: 8200, idle: 3600, redline: 12200, grip: 1.6, rear: 1.16, df: 3.1, drag: 1.05, brake: 36000, steer: 24, front: 0, off: 0.62, mud: 0.3, slide: 0.09, stiff: 14, shift: 0.05, final: 1, gears: [12, 14, 11, 9, 7.5, 6.35, 5.5, 4.85, 4.3], g: 45 },
  rally: { mass: 1230, torque: 520, peak: 4800, width: 5200, idle: 1200, redline: 7600, grip: 1.24, rear: 1.09, df: 1.1, drag: 0.62, brake: 18500, steer: 34, front: 0.42, off: 0.16, mud: 0.05, slide: 0.21, stiff: 9, shift: 0.09, final: 4.3, gears: [3.2, 3.1, 2.2, 1.68, 1.33, 1.08, 0.9], g: 16 },
};
export const RACERS = {
  f1: { name: 'Formula car', line: 'Huge grip and brakes, over 280 km/h. Brake late.', stats: { Speed: 1, Grip: 1, Slides: 0.15 } },
  rally: { name: 'Rally car', line: 'Four-wheel drive that loves to slide. Grass is no problem.', stats: { Speed: 0.62, Grip: 0.55, Slides: 1 } },
};
