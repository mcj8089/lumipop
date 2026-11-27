/**
 * LUMIPOP — central tuning.
 *
 * All units are world units. The playfield lives on the z=0 plane, with the
 * camera looking straight at it from +z; gameplay is 2D on that plane while
 * the bubbles, mascot, bosses and scenery are fully 3D.
 */
export const GAME_CONFIG = {
  name: "Lumipop",
  studio: "Pipy Games",
  url: "https://pipygames.com",
  version: "1.0.0",
  storageKey: "lumipop.save.v1",

  render: {
    fov: 40,
    near: 0.1,
    far: 120,
    maxPixelRatio: 2,
    minPixelRatio: 1,
    adaptiveFps: 46,
    clearColor: 0x0a2629
  },

  camera: {
    // Fit box: everything from the top rail to the cannon base, plus air for
    // the boss. The camera slides back on narrow screens so the 9-wide board
    // is always fully visible.
    viewHeight: 13.35,
    viewWidth: 10.35,
    bossViewHeight: 15.9,
    centerY: -0.62,
    bossCenterY: 0.18,
    fit: 0.9,
    menuY: 0.35,
    menuDistance: 18.6
  },

  board: {
    cols: 9,
    maxRows: 13,
    cell: 1.0,
    radius: 0.465,
    topY: 4.6,
    rowH: 0.8660254,
    wallX: 4.5,
    cannonY: -6.42,
    muzzleY: -5.86,
    dangerRow: 12,
    shotSpeed: 27,
    guideStep: 0.18,
    aimLimit: 1.28, // radians from vertical
    attachTime: 0.16,
    settleDelay: 0.12
  },

  rules: {
    matchMin: 3,
    comboWindow: 2.6,
    comboMax: 6,
    bombRadius: 1.85,
    rainbowRadius: 1.6,
    firePierce: 7,
    rescueAward: 1,
    reviveShots: 6,
    bossHitShake: 0.22,
    rowDropWarning: 1.1
  },

  economy: {
    popScore: 10,
    dropScore: 20,
    rescueScore: 100,
    clearBonus: 250,
    bossBonus: 600,
    coinsBase: 18,
    coinsPerStar: 12,
    coinsPerRescue: 4,
    coinsPerScore: 180,
    firstClearBonus: 30,
    starTwo: 0.2,
    starThree: 0.46,
    upgrades: {
      aim: { max: 2, costs: [160, 420], nameKey: "shop.aim" },
      bomb: { max: 2, costs: [120, 360], nameKey: "shop.bomb" },
      rainbow: { max: 2, costs: [140, 380], nameKey: "shop.rainbow" },
      shots: { max: 3, costs: [110, 280, 540], nameKey: "shop.shots", perLevel: 2 }
    }
  },

  boardFx: {
    maxShards: 140,
    maxSparks: 260,
    maxOrbs: 40
  },

  share: {
    url: "https://pipygames.com",
    hashtag: "LumiPop",
    cardSize: 1080,
    networks: ["facebook", "reddit", "instagram", "tiktok", "youtube", "x", "whatsapp"]
  },

  audio: {
    musicVolume: 0.42,
    sfxVolume: 0.7,
    crossfade: 1.1
  },

  mascot: {
    tint: "#7ff0d0",
    leaf: "#8ee85e"
  },

  /**
   * Four worlds, each with its own palette, backdrop, rescue critter and boss.
   * Palette order is the colour-index order used by level rows and the shader.
   */
  worlds: [
    {
      id: "meadow",
      levelStart: 1,
      nameKey: "world.meadow",
      blurbKey: "world.meadow.blurb",
      bgKey: "world-meadow",
      cardKey: "card-meadow",
      critter: "fox",
      critterKey: "critter.fox",
      boss: "mossjaw",
      accent: "#79f0b1",
      accent2: "#ffe27a",
      sky: ["#bfeaff", "#fff1cf"],
      fog: "#e8f6e4",
      palette: [
        { hex: "#55e0a0", nameKey: "color.mint" },
        { hex: "#ff8191", nameKey: "color.coral" },
        { hex: "#ffd45e", nameKey: "color.honey" },
        { hex: "#a18cff", nameKey: "color.lilac" },
        { hex: "#5bc8ff", nameKey: "color.sky" }
      ],
      island: ["#7fd36a", "#4fa85c", "#c58b5a"]
    },
    {
      id: "coral",
      levelStart: 5,
      nameKey: "world.coral",
      blurbKey: "world.coral.blurb",
      bgKey: "world-coral",
      cardKey: "card-coral",
      critter: "turtle",
      critterKey: "critter.turtle",
      boss: "corallux",
      accent: "#ff9fbf",
      accent2: "#7ff2e4",
      sky: ["#9fe9f4", "#ffd7e3"],
      fog: "#dff8f5",
      palette: [
        { hex: "#ff7ea8", nameKey: "color.coral" },
        { hex: "#54e0cf", nameKey: "color.aqua" },
        { hex: "#f7e6b8", nameKey: "color.pearl" },
        { hex: "#7aa8ff", nameKey: "color.blue" },
        { hex: "#c4f07a", nameKey: "color.lime" }
      ],
      island: ["#f7bfc9", "#d984a8", "#8c6c86"]
    },
    {
      id: "frost",
      levelStart: 9,
      nameKey: "world.frost",
      blurbKey: "world.frost.blurb",
      bgKey: "world-frost",
      cardKey: "card-frost",
      critter: "owl",
      critterKey: "critter.owl",
      boss: "frostmaw",
      accent: "#a9e7ff",
      accent2: "#d8c6ff",
      sky: ["#c7e9ff", "#efe6ff"],
      fog: "#ecf6ff",
      palette: [
        { hex: "#7fd8ff", nameKey: "color.ice" },
        { hex: "#b79cff", nameKey: "color.lilac" },
        { hex: "#eaf9ff", nameKey: "color.snow" },
        { hex: "#ffb3c7", nameKey: "color.rose" },
        { hex: "#8ff0d0", nameKey: "color.mint" }
      ],
      island: ["#eaf7ff", "#a9cfe6", "#7a93b4"]
    },
    {
      id: "ember",
      levelStart: 13,
      nameKey: "world.ember",
      blurbKey: "world.ember.blurb",
      bgKey: "world-ember",
      cardKey: "card-ember",
      critter: "axolotl",
      critterKey: "critter.axolotl",
      boss: "cinderwing",
      accent: "#ffb45e",
      accent2: "#ff7b8e",
      sky: ["#3b1f46", "#d76b5a"],
      fog: "#43273f",
      palette: [
        { hex: "#ffb74d", nameKey: "color.amber" },
        { hex: "#ff6b7a", nameKey: "color.ember" },
        { hex: "#c98cff", nameKey: "color.plum" },
        { hex: "#ffe066", nameKey: "color.gold" },
        { hex: "#4fd6c0", nameKey: "color.teal" }
      ],
      island: ["#5a3a4e", "#2f2233", "#ff8a5c"]
    }
  ],

  bosses: {
    mossjaw: {
      nameKey: "boss.mossjaw",
      titleKey: "boss.mossjaw.title",
      lineKey: "boss.mossjaw.line",
      portrait: "boss-mossjaw",
      color: "#79a84f",
      accent: "#d9ff8c",
      eye: "#ffcf5e",
      hp: 42,
      addEvery: 10,
      shape: "blob"
    },
    corallux: {
      nameKey: "boss.corallux",
      titleKey: "boss.corallux.title",
      lineKey: "boss.corallux.line",
      portrait: "boss-corallux",
      color: "#f3b7c9",
      accent: "#8ff4e6",
      eye: "#2fa9a2",
      hp: 58,
      addEvery: 9,
      shape: "octopus"
    },
    frostmaw: {
      nameKey: "boss.frostmaw",
      titleKey: "boss.frostmaw.title",
      lineKey: "boss.frostmaw.line",
      portrait: "boss-frostmaw",
      color: "#b9dcf5",
      accent: "#e6dcff",
      eye: "#ffbe57",
      hp: 72,
      addEvery: 9,
      shape: "owl"
    },
    cinderwing: {
      nameKey: "boss.cinderwing",
      titleKey: "boss.cinderwing.title",
      lineKey: "boss.cinderwing.line",
      portrait: "boss-cinderwing",
      color: "#5d3554",
      accent: "#ff9a52",
      eye: "#ffd54a",
      hp: 84,
      addEvery: 8,
      shape: "dragon"
    }
  }
};
