import { generateMnemonic, validateMnemonic, mnemonicToSeedSync } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english";
import { ed25519 } from "@noble/curves/ed25519";
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils";

const RECOVERY_DOMAIN_SALT = utf8ToBytes("sorakickers-platform-account-recovery-v1");
const RECOVERY_KEY_INFO = utf8ToBytes("ed25519-account-recovery-keypair");

export function generateRecoveryMnemonic(): string {
  return generateMnemonic(wordlist, 128);
}

export function normalizeMnemonic(mnemonic: string): string {
  return mnemonic.trim().toLowerCase().replace(/\s+/g, " ");
}

export function validateRecoveryMnemonic(mnemonic: string): boolean {
  const normalized = normalizeMnemonic(mnemonic);
  const words = normalized.split(" ").filter(Boolean);
  if (words.length !== 12) return false;
  return validateMnemonic(normalized, wordlist);
}

export function pickThreeVerificationPositions(): [number, number, number] {
  const positions = Array.from({ length: 12 }, (_, i) => i + 1);
  const randBytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(randBytes);
  for (let i = positions.length - 1; i > 0; i--) {
    const j = randBytes[i] % (i + 1);
    const tmp = positions[i];
    positions[i] = positions[j];
    positions[j] = tmp;
  }
  const selected = positions.slice(0, 3).sort((a, b) => a - b);
  return [selected[0], selected[1], selected[2]];
}

export function deriveRecoveryKeypair(mnemonic: string): {
  privateKey: Uint8Array;
  publicKeyHex: string;
} {
  const normalized = normalizeMnemonic(mnemonic);
  if (!validateRecoveryMnemonic(normalized)) {
    throw new Error("Invalid 12-word recovery phrase");
  }
  const seed = mnemonicToSeedSync(normalized, "");
  const privateKey = hkdf(sha256, seed, RECOVERY_DOMAIN_SALT, RECOVERY_KEY_INFO, 32);
  const publicKey = ed25519.getPublicKey(privateKey);
  seed.fill(0);
  return {
    privateKey,
    publicKeyHex: bytesToHex(publicKey),
  };
}

export function buildRecoveryChallengeMessage(params: {
  challengeId: string;
  nonce: string;
  usernameNormalized: string;
}): Uint8Array {
  return utf8ToBytes(
    `sorakickers:account-recovery:v1:${params.usernameNormalized}:${params.challengeId}:${params.nonce}`
  );
}

export function signRecoveryChallenge(
  mnemonic: string,
  params: { challengeId: string; nonce: string; usernameNormalized: string }
): string {
  const { privateKey } = deriveRecoveryKeypair(mnemonic);
  try {
    const msg = buildRecoveryChallengeMessage(params);
    const sig = ed25519.sign(msg, privateKey);
    return bytesToHex(sig);
  } finally {
    privateKey.fill(0);
  }
}

export function verifyRecoverySignature(
  publicKeyHex: string,
  params: { challengeId: string; nonce: string; usernameNormalized: string },
  signatureHex: string
): boolean {
  try {
    const msg = buildRecoveryChallengeMessage(params);
    return ed25519.verify(hexToBytes(signatureHex), msg, hexToBytes(publicKeyHex));
  } catch {
    return false;
  }
}
