const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const siteSettingSchema = new Schema({
  key: {
    type: String,
    default: "global",
    unique: true,
  },
  siteName: {
    type: String,
    default: "NomadStay",
    trim: true,
  },
  tagline: {
    type: String,
    default: "Discover unique stays around the world",
    trim: true,
  },
  announcementBanner: {
    type: String,
    default: "",
    trim: true,
  },
  autoApproveListings: {
    type: Boolean,
    default: false,
  },
  contactEmail: {
    type: String,
    default: "support@nomadstay.com",
    trim: true,
  },
  contactPhone: {
    type: String,
    default: "+91 73268 22573",
    trim: true,
  },
  contactAddress: {
    type: String,
    default: "Bengaluru, India",
    trim: true,
  },
  aboutContent: {
    type: String,
    default:
      "NomadStay connects travelers with thoughtfully curated stays, cabins, beachfront homes, and city retreats across the globe.",
    trim: true,
  },
  footerText: {
    type: String,
    default: "© NomadStay Private Limited",
    trim: true,
  },
  privacyContent: {
    type: String,
    default:
      "NomadStay respects your privacy and protects your account credentials and personal details using secure authentication practices.",
    trim: true,
  },
  termsContent: {
    type: String,
    default:
      "By using NomadStay, guests and hosts agree to provide accurate property information, respectful reviews, and follow platform community standards.",
    trim: true,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

siteSettingSchema.statics.getSettings = async function () {
  let settings = await this.findOne({ key: "global" });
  if (!settings) {
    settings = await this.findOneAndUpdate(
      { key: "global" },
      { $setOnInsert: { key: "global" } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
  }
  return settings;
};

module.exports = mongoose.model("SiteSetting", siteSettingSchema);
