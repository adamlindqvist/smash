/** Damped spring for follow-through. Stable at any frame rate because long frames are split up. */
export class Spring {
  value = 0;
  velocity = 0;

  constructor(private readonly stiffness: number, private readonly damping: number) {}

  update(target: number, dt: number): number {
    const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.velocity += ((target - this.value) * this.stiffness - this.velocity * this.damping) * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}
