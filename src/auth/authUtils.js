"use strict";

import jwt from "jsonwebtoken";
import { asyncHandle } from "../helpers/asyncHandler.js";
import { AuthFailureError } from "../core/error.response.js";
import keyTokenServices from "../services/keyToken.services.js";

const HEADER = {
  API_KEY: "x-api-key",
  CLIENT_ID: "x-client-id",
  AUTHORIZATION: "authorization",
};

export const createTokenPair = async (payload, publicKey, privateKey) => {
  const accessToken = jwt.sign({ ...payload, tokenType: "access" }, privateKey, {
    algorithm: "RS256",
    expiresIn: "2 days",
  });

  const refreshToken = jwt.sign({ ...payload, tokenType: "refresh" }, privateKey, {
    algorithm: "RS256",
    expiresIn: "7 days",
  });

  // ném lỗi nếu publicKey không khớp privateKey
  jwt.verify(accessToken, publicKey, { algorithms: ["RS256"] });

  return { accessToken, refreshToken };
};

export const verifyToken = (token, publicKey) => {
  try {
    return jwt.verify(token, publicKey, { algorithms: ["RS256"] });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new AuthFailureError("Invalid or expired token");
    }
    throw error;
  }
};

export const authentication = asyncHandle(async (req, res, next) => {
  const userId = req.header(HEADER.CLIENT_ID);
  const authorization = req.header(HEADER.AUTHORIZATION);
  const accessToken = authorization?.replace(/^Bearer\s+/i, "");
  if (!userId || !/^[a-f\d]{24}$/i.test(userId) || !accessToken) {
    throw new AuthFailureError("Invalid request");
  }

  const keyStore = await keyTokenServices.findByUserId(userId);
  if (!keyStore || accessToken === keyStore.refreshToken) {
    throw new AuthFailureError("Invalid access token");
  }

  const claims = verifyToken(accessToken, keyStore.publicKey);
  if (claims.userId !== userId ||
      (claims.tokenType !== undefined && claims.tokenType !== "access")) {
    throw new AuthFailureError("Invalid access token");
  }
  req.keyStore = keyStore;
  return next();
});
