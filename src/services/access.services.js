"use strict";

import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { promisify } from "node:util";
import shopModel from "../models/shop.model.js";
import KeyTokenService from "./keyToken.services.js";
import { createTokenPair, verifyToken } from "../auth/authUtils.js";
import { RoleShop } from "../common/constant.js";
import getInfoData from "../utils/index.js";
import {
  AuthFailureError,
  BadRequestError,
  ConflictRequestError,
  ForbiddenError,
  InternalServerError,
} from "../core/error.response.js";
import { findByEmail } from "./shop.services.js";

const SALT_ROUNDS = 10;
const SHOP_PUBLIC_FIELDS = ["_id", "name", "email"];

const generateRsaKeyPair = promisify(crypto.generateKeyPair);
const generateKeyPair = () =>
  generateRsaKeyPair("rsa", {
    modulusLength: 4096,
    publicKeyEncoding: { type: "pkcs1", format: "pem" },
    privateKeyEncoding: { type: "pkcs1", format: "pem" },
  });

const signShopTokens = async (shop) => {
  const { publicKey, privateKey } = await generateKeyPair();
  const tokens = await createTokenPair(
    { userId: shop._id, email: shop.email },
    publicKey,
    privateKey,
  );
  return { publicKey, tokens };
};

const issueTokens = async (shop) => {
  const { publicKey, tokens } = await signShopTokens(shop);
  const savedPublicKey = await KeyTokenService.createKeyToken({
    userId: shop._id,
    publicKey,
    refreshToken: tokens.refreshToken,
  });
  if (!savedPublicKey) {
    throw new InternalServerError("Error creating key token");
  }

  return tokens;
};

const buildAuthResult = async (shop) => ({
  shop: getInfoData({ fields: SHOP_PUBLIC_FIELDS, object: shop }),
  tokens: await issueTokens(shop),
});

class AccessService {
  /*
  1. Check email chưa tồn tại
  2. Hash password, tạo shop
  3. Cấp token
  */
  signUp = async ({ name, email, password }) => {
    const holderShop = await findByEmail({ email });
    if (holderShop) {
      throw new ConflictRequestError("Error: Shop already registered !");
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const newShop = await shopModel.create({
      name,
      email,
      password: passwordHash,
      roles: [RoleShop.SHOP],
    });

    return buildAuthResult(newShop);
  };

  /*
  1. Check email tồn tại
  2. Match password
  3. Cấp token
  */
  login = async ({ email, password }) => {
    const foundShop = await findByEmail({ email });
    if (!foundShop) throw new BadRequestError("Shop not registered");

    const match = await bcrypt.compare(password, foundShop.password);
    if (!match) throw new AuthFailureError("Authentication Error");

    return buildAuthResult(foundShop);
  };

  logout = async ({ keyStore }) => {
    return KeyTokenService.removeKeyById(keyStore._id);
  };

  handleRefreshToken = async ({ refreshToken } = {}) => {
    if (typeof refreshToken !== "string" || !refreshToken) {
      throw new BadRequestError("Refresh token is required");
    }

    const keyStore = await KeyTokenService.findByRefreshToken(refreshToken);
    if (keyStore) {
      const claims = verifyToken(refreshToken, keyStore.publicKey);
      if (claims.userId !== String(keyStore.user) ||
          (claims.tokenType !== undefined && claims.tokenType !== "refresh")) {
        throw new AuthFailureError("Invalid refresh token");
      }

      const shop = await shopModel.findById(keyStore.user).select("email").lean();
      if (!shop) throw new AuthFailureError("Invalid refresh token");

      const { publicKey, tokens } = await signShopTokens(shop);
      const result = await KeyTokenService.rotateRefreshToken({
        keyStoreId: keyStore._id,
        previousRefreshToken: refreshToken,
        publicKey,
        refreshToken: tokens.refreshToken,
      });
      if (result.modifiedCount === 1) {
        return { user: { userId: shop._id, email: shop.email }, tokens };
      }
    }

    // Lookup and deletion share the same condition so a fresh login is safe.
    const result = await KeyTokenService.revokeByUsedRefreshToken(refreshToken);
    if (result.deletedCount === 1) {
      throw new ForbiddenError("Refresh token already used. Please log in again");
    }
    throw new AuthFailureError("Invalid refresh token");
  };
}

export default new AccessService();
