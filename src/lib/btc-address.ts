import { HDKey } from "@scure/bip32";
import { base58check, bech32 } from "@scure/base";
import { sha256 } from "@noble/hashes/sha256";
import { ripemd160 } from "@noble/hashes/ripemd160";

const b58c = base58check(sha256);

// SLIP-0132 version bytes:
// zpub (BIP84 mainnet native SegWit P2WPKH) = 0x04b24746
// vpub (BIP84 testnet native SegWit P2WPKH) = 0x045f1cf6
// xpub (BIP32 mainnet standard)             = 0x0488b21e
// tpub (BIP32 testnet standard)             = 0x043587cf
const ZPUB_PREFIX = [0x04, 0xb2, 0x47, 0x46];
const VPUB_PREFIX = [0x04, 0x5f, 0x1c, 0xf6];
const XPUB_PREFIX = [0x04, 0x88, 0xb2, 0x1e];
const TPUB_PREFIX = [0x04, 0x35, 0x87, 0xcf];

function bytesEq4(a: Uint8Array, b: number[]): boolean {
  return a.length >= 4 && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

function hash160(pubKey: Uint8Array): Uint8Array {
  return ripemd160(sha256(pubKey));
}

export interface DerivedBtcAddress {
  address: string;
  derivationPath: string;
  derivationIndex: number;
  network: "mainnet" | "testnet";
}

/**
 * Derives a native SegWit P2WPKH receiving address (bc1q... for mainnet zpub,
 * tb1q... for testnet vpub) at external chain m/0/<index>.
 * Matches Electrum Standard SegWit wallet "Addresses -> Receiving" 100%.
 */
export function deriveElectrumReceiveAddress(
  extendedPubKey: string,
  index: number
): DerivedBtcAddress {
  if (!Number.isInteger(index) || index < 0 || index > 2147483647) {
    throw new Error("Invalid BIP84 derivation index");
  }

  const raw = b58c.decode(extendedPubKey.trim());
  if (raw.length !== 78) {
    throw new Error("Invalid extended public key length");
  }

  let network: "mainnet" | "testnet" = "mainnet";
  const normalized = new Uint8Array(raw);

  if (bytesEq4(raw, ZPUB_PREFIX)) {
    normalized.set(XPUB_PREFIX, 0);
    network = "mainnet";
  } else if (bytesEq4(raw, VPUB_PREFIX)) {
    normalized.set(TPUB_PREFIX, 0);
    network = "testnet";
  } else if (bytesEq4(raw, XPUB_PREFIX)) {
    network = "mainnet";
  } else if (bytesEq4(raw, TPUB_PREFIX)) {
    network = "testnet";
  } else {
    throw new Error("Unsupported extended public key prefix (expected zpub/vpub/xpub/tpub)");
  }

  const hd = HDKey.fromExtendedKey(b58c.encode(normalized));
  const child = hd.deriveChild(0).deriveChild(index);
  if (!child.publicKey) {
    throw new Error("Could not derive child public key");
  }

  const pubKeyHash = hash160(child.publicKey);
  const words = [0, ...bech32.toWords(pubKeyHash)]; // SegWit v0
  const hrp = network === "mainnet" ? "bc" : "tb";
  const address = bech32.encode(hrp, words);

  return {
    address,
    derivationPath: `m/0/${index}`,
    derivationIndex: index,
    network,
  };
}

/**
 * Validates a Bitcoin destination address (bc1q / bc1p / legacy 1... / P2SH 3...).
 */
export function isValidBitcoinAddress(addr: string): boolean {
  const s = addr.trim();
  if (/^(bc1|tb1)[a-z0-9]{25,87}$/i.test(s)) return true;
  if (/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(s)) return true;
  return false;
}
