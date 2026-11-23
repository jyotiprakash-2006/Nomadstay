const mongoose = require("mongoose");
const initData = require("./data.js");
const Listing = require("../models/listing.js");

const MONGO_URL = "mongodb://127.0.0.1:27017/nomadStay";

main()
  .then(() => {
    console.log("connected into DB");
  })
  .catch((err) => {
    console.log(err);
  });

async function main() {
  await mongoose.connect(MONGO_URL);
}

const initDB = async () => {
  await Listing.deleteMany({});

  initData.data = initData.data.map((obj) => ({
    ...obj,
    owner: "69eb884dbb683aa74f4eefe8",
  }));

  await Listing.insertMany(initData.data);

  console.log("data was initialise");
};

initDB();
