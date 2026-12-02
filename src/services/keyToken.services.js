"use strict";

import { Types } from "mongoose";
import keytokenModel from "../models/keytoken.model.js";

class KeyTokenService {
  // mỗi shop chỉ có 1 bản ghi key: tạo mới hoặc ghi đè
  createKeyToken = async ({ userId, publicKey, refreshToken }) => {
    const tokens = await keytokenModel.findOneAndUpdate(
      { user: userId },
      { publicKey, refreshTokensUsed: [], refreshToken },
      { upsert: true, returnDocument: "after" },
    );
    return tokens?.publicKey;
  };

  findByUserId = async (userId) => {
    return await keytokenModel
      .findOne({ user: new Types.ObjectId(userId) })
      .lean();
  };

  removeKeyById = async (id) => {
    return await keytokenModel.deleteOne({ _id: id });
  };

  findByRefreshToken = (refreshToken) => {
    return keytokenModel.findOne({ refreshToken }).lean();
  };

  rotateRefreshToken = ({ keyStoreId, previousRefreshToken, publicKey, refreshToken }) => {
    return keytokenModel.updateOne(
      { _id: keyStoreId, refreshToken: previousRefreshToken },
      {
        $set: { publicKey, refreshToken },
        $addToSet: { refreshTokensUsed: previousRefreshToken },
      },
    );
  };

  revokeByUsedRefreshToken = (refreshToken) => {
    return keytokenModel.deleteOne({ refreshTokensUsed: refreshToken });
  };
}

export default new KeyTokenService();
