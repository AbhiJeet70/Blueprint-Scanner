import { createMcpHandler } from "mcp-handler";
import { manualSearch, searchPlace } from "@/lib/library";
import { useOne } from "@/lib/limit";
import { addTools, INSTRUCTIONS } from "@/lib/mcp";
import { loadPassages } from "@/lib/pages";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Lets other AI apps look things up in the manuals, through the Model Context Protocol. */
function handler(request: Request) {
  const sources = {
    passages: loadPassages,
    search: () => (searchPlace() ? manualSearch() : null),
    spend: async () => (await useOne(request, "search")).refused,
  };
  return createMcpHandler((server) => addTools(server, sources), {
    serverInfo: { name: "partsscribe", version: "1.0.0" },
    instructions: INSTRUCTIONS,
    maxSubscriptions: 0,
  })(request);
}

export { handler as GET, handler as POST };
