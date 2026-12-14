// The full test's scoreboard. Every step prints one line, PASS, FAIL or SKIP,
// and at the end the summary counts them and lists every step that did not pass.

type Outcome = "PASS" | "FAIL" | "SKIP";

type StepResult = {
  area: string;
  name: string;
  outcome: Outcome;
  detail: string;
};

const results: StepResult[] = [];
let currentArea = "";

// Thrown when a check inside a step does not hold
export class CheckFailed extends Error {}

// Thrown when a step cannot run because an earlier step failed (for example, no tenant was created)
export class SkipStep extends Error {}

export function startArea(title: string) {
  currentArea = title;
  console.log("");
  console.log(`=== ${title} ===`);
}

// Runs one step. A failed step never stops the test: the next steps still run.
// The step may return a short note, which is printed after PASS.
export async function step(name: string, run: () => Promise<string | void>) {
  try {
    const note = await run();
    record("PASS", name, note ?? "");
  } catch (error) {
    if (error instanceof SkipStep) {
      record("SKIP", name, error.message);
    } else {
      record("FAIL", name, error instanceof Error ? error.message : "unknown error");
    }
  }
}

function record(outcome: Outcome, name: string, detail: string) {
  results.push({ area: currentArea, name, outcome, detail });
  const icon = outcome === "PASS" ? "✅" : outcome === "FAIL" ? "❌" : "⏭️";
  console.log(`${icon} ${outcome}  ${name}${detail ? `  (${detail})` : ""}`);
}

// Stops the step with a clear message when something is not as expected
export function check(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new CheckFailed(message);
  }
}

// Gives back a value an earlier step saved, or skips this step when that step failed
export function need<Value>(value: Value | null | undefined, what: string): Value {
  if (value === null || value === undefined) {
    throw new SkipStep(`skipped: needs ${what} from an earlier step`);
  }
  return value;
}

// Prints the summary and says whether every step passed
export function printSummary(): boolean {
  const count = (outcome: Outcome) => results.filter((result) => result.outcome === outcome).length;
  const notPassed = results.filter((result) => result.outcome !== "PASS");

  console.log("");
  console.log("=== Summary ===");
  console.log(`Steps: ${results.length}   Passed: ${count("PASS")}   Failed: ${count("FAIL")}   Skipped: ${count("SKIP")}`);
  for (const result of notPassed) {
    console.log(`${result.outcome}  [${result.area}] ${result.name}: ${result.detail}`);
  }
  console.log(notPassed.length === 0 ? "RESULT: ALL PASSED ✅" : "RESULT: SOMETHING FAILED ❌ (see the lines above)");
  return notPassed.length === 0;
}
