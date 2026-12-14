const mongoose = require("mongoose");
const User = require("../models/user.js");
const Listing = require("../models/listing.js");
const Review = require("../models/review.js");
const Category = require("../models/category.js");
const SiteSetting = require("../models/siteSetting.js");

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wantsJson(req) {
  const accept = req.headers.accept || "";
  return req.xhr || (accept.includes("application/json") && !accept.includes("text/html"));
}

function respondError(req, res, statusCode, message, redirectPath) {
  if (wantsJson(req)) {
    return res.status(statusCode).json({ error: message });
  }
  req.flash("error", message);
  return res.redirect(redirectPath);
}

// ================= 1. DASHBOARD ANALYTICS =================
module.exports.analytics = async (req, res) => {
  const [
    totalUsers,
    totalAdmins,
    totalSuperAdmins,
    blockedUsers,
    totalListings,
    approvedListings,
    pendingListings,
    rejectedListings,
    totalReviews,
    recentUsersRaw,
    pendingList,
    recentReviewsRaw,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: "admin" }),
    User.countDocuments({ role: "superadmin" }),
    User.countDocuments({ isBlocked: true }),
    Listing.countDocuments(),
    Listing.countDocuments({ $or: [{ status: "approved" }, { status: { $exists: false } }] }),
    Listing.countDocuments({ status: "pending" }),
    Listing.countDocuments({ status: "rejected" }),
    Review.countDocuments(),
    User.find().select("username email role isBlocked createdAt").sort({ _id: -1 }).limit(8).lean(),
    Listing.find({ status: "pending" })
      .populate("owner", "username email")
      .sort({ _id: -1 })
      .limit(5)
      .lean(),
    Review.find().populate("author", "username").sort({ _id: -1 }).limit(5).lean(),
  ]);

  const recentUsers = recentUsersRaw.map((u) => ({
    ...u,
    joinedAt: u.createdAt || u._id.getTimestamp(),
  }));

  const reviewIds = recentReviewsRaw.map((r) => r._id);
  const relatedListings = reviewIds.length
    ? await Listing.find({ reviews: { $in: reviewIds } }).select("title reviews").lean()
    : [];

  const listingByReviewId = new Map();
  for (const l of relatedListings) {
    for (const rId of l.reviews || []) {
      listingByReviewId.set(rId.toString(), { _id: l._id, title: l.title });
    }
  }

  const recentReviews = recentReviewsRaw.map((r) => ({
    ...r,
    listing: listingByReviewId.get(r._id.toString()) || null,
  }));

  res.render("superAdmin/dashboard.ejs", {
    activeTab: "overview",
    stats: {
      totalUsers,
      totalAdmins,
      totalSuperAdmins,
      totalAllAdmins: totalAdmins + totalSuperAdmins,
      blockedUsers,
      totalListings,
      approvedListings,
      pendingListings,
      rejectedListings,
      totalReviews,
    },
    recentUsers,
    pendingList,
    recentReviews,
  });
};

// ================= 2. USER MANAGEMENT =================
module.exports.listUsers = async (req, res) => {
  const search = (req.query.search || "").trim();
  const roleFilter = (req.query.role || "all").trim();
  const statusFilter = (req.query.status || "all").trim();

  const query = {};
  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), "i");
    query.$or = [{ username: safeRegex }, { email: safeRegex }];
  }
  if (["user", "admin", "superadmin"].includes(roleFilter)) {
    query.role = roleFilter;
  }
  if (statusFilter === "blocked") {
    query.isBlocked = true;
  } else if (statusFilter === "active") {
    query.isBlocked = { $ne: true };
  }

  const [usersRaw, listingCountsAgg, superAdminCount] = await Promise.all([
    User.find(query).select("username email role isBlocked createdAt").sort({ _id: -1 }).lean(),
    Listing.aggregate([{ $group: { _id: "$owner", count: { $sum: 1 } } }]),
    User.countDocuments({ role: "superadmin" }),
  ]);

  const countMap = new Map();
  for (const row of listingCountsAgg) {
    if (row._id) countMap.set(row._id.toString(), row.count);
  }

  const users = usersRaw.map((u) => ({
    ...u,
    joinedAt: u.createdAt || u._id.getTimestamp(),
    listingCount: countMap.get(u._id.toString()) || 0,
  }));

  res.render("superAdmin/users.ejs", {
    activeTab: "users",
    users,
    search,
    roleFilter,
    statusFilter,
    superAdminCount,
  });
};

module.exports.updateUserRole = async (req, res) => {
  const { userId } = req.params;
  const targetRole = (req.body.role || "").trim();

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return respondError(req, res, 404, "User not found.", "/super-admin/users");
  }
  if (!["user", "admin", "superadmin"].includes(targetRole)) {
    return respondError(req, res, 400, "Invalid role specified.", "/super-admin/users");
  }

  const targetUser = await User.findById(userId).select("-hash -salt");
  if (!targetUser) {
    return respondError(req, res, 404, "User not found.", "/super-admin/users");
  }

  if (targetUser._id.equals(req.user._id) && targetRole !== "superadmin") {
    return respondError(
      req,
      res,
      400,
      "You cannot demote your own Super Admin account.",
      "/super-admin/users",
    );
  }

  if (targetUser.role === "superadmin" && targetRole !== "superadmin") {
    const superAdminCount = await User.countDocuments({ role: "superadmin" });
    if (superAdminCount <= 1) {
      return respondError(
        req,
        res,
        400,
        "Cannot demote the last Super Admin.",
        "/super-admin/users",
      );
    }
  }

  targetUser.role = targetRole;
  await targetUser.save();

  if (wantsJson(req)) {
    return res.json({ message: `Role updated to ${targetRole}.`, role: targetRole });
  }
  req.flash("success", `Updated ${targetUser.username}'s role to ${targetRole}.`);
  return res.redirect("/super-admin/users");
};

module.exports.toggleUserBlock = async (req, res) => {
  const { userId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return respondError(req, res, 404, "User not found.", "/super-admin/users");
  }

  const targetUser = await User.findById(userId).select("-hash -salt");
  if (!targetUser) {
    return respondError(req, res, 404, "User not found.", "/super-admin/users");
  }

  if (targetUser._id.equals(req.user._id)) {
    return respondError(req, res, 400, "You cannot block your own account.", "/super-admin/users");
  }

  if (targetUser.role === "superadmin" && !targetUser.isBlocked) {
    const activeSuperAdmins = await User.countDocuments({
      role: "superadmin",
      isBlocked: { $ne: true },
    });
    if (activeSuperAdmins <= 1) {
      return respondError(
        req,
        res,
        400,
        "Cannot block the last active Super Admin.",
        "/super-admin/users",
      );
    }
  }

  targetUser.isBlocked = !targetUser.isBlocked;
  await targetUser.save();

  const statusText = targetUser.isBlocked ? "blocked" : "unblocked";
  if (wantsJson(req)) {
    return res.json({ message: `User ${statusText}.`, isBlocked: targetUser.isBlocked });
  }
  req.flash("success", `User "${targetUser.username}" has been ${statusText}.`);
  return res.redirect("/super-admin/users");
};

module.exports.deleteUser = async (req, res) => {
  const { userId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return respondError(req, res, 404, "User not found.", "/super-admin/users");
  }

  const targetUser = await User.findById(userId).select("-hash -salt");
  if (!targetUser) {
    return respondError(req, res, 404, "User not found.", "/super-admin/users");
  }

  if (targetUser._id.equals(req.user._id)) {
    return respondError(
      req,
      res,
      400,
      "You cannot delete your own Super Admin account.",
      "/super-admin/users",
    );
  }

  if (targetUser.role === "superadmin") {
    const superAdminCount = await User.countDocuments({ role: "superadmin" });
    if (superAdminCount <= 1) {
      return respondError(
        req,
        res,
        400,
        "Cannot delete the last Super Admin.",
        "/super-admin/users",
      );
    }
  }

  const userReviews = await Review.find({ author: targetUser._id }).select("_id").lean();
  const userReviewIds = userReviews.map((r) => r._id);
  if (userReviewIds.length > 0) {
    await Listing.updateMany({}, { $pull: { reviews: { $in: userReviewIds } } });
    await Review.deleteMany({ _id: { $in: userReviewIds } });
  }

  const ownedListings = await Listing.find({ owner: targetUser._id }).select("_id").lean();
  for (const item of ownedListings) {
    await Listing.findOneAndDelete({ _id: item._id });
  }

  await User.findByIdAndDelete(userId);

  if (wantsJson(req)) {
    return res.json({ message: "User deleted successfully." });
  }
  req.flash("success", `User "${targetUser.username}" deleted successfully.`);
  return res.redirect("/super-admin/users");
};

// ================= 3. LISTING MANAGEMENT =================
module.exports.listListings = async (req, res) => {
  const search = (req.query.search || "").trim();
  const statusFilter = (req.query.status || "all").trim();

  const conditions = [];
  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), "i");
    conditions.push({
      $or: [
        { title: safeRegex },
        { location: safeRegex },
        { country: safeRegex },
        { category: safeRegex },
      ],
    });
  }

  if (statusFilter === "approved") {
    conditions.push({ $or: [{ status: "approved" }, { status: { $exists: false } }] });
  } else if (statusFilter === "pending" || statusFilter === "rejected") {
    conditions.push({ status: statusFilter });
  }

  const query =
    conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0] : { $and: conditions };

  await Category.ensureDefaults();
  const [listings, categories] = await Promise.all([
    Listing.find(query).populate("owner", "username email").sort({ _id: -1 }).lean(),
    Category.find().sort({ order: 1, name: 1 }).lean(),
  ]);

  res.render("superAdmin/listings.ejs", {
    activeTab: "listings",
    listings,
    categories,
    search,
    statusFilter,
  });
};

module.exports.updateListingStatus = async (req, res) => {
  const { id } = req.params;
  const nextStatus = (req.body.status || "").trim();

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return respondError(req, res, 404, "Listing not found.", "/super-admin/listings");
  }
  if (!["approved", "rejected", "pending"].includes(nextStatus)) {
    return respondError(req, res, 400, "Invalid listing status.", "/super-admin/listings");
  }

  const listing = await Listing.findByIdAndUpdate(id, { status: nextStatus }, { new: true });
  if (!listing) {
    return respondError(req, res, 404, "Listing not found.", "/super-admin/listings");
  }

  if (wantsJson(req)) {
    return res.json({ message: `Listing ${nextStatus}.`, status: nextStatus });
  }
  req.flash("success", `Listing "${listing.title}" marked as ${nextStatus}.`);
  const backTo = req.body.redirectTo === "overview" ? "/super-admin" : "/super-admin/listings";
  return res.redirect(backTo);
};

// ================= 4. REVIEW MANAGEMENT =================
module.exports.listReviews = async (req, res) => {
  const search = (req.query.search || "").trim();
  const ratingFilter = (req.query.rating || "all").trim();

  const [allReviews, allListings] = await Promise.all([
    Review.find().populate("author", "username email").sort({ _id: -1 }).lean(),
    Listing.find().select("title reviews").lean(),
  ]);

  const listingMap = new Map();
  for (const l of allListings) {
    for (const revId of l.reviews || []) {
      listingMap.set(revId.toString(), { _id: l._id, title: l.title });
    }
  }

  let reviews = allReviews.map((r) => ({
    ...r,
    listing: listingMap.get(r._id.toString()) || null,
  }));

  if (["1", "2", "3", "4", "5"].includes(ratingFilter)) {
    const targetRating = Number(ratingFilter);
    reviews = reviews.filter((r) => Number(r.rating) === targetRating);
  }

  if (search) {
    const q = search.toLowerCase();
    reviews = reviews.filter((r) => {
      const commentMatch = (r.comment || "").toLowerCase().includes(q);
      const authorMatch = (r.author?.username || "").toLowerCase().includes(q);
      const listingMatch = (r.listing?.title || "").toLowerCase().includes(q);
      return commentMatch || authorMatch || listingMatch;
    });
  }

  res.render("superAdmin/reviews.ejs", {
    activeTab: "reviews",
    reviews,
    search,
    ratingFilter,
  });
};

module.exports.deleteReview = async (req, res) => {
  const { reviewId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(reviewId)) {
    return respondError(req, res, 404, "Review not found.", "/super-admin/reviews");
  }

  const deleted = await Review.findByIdAndDelete(reviewId);
  if (!deleted) {
    return respondError(req, res, 404, "Review not found.", "/super-admin/reviews");
  }

  await Listing.updateMany({}, { $pull: { reviews: reviewId } });

  if (wantsJson(req)) {
    return res.json({ message: "Review deleted successfully." });
  }
  req.flash("success", "Review deleted successfully.");
  return res.redirect("/super-admin/reviews");
};

// ================= 5. WEBSITE MANAGEMENT =================
module.exports.websiteManagement = async (req, res) => {
  await Category.ensureDefaults();
  const [categoriesRaw, listingCatCounts, settings] = await Promise.all([
    Category.find().sort({ order: 1, name: 1 }).lean(),
    Listing.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
    SiteSetting.getSettings(),
  ]);

  const catCountMap = new Map();
  for (const row of listingCatCounts) {
    if (row._id) catCountMap.set(row._id, row.count);
  }

  const categories = categoriesRaw.map((c) => ({
    ...c,
    listingCount: catCountMap.get(c.name) || 0,
  }));

  res.render("superAdmin/website.ejs", {
    activeTab: "website",
    categories,
    settings,
  });
};

module.exports.createCategory = async (req, res) => {
  const name = (req.body.name || "").trim();
  const icon = (req.body.icon || "fa-solid fa-tag").trim() || "fa-solid fa-tag";

  if (!name) {
    return respondError(req, res, 400, "Category name is required.", "/super-admin/website");
  }

  const existing = await Category.findOne({
    name: new RegExp(`^${escapeRegex(name)}$`, "i"),
  });
  if (existing) {
    return respondError(req, res, 400, `Category "${name}" already exists.`, "/super-admin/website");
  }

  const maxOrderDoc = await Category.findOne().sort({ order: -1 }).select("order").lean();
  const nextOrder = (maxOrderDoc?.order || 0) + 1;

  await Category.create({ name, icon, isActive: true, order: nextOrder });
  req.flash("success", `Category "${name}" added successfully.`);
  return res.redirect("/super-admin/website");
};

module.exports.toggleCategory = async (req, res) => {
  const { categoryId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(categoryId)) {
    return respondError(req, res, 404, "Category not found.", "/super-admin/website");
  }

  const cat = await Category.findById(categoryId);
  if (!cat) {
    return respondError(req, res, 404, "Category not found.", "/super-admin/website");
  }

  if (cat.isActive) {
    const activeCount = await Category.countDocuments({ isActive: true });
    if (activeCount <= 1) {
      return respondError(
        req,
        res,
        400,
        "At least one category must remain active.",
        "/super-admin/website",
      );
    }
  }

  cat.isActive = !cat.isActive;
  await cat.save();
  req.flash("success", `Category "${cat.name}" is now ${cat.isActive ? "active" : "hidden"}.`);
  return res.redirect("/super-admin/website");
};

module.exports.deleteCategory = async (req, res) => {
  const { categoryId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(categoryId)) {
    return respondError(req, res, 404, "Category not found.", "/super-admin/website");
  }

  const cat = await Category.findById(categoryId);
  if (!cat) {
    return respondError(req, res, 404, "Category not found.", "/super-admin/website");
  }

  const usedCount = await Listing.countDocuments({ category: cat.name });
  if (usedCount > 0) {
    return respondError(
      req,
      res,
      400,
      `Cannot delete "${cat.name}" because ${usedCount} listing(s) use it. You can hide it instead.`,
      "/super-admin/website",
    );
  }

  await Category.findByIdAndDelete(categoryId);
  req.flash("success", `Category "${cat.name}" deleted.`);
  return res.redirect("/super-admin/website");
};

module.exports.updateSettings = async (req, res) => {
  const settings = await SiteSetting.getSettings();

  const {
    siteName,
    tagline,
    announcementBanner,
    autoApproveListings,
    contactEmail,
    contactPhone,
    contactAddress,
    aboutContent,
    footerText,
    privacyContent,
    termsContent,
  } = req.body;

  if (siteName && siteName.trim()) settings.siteName = siteName.trim();
  if (typeof tagline === "string") settings.tagline = tagline.trim();
  if (typeof announcementBanner === "string") {
    settings.announcementBanner = announcementBanner.trim();
  }
  settings.autoApproveListings = autoApproveListings === "on" || autoApproveListings === "true";

  if (typeof contactEmail === "string") settings.contactEmail = contactEmail.trim();
  if (typeof contactPhone === "string") settings.contactPhone = contactPhone.trim();
  if (typeof contactAddress === "string") settings.contactAddress = contactAddress.trim();

  if (typeof aboutContent === "string") settings.aboutContent = aboutContent.trim();
  if (typeof footerText === "string" && footerText.trim()) settings.footerText = footerText.trim();
  if (typeof privacyContent === "string") settings.privacyContent = privacyContent.trim();
  if (typeof termsContent === "string") settings.termsContent = termsContent.trim();
  settings.updatedAt = new Date();

  await settings.save();

  req.flash("success", "Website settings and content updated successfully.");
  return res.redirect("/super-admin/website");
};
