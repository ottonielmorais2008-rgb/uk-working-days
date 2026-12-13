// Refresh the bundled copy of the GOV.UK bank holidays: npm run snapshot
import { writeFileSync } from "node:fs";

const SOURCE = "https://www.gov.uk/bank-holidays.json";
const response = await fetch(SOURCE, { headers: { Accept: "application/json" } });
if (!response.ok) throw new Error(`GOV.UK answered HTTP ${response.status}`);
const data = await response.json();
const today = new Date().toISOString().slice(0, 10);
writeFileSync(
  new URL("../src/data/bank-holidays-snapshot.json", import.meta.url),
  JSON.stringify({ source: SOURCE, fetchedOn: today, data }, null, 1) + "\n",
);
console.log("Saved snapshot of", SOURCE, "fetched on", today);
