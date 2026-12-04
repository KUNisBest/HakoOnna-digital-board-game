import assert from "node:assert/strict";
import test from "node:test";

import { screamPresentation } from "./screamPresentation.ts";

test("Scream presentation uses only the public room from the shared result", () => {
  assert.equal(screamPresentation(null), null);
  assert.deepEqual(
    screamPresentation({
      roomId: "2f-hall",
      roomName: "2F Hall",
      message: "箱女公开了房间。",
    }),
    {
      headline: "SCREAM",
      roomName: "2F Hall",
      detail: "箱女发出了声音 · 全桌公开房间",
      announcement: "SCREAM · 2F Hall · 箱女发出了声音",
    },
  );
});
