import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

@Injectable()
export class PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derivedKey = await this.deriveKey(password, salt);

    return `scrypt$${salt}$${derivedKey.toString('hex')}`;
  }

  async verify(password: string, encodedHash: string): Promise<boolean> {
    const [algorithm, salt, key] = encodedHash.split('$');
    if (algorithm !== 'scrypt' || !salt || !key) return false;

    const storedKey = Buffer.from(key, 'hex');
    if (storedKey.length !== 64) return false;

    return timingSafeEqual(storedKey, await this.deriveKey(password, salt));
  }

  private deriveKey(password: string, salt: string): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      scryptCallback(password, salt, 64, (error, key) => {
        if (error) reject(error);
        else resolve(key);
      });
    });
  }
}
