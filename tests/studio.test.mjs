import assert from "node:assert/strict";
import test from "node:test";
import {silenceCount,speechMetrics} from "../src/legacy/studio.js";

test("speaking metrics count internal pauses over one second and use transcript time",()=>{
  const signal = new Float32Array(5400);
  signal.fill(.1,1100,1300);
  signal.fill(.1,2300,2500);
  signal.fill(.1,3700,4000);
  assert.equal(silenceCount(signal,1000),1);
  assert.deepEqual(speechMetrics("Um, I think we should go.",30),{rate:12,fillers:1});
});
