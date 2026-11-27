/**
 * Sixteen stages, four worlds, four wardens.
 *
 * Rows are authored top-to-bottom. Even rows hold 9 cells, odd rows 8 (the
 * classic offset hex lattice). Symbols:
 *   0-4  colour index into the world palette
 *   a-e  a trapped lumi bubble of that colour (rescue objective)
 *   s    stone (only bombs / fireballs remove it)
 *   f    frozen (thaws when a neighbour pops)
 *   x    bomb bubble (detonates when matched next to or shot directly)
 *   .    empty
 *
 * Difficulty ramps through more colours, more specials, a descending ceiling,
 * and finally the wardens. Shots stay generous early: stage 1 can be cleared
 * by a child, stage 16 needs planning and boosters.
 */
export const LEVELS = [
  {
    id: 1, world: "meadow", nameKey: "level.01.name", goal: "clear", colors: 3, shots: 32,
    tipKey: "tip.match",
    rows: [
      "012012012",
      "12012012",
      "201201201",
      "01201201"
    ]
  },
  {
    id: 2, world: "meadow", nameKey: "level.02.name", goal: "rescue", colors: 3, shots: 32,
    tipKey: "tip.lumi",
    rows: [
      "012012012",
      "120a2012",
      "201201201",
      "012b1201",
      ".1201201."
    ]
  },
  {
    id: 3, world: "meadow", nameKey: "level.03.name", goal: "clear", colors: 4, shots: 32,
    tipKey: "tip.bank",
    rows: [
      "012301230",
      "12301230",
      ".1230123.",
      "23012301",
      "..301230."
    ]
  },
  {
    id: 4, world: "meadow", nameKey: "level.04.name", goal: "boss", colors: 4, shots: 34,
    tipKey: "tip.boss", boss: "mossjaw",
    rows: [
      "012301230",
      "13021302",
      "2x3120312",
      "s1203s12",
      "012301230"
    ]
  },
  {
    id: 5, world: "coral", nameKey: "level.05.name", goal: "clear", colors: 4, shots: 32,
    tipKey: "tip.frozen",
    rows: [
      "312031203",
      "12031203",
      "203120312",
      "f1203120",
      "312031203",
      "20312031"
    ]
  },
  {
    id: 6, world: "coral", nameKey: "level.06.name", goal: "rescue", colors: 4, shots: 34,
    tipKey: "tip.lumi",
    rows: [
      "012301230",
      "12c30123",
      "203120312",
      "312a3120",
      ".2031203.",
      "12031203",
      "..312d3.."
    ]
  },
  {
    id: 7, world: "coral", nameKey: "level.07.name", goal: "clear", colors: 4, shots: 32,
    tipKey: "tip.ceiling", dropEvery: 10,
    rows: [
      "012301230",
      "12031203",
      "s20312031",
      "31203120",
      "2031x3120",
      "12031203",
      "..301230."
    ]
  },
  {
    id: 8, world: "coral", nameKey: "level.08.name", goal: "boss", colors: 4, shots: 36,
    tipKey: "tip.boss", boss: "corallux",
    rows: [
      "301230123",
      "12x31203",
      "s31203120",
      "20312031",
      "031203120",
      "12031203"
    ]
  },
  {
    id: 9, world: "frost", nameKey: "level.09.name", goal: "clear", colors: 5, shots: 34,
    tipKey: "tip.frozen",
    rows: [
      "012340123",
      "12340123",
      "f23401234",
      "34012340",
      "401234012",
      "01234012",
      "..2340123."
    ]
  },
  {
    id: 10, world: "frost", nameKey: "level.10.name", goal: "rescue", colors: 5, shots: 36,
    tipKey: "tip.lumi",
    rows: [
      "012340123",
      "12a40123",
      "234012340",
      "340b1234",
      "401234012",
      "123c4012",
      "234d12340",
      "3401e234"
    ]
  },
  {
    id: 11, world: "frost", nameKey: "level.11.name", goal: "clear", colors: 5, shots: 32,
    tipKey: "tip.ceiling", dropEvery: 9,
    rows: [
      "012340123",
      "12s40123",
      "234012340",
      "34012340",
      "4s1234012",
      "12340123"
    ]
  },
  {
    id: 12, world: "frost", nameKey: "level.12.name", goal: "boss", colors: 5, shots: 38,
    tipKey: "tip.boss", boss: "frostmaw",
    rows: [
      "012340123",
      "12341230",
      "2340x2340",
      "34012340",
      "s12340123",
      "23401234"
    ]
  },
  {
    id: 13, world: "ember", nameKey: "level.13.name", goal: "clear", colors: 5, shots: 34,
    tipKey: "tip.bomb",
    rows: [
      "012340123",
      "12x40123",
      "234x12340",
      "34012340",
      "401234012",
      "12340123",
      "..340123."
    ]
  },
  {
    id: 14, world: "ember", nameKey: "level.14.name", goal: "rescue", colors: 5, shots: 38,
    tipKey: "tip.lumi",
    rows: [
      "a12340123",
      "12b40123",
      "234s12340",
      "340c1234",
      "4s1234012",
      "123d4012",
      "234e12340",
      "34012a34"
    ]
  },
  {
    id: 15, world: "ember", nameKey: "level.15.name", goal: "clear", colors: 5, shots: 34,
    tipKey: "tip.danger", dropEvery: 9,
    rows: [
      "012340123",
      "12s40123",
      "234012340",
      "34012340",
      "4x1234012",
      "12340123",
      "..340123."
    ]
  },
  {
    id: 16, world: "ember", nameKey: "level.16.name", goal: "boss", colors: 5, shots: 40,
    tipKey: "tip.final", boss: "cinderwing",
    rows: [
      "012340123",
      "123x0123",
      "234012340",
      "s4012340",
      "34012340s",
      "4x123401",
      "12340123"
    ]
  }
];

export function rowsForLevel(level) {
  return level.rows.map((row, index) => {
    const expected = index % 2 === 0 ? 9 : 8;
    if (row.length !== expected) {
      console.warn("[Lumipop] level " + level.id + " row " + index + " has " + row.length + " cells, expected " + expected);
    }
    return row.padEnd(expected, ".").slice(0, expected);
  });
}

export function lumiTarget(level) {
  let n = 0;
  for (const row of level.rows) {
    for (const ch of row) if (ch >= "a" && ch <= "e") n += 1;
  }
  return n;
}

export function worldOf(level, worlds) {
  return worlds.find((w) => w.id === level.world) || worlds[0];
}
