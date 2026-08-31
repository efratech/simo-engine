import * as CryptoJS from 'crypto-js';

const decrypt = (encrypted: string): string => {
  return CryptoJS.AES.decrypt(
    encrypted,
    process.env.INTEGRATION_ENCRYPTION_SECRET!,
  ).toString(CryptoJS.enc.Utf8);
};

export default decrypt;
