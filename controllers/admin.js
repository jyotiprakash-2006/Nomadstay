const Listing = require("../models/listing.js");
const Review = require("../models/review.js");
const User = require("../models/user.js");

module.exports.dashboard = async (req, res) => {
  const search = (req.query.search || "").trim();
  const query = {};

  if (search) {
    const safeRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    query.$or = [
      { title: safeRegex },
      { location: safeRegex },
      { country: safeRegex },
      { category: safeRegex },
    ];
  }

  const [listings, totalListings, totalReviews, totalUsers] = await Promise.all([
    Listing.find(query).populate("owner").sort({ _id: -1 }),
    Listing.countDocuments(),
    Review.countDocuments(),
    User.countDocuments(),
  ]);

  res.render("admin/dashboard.ejs", {
    listings,
    search,
    stats: {
      totalListings,
      totalReviews,
      totalUsers,
    },
  });
};
