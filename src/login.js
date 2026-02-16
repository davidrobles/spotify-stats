import { runLoginFlow } from "./auth.js";

async function main() {
  try {
    await runLoginFlow();
    console.log("Login successful. Tokens saved to .spotify-tokens.json");
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

main();
