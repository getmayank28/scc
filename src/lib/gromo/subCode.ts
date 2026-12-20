import { randomInt } from "crypto";
import { SUB_CODE_LENGTH } from "./link";

// Upper case and digits only: some banks' fields are case-insensitive.
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** A fresh random code for one GroMo click (server only). */
export function newSubCode(): string {
  let code = "";
  for (let i = 0; i < SUB_CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}
