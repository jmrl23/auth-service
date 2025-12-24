import { JWK } from 'jose';

export type Digest = {
  sha256?: Buffer;
  sha512?: Buffer;
};

export interface KmsProvider {
  getJwks(): Promise<JWK[]>;

  sign(versionName: string, digest: Digest): Promise<string>;

  createDigest(
    hashAlgorithm: string,
    data: Buffer | string,
  ): Record<string, Buffer>;

  getHash(algorithm: string): string;
}
