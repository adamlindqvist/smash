const deg = Math.PI / 180;

/** World unit: Buster is about 2.4 units tall. */
export const tuning = {
  /** Recovered from the perspective lines of reference/0-malbild.png. */
  camera: { pitch: 35 * deg, yaw: -26.5 * deg, fov: 40, distance: 10.8, near: 1, far: 90 },
  /** Direction towards the sun. */
  sun: { direction: [1.3, 1.95, 1.45] as const },
  physics: { step: 1 / 60, maxStepsPerFrame: 3, gravity: 30 },
  player: {
    start: [-4.2, -7.4] as const,
    /** Capsule: total height 2 * (halfHeight + radius). */
    radius: 0.6,
    halfHeight: 0.5,
    maxSpeed: 6,
    /** Seconds from standstill to full speed, and from full speed to standstill. */
    accelerateTime: 0.15,
    stopTime: 0.12,
    /** Higher turns faster. */
    turnRate: 16,
    jumpHeight: 1.6,
    riseGravity: 26,
    fallGravity: 42,
    maxFallSpeed: 18,
    /** Forgiving jumps: still allowed this long after leaving an edge ... */
    coyoteTime: 0.12,
    /** ... and remembered this long before landing. */
    jumpBuffer: 0.15,
    /** Keeps him on the ground when running down a slope. */
    snapDistance: 0.3,
    /** Held in place this long despite steering counts as possibly stuck. */
    stuckTime: 1.5,
    rescueTime: 0.35,
  },
  smash: {
    /** Seconds from the press: fist drawn back, fist lands, next attack may start, back to normal. */
    punch: { windup: 0.09, impact: 0.15, chain: 0.31, end: 0.46, reach: 2.2, damage: 1 },
    /** Every third blow in a row uses both hands. */
    overhead: { windup: 0.19, impact: 0.28, chain: 0.52, end: 0.72, reach: 1.7, damage: 2 },
    /** Attack in the air: a short stop, then straight down. `end` counts from the landing. */
    slam: { hang: 0.1, hangSpeed: 1.5, fallSpeed: 24, end: 0.42, radius: 4.4, innerRadius: 2.4, blast: 9 },
    /** The third blow must follow this soon after the second. */
    comboWindow: 0.35,
    /** How far away, from his middle to the surface, something can be and still be chosen. */
    range: 2.9,
    /** He glides forwards or steps back so the fist meets the surface. */
    maxLunge: 1.3,
    maxStepBack: 1.2,
    /** Running speed while punching the air. */
    speedScale: 0.6,
    hitStop: 0.05,
    bigHitStop: 0.075,
  },
  /** Friends can lift each other up and carry each other around for a little while. */
  lift: {
    /** How near a friend has to be, from middle to middle, and how far to either side of straight ahead. */
    reach: 2,
    facing: 60 * deg,
    /** One of them may have run a little farther before the other iPad hears of it. */
    leeway: 2,
    /** Greatest difference in height between the two. */
    step: 0.6,
    /** Seconds on the way up, and until he is put down by himself. */
    rise: 0.28,
    seconds: 4,
    /** Seconds that nobody can lift him again. */
    rest: 3,
    /** How high above the other one's feet he has his own. */
    height: 2.25,
    /** Running speed with somebody over his head. */
    speedScale: 0.85,
    /** He hops off this fast, upwards and ahead, and cannot steer for this long at most. */
    hopUp: 4,
    hopAhead: 3.6,
    hopTime: 0.6,
  },
  /** Hide and seek. All times in seconds. */
  seek: {
    /** About this many are played one after the other when everybody has asked for it: as many as it takes for all to seek equally often. */
    rounds: 4,
    /** It is shown who seeks, and drawn where; then the others hide while he keeps his eyes shut. */
    drawTime: 3.8,
    hideTime: 15,
    seekTime: 60,
    cheerTime: 4.5,
    /** How far away, from his middle to the surface, something can be for him to creep into it. */
    reach: 2.2,
    /** How near, from middle to middle, somebody who is not hidden has to be for the button to find him. */
    catchReach: 3,
    /** Between two giggles from the same player. */
    giggleGap: 0.8,
    /** Whoever is found flies this high out of his hiding place, for this long, and turns around this many times on the way. */
    leap: { height: 2.8, time: 0.75, turns: 2 },
    /** Coins for the seeker for everybody who is found, and for whoever never is. */
    foundCoins: 10,
    unfoundCoins: 10,
    /** Hidden players giggle by themselves when somebody has been seeking for this long, and then this often. Never, for now: it is meant to be hard. */
    hintAfter: Infinity,
    hintEvery: 8,
  },
  /** Run onto it and he flies. Heights in units; an ordinary jump is 1.6. */
  trampoline: { radius: 1.05, height: 3.5, slamHeight: 4.7, /** So many times higher from a hot spring. */ geyser: 1.5, dwell: 0.1, dip: 0.2, fading: 0.72 },
  ball: {
    radius: 0.8,
    punchSpeed: 13,
    /** Speed when he runs into it, as a share of his own. */
    push: 1.25,
    maxSpeed: 15.5,
    /** Slower than this it is harmless. Sturdy things take a little more. */
    breakSpeed: 5,
    /** Pushed against a wall for this long, it hops over him. */
    stuckTime: 0.4,
    /** Loose pieces do not stop it for this long after it has broken something. */
    passTime: 0.45,
  },
  /** The big piggy bank that comes when enough coins have been saved. Prices are in `savings`. */
  piggy: {
    radius: 0.9,
    height: 1.7,
    /** It takes this many blows, hard or not. */
    blows: 3,
    /** Seconds from when it is full until it comes, and from when one was smashed until there can be another. */
    comesAfter: 1,
    nextAfter: 4,
    fallHeight: 9,
    fallTime: 0.5,
    hopEvery: 1.15,
    hopTime: 0.4,
    hopHeight: 0.55,
    /** When he has been farther away than this for so many seconds, it comes after him. */
    tooFar: 11,
    followsAfter: 2,
  },
  chain: {
    /** Pieces set loose by pieces set loose by Buster can still break things; after that it stops. */
    maxGeneration: 2,
    /** Things break this often at most, so that a chain reaction can be followed with the eye. */
    minInterval: 0.07,
  },
  fragments: {
    /** Rigid bodies created at start; there are never more. */
    capacity: 56,
    maxSpeed: 15,
    shrinkTime: 0.35,
    /** Speed given to a loose piece he runs into, on top of his own. */
    kick: 2.2,
  },
  touch: {
    /** Thumb travel, as a share of the joystick radius, before he moves and until he runs at full speed. */
    deadZone: 0.12,
    fullSpeedAt: 0.65,
    /** Buttons react this much further out than they look. */
    hitScale: 1.25,
    /** Share of the screen, from the left, where a thumb starts the joystick. */
    joystickZone: 0.55,
    /** Below this share of the height, the whole right side belongs to the nearest button. */
    buttonZone: 0.4,
  },
  follow: {
    /** The point on Buster the camera looks at. */
    height: 0.8,
    positionRate: 9,
    /** How much of a jump the camera follows: a little, so jumps read as high. */
    verticalShare: 0.35,
    /** Above an ordinary jump it follows more closely, so that he stays in the picture on the trampoline. */
    highShare: 0.62,
    /** When he stands on something taller than this, such as the volcano, it goes up this much more, or his head would be outside the picture. */
    lofty: 3,
    loftyShare: 0.8,
    lookAheadTime: 0.2,
    maxLookAhead: 1.2,
    lookAheadRate: 2.6,
    /** After a hit the view drifts this far towards the wreck, for this long. */
    maxInterest: 1.9,
    interestTime: 2.6,
    maxShake: 0.15,
    shakeTime: 0.25,
    /** Share of the distance the camera backs off when something falls apart. */
    zoomOut: 0.06,
  },
} as const;
