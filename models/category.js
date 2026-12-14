const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const DEFAULT_CATEGORIES = [
  { name: "Trending", icon: "fa-solid fa-fire", order: 1 },
  { name: "Rooms", icon: "fa-solid fa-bed", order: 2 },
  { name: "Iconic Cities", icon: "fa-solid fa-city", order: 3 },
  { name: "Mountains", icon: "fa-solid fa-mountain", order: 4 },
  { name: "Pools", icon: "fa-solid fa-person-swimming", order: 5 },
  { name: "Castles", icon: "fa-solid fa-chess-rook", order: 6 },
  { name: "Camping", icon: "fa-solid fa-campground", order: 7 },
  { name: "Farms", icon: "fa-solid fa-cow", order: 8 },
  { name: "Arctic", icon: "fa-solid fa-snowflake", order: 9 },
  { name: "Domes", icon: "fa-solid fa-igloo", order: 10 },
  { name: "Boats", icon: "fa-solid fa-ship", order: 11 },
  { name: "Nature", icon: "fa-solid fa-tree", order: 12 },
  { name: "Beach", icon: "fa-solid fa-umbrella-beach", order: 13 },
  { name: "Lakefront", icon: "fa-solid fa-water", order: 14 },
  { name: "Cabins", icon: "fa-solid fa-house", order: 15 },
  { name: "Glamping", icon: "fa-solid fa-tent", order: 16 },
  { name: "Luxury", icon: "fa-solid fa-hotel", order: 17 },
  { name: "Villas", icon: "fa-solid fa-house-chimney", order: 18 },
];

const categorySchema = new Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  icon: {
    type: String,
    default: "fa-solid fa-tag",
    trim: true,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  order: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

let defaultsPromise = null;

categorySchema.statics.ensureDefaults = async function () {
  if (!defaultsPromise) {
    defaultsPromise = (async () => {
      const count = await this.countDocuments();
      if (count === 0) {
        try {
          await this.insertMany(DEFAULT_CATEGORIES, { ordered: false });
        } catch (err) {
          if (err.code !== 11000) throw err;
        }
      }
    })().catch((err) => {
      defaultsPromise = null;
      throw err;
    });
  }
  return defaultsPromise;
};

module.exports = mongoose.model("Category", categorySchema);
module.exports.DEFAULT_CATEGORIES = DEFAULT_CATEGORIES;
