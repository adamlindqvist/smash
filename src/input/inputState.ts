/** What the player wants right now, independent of which device it came from. */
export interface InputState {
  /** Screen-relative direction, length 0-1: +x is right, +y is up the screen. */
  move: { x: number; y: number };
  /** The `...Pressed` flags are set on press and cleared by whoever acts on them, so quick taps are never lost. */
  jumpPressed: boolean;
  smashPressed: boolean;
  /** True for as long as the button is down: holding it repeats the attack. */
  smashHeld: boolean;
  resetPressed: boolean;
  /** Wants to play hide and seek, or has changed his mind. */
  seekPressed: boolean;
}

export const createInputState = (): InputState => ({
  move: { x: 0, y: 0 }, jumpPressed: false, smashPressed: false, smashHeld: false, resetPressed: false, seekPressed: false,
});

export function clearInput(input: InputState): void {
  input.move.x = input.move.y = 0;
  input.jumpPressed = input.smashPressed = input.smashHeld = input.resetPressed = input.seekPressed = false;
}
