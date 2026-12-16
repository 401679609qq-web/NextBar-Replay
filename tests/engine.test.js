"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { parseCSV, demo, plan, visible, score, summary, escapeCSV } = require("../dist/engine.js");
const sample = readFileSync(join(__dirname, "../dist/example.csv"), "utf8");
const rows = demo(27, 60);

test("The shipped sample is reproducible with the specified seed", () => {
  assert.deepEqual(parseCSV(sample), demo(1482, 88));
});
test("The target and future cannot affect blind chart or scale at any zoom", () => {
  for (const n of [16, 24, 32]) {
    for (let i = 32; i < rows.length; i++) {
      const modified = rows.map((b, j) => j < i ? b : {...b, h: 1e9, c: -1});
      const past = visible(rows, i, n);
      assert.deepEqual(past, visible(modified, i, n));
      assert.equal(past.length, n);
      assert.equal(past.at(-1), rows[i-1]);
      assert.deepEqual(visible(rows, i, n, true), past.concat(rows[i]));
    }
  }
});
test("A small input reserves 32 context bars and never overruns the file", () => {
  assert.deepEqual(plan(rows.slice(0, 33), 20), {start:32, total:1});
  assert.deepEqual(plan(rows, 50), {start:32, total:28});
  assert.throws(() => plan(rows.slice(0, 32), 20));
});
test("Both random start endpoints are reachable", () => {
  assert.deepEqual(plan(rows, 10, true, () => 0), {start:32, total:10});
  assert.deepEqual(plan(rows, 10, true, () => 0.99999), {start:50, total:10});
});
test("Direction uses this candle's own open even on a gap", () => {
  assert.deepEqual(score("down", {o:80,c:77}), {actual:"down", result:"hit"});
  assert.equal(score("down", {o:80,c:86}).result, "miss");
  assert.equal(score("up", {o:80,c:86}).result, "hit");
  assert.throws(() => score("other", rows[0]));
});
test("Skip and flat have separate buckets and neither enters the denominator", () => {
  const neutral = [score("skip",{o:2,c:2}), score("up",{o:2,c:2})];
  assert.equal(summary(neutral).rate, "—");
  assert.deepEqual(summary(neutral.concat([{result:"hit"},{result:"miss"}])),
    {total:4, scored:2, hit:1, miss:1, skip:1, flat:1, rate:"50%"});
});
test("Chinese columns, BOM, tab delimiter and descending Unix seconds", () => {
  const body = rows.slice().reverse().map(b => [b.t/1000,b.o,b.h,b.l,b.c].join("\t"));
  assert.deepEqual(parseCSV("\ufeff时间\t开盘价\t最高价\t最低价\t收盘价\r\n"+body.join("\r\n")),rows);
});
test("Combined Date and Time columns, fractional time, quoted delimiter and timezone", () => {
  const body = rows.map(b => {
    const [d,t]=new Date(b.t+8*3600000).toISOString().replace("Z","+08:00").split("T");
    return [d,t,b.o,b.h,b.l,b.c,'"a,b"'].join(",");
  });
  assert.deepEqual(parseCSV("Date,Time,Open,High,Low,Close,Comment\n"+body.join("\n")), rows);
});
test("Invalid rows raise a clear error instead of silently dropping data", () => {
  const bad = s => () => parseCSV("time,open,high,low,close\n"+s);
  assert.throws(bad("2025-02-29,1,3,1,2"), /时间无效/);
  assert.throws(bad("2024-02-29,1,3,1,"), /价格有误/);
  assert.throws(bad("2025-02-28,1,1,1,2"), /矛盾/);
  assert.throws(bad("2025-02-28,1,3,1,2"), /至少/);
  assert.throws(bad("2025-02-28,1,3,1,2\n2025-02-28,1,3,1,2"), /重复/);
  assert.throws(() => parseCSV("foo,bar"), /表头/);
});
test("CSV output preserves quotes and treats formulas in notes as text", () => {
  assert.equal(escapeCSV('a"b,c'), '"a""b,c"');
  assert.equal(escapeCSV(" =2+2"), '"\' =2+2"');
  assert.equal(escapeCSV(-2), '"-2"');
});
