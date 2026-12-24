// Runs in Node, not Bun. dependency-cruiser parses with TypeScript's
// synchronous API, which crashes in Bun (oven-sh/bun#39747), and loading it
// there starts a compiler process that never exits.
import { json } from "node:stream/consumers";
import {
  allExtensions,
  cruise,
  type ICruiseOptions,
  type ICruiseResult,
} from "dependency-cruiser";

const TYPESCRIPT = /\.tsx?$/;

/**
 * The graph of the given files. Without a compiler it can use,
 * dependency-cruiser skips TypeScript files and finds nothing wrong, so that
 * fails here instead.
 */
export async function cruiseSources(
  files: string[],
  options: ICruiseOptions,
): Promise<ICruiseResult> {
  for (const extension of [".ts", ".tsx"]) {
    if (!allExtensions.some((e) => e.extension === extension && e.available))
      throw new Error(`dependency-cruiser cannot read ${extension} files.`);
  }
  const { output: graph } = await cruise(files, options);
  if (typeof graph === "string")
    throw new Error("dependency-cruiser returned a report, not a graph");
  if (!graph.modules.some(({ source }) => TYPESCRIPT.test(source)))
    throw new Error("dependency-cruiser found no TypeScript modules.");
  return graph;
}

// The tests run in Bun, so they start this file in Node: files and options in
// on stdin, the graph out on stdout.
if (import.meta.main) {
  const [files, options] = (await json(process.stdin)) as [
    string[],
    ICruiseOptions,
  ];
  process.stdout.write(JSON.stringify(await cruiseSources(files, options)));
}
