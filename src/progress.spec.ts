import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createProgressRenderer } from "./progress.ts";

class FakeStream extends Writable {
  isTTY: boolean;
  chunks: string[] = [];

  constructor({ isTTY }: { isTTY: boolean }) {
    super();
    this.isTTY = isTTY;
  }

  override _write(
    chunk: Buffer | string,
    _enc: BufferEncoding,
    cb: (err?: Error | null) => void,
  ): void {
    this.chunks.push(chunk.toString());
    cb();
  }

  output(): string {
    return this.chunks.join("");
  }
}

describe("createProgressRenderer (non-TTY branch)", () => {
  it("emits a plain [INFO] line on phaseStart", () => {
    const stream = new FakeStream({ isTTY: false });
    const renderer = createProgressRenderer(stream);
    renderer.emit({ kind: "phaseStart", phase: "Planning" });
    renderer.close();
    expect(stream.output()).toBe("[INFO] Planning: started\n");
  });

  it("emits one [INFO] line listing the dispatched sub-topics", () => {
    const stream = new FakeStream({ isTTY: false });
    const renderer = createProgressRenderer(stream);
    renderer.emit({
      kind: "researchersDispatched",
      subtopics: ["A's strengths", "B's strengths"],
    });
    renderer.close();
    expect(stream.output()).toBe(
      "[INFO] dispatched 2 researchers: A's strengths | B's strengths\n",
    );
  });

  it("emits a single [INFO] line per researcherUpdate, including index, status, and search count", () => {
    const stream = new FakeStream({ isTTY: false });
    const renderer = createProgressRenderer(stream);
    renderer.emit({
      kind: "researcherUpdate",
      index: 1,
      subtopic: "A's strengths",
      searches: 2,
      max: 5,
      status: "running",
    });
    renderer.emit({
      kind: "researcherUpdate",
      index: 1,
      subtopic: "A's strengths",
      searches: 4,
      max: 5,
      status: "done",
    });
    renderer.close();
    expect(stream.output()).toBe(
      "[INFO] researcher [1] A's strengths — running, search 2/5\n" +
        "[INFO] researcher [1] A's strengths — done, search 4/5\n",
    );
  });

  it("emits warnings as [WARN] lines so they're greppable", () => {
    const stream = new FakeStream({ isTTY: false });
    const renderer = createProgressRenderer(stream);
    renderer.emit({
      kind: "warning",
      message: 'researcher failed for sub-topic "X"',
    });
    renderer.close();
    expect(stream.output()).toBe(
      '[WARN] researcher failed for sub-topic "X"\n',
    );
  });

  it("emits a plain [INFO] line on phaseEnd", () => {
    const stream = new FakeStream({ isTTY: false });
    const renderer = createProgressRenderer(stream);
    renderer.emit({ kind: "phaseEnd", phase: "Planning" });
    renderer.close();
    expect(stream.output()).toBe("[INFO] Planning: done\n");
  });
});
