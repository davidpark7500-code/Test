/**
 * Manage household members from the command line (the in-app onboarding arrives in milestone 5).
 *   npm run member -- list
 *   npm run member -- add "Samantha" +15551234567 [--carrier verizon] [--dedicated +15557654321]
 *   npm run member -- remove <id>
 */
import { loadConfig } from "../config.js";
import { openDatabase } from "../db.js";
import { Store } from "../store.js";

const cfg = loadConfig();
const store = new Store(await openDatabase(cfg.databaseUrl, cfg.databaseAuthToken), { maxMembers: cfg.maxMembers, sharedNumber: cfg.sharedNumber });
const [cmd, ...rest] = process.argv.slice(2);

function flag(name: string): string | undefined {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
}

switch (cmd) {
  case "add": {
    const [name, cell] = rest;
    if (!name || !cell) {
      console.error('Usage: npm run member -- add "Name" +15551234567 [--carrier att|verizon|tmobile] [--dedicated +1...]');
      process.exit(1);
    }
    const m = await store.addMember({ name, cellNumber: cell, carrier: flag("carrier") ?? null, dedicatedNumber: flag("dedicated") ?? null });
    console.log("Added:", m);
    break;
  }
  case "remove": {
    console.log((await store.removeMember(rest[0] ?? "")) ? "Removed." : "No member with that id.");
    break;
  }
  case "list":
  default: {
    const members = await store.listMembers();
    if (!members.length) console.log("No members yet.");
    for (const m of members) console.log(`${m.id}  ${m.name.padEnd(14)} cell ${m.cellNumber}${m.dedicatedNumber ? `  dedicated ${m.dedicatedNumber}` : ""}${m.ringsIpad ? "" : "  (does not ring iPad)"}`);
  }
}
