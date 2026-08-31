import * as CryptoJS from 'crypto-js';

const encrypt = (encrypted: string): string => {
  return CryptoJS.AES.encrypt(
    encrypted,
    process.env.INTEGRATION_ENCRYPTION_SECRET!,
  ).toString();
};

export default encrypt;
