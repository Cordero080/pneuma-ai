// READS/WRITES conversation.json.
// ROUTES call these functions instead of touching the filesystem themselves.

import fs from "fs/promises"; // promise based file I/O - use 'await', not callbacks
import path from "path";
import { fileURLToPath } from "url"; // turns import.meta.url ( a file:// URL) into a real path

// ES modules don't gie you _dirname for free - rebuild it from the files own URL.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// THis file is in server/stores/, so data/ is TWO levels up: stores -> server-> project root. 
const DATA_PATH = path.join(__dirname, "..", "..", "data", "conversations.json");

// READ + parse the whole file into its object shape: { conversations: [...] }.
// If the file is missing or unreadable, return a safe empty shape instead of throwing.
async function readParsed() {
  try {
    const raw = await  fs.readFile(DATA_PATH, "utf-8");
    return JSON.parse(raw);
  } catch {
    return { conversations: [] };
  }
}

// Return just the array of conversations (what most callers want).
export async function readAll() {
  const parsed = await readParsed();
  return parsed.conversations || [];
// guard in case the key is absent
}
// Find one conversation by id, or undefined if none match.
export async function getById(id) {
  const conversations = await readAll();
  return conversations.find((c) => c.id === id); // .find -> first match or undefined
}

// Delete by id. Returns true if something was removed, false if the id wasn't found.
export async function remove(id) {
  const parsed =  await readParsed();
  const i = parsed.conversations.findIndex((c) => c.id === id);
  if (i === -1) return false; // not found-- nothing to do
  parsed.conversations.splice(i, 1);
  await fs.writeFile(DATA_PATH, JSON.stringify(parsed, null, 2)) // persist ( 2 =indent spaces)
  return true;
}