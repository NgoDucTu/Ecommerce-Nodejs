"use strict";

import mongoose from "mongoose";
import config from "../configs/config.db.js";
import initApiKey from "../configs/init.apikey.js";

const { host, port, name } = config.db;
const connectString = `mongodb://${host}:${port}/${name}`;

export const connectDatabase = async () => {
  await mongoose.connect(connectString, {
    maxPoolSize: 50,
    serverSelectionTimeoutMS: 5000,
  });
  try {
    await initApiKey();
  } catch (error) {
    await mongoose.disconnect();
    throw error;
  }
  console.log("Connected to MongoDB");
};
