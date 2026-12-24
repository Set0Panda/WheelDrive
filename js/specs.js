// The driving school car. A small petrol engine of about 80 hp: mass in kg, torque in Nm around `peak` rpm,
// brake in N, steer = degrees at the front wheels on full lock, gears = reverse then first to top.
export const SPECS = {
  road: { mass: 1260, torque: 114, peak: 3900, width: 4900, idle: 850, redline: 6400, grip: 1.18, rear: 1.13, df: 0.9, drag: 0.46, brake: 15500, steer: 30, front: 0, off: 0.45, mud: 0.16, slide: 0.1, stiff: 11, shift: 0.24, final: 3.9, gears: [3.4, 3.45, 1.95, 1.32, 1.0, 0.8, 0.68], g: 14 },
};
