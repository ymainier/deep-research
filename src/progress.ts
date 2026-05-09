import type { Writable } from "node:stream";

export type ProgressEvent =
  | { kind: "phaseStart"; phase: string }
  | { kind: "phaseEnd"; phase: string }
  | { kind: "researchersDispatched"; subtopics: string[] }
  | {
      kind: "researcherUpdate";
      index: number;
      subtopic: string;
      searches: number;
      max: number;
      status: "running" | "done" | "failed";
    }
  | { kind: "warning"; message: string };

export type ProgressRenderer = {
  emit(event: ProgressEvent): void;
  close(): void;
};

type StreamWithTTY = (Writable | NodeJS.WriteStream) & { isTTY?: boolean };

export function createProgressRenderer(
  stream: StreamWithTTY,
): ProgressRenderer {
  if (stream.isTTY === true && isWriteStream(stream)) {
    return createTtyRenderer(stream);
  }
  return createPlainRenderer(stream);
}

function isWriteStream(stream: StreamWithTTY): stream is NodeJS.WriteStream {
  return (
    typeof (stream as NodeJS.WriteStream).cursorTo === "function" &&
    typeof (stream as NodeJS.WriteStream).clearLine === "function" &&
    typeof (stream as NodeJS.WriteStream).moveCursor === "function"
  );
}

function createTtyRenderer(stream: NodeJS.WriteStream): ProgressRenderer {
  const researchers = new Map<
    number,
    { subtopic: string; searches: number; max: number; status: string }
  >();
  let prevBlockLines = 0;

  const clearBlock = () => {
    if (prevBlockLines === 0) return;
    stream.moveCursor(0, -prevBlockLines);
    stream.cursorTo(0);
    stream.clearScreenDown();
    prevBlockLines = 0;
  };

  const drawBlock = () => {
    if (researchers.size === 0) return;
    const lines: string[] = [];
    for (const [index, r] of [...researchers.entries()].sort(
      ([a], [b]) => a - b,
    )) {
      lines.push(
        `  [${index}] ${r.subtopic}  [${r.status}, search ${r.searches}/${r.max}]`,
      );
    }
    stream.write(lines.join("\n") + "\n");
    prevBlockLines = lines.length;
  };

  const anchor = (line: string) => {
    clearBlock();
    stream.write(line);
    drawBlock();
  };

  return {
    emit(event) {
      switch (event.kind) {
        case "phaseStart":
          anchor(`▶ ${event.phase}\n`);
          break;
        case "phaseEnd":
          anchor(`✓ ${event.phase}\n`);
          break;
        case "researchersDispatched":
          anchor(
            `▶ Researchers (${event.subtopics.length}): ${event.subtopics.join(" | ")}\n`,
          );
          break;
        case "researcherUpdate":
          researchers.set(event.index, {
            subtopic: event.subtopic,
            searches: event.searches,
            max: event.max,
            status: event.status,
          });
          clearBlock();
          drawBlock();
          break;
        case "warning":
          anchor(`! ${event.message}\n`);
          break;
      }
    },
    close() {
      // Leave the final status block visible; just ensure subsequent
      // writes don't overlap by ending with a newline if needed.
    },
  };
}

function createPlainRenderer(stream: StreamWithTTY): ProgressRenderer {
  return {
    emit(event) {
      stream.write(formatPlain(event));
    },
    close() {
      // no-op for the plain branch
    },
  };
}

export function createJsonlTraceRenderer(stream: Writable): ProgressRenderer {
  return {
    emit(event) {
      stream.write(
        JSON.stringify({ ts: new Date().toISOString(), ...event }) + "\n",
      );
    },
    close() {
      // no-op; closing the file descriptor is the caller's job
    },
  };
}

export function combineRenderers(
  ...renderers: ProgressRenderer[]
): ProgressRenderer {
  return {
    emit(event) {
      for (const r of renderers) r.emit(event);
    },
    close() {
      for (const r of renderers) r.close();
    },
  };
}

function formatPlain(event: ProgressEvent): string {
  switch (event.kind) {
    case "phaseStart":
      return `[INFO] ${event.phase}: started\n`;
    case "phaseEnd":
      return `[INFO] ${event.phase}: done\n`;
    case "researchersDispatched":
      return `[INFO] dispatched ${event.subtopics.length} researcher${
        event.subtopics.length === 1 ? "" : "s"
      }: ${event.subtopics.join(" | ")}\n`;
    case "researcherUpdate":
      return `[INFO] researcher [${event.index}] ${event.subtopic} — ${event.status}, search ${event.searches}/${event.max}\n`;
    case "warning":
      return `[WARN] ${event.message}\n`;
  }
}
