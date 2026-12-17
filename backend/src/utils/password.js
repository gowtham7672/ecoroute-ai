import bcrypt from "bcryptjs";
export const hash = (password) => bcrypt.hash(password, 12);
export const verify = (password, digest) => bcrypt.compare(password, digest);
