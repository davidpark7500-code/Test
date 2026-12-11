/**
 * Manage household members from the command line (the in-app onboarding arrives in milestone 5).
 *   npm run member -- list
 *   npm run member -- add "Samantha" +15551234567 --carrier att|verizon|tmobile [--dedicated +15557654321]
 *   npm run member -- forwarding "Samantha" [--ring 15]   (prints the exact codes to dial on her phone)
 *   npm run member -- remove <id>
 */
import { loadConfig } from "../config.js";
import { forwardingGuide, parseCarrier } from "../carriers.js";
import { openStore } from "../context.js";

const cfg = loadConfig();
const store = await openStore(cfg);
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
  case "forwarding": {
    const key = (rest[0] ?? "").toLowerCase();
    const m = (await store.listMembers()).find((x) => x.id === rest[0] || x.name.toLowerCase() === key);
    if (!m) { console.error("No member with that name or id. Try: npm run member -- list"); process.exit(1); }
    const carrier = parseCarrier(m.carrier);
    if (!carrier) { console.error(`Set ${m.name}'s carrier first (remove and re-add with --carrier att|verizon|tmobile).`); process.exit(1); }
    const house = (await store.getSettings()).sharedNumber;
    if (!house && !m.dedicatedNumber) { console.error("Set up the house number first (in the app, or SHARED_PHONE_NUMBER)."); process.exit(1); }
    const g = forwardingGuide(carrier, (m.dedicatedNumber ?? house)!, {
      ringDelaySeconds: flag("ring") ? Number(flag("ring")) : undefined,
      iPadRingSeconds: cfg.ringTimeoutSeconds,
    });
    console.log(`\n${m.name} (${g.carrierName}) → forward to ${g.houseNumber}\n`);
    console.log("Turn on (dial each on " + m.name + "'s phone, press Call):");
    for (const s of g.enable) console.log(`  ${s.dial.padEnd(26)} ${s.label}`);
    if (g.check.length) {
      console.log("\nCheck it's on:");
      for (const s of g.check) console.log(`  ${s.dial.padEnd(26)} ${s.label}`);
    }
    console.log("\nTurn off:");
    for (const s of g.disable) console.log(`  ${s.dial.padEnd(26)} ${s.label}`);
    console.log(`\nRing delay: ${g.ringDelay.note}`);
    console.log(`A caller waits up to about ${g.estimatedCallerWaitSeconds}s before voicemail (${g.ringDelay.seconds}s on the cell + ${cfg.ringTimeoutSeconds}s on the iPad).`);
    for (const n of g.notes) console.log(`- ${n}`);
    console.log("\nThen test: call this cell from another phone, don't answer, and confirm the iPad rings.\n");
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
